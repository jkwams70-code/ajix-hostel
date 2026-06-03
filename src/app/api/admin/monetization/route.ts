import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  getAdminSessionSecret,
  verifyAdminSessionToken,
} from '@/lib/adminAuth';
import {
  activateAgentRenewalRequest,
  activateStudentAccessRequest,
  grantAgentSubscriptionBenefit,
  grantContactUnlock,
  listRecentAgentBenefitGrants,
  listRecentAgentRenewalRequests,
  listRecentStudentAccessRequests,
  listLatestAgentSubscriptions,
  listRecentContactUnlocks,
  reviewAgentRenewalRequest,
  reviewStudentAccessRequest,
  setAgentSubscription,
  type AgentSubscriptionStatus,
  type ContactUnlockScope,
} from '@/server/monetizationStore';

type MonetizationActionPayload =
  | {
      action: 'agent.subscription.set';
      agentId: string;
      status: AgentSubscriptionStatus;
      endsAt?: string | null;
      note?: string;
    }
  | {
      action: 'contact.unlock';
      viewerKey: string;
      scope: ContactUnlockScope;
      listingId?: string;
      durationDays?: number;
      note?: string;
    }
  | {
      action: 'agent.subscription.reviewRequest';
      requestId: string;
      decision: 'accepted' | 'rejected';
      reviewNote?: string;
      adminPaymentPhone?: string;
      adminPaymentInstructions?: string;
    }
  | {
      action: 'agent.subscription.activateRequest';
      requestId: string;
      note?: string;
    }
  | {
      action: 'agent.subscription.grantBenefit';
      agentId: string;
      benefitType: 'trial' | 'promo';
      durationDays: number;
      promoCode?: string;
      note?: string;
    }
  | {
      action: 'student.access.reviewRequest';
      requestId: string;
      decision: 'accepted' | 'rejected';
      reviewNote?: string;
      adminPaymentPhone?: string;
      adminPaymentInstructions?: string;
    }
  | {
      action: 'student.access.activateRequest';
      requestId: string;
    };

const CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

async function isAuthorized(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value ?? '';
  const secret = getAdminSessionSecret();
  if (!secret || !token) {
    return false;
  }
  return verifyAdminSessionToken(token, secret);
}

async function buildSnapshot() {
  const [agentSubscriptions, recentUnlocks, renewalRequests, benefitGrants, studentAccessRequests] = await Promise.all([
    listLatestAgentSubscriptions(),
    listRecentContactUnlocks(200),
    listRecentAgentRenewalRequests(300),
    listRecentAgentBenefitGrants(300),
    listRecentStudentAccessRequests(400),
  ]);
  return { agentSubscriptions, recentUnlocks, renewalRequests, benefitGrants, studentAccessRequests };
}

export async function GET(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, data: await buildSnapshot() }, { headers: CACHE_HEADERS });
}

export async function POST(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let payload: MonetizationActionPayload;
  try {
    payload = (await request.json()) as MonetizationActionPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  switch (payload.action) {
    case 'agent.subscription.set': {
      if (!payload.agentId?.trim()) {
        return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
      }
      const result = await setAgentSubscription({
        agentId: payload.agentId,
        status: payload.status,
        source: 'manual',
        endsAt: payload.endsAt ?? null,
        note: payload.note,
      });
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to update subscription' }, { status: 400 });
      }
      break;
    }
    case 'contact.unlock': {
      const result = await grantContactUnlock({
        viewerKey: payload.viewerKey,
        scope: payload.scope,
        listingId: payload.listingId,
        durationDays: payload.durationDays,
        source: 'manual',
        note: payload.note,
      });
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to grant unlock' }, { status: 400 });
      }
      break;
    }
    case 'agent.subscription.reviewRequest': {
      if (!payload.requestId?.trim()) {
        return NextResponse.json({ ok: false, error: 'requestId is required' }, { status: 400 });
      }
      const reviewed = await reviewAgentRenewalRequest({
        requestId: payload.requestId,
        decision: payload.decision,
        reviewNote: payload.reviewNote,
        adminPaymentPhone: payload.adminPaymentPhone,
        adminPaymentInstructions: payload.adminPaymentInstructions,
        reviewedBy: 'admin',
      });
      if (!reviewed.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to review request' }, { status: 400 });
      }
      break;
    }
    case 'agent.subscription.activateRequest': {
      if (!payload.requestId?.trim()) {
        return NextResponse.json({ ok: false, error: 'requestId is required' }, { status: 400 });
      }
      const activated = await activateAgentRenewalRequest({
        requestId: payload.requestId,
        activatedBy: 'admin',
        note: payload.note,
      });
      if (!activated.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to activate request' }, { status: 400 });
      }
      break;
    }
    case 'agent.subscription.grantBenefit': {
      if (!payload.agentId?.trim()) {
        return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
      }
      const result = await grantAgentSubscriptionBenefit({
        agentId: payload.agentId,
        benefitType: payload.benefitType,
        durationDays: Math.max(1, Math.floor(payload.durationDays || 30)),
        promoCode: payload.promoCode,
        note: payload.note,
        createdBy: 'admin',
      });
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to grant benefit' }, { status: 400 });
      }
      break;
    }
    case 'student.access.reviewRequest': {
      if (!payload.requestId?.trim()) {
        return NextResponse.json({ ok: false, error: 'requestId is required' }, { status: 400 });
      }
      const reviewed = await reviewStudentAccessRequest({
        requestId: payload.requestId,
        decision: payload.decision,
        reviewNote: payload.reviewNote,
        adminPaymentPhone: payload.adminPaymentPhone,
        adminPaymentInstructions: payload.adminPaymentInstructions,
        reviewedBy: 'admin',
      });
      if (!reviewed.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to review student request' }, { status: 400 });
      }
      break;
    }
    case 'student.access.activateRequest': {
      if (!payload.requestId?.trim()) {
        return NextResponse.json({ ok: false, error: 'requestId is required' }, { status: 400 });
      }
      const activated = await activateStudentAccessRequest({
        requestId: payload.requestId,
        activatedBy: 'admin',
      });
      if (!activated.ok) {
        return NextResponse.json({ ok: false, error: 'Unable to activate student request' }, { status: 400 });
      }
      break;
    }
    default:
      return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  }

  return NextResponse.json({ ok: true, data: await buildSnapshot() }, { headers: CACHE_HEADERS });
}
