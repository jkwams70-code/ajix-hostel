'use client';

import React, { useMemo, useState } from 'react';
import type {
  AdminAgent,
  AdminAgentBenefitGrant,
  AdminAgentRenewalRequest,
  AdminAgentSubscription,
  AdminContactUnlock,
  AdminListing,
  AdminStudentSubscription,
} from './types';

type StudentSubscriptionRequestRecord = {
  id: string;
  studentEmail: string;
  studentName: string;
  planLabel: string;
  amount: number;
  status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
  submittedAt: string;
  updatedAt: string;
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  transactionId?: string;
  transactionProofImageUrl?: string;
};

type Props = {
  agents: AdminAgent[];
  listings: AdminListing[];
  subscriptions: AdminAgentSubscription[];
  studentSubscriptions: AdminStudentSubscription[];
  unlocks: AdminContactUnlock[];
  renewalRequests: AdminAgentRenewalRequest[];
  benefitGrants: AdminAgentBenefitGrant[];
  studentRequests: StudentSubscriptionRequestRecord[];
  loading: boolean;
  submitting: boolean;
  onSetSubscription: (input: {
    agentId: string;
    status: 'active' | 'inactive';
    endsAt?: string | null;
    note?: string;
  }) => Promise<void>;
  onGrantUnlock: (input: {
    viewerKey: string;
    listingId: string;
    durationDays: number;
    note?: string;
  }) => Promise<void>;
  onRepairUnlocks: () => Promise<boolean>;
  onRevokeUnlock: (input: { unlockId?: string; viewerKey?: string }) => Promise<void>;
  onReviewRenewalRequest: (input: {
    requestId: string;
    decision: 'accepted' | 'rejected';
    reviewNote?: string;
    adminPaymentPhone?: string;
    adminPaymentInstructions?: string;
  }) => Promise<void>;
  publicHostelsReport?: {
    items: AdminListing[];
    totalCandidates: number;
    visibleCount: number;
    hiddenCount: number;
    hiddenListings: AdminListing[];
  };
  onReviewStudentRequest: (input: {
    requestId: string;
    decision: 'accepted' | 'rejected';
    reviewNote?: string;
    adminPaymentPhone?: string;
    adminPaymentInstructions?: string;
  }) => Promise<boolean>;
  onActivateStudentRequest: (input: { requestId: string }) => Promise<boolean>;
  onActivateRenewalRequest: (input: {
    requestId: string;
    note?: string;
  }) => Promise<void>;
  onGrantBenefit: (input: {
    agentId: string;
    benefitType: 'trial' | 'promo';
    durationDays: number;
    promoCode?: string;
    note?: string;
  }) => Promise<void>;
};

type StatusTab = 'pending' | 'accepted' | 'transaction' | 'active' | 'rejected' | 'expired';
const DEFAULT_PAYMENT_PHONE = '0595597218';
const DEFAULT_PAYMENT_NAME = 'ISRAEL JOHN ASKENT';
const DEFAULT_PAYMENT_INSTRUCTIONS =
  `Send payment to: ${DEFAULT_PAYMENT_NAME} (${DEFAULT_PAYMENT_PHONE})\n\nSteps:\n1. Send the exact amount via Momo or bank transfer\n2. Take a screenshot of the transaction confirmation\n3. Return to this app and upload the screenshot\n4. Your subscription will be activated within 24 hours after verification`;

function formatRequestStatusLabel(status: AdminAgentRenewalRequest['status']): string {
  if (status === 'pending') {
    return 'request';
  }
  if (status === 'transaction_submitted') {
    return 'transaction';
  }
  return status.replace('_', ' ');
}

function normalizePlanLabel(input: string): string {
  const text = (input || '').trim().toLowerCase();
  if (!text) {
    return 'Subscription';
  }
  if (text.includes('free')) {
    return 'Free';
  }
  if (text.includes('unlimited')) {
    return 'Unlimited';
  }
  if (text.includes('pro') || text.includes('monthly')) {
    return 'Pro';
  }
  if (text.includes('plus') || text.includes('semester')) {
    return 'Plus';
  }
  if (text.includes('elite') || text.includes('yearly')) {
    return 'Elite';
  }
  return input.trim();
}

function getCanonicalPlanAmount(planLabel: string): number | null {
  const normalized = normalizePlanLabel(planLabel).toLowerCase();
  if (normalized === 'free') {
    return 0;
  }
  if (normalized === 'pro') {
    return 50;
  }
  if (normalized === 'plus') {
    return 150;
  }
  if (normalized === 'elite') {
    return 250;
  }
  if (normalized === 'unlimited') {
    return 450;
  }
  return null;
}

