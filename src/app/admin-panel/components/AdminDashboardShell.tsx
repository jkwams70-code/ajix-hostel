'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import AdminActivityFeed from './AdminActivityFeed';
import AdminArchivePanel from './AdminArchivePanel';
import AdminAgentsTable from './AdminAgentsTable';
import AdminCharts from './AdminCharts';
import AdminKPIGrid from './AdminKPIGrid';
import AdminListingsTable from './AdminListingsTable';
import AdminMonetizationPanel from './AdminMonetizationPanel';
import AdminStudentsPanel from './AdminStudentsPanel';
import AdminSupportPanel from './AdminSupportPanel';
import { getAgentPlanCapacity } from '@/lib/monetizationPlans';
import type {
  AdminDashboardData,
  AdminDashboardResponse,
  AdminMonetizationData,
  AdminMonetizationResponse,
  AgentStatus,
  ListingStatus,
} from './types';

const REFRESH_INTERVAL_MS = 60000;

function toDashboardData(payload?: AdminDashboardData): AdminDashboardData {
  return (
    payload ?? {
      listings: [],
      agents: [],
      archivedAgents: [],
      archivedListings: [],
      archivedBookings: [],
      bookings: [],
      studentOverview: {
        totalAccounts: 0,
        totalSavedHostels: 0,
        activeStudents: 0,
        recentAccounts: [],
      },
      schools: [],
      activities: [],
      updatedAt: new Date().toISOString(),
    }
  );
}

function toMonetizationData(payload?: AdminMonetizationData): AdminMonetizationData {
  return (
    payload ?? {
      agentSubscriptions: [],
      studentSubscriptions: [],
      studentRequests: [],
      recentUnlocks: [],
      renewalRequests: [],
      benefitGrants: [],
      publicHostelsReport: { items: [], totalCandidates: 0, visibleCount: 0, hiddenCount: 0, hiddenListings: [] },
    }
  );
}

function formatTimestamp(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Unknown';
  }

  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function normalizeTierLabelFromPlanLabel(planLabel: string): 'Free' | 'Pro' | 'Plus' | 'Elite' | 'Unlimited' {
  const text = (planLabel || '').trim().toLowerCase();
  if (text.includes('unlimited')) {
    return 'Unlimited';
  }
  if (text.includes('elite') || text.includes('yearly')) {
    return 'Elite';
  }
  if (text.includes('plus') || text.includes('semester')) {
    return 'Plus';
  }
  if (text.includes('pro') || text.includes('monthly')) {
    return 'Pro';
  }
  return 'Free';
}

function buildAgentLookupKeys(agent: { id: string; email: string; phone: string }) {
  const keys = new Set<string>();
  if (agent.id) {
    keys.add(agent.id);
  }
  const normalizedEmail = (agent.email || '').trim().toLowerCase();
  if (normalizedEmail) {
    keys.add(`agent-${normalizedEmail.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)}`);
  }
  const phoneDigits = (agent.phone || '').replace(/[^\d]/g, '');
  if (phoneDigits) {
    keys.add(`agent-${phoneDigits.slice(-10)}`);
  }
  return Array.from(keys);
}

function getSubscriptionTierPriority(planLabel: string | null | undefined): number {
  const text = String(planLabel || '').trim().toLowerCase();
  if (text.includes('unlimited')) return 40;
  if (text.includes('elite')) return 30;
  if (text.includes('plus')) return 20;
  if (text.includes('pro')) return 10;
  return 0;
}

function chooseBestAgentSubscription(
  records: Array<AdminMonetizationData['agentSubscriptions'][number] | null | undefined>
) {
  return (
    records
      .filter((record): record is NonNullable<typeof record> => Boolean(record))
      .sort((a, b) => {
        const aStatusScore = a.status === 'active' ? 3 : 1;
        const bStatusScore = b.status === 'active' ? 3 : 1;
        if (aStatusScore !== bStatusScore) {
          return bStatusScore - aStatusScore;
        }

        const sourceRank = (source: string | undefined) => {
          switch ((source || '').toLowerCase()) {
            case 'subscription':
              return 3;
            case 'trial':
            case 'promo':
              return 2;
            case 'manual':
            case 'default':
              return 1;
            default:
              return 0;
          }
        };
        const aSourceScore = sourceRank(a.source);
        const bSourceScore = sourceRank(b.source);
        if (aSourceScore !== bSourceScore) {
          return bSourceScore - aSourceScore;
        }

        const aTierScore = getSubscriptionTierPriority(a.planLabel);
        const bTierScore = getSubscriptionTierPriority(b.planLabel);
        if (aTierScore !== bTierScore) {
          return bTierScore - aTierScore;
        }

        return new Date(b.updatedAt || b.startsAt).getTime() - new Date(a.updatedAt || a.startsAt).getTime();
      })[0] || null
  );
}

