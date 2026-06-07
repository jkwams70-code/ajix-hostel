import { randomUUID } from 'crypto';
import { getDatabase } from '@/server/database';

export type AgentSubscriptionStatus = 'active' | 'inactive';
export type AgentSubscriptionSource = 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
export type AgentSubscriptionEffectiveStatus = 'active' | 'due_soon' | 'expired' | 'inactive';
export type AgentRenewalRequestStatus = 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
export type AgentRenewalPaymentMethod = 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
export type ContactUnlockScope = 'global' | 'listing';

export type AgentSubscriptionRecord = {
  id: string;
  agentId: string;
  status: AgentSubscriptionStatus;
  source: AgentSubscriptionSource;
  planLabel: string;
  startsAt: string;
  endsAt: string | null;
  updatedAt: string;
  note?: string;
};

export type AgentRenewalRequestRecord = {
  id: string;
  agentId: string;
  planLabel: string;
  durationDays: number;
  amount: number;
  status: AgentRenewalRequestStatus;
  paymentMethod: AgentRenewalPaymentMethod;
  paymentReference: string;
  proofImageUrl?: string;
  note?: string;
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  agentTransactionId?: string;
  agentTransactionProofImageUrl?: string;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewedBy?: string;
  reviewNote?: string;
  transactionSubmittedAt?: string | null;
  activatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StudentSubscriptionRequestRecord = {
  id: string;
  studentEmail: string;
  planLabel: string;
  amount: number;
  status: string;
  submittedAt: string;
};

export type ContactUnlockRecord = {
  id: string;
  viewerKey: string;
  scope: ContactUnlockScope;
  listingId?: string;
  source: string;
  note?: string;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function nowIso(): string {
  return new Date().toISOString();
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isActiveStatus(status: string, endsAt: string | null): boolean {
  if (status !== 'active') {
    return false;
  }
  const expires = parseDate(endsAt);
  return expires === null || expires.getTime() > Date.now();
}

export function normalizeViewerKey(raw: unknown) {
  return String(raw || '').trim().toLowerCase();
}

export function evaluateSubscriptionRecord(record: AgentSubscriptionRecord | { status?: string; endsAt?: string | null } | null) {
  if (!record) {
    return { effectiveStatus: 'inactive' as const, daysLeft: null, isActive: false };
  }

  const active = isActiveStatus(String((record as any).status || ''), (record as any).endsAt ?? null);
  let effectiveStatus: AgentSubscriptionEffectiveStatus = 'inactive';
  if (record.status !== 'active') {
    effectiveStatus = 'inactive';
  } else if (!record.endsAt) {
    effectiveStatus = 'active';
  } else {
    const expires = parseDate(record.endsAt);
    if (!expires) {
      effectiveStatus = 'active';
    } else if (expires.getTime() < Date.now()) {
      effectiveStatus = 'expired';
    } else if (expires.getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000) {
      effectiveStatus = 'due_soon';
    } else {
      effectiveStatus = 'active';
    }
  }

  const daysLeft = active && record.endsAt ? Math.max(0, Math.ceil((parseDate(record.endsAt)!.getTime() - Date.now()) / (24 * 60 * 60 * 1000))) : null;

  return {
    effectiveStatus,
    daysLeft,
    isActive: active,
  };
}

export async function getAgentSubscriptionRecord(agentId: string) {
  const normalizedAgentId = String(agentId || '').trim();
  if (!normalizedAgentId) {
    return null;
  }

  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT agentId AS id, agentId, status, source, planLabel, startsAt, endsAt, updatedAt, note
       FROM agent_subscriptions
       WHERE agentId = ?`
    )
    .get(normalizedAgentId) as AgentSubscriptionRecord | undefined;

  return row ?? null;
}

export async function getStudentSubscriptionRecord(viewerKey: string) {
  const normalizedViewerKey = normalizeViewerKey(viewerKey);
  if (!normalizedViewerKey) {
    return null;
  }

  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT viewerKey AS id, viewerKey, status, source, planLabel, startsAt, endsAt, updatedAt
       FROM student_subscriptions
       WHERE viewerKey = ?`
    )
    .get(normalizedViewerKey) as { viewerKey: string; status: string; source: string; planLabel: string; startsAt: string; endsAt: string | null; updatedAt: string } | undefined;

  return row ? { ...row } : null;
}

export async function setAgentSubscription(input: {
  agentId: string;
  status: AgentSubscriptionStatus;
  source?: AgentSubscriptionSource;
  planLabel?: string;
  startsAt?: string;
  endsAt?: string | null;
  note?: string;
}) {
  const agentId = String(input.agentId || '').trim();
  if (!agentId) {
    return { ok: false as const, reason: 'invalid_agent_id' as const };
  }

  const planLabel = String(input.planLabel || 'free').trim() || 'free';
  const startsAt = String(input.startsAt || nowIso()).trim();
  const endsAt = input.endsAt ? String(input.endsAt).trim() : null;
  const updatedAt = nowIso();

  const db = getDatabase();
  db.prepare(
    `INSERT INTO agent_subscriptions (agentId, status, source, planLabel, startsAt, endsAt, updatedAt, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(agentId) DO UPDATE SET
       status = excluded.status,
       source = excluded.source,
       planLabel = excluded.planLabel,
       startsAt = excluded.startsAt,
       endsAt = excluded.endsAt,
       updatedAt = excluded.updatedAt,
       note = excluded.note`
  ).run(agentId, input.status, input.source || 'manual', planLabel, startsAt, endsAt, updatedAt, input.note || null);

  return { ok: true as const, agentId };
}

export async function submitAgentRenewalRequest(input: {
  agentId: string;
  planLabel: string;
  durationDays: number;
  amount: number;
  paymentMethod: AgentRenewalPaymentMethod;
  paymentReference: string;
  note?: string;
}) {
  const agentId = String(input.agentId || '').trim();
  const planLabel = String(input.planLabel || '').trim();
  const paymentReference = String(input.paymentReference || '').trim();
  if (!agentId || !planLabel || !paymentReference) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  const now = nowIso();
  const requestId = randomUUID();
  const durationDays = Math.max(1, Number(input.durationDays) || 365);
  const amount = Math.max(0, Number(input.amount) || 0);

  const db = getDatabase();
  db.prepare(
    `INSERT INTO agent_renewal_requests (
      id,
      agentId,
      planLabel,
      durationDays,
      amount,
      status,
      paymentMethod,
      paymentReference,
      proofImageUrl,
      note,
      submittedAt,
      createdAt,
      updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    requestId,
    agentId,
    planLabel,
    durationDays,
    amount,
    'pending',
    input.paymentMethod,
    paymentReference,
    null,
    input.note || null,
    now,
    now,
    now
  );

  return { ok: true as const, requestId };
}

export async function submitAgentRenewalTransaction(input: {
  requestId: string;
  transactionId: string;
  proofImageUrl: string;
  note?: string;
}) {
  const requestId = String(input.requestId || '').trim();
  if (!requestId) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  const now = nowIso();
  const db = getDatabase();
  const existing = db
    .prepare(
      `SELECT id, agentId, status FROM agent_renewal_requests WHERE id = ?`
    )
    .get(requestId) as { id: string; agentId: string; status: string } | undefined;

  if (!existing) {
    return { ok: false as const, reason: 'request_not_found' as const };
  }
  if (existing.status !== 'accepted') {
    return { ok: false as const, reason: 'invalid_state' as const };
  }

  const nextStatus: AgentRenewalRequestStatus = 'transaction_submitted';
  db.prepare(
    `UPDATE agent_renewal_requests SET
       status = ?,
       agentTransactionId = ?,
       agentTransactionProofImageUrl = ?,
       transactionSubmittedAt = ?,
       note = COALESCE(?, note),
       updatedAt = ?
     WHERE id = ?`
  ).run(nextStatus, input.transactionId.trim(), input.proofImageUrl.trim(), now, input.note || null, now, requestId);

  return { ok: true as const, agentId: existing.agentId } as const;
}

export async function listRecentAgentRenewalRequests(_limit = 200) {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT * FROM agent_renewal_requests ORDER BY updatedAt DESC LIMIT ?`
    )
    .all(_limit) as AgentRenewalRequestRecord[];
  return rows;
}

export async function listAgentRenewalRequestsForAgent(agentId: string, _limit = 20) {
  const normalizedAgentId = String(agentId || '').trim();
  if (!normalizedAgentId) {
    return [];
  }

  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT * FROM agent_renewal_requests WHERE agentId = ? ORDER BY updatedAt DESC LIMIT ?`
    )
    .all(normalizedAgentId, _limit) as AgentRenewalRequestRecord[];
  return rows;
}

export async function reviewAgentRenewalRequest(input: {
  requestId: string;
  decision: 'accepted' | 'rejected';
  reviewNote?: string;
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  reviewedBy?: string;
}) {
  const requestId = String(input.requestId || '').trim();
  if (!requestId) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  const now = nowIso();
  const db = getDatabase();
  const existing = db
    .prepare(`SELECT id, status, agentId FROM agent_renewal_requests WHERE id = ?`)
    .get(requestId) as { id: string; status: string; agentId: string } | undefined;

  if (!existing || existing.status !== 'pending') {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  if (input.decision === 'accepted') {
    // When accepting, store payment details
    db.prepare(
      `UPDATE agent_renewal_requests SET
         status = ?,
         reviewedAt = ?,
         reviewedBy = ?,
         reviewNote = ?,
         adminPaymentPhone = ?,
         adminPaymentInstructions = ?,
         updatedAt = ?
       WHERE id = ?`
    ).run(
      input.decision,
      now,
      input.reviewedBy || 'admin',
      input.reviewNote || null,
      input.adminPaymentPhone || null,
      input.adminPaymentInstructions || null,
      now,
      requestId
    );
  } else {
    // When rejecting, just update status and note (no payment details)
    db.prepare(
      `UPDATE agent_renewal_requests SET
         status = ?,
         reviewedAt = ?,
         reviewedBy = ?,
         reviewNote = ?,
         updatedAt = ?
       WHERE id = ?`
    ).run(input.decision, now, input.reviewedBy || 'admin', input.reviewNote || null, now, requestId);
  }

  return { ok: true as const, agentId: existing.agentId } as const;
}

export async function activateAgentRenewalRequest(input: {
  requestId: string;
  activatedBy?: string;
  note?: string;
}) {
  const requestId = String(input.requestId || '').trim();
  if (!requestId) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  const now = nowIso();
  const db = getDatabase();
  const request = db
    .prepare(`SELECT * FROM agent_renewal_requests WHERE id = ?`)
    .get(requestId) as AgentRenewalRequestRecord | undefined;

  if (!request || request.status === 'rejected' || request.status === 'activated') {
    return { ok: false as const, reason: 'invalid_request' as const };
  }
  if (request.status !== 'transaction_submitted') {
    return { ok: false as const, reason: 'invalid_request' as const };
  }

  const endsAt = new Date(Date.now() + Math.max(1, Number(request.durationDays) || 365) * 24 * 60 * 60 * 1000).toISOString();

  const subscriptionResult = await setAgentSubscription({
    agentId: request.agentId,
    status: 'active',
    source: 'subscription',
    planLabel: request.planLabel,
    startsAt: now,
    endsAt,
    note: input.note,
  });

  if (!subscriptionResult.ok) {
    return { ok: false as const, reason: 'subscription_failed' as const };
  }

  db.prepare(
    `UPDATE agent_renewal_requests SET
       status = 'activated',
       activatedAt = ?,
       updatedAt = ?
     WHERE id = ?`
  ).run(now, now, requestId);

  return { ok: true as const, agentId: request.agentId } as const;
}

export async function listLatestAgentSubscriptions(_limit = 200) {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT agentId AS id, agentId, status, source, planLabel, startsAt, endsAt, updatedAt, note
       FROM agent_subscriptions
       ORDER BY updatedAt DESC LIMIT ?`
    )
    .all(_limit) as AgentSubscriptionRecord[];
  return rows;
}

export async function listRecentAgentBenefitGrants(_limit = 200) {
  return [];
}

export async function grantAgentSubscriptionBenefit(input: {
  agentId: string;
  benefitType: 'trial' | 'promo';
  durationDays: number;
  promoCode?: string;
  note?: string;
}): Promise<{ ok: true; agentId: string } | { ok: false; reason: string }> {
  const agentId = String(input.agentId || '').trim();
  if (!agentId) {
    return { ok: false as const, reason: 'invalid_agent_id' as const };
  }

  const durationDays = Math.max(1, Number(input.durationDays) || 1);
  const now = nowIso();
  const endsAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
  const latest = await getAgentSubscriptionRecord(agentId);
  const currentPlanLabel = latest?.planLabel?.trim() || 'Pro';

  const subscriptionResult = await setAgentSubscription({
    agentId,
    status: 'active',
    source: input.benefitType,
    planLabel: currentPlanLabel,
    startsAt: now,
    endsAt,
    note: input.note,
  });

  if (!subscriptionResult.ok) {
    return { ok: false as const, reason: 'subscription_failed' as const };
  }

  return { ok: true as const, agentId } as const;
}

export async function submitStudentSubscriptionRequest(_input: any) {
  const input = _input || {};
  const studentEmail = String(input.studentEmail || '').trim().toLowerCase();
  const planLabel = String(input.planLabel || '').trim();
  const durationDays = Math.max(1, Number(input.durationDays) || 365);
  const amount = Math.max(0, Number(input.amount) || 0);
  const paymentMethod = String(input.paymentMethod || 'mobile_money');
  const paymentReference = String(input.paymentReference || `STD-${Date.now()}`).trim();
  if (!studentEmail || !planLabel) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  const now = nowIso();
  const id = randomUUID();
  const db = getDatabase();
  db.prepare(
    `INSERT INTO student_subscription_requests (
      id, studentEmail, planLabel, durationDays, amount, status, paymentMethod, paymentReference, proofImageUrl, note, submittedAt, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, studentEmail, planLabel, durationDays, amount, 'pending', paymentMethod, paymentReference, null, input.note || null, now, now, now);

  return { ok: true as const, record: { id, studentEmail, planLabel, durationDays, amount, status: 'pending', submittedAt: now } };
}
export async function getStudentSubscriptionRequests(
  _studentEmail: string
): Promise<
  Array<{
    id: string;
    studentEmail: string;
    planLabel: string;
    durationDays: number;
    amount: number;
    status: string;
    paymentMethod: string;
    paymentReference: string;
    proofImageUrl?: string | null;
    note?: string | null;
    adminPaymentPhone?: string | null;
    adminPaymentInstructions?: string | null;
    transactionId?: string | null;
    transactionProofImageUrl?: string | null;
    submittedAt: string;
    reviewedAt?: string | null;
    reviewedBy?: string | null;
    reviewNote?: string | null;
    transactionSubmittedAt?: string | null;
    activatedAt?: string | null;
    createdAt: string;
    updatedAt: string;
  }>
> {
  const email = String(_studentEmail || '').trim().toLowerCase();
  if (!email) return [];
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT * FROM student_subscription_requests WHERE studentEmail = ? ORDER BY createdAt DESC`
    )
    .all(email) as Array<{
    id: string;
    studentEmail: string;
    planLabel: string;
    durationDays: number;
    amount: number;
    status: string;
    paymentMethod: string;
    paymentReference: string;
    proofImageUrl?: string | null;
    note?: string | null;
    adminPaymentPhone?: string | null;
    adminPaymentInstructions?: string | null;
    transactionId?: string | null;
    transactionProofImageUrl?: string | null;
    submittedAt: string;
    reviewedAt?: string | null;
    reviewedBy?: string | null;
    reviewNote?: string | null;
    transactionSubmittedAt?: string | null;
    activatedAt?: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  return rows;
}
export async function submitStudentSubscriptionTransaction(_input: any) {
  const input = _input || {};
  const requestId = String(input.requestId || '').trim();
  const transactionId = String(input.transactionId || '').trim();
  const proofImageUrl = String(input.proofImageUrl || '').trim();
  if (!requestId || !transactionId || !proofImageUrl) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }
  const now = nowIso();
  const db = getDatabase();
  const existing = db
    .prepare(`SELECT id, status FROM student_subscription_requests WHERE id = ?`)
    .get(requestId) as { id: string; status: string } | undefined;
  if (!existing || existing.status !== 'accepted') {
    // allow submission if accepted by admin
    // if still pending, reject
    if (!existing) return { ok: false as const, reason: 'not_found' as const };
    return { ok: false as const, reason: 'invalid_state' as const };
  }
  db.prepare(
    `UPDATE student_subscription_requests SET transactionId = ?, transactionProofImageUrl = ?, transactionSubmittedAt = ?, status = ?, updatedAt = ? WHERE id = ?`
  ).run(transactionId, proofImageUrl, now, 'transaction_submitted', now, requestId);
  return { ok: true as const };
}
export async function listRecentStudentSubscriptionRequests(_limit = 200) {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, studentEmail, planLabel, durationDays, amount, status, paymentMethod, paymentReference, proofImageUrl, note, adminPaymentPhone, adminPaymentInstructions, transactionId, transactionProofImageUrl, submittedAt, reviewedAt, reviewedBy, reviewNote, transactionSubmittedAt, activatedAt, createdAt, updatedAt FROM student_subscription_requests ORDER BY updatedAt DESC LIMIT ?`
    )
    .all(_limit) as Array<{
      id: string;
      studentEmail: string;
      planLabel: string;
      durationDays: number;
      amount: number;
      status: string;
      paymentMethod: string;
      paymentReference: string;
      proofImageUrl?: string | null;
      note?: string | null;
      adminPaymentPhone?: string | null;
      adminPaymentInstructions?: string | null;
      transactionId?: string | null;
      transactionProofImageUrl?: string | null;
      submittedAt: string;
      reviewedAt?: string | null;
      reviewedBy?: string | null;
      reviewNote?: string | null;
      transactionSubmittedAt?: string | null;
      activatedAt?: string | null;
      createdAt: string;
      updatedAt: string;
    }>;
  return rows;
}
export async function reviewStudentSubscriptionRequest(_input: any) {
  const input = _input || {};
  const requestId = String(input.requestId || '').trim();
  const decision = input.decision === 'accepted' ? 'accepted' : 'rejected';
  if (!requestId) return { ok: false as const, reason: 'invalid_request' as const };
  const now = nowIso();
  const db = getDatabase();
  const existing = db
    .prepare(`SELECT id, status FROM student_subscription_requests WHERE id = ?`)
    .get(requestId) as { id: string; status: string } | undefined;
  if (!existing || existing.status !== 'pending') return { ok: false as const, reason: 'invalid_request' as const };
  if (decision === 'accepted') {
    db.prepare(
      `UPDATE student_subscription_requests SET status = ?, reviewedAt = ?, reviewedBy = ?, reviewNote = ?, adminPaymentPhone = ?, adminPaymentInstructions = ?, updatedAt = ? WHERE id = ?`
    ).run('accepted', now, input.reviewedBy || 'admin', input.reviewNote || null, input.adminPaymentPhone || null, input.adminPaymentInstructions || null, now, requestId);
  } else {
    db.prepare(`UPDATE student_subscription_requests SET status = ?, reviewedAt = ?, reviewedBy = ?, reviewNote = ?, updatedAt = ? WHERE id = ?`).run('rejected', now, input.reviewedBy || 'admin', input.reviewNote || null, now, requestId);
  }
  return { ok: true as const };
}
export async function activateStudentSubscriptionRequest(_input: any) {
  const input = _input || {};
  const requestId = String(input.requestId || '').trim();
  if (!requestId) return { ok: false as const, reason: 'invalid_request' as const };
  const now = nowIso();
  const db = getDatabase();
  const request = db.prepare(`SELECT * FROM student_subscription_requests WHERE id = ?`).get(requestId) as
    | {
        studentEmail: string;
        durationDays: number;
        status: string;
        planLabel: string;
      }
    | undefined;
  if (!request || (request.status !== 'transaction_submitted' && request.status !== 'accepted')) {
    return { ok: false as const, reason: 'invalid_request' as const };
  }
  const viewerKey = `student:${normalizeViewerKey(request.studentEmail)}`;
  const durationDays = Number(request.durationDays) || 365;
  const endsAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO student_subscriptions (viewerKey, status, source, planLabel, startsAt, endsAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(viewerKey) DO UPDATE SET status = excluded.status, source = excluded.source, planLabel = excluded.planLabel, startsAt = excluded.startsAt, endsAt = excluded.endsAt, updatedAt = excluded.updatedAt`
  ).run(viewerKey, 'active', 'subscription', request.planLabel, now, endsAt, now);
  db.prepare(`UPDATE student_subscription_requests SET status = ?, activatedAt = ?, updatedAt = ? WHERE id = ?`).run('activated', now, now, requestId);
  return { ok: true as const };
}

