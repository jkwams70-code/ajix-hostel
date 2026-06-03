'use client';

import React, { useMemo, useState } from 'react';
import type {
  AdminAgent,
  AdminAgentBenefitGrant,
  AdminAgentRenewalRequest,
  AdminAgentSubscription,
  AdminContactUnlock,
  AdminListing,
  AdminStudentAccessRequest,
} from './types';

type Props = {
  agents: AdminAgent[];
  listings: AdminListing[];
  subscriptions: AdminAgentSubscription[];
  unlocks: AdminContactUnlock[];
  renewalRequests: AdminAgentRenewalRequest[];
  studentAccessRequests: AdminStudentAccessRequest[];
  benefitGrants: AdminAgentBenefitGrant[];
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
  onReviewRenewalRequest: (input: {
    requestId: string;
    decision: 'accepted' | 'rejected';
    reviewNote?: string;
    adminPaymentPhone?: string;
    adminPaymentInstructions?: string;
  }) => Promise<void>;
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
  onReviewStudentAccessRequest: (input: {
    requestId: string;
    decision: 'accepted' | 'rejected';
    reviewNote?: string;
    adminPaymentPhone?: string;
    adminPaymentInstructions?: string;
  }) => Promise<void>;
  onActivateStudentAccessRequest: (input: {
    requestId: string;
  }) => Promise<void>;
};

type StatusTab = 'pending' | 'accepted' | 'transaction' | 'active' | 'rejected' | 'expired';
const DEFAULT_PAYMENT_PHONE = '0595597218';
const DEFAULT_PAYMENT_INSTRUCTIONS =
  'Send payment to this number, then upload transaction ID and screenshot to complete activation.';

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
    return 199;
  }
  if (normalized === 'plus') {
    return 399;
  }
  if (normalized === 'elite') {
    return 599;
  }
  return null;
}

function formatPlanWithAmount(planLabel: string, amount: number): string {
  const normalizedPlan = normalizePlanLabel(planLabel);
  const canonicalAmount = getCanonicalPlanAmount(planLabel);
  const displayAmount = canonicalAmount ?? amount;
  return `${normalizedPlan} (Annual) | GHS ${displayAmount.toLocaleString()}`;
}

function formatStudentPlanWithAmount(planId: AdminStudentAccessRequest['planId'], amount: number): string {
  if (planId === 'guest_7day') {
    return `Guest Access (7 Days) | GHS ${Math.max(20, amount).toLocaleString()}`;
  }
  return `Member Annual | GHS ${Math.max(100, amount).toLocaleString()}`;
}

