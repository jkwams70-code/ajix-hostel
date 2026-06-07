import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, getAdminSessionSecret, verifyAdminSessionToken } from '@/lib/adminAuth';
import { getDashboardSnapshot, getAgentModerationByEmail } from '@/server/adminStore';
import { getAgentProfileByEmail } from '@/server/agentProfileStore';
import {
  getAgentSubscriptionRecord,
  listAgentRenewalRequestsForAgent,
} from '@/server/monetizationStore';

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

export async function GET(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const accountEmail = request.nextUrl.searchParams.get('accountEmail')?.trim().toLowerCase() || '';
  const agentId = request.nextUrl.searchParams.get('agentId')?.trim() || '';
  if (!accountEmail && !agentId) {
    return NextResponse.json({ ok: false, error: 'accountEmail or agentId is required' }, { status: 400 });
  }

  const snapshot = await getDashboardSnapshot();
  const resolvedAgent =
    snapshot.agents.find((agent) => agent.email.toLowerCase() === accountEmail) ||
    snapshot.agents.find((agent) => agent.id === agentId) ||
    null;
  const resolvedEmail = resolvedAgent?.email?.toLowerCase() || accountEmail;
  const [profile, moderation] = await Promise.all([
    resolvedEmail ? getAgentProfileByEmail(resolvedEmail) : Promise.resolve(null),
    resolvedEmail ? getAgentModerationByEmail(resolvedEmail) : Promise.resolve(null),
  ]);
  const listings = snapshot.listings
    .filter((listing) => {
      if (resolvedAgent) {
        return listing.agentId === resolvedAgent.id || listing.agentEmail.toLowerCase() === resolvedAgent.email.toLowerCase();
      }
      return listing.agentEmail.toLowerCase() === resolvedEmail;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const [renewalRequests, subscriptionRecord] = await Promise.all([
    resolvedAgent ? listAgentRenewalRequestsForAgent(resolvedAgent.id, 500) : Promise.resolve([]),
    resolvedAgent ? getAgentSubscriptionRecord(resolvedAgent.id) : Promise.resolve(null),
  ]);
  const activityTokens = new Set<string>(
    [
      resolvedAgent?.name,
      resolvedAgent?.email,
      profile?.agency?.agencyName,
      ...listings.map((listing) => listing.name),
    ]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase())
  );
  const activities = (() => {
    const seen = new Set<string>();
    const items: Array<{ id: string; label: string; time: string; sub?: string }> = [];
    const addItem = (id: string, label: string, time: string, sub?: string) => {
      const trimmedTime = String(time || '').trim();
      if (!trimmedTime) {
        return;
      }
      const key = `${label}__${trimmedTime}__${sub || ''}`;
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      items.push({ id, label, time: trimmedTime, sub: sub || undefined });
    };

    if (profile?.updatedAt) {
      addItem('profile-updated', 'Profile updated', profile.updatedAt, profile.agency?.agencyName || 'Agency profile updated');
    }

    for (const listing of listings) {
      addItem(`listing-submitted-${listing.id}`, `${listing.name} submitted`, listing.submittedAt, `School: ${listing.school}`);
      if (listing.updatedAt && listing.updatedAt !== listing.submittedAt) {
        addItem(`listing-updated-${listing.id}`, `${listing.name} updated`, listing.updatedAt, `Status: ${listing.status}`);
      }
      if (listing.status === 'halted' && listing.haltReason) {
        addItem(`listing-halted-${listing.id}`, `${listing.name} halted`, listing.updatedAt, listing.haltReason);
      }
    }

    const relevantBookings = snapshot.bookings.filter((booking) => {
      if (resolvedAgent) {
        return booking.agentId === resolvedAgent.id || booking.agentEmail.toLowerCase() === resolvedAgent.email.toLowerCase();
      }
      return booking.agentEmail.toLowerCase() === resolvedEmail;
    });
    for (const booking of relevantBookings) {
      addItem(
        `booking-${booking.id}`,
        `Booking request for ${booking.listingName}`,
        booking.createdAt,
        `${booking.studentName} · ${booking.roomType}`
      );
      if (booking.respondedAt) {
        addItem(
          `booking-responded-${booking.id}`,
          `Booking responded for ${booking.listingName}`,
          booking.respondedAt,
          booking.status
        );
      }
    }

    for (const request of renewalRequests) {
      addItem(
        `renewal-submitted-${request.id}`,
        `Subscription request: ${request.planLabel}`,
        request.submittedAt,
        `Reference: ${request.paymentReference}`
      );
      if (request.reviewedAt) {
        addItem(
          `renewal-reviewed-${request.id}`,
          `Subscription reviewed`,
          request.reviewedAt,
          request.reviewNote || request.status
        );
      }
      if (request.transactionSubmittedAt) {
        addItem(
          `renewal-transaction-${request.id}`,
          `Transaction submitted`,
          request.transactionSubmittedAt,
          request.agentTransactionId || request.paymentReference
        );
      }
      if (request.activatedAt) {
        addItem(
          `renewal-activated-${request.id}`,
          `Subscription activated`,
          request.activatedAt,
          request.planLabel
        );
      }
    }

    for (const activity of snapshot.activities) {
      const haystack = `${activity.message} ${activity.sub}`.toLowerCase();
      if (!activityTokens.size || [...activityTokens].some((token) => haystack.includes(token))) {
        addItem(activity.id, activity.message, activity.createdAt, activity.sub);
      }
    }

    return items.sort((a, b) => b.time.localeCompare(a.time));
  })();
  const transactions = [
    ...(subscriptionRecord
      ? [
          {
            id: `subscription-${subscriptionRecord.id}`,
            source: 'subscription_record' as const,
            planLabel: subscriptionRecord.planLabel,
            amount: 0,
            status: subscriptionRecord.status,
            paymentMethod: 'subscription',
            paymentReference: subscriptionRecord.note || subscriptionRecord.planLabel,
            proofImageUrl: null,
            transactionProofImageUrl: null,
            transactionId: null,
            note: subscriptionRecord.note || null,
            reviewNote: null,
            submittedAt: subscriptionRecord.startsAt,
            reviewedAt: null,
            activatedAt: null,
            createdAt: subscriptionRecord.startsAt,
            updatedAt: subscriptionRecord.updatedAt,
          },
        ]
      : []),
    ...renewalRequests.map((request) => ({
      id: request.id,
      source: 'renewal_request' as const,
      planLabel: request.planLabel,
      amount: request.amount,
      status: request.status,
      paymentMethod: request.paymentMethod,
      paymentReference: request.paymentReference,
      proofImageUrl: request.proofImageUrl || null,
      transactionProofImageUrl: request.agentTransactionProofImageUrl || null,
      transactionId: request.agentTransactionId || null,
      note: request.note || null,
      reviewNote: request.reviewNote || null,
      submittedAt: request.submittedAt,
      reviewedAt: request.reviewedAt || null,
      activatedAt: request.activatedAt || null,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    })),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return NextResponse.json(
    {
      ok: true,
      data: {
        agent: resolvedAgent,
        profile,
        moderation,
        listings,
        activities,
        transactions,
        subscription: subscriptionRecord
          ? {
              status: subscriptionRecord.status,
              source: subscriptionRecord.source,
              planLabel: subscriptionRecord.planLabel,
              startsAt: subscriptionRecord.startsAt,
              endsAt: subscriptionRecord.endsAt,
              note: subscriptionRecord.note || null,
              updatedAt: subscriptionRecord.updatedAt,
            }
          : null,
      },
    },
    { headers: CACHE_HEADERS }
  );
}