export async function listLatestStudentSubscriptions(_limit = 200) {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT viewerKey AS id, viewerKey, status, source, planLabel, startsAt, endsAt, updatedAt
       FROM student_subscriptions
       ORDER BY updatedAt DESC LIMIT ?`
    )
    .all(_limit) as Array<{
      id: string;
      viewerKey: string;
      status: string;
      source: string;
      planLabel: string;
      startsAt: string;
      endsAt: string | null;
      updatedAt: string;
    }>;
  return rows;
}

export async function repairMissingStudentUnlocks() {
  return { ok: true as const, added: 0 } as const;
}

export async function listRecentContactUnlocks(_limit = 100) {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, viewerKey, scope, listingId, source, note, startsAt, endsAt, createdAt, updatedAt
       FROM contact_unlocks
       ORDER BY updatedAt DESC LIMIT ?`
    )
    .all(_limit) as ContactUnlockRecord[];
  return rows;
}

export async function grantContactUnlock(input: {
  viewerKey: string;
  scope: ContactUnlockScope;
  listingId?: string;
  durationDays?: number;
  source?: string;
  note?: string;
}) {
  const viewerKey = normalizeViewerKey(input.viewerKey);
  if (!viewerKey) {
    return { ok: false as const, reason: 'invalid_viewer_key' as const };
  }
  if (input.scope !== 'global' && input.scope !== 'listing') {
    return { ok: false as const, reason: 'invalid_scope' as const };
  }
  if (input.scope === 'listing' && !input.listingId) {
    return { ok: false as const, reason: 'listing_id_required' as const };
  }

  const startsAt = nowIso();
  const durationDays = Math.max(1, Number(input.durationDays) || 7);
  const endsAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
  const id = randomUUID();
  const updatedAt = startsAt;
  const createdAt = startsAt;
  const source = String(input.source || 'manual').trim() || 'manual';

  const db = getDatabase();
  db.prepare(
    `INSERT INTO contact_unlocks (
      id,
      viewerKey,
      scope,
      listingId,
      source,
      note,
      startsAt,
      endsAt,
      createdAt,
      updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    viewerKey,
    input.scope,
    input.listingId || null,
    source,
    input.note || null,
    startsAt,
    endsAt,
    createdAt,
    updatedAt
  );

  const unlock: ContactUnlockRecord = {
    id,
    viewerKey,
    scope: input.scope,
    listingId: input.listingId,
    source,
    note: input.note,
    startsAt,
    endsAt,
    createdAt,
    updatedAt,
  };

  return { ok: true as const, unlock };
}

export async function getContactUnlockMap(viewerKeyInput: string, listingIds: string[]) {
  const viewerKey = normalizeViewerKey(viewerKeyInput);
  const map = new Map<string, boolean>();
  listingIds.forEach((id) => map.set(id, false));
  if (!viewerKey || listingIds.length === 0) {
    return map;
  }

  const now = nowIso();
  const db = getDatabase();
  const unlocks = db
    .prepare(
      `SELECT id, viewerKey, scope, listingId, source, note, startsAt, endsAt, createdAt, updatedAt
       FROM contact_unlocks
       WHERE viewerKey = ?
         AND (endsAt IS NULL OR endsAt > ?)`
    )
    .all(viewerKey, now) as ContactUnlockRecord[];

  const hasGlobal = unlocks.some((unlock) => unlock.scope === 'global');
  for (const listingId of listingIds) {
    if (hasGlobal) {
      map.set(listingId, true);
      continue;
    }

    map.set(
      listingId,
      unlocks.some((unlock) => unlock.scope === 'listing' && unlock.listingId === listingId)
    );
  }

  return map;
}

export async function getContactUnlocksForViewer(viewerKeyInput: string) {
  const viewerKey = normalizeViewerKey(viewerKeyInput);
  if (!viewerKey) {
    return [];
  }

  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, viewerKey, scope, listingId, source, note, startsAt, endsAt, createdAt, updatedAt
       FROM contact_unlocks
       WHERE viewerKey = ?
       ORDER BY createdAt DESC`
    )
    .all(viewerKey) as ContactUnlockRecord[];
  return rows;
}

