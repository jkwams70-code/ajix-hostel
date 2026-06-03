import { promises as fs } from 'fs';
import path from 'path';

export type ReviewTargetType = 'hostel' | 'agent';
export type ReviewAuthorRole = 'student' | 'agent' | 'guest';

export type StoredReview = {
  id: string;
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  comment: string;
  authorName: string;
  authorKey: string;
  authorRole: ReviewAuthorRole;
  likes: string[];
  createdAt: string;
  updatedAt: string;
};

type ReviewStore = {
  version: 1;
  reviews: StoredReview[];
  updatedAt: string;
};

const STORE_DIR = path.join(process.cwd(), '.ajix-data');
const STORE_PATH = path.join(STORE_DIR, 'review-store.json');

let cache: ReviewStore | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function clampRating(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(1, Math.min(5, Math.round(value)));
}

function normalizeComment(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function cloneStore(store: ReviewStore): ReviewStore {
  return {
    ...store,
    reviews: store.reviews.map((review) => ({
      ...review,
      likes: Array.isArray(review.likes) ? [...review.likes] : [],
    })),
  };
}

function isValidStoredReview(value: unknown): value is StoredReview {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    (candidate.targetType === 'hostel' || candidate.targetType === 'agent') &&
    typeof candidate.targetId === 'string' &&
    typeof candidate.rating === 'number' &&
    typeof candidate.comment === 'string' &&
    typeof candidate.authorName === 'string' &&
    typeof candidate.authorKey === 'string' &&
    (candidate.authorRole === 'student' ||
      candidate.authorRole === 'agent' ||
      candidate.authorRole === 'guest') &&
    Array.isArray(candidate.likes) &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

async function writeStore(store: ReviewStore) {
  await fs.mkdir(STORE_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

async function loadStore(): Promise<ReviewStore> {
  if (cache) {
    return cloneStore(cache);
  }

  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ReviewStore>;
    const reviews = Array.isArray(parsed.reviews)
      ? parsed.reviews.filter(isValidStoredReview).map((review) => ({
          ...review,
          targetId: review.targetId.trim(),
          rating: clampRating(review.rating),
          comment: normalizeComment(review.comment),
          authorName: review.authorName.trim() || 'Anonymous',
          authorKey: normalizeKey(review.authorKey),
          likes: Array.from(
            new Set((Array.isArray(review.likes) ? review.likes : []).map((entry) => normalizeKey(String(entry))))
          ),
        }))
      : [];

    cache = {
      version: 1,
      reviews,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso(),
    };
  } catch {
    cache = { version: 1, reviews: [], updatedAt: nowIso() };
    await writeStore(cache);
  }

  return cloneStore(cache);
}

async function commitStore(nextStore: ReviewStore) {
  cache = cloneStore(nextStore);
  writeQueue = writeQueue.then(() => writeStore(nextStore)).catch(() => undefined);
  await writeQueue;
}

async function mutateStore(mutator: (store: ReviewStore) => void) {
  const store = await loadStore();
  mutator(store);
  store.updatedAt = nowIso();
  await commitStore(store);
}

export type PublicReview = {
  id: string;
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  comment: string;
  authorName: string;
  authorRole: ReviewAuthorRole;
  likeCount: number;
  createdAt: string;
  updatedAt: string;
  likedByMe?: boolean;
};

function toPublicReview(review: StoredReview, voterKey = ''): PublicReview {
  const normalizedVoterKey = normalizeKey(voterKey);
  return {
    id: review.id,
    targetType: review.targetType,
    targetId: review.targetId,
    rating: review.rating,
    comment: review.comment,
    authorName: review.authorName,
    authorRole: review.authorRole,
    likeCount: review.likes.length,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    likedByMe: normalizedVoterKey ? review.likes.includes(normalizedVoterKey) : false,
  };
}

function sortByBest(reviews: StoredReview[]): StoredReview[] {
  return [...reviews].sort((a, b) => {
    if (b.likes.length !== a.likes.length) {
      return b.likes.length - a.likes.length;
    }
    if (b.rating !== a.rating) {
      return b.rating - a.rating;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function listReviewsForTarget(
  targetType: ReviewTargetType,
  targetIdInput: string,
  voterKey = ''
): Promise<PublicReview[]> {
  const targetId = targetIdInput.trim();
  if (!targetId) {
    return [];
  }
  const store = await loadStore();
  return sortByBest(
    store.reviews.filter((review) => review.targetType === targetType && review.targetId === targetId)
  ).map((review) => toPublicReview(review, voterKey));
}

export async function addReview(input: {
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  comment: string;
  authorName: string;
  authorKey: string;
  authorRole: ReviewAuthorRole;
}) {
  const targetId = input.targetId.trim();
  const comment = normalizeComment(input.comment);
  const authorName = input.authorName.trim();
  const authorKey = normalizeKey(input.authorKey);
  const rating = clampRating(input.rating);
  if (!targetId || !comment || !authorName || !authorKey || !rating) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  const now = nowIso();
  let created: StoredReview | null = null;
  await mutateStore((store) => {
    const existingIndex = store.reviews.findIndex(
      (review) =>
        review.targetType === input.targetType &&
        review.targetId === targetId &&
        review.authorKey === authorKey
    );
    if (existingIndex >= 0) {
      const existing = store.reviews[existingIndex];
      store.reviews[existingIndex] = {
        ...existing,
        rating,
        comment,
        authorName,
        authorRole: input.authorRole,
        updatedAt: now,
      };
      created = store.reviews[existingIndex];
      return;
    }

    const next: StoredReview = {
      id: `rvw_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      targetType: input.targetType,
      targetId,
      rating,
      comment,
      authorName,
      authorKey,
      authorRole: input.authorRole,
      likes: [],
      createdAt: now,
      updatedAt: now,
    };
    store.reviews.unshift(next);
    created = next;
  });

  if (!created) {
    return { ok: false as const, reason: 'failed' as const };
  }
  return { ok: true as const, review: toPublicReview(created) };
}

export async function toggleReviewLike(input: {
  reviewId: string;
  voterKey: string;
}) {
  const reviewId = input.reviewId.trim();
  const voterKey = normalizeKey(input.voterKey);
  if (!reviewId || !voterKey) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  let updated: StoredReview | null = null;
  await mutateStore((store) => {
    const index = store.reviews.findIndex((review) => review.id === reviewId);
    if (index < 0) {
      return;
    }

    const current = store.reviews[index];
    const hasLike = current.likes.includes(voterKey);
    const nextLikes = hasLike
      ? current.likes.filter((entry) => entry !== voterKey)
      : [...current.likes, voterKey];
    store.reviews[index] = {
      ...current,
      likes: nextLikes,
      updatedAt: nowIso(),
    };
    updated = store.reviews[index];
  });

  if (!updated) {
    return { ok: false as const, reason: 'not_found' as const };
  }

  return { ok: true as const, review: toPublicReview(updated, voterKey) };
}

export async function getReviewSummaryForHostels(hostelIds: string[]) {
  const ids = new Set(hostelIds.map((id) => id.trim()).filter(Boolean));
  const summary = new Map<
    string,
    {
      avgRating: number;
      reviewCount: number;
      topReview: PublicReview | null;
    }
  >();
  if (ids.size === 0) {
    return summary;
  }

  const store = await loadStore();
  for (const id of ids) {
    const related = sortByBest(
      store.reviews.filter((review) => review.targetType === 'hostel' && review.targetId === id)
    );
    const reviewCount = related.length;
    const avgRating =
      reviewCount > 0
        ? Number((related.reduce((sum, review) => sum + review.rating, 0) / reviewCount).toFixed(1))
        : 0;
    summary.set(id, {
      avgRating,
      reviewCount,
      topReview: related[0] ? toPublicReview(related[0]) : null,
    });
  }

  return summary;
}

export async function getReviewSummaryForAgents(agentIds: string[]) {
  const ids = new Set(agentIds.map((id) => id.trim()).filter(Boolean));
  const summary = new Map<
    string,
    {
      avgRating: number;
      reviewCount: number;
      topReview: PublicReview | null;
    }
  >();
  if (ids.size === 0) {
    return summary;
  }

  const store = await loadStore();
  for (const id of ids) {
    const related = sortByBest(
      store.reviews.filter((review) => review.targetType === 'agent' && review.targetId === id)
    );
    const reviewCount = related.length;
    const avgRating =
      reviewCount > 0
        ? Number((related.reduce((sum, review) => sum + review.rating, 0) / reviewCount).toFixed(1))
        : 0;
    summary.set(id, {
      avgRating,
      reviewCount,
      topReview: related[0] ? toPublicReview(related[0]) : null,
    });
  }

  return summary;
}