function chooseBestRenewalRequest(
  records: Array<AdminMonetizationData['renewalRequests'][number] | null | undefined>
) {
  const requestScore: Record<string, number> = {
    pending: 4,
    accepted: 3,
    transaction_submitted: 2,
    activated: 1,
    rejected: 0,
  };

  return (
    records
      .filter((record): record is NonNullable<typeof record> => Boolean(record))
      .sort((a, b) => {
        const aScore = requestScore[a.status] ?? 0;
        const bScore = requestScore[b.status] ?? 0;
        if (aScore !== bScore) {
          return bScore - aScore;
        }
        return new Date(b.updatedAt || b.submittedAt).getTime() - new Date(a.updatedAt || a.submittedAt).getTime();
      })[0] || null
  );
}

function isPaidTier(planLabel: string | null | undefined) {
  return normalizeTierLabelFromPlanLabel(String(planLabel || '')) !== 'Free';
}

export default function AdminDashboardShell() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sectionParam = searchParams.get('section') || 'dashboard';
  const [data, setData] = useState<AdminDashboardData>(() => toDashboardData());
  const [monetizationData, setMonetizationData] = useState<AdminMonetizationData>(() =>
    toMonetizationData()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [monetizationSubmitting, setMonetizationSubmitting] = useState(false);

  const fetchDashboard = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      } else {
        setSyncing(true);
      }

      try {
        const response = await fetch('/api/admin/dashboard', {
          method: 'GET',
          cache: 'no-store',
        });

        if (response.status === 401) {
          router.push('/admin-login');
          return;
        }

        const payload = (await response.json()) as AdminDashboardResponse;
        if (!response.ok || !payload.ok || !payload.data) {
          throw new Error(payload.error || 'Unable to load admin dashboard');
        }

        setData(toDashboardData(payload.data));
      } catch (requestError) {
        setError((requestError as Error).message || 'Unable to load admin dashboard');
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [router]
  );

  const fetchMonetization = useCallback(
    async (silent = false) => {
      try {
        const response = await fetch('/api/admin/monetization', {
          method: 'GET',
          cache: 'no-store',
        });
        if (response.status === 401) {
          router.push('/admin-login');
          return;
        }
        const payload = (await response.json()) as AdminMonetizationResponse;
        if (!response.ok || !payload.ok || !payload.data) {
          if (!silent) {
            toast.error(payload.error || 'Unable to load monetization controls');
          }
          return;
        }
        setMonetizationData(toMonetizationData(payload.data));
      } catch {
        if (!silent) {
          toast.error('Unable to load monetization controls');
        }
      }
    },
    [router]
  );

  useEffect(() => {
    fetchDashboard();
    fetchMonetization(true);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      fetchDashboard(true);
      fetchMonetization(true);
    }, REFRESH_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [fetchDashboard, fetchMonetization]);

  const postAction = useCallback(
    async (body: Record<string, unknown>): Promise<boolean> => {
      try {
        const response = await fetch('/api/admin/dashboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (response.status === 401) {
          router.push('/admin-login');
          return false;
        }

        const payload = (await response.json()) as AdminDashboardResponse;
        if (!response.ok || !payload.ok || !payload.data) {
          toast.error(payload.error || 'Action failed');
          return false;
        }

        setData(toDashboardData(payload.data));
        window.localStorage.setItem('ajix_data_refresh', String(Date.now()));
        return true;
      } catch {
        toast.error('Unable to reach admin service.');
        return false;
      }
    },
    [router]
  );

  const handleSetListingStatus = (id: string, status: ListingStatus, reason?: string) =>
    postAction({ action: 'listing.setStatus', listingId: id, status, reason });

  const handleToggleFlag = (id: string, flagged: boolean) =>
    postAction({ action: 'listing.flag', listingId: id, flagged });

  const handleVerifyAgent = (id: string, verified: boolean) =>
    postAction({ action: 'agent.verify', agentId: id, verified });

  const handleSetAgentStatus = (id: string, status: AgentStatus, reason?: string) =>
    postAction({ action: 'agent.setStatus', agentId: id, status, reason });

  const handleAddSchool = async () => {
    const schoolName = window.prompt('Enter school short name (e.g. UMaT):', '');
    if (!schoolName || !schoolName.trim()) {
      return;
    }

    const ok = await postAction({ action: 'school.add', name: schoolName.trim() });
    if (ok) {
      toast.success(`School added: ${schoolName.trim()}`);
    }
  };

  const handleExportReport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      listings: data.listings,
      agents: data.agents,
      schools: data.schools,
      activities: data.activities,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `ajix-admin-report-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    toast.success('Admin report exported');
  };

  const postMonetizationAction = useCallback(
    async (body: Record<string, unknown>): Promise<boolean> => {
      setMonetizationSubmitting(true);
      try {
        const response = await fetch('/api/admin/monetization', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (response.status === 401) {
          router.push('/admin-login');
          return false;
        }
        const payload = (await response.json()) as AdminMonetizationResponse;
        if (!response.ok || !payload.ok || !payload.data) {
          toast.error(payload.error || 'Monetization action failed');
          return false;
        }
        setMonetizationData(toMonetizationData(payload.data));
        window.localStorage.setItem('ajix_data_refresh', String(Date.now()));
        return true;
      } catch {
        toast.error('Unable to reach monetization service.');
        return false;
      } finally {
        setMonetizationSubmitting(false);
      }
    },
    [router]
  );

  const handleSetAgentSubscription = async (input: {
    agentId: string;
    status: 'active' | 'inactive';
    endsAt?: string | null;
    note?: string;
  }) => {
    const ok = await postMonetizationAction({
      action: 'agent.subscription.set',
      agentId: input.agentId,
      status: input.status,
      endsAt: input.endsAt ?? null,
      note: input.note,
    });
    if (ok) {
      toast.success('Subscription updated');
      await fetchDashboard(true);
    }
  };

  const handleGrantContactUnlock = async (input: {
    viewerKey: string;
    listingId: string;
    durationDays: number;
    note?: string;
  }) => {
    const ok = await postMonetizationAction({
      action: 'contact.unlock',
      viewerKey: input.viewerKey,
      scope: 'listing',
      listingId: input.listingId,
      durationDays: input.durationDays,
      note: input.note,
    });
    if (ok) {
      toast.success('Contact unlock granted');
    }
  };

  const handleRevokeContactUnlock = async (input: {
    unlockId?: string;
    viewerKey?: string;
  }) => {
    const ok = await postMonetizationAction({
      action: 'contact.unlock.revoke',
      unlockId: input.unlockId,
      viewerKey: input.viewerKey,
    });
    if (ok) {
      toast.success('Unlock revoked');
      await fetchMonetization(true);
    }
  };

  const handleReviewRenewalRequest = async (input: {
    requestId: string;
    decision: 'accepted' | 'rejected';
    reviewNote?: string;
    adminPaymentPhone?: string;
    adminPaymentInstructions?: string;
  }) => {
    const ok = await postMonetizationAction({
      action: 'agent.subscription.reviewRequest',
      requestId: input.requestId,
      decision: input.decision,
      reviewNote: input.reviewNote,
      adminPaymentPhone: input.adminPaymentPhone,
      adminPaymentInstructions: input.adminPaymentInstructions,
    });
    if (ok) {
      toast.success(
        input.decision === 'accepted'
          ? 'Request accepted. Waiting for agent transaction details.'
          : 'Renewal request rejected'
      );
      await fetchDashboard(true);
    }
  };

  const handleReviewStudentRequest = async (input: {
    requestId: string;
    decision: 'accepted' | 'rejected';
    reviewNote?: string;
    adminPaymentPhone?: string;
    adminPaymentInstructions?: string;
  }): Promise<boolean> => {
    const ok = await postMonetizationAction({
      action: 'student.subscription.reviewRequest',
      requestId: input.requestId,
      decision: input.decision,
      reviewNote: input.reviewNote,
      adminPaymentPhone: input.adminPaymentPhone,
      adminPaymentInstructions: input.adminPaymentInstructions,
    });
    if (ok) {
      toast.success(input.decision === 'accepted' ? 'Request accepted' : 'Request rejected');
      // Do NOT call fetchMonetization here - postMonetizationAction already updated state with fresh snapshot from server
    }
    return ok;
  };

  const handleActivateStudentRequest = async (input: { requestId: string }): Promise<boolean> => {
    const ok = await postMonetizationAction({
      action: 'student.subscription.activateRequest',
      requestId: input.requestId,
    });
    if (ok) {
      toast.success('Subscription activated');
      // Do NOT call fetchMonetization here - postMonetizationAction already updated state with fresh snapshot from server
    }
    return ok;
  };

  const handleActivateRenewalRequest = async (input: {
    requestId: string;
    note?: string;
  }) => {
    const ok = await postMonetizationAction({
      action: 'agent.subscription.activateRequest',
      requestId: input.requestId,
      note: input.note,
    });
    if (ok) {
      toast.success('Subscription activated');
      await fetchDashboard(true);
    }
  };

  const handleGrantAgentBenefit = async (input: {
    agentId: string;
    benefitType: 'trial' | 'promo';
    durationDays: number;
    promoCode?: string;
    note?: string;
  }) => {
    const ok = await postMonetizationAction({
      action: 'agent.subscription.grantBenefit',
      agentId: input.agentId,
      benefitType: input.benefitType,
      durationDays: input.durationDays,
      promoCode: input.promoCode,
      note: input.note,
    });
    if (ok) {
      toast.success(
        input.benefitType === 'trial'
          ? 'Free trial granted'
          : 'Promo benefit granted'
      );
      await fetchDashboard(true);
    }
  };


  const handleFlagAgent = async (agentId: string, flagged: boolean, reason?: string): Promise<boolean> => {
    const ok = await postAction({
      action: 'agent.flag',
      agentId,
      flagged,
      reason,
    });
    if (ok) {
      await fetchDashboard(true);
    }
    return ok;
  };

  const handleDeleteAgent = async (agentId: string, reason?: string): Promise<boolean> => {
    const ok = await postAction({
      action: 'agent.delete',
      agentId,
      reason,
    });
    if (ok) {
      await fetchDashboard(true);
    }
    return ok;
  };

  const draftCount = useMemo(
    () => data.listings.filter((listing) => listing.status === 'draft').length,
    [data.listings]
  );
  const monetizationSnapshot = useMemo(() => {
    const requests = monetizationData.renewalRequests.filter((entry) => entry.status === 'pending').length;
    const accepted = monetizationData.renewalRequests.filter((entry) => entry.status === 'accepted').length;
    const transaction = monetizationData.renewalRequests.filter(
      (entry) => entry.status === 'transaction_submitted'
    ).length;
    const active = monetizationData.renewalRequests.filter((entry) => entry.status === 'activated').length;
    const rejected = monetizationData.renewalRequests.filter((entry) => entry.status === 'rejected').length;
    const expired = monetizationData.agentSubscriptions.filter((entry) => {
      if (entry.status !== 'active') {
        return false;
      }
      if (!entry.endsAt) {
        return false;
      }
      const endsMs = new Date(entry.endsAt).getTime();
      return Number.isFinite(endsMs) ? endsMs <= Date.now() : false;
    }).length;

    return { requests, accepted, transaction, active, rejected, expired };
  }, [monetizationData.agentSubscriptions, monetizationData.renewalRequests]);
  const activeListingCountByAgentId = useMemo(() => {
    const map: Record<string, number> = {};
    data.listings.forEach((listing) => {
      if (listing.status !== 'active' && listing.status !== 'booked') {
        return;
      }
      map[listing.agentId] = (map[listing.agentId] || 0) + 1;
    });
    return map;
  }, [data.listings]);
  const subscriptionStateByAgentId = useMemo(() => {
    const map: Record<
      string,
      {
        status: 'active' | 'pending' | 'expired' | 'inactive';
        endsAt: string | null;
        source: 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
        tier: 'Free' | 'Pro' | 'Plus' | 'Elite' | 'Unlimited';
        label: string;
        requestStatus: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected' | null;
        capacity: number;
        activeListings: number;
        remainingSlots: number;
      }
    > = {};
    const sortedSubscriptions = [...monetizationData.agentSubscriptions].sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.endsAt || a.startsAt).getTime();
      const bTime = new Date(b.updatedAt || b.endsAt || b.startsAt).getTime();
      return bTime - aTime;
    });
    const sortedRequests = [...monetizationData.renewalRequests].sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.submittedAt).getTime();
      const bTime = new Date(b.updatedAt || b.submittedAt).getTime();
      return bTime - aTime;
    });

    data.agents.forEach((agent) => {
      const lookupKeys = buildAgentLookupKeys(agent);
      const matchingSubscriptions = sortedSubscriptions.filter((entry) => lookupKeys.includes(entry.agentId));
      const matchingRequests = sortedRequests.filter((entry) => lookupKeys.includes(entry.agentId));
      const paidSubscription = chooseBestAgentSubscription(
        matchingSubscriptions.filter((entry) => isPaidTier(entry.planLabel) || entry.source === 'subscription' || entry.source === 'trial' || entry.source === 'promo')
      );
      const subscription = paidSubscription || chooseBestAgentSubscription(matchingSubscriptions);
      const request = chooseBestRenewalRequest(matchingRequests);
      const activatedRequest =
        matchingRequests
          .filter((entry) => entry.status === 'activated')
          .sort((a, b) => new Date(b.updatedAt || b.submittedAt).getTime() - new Date(a.updatedAt || a.submittedAt).getTime())[0] || null;
      const planLabel =
        (subscription && isPaidTier(subscription.planLabel) ? subscription.planLabel : activatedRequest?.planLabel) ||
        subscription?.planLabel ||
        request?.planLabel ||
        '';
      const normalizedTier = normalizeTierLabelFromPlanLabel(planLabel);
      const tier = normalizedTier;
      const endsAt = subscription?.endsAt || null;
      const requestStatus = activatedRequest?.status || request?.status || null;
      const inProcess =
        requestStatus === 'pending' || requestStatus === 'accepted' || requestStatus === 'transaction_submitted';
      const expired = Boolean(
        subscription?.status === 'active' &&
          endsAt &&
          Number.isFinite(new Date(endsAt).getTime()) &&
          new Date(endsAt).getTime() <= Date.now()
      );
      let status: 'active' | 'pending' | 'expired' | 'inactive' = 'inactive';
      if ((subscription?.status === 'active' && !expired && isPaidTier(subscription.planLabel)) || activatedRequest) {
        status = 'active';
      } else if (inProcess) {
        status = 'pending';
      } else if (expired) {
        status = 'expired';
      }
      const capacity = status === 'active' ? getAgentPlanCapacity(tier.toLowerCase()) : 0;
      const activeListings = activeListingCountByAgentId[agent.id] || 0;
      const remainingSlots = Math.max(0, capacity - activeListings);

      map[agent.id] = {
        status,
        endsAt,
        source: activatedRequest ? 'subscription' : subscription?.source || 'default',
        tier,
        label: status === 'active' ? tier : 'Free',
        requestStatus,
        capacity,
        activeListings,
        remainingSlots,
      };
    });
    return map;
  }, [activeListingCountByAgentId, data.agents, monetizationData.agentSubscriptions, monetizationData.renewalRequests]);

  const listingsViewFilter = useMemo(() => {
    const filter = searchParams.get('filter');
    if (filter === 'flagged' || filter === 'reviewed') {
      return filter;
    }
    return null;
  }, [searchParams]);

  useEffect(() => {
    const target = document.getElementById(`admin-section-${sectionParam}`);
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
    }
  }, [sectionParam]);

  if (sectionParam === 'messages') {
    return (
      <div className="space-y-6">
        <div id="admin-section-messages" className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Messages Inbox</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Direct conversations from students and agents
            </p>
          </div>
        </div>
        <AdminSupportPanel fullPage />
      </div>
    );
  }

  if (sectionParam === 'archive') {
    return (
      <div className="space-y-6">
        <AdminArchivePanel
          archivedAgents={data.archivedAgents || []}
          archivedListings={data.archivedListings || []}
          archivedBookings={data.archivedBookings || []}
          loading={loading}
        />
      </div>
    );
  }

  if (sectionParam === 'monetization') {
    return (
      <div className="space-y-6">
        <div id="admin-section-monetization" className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Monetization Center</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Manage subscriptions, renewal approvals, and contact unlock access
            </p>
          </div>
          <Link
            href="/admin-panel?section=dashboard"
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition-all"
          >
            Back to Dashboard
          </Link>
        </div>
        <AdminMonetizationPanel
          agents={data.agents}
          listings={data.listings}
          subscriptions={monetizationData.agentSubscriptions}
          studentSubscriptions={monetizationData.studentSubscriptions}
          unlocks={monetizationData.recentUnlocks}
          renewalRequests={monetizationData.renewalRequests}
          benefitGrants={monetizationData.benefitGrants}
          studentRequests={monetizationData.studentRequests || []}
          publicHostelsReport={monetizationData.publicHostelsReport}
          loading={loading}
          submitting={monetizationSubmitting}
          onSetSubscription={handleSetAgentSubscription}
          onGrantUnlock={handleGrantContactUnlock}
          onRevokeUnlock={handleRevokeContactUnlock}
          onReviewRenewalRequest={handleReviewRenewalRequest}
          onActivateRenewalRequest={handleActivateRenewalRequest}
          onReviewStudentRequest={handleReviewStudentRequest}
          onActivateStudentRequest={handleActivateStudentRequest}
          onGrantBenefit={handleGrantAgentBenefit}
          onRepairUnlocks={async () => {
            const ok = await postMonetizationAction({ action: 'repair.student.unlocks' });
            if (ok) {
              await fetchMonetization(true);
            }
            return ok;
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div id="admin-section-dashboard" className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Platform Overview</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Last updated: {formatTimestamp(data.updatedAt)} {syncing ? '| syncing...' : ''}
          </p>
          {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
        </div>
        <div className="flex gap-3">
          <Link
            href="/admin-panel?section=monetization"
            className="px-4 py-2 text-sm font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded-xl hover:bg-violet-100 transition-all"
          >
            Monetization
          </Link>
          <button
            type="button"
            onClick={handleExportReport}
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition-all"
          >
            Export Report
          </button>
          <button type="button" onClick={handleAddSchool} className="btn-primary text-sm px-5 py-2.5">
            + Add School
          </button>
        </div>
      </div>

      {draftCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 font-semibold">
          {draftCount} listing(s) are in draft.
        </div>
      )}

      <div>
        <AdminKPIGrid
          listings={data.listings}
          agents={data.agents}
          schools={data.schools}
          studentOverview={data.studentOverview}
        />
      </div>

      <div id="admin-section-monetization" className="rounded-2xl border border-slate-100 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Monetization Snapshot</h2>
            <p className="text-xs text-slate-500 mt-0.5">Live subscription workflow summary</p>
          </div>
          <Link
            href="/admin-panel?section=monetization"
            className="px-3 py-1.5 text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 transition-all"
          >
            Open Monetization
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-amber-700">Request</p>
            <p className="mt-1 text-xl font-black text-amber-800">{monetizationSnapshot.requests}</p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-blue-700">Accepted</p>
            <p className="mt-1 text-xl font-black text-blue-800">{monetizationSnapshot.accepted}</p>
          </div>
          <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-violet-700">Transaction</p>
            <p className="mt-1 text-xl font-black text-violet-800">{monetizationSnapshot.transaction}</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-emerald-700">Active</p>
            <p className="mt-1 text-xl font-black text-emerald-800">{monetizationSnapshot.active}</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-rose-700">Rejected</p>
            <p className="mt-1 text-xl font-black text-rose-800">{monetizationSnapshot.rejected}</p>
          </div>
          <div className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-slate-700">Expired</p>
            <p className="mt-1 text-xl font-black text-slate-800">{monetizationSnapshot.expired}</p>
          </div>
        </div>
      </div>

      <div id="admin-section-schools" className="space-y-6">
        <div id="admin-section-analytics">
          <AdminCharts listings={data.listings} agents={data.agents} />
        </div>

        <div id="admin-section-students">
          <AdminStudentsPanel
            studentOverview={
              data.studentOverview || {
                totalAccounts: 0,
                totalSavedHostels: 0,
                activeStudents: 0,
                recentAccounts: [],
              }
            }
            bookings={data.bookings || []}
            loading={loading}
          />
        </div>
      </div>

      <div className="space-y-6">
        <div id="admin-section-agents">
          <AdminAgentsTable
            agents={data.agents}
            loading={loading}
            onVerify={handleVerifyAgent}
            onSetStatus={handleSetAgentStatus}
            onFlagAgent={handleFlagAgent}
            onDeleteAgent={handleDeleteAgent}
            subscriptionStateByAgentId={subscriptionStateByAgentId}
          />
        </div>
        <div id="admin-section-reviews">
          <AdminActivityFeed activities={data.activities} loading={loading} />
        </div>
      </div>

      <div id="admin-section-listings">
        <AdminListingsTable
          listings={data.listings}
          loading={loading}
          onSetStatus={handleSetListingStatus}
          onToggleFlag={handleToggleFlag}
          initialViewFilter={listingsViewFilter}
        />
      </div>

    </div>
  );
}