function getStudentRequesterLabel(entry: AdminStudentAccessRequest): string {
  if (entry.actorType === 'student') {
    return entry.studentEmail || entry.viewerKey;
  }
  return entry.guestName || entry.guestPhone || entry.guestEmail || entry.viewerKey;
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
    renewalRequests,
    studentAccessRequests,
    loading,
    submitting,
    onReviewRenewalRequest,
    onActivateRenewalRequest,
    onReviewStudentAccessRequest,
    onActivateStudentAccessRequest,
  } = props;

  const [activeTab, setActiveTab] = useState<StatusTab>('pending');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);

  const [acceptModalOpen, setAcceptModalOpen] = useState(false);
  const [acceptPaymentPhone, setAcceptPaymentPhone] = useState(DEFAULT_PAYMENT_PHONE);
  const [acceptPaymentInstructions, setAcceptPaymentInstructions] = useState(DEFAULT_PAYMENT_INSTRUCTIONS);
  const [acceptDetailsEditable, setAcceptDetailsEditable] = useState(false);

  const [activateModalRequestId, setActivateModalRequestId] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewImageLabel, setPreviewImageLabel] = useState('');
  const [studentActiveTab, setStudentActiveTab] = useState<StatusTab>('pending');
  const [selectedStudentRequestId, setSelectedStudentRequestId] = useState<string | null>(null);
  const [studentAcceptModalOpen, setStudentAcceptModalOpen] = useState(false);
  const [studentAcceptPaymentPhone, setStudentAcceptPaymentPhone] = useState(DEFAULT_PAYMENT_PHONE);
  const [studentAcceptPaymentInstructions, setStudentAcceptPaymentInstructions] = useState(DEFAULT_PAYMENT_INSTRUCTIONS);
  const [studentAcceptDetailsEditable, setStudentAcceptDetailsEditable] = useState(false);
  const [studentActivateModalRequestId, setStudentActivateModalRequestId] = useState<string | null>(null);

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
  const studentPendingRequests = useMemo(
    () => studentAccessRequests.filter((entry) => entry.status === 'pending'),
    [studentAccessRequests]
  );
  const studentAcceptedRequests = useMemo(
    () => studentAccessRequests.filter((entry) => entry.status === 'accepted'),
    [studentAccessRequests]
  );
  const studentTransactionRequests = useMemo(
    () => studentAccessRequests.filter((entry) => entry.status === 'transaction_submitted'),
    [studentAccessRequests]
  );
  const studentActiveRequests = useMemo(
    () => studentAccessRequests.filter((entry) => entry.status === 'activated'),
    [studentAccessRequests]
  );
  const studentRejectedRequests = useMemo(
    () => studentAccessRequests.filter((entry) => entry.status === 'rejected'),
    [studentAccessRequests]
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

  const selectedRequest = useMemo(
    () => renewalRequests.find((entry) => entry.id === selectedRequestId) || null,
    [renewalRequests, selectedRequestId]
  );
  const activateRequest = useMemo(
    () => renewalRequests.find((entry) => entry.id === activateModalRequestId) || null,
    [renewalRequests, activateModalRequestId]
  );
  const selectedStudentRequest = useMemo(
    () => studentAccessRequests.find((entry) => entry.id === selectedStudentRequestId) || null,
    [studentAccessRequests, selectedStudentRequestId]
  );
  const studentActivateRequest = useMemo(
    () => studentAccessRequests.find((entry) => entry.id === studentActivateModalRequestId) || null,
    [studentAccessRequests, studentActivateModalRequestId]
  );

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
  const visibleStudentRequests = useMemo(() => {
    if (studentActiveTab === 'pending') {
      return studentPendingRequests;
    }
    if (studentActiveTab === 'accepted') {
      return studentAcceptedRequests;
    }
    if (studentActiveTab === 'transaction') {
      return studentTransactionRequests;
    }
    if (studentActiveTab === 'active') {
      return studentActiveRequests;
    }
    if (studentActiveTab === 'rejected') {
      return studentRejectedRequests;
    }
    return [];
  }, [
    studentActiveTab,
    studentPendingRequests,
    studentAcceptedRequests,
    studentTransactionRequests,
    studentActiveRequests,
    studentRejectedRequests,
  ]);

  const openAcceptModal = (requestId: string) => {
    setSelectedRequestId(requestId);
    setAcceptPaymentPhone(DEFAULT_PAYMENT_PHONE);
    setAcceptPaymentInstructions(DEFAULT_PAYMENT_INSTRUCTIONS);
    setAcceptDetailsEditable(false);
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

  const openStudentAcceptModal = (requestId: string) => {
    setSelectedStudentRequestId(requestId);
    setStudentAcceptPaymentPhone(DEFAULT_PAYMENT_PHONE);
    setStudentAcceptPaymentInstructions(DEFAULT_PAYMENT_INSTRUCTIONS);
    setStudentAcceptDetailsEditable(false);
    setStudentAcceptModalOpen(true);
  };

  const closeStudentAcceptModal = () => {
    if (submitting) {
      return;
    }
    setStudentAcceptModalOpen(false);
  };

  const closeStudentActivateModal = () => {
    if (submitting) {
      return;
    }
    setStudentActivateModalRequestId(null);
  };

  const closeStudentRequestDetailsModal = () => {
    if (submitting) {
      return;
    }
    setSelectedStudentRequestId(null);
  };

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 space-y-5">
      <div>
        <h3 className="font-display text-base font-bold text-slate-900">Subscription Workflow</h3>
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
        <div className="px-3 py-2 border-b border-slate-100">
          <p className="text-xs font-bold text-slate-700">
            {activeTab === 'pending' && 'Requests'}
            {activeTab === 'accepted' && 'Accepted Requests'}
            {activeTab === 'transaction' && 'Transaction Submissions'}
            {activeTab === 'active' && 'Active Subscriptions'}
            {activeTab === 'rejected' && 'Rejected Requests'}
            {activeTab === 'expired' && 'Expired / Paused Subscriptions'}
          </p>
        </div>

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
              <p className="px-3 py-3 text-xs text-slate-500">No records here yet.</p>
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

      <div className="pt-2">
        <h3 className="font-display text-base font-bold text-slate-900">Student Access Workflow</h3>
        <p className="text-xs text-slate-500 mt-1">
          Separate student payment approvals for Guest 7-day and Member Annual access.
        </p>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => setStudentActiveTab('pending')}
          className={`rounded-xl border px-3 py-2 text-left ${
            studentActiveTab === 'pending' ? 'border-amber-400 bg-amber-50' : 'border-amber-200 bg-amber-50/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-amber-700">Request</p>
          <p className="mt-1 text-xl font-black text-amber-800">{studentPendingRequests.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setStudentActiveTab('accepted')}
          className={`rounded-xl border px-3 py-2 text-left ${
            studentActiveTab === 'accepted' ? 'border-blue-400 bg-blue-50' : 'border-blue-200 bg-blue-50/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-blue-700">Accepted</p>
          <p className="mt-1 text-xl font-black text-blue-800">{studentAcceptedRequests.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setStudentActiveTab('transaction')}
          className={`rounded-xl border px-3 py-2 text-left ${
            studentActiveTab === 'transaction' ? 'border-violet-400 bg-violet-50' : 'border-violet-200 bg-violet-50/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-violet-700">Transaction</p>
          <p className="mt-1 text-xl font-black text-violet-800">{studentTransactionRequests.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setStudentActiveTab('active')}
          className={`rounded-xl border px-3 py-2 text-left ${
            studentActiveTab === 'active' ? 'border-emerald-400 bg-emerald-50' : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-emerald-700">Active</p>
          <p className="mt-1 text-xl font-black text-emerald-800">{studentActiveRequests.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setStudentActiveTab('rejected')}
          className={`rounded-xl border px-3 py-2 text-left ${
            studentActiveTab === 'rejected' ? 'border-rose-400 bg-rose-50' : 'border-rose-200 bg-rose-50/60'
          }`}
        >
          <p className="text-[11px] font-semibold text-rose-700">Rejected</p>
          <p className="mt-1 text-xl font-black text-rose-800">{studentRejectedRequests.length}</p>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-3 py-2 border-b border-slate-100">
          <p className="text-xs font-bold text-slate-700">
            {studentActiveTab === 'pending' && 'Student Requests'}
            {studentActiveTab === 'accepted' && 'Accepted Student Requests'}
            {studentActiveTab === 'transaction' && 'Student Transaction Submissions'}
            {studentActiveTab === 'active' && 'Active Student Access'}
            {studentActiveTab === 'rejected' && 'Rejected Student Requests'}
          </p>
        </div>
        <div className="max-h-80 overflow-y-auto overflow-x-auto">
          {visibleStudentRequests.length === 0 ? (
            <p className="px-3 py-3 text-xs text-slate-500">No student records here yet.</p>
          ) : (
            <div className="min-w-[760px]">
              <div className="grid grid-cols-[1.5fr_1.7fr_1.3fr] gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Student / Guest</p>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Access Plan</p>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Date</p>
              </div>
              {visibleStudentRequests.map((request) => (
                <button
                  key={`student-request-${request.id}`}
                  type="button"
                  onClick={() => setSelectedStudentRequestId(request.id)}
                  className="w-full grid grid-cols-[1.5fr_1.7fr_1.3fr] gap-2 items-center text-left px-3 py-2.5 border-b border-slate-100 last:border-b-0 hover:bg-slate-50"
                >
                  <p className="text-xs font-semibold text-slate-800 truncate whitespace-nowrap">
                    {getStudentRequesterLabel(request)}
                  </p>
                  <p className="text-[11px] text-slate-600 truncate whitespace-nowrap">
                    {formatStudentPlanWithAmount(request.planId, request.amount)}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate whitespace-nowrap">
                    {formatDate(request.updatedAt || request.submittedAt)}
                  </p>
                </button>
              ))}
            </div>
          )}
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
                      onClick={() =>
                        void onReviewRenewalRequest({
                          requestId: selectedRequest.id,
                          decision: 'rejected',
                        }).then(() => setSelectedRequestId(null))
                      }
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

      {acceptModalOpen && selectedRequest ? (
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
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-500">Transaction details</p>
                <button
                  type="button"
                  onClick={() => setAcceptDetailsEditable((previous) => !previous)}
                  className="text-[11px] font-semibold text-violet-700 hover:text-violet-800"
                >
                  {acceptDetailsEditable ? 'Lock' : 'Edit'}
                </button>
              </div>
              <input
                value={acceptPaymentPhone}
                onChange={(event) => setAcceptPaymentPhone(event.target.value)}
                placeholder="Payment number"
                readOnly={!acceptDetailsEditable}
                className={`input-field text-xs ${
                  acceptDetailsEditable ? '' : 'cursor-not-allowed bg-slate-100 text-slate-500'
                }`}
              />
              <textarea
                rows={3}
                value={acceptPaymentInstructions}
                onChange={(event) => setAcceptPaymentInstructions(event.target.value)}
                placeholder="Payment instructions"
                readOnly={!acceptDetailsEditable}
                className={`input-field text-xs resize-none ${
                  acceptDetailsEditable ? '' : 'cursor-not-allowed bg-slate-100 text-slate-500'
                }`}
              />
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
                  onClick={() => {
                    const screenshotUrl = activateRequest.agentTransactionProofImageUrl;
                    if (!screenshotUrl) {
                      return;
                    }
                    openScreenshotPreview(screenshotUrl, 'Transaction Screenshot');
                  }}
                  className="inline-flex text-xs font-semibold text-violet-700 hover:text-violet-800"
                >
                  View screenshot
                </button>
              ) : (
                <p className="text-xs text-slate-500">No screenshot uploaded.</p>
              )}
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeActivateModal}
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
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

      {selectedStudentRequest ? (
        <div
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeStudentRequestDetailsModal}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-900">Student Request Details</p>
              <span className="text-[11px] text-slate-500 capitalize">
                Status: {formatRequestStatusLabel(selectedStudentRequest.status)}
              </span>
            </div>
            <div className="px-5 py-4 space-y-2.5">
              <p className="text-xs text-slate-700">
                Requester: {getStudentRequesterLabel(selectedStudentRequest)}
              </p>
              {selectedStudentRequest.guestPhone ? (
                <p className="text-xs text-slate-600">Phone: {selectedStudentRequest.guestPhone}</p>
              ) : null}
              {selectedStudentRequest.guestEmail ? (
                <p className="text-xs text-slate-600">Email: {selectedStudentRequest.guestEmail}</p>
              ) : null}
              <p className="text-xs text-slate-600">
                {formatStudentPlanWithAmount(selectedStudentRequest.planId, selectedStudentRequest.amount)}
              </p>
              <p className="text-xs text-slate-500">
                Ref: {selectedStudentRequest.paymentReference} | Submitted: {formatDate(selectedStudentRequest.submittedAt)}
              </p>
              {selectedStudentRequest.studentTransactionId ? (
                <p className="text-xs text-slate-600">Transaction ID: {selectedStudentRequest.studentTransactionId}</p>
              ) : null}
              {selectedStudentRequest.studentTransactionProofImageUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    const screenshotUrl = selectedStudentRequest.studentTransactionProofImageUrl;
                    if (!screenshotUrl) {
                      return;
                    }
                    openScreenshotPreview(screenshotUrl, 'Student Transaction Screenshot');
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
                onClick={closeStudentRequestDetailsModal}
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Close
              </button>
              <div className="flex flex-wrap gap-2">
                {selectedStudentRequest.status === 'pending' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openStudentAcceptModal(selectedStudentRequest.id)}
                      disabled={loading || submitting}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onReviewStudentAccessRequest({
                          requestId: selectedStudentRequest.id,
                          decision: 'rejected',
                        }).then(() => setSelectedStudentRequestId(null))
                      }
                      disabled={loading || submitting}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </>
                ) : null}
                {selectedStudentRequest.status === 'transaction_submitted' ? (
                  <button
                    type="button"
                    onClick={() => setStudentActivateModalRequestId(selectedStudentRequest.id)}
                    disabled={loading || submitting}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 disabled:opacity-60"
                  >
                    Activate access
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {studentAcceptModalOpen && selectedStudentRequest ? (
        <div
          className="fixed inset-0 z-[71] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeStudentAcceptModal}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-black text-slate-900">Accept Student Request</h4>
            </div>
            <div className="px-5 py-4 space-y-2.5 text-sm">
              <p>
                <span className="font-semibold text-slate-700">Requester:</span>{' '}
                {getStudentRequesterLabel(selectedStudentRequest)}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Plan:</span>{' '}
                {selectedStudentRequest.planId === 'guest_7day' ? 'Guest Access (7 Days)' : 'Member Annual'}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Amount:</span> GHS{' '}
                {selectedStudentRequest.amount.toLocaleString()}
              </p>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-500">Transaction details</p>
                <button
                  type="button"
                  onClick={() => setStudentAcceptDetailsEditable((previous) => !previous)}
                  className="text-[11px] font-semibold text-violet-700 hover:text-violet-800"
                >
                  {studentAcceptDetailsEditable ? 'Lock' : 'Edit'}
                </button>
              </div>
              <input
                value={studentAcceptPaymentPhone}
                onChange={(event) => setStudentAcceptPaymentPhone(event.target.value)}
                readOnly={!studentAcceptDetailsEditable}
                className={`input-field text-xs ${
                  studentAcceptDetailsEditable ? '' : 'cursor-not-allowed bg-slate-100 text-slate-500'
                }`}
              />
              <textarea
                rows={3}
                value={studentAcceptPaymentInstructions}
                onChange={(event) => setStudentAcceptPaymentInstructions(event.target.value)}
                readOnly={!studentAcceptDetailsEditable}
                className={`input-field text-xs resize-none ${
                  studentAcceptDetailsEditable ? '' : 'cursor-not-allowed bg-slate-100 text-slate-500'
                }`}
              />
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeStudentAcceptModal}
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void onReviewStudentAccessRequest({
                    requestId: selectedStudentRequest.id,
                    decision: 'accepted',
                    adminPaymentPhone: studentAcceptPaymentPhone.trim(),
                    adminPaymentInstructions: studentAcceptPaymentInstructions.trim(),
                  }).then(() => closeStudentAcceptModal())
                }
                disabled={submitting || loading}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                Confirm accept
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {studentActivateModalRequestId && studentActivateRequest ? (
        <div
          className="fixed inset-0 z-[71] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeStudentActivateModal}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-black text-slate-900">Activate Student Access</h4>
            </div>
            <div className="px-5 py-4 space-y-2 text-sm">
              <p>
                <span className="font-semibold text-slate-700">Requester:</span>{' '}
                {getStudentRequesterLabel(studentActivateRequest)}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Transaction ID:</span>{' '}
                {studentActivateRequest.studentTransactionId || 'Not set'}
              </p>
              {studentActivateRequest.studentTransactionProofImageUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    const screenshotUrl = studentActivateRequest.studentTransactionProofImageUrl;
                    if (!screenshotUrl) {
                      return;
                    }
                    openScreenshotPreview(screenshotUrl, 'Student Transaction Screenshot');
                  }}
                  className="inline-flex text-xs font-semibold text-violet-700 hover:text-violet-800"
                >
                  View screenshot
                </button>
              ) : (
                <p className="text-xs text-slate-500">No screenshot uploaded.</p>
              )}
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeStudentActivateModal}
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void onActivateStudentAccessRequest({
                    requestId: studentActivateRequest.id,
                  }).then(() => closeStudentActivateModal())
                }
                disabled={submitting || loading}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60"
              >
                Activate access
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