function formatPlanWithAmount(planLabel: string, amount: number): string {
  const normalizedPlan = normalizePlanLabel(planLabel);
  const canonicalAmount = getCanonicalPlanAmount(planLabel);
  const displayAmount = canonicalAmount ?? amount;
  return `${normalizedPlan} (Annual) | GHS ${displayAmount.toLocaleString()}`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) {
    return 'Not set';
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Invalid date';
  }
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getSubscriptionHealth(entry: AdminAgentSubscription): {
  status: 'active' | 'due_soon' | 'expired' | 'inactive';
  daysLeft: number | null;
} {
  if (entry.status !== 'active') {
    return { status: 'inactive', daysLeft: null };
  }
  if (!entry.endsAt) {
    return { status: 'active', daysLeft: null };
  }
  const endsMs = new Date(entry.endsAt).getTime();
  if (!Number.isFinite(endsMs)) {
    return { status: 'active', daysLeft: null };
  }
  const msLeft = endsMs - Date.now();
  if (msLeft <= 0) {
    return { status: 'expired', daysLeft: 0 };
  }
  const daysLeft = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
  if (daysLeft <= 7) {
    return { status: 'due_soon', daysLeft };
  }
  return { status: 'active', daysLeft };
}

export default function AdminMonetizationPanel(props: Props) {
  const {
    agents,
    subscriptions,
    studentSubscriptions,
    unlocks,
    renewalRequests,
    benefitGrants,
    studentRequests: rawStudentRequests,
    loading,
    submitting,
    onSetSubscription,
    onReviewRenewalRequest,
    onActivateRenewalRequest,
    onRevokeUnlock,
    publicHostelsReport,
  } = props;

  const [activeTab, setActiveTab] = useState<StatusTab>('pending');
  const [activeStudentTab, setActiveStudentTab] = useState<StatusTab>('active');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);

  const [acceptModalOpen, setAcceptModalOpen] = useState(false);
  const [acceptPaymentPhone, setAcceptPaymentPhone] = useState(DEFAULT_PAYMENT_PHONE);
  const [acceptPaymentInstructions, setAcceptPaymentInstructions] = useState(DEFAULT_PAYMENT_INSTRUCTIONS);
  const [acceptDetailsEditable, setAcceptDetailsEditable] = useState(false);
  const [rejectReason, setRejectReason] = useState('payment_not_received');
  const [customRejectReason, setCustomRejectReason] = useState('');
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);
  const [showAgentRejectConfirm, setShowAgentRejectConfirm] = useState(false);
  const [agentRejectReason, setAgentRejectReason] = useState('payment_not_received');
  const [agentCustomRejectReason, setAgentCustomRejectReason] = useState('');

  const [activateModalRequestId, setActivateModalRequestId] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewImageLabel, setPreviewImageLabel] = useState('');
  const [repairing, setRepairing] = useState(false);
  const [selectedStudentRequestId, setSelectedStudentRequestId] = useState<string | null>(null);

  const parseStudentContact = (value: string) => {
    const contactValue = value || '';
    const contactMethod = contactValue.includes('@') ? 'email' : 'phone';
    return { contactMethod, contactValue } as const;
  };

  const studentRequests = useMemo(
    () =>
      rawStudentRequests.map((request) => {
        const { contactMethod, contactValue } = parseStudentContact(request.studentEmail || '');
        return {
          id: request.id,
          studentEmail: request.studentEmail || '',
          studentName: request.studentName || 'Student',
          name: request.studentName || 'Student',
          contactMethod,
          contactValue,
          planLabel: request.planLabel || 'Subscription plan',
          amount: Number(request.amount || 0),
          status: request.status || 'pending',
          submittedAt: request.submittedAt || new Date().toISOString(),
          updatedAt: request.updatedAt || new Date().toISOString(),
          adminPaymentPhone: request.adminPaymentPhone,
          adminPaymentInstructions: request.adminPaymentInstructions,
          transactionId: request.transactionId,
          transactionProofImageUrl: request.transactionProofImageUrl,
        };
      }),
    [rawStudentRequests]
  );

  const selectedStudentRequest = useMemo(
    () => studentRequests.find((r) => r.id === selectedStudentRequestId) || null,
    [studentRequests, selectedStudentRequestId]
  );

  const pendingRequests = useMemo(
    () => renewalRequests.filter((entry) => entry.status === 'pending'),
    [renewalRequests]
  );
  const acceptedRequests = useMemo(
    () => renewalRequests.filter((entry) => entry.status === 'accepted'),
    [renewalRequests]
  );
  const transactionRequests = useMemo(
    () => renewalRequests.filter((entry) => entry.status === 'transaction_submitted'),
    [renewalRequests]
  );
  const activeRequests = useMemo(
    () => renewalRequests.filter((entry) => entry.status === 'activated'),
    [renewalRequests]
  );
  const rejectedRequests = useMemo(
    () => renewalRequests.filter((entry) => entry.status === 'rejected'),
    [renewalRequests]
  );
  const expiredSubscriptions = useMemo(
    () =>
      subscriptions
        .map((entry) => ({ entry, health: getSubscriptionHealth(entry) }))
        .filter((item) => item.health.status === 'expired' || item.health.status === 'inactive'),
    [subscriptions]
  );

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((agent) => map.set(agent.id, agent.name));
    return map;
  }, [agents]);

  const hostelsReport = publicHostelsReport ?? { items: [], totalCandidates: 0, visibleCount: 0, hiddenCount: 0 };
  const hostelsSummary = useMemo(() => ({
    total: hostelsReport.totalCandidates,
    visible: hostelsReport.visibleCount,
    hidden: hostelsReport.hiddenCount,
  }), [hostelsReport]);

  const selectedRequest = useMemo(
    () => renewalRequests.find((entry) => entry.id === selectedRequestId) || null,
    [renewalRequests, selectedRequestId]
  );
  const activateRequest = useMemo(
    () => renewalRequests.find((entry) => entry.id === activateModalRequestId) || null,
    [renewalRequests, activateModalRequestId]
  );
  const activeAgentSubscriptions = useMemo(
    () =>
      subscriptions
        .filter((entry) => entry.status === 'active')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [subscriptions]
  );
  const studentActiveSubscriptions = useMemo(
    () =>
      studentSubscriptions
        .filter((entry) => {
          const startsAt = new Date(entry.startsAt).getTime();
          const endsAt = entry.endsAt ? new Date(entry.endsAt).getTime() : Infinity;
          return startsAt <= Date.now() && endsAt > Date.now();
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [studentSubscriptions]
  );
  const studentExpiredSubscriptions = useMemo(
    () =>
      studentSubscriptions
        .filter((entry) => {
          const startsAt = new Date(entry.startsAt).getTime();
          const endsAt = entry.endsAt ? new Date(entry.endsAt).getTime() : Infinity;
          return startsAt <= Date.now() && endsAt <= Date.now();
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [studentSubscriptions]
  );
  const visibleStudentSubscriptions = useMemo(() => {
    if (activeStudentTab === 'active') {
      return studentActiveSubscriptions;
    }
    if (activeStudentTab === 'expired') {
      return studentExpiredSubscriptions;
    }
    return [];
  }, [activeStudentTab, studentActiveSubscriptions, studentExpiredSubscriptions]);

  const visibleRequests = useMemo(() => {
    if (activeTab === 'pending') {
      return pendingRequests;
    }
    if (activeTab === 'accepted') {
      return acceptedRequests;
    }
    if (activeTab === 'transaction') {
      return transactionRequests;
    }
    if (activeTab === 'active') {
      return activeRequests;
    }
    if (activeTab === 'rejected') {
      return rejectedRequests;
    }
    return [];
  }, [activeTab, pendingRequests, acceptedRequests, transactionRequests, activeRequests, rejectedRequests]);

  const openAcceptModal = (requestId: string) => {
    setSelectedRequestId(requestId);
    setAcceptPaymentPhone(DEFAULT_PAYMENT_PHONE);
    setAcceptPaymentInstructions(DEFAULT_PAYMENT_INSTRUCTIONS);
    setAcceptDetailsEditable(false);
    setRejectReason('payment_not_received');
    setCustomRejectReason('');
    setShowRejectConfirm(false);
    setAcceptModalOpen(true);
  };

  const closeAcceptModal = () => {
    if (submitting) {
      return;
    }
    setAcceptModalOpen(false);
  };

  const closeActivateModal = () => {
    if (submitting) {
      return;
    }
    setActivateModalRequestId(null);
  };

  const closeRequestDetailsModal = () => {
    if (submitting) {
      return;
    }
    setSelectedRequestId(null);
  };

  const openScreenshotPreview = (url: string, label: string) => {
    setPreviewImageUrl(url);
    setPreviewImageLabel(label);
  };

  const closeScreenshotPreview = () => {
    setPreviewImageUrl(null);
    setPreviewImageLabel('');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-100 bg-white p-5 space-y-5">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">Agent Subscription Workflow</h3>
          <p className="text-xs text-slate-500 mt-1">Use the status blocks below and click each to open its content.</p>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`rounded-xl border px-3 py-2 text-left ${
              activeTab === 'pending' ? 'border-amber-400 bg-amber-50' : 'border-amber-200 bg-amber-50/60'
            }`}
          >
            <p className="text-[11px] font-semibold text-amber-700">Request</p>
            <p className="mt-1 text-xl font-black text-amber-800">{pendingRequests.length}</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('accepted')}
            className={`rounded-xl border px-3 py-2 text-left ${
              activeTab === 'accepted' ? 'border-blue-400 bg-blue-50' : 'border-blue-200 bg-blue-50/60'
            }`}
          >
            <p className="text-[11px] font-semibold text-blue-700">Accepted</p>
            <p className="mt-1 text-xl font-black text-blue-800">{acceptedRequests.length}</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transaction')}
            className={`rounded-xl border px-3 py-2 text-left ${
              activeTab === 'transaction' ? 'border-violet-400 bg-violet-50' : 'border-violet-200 bg-violet-50/60'
            }`}
          >
            <p className="text-[11px] font-semibold text-violet-700">Transaction</p>
            <p className="mt-1 text-xl font-black text-violet-800">{transactionRequests.length}</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`rounded-xl border px-3 py-2 text-left ${
              activeTab === 'active' ? 'border-emerald-400 bg-emerald-50' : 'border-emerald-200 bg-emerald-50/60'
            }`}
          >
            <p className="text-[11px] font-semibold text-emerald-700">Active</p>
            <p className="mt-1 text-xl font-black text-emerald-800">{activeRequests.length}</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rejected')}
            className={`rounded-xl border px-3 py-2 text-left ${
              activeTab === 'rejected' ? 'border-rose-400 bg-rose-50' : 'border-rose-200 bg-rose-50/60'
            }`}
          >
            <p className="text-[11px] font-semibold text-rose-700">Rejected</p>
            <p className="mt-1 text-xl font-black text-rose-800">{rejectedRequests.length}</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('expired')}
            className={`rounded-xl border px-3 py-2 text-left ${
              activeTab === 'expired' ? 'border-slate-500 bg-slate-100' : 'border-slate-300 bg-slate-50'
            }`}
          >
            <p className="text-[11px] font-semibold text-slate-700">Expired</p>
            <p className="mt-1 text-xl font-black text-slate-800">{expiredSubscriptions.length}</p>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {activeTab === 'expired' ? (
          <div className="max-h-80 overflow-y-auto">
            {expiredSubscriptions.length === 0 ? (
              <p className="px-3 py-3 text-xs text-slate-500">No expired subscriptions.</p>
            ) : (
              expiredSubscriptions.map(({ entry, health }) => (
                <div key={`expired-${entry.id}`} className="px-3 py-2.5 border-b border-slate-100 last:border-b-0 text-xs">
                  <p className="font-semibold text-slate-800">{agentNameById.get(entry.agentId) || entry.agentId}</p>
                  <p className="text-slate-600">
                    {health.status === 'inactive' ? 'Paused' : 'Expired'} | Ends: {formatDate(entry.endsAt)}
                  </p>
                </div>
              ))
            )}
          </div>
          
        ) : (
          <div className="max-h-80 overflow-y-auto overflow-x-auto">
            {visibleRequests.length === 0 ? (
              <div className="min-h-[120px]" />
            ) : (
              <div className="min-w-[680px]">
                <div className="grid grid-cols-[1.2fr_1.9fr_1.3fr] gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Agent</p>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Subscription</p>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Date</p>
                </div>
                {visibleRequests.map((request) => (
                  <button
                    key={`request-${request.id}`}
                    type="button"
                    onClick={() => setSelectedRequestId(request.id)}
                    className="w-full grid grid-cols-[1.2fr_1.9fr_1.3fr] gap-2 items-center text-left px-3 py-2.5 border-b border-slate-100 last:border-b-0 hover:bg-slate-50"
                  >
                    <p className="text-xs font-semibold text-slate-800 truncate whitespace-nowrap">
                      {agentNameById.get(request.agentId) || request.agentId}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate whitespace-nowrap">
                      {formatPlanWithAmount(request.planLabel, request.amount)}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate whitespace-nowrap">
                      {formatDate(request.updatedAt || request.submittedAt)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white p-5 space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-100">
            <p className="text-xs font-bold text-slate-700">Student Subscription Workflow</p>
          </div>

          <div className="grid grid-cols-2 xl:grid-cols-6 gap-3 p-4">
            <button
              type="button"
              onClick={() => setActiveStudentTab('pending')}
              className={`rounded-xl border px-3 py-2 text-left ${
                activeStudentTab === 'pending' ? 'border-amber-400 bg-amber-50' : 'border-amber-200 bg-amber-50/60'
              }`}
            >
              <p className="text-[11px] font-semibold text-amber-700">Request</p>
              <p className="mt-1 text-xl font-black text-amber-800">{studentRequests.filter((r) => r.status === 'pending').length}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveStudentTab('accepted')}
              className={`rounded-xl border px-3 py-2 text-left ${
                activeStudentTab === 'accepted' ? 'border-blue-400 bg-blue-50' : 'border-blue-200 bg-blue-50/60'
              }`}
            >
              <p className="text-[11px] font-semibold text-blue-700">Accepted</p>
              <p className="mt-1 text-xl font-black text-blue-800">{studentRequests.filter((r) => r.status === 'accepted').length}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveStudentTab('transaction')}
              className={`rounded-xl border px-3 py-2 text-left ${
                activeStudentTab === 'transaction' ? 'border-violet-400 bg-violet-50' : 'border-violet-200 bg-violet-50/60'
              }`}
            >
              <p className="text-[11px] font-semibold text-violet-700">Transaction</p>
              <p className="mt-1 text-xl font-black text-violet-800">{studentRequests.filter((r) => r.status === 'transaction_submitted').length}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveStudentTab('active')}
              className={`rounded-xl border px-3 py-2 text-left ${
                activeStudentTab === 'active' ? 'border-emerald-400 bg-emerald-50' : 'border-emerald-200 bg-emerald-50/60'
              }`}
            >
              <p className="text-[11px] font-semibold text-emerald-700">Active</p>
              <p className="mt-1 text-xl font-black text-emerald-800">{studentActiveSubscriptions.length}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveStudentTab('rejected')}
              className={`rounded-xl border px-3 py-2 text-left ${
                activeStudentTab === 'rejected' ? 'border-rose-400 bg-rose-50' : 'border-rose-200 bg-rose-50/60'
              }`}
            >
              <p className="text-[11px] font-semibold text-rose-700">Rejected</p>
              <p className="mt-1 text-xl font-black text-rose-800">{studentRequests.filter((r) => r.status === 'rejected').length}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveStudentTab('expired')}
              className={`rounded-xl border px-3 py-2 text-left ${
                activeStudentTab === 'expired' ? 'border-slate-500 bg-slate-100' : 'border-slate-300 bg-slate-50'
              }`}
            >
              <p className="text-[11px] font-semibold text-slate-700">Expired</p>
              <p className="mt-1 text-xl font-black text-slate-800">{studentExpiredSubscriptions.length}</p>
            </button>
          </div>
          <div className="px-3 py-2 flex items-center justify-end">
            <button
              type="button"
              onClick={async () => {
                setRepairing(true);
                try {
                  const ok = await props.onRepairUnlocks();
                  if (ok) {
                    // Parent will refresh data automatically
                  }
                } finally {
                  setRepairing(false);
                }
              }}
              disabled={repairing}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-60"
            >
              {repairing ? 'Repairing...' : 'Repair student unlocks'}
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto overflow-x-auto border-t border-slate-100 px-3 py-2">
            {activeStudentTab === 'pending' || activeStudentTab === 'accepted' || activeStudentTab === 'transaction' || activeStudentTab === 'rejected' ? (
              (() => {
                const filtered = studentRequests.filter((r) => {
                  if (activeStudentTab === 'pending') return r.status === 'pending';
                  if (activeStudentTab === 'accepted') return r.status === 'accepted';
                  if (activeStudentTab === 'transaction') return r.status === 'transaction_submitted';
                  if (activeStudentTab === 'rejected') return r.status === 'rejected';
                  return false;
                });
                return filtered.length === 0 ? (
                  <div className="min-h-[120px]" />
                ) : (
                  <div className="min-w-[680px]">
                    <div className="grid grid-cols-[1.2fr_1.3fr_1.3fr_0.9fr] gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Student</p>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Contact</p>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Submitted</p>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Action</p>
                    </div>
                    {filtered.map((req) => (
                      <div
                      key={req.id}
                      className="grid grid-cols-[1.2fr_1.3fr_1.3fr_0.9fr] gap-2 items-center px-3 py-2.5 border-b border-slate-100 last:border-b-0 bg-white cursor-pointer hover:bg-slate-50"
                      onClick={() => {
                        setSelectedStudentRequestId(req.id);
                        setAcceptPaymentPhone(req.adminPaymentPhone || DEFAULT_PAYMENT_PHONE);
                        setAcceptPaymentInstructions(req.adminPaymentInstructions || DEFAULT_PAYMENT_INSTRUCTIONS);
                        setAcceptDetailsEditable(false);
                        setAcceptModalOpen(true);
                      }}
                    >
                        <p className="text-xs font-semibold text-slate-800 truncate">{req.studentName || req.name}</p>
                        <p className="text-[11px] text-slate-600 truncate">{req.contactMethod === 'phone' ? req.contactValue : req.contactValue}</p>
                        <p className="text-[11px] text-slate-500 truncate">{formatDate(req.submittedAt)}</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedStudentRequestId(req.id);
                              setAcceptPaymentPhone(req.adminPaymentPhone || DEFAULT_PAYMENT_PHONE);
                              setAcceptPaymentInstructions(req.adminPaymentInstructions || DEFAULT_PAYMENT_INSTRUCTIONS);
                              setAcceptDetailsEditable(false);
                              setAcceptModalOpen(true);
                            }}
                            className="px-3 py-1 rounded-lg border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-50"
                          >
                            {req.status === 'pending'
                              ? 'Review'
                              : req.status === 'transaction_submitted'
                                ? 'Activate'
                                : 'View'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()
            ) : (
              visibleStudentSubscriptions.length === 0 ? (
                <div className="min-h-[120px]" />
              ) : (
                <div className="min-w-[680px]">
                  <div className="grid grid-cols-[1.2fr_1.3fr_1.3fr_0.9fr] gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Student</p>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Plan</p>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Ends</p>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Action</p>
                  </div>
                  {visibleStudentSubscriptions.map((sub) => (
                    <div
                      key={sub.id}
                      className="grid grid-cols-[1.2fr_1.3fr_1.3fr_0.9fr] gap-2 items-center px-3 py-2.5 border-b border-slate-100 last:border-b-0 bg-white"
                    >
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {sub.viewerKey.replace(/^student:/, '')}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">{sub.planLabel ?? 'Member Annual'}</p>
                      <p className="text-[11px] text-slate-500 truncate">{formatDate(sub.endsAt)}</p>
                      <button
                        type="button"
                        onClick={() => void onRevokeUnlock({ viewerKey: sub.viewerKey })}
                        disabled={loading || submitting}
                        className="px-3 py-1 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-60"
                      >
                        Delete subscription
                      </button>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {selectedRequest && activeTab !== 'expired' ? (
        <div
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeRequestDetailsModal}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-900">Request Details</p>
              <span className="text-[11px] text-slate-500 capitalize">
                Status: {formatRequestStatusLabel(selectedRequest.status)}
              </span>
            </div>

            <div className="px-5 py-4 space-y-2.5">
              <p className="text-xs text-slate-700">
                Agent: {agentNameById.get(selectedRequest.agentId) || selectedRequest.agentId}
              </p>
              <p className="text-xs text-slate-600">
                {formatPlanWithAmount(selectedRequest.planLabel, selectedRequest.amount)}
              </p>
              <p className="text-xs text-slate-500">
                Ref: {selectedRequest.paymentReference} | Submitted: {formatDate(selectedRequest.submittedAt)}
              </p>
              {selectedRequest.agentTransactionId ? (
                <p className="text-xs text-slate-600">Transaction ID: {selectedRequest.agentTransactionId}</p>
              ) : null}
              {selectedRequest.agentTransactionProofImageUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    const screenshotUrl = selectedRequest.agentTransactionProofImageUrl;
                    if (!screenshotUrl) {
                      return;
                    }
                    openScreenshotPreview(screenshotUrl, 'Transaction Screenshot');
                  }}
                  className="inline-flex text-xs font-semibold text-violet-700 hover:text-violet-800"
                >
                  View transaction screenshot
                </button>
              ) : null}

            </div>

            <div className="px-5 py-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={closeRequestDetailsModal}
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Close
              </button>
              <div className="flex flex-wrap gap-2">
                {selectedRequest.status === 'pending' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openAcceptModal(selectedRequest.id)}
                      disabled={loading || submitting}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAgentRejectConfirm(true)}
                      disabled={loading || submitting}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </>
                ) : null}
                {selectedRequest.status === 'transaction_submitted' ? (
                  <button
                    type="button"
                    onClick={() => setActivateModalRequestId(selectedRequest.id)}
                    disabled={loading || submitting}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 disabled:opacity-60"
                  >
                    Activate subscription
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {acceptModalOpen && (selectedRequest || selectedStudentRequest) ? (
        <div
          className="fixed inset-0 z-[71] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeAcceptModal}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-black text-slate-900">Accept Subscription Request</h4>
            </div>
              <div className="px-5 py-4 space-y-2.5 text-sm">
              {selectedRequest ? (
                <>
                  <p>
                    <span className="font-semibold text-slate-700">Agent:</span>{' '}
                    {agentNameById.get(selectedRequest.agentId) || selectedRequest.agentId}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-700">Plan:</span>{' '}
                    {normalizePlanLabel(selectedRequest.planLabel)} (Annual)
                  </p>
                  <p>
                    <span className="font-semibold text-slate-700">Amount:</span> GHS{' '}
                    {(getCanonicalPlanAmount(selectedRequest.planLabel) ?? selectedRequest.amount).toLocaleString()}
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <span className="font-semibold text-slate-700">Student:</span>{' '}
                    {selectedStudentRequest?.studentName || selectedStudentRequest?.name}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-700">Contact:</span>{' '}
                    {selectedStudentRequest?.contactMethod === 'phone' ? selectedStudentRequest?.contactValue : selectedStudentRequest?.contactValue}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-700">Plan:</span>{' '}
                    {selectedStudentRequest?.planLabel}
                  </p>
                  {selectedStudentRequest?.transactionId ? (
                    <p>
                      <span className="font-semibold text-slate-700">Transaction ID:</span>{' '}
                      {selectedStudentRequest.transactionId}
                    </p>
                  ) : null}
                  {selectedStudentRequest?.transactionProofImageUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        const screenshotUrl = selectedStudentRequest.transactionProofImageUrl;
                        if (!screenshotUrl) {
                          return;
                        }
                        openScreenshotPreview(screenshotUrl, 'Student Payment Screenshot');
                      }}
                      className="inline-flex text-xs font-semibold text-violet-700 hover:text-violet-800"
                    >
                      View payment proof
                    </button>
                  ) : null}
                  {/* reject UI now appears on demand after clicking Reject */}
                  {selectedStudentRequest?.status === 'accepted' && !selectedStudentRequest?.transactionId ? (
                    <p className="text-xs text-slate-500">Awaiting student payment submission before activation.</p>
                  ) : null}
                </>
              )}
              {/* Transaction details removed — not needed here */}
            </div>
              <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeAcceptModal}
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              {selectedRequest ? (
                <button
                  type="button"
                  onClick={() =>
                    void onReviewRenewalRequest({
                      requestId: selectedRequest.id,
                      decision: 'accepted',
                      adminPaymentPhone: acceptPaymentPhone.trim(),
                      adminPaymentInstructions: acceptPaymentInstructions.trim(),
                    }).then(() => closeAcceptModal())
                  }
                  disabled={submitting || loading}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Confirm accept
                </button>
              ) : selectedStudentRequest ? (
                <>
                  {selectedStudentRequest.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await props.onReviewStudentRequest({
                            requestId: selectedStudentRequest.id,
                            decision: 'accepted',
                            adminPaymentPhone: acceptPaymentPhone.trim(),
                            adminPaymentInstructions: acceptPaymentInstructions.trim(),
                          });
                          if (ok) {
                            closeAcceptModal();
                          }
                        }}
                        disabled={submitting || loading}
                        className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        Confirm accept
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await props.onReviewStudentRequest({
                            requestId: selectedStudentRequest.id,
                            decision: 'rejected',
                          });
                          if (ok) {
                            closeAcceptModal();
                          }
                        }}
                        disabled={submitting || loading}
                        className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </>
                  ) : selectedStudentRequest.status === 'transaction_submitted' ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await props.onActivateStudentRequest({ requestId: selectedStudentRequest.id });
                          if (ok) {
                            closeAcceptModal();
                          }
                        }}
                        disabled={submitting || loading}
                        className="px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                              setShowRejectConfirm(true);
                            }}
                        disabled={submitting || loading}
                        className="px-4 py-2 text-sm font-semibold rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={closeAcceptModal}
                      disabled={submitting}
                      className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      Close
                    </button>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {acceptModalOpen && selectedStudentRequest && selectedStudentRequest.status === 'transaction_submitted' && showRejectConfirm ? (
        <div
          className="fixed inset-0 z-[72] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => setShowRejectConfirm(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-black text-slate-900">Reject with Reason</h4>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Select reason</label>
                <select
                  value={rejectReason}
                  onChange={(event) => setRejectReason(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="payment_not_received">Payment not received</option>
                  <option value="invalid_screenshot">Invalid or unclear screenshot</option>
                  <option value="amount_mismatch">Amount does not match</option>
                  <option value="other">Other reason</option>
                </select>
              </div>
              {rejectReason === 'other' ? (
                <textarea
                  rows={2}
                  value={customRejectReason}
                  onChange={(event) => setCustomRejectReason(event.target.value)}
                  placeholder="Enter rejection reason"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 resize-none"
                />
              ) : null}
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectConfirm(false)}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!selectedStudentRequest) return;
                  const reason = rejectReason === 'other' ? customRejectReason.trim() : rejectReason.replace(/_/g, ' ');
                  const ok = await props.onReviewStudentRequest({
                    requestId: selectedStudentRequest.id,
                    decision: 'rejected',
                    reviewNote: reason,
                  });
                  if (ok) {
                    setShowRejectConfirm(false);
                    closeAcceptModal();
                  }
                }}
                disabled={submitting || loading}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60"
              >
                Confirm reject
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {selectedRequest && activeTab !== 'expired' && showAgentRejectConfirm ? (
        <div
          className="fixed inset-0 z-[72] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => setShowAgentRejectConfirm(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-black text-slate-900">Reject with Reason</h4>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Select reason</label>
                <select
                  value={agentRejectReason}
                  onChange={(event) => setAgentRejectReason(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="payment_not_received">Payment not received</option>
                  <option value="invalid_screenshot">Invalid or unclear screenshot</option>
                  <option value="amount_mismatch">Amount does not match</option>
                  <option value="other">Other reason</option>
                </select>
              </div>
              {agentRejectReason === 'other' ? (
                <textarea
                  rows={2}
                  value={agentCustomRejectReason}
                  onChange={(event) => setAgentCustomRejectReason(event.target.value)}
                  placeholder="Enter rejection reason"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 resize-none"
                />
              ) : null}
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAgentRejectConfirm(false)}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!selectedRequest) return;
                  const reason = agentRejectReason === 'other' ? agentCustomRejectReason.trim() : agentRejectReason.replace(/_/g, ' ');
                  await onReviewRenewalRequest({
                    requestId: selectedRequest.id,
                    decision: 'rejected',
                    reviewNote: reason,
                  });
                  setShowAgentRejectConfirm(false);
                  setSelectedRequestId(null);
                  setAgentRejectReason('payment_not_received');
                  setAgentCustomRejectReason('');
                }}
                disabled={submitting || loading}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60"
              >
                Confirm reject
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {activateModalRequestId && activateRequest ? (
        <div
          className="fixed inset-0 z-[71] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeActivateModal}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-black text-slate-900">Activate Subscription</h4>
            </div>
            <div className="px-5 py-4 space-y-2 text-sm">
              <p>
                <span className="font-semibold text-slate-700">Agent:</span>{' '}
                {agentNameById.get(activateRequest.agentId) || activateRequest.agentId}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Transaction ID:</span>{' '}
                {activateRequest.agentTransactionId || 'Not set'}
              </p>
              {activateRequest.agentTransactionProofImageUrl ? (
                <button
                  type="button"
                  onClick={closeActivateModal}
                  className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  void onActivateRenewalRequest({
                    requestId: activateRequest.id,
                  }).then(() => closeActivateModal())
                }
                disabled={submitting || loading}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60"
              >
                Activate subscription
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {previewImageUrl ? (
        <div
          className="fixed inset-0 z-[73] bg-black/70 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeScreenshotPreview}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-900">{previewImageLabel || 'Screenshot'}</p>
              <button
                type="button"
                onClick={closeScreenshotPreview}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
            <div className="p-4 bg-slate-50">
              <img
                src={previewImageUrl}
                alt={previewImageLabel || 'Transaction screenshot'}
                className="w-full max-h-[72vh] object-contain rounded-lg border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
