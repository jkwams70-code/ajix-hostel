'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import AdminActivityFeed from './AdminActivityFeed';
import AdminAgentsTable from './AdminAgentsTable';
import AdminCharts from './AdminCharts';
import AdminKPIGrid from './AdminKPIGrid';
import AdminListingsTable from './AdminListingsTable';
import AdminMonetizationPanel from './AdminMonetizationPanel';
import AdminStudentsPanel from './AdminStudentsPanel';
import AdminSupportPanel from './AdminSupportPanel';
import type {
  AdminDashboardData,
  AdminDashboardResponse,
  AdminMonetizationData,
  AdminMonetizationResponse,
  AgentStatus,
  ListingStatus,
} from './types';

const REFRESH_INTERVAL_MS = 15000;

function toDashboardData(payload?: AdminDashboardData): AdminDashboardData {
  return (
    payload ?? {
      listings: [],
      agents: [],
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
      recentUnlocks: [],
      renewalRequests: [],
      benefitGrants: [],
      studentAccessRequests: [],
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

function normalizeTierLabelFromPlanLabel(planLabel: string): 'Free' | 'Pro' | 'Plus' | 'Elite' {
  const text = (planLabel || '').trim().toLowerCase();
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

  const handleSetAgentStatus = (id: string, status: AgentStatus) =>
    postAction({ action: 'agent.setStatus', agentId: id, status });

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

  const handleReviewStudentAccessRequest = async (input: {
    requestId: string;
    decision: 'accepted' | 'rejected';
    reviewNote?: string;
    adminPaymentPhone?: string;
    adminPaymentInstructions?: string;
  }) => {
    const ok = await postMonetizationAction({
      action: 'student.access.reviewRequest',
      requestId: input.requestId,
      decision: input.decision,
      reviewNote: input.reviewNote,
      adminPaymentPhone: input.adminPaymentPhone,
      adminPaymentInstructions: input.adminPaymentInstructions,
    });
    if (ok) {
      toast.success(
        input.decision === 'accepted'
          ? 'Student request accepted. Waiting for transaction details.'
          : 'Student request rejected'
      );
      await fetchDashboard(true);
    }
  };

  const handleActivateStudentAccessRequest = async (input: { requestId: string }) => {
    const ok = await postMonetizationAction({
      action: 'student.access.activateRequest',
      requestId: input.requestId,
    });
    if (ok) {
      toast.success('Student access activated');
      await fetchDashboard(true);
    }
  };

  const handleSetAgentSubscriptionStatus = async (
    agentId: string,
    status: 'active' | 'inactive'
  ): Promise<boolean> => {
    const ok = await postMonetizationAction({
      action: 'agent.subscription.set',
      agentId,
      status,
      note: 'Quick action from Agents table',
    });
    if (ok) {
      await fetchDashboard(true);
    }
    return ok;
  };

  const pendingCount = useMemo(
    () => data.listings.filter((listing) => listing.status === 'pending').length,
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
        return true;
      }
      if (!entry.endsAt) {
        return false;
      }
      const endsMs = new Date(entry.endsAt).getTime();
      return Number.isFinite(endsMs) ? endsMs <= Date.now() : false;
    }).length;

    return { requests, accepted, transaction, active, rejected, expired };
  }, [monetizationData.agentSubscriptions, monetizationData.renewalRequests]);
  const subscriptionStateByAgentId = useMemo(() => {
    const map: Record<
      string,
      {
        status: 'active' | 'inactive';
        endsAt: string | null;
        source: 'default' | 'manual' | 'trial' | 'subscription';
        tier: 'Free' | 'Pro' | 'Plus' | 'Elite';
      }
    > = {};
    const latestActivatedByAgentId = new Map<string, string>();

    monetizationData.renewalRequests
      .filter((entry) => entry.status === 'activated')
      .sort((a, b) => {
        const aTime = new Date(a.activatedAt || a.reviewedAt || a.updatedAt || a.submittedAt).getTime();
        const bTime = new Date(b.activatedAt || b.reviewedAt || b.updatedAt || b.submittedAt).getTime();
        return bTime - aTime;
      })
      .forEach((entry) => {
        if (!latestActivatedByAgentId.has(entry.agentId)) {
          latestActivatedByAgentId.set(entry.agentId, entry.planLabel);
        }
      });

    monetizationData.agentSubscriptions.forEach((entry) => {
      const activatedPlanLabel = latestActivatedByAgentId.get(entry.agentId) || '';
      const tierFromActivatedRequest = normalizeTierLabelFromPlanLabel(activatedPlanLabel);
      const tier =
        tierFromActivatedRequest !== 'Free'
          ? tierFromActivatedRequest
          : entry.source === 'subscription'
            ? 'Pro'
            : 'Free';
      map[entry.agentId] = {
        status: entry.status,
        endsAt: entry.endsAt,
        source: entry.source,
        tier,
      };
    });
    return map;
  }, [monetizationData.agentSubscriptions, monetizationData.renewalRequests]);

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
          unlocks={monetizationData.recentUnlocks}
          renewalRequests={monetizationData.renewalRequests}
          benefitGrants={monetizationData.benefitGrants}
          studentAccessRequests={monetizationData.studentAccessRequests}
          loading={loading}
          submitting={monetizationSubmitting}
          onSetSubscription={handleSetAgentSubscription}
          onGrantUnlock={handleGrantContactUnlock}
          onReviewRenewalRequest={handleReviewRenewalRequest}
          onActivateRenewalRequest={handleActivateRenewalRequest}
          onGrantBenefit={handleGrantAgentBenefit}
          onReviewStudentAccessRequest={handleReviewStudentAccessRequest}
          onActivateStudentAccessRequest={handleActivateStudentAccessRequest}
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

      {pendingCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 font-semibold">
          {pendingCount} listing(s) are pending approval.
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div id="admin-section-agents" className="xl:col-span-8">
          <AdminAgentsTable
            agents={data.agents}
            loading={loading}
            onVerify={handleVerifyAgent}
            onSetStatus={handleSetAgentStatus}
            subscriptionStateByAgentId={subscriptionStateByAgentId}
            onSetSubscriptionStatus={handleSetAgentSubscriptionStatus}
          />
        </div>
        <div id="admin-section-reviews" className="xl:col-span-4">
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
