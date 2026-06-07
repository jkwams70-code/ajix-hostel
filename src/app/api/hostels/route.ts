import { NextRequest, NextResponse } from 'next/server';
import { getPublicHostelsSnapshot } from '@/server/adminStore';
import { getReviewSummaryForHostels } from '@/server/reviewStore';
import {
  evaluateSubscriptionRecord,
  getContactUnlockMap,
  getStudentSubscriptionRecord,
  normalizeViewerKey,
} from '@/server/monetizationStore';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import { hostelListings } from '@/data/hostels';

type HostelSortOption = 'rating' | 'price_asc' | 'price_desc' | 'availability';

const DEFAULT_SORT: HostelSortOption = 'rating';
const ALL_SCHOOLS_FILTER = 'All';
const MAX_LIMIT = 100;

const validSortOptions: HostelSortOption[] = ['rating', 'price_asc', 'price_desc', 'availability'];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function normalizePhoneDigits(value: string): string {
  return value.replace(/[^\d]/g, '');
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function deriveFallbackAgentId(phone: string, fallbackName: string): string {
  const digits = normalizePhoneDigits(phone);
  if (digits) {
    return `agent-${digits.slice(-10)}`;
  }

  const fallbackEmail = `${slugify(fallbackName || 'agent')}@ajix-agent.local`;
  const normalizedEmail = normalizeEmail(fallbackEmail);
  if (normalizedEmail) {
    return `agent-${slugify(normalizedEmail)}`;
  }

  return `agent-${slugify(fallbackName || 'agent')}`;
}

function buildFallbackHostels() {
  return hostelListings.map((hostel) => ({
    ...hostel,
    agentId: deriveFallbackAgentId(hostel.agentPhone || '', hostel.agentName || 'Agent'),
    rules: Array.isArray(hostel.rules) ? hostel.rules : [],
    photos: Array.isArray(hostel.photos) ? hostel.photos : hostel.image ? [hostel.image] : [],
    roomDetails: hostel.roomTypes.map((roomType, index) => ({
      id: `fallback-${hostel.id}-${index + 1}`,
      type: roomType,
      price: hostel.price.replace(/^GHS\s*/i, '').trim(),
      period: hostel.period,
      totalRooms: index === 0 ? Math.max(0, hostel.totalRooms - Math.max(0, hostel.roomTypes.length - 1)) : 1,
      amenities: [...hostel.amenities],
      photos: Array.isArray(hostel.photos) && hostel.photos.length > 0 ? [...hostel.photos] : [hostel.image],
    })),
  }));
}

function parsePrice(price: string): number {
  const numeric = Number(price.replace(/[^\d.]/g, ''));
  return Number.isFinite(numeric) ? numeric : 0;
}

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

async function resolveViewerKey(request: NextRequest): Promise<string | null> {
  const studentToken = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const studentSecret = getStudentSessionSecret();
  if (studentToken && studentSecret) {
    const studentEmail = await verifyStudentSessionToken(studentToken, studentSecret);
    if (studentEmail) {
      return `student:${normalizeViewerKey(studentEmail)}`;
    }
  }

  return null;
}

function toBooleanFlag(value: string | null): boolean {
  if (!value) {
    return false;
  }

  const normalized = value.toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function sortHostels(
  items: Awaited<ReturnType<typeof getPublicHostelsSnapshot>>,
  sortOption: HostelSortOption
): Awaited<ReturnType<typeof getPublicHostelsSnapshot>> {
  const cloned = [...items];

  switch (sortOption) {
    case 'price_asc':
      return cloned.sort((a, b) => parsePrice(a.price) - parsePrice(b.price));
    case 'price_desc':
      return cloned.sort((a, b) => parsePrice(b.price) - parsePrice(a.price));
    case 'availability':
      return cloned.sort((a, b) => b.available - a.available);
    case 'rating':
    default:
      return cloned.sort((a, b) => b.rating - a.rating);
  }
}

export async function GET(request: NextRequest) {
  const rawHostels = await (async () => {
    try {
      return await getPublicHostelsSnapshot();
    } catch {
      return buildFallbackHostels();
    }
  })();
  const reviewSummary = await getReviewSummaryForHostels(rawHostels.map((hostel) => hostel.id));
  const hostels = rawHostels.map((hostel) => {
    const summary = reviewSummary.get(hostel.id);
    if (!summary) {
      return {
        ...hostel,
        contactLocked: false,
        topReview: null,
      };
    }
    return {
      ...hostel,
      rating: summary.reviewCount > 0 ? summary.avgRating : hostel.rating,
      reviewCount: summary.reviewCount > 0 ? summary.reviewCount : hostel.reviewCount,
      contactLocked: false,
      topReview: summary.topReview,
    };
  });
  const viewerKey = await resolveViewerKey(request);
  const studentSubscription = viewerKey
    ? await getStudentSubscriptionRecord(viewerKey)
    : null;
  const hasActiveStudentSubscription = Boolean(
    studentSubscription && evaluateSubscriptionRecord(studentSubscription).isActive
  );
  const unlockMap = viewerKey
    ? await getContactUnlockMap(
        viewerKey,
        hostels.map((hostel) => hostel.id)
      )
    : new Map<string, boolean>();
  const contactAwareHostels = hostels.map((hostel) => {
    const unlocked = unlockMap.get(hostel.id) ?? false;
    if (hasActiveStudentSubscription || unlocked) {
      return {
        ...hostel,
        contactLocked: false,
      };
    }
    return {
      ...hostel,
      agentPhone: '',
      agentWhatsApp: '',
      contactLocked: true,
    };
  });
  const availableSchoolFilters = [
    ALL_SCHOOLS_FILTER,
    ...Array.from(new Set(contactAwareHostels.map((hostel) => hostel.school))),
  ];

  const searchParams = request.nextUrl.searchParams;

  const requestedSchool = searchParams.get('school') ?? ALL_SCHOOLS_FILTER;
  const schoolFilter = availableSchoolFilters.includes(requestedSchool)
    ? requestedSchool
    : ALL_SCHOOLS_FILTER;

  const query = normalizeSearchText(searchParams.get('q') ?? '');
  const availableOnly = toBooleanFlag(searchParams.get('availableOnly'));

  const requestedSort = searchParams.get('sort') as HostelSortOption | null;
  const sort =
    requestedSort && validSortOptions.includes(requestedSort) ? requestedSort : DEFAULT_SORT;

  const limitRaw = Number.parseInt(searchParams.get('limit') ?? '', 10);
  const limit = Number.isNaN(limitRaw) ? null : Math.max(1, Math.min(MAX_LIMIT, limitRaw));

  const filtered = contactAwareHostels.filter((hostel) => {
    const schoolMatches = schoolFilter === ALL_SCHOOLS_FILTER || hostel.school === schoolFilter;
    if (!schoolMatches) {
      return false;
    }

    if (availableOnly && hostel.available <= 0) {
      return false;
    }

    if (!query) {
      return true;
    }

    const searchableText = [
      hostel.name,
      hostel.school,
      hostel.location,
      hostel.distance,
      hostel.price,
      hostel.roomTypes.join(' '),
      hostel.amenities.join(' '),
      Array.isArray(hostel.rules) ? hostel.rules.join(' ') : '',
      hostel.agentName,
    ]
      .join(' ')
      .toLowerCase();

    return searchableText.includes(query);
  });

  const sorted = sortHostels(filtered, sort);
  const data = limit ? sorted.slice(0, limit) : sorted;

  return NextResponse.json(
    {
      data,
      meta: {
        total: contactAwareHostels.length,
        returned: data.length,
        filtered: filtered.length,
        filters: {
          school: schoolFilter,
          q: query,
          availableOnly,
          sort,
          limit,
        },
        contactAccess: {
          unlockedViewer: Boolean(viewerKey),
          subscriptionActive: hasActiveStudentSubscription,
        },
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
