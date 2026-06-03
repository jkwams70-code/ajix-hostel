import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  getAgentSessionSecret,
  verifyAgentSessionToken,
} from '@/lib/agentAuth';
import { getAgentIdentityByEmail } from '@/server/adminStore';
import { getAgentAuthAccountByEmail } from '@/server/agentAuthStore';
import {
  getAgentSubscriptionSnapshot,
  listAgentRenewalRequestsForAgent,
  submitAgentRenewalTransaction,
  submitAgentRenewalRequest,
  type AgentRenewalPaymentMethod,
} from '@/server/monetizationStore';

type AgentIdentity = {
  agentId: string;
  agentName: string;
};

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function slugifyText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deriveFallbackAgentId(email: string, fullName: string): string {
  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail) {
    return `agent-${slugifyText(normalizedEmail)}`;
  }
  return `agent-${slugifyText(fullName || 'agent') || 'agent'}`;
}

async function resolveAgentIdentity(
  sessionEmail: string,
  preferredEmail?: string
): Promise<AgentIdentity | null> {
  const emailsToTry = Array.from(
    new Set([sessionEmail, preferredEmail || ''].map((entry) => normalizeEmail(entry)).filter(Boolean))
  );

  for (const email of emailsToTry) {
    const identity = await getAgentIdentityByEmail(email);
    if (identity) {
      return identity;
    }
  }

  for (const email of emailsToTry) {
    const account = await getAgentAuthAccountByEmail(email);
    if (account) {
      return {
        agentId: deriveFallbackAgentId(account.email, account.fullName),
        agentName: account.fullName || 'Agent',
      };
    }
  }

  return null;
}

export async function GET(request: NextRequest) {
  const queryEmail = normalizeEmail(request.nextUrl.searchParams.get('accountEmail') || '');
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  let sessionEmail = '';
  if (token && secret) {
    const verified = await verifyAgentSessionToken(token, secret);
    if (verified) {
      sessionEmail = normalizeEmail(verified);
    }
  }

  const identity = await resolveAgentIdentity(sessionEmail || queryEmail, queryEmail || sessionEmail);
  if (!identity) {
    return NextResponse.json(
      {
        ok: true,
        data: {
          agentId: '',
          agentName: '',
          isActive: true,
          effectiveStatus: 'active',
          daysLeft: null,
          status: 'active',
          source: 'default',
          startsAt: null,
          endsAt: null,
          updatedAt: null,
          renewalRequests: [],
        },
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const snapshot = await getAgentSubscriptionSnapshot(identity.agentId);
  const latestRecord = snapshot.latest;
  const renewalRequests = await listAgentRenewalRequestsForAgent(identity.agentId, 20);

  return NextResponse.json(
    {
      ok: true,
      data: {
        agentId: identity.agentId,
        agentName: identity.agentName,
        isActive: snapshot.isActive,
        effectiveStatus: snapshot.effectiveStatus,
        daysLeft: snapshot.daysLeft,
        status: latestRecord?.status || 'active',
        source: latestRecord?.source || 'default',
        startsAt: latestRecord?.startsAt || null,
        endsAt: latestRecord?.endsAt || null,
        updatedAt: latestRecord?.updatedAt || null,
        renewalRequests: renewalRequests.map((entry) => ({
          id: entry.id,
          planLabel: entry.planLabel,
          durationDays: entry.durationDays,
          amount: entry.amount,
          promoCode: entry.promoCode || '',
          paymentMethod: entry.paymentMethod,
          paymentReference: entry.paymentReference,
          proofImageUrl: entry.proofImageUrl || '',
          note: entry.note || '',
          status: entry.status,
          adminPaymentPhone: entry.adminPaymentPhone || '',
          adminPaymentInstructions: entry.adminPaymentInstructions || '',
          agentTransactionId: entry.agentTransactionId || '',
          agentTransactionProofImageUrl: entry.agentTransactionProofImageUrl || '',
          transactionSubmittedAt: entry.transactionSubmittedAt || null,
          activatedAt: entry.activatedAt || null,
          submittedAt: entry.submittedAt,
          reviewedAt: entry.reviewedAt || null,
          reviewNote: entry.reviewNote || '',
        })),
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

export async function POST(request: NextRequest) {
  let payload:
    | {
        action?: 'request';
        accountEmail?: string;
        planLabel?: string;
        durationDays?: number;
        amount?: number;
        promoCode?: string;
        paymentMethod?: AgentRenewalPaymentMethod;
        paymentReference?: string;
        proofImageUrl?: string;
        note?: string;
      }
    | {
        action: 'submitTransaction';
        accountEmail?: string;
        requestId?: string;
        transactionId?: string;
        proofImageUrl?: string;
        note?: string;
      };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  let sessionEmail = '';
  if (token && secret) {
    const verified = await verifyAgentSessionToken(token, secret);
    if (verified) {
      sessionEmail = normalizeEmail(verified);
    }
  }

  const identity = await resolveAgentIdentity(
    sessionEmail || normalizeEmail('accountEmail' in payload ? payload.accountEmail || '' : ''),
    'accountEmail' in payload ? payload.accountEmail : undefined
  );
  if (!identity) {
    return NextResponse.json({ ok: false, error: 'Agent profile not found. Please refresh and try again.' }, { status: 404 });
  }

  if (payload.action === 'submitTransaction') {
    const result = await submitAgentRenewalTransaction({
      requestId: payload.requestId || '',
      transactionId: payload.transactionId || '',
      proofImageUrl: payload.proofImageUrl || '',
      note: payload.note || '',
    });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: 'Unable to submit transaction details' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        ok: true,
        data: {
          requestId: result.record.id,
          status: result.record.status,
        },
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const result = await submitAgentRenewalRequest({
    agentId: identity.agentId,
    planLabel: payload.planLabel || '',
    durationDays: Math.max(1, Math.floor(payload.durationDays || 30)),
    amount: Math.max(0, Math.round(payload.amount || 0)),
    promoCode: payload.promoCode || '',
    paymentMethod: payload.paymentMethod || 'mobile_money',
    paymentReference: payload.paymentReference || '',
    proofImageUrl: payload.proofImageUrl || '',
    note: payload.note || '',
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: 'Unable to submit renewal request' }, { status: 400 });
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        requestId: result.record.id,
        status: result.record.status,
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
