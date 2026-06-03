import { promises as fs } from 'fs';
import path from 'path';

export type AgentSubscriptionStatus = 'active' | 'inactive';
export type AgentSubscriptionSource = 'default' | 'manual' | 'trial' | 'subscription';
export type AgentSubscriptionEffectiveStatus = 'active' | 'due_soon' | 'expired' | 'inactive';
export type AgentRenewalRequestStatus =
  | 'pending'
  | 'accepted'
  | 'transaction_submitted'
  | 'activated'
  | 'rejected';
export type AgentRenewalPaymentMethod = 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
export type StudentAccessRequestStatus =
  | 'pending'
  | 'accepted'
  | 'transaction_submitted'
  | 'activated'
  | 'rejected';
export type StudentAccessPlanId = 'guest_7day' | 'member_annual';

export type AgentSubscriptionRecord = {
  id: string;
  agentId: string;
  status: AgentSubscriptionStatus;
  source: AgentSubscriptionSource;
  startsAt: string;
  endsAt: string | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

export type AgentRenewalRequestRecord = {
  id: string;
  agentId: string;
  planLabel: string;
  durationDays: number;
  amount: number;
  promoCode?: string;
  paymentMethod: AgentRenewalPaymentMethod;
  paymentReference: string;
  proofImageUrl?: string;
  note?: string;
  status: AgentRenewalRequestStatus;
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  agentTransactionId?: string;
  agentTransactionProofImageUrl?: string;
  transactionSubmittedAt?: string;
  activatedAt?: string;
  activatedBy?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
};

export type AgentBenefitGrantRecord = {
  id: string;
  agentId: string;
  benefitType: 'trial' | 'promo';
  durationDays: number;
  promoCode?: string;
  note?: string;
  startsAt: string;
  endsAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type ContactUnlockScope = 'global' | 'listing';
export type ContactUnlockSource = 'manual' | 'payment' | 'promo' | 'dev';

export type ContactUnlockRecord = {
  id: string;
  viewerKey: string;
  scope: ContactUnlockScope;
  listingId?: string;
  source: ContactUnlockSource;
  startsAt: string;
  endsAt: string | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

export type StudentAccessRequestRecord = {
  id: string;
  viewerKey: string;
  accessCode?: string;
  actorType: 'guest' | 'student';
  studentEmail?: string;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  planId: StudentAccessPlanId;
  planLabel: string;
  durationDays: number;
  amount: number;
  paymentReference: string;
  note?: string;
  status: StudentAccessRequestStatus;
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  studentTransactionId?: string;
  studentTransactionProofImageUrl?: string;
  transactionSubmittedAt?: string;
  activatedAt?: string;
  activatedBy?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
};

type MonetizationStore = {
  version: 1;
  agentSubscriptions: AgentSubscriptionRecord[];
  renewalRequests: AgentRenewalRequestRecord[];
  benefitGrants: AgentBenefitGrantRecord[];
  contactUnlocks: ContactUnlockRecord[];
  studentAccessRequests: StudentAccessRequestRecord[];
  updatedAt: string;
};

const STORE_DIR = path.join(process.cwd(), '.ajix-data');
const STORE_PATH = path.join(STORE_DIR, 'monetization-store.json');

let cache: MonetizationStore | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function nowIso(): string {
  return new Date().toISOString();
}

function isIsoDate(value: string): boolean {
  if (!value) {
    return false;
  }
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function normalizeViewerKey(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizeGuestAccessCode(raw: string): string {
  return raw.trim().toLowerCase();
}

function isGuestAccessCode(raw: string): boolean {
  const normalized = normalizeGuestAccessCode(raw);
  return /^g7d-[a-z0-9_-]{6,20}$/.test(normalized) || /^access-[a-z0-9_-]{6,20}$/.test(normalized);
}

function createGuestAccessCode(): string {
  const code = `g7d-${Math.random().toString(36).slice(2, 10)}`;
  return normalizeGuestAccessCode(code);
}

function toTimestamp(value: string): number {
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function isActiveWindow(startsAt: string, endsAt: string | null, nowMs: number): boolean {
  const startsMs = toTimestamp(startsAt);
  if (startsMs > nowMs) {
    return false;
  }
  if (!endsAt) {
    return true;
  }
  const endsMs = toTimestamp(endsAt);
  return endsMs > nowMs;
}

function computeEffectiveSubscriptionStatus(
  entry: AgentSubscriptionRecord | null,
  nowMs = Date.now()
): { effectiveStatus: AgentSubscriptionEffectiveStatus; daysLeft: number | null; isActive: boolean } {
  if (!entry) {
    return { effectiveStatus: 'active', daysLeft: null, isActive: true };
  }

  if (entry.status !== 'active') {
    return { effectiveStatus: 'inactive', daysLeft: null, isActive: false };
  }

  if (!entry.endsAt) {
    return { effectiveStatus: 'active', daysLeft: null, isActive: true };
  }

  const endsMs = toTimestamp(entry.endsAt);
  const msLeft = endsMs - nowMs;
  if (!Number.isFinite(msLeft) || msLeft <= 0) {
    return { effectiveStatus: 'expired', daysLeft: 0, isActive: false };
  }

  const daysLeft = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
  if (daysLeft <= 7) {
    return { effectiveStatus: 'due_soon', daysLeft, isActive: true };
  }

  return { effectiveStatus: 'active', daysLeft, isActive: true };
}

function cloneStore(store: MonetizationStore): MonetizationStore {
  return {
    ...store,
    agentSubscriptions: store.agentSubscriptions.map((entry) => ({ ...entry })),
    renewalRequests: store.renewalRequests.map((entry) => ({ ...entry })),
    benefitGrants: store.benefitGrants.map((entry) => ({ ...entry })),
    contactUnlocks: store.contactUnlocks.map((entry) => ({ ...entry })),
    studentAccessRequests: store.studentAccessRequests.map((entry) => ({ ...entry })),
  };
}

function isValidAgentSubscription(value: unknown): value is AgentSubscriptionRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.agentId === 'string' &&
    (candidate.status === 'active' || candidate.status === 'inactive') &&
    (candidate.source === 'default' ||
      candidate.source === 'manual' ||
      candidate.source === 'trial' ||
      candidate.source === 'subscription') &&
    typeof candidate.startsAt === 'string' &&
    (candidate.endsAt === null || typeof candidate.endsAt === 'string') &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

function isValidContactUnlock(value: unknown): value is ContactUnlockRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.viewerKey === 'string' &&
    (candidate.scope === 'global' || candidate.scope === 'listing') &&
    (candidate.listingId === undefined || typeof candidate.listingId === 'string') &&
    (candidate.source === 'manual' ||
      candidate.source === 'payment' ||
      candidate.source === 'promo' ||
      candidate.source === 'dev') &&
    typeof candidate.startsAt === 'string' &&
    (candidate.endsAt === null || typeof candidate.endsAt === 'string') &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

function isValidRenewalRequest(value: unknown): value is AgentRenewalRequestRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.agentId === 'string' &&
    typeof candidate.planLabel === 'string' &&
    typeof candidate.durationDays === 'number' &&
    typeof candidate.amount === 'number' &&
    (candidate.promoCode === undefined || typeof candidate.promoCode === 'string') &&
    (candidate.paymentMethod === 'mobile_money' ||
      candidate.paymentMethod === 'bank_transfer' ||
      candidate.paymentMethod === 'cash' ||
      candidate.paymentMethod === 'other') &&
    typeof candidate.paymentReference === 'string' &&
    (candidate.proofImageUrl === undefined || typeof candidate.proofImageUrl === 'string') &&
    (candidate.note === undefined || typeof candidate.note === 'string') &&
    (candidate.status === 'pending' ||
      candidate.status === 'accepted' ||
      candidate.status === 'transaction_submitted' ||
      candidate.status === 'activated' ||
      candidate.status === 'rejected' ||
      candidate.status === 'approved') &&
    (candidate.adminPaymentPhone === undefined || typeof candidate.adminPaymentPhone === 'string') &&
    (candidate.adminPaymentInstructions === undefined ||
      typeof candidate.adminPaymentInstructions === 'string') &&
    (candidate.agentTransactionId === undefined || typeof candidate.agentTransactionId === 'string') &&
    (candidate.agentTransactionProofImageUrl === undefined ||
      typeof candidate.agentTransactionProofImageUrl === 'string') &&
    (candidate.transactionSubmittedAt === undefined ||
      typeof candidate.transactionSubmittedAt === 'string') &&
    (candidate.activatedAt === undefined || typeof candidate.activatedAt === 'string') &&
    (candidate.activatedBy === undefined || typeof candidate.activatedBy === 'string') &&
    typeof candidate.submittedAt === 'string' &&
    (candidate.reviewedAt === undefined || typeof candidate.reviewedAt === 'string') &&
    (candidate.reviewedBy === undefined || typeof candidate.reviewedBy === 'string') &&
    (candidate.reviewNote === undefined || typeof candidate.reviewNote === 'string') &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

function isValidBenefitGrant(value: unknown): value is AgentBenefitGrantRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.agentId === 'string' &&
    (candidate.benefitType === 'trial' || candidate.benefitType === 'promo') &&
    typeof candidate.durationDays === 'number' &&
    (candidate.promoCode === undefined || typeof candidate.promoCode === 'string') &&
    (candidate.note === undefined || typeof candidate.note === 'string') &&
    typeof candidate.startsAt === 'string' &&
    typeof candidate.endsAt === 'string' &&
    typeof candidate.createdBy === 'string' &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

function isValidStudentAccessRequest(value: unknown): value is StudentAccessRequestRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.viewerKey === 'string' &&
    (candidate.actorType === 'guest' || candidate.actorType === 'student') &&
    (candidate.studentEmail === undefined || typeof candidate.studentEmail === 'string') &&
    (candidate.guestName === undefined || typeof candidate.guestName === 'string') &&
    (candidate.guestPhone === undefined || typeof candidate.guestPhone === 'string') &&
    (candidate.guestEmail === undefined || typeof candidate.guestEmail === 'string') &&
    (candidate.planId === 'guest_7day' || candidate.planId === 'member_annual') &&
    typeof candidate.planLabel === 'string' &&
    typeof candidate.durationDays === 'number' &&
    typeof candidate.amount === 'number' &&
    typeof candidate.paymentReference === 'string' &&
    (candidate.note === undefined || typeof candidate.note === 'string') &&
    (candidate.status === 'pending' ||
      candidate.status === 'accepted' ||
      candidate.status === 'transaction_submitted' ||
      candidate.status === 'activated' ||
      candidate.status === 'rejected') &&
    (candidate.adminPaymentPhone === undefined || typeof candidate.adminPaymentPhone === 'string') &&
    (candidate.adminPaymentInstructions === undefined ||
      typeof candidate.adminPaymentInstructions === 'string') &&
    (candidate.studentTransactionId === undefined ||
      typeof candidate.studentTransactionId === 'string') &&
    (candidate.studentTransactionProofImageUrl === undefined ||
      typeof candidate.studentTransactionProofImageUrl === 'string') &&
    (candidate.transactionSubmittedAt === undefined ||
      typeof candidate.transactionSubmittedAt === 'string') &&
    (candidate.activatedAt === undefined || typeof candidate.activatedAt === 'string') &&
    (candidate.activatedBy === undefined || typeof candidate.activatedBy === 'string') &&
    typeof candidate.submittedAt === 'string' &&
    (candidate.reviewedAt === undefined || typeof candidate.reviewedAt === 'string') &&
    (candidate.reviewedBy === undefined || typeof candidate.reviewedBy === 'string') &&
    (candidate.reviewNote === undefined || typeof candidate.reviewNote === 'string') &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

function sanitizeAgentSubscriptions(entries: AgentSubscriptionRecord[]): AgentSubscriptionRecord[] {
  return entries
    .filter(isValidAgentSubscription)
    .map((entry) => ({
      ...entry,
      agentId: entry.agentId.trim(),
      startsAt: isIsoDate(entry.startsAt) ? entry.startsAt : nowIso(),
      endsAt: entry.endsAt && isIsoDate(entry.endsAt) ? entry.endsAt : null,
      note: entry.note ? normalizeText(entry.note) : undefined,
    }))
    .filter((entry) => entry.agentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sanitizeContactUnlocks(entries: ContactUnlockRecord[]): ContactUnlockRecord[] {
  return entries
    .filter(isValidContactUnlock)
    .map((entry) => ({
      ...entry,
      viewerKey: normalizeViewerKey(entry.viewerKey),
      listingId: entry.scope === 'listing' ? entry.listingId?.trim() || undefined : undefined,
      startsAt: isIsoDate(entry.startsAt) ? entry.startsAt : nowIso(),
      endsAt: entry.endsAt && isIsoDate(entry.endsAt) ? entry.endsAt : null,
      note: entry.note ? normalizeText(entry.note) : undefined,
    }))
    .filter((entry) => entry.viewerKey)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sanitizeRenewalRequests(entries: AgentRenewalRequestRecord[]): AgentRenewalRequestRecord[] {
  return entries
    .filter(isValidRenewalRequest)
    .map((entry) => ({
      ...entry,
      agentId: entry.agentId.trim(),
      planLabel: normalizeText(entry.planLabel),
      durationDays: Math.max(1, Math.floor(entry.durationDays || 30)),
      amount: Math.max(0, Math.round(entry.amount || 0)),
      promoCode: entry.promoCode ? normalizeText(entry.promoCode).toUpperCase() : undefined,
      paymentReference: normalizeText(entry.paymentReference),
      proofImageUrl: entry.proofImageUrl ? entry.proofImageUrl.trim() : undefined,
      note: entry.note ? normalizeText(entry.note) : undefined,
      status:
        ((entry as unknown as { status?: string }).status || '') === 'approved'
          ? 'activated'
          : entry.status,
      adminPaymentPhone: entry.adminPaymentPhone ? normalizeText(entry.adminPaymentPhone) : undefined,
      adminPaymentInstructions: entry.adminPaymentInstructions
        ? normalizeText(entry.adminPaymentInstructions)
        : undefined,
      agentTransactionId: entry.agentTransactionId
        ? normalizeText(entry.agentTransactionId)
        : undefined,
      agentTransactionProofImageUrl: entry.agentTransactionProofImageUrl
        ? entry.agentTransactionProofImageUrl.trim()
        : undefined,
      transactionSubmittedAt:
        entry.transactionSubmittedAt && isIsoDate(entry.transactionSubmittedAt)
          ? entry.transactionSubmittedAt
          : undefined,
      activatedAt: entry.activatedAt && isIsoDate(entry.activatedAt) ? entry.activatedAt : undefined,
      activatedBy: entry.activatedBy ? entry.activatedBy.trim() : undefined,
      reviewNote: entry.reviewNote ? normalizeText(entry.reviewNote) : undefined,
      submittedAt: isIsoDate(entry.submittedAt) ? entry.submittedAt : nowIso(),
      reviewedAt: entry.reviewedAt && isIsoDate(entry.reviewedAt) ? entry.reviewedAt : undefined,
      reviewedBy: entry.reviewedBy ? entry.reviewedBy.trim() : undefined,
    }))
    .filter((entry) => entry.agentId && entry.planLabel && entry.paymentReference)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sanitizeBenefitGrants(entries: AgentBenefitGrantRecord[]): AgentBenefitGrantRecord[] {
  return entries
    .filter(isValidBenefitGrant)
    .map((entry) => ({
      ...entry,
      agentId: entry.agentId.trim(),
      durationDays: Math.max(1, Math.floor(entry.durationDays || 30)),
      promoCode: entry.promoCode ? normalizeText(entry.promoCode).toUpperCase() : undefined,
      note: entry.note ? normalizeText(entry.note) : undefined,
      startsAt: isIsoDate(entry.startsAt) ? entry.startsAt : nowIso(),
      endsAt: isIsoDate(entry.endsAt) ? entry.endsAt : nowIso(),
      createdBy: entry.createdBy.trim() || 'admin',
    }))
    .filter((entry) => entry.agentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sanitizeStudentAccessRequests(entries: StudentAccessRequestRecord[]): StudentAccessRequestRecord[] {
  return entries
    .filter(isValidStudentAccessRequest)
    .map((entry) => ({
      ...entry,
      viewerKey: normalizeViewerKey(entry.viewerKey),
      actorType: entry.actorType,
      studentEmail: entry.studentEmail ? normalizeViewerKey(entry.studentEmail) : undefined,
      guestName: entry.guestName ? normalizeText(entry.guestName) : undefined,
      guestPhone: entry.guestPhone ? normalizeText(entry.guestPhone) : undefined,
      guestEmail: entry.guestEmail ? normalizeViewerKey(entry.guestEmail) : undefined,
      planId: entry.planId,
      planLabel: normalizeText(entry.planLabel),
      durationDays: Math.max(1, Math.floor(entry.durationDays || 7)),
      amount: Math.max(0, Math.round(entry.amount || 0)),
      paymentReference: normalizeText(entry.paymentReference),
      note: entry.note ? normalizeText(entry.note) : undefined,
      adminPaymentPhone: entry.adminPaymentPhone ? normalizeText(entry.adminPaymentPhone) : undefined,
      adminPaymentInstructions: entry.adminPaymentInstructions
        ? normalizeText(entry.adminPaymentInstructions)
        : undefined,
      studentTransactionId: entry.studentTransactionId
        ? normalizeText(entry.studentTransactionId)
        : undefined,
      studentTransactionProofImageUrl: entry.studentTransactionProofImageUrl
        ? entry.studentTransactionProofImageUrl.trim()
        : undefined,
      transactionSubmittedAt:
        entry.transactionSubmittedAt && isIsoDate(entry.transactionSubmittedAt)
          ? entry.transactionSubmittedAt
          : undefined,
      activatedAt: entry.activatedAt && isIsoDate(entry.activatedAt) ? entry.activatedAt : undefined,
      activatedBy: entry.activatedBy ? entry.activatedBy.trim() : undefined,
      reviewNote: entry.reviewNote ? normalizeText(entry.reviewNote) : undefined,
      submittedAt: isIsoDate(entry.submittedAt) ? entry.submittedAt : nowIso(),
      reviewedAt: entry.reviewedAt && isIsoDate(entry.reviewedAt) ? entry.reviewedAt : undefined,
      reviewedBy: entry.reviewedBy ? entry.reviewedBy.trim() : undefined,
    }))
    .filter((entry) => entry.viewerKey && entry.planLabel && entry.paymentReference)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function writeStore(store: MonetizationStore) {
  await fs.mkdir(STORE_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

async function loadStore(): Promise<MonetizationStore> {
  if (cache) {
    return cloneStore(cache);
  }

  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MonetizationStore>;
    cache = {
      version: 1,
      agentSubscriptions: sanitizeAgentSubscriptions(
        Array.isArray(parsed.agentSubscriptions) ? parsed.agentSubscriptions : []
      ),
      renewalRequests: sanitizeRenewalRequests(
        Array.isArray((parsed as { renewalRequests?: unknown[] }).renewalRequests)
          ? ((parsed as { renewalRequests?: AgentRenewalRequestRecord[] }).renewalRequests as AgentRenewalRequestRecord[])
          : []
      ),
      benefitGrants: sanitizeBenefitGrants(
        Array.isArray((parsed as { benefitGrants?: unknown[] }).benefitGrants)
          ? ((parsed as { benefitGrants?: AgentBenefitGrantRecord[] }).benefitGrants as AgentBenefitGrantRecord[])
          : []
      ),
      contactUnlocks: sanitizeContactUnlocks(
        Array.isArray(parsed.contactUnlocks) ? parsed.contactUnlocks : []
      ),
      studentAccessRequests: sanitizeStudentAccessRequests(
        Array.isArray((parsed as { studentAccessRequests?: unknown[] }).studentAccessRequests)
          ? ((parsed as { studentAccessRequests?: StudentAccessRequestRecord[] }).studentAccessRequests as StudentAccessRequestRecord[])
          : []
      ),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso(),
    };
  } catch {
    cache = {
      version: 1,
      agentSubscriptions: [],
      renewalRequests: [],
      benefitGrants: [],
      contactUnlocks: [],
      studentAccessRequests: [],
      updatedAt: nowIso(),
    };
    await writeStore(cache);
  }

  return cloneStore(cache);
}

async function commitStore(nextStore: MonetizationStore) {
  cache = cloneStore(nextStore);
  writeQueue = writeQueue.then(() => writeStore(nextStore)).catch(() => undefined);
  await writeQueue;
}

async function mutateStore(mutator: (store: MonetizationStore) => void) {
  const store = await loadStore();
  mutator(store);
  store.updatedAt = nowIso();
  await commitStore(store);
}

function addDaysIso(baseIso: string, durationDays: number): string {
  const baseMs = toTimestamp(baseIso);
  const durationMs = Math.max(1, durationDays) * 24 * 60 * 60 * 1000;
  return new Date(baseMs + durationMs).toISOString();
}

export async function setAgentSubscription(input: {
  agentId: string;
  status: AgentSubscriptionStatus;
  source?: AgentSubscriptionSource;
  startsAt?: string;
  endsAt?: string | null;
  note?: string;
}) {
  const agentId = input.agentId.trim();
  if (!agentId) {
    return { ok: false as const, reason: 'invalid_agent' as const };
  }

  const now = nowIso();
  const startsAt = input.startsAt && isIsoDate(input.startsAt) ? input.startsAt : now;
  const endsAt =
    typeof input.endsAt === 'string' ? (isIsoDate(input.endsAt) ? input.endsAt : null) : input.endsAt ?? null;
  const source = input.source ?? 'manual';
  const note = input.note ? normalizeText(input.note) : undefined;
  const record: AgentSubscriptionRecord = {
    id: `agsub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    agentId,
    status: input.status,
    source,
    startsAt,
    endsAt,
    note,
    createdAt: now,
    updatedAt: now,
  };

  await mutateStore((store) => {
    store.agentSubscriptions.unshift(record);
  });

  return { ok: true as const, record };
}

function addDaysFrom(baseIso: string, durationDays: number): string {
  const safeDays = Math.max(1, Math.floor(durationDays || 30));
  const base = toTimestamp(baseIso);
  return new Date(base + safeDays * 24 * 60 * 60 * 1000).toISOString();
}

export async function submitAgentRenewalRequest(input: {
  agentId: string;
  planLabel: string;
  durationDays: number;
  amount: number;
  promoCode?: string;
  paymentMethod: AgentRenewalPaymentMethod;
  paymentReference: string;
  proofImageUrl?: string;
  note?: string;
}) {
  const agentId = input.agentId.trim();
  const planLabel = normalizeText(input.planLabel || '');
  const paymentReference = normalizeText(input.paymentReference || '');
  const promoCode = input.promoCode ? normalizeText(input.promoCode).toUpperCase() : undefined;
  const amount = Math.max(0, Math.round(input.amount || 0));
  const durationDays = Math.max(1, Math.floor(input.durationDays || 30));
  if (!agentId || !planLabel || !paymentReference || amount <= 0) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  const now = nowIso();
  const record: AgentRenewalRequestRecord = {
    id: `agrn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    agentId,
    planLabel,
    durationDays,
    amount,
    promoCode,
    paymentMethod: input.paymentMethod,
    paymentReference,
    proofImageUrl: input.proofImageUrl?.trim() || undefined,
    note: input.note ? normalizeText(input.note) : undefined,
    status: 'pending',
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await mutateStore((store) => {
    store.renewalRequests.unshift(record);
  });

  return { ok: true as const, record };
}

export async function listRecentAgentRenewalRequests(limit = 200) {
  const store = await loadStore();
  return store.renewalRequests
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(1, Math.min(500, Math.floor(limit))))
    .map((entry) => ({ ...entry }));
}

export async function listAgentRenewalRequestsForAgent(agentIdInput: string, limit = 20) {
  const agentId = agentIdInput.trim();
  if (!agentId) {
    return [];
  }
  const store = await loadStore();
  return store.renewalRequests
    .filter((entry) => entry.agentId === agentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(1, Math.min(200, Math.floor(limit))))
    .map((entry) => ({ ...entry }));
}

export async function reviewAgentRenewalRequest(input: {
  requestId: string;
  decision: 'accepted' | 'rejected';
  reviewNote?: string;
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  reviewedBy?: string;
}): Promise<
  | { ok: false; reason: 'invalid_request' | 'not_found' }
  | { ok: true; record: AgentRenewalRequestRecord }
> {
  const requestId = input.requestId.trim();
  if (!requestId) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  let nextRecord: AgentRenewalRequestRecord | null = null;
  await mutateStore((store) => {
    const target = store.renewalRequests.find((entry) => entry.id === requestId);
    if (!target) {
      return;
    }
    if (target.status !== 'pending') {
      nextRecord = { ...target };
      return;
    }
    target.status = input.decision;
    if (input.decision === 'accepted') {
      target.adminPaymentPhone = input.adminPaymentPhone
        ? normalizeText(input.adminPaymentPhone)
        : undefined;
      target.adminPaymentInstructions = input.adminPaymentInstructions
        ? normalizeText(input.adminPaymentInstructions)
        : undefined;
    }
    target.reviewNote = input.reviewNote ? normalizeText(input.reviewNote) : undefined;
    target.reviewedBy = input.reviewedBy?.trim() || 'admin';
    target.reviewedAt = nowIso();
    target.updatedAt = nowIso();
    nextRecord = { ...target };
  });

  if (!nextRecord) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  return { ok: true as const, record: nextRecord as AgentRenewalRequestRecord };
}

export async function submitAgentRenewalTransaction(input: {
  requestId: string;
  transactionId: string;
  proofImageUrl: string;
  note?: string;
}): Promise<
  | { ok: false; reason: 'invalid_request' | 'not_found' }
  | { ok: true; record: AgentRenewalRequestRecord }
> {
  const requestId = input.requestId.trim();
  const transactionId = normalizeText(input.transactionId || '');
  const proofImageUrl = (input.proofImageUrl || '').trim();
  if (!requestId || !transactionId || !proofImageUrl) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  let nextRecord: AgentRenewalRequestRecord | null = null;
  await mutateStore((store) => {
    const target = store.renewalRequests.find((entry) => entry.id === requestId);
    if (!target) {
      return;
    }
    if (target.status !== 'accepted') {
      nextRecord = { ...target };
      return;
    }
    target.agentTransactionId = transactionId;
    target.agentTransactionProofImageUrl = proofImageUrl;
    target.transactionSubmittedAt = nowIso();
    target.note = input.note ? normalizeText(input.note) : target.note;
    target.status = 'transaction_submitted';
    target.updatedAt = nowIso();
    nextRecord = { ...target };
  });

  if (!nextRecord) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  return { ok: true as const, record: nextRecord as AgentRenewalRequestRecord };
}

export async function activateSubscriptionFromRenewal(input: {
  agentId: string;
  durationDays: number;
  note?: string;
}) {
  const agentId = input.agentId.trim();
  if (!agentId) {
    return { ok: false as const, reason: 'invalid_agent' as const };
  }
  const latest = await getLatestAgentSubscription(agentId);
  const now = nowIso();
  const baseline =
    latest?.status === 'active' && latest.endsAt && toTimestamp(latest.endsAt) > Date.now()
      ? latest.endsAt
      : now;
  const endsAt = addDaysFrom(baseline, input.durationDays);
  return setAgentSubscription({
    agentId,
    status: 'active',
    source: 'subscription',
    startsAt: now,
    endsAt,
    note: input.note,
  });
}

export async function activateAgentRenewalRequest(input: {
  requestId: string;
  activatedBy?: string;
  note?: string;
}): Promise<
  | { ok: false; reason: 'invalid_request' | 'not_found' | 'activation_failed' }
  | { ok: true; record: AgentRenewalRequestRecord; subscription: AgentSubscriptionRecord }
> {
  const requestId = input.requestId.trim();
  if (!requestId) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  const store = await loadStore();
  const target = store.renewalRequests.find((entry) => entry.id === requestId);
  if (!target) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  if (target.status !== 'transaction_submitted') {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  const activated = await activateSubscriptionFromRenewal({
    agentId: target.agentId,
    durationDays: target.durationDays,
    note: input.note || `Activated from request ${target.planLabel}`,
  });
  if (!activated.ok) {
    return { ok: false as const, reason: 'activation_failed' as const };
  }

  let nextRecord: AgentRenewalRequestRecord | null = null;
  await mutateStore((nextStore) => {
    const entry = nextStore.renewalRequests.find((item) => item.id === requestId);
    if (!entry) {
      return;
    }
    entry.status = 'activated';
    entry.activatedBy = input.activatedBy?.trim() || 'admin';
    entry.activatedAt = nowIso();
    entry.reviewedAt = entry.reviewedAt || nowIso();
    entry.reviewedBy = entry.reviewedBy || input.activatedBy?.trim() || 'admin';
    if (input.note) {
      entry.reviewNote = normalizeText(input.note);
    }
    entry.updatedAt = nowIso();
    nextRecord = { ...entry };
  });

  if (!nextRecord) {
    return { ok: false as const, reason: 'not_found' as const };
  }

  return { ok: true as const, record: nextRecord, subscription: activated.record };
}

export async function grantAgentSubscriptionBenefit(input: {
  agentId: string;
  benefitType: 'trial' | 'promo';
  durationDays: number;
  promoCode?: string;
  note?: string;
  createdBy?: string;
}) {
  const agentId = input.agentId.trim();
  if (!agentId) {
    return { ok: false as const, reason: 'invalid_agent' as const };
  }

  const latest = await getLatestAgentSubscription(agentId);
  const now = nowIso();
  const baseline =
    latest?.status === 'active' && latest.endsAt && toTimestamp(latest.endsAt) > Date.now()
      ? latest.endsAt
      : now;
  const durationDays = Math.max(1, Math.floor(input.durationDays || 30));
  const endsAt = addDaysFrom(baseline, durationDays);
  const promoCode = input.promoCode ? normalizeText(input.promoCode).toUpperCase() : undefined;
  const note = input.note ? normalizeText(input.note) : undefined;

  const sub = await setAgentSubscription({
    agentId,
    status: 'active',
    source: input.benefitType === 'trial' ? 'trial' : 'manual',
    startsAt: now,
    endsAt,
    note:
      input.benefitType === 'promo'
        ? `${note ? `${note} | ` : ''}Promo ${promoCode || ''}`.trim()
        : note,
  });
  if (!sub.ok) {
    return sub;
  }

  const record: AgentBenefitGrantRecord = {
    id: `agbenefit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    agentId,
    benefitType: input.benefitType,
    durationDays,
    promoCode,
    note,
    startsAt: now,
    endsAt,
    createdBy: input.createdBy?.trim() || 'admin',
    createdAt: now,
    updatedAt: now,
  };
  await mutateStore((store) => {
    store.benefitGrants.unshift(record);
  });

  return { ok: true as const, record, subscription: sub.record };
}

export async function listRecentAgentBenefitGrants(limit = 200) {
  const store = await loadStore();
  return store.benefitGrants
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(1, Math.min(500, Math.floor(limit))))
    .map((entry) => ({ ...entry }));
}

export async function grantContactUnlock(input: {
  viewerKey: string;
  scope: ContactUnlockScope;
  listingId?: string;
  durationDays?: number;
  source?: ContactUnlockSource;
  note?: string;
}) {
  const viewerKey = normalizeViewerKey(input.viewerKey);
  if (!viewerKey) {
    return { ok: false as const, reason: 'invalid_viewer' as const };
  }
  if (input.scope === 'listing' && !input.listingId?.trim()) {
    return { ok: false as const, reason: 'invalid_listing' as const };
  }

  const now = nowIso();
  const durationDays = Math.max(1, Math.floor(input.durationDays ?? 30));
  const unlock: ContactUnlockRecord = {
    id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    viewerKey,
    scope: input.scope,
    listingId: input.scope === 'listing' ? input.listingId?.trim() : undefined,
    source: input.source ?? 'manual',
    startsAt: now,
    endsAt: addDaysIso(now, durationDays),
    note: input.note ? normalizeText(input.note) : undefined,
    createdAt: now,
    updatedAt: now,
  };

  await mutateStore((store) => {
    store.contactUnlocks.unshift(unlock);
  });

  return { ok: true as const, unlock };
}

export async function isAgentSubscriptionActive(agentIdInput: string): Promise<boolean> {
  const agentId = agentIdInput.trim();
  if (!agentId) {
    return false;
  }
  const store = await loadStore();
  const nowMs = Date.now();
  const latest = store.agentSubscriptions.find((entry) => entry.agentId === agentId);
  const computed = computeEffectiveSubscriptionStatus(latest || null, nowMs);
  return computed.isActive && isActiveWindow(latest?.startsAt || nowIso(), latest?.endsAt || null, nowMs);
}

export async function getLatestAgentSubscription(agentIdInput: string): Promise<AgentSubscriptionRecord | null> {
  const agentId = agentIdInput.trim();
  if (!agentId) {
    return null;
  }
  const store = await loadStore();
  const latest = store.agentSubscriptions.find((entry) => entry.agentId === agentId) || null;
  return latest ? { ...latest } : null;
}

export async function getAgentSubscriptionSnapshot(agentIdInput: string) {
  const latest = await getLatestAgentSubscription(agentIdInput);
  const computed = computeEffectiveSubscriptionStatus(latest);
  return {
    latest,
    isActive: computed.isActive,
    effectiveStatus: computed.effectiveStatus,
    daysLeft: computed.daysLeft,
  };
}

export function evaluateSubscriptionRecord(record: AgentSubscriptionRecord | null) {
  const computed = computeEffectiveSubscriptionStatus(record);
  return {
    effectiveStatus: computed.effectiveStatus,
    daysLeft: computed.daysLeft,
    isActive: computed.isActive,
  };
}

export async function getContactUnlockMap(
  viewerKeyInput: string,
  listingIds: string[]
): Promise<Map<string, boolean>> {
  const normalizedViewerKey = normalizeViewerKey(viewerKeyInput);
  const result = new Map<string, boolean>();
  listingIds.forEach((listingId) => {
    result.set(listingId, false);
  });

  if (!normalizedViewerKey || listingIds.length === 0) {
    return result;
  }

  const store = await loadStore();
  const nowMs = Date.now();
  const activeUnlocks = store.contactUnlocks.filter(
    (entry) =>
      entry.viewerKey === normalizedViewerKey && isActiveWindow(entry.startsAt, entry.endsAt, nowMs)
  );
  const hasGlobal = activeUnlocks.some((entry) => entry.scope === 'global');
  if (hasGlobal) {
    listingIds.forEach((listingId) => result.set(listingId, true));
    return result;
  }

  const unlockedListingIds = new Set(
    activeUnlocks.filter((entry) => entry.scope === 'listing' && entry.listingId).map((entry) => entry.listingId as string)
  );
  listingIds.forEach((listingId) => {
    result.set(listingId, unlockedListingIds.has(listingId));
  });
  return result;
}

export async function getContactUnlocksForViewer(viewerKeyInput: string) {
  const viewerKey = normalizeViewerKey(viewerKeyInput);
  if (!viewerKey) {
    return [];
  }
  const store = await loadStore();
  return store.contactUnlocks
    .filter((entry) => entry.viewerKey === viewerKey)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((entry) => ({ ...entry }));
}

export async function listLatestAgentSubscriptions() {
  const store = await loadStore();
  const latestByAgent = new Map<string, AgentSubscriptionRecord>();
  store.agentSubscriptions
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .forEach((entry) => {
      if (!latestByAgent.has(entry.agentId)) {
        latestByAgent.set(entry.agentId, { ...entry });
      }
    });
  return Array.from(latestByAgent.values()).sort((a, b) => a.agentId.localeCompare(b.agentId));
}

export async function listRecentContactUnlocks(limit = 100) {
  const store = await loadStore();
  return store.contactUnlocks
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(1, Math.min(500, Math.floor(limit))))
    .map((entry) => ({ ...entry }));
}

export async function submitStudentAccessRequest(input: {
  viewerKey: string;
  actorType: 'guest' | 'student';
  studentEmail?: string;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  planId: StudentAccessPlanId;
  planLabel: string;
  durationDays: number;
  amount: number;
  paymentReference: string;
  note?: string;
}) {
  let viewerKey = normalizeViewerKey(input.viewerKey);
  const planLabel = normalizeText(input.planLabel || '');
  const paymentReference = normalizeText(input.paymentReference || '');
  const amount = Math.max(0, Math.round(input.amount || 0));
  const durationDays = Math.max(1, Math.floor(input.durationDays || 7));
  if (!viewerKey || !planLabel || !paymentReference || amount <= 0) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  let accessCode: string | undefined;
  if (input.actorType === 'guest' && input.planId === 'guest_7day') {
    const rawViewerKey = viewerKey;
    if (rawViewerKey.startsWith('guest:')) {
      const rawCode = rawViewerKey.slice('guest:'.length);
      if (isGuestAccessCode(rawCode)) {
        accessCode = rawCode;
      }
    }
    if (!accessCode) {
      accessCode = createGuestAccessCode();
    }
    viewerKey = `guest:${accessCode}`;
  }

  const now = nowIso();
  const record: StudentAccessRequestRecord = {
    id: `streq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    viewerKey,
    accessCode,
    actorType: input.actorType,
    studentEmail: input.studentEmail ? normalizeViewerKey(input.studentEmail) : undefined,
    guestName: input.guestName ? normalizeText(input.guestName) : undefined,
    guestPhone: input.guestPhone ? normalizeText(input.guestPhone) : undefined,
    guestEmail: input.guestEmail ? normalizeViewerKey(input.guestEmail) : undefined,
    planId: input.planId,
    planLabel,
    durationDays,
    amount,
    paymentReference,
    note: input.note ? normalizeText(input.note) : undefined,
    status: 'pending',
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await mutateStore((store) => {
    store.studentAccessRequests.unshift(record);
  });

  return { ok: true as const, record };
}

export async function listStudentAccessRequestsForViewer(viewerKeyInput: string, limit = 20) {
  const viewerKey = normalizeViewerKey(viewerKeyInput);
  if (!viewerKey) {
    return [];
  }
  const store = await loadStore();
  return store.studentAccessRequests
    .filter((entry) => {
      if (entry.viewerKey === viewerKey) {
        return true;
      }
      if (entry.accessCode) {
        return normalizeViewerKey(`guest:${entry.accessCode}`) === viewerKey;
      }
      return false;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(1, Math.min(200, Math.floor(limit))))
    .map((entry) => ({ ...entry }));
}

export async function listRecentStudentAccessRequests(limit = 300) {
  const store = await loadStore();
  return store.studentAccessRequests
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(1, Math.min(500, Math.floor(limit))))
    .map((entry) => ({ ...entry }));
}

export async function reviewStudentAccessRequest(input: {
  requestId: string;
  decision: 'accepted' | 'rejected';
  reviewNote?: string;
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  reviewedBy?: string;
}): Promise<
  | { ok: false; reason: 'invalid_request' | 'not_found' }
  | { ok: true; record: StudentAccessRequestRecord }
> {
  const requestId = input.requestId.trim();
  if (!requestId) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }
  let nextRecord: StudentAccessRequestRecord | null = null;
  await mutateStore((store) => {
    const target = store.studentAccessRequests.find((entry) => entry.id === requestId);
    if (!target) {
      return;
    }
    if (target.status !== 'pending') {
      nextRecord = { ...target };
      return;
    }
    target.status = input.decision;
    if (input.decision === 'accepted') {
      target.adminPaymentPhone = input.adminPaymentPhone
        ? normalizeText(input.adminPaymentPhone)
        : undefined;
      target.adminPaymentInstructions = input.adminPaymentInstructions
        ? normalizeText(input.adminPaymentInstructions)
        : undefined;
    }
    target.reviewNote = input.reviewNote ? normalizeText(input.reviewNote) : undefined;
    target.reviewedBy = input.reviewedBy?.trim() || 'admin';
    target.reviewedAt = nowIso();
    target.updatedAt = nowIso();
    nextRecord = { ...target };
  });
  if (!nextRecord) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  return { ok: true as const, record: nextRecord };
}

export async function submitStudentAccessTransaction(input: {
  requestId: string;
  transactionId: string;
  proofImageUrl: string;
}): Promise<
  | { ok: false; reason: 'invalid_request' | 'not_found' }
  | { ok: true; record: StudentAccessRequestRecord }
> {
  const requestId = input.requestId.trim();
  const transactionId = normalizeText(input.transactionId || '');
  const proofImageUrl = (input.proofImageUrl || '').trim();
  if (!requestId || !transactionId || !proofImageUrl) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  let nextRecord: StudentAccessRequestRecord | null = null;
  await mutateStore((store) => {
    const target = store.studentAccessRequests.find((entry) => entry.id === requestId);
    if (!target) {
      return;
    }
    if (target.status !== 'accepted') {
      nextRecord = { ...target };
      return;
    }
    target.studentTransactionId = transactionId;
    target.studentTransactionProofImageUrl = proofImageUrl;
    target.transactionSubmittedAt = nowIso();
    target.status = 'transaction_submitted';
    target.updatedAt = nowIso();
    nextRecord = { ...target };
  });
  if (!nextRecord) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  return { ok: true as const, record: nextRecord };
}

export async function activateStudentAccessRequest(input: {
  requestId: string;
  activatedBy?: string;
}): Promise<
  | { ok: false; reason: 'invalid_request' | 'not_found' | 'activation_failed' }
  | { ok: true; record: StudentAccessRequestRecord; unlock: ContactUnlockRecord }
> {
  const requestId = input.requestId.trim();
  if (!requestId) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }
  const store = await loadStore();
  const target = store.studentAccessRequests.find((entry) => entry.id === requestId);
  if (!target) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  if (target.status !== 'transaction_submitted') {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  let activationViewerKey = target.viewerKey;
  let finalAccessCode = target.accessCode;
  if (target.actorType === 'guest' && target.planId === 'guest_7day') {
    if (!finalAccessCode) {
      finalAccessCode = createGuestAccessCode();
    }
    activationViewerKey = `guest:${finalAccessCode}`;
  }

  const grant = await grantContactUnlock({
    viewerKey: activationViewerKey,
    scope: 'global',
    durationDays: target.durationDays,
    source: 'payment',
    note: `Student access activation (${target.planLabel})`,
  });
  if (!grant.ok) {
    return { ok: false as const, reason: 'activation_failed' as const };
  }

  let nextRecord: StudentAccessRequestRecord | null = null;
  await mutateStore((nextStore) => {
    const entry = nextStore.studentAccessRequests.find((item) => item.id === requestId);
    if (!entry) {
      return;
    }
    if (finalAccessCode) {
      entry.accessCode = finalAccessCode;
      entry.viewerKey = activationViewerKey;
    }
    entry.status = 'activated';
    entry.activatedBy = input.activatedBy?.trim() || 'admin';
    entry.activatedAt = nowIso();
    entry.reviewedAt = entry.reviewedAt || nowIso();
    entry.reviewedBy = entry.reviewedBy || input.activatedBy?.trim() || 'admin';
    entry.updatedAt = nowIso();
    nextRecord = { ...entry };
  });

  if (!nextRecord) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  return { ok: true as const, record: nextRecord, unlock: grant.unlock };
}
