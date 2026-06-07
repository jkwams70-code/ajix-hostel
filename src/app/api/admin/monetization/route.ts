import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  getAdminSessionSecret,
  verifyAdminSessionToken,
} from '@/lib/adminAuth';
import { getStudentAuthAccountByEmail } from '@/server/studentAuthStore';
import {
  addSchool,
  activateDraftListingsForAgent,
  getAgentNoticeTarget,
  setAgentStatus,
  setAgentVerified,
  setListingFlag,
  setListingStatus,
  type AdminAgentStatus,
  type AdminListingStatus,
} from '@/server/adminStore';
import {
  activateAgentRenewalRequest,
  activateStudentSubscriptionRequest,
  deleteContactUnlockById,
  deleteContactUnlocksForViewer,
  getAgentSubscriptionRecord,
  grantAgentSubscriptionBenefit,
  grantContactUnlock,
  listLatestAgentSubscriptions,
  listLatestStudentSubscriptions,
  listRecentAgentBenefitGrants,
  listRecentAgentRenewalRequests,
  listRecentContactUnlocks,
  listRecentStudentSubscriptionRequests,
  reviewAgentRenewalRequest,
  reviewStudentSubscriptionRequest,
  setAgentSubscription,
} from '@/server/monetizationStore';
import { getPublicHostelsReport } from '@/server/adminStore';
import { upsertAdminSupportNotice } from '@/server/supportStore';

