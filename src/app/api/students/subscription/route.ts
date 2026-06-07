import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import { getStudentAuthAccountByEmail } from '@/server/studentAuthStore';
import {
  evaluateSubscriptionRecord,
  getStudentSubscriptionRecord,
  getStudentSubscriptionRequests,
  submitStudentSubscriptionRequest,
  submitStudentSubscriptionTransaction,
} from '@/server/monetizationStore';

type StudentSubscriptionActionPayload =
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

type StudentSubscriptionSnapshot = {
  isActive: boolean;
  effectiveStatus: 'active' | 'due_soon' | 'expired' | 'inactive';
  daysLeft: number | null;
  status: 'active' | 'inactive';
  source: 'default' | 'manual' | 'trial' | 'subscription';
  planLabel: string;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string | null;
  latest: Awaited<ReturnType<typeof getStudentSubscriptionRecord>>;
  requests: Awaited<ReturnType<typeof getStudentSubscriptionRequests>>;
};

const CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function normalizeEmail(value: string): string {
  return String(value || '').trim().toLowerCase();
}

function buildViewerKey(email: string): string {
  return `student:${normalizeEmail(email)}`;
}

async function resolveStudentAccount(request: NextRequest, expectedEmail?: string) {
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const secret = getStudentSessionSecret();
  if (!token || !secret) {
    return null;
  }

  const email = await verifyStudentSessionToken(token, secret);
  if (!email) {
    return null;
  }

  if (expectedEmail && normalizeEmail(expectedEmail) !== normalizeEmail(email)) {
    return { error: 'forbidden' as const };
  }

  const account = await getStudentAuthAccountByEmail(email);
  if (!account) {
    return null;
  }

  return {
    email: account.email,
    viewerKey: buildViewerKey(account.email),
  };
}

async function buildSubscriptionSnapshot(viewerKey: string, email: string): Promise<StudentSubscriptionSnapshot> {
  const [subscription, requests] = await Promise.all([
    getStudentSubscriptionRecord(viewerKey),
    getStudentSubscriptionRequests(email),
  ]);
  const evaluated = evaluateSubscriptionRecord(subscription);

  return {
    isActive: evaluated.isActive,
    effectiveStatus: evaluated.effectiveStatus,
    daysLeft: evaluated.daysLeft,
    status: subscription?.status === 'active' ? 'active' : 'inactive',
    source: (subscription?.source || 'default') as StudentSubscriptionSnapshot['source'],
    planLabel: subscription?.planLabel || 'Free',
    startsAt: subscription?.startsAt || null,
    endsAt: subscription?.endsAt || null,
    updatedAt: subscription?.updatedAt || null,
    latest: subscription,
    requests,
  };
}

export async function GET(request: NextRequest) {
  try {
    const session = await resolveStudentAccount(request);
    if (!session || 'error' in session) {
      return NextResponse.json({ ok: false, error: 'Student login required.' }, { status: 401 });
    }

    const data = await buildSubscriptionSnapshot(session.viewerKey, session.email);
    return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error('student subscription GET failed', error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Unable to load subscription' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    let payload: StudentSubscriptionActionPayload;
    try {
      payload = (await request.json()) as StudentSubscriptionActionPayload;
    } catch {
      return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
    }

    const session = await resolveStudentAccount(request, payload.accountEmail);
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Student login required.' }, { status: 401 });
    }
    if ('error' in session) {
      return NextResponse.json({ ok: false, error: 'Account mismatch.' }, { status: 403 });
    }

    if (payload.action === 'request') {
      const result = await submitStudentSubscriptionRequest({
        studentEmail: session.email,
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
      const requests = await getStudentSubscriptionRequests(session.email);
      const ownsRequest = requests.some((requestEntry) => requestEntry.id === payload.requestId);
      if (!ownsRequest) {
        return NextResponse.json({ ok: false, error: 'Request not found.' }, { status: 404 });
      }

      const result = await submitStudentSubscriptionTransaction({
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

    const data = await buildSubscriptionSnapshot(session.viewerKey, session.email);
    return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error('student subscription POST failed', error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Unable to update subscription' },
      { status: 500 }
    );
  }
}
