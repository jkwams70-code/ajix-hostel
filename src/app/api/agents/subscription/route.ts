import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  getAgentSessionSecret,
  verifyAgentSessionToken,
} from '@/lib/agentAuth';
import { getAgentAuthAccountByEmail } from '@/server/agentAuthStore';
import {
  getAgentSubscriptionSnapshot,
  listAgentRenewalRequestsForAgent,
  submitAgentRenewalRequest,
  submitAgentRenewalTransaction,
} from '@/server/monetizationStore';

type AgentSubscriptionActionPayload =
  | {
      action: 'request';
      accountEmail?: string;
      planLabel: string;
      durationDays: number;
      amount: number;
      paymentMethod: 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
      paymentReference: string;
      note?: string;
    }
  | {
      action: 'submitTransaction';
      accountEmail?: string;
      requestId: string;
      transactionId: string;
      proofImageUrl: string;
      note?: string;
    };

type AgentSubscriptionSnapshot = {
  isActive: boolean;
  effectiveStatus: 'active' | 'due_soon' | 'expired' | 'inactive';
  daysLeft: number | null;
  status: 'active' | 'inactive';
  source: 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
  planLabel: string;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string | null;
  renewalRequests: Awaited<ReturnType<typeof listAgentRenewalRequestsForAgent>>;
};

const CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function normalizeEmail(value: string): string {
  return String(value || '').trim().toLowerCase();
}

function buildAgentId(email: string): string {
  return `agent-${normalizeEmail(email).replace(/[^\w]/g, '-')}`;
}

async function resolveAgentAccount(request: NextRequest, expectedEmail?: string) {
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  if (!token || !secret) {
    return null;
  }

  const email = await verifyAgentSessionToken(token, secret);
  if (!email) {
    return null;
  }

  if (expectedEmail && normalizeEmail(expectedEmail) !== normalizeEmail(email)) {
    return { error: 'forbidden' as const };
  }

  const account = await getAgentAuthAccountByEmail(email);
  if (!account) {
    return null;
  }

  return {
    email: account.email,
    agentId: buildAgentId(account.email),
  };
}

async function buildSubscriptionSnapshot(agentId: string): Promise<AgentSubscriptionSnapshot> {
  const [subscriptionSnapshot, renewalRequests] = await Promise.all([
    getAgentSubscriptionSnapshot(agentId),
    listAgentRenewalRequestsForAgent(agentId, 200),
  ]);

  const latest = subscriptionSnapshot.latest;
  return {
    isActive: subscriptionSnapshot.isActive,
    effectiveStatus: subscriptionSnapshot.effectiveStatus,
    daysLeft: subscriptionSnapshot.daysLeft,
    status: latest?.status || 'inactive',
    source: latest?.source || 'default',
    planLabel: latest?.planLabel || 'Free',
    startsAt: latest?.startsAt || null,
    endsAt: latest?.endsAt || null,
    updatedAt: latest?.updatedAt || null,
    renewalRequests,
  };
}

export async function GET(request: NextRequest) {
  try {
    const session = await resolveAgentAccount(request);
    if (!session || 'error' in session) {
      return NextResponse.json({ ok: false, error: 'Agent login required.' }, { status: 401 });
    }

    const data = await buildSubscriptionSnapshot(session.agentId);
    return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error('agent subscription GET failed', error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Unable to load subscription' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    let payload: AgentSubscriptionActionPayload;
    try {
      payload = (await request.json()) as AgentSubscriptionActionPayload;
    } catch {
      return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
    }

    const session = await resolveAgentAccount(request, payload.accountEmail);
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Agent login required.' }, { status: 401 });
    }
    if ('error' in session) {
      return NextResponse.json({ ok: false, error: 'Account mismatch.' }, { status: 403 });
    }

    if (payload.action === 'request') {
      const result = await submitAgentRenewalRequest({
        agentId: session.agentId,
        planLabel: payload.planLabel,
        durationDays: payload.durationDays,
        amount: payload.amount,
        paymentMethod: payload.paymentMethod,
        paymentReference: payload.paymentReference,
        note: payload.note,
      });

      if (!result.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to submit subscription request.' }, { status: 400 });
      }
    } else if (payload.action === 'submitTransaction') {
      const requests = await listAgentRenewalRequestsForAgent(session.agentId, 500);
      const ownsRequest = requests.some((requestEntry) => requestEntry.id === payload.requestId);
      if (!ownsRequest) {
        return NextResponse.json({ ok: false, error: 'Request not found.' }, { status: 404 });
      }

      const result = await submitAgentRenewalTransaction({
        requestId: payload.requestId,
        transactionId: payload.transactionId,
        proofImageUrl: payload.proofImageUrl,
        note: payload.note,
      });

      if (!result.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to submit transaction details.' }, { status: 400 });
      }
    } else {
      return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
    }

    const data = await buildSubscriptionSnapshot(session.agentId);
    return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error('agent subscription POST failed', error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Unable to update subscription' },
      { status: 500 }
    );
  }
}