type MonetizationActionPayload =
  | {
      action: 'agent.subscription.set';
      agentId: string;
      status: 'active' | 'inactive';
      endsAt?: string | null;
      note?: string;
    }
  | {
      action: 'contact.unlock';
      viewerKey: string;
      scope: 'global' | 'listing';
      listingId?: string;
      durationDays?: number;
      note?: string;
    }
  | {
      action: 'contact.unlock.revoke';
      unlockId?: string;
      viewerKey?: string;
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
      action: 'student.subscription.reviewRequest';
      requestId: string;
      decision: 'accepted' | 'rejected';
      reviewNote?: string;
      adminPaymentPhone?: string;
      adminPaymentInstructions?: string;
    }
  | {
      action: 'student.subscription.activateRequest';
      requestId: string;
    }
  | {
      action: 'listing.setStatus';
      listingId: string;
      status: AdminListingStatus;
      reason?: string;
    }
  | {
      action: 'listing.flag';
      listingId: string;
      flagged: boolean;
    }
  | {
      action: 'agent.verify';
      agentId: string;
      verified: boolean;
    }
  | {
      action: 'agent.setStatus';
      agentId: string;
      status: AdminAgentStatus;
      reason?: string;
    }
  | {
      action: 'school.add';
      name: string;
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

async function buildMonetizationSnapshot() {
  const [
    agentSubscriptions,
    studentSubscriptions,
    recentUnlocks,
    renewalRequests,
    benefitGrants,
    studentRequests,
    publicHostelsReport,
  ] = await Promise.all([
    listLatestAgentSubscriptions(),
    listLatestStudentSubscriptions(),
    listRecentContactUnlocks(),
    listRecentAgentRenewalRequests(),
    listRecentAgentBenefitGrants(),
    listRecentStudentSubscriptionRequests(),
    getPublicHostelsReport(),
  ]);

  const studentEmails = Array.from(new Set(studentRequests.map((request) => request.studentEmail)));
  const studentNames = new Map<string, string>();
  await Promise.all(
    studentEmails.map(async (email) => {
      const account = await getStudentAuthAccountByEmail(email);
      studentNames.set(email, account?.fullName || 'Student');
    })
  );

  return {
    agentSubscriptions,
    studentSubscriptions,
    recentUnlocks,
    renewalRequests,
    benefitGrants,
    studentRequests: studentRequests.map((request) => ({
      ...request,
      studentName: studentNames.get(request.studentEmail) || 'Student',
    })),
    publicHostelsReport,
  };
}

async function sendAgentInboxNotice(agentId: string, subject: string, message: string) {
  const target = await getAgentNoticeTarget(agentId);
  if (!target) {
    return;
  }

  await upsertAdminSupportNotice({
    ownerRole: 'agent',
    ownerKey: target.email,
    ownerName: target.name,
    subject,
    message,
  });
}

async function sendStudentInboxNotice(studentEmail: string, subject: string, message: string) {
  const normalizedEmail = studentEmail.trim().toLowerCase();
  if (!normalizedEmail) {
    return;
  }

  const account = await getStudentAuthAccountByEmail(normalizedEmail);
  if (!account) {
    return;
  }

  await upsertAdminSupportNotice({
    ownerRole: 'student',
    ownerKey: account.email,
    ownerName: account.fullName,
    subject,
    message,
  });
}

export async function GET(request: NextRequest) {
  try {
    if (!(await isAuthorized(request))) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const data = await buildMonetizationSnapshot();
    return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error('admin monetization GET failed', error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Unable to load monetization controls' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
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
      case 'listing.setStatus': {
        if (!payload.listingId) {
          return NextResponse.json({ ok: false, error: 'listingId is required' }, { status: 400 });
        }
        const found = await setListingStatus(
          payload.listingId,
          payload.status,
          payload.status === 'halted' ? payload.reason : undefined
        );
        if (!found) {
          return NextResponse.json({ ok: false, error: 'Listing not found' }, { status: 404 });
        }
        break;
      }
      case 'listing.flag': {
        if (!payload.listingId) {
          return NextResponse.json({ ok: false, error: 'listingId is required' }, { status: 400 });
        }
        const found = await setListingFlag(payload.listingId, payload.flagged);
        if (!found) {
          return NextResponse.json({ ok: false, error: 'Listing not found' }, { status: 404 });
        }
        break;
      }
      case 'agent.verify': {
        if (!payload.agentId) {
          return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
        }
        const found = await setAgentVerified(payload.agentId, payload.verified);
        if (!found) {
          return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
        }
        break;
      }
      case 'agent.setStatus': {
        if (!payload.agentId) {
          return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
        }
        const found = await setAgentStatus(payload.agentId, payload.status, payload.reason);
        if (!found) {
          return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
        }
        break;
      }
      case 'school.add': {
        const created = await addSchool(payload.name);
        if (!created) {
          return NextResponse.json({ ok: false, error: 'School already exists or is invalid' }, { status: 409 });
        }
        break;
      }
      case 'agent.subscription.set': {
        if (!payload.agentId) {
          return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
        }
        const current = await getAgentSubscriptionRecord(payload.agentId);
        const result = await setAgentSubscription({
          agentId: payload.agentId,
          status: payload.status,
          source: current?.source || 'manual',
          planLabel: current?.planLabel || 'Free',
          startsAt: current?.startsAt,
          endsAt: Object.prototype.hasOwnProperty.call(payload, 'endsAt')
            ? payload.endsAt ?? null
            : current?.endsAt ?? null,
          note: payload.note,
        });
        if (!result.ok) {
          return NextResponse.json({ ok: false, error: 'Unable to update subscription' }, { status: 400 });
        }
        if (payload.status === 'active') {
          await activateDraftListingsForAgent(payload.agentId);
        }
        await sendAgentInboxNotice(
          payload.agentId,
          payload.status === 'active' ? 'Subscription activated' : 'Subscription paused',
          payload.status === 'active'
            ? 'Your agent subscription is active and eligible listings are visible on the homepage.'
            : 'Your agent subscription is inactive. Listings remain hidden until the subscription is reactivated.'
        );
        break;
      }
      case 'contact.unlock': {
        if (!payload.viewerKey) {
          return NextResponse.json({ ok: false, error: 'viewerKey is required' }, { status: 400 });
        }
        const granted = await grantContactUnlock({
          viewerKey: payload.viewerKey,
          scope: payload.scope,
          listingId: payload.listingId,
          durationDays: payload.durationDays,
          source: 'manual',
          note: payload.note,
        });
        if (!granted.ok) {
          return NextResponse.json({ ok: false, error: 'Unable to grant unlock' }, { status: 400 });
        }
        break;
      }
      case 'contact.unlock.revoke': {
        if (payload.unlockId) {
          const revoked = await deleteContactUnlockById(payload.unlockId);
          if (!revoked.ok) {
            return NextResponse.json({ ok: false, error: 'Unlock not found' }, { status: 404 });
          }
          break;
        }
        if (payload.viewerKey) {
          const revoked = await deleteContactUnlocksForViewer(payload.viewerKey);
          if (!revoked.ok) {
            return NextResponse.json({ ok: false, error: 'Unable to revoke unlocks' }, { status: 400 });
          }
          break;
        }
        return NextResponse.json({ ok: false, error: 'unlockId or viewerKey is required' }, { status: 400 });
      }
      case 'agent.subscription.reviewRequest': {
        const result = await reviewAgentRenewalRequest({
          requestId: payload.requestId,
          decision: payload.decision,
          reviewNote: payload.reviewNote,
          adminPaymentPhone: payload.adminPaymentPhone,
          adminPaymentInstructions: payload.adminPaymentInstructions,
        });
        if (!result.ok) {
          return NextResponse.json({ ok: false, error: 'Unable to review subscription request' }, { status: 400 });
        }
        await sendAgentInboxNotice(
          result.agentId,
          `Subscription request ${payload.decision === 'accepted' ? 'accepted' : 'rejected'}`,
          payload.decision === 'accepted'
            ? 'Your subscription request was accepted. Please review the payment details in your inbox.'
            : `Your subscription request was rejected${payload.reviewNote ? `: ${payload.reviewNote}` : '.'}`
        );
        break;
      }
      case 'agent.subscription.activateRequest': {
        const result = await activateAgentRenewalRequest({
          requestId: payload.requestId,
        });
        if (!result.ok) {
          return NextResponse.json({ ok: false, error: 'Unable to activate subscription' }, { status: 400 });
        }
        await activateDraftListingsForAgent(result.agentId);
        await sendAgentInboxNotice(
          result.agentId,
          'Subscription activated',
          'Your subscription is active and your hostel listings are visible on the homepage again.'
        );
        break;
      }
      case 'agent.subscription.grantBenefit': {
        const result = await grantAgentSubscriptionBenefit({
          agentId: payload.agentId,
          benefitType: payload.benefitType,
          durationDays: payload.durationDays,
          promoCode: payload.promoCode,
          note: payload.note,
        });
        if (!result.ok) {
          return NextResponse.json({ ok: false, error: 'Unable to grant benefit' }, { status: 400 });
        }
        await activateDraftListingsForAgent(result.agentId);
        await sendAgentInboxNotice(
          result.agentId,
          'Subscription benefit activated',
          'A benefit has been applied to your agent subscription and your listings are now live.'
        );
        break;
      }
      case 'student.subscription.reviewRequest': {
        const result = await reviewStudentSubscriptionRequest({
          requestId: payload.requestId,
          decision: payload.decision,
          reviewNote: payload.reviewNote,
          adminPaymentPhone: payload.adminPaymentPhone,
          adminPaymentInstructions: payload.adminPaymentInstructions,
        });
        if (!result.ok) {
          return NextResponse.json({ ok: false, error: 'Unable to review student request' }, { status: 400 });
        }
        const request = await listRecentStudentSubscriptionRequests()
          .then((items) => items.find((item) => item.id === payload.requestId))
          .catch(() => null);
        if (request) {
          await sendStudentInboxNotice(
            request.studentEmail,
            payload.decision === 'accepted' ? 'Subscription request accepted' : 'Subscription request rejected',
            payload.decision === 'accepted'
              ? 'Your payment details are ready. Please upload your payment proof to continue.'
              : `Your request was rejected${payload.reviewNote ? `: ${payload.reviewNote}` : '.'}`
          );
        }
        break;
      }
      case 'student.subscription.activateRequest': {
        const result = await activateStudentSubscriptionRequest({
          requestId: payload.requestId,
        });
        if (!result.ok) {
          return NextResponse.json({ ok: false, error: 'Unable to activate student subscription' }, { status: 400 });
        }
        const request = await listRecentStudentSubscriptionRequests()
          .then((items) => items.find((item) => item.id === payload.requestId))
          .catch(() => null);
        if (request) {
          await sendStudentInboxNotice(
            request.studentEmail,
            'Subscription activated',
            'Your student subscription is now active.'
          );
        }
        break;
      }
      default:
        return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
    }

    const data = await buildMonetizationSnapshot();
    return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error('admin monetization POST failed', error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Monetization action failed' },
      { status: 500 }
    );
  }
}