export async function deleteContactUnlockById(unlockIdInput: string) {
  const unlockId = String(unlockIdInput || '').trim();
  if (!unlockId) {
    return { ok: false as const, reason: 'invalid_unlock_id' as const };
  }

  const db = getDatabase();
  const result = db.prepare(`DELETE FROM contact_unlocks WHERE id = ?`).run(unlockId);
  return { ok: result.changes > 0 };
}

export async function deleteContactUnlocksForViewer(viewerKeyInput: string) {
  const viewerKey = normalizeViewerKey(viewerKeyInput);
  if (!viewerKey) {
    return { ok: false as const, reason: 'invalid_viewer_key' as const };
  }

  const db = getDatabase();
  db.prepare(`DELETE FROM contact_unlocks WHERE viewerKey = ?`).run(viewerKey);
  return { ok: true as const };
}

export async function isAgentSubscriptionActive(agentIdInput: string) {
  const record = await getAgentSubscriptionRecord(agentIdInput);
  return record ? isActiveStatus(record.status, record.endsAt) : false;
}

export async function getLatestAgentSubscription(agentIdInput: string) {
  return await getAgentSubscriptionRecord(agentIdInput);
}

export async function getAgentSubscriptionSnapshot(agentIdInput: string) {
  const latest = await getAgentSubscriptionRecord(agentIdInput);
  const evaluation = evaluateSubscriptionRecord(latest);
  return {
    latest,
    ...evaluation,
  };
}

export default {};
