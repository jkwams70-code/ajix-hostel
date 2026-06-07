'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, XCircle } from 'lucide-react';
import { STUDENT_SUBSCRIPTION_PLANS } from '@/lib/monetizationPlans';
import { getStudentSessionAccount, type StudentAuthAccount } from '@/lib/studentAuthClient';
import { uploadImageIfNeeded } from '@/app/agent-onboarding/lib/imageUploadClient';

type StudentSubscriptionRequest = {
  id: string;
  planLabel: string;
  durationDays: number;
  amount: number;
  status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
  paymentMethod: string;
  paymentReference: string;
  proofImageUrl?: string | null;
  note?: string | null;
  adminPaymentPhone?: string | null;
  adminPaymentInstructions?: string | null;
  transactionId?: string | null;
  transactionProofImageUrl?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  reviewNote?: string | null;
  transactionSubmittedAt?: string | null;
  activatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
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
  requests: StudentSubscriptionRequest[];
};

function getStatusLabel(status: StudentSubscriptionRequest['status']) {
  if (status === 'transaction_submitted') return 'Payment Submitted';
  if (status === 'activated') return 'Active';
  if (status === 'accepted') return 'Awaiting payment';
  if (status === 'rejected') return 'Rejected';
  return 'Pending';
}

function getActionLabel(currentPlanLabel: string, nextPlanLabel: string) {
  const current = currentPlanLabel.trim().toLowerCase();
  const next = nextPlanLabel.trim().toLowerCase();
  if (!current || current === 'free') return 'Subscribe';
  if (current === next) return 'Renew';
  return 'Switch plan';
}

const STUDENT_PLAN_ACCENTS: Record<string, { border: string; bg: string; pill: string; text: string; chip: string }> = {
  member_7day: {
    border: 'border-sky-300',
    bg: 'bg-sky-50/70',
    pill: 'bg-sky-100 text-sky-800 border-sky-200',
    text: 'text-sky-800',
    chip: 'bg-sky-600 text-white',
  },
  member_30day: {
    border: 'border-emerald-300',
    bg: 'bg-emerald-50/70',
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    text: 'text-emerald-800',
    chip: 'bg-emerald-600 text-white',
  },
  member_356day: {
    border: 'border-amber-300',
    bg: 'bg-amber-50/75',
    pill: 'bg-amber-100 text-amber-800 border-amber-200',
    text: 'text-amber-800',
    chip: 'bg-amber-500 text-slate-950',
  },
};

function getStudentPlanAccent(planId: string) {
  return STUDENT_PLAN_ACCENTS[planId] || STUDENT_PLAN_ACCENTS.member_7day;
}

function formatDateTime(value?: string | null) {
  if (!value) {
    return 'Not set';
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Not set';
  }
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildStatusNotice(
  snapshot: StudentSubscriptionSnapshot | null,
  latestRequest: StudentSubscriptionRequest | null
): string | null {
  if (latestRequest) {
    if (latestRequest.status === 'accepted') {
      return 'Subscription request accepted. Submit your payment confirmation to continue.';
    }
    if (latestRequest.status === 'transaction_submitted') {
      return 'Payment confirmation submitted successfully. Awaiting admin activation.';
    }
    if (latestRequest.status === 'activated') {
      return 'Subscription activated successfully.';
    }
    if (latestRequest.status === 'rejected') {
      return latestRequest.reviewNote
        ? `Subscription request rejected. Reason: ${latestRequest.reviewNote}`
        : 'Subscription request rejected.';
    }
    return 'Subscription request sent successfully. You will receive a response shortly.';
  }

  if (snapshot?.status === 'active') {
    return `Subscription active on ${snapshot.planLabel}.`;
  }

  return null;
}

function splitPaymentInstructions(value?: string | null) {
  const lines = String(value || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const firstLine = lines[0] || '';
  const hasRecipientLine = /^Send payment to:/i.test(firstLine);
  return {
    recipientLine: hasRecipientLine ? firstLine.replace(/^Send payment to:\s*/i, '') : '',
    instructionLines: hasRecipientLine ? lines.slice(1) : lines,
  };
}

function parseRecipientDisplay(value: string) {
  const trimmed = String(value || '').trim();
  const match = trimmed.match(/^(.*?)\s*\((.*?)\)$/);
  if (!match) {
    return { primary: trimmed, secondary: '' };
  }
  const first = match[1].trim();
  const second = match[2].trim();
  const digitCount = (text: string) => (text.match(/\d/g) || []).length;
  return digitCount(second) >= digitCount(first)
    ? { primary: second, secondary: first }
    : { primary: first, secondary: second };
}

export default function StudentSubscriptionPlans({ onClose }: { onClose: () => void }) {
  const snapshotCacheKey = 'student-subscription-snapshot-cache';
  const [studentSession, setStudentSession] = useState<StudentAuthAccount | null>(null);
  const [snapshot, setSnapshot] = useState<StudentSubscriptionSnapshot | null>(() => {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const cached = window.sessionStorage.getItem(snapshotCacheKey);
      return cached ? (JSON.parse(cached) as StudentSubscriptionSnapshot) : null;
    } catch {
      return null;
    }
  });
  const [loadingSnapshot, setLoadingSnapshot] = useState(true);
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [transactionSubmitting, setTransactionSubmitting] = useState(false);
  const [confirmPlanId, setConfirmPlanId] = useState<string | null>(null);
  const [paymentDetailsRequestId, setPaymentDetailsRequestId] = useState<string | null>(null);
  const [transactionRequestId, setTransactionRequestId] = useState<string | null>(null);
  const [transactionIdDraft, setTransactionIdDraft] = useState('');
  const [transactionProofDraft, setTransactionProofDraft] = useState('');
  const [transactionNoteDraft, setTransactionNoteDraft] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const transactionProofInputRef = useRef<HTMLInputElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const showFeedback = useCallback((message: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback(message);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  }, []);

  const loadSnapshot = async () => {
    setLoadingSnapshot(true);
    try {
      const [sessionResponse, subscriptionResponse] = await Promise.all([
        getStudentSessionAccount(),
        fetch('/api/students/subscription', { cache: 'no-store' }),
      ]);

      setStudentSession(sessionResponse);

      if (subscriptionResponse.ok) {
        const payload = (await subscriptionResponse.json()) as {
          ok?: boolean;
          data?: StudentSubscriptionSnapshot;
          error?: string;
        };
        if (payload.ok && payload.data) {
          setSnapshot(payload.data);
          try {
            window.sessionStorage.setItem(snapshotCacheKey, JSON.stringify(payload.data));
          } catch {
            // ignore cache write issues
          }
        }
      }
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Unable to load subscription status.');
    } finally {
      setLoadingSnapshot(false);
    }
  };

  useEffect(() => {
    void loadSnapshot();
  }, []);

  const refreshSnapshot = async () => {
    try {
      const response = await fetch('/api/students/subscription', { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as { ok?: boolean; data?: StudentSubscriptionSnapshot };
      if (payload.ok && payload.data) {
        setSnapshot(payload.data);
        try {
          window.sessionStorage.setItem(snapshotCacheKey, JSON.stringify(payload.data));
        } catch {
          // ignore cache write issues
        }
      }
    } catch {
      // ignore refresh errors
    }
  };

  const latestRequest = snapshot?.requests?.[0] || null;
  const subscriptionProcessActive = Boolean(
    latestRequest && ['pending', 'accepted', 'transaction_submitted'].includes(latestRequest.status)
  );
  const currentStatusNotice = useMemo(
    () => buildStatusNotice(snapshot, latestRequest),
    [snapshot, latestRequest]
  );
  const currentStatusTone =
    latestRequest?.status === 'activated'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 shadow-sm shadow-emerald-100'
      : subscriptionProcessActive
        ? 'border-amber-300 bg-amber-50 text-amber-950 shadow-sm shadow-amber-100'
        : 'border-slate-200 bg-slate-50 text-slate-600';

  useEffect(() => {
    if (!currentStatusNotice) {
      return;
    }
    showFeedback(currentStatusNotice);
  }, [currentStatusNotice, showFeedback]);

  const closeConfirmModal = () => {
    if (requestSubmitting) {
      return;
    }
    setConfirmPlanId(null);
  };

  const closeTransactionModal = () => {
    if (transactionSubmitting) {
      return;
    }
    setTransactionRequestId(null);
    setTransactionIdDraft('');
    setTransactionProofDraft('');
    setTransactionNoteDraft('');
  };

  const closePaymentDetailsModal = () => {
    if (transactionSubmitting || requestSubmitting) {
      return;
    }
    setPaymentDetailsRequestId(null);
  };

  const submitRequest = async (planId: string) => {
    const plan = STUDENT_SUBSCRIPTION_PLANS.find((entry) => entry.id === planId);
    if (!plan) {
      return;
    }
    if (!studentSession) {
      showFeedback('Please sign in as a student first.');
      return;
    }

    setRequestSubmitting(true);
    setFeedback(null);
    try {
      const paymentReference = `STD-${plan.id.toUpperCase()}-${Date.now()}`;
      const response = await fetch('/api/students/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request',
          planLabel: plan.label,
          durationDays: plan.durationDays,
          amount: plan.amount,
          paymentMethod: 'mobile_money',
          paymentReference,
          note: `${snapshot?.planLabel || 'Free'} to ${plan.label} request`,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: StudentSubscriptionSnapshot;
      };

      if (!response.ok || !payload.ok) {
        showFeedback(payload.error || 'Unable to submit subscription request.');
        return;
      }

      if (payload.data) {
        setSnapshot(payload.data);
      } else {
        await refreshSnapshot();
      }

      showFeedback(
        `Request sent for ${plan.label}. Payment reference: ${paymentReference}. Wait for admin review before submitting proof.`
      );
      setConfirmPlanId(null);
    } catch {
      showFeedback('Unable to submit subscription request. Please try again.');
    } finally {
      setRequestSubmitting(false);
    }
  };

  const openPaymentDetailsModal = (requestId: string) => {
    setPaymentDetailsRequestId(requestId);
    setTransactionIdDraft('');
    setTransactionProofDraft('');
    setTransactionNoteDraft('');
    setFeedback(null);
  };

  const openTransactionModal = (requestId: string) => {
    setTransactionRequestId(requestId);
    setPaymentDetailsRequestId(null);
    setTransactionIdDraft('');
    setTransactionProofDraft('');
    setTransactionNoteDraft('');
    setFeedback(null);
  };

  const submitTransactionDetails = async () => {
    if (!transactionRequestId) {
      return;
    }
    if (!transactionIdDraft.trim() || !transactionProofDraft.trim()) {
      showFeedback('Enter transaction ID and upload screenshot before confirming.');
      return;
    }

    setTransactionSubmitting(true);
    setFeedback(null);
    try {
      const uploadedProof = await uploadImageIfNeeded(transactionProofDraft, 'subscription-payment');
      const response = await fetch('/api/students/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submitTransaction',
          requestId: transactionRequestId,
          transactionId: transactionIdDraft.trim(),
          proofImageUrl: uploadedProof,
          note: transactionNoteDraft.trim() || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: StudentSubscriptionSnapshot;
      };

      if (!response.ok || !payload.ok) {
        showFeedback(payload.error || 'Unable to send transaction details.');
        return;
      }

      if (payload.data) {
        setSnapshot(payload.data);
      } else {
        await refreshSnapshot();
      }

      showFeedback('Your payment details were submitted successfully. Await admin activation.');
      setTransactionRequestId(null);
      setTransactionIdDraft('');
      setTransactionProofDraft('');
      setTransactionNoteDraft('');
    } catch {
      showFeedback('Unable to send transaction details. Please try again.');
    } finally {
      setTransactionSubmitting(false);
    }
  };

  const handleTransactionProofFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      return;
    }
    if (!selectedFile.type.startsWith('image/')) {
      setFeedback('Selected file is not an image.');
      return;
    }
    if (selectedFile.size > 6 * 1024 * 1024) {
      setFeedback('Screenshot is too large. Use an image smaller than 6MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setTransactionProofDraft(typeof reader.result === 'string' ? reader.result : '');
      setFeedback(null);
    };
    reader.readAsDataURL(selectedFile);
  };

  const clearTransactionProof = () => {
    setTransactionProofDraft('');
    setFeedback(null);
    if (transactionProofInputRef.current) {
      transactionProofInputRef.current.value = '';
    }
  };

  const confirmPlan = confirmPlanId ? STUDENT_SUBSCRIPTION_PLANS.find((plan) => plan.id === confirmPlanId) || null : null;
  const paymentDetailsRequest = paymentDetailsRequestId
    ? snapshot?.requests?.find((request) => request.id === paymentDetailsRequestId) || null
    : null;
  const paymentInstructions = splitPaymentInstructions(paymentDetailsRequest?.adminPaymentInstructions);
  const paymentRecipientDisplay = paymentInstructions.recipientLine
    ? parseRecipientDisplay(paymentInstructions.recipientLine)
    : paymentDetailsRequest?.adminPaymentPhone
      ? parseRecipientDisplay(paymentDetailsRequest.adminPaymentPhone)
      : null;
  const transactionRequest = transactionRequestId
    ? snapshot?.requests?.find((request) => request.id === transactionRequestId) || null
    : null;
  const availableTransactionRequest = snapshot?.requests?.find((request) => request.status === 'accepted') || null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-black text-slate-900">Subscription</h3>
            <p className="text-xs text-slate-500 mt-0.5">Choose a student plan and complete payment.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700"
          >
            Close
          </button>
        </div>

        <div className={`rounded-xl px-4 py-3 text-xs space-y-1 transition-colors ${currentStatusTone}`}>
          <p className="font-semibold text-slate-900">Current status</p>
          {loadingSnapshot && !snapshot ? (
            <p>Loading your subscription details...</p>
          ) : snapshot ? (
            <>
              <p>
                Subscription:{' '}
                <span className="font-semibold text-slate-900">{snapshot.planLabel}</span> ·{' '}
                {snapshot.effectiveStatus}
              </p>
              {latestRequest ? (
                <p>
                  Latest request:{' '}
                  <span className="font-semibold text-slate-900">{latestRequest.planLabel}</span> ·{' '}
                  {getStatusLabel(latestRequest.status)}
                </p>
              ) : null}
              {latestRequest && latestRequest.status !== 'rejected' ? (
                <p className="text-[11px] font-medium text-slate-600">
                  Admin activates within 24 hrs. Contact support if delayed.
                </p>
              ) : null}
              {availableTransactionRequest ? (
                <button
                  type="button"
                  onClick={() => openPaymentDetailsModal(availableTransactionRequest.id)}
                  className="mt-2 inline-flex items-center justify-center rounded-lg bg-amber-500 px-3 py-2 text-[11px] font-semibold text-slate-950 shadow-sm shadow-amber-200 hover:bg-amber-400"
                >
                  View payment details
                </button>
              ) : null}
            </>
          ) : (
            <p>No active subscription found yet.</p>
          )}
        </div>

        {feedback ? (
          <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-xs text-violet-800">
            {feedback}
          </div>
        ) : null}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900">Choose a plan</h4>
            <p className="text-[11px] text-slate-500">Requests are reviewed before payment submission.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 overflow-x-auto pb-1 pr-1">
            {STUDENT_SUBSCRIPTION_PLANS.map((plan) => {
              const actionLabel = getActionLabel(snapshot?.planLabel || 'Free', plan.label);
              const isCurrentPlan = Boolean(
                snapshot && snapshot.planLabel.trim().toLowerCase() === plan.label.trim().toLowerCase()
              );
              const planActionLocked = subscriptionProcessActive || requestSubmitting || loadingSnapshot || transactionSubmitting;
              const accent = getStudentPlanAccent(plan.id);
              const primaryFeature = plan.features[0];
              const secondaryFeatures = plan.features.slice(1);
              return (
                <div
                  key={plan.id}
                  className={`group rounded-xl border w-full sm:flex-shrink-0 sm:w-[280px] shadow-sm ${
                    isCurrentPlan ? `${accent.border} ${accent.bg}` : `${accent.border} bg-white`
                  }`}
                >
                  <div className="w-full text-left px-4 py-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{plan.label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{plan.description}</p>
                        {primaryFeature ? (
                          <span
                            className={`mt-2 inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${accent.pill}`}
                          >
                            {primaryFeature}
                          </span>
                        ) : null}
                        {isCurrentPlan ? (
                          <span
                            className={`mt-2 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              subscriptionProcessActive
                                ? 'bg-amber-500 text-slate-950'
                                : snapshot?.isActive
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-violet-600 text-white'
                            }`}
                          >
                            Current Plan{snapshot?.endsAt ? ` · ends ${formatDateTime(snapshot.endsAt)}` : ''}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <p className={`text-sm font-black ${accent.text}`}>GHS {plan.amount.toLocaleString()}</p>
                        <p className="text-[11px] text-slate-500 font-semibold">{plan.durationDays} days</p>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    <div className="space-y-1.5 border-t border-slate-100 pt-3">
                      {secondaryFeatures.map((feature) => (
                        <div key={`${plan.id}-feature-${feature}`} className="flex items-start gap-2 text-xs">
                          <CheckCircle2 size={13} className={`mt-0.5 shrink-0 ${accent.text}`} />
                          <span className="font-semibold text-slate-700">{feature}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!planActionLocked) {
                            setConfirmPlanId(plan.id);
                          }
                        }}
                        className={`w-full rounded-lg px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                          subscriptionProcessActive
                            ? 'bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-100'
                            : `${accent.chip} hover:opacity-90`
                        } disabled:cursor-not-allowed disabled:opacity-70`}
                        disabled={planActionLocked}
                      >
                        {requestSubmitting && confirmPlanId === plan.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : null}
                        {actionLabel}
                        {subscriptionProcessActive ? (
                          <XCircle size={13} className="text-rose-500 opacity-0 transition-opacity group-hover:opacity-100" />
                        ) : null}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {confirmPlan && confirmPlanId ? (
        <div
          className="fixed inset-0 z-[72] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeConfirmModal}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm subscription request"
        >
          <div
            className="w-full max-w-md max-h-[calc(100vh-2rem)] bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden flex flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-black text-slate-900">Confirm Subscription Request</h4>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-2 text-sm">
              <p>
                <span className="font-semibold text-slate-700">Student:</span>{' '}
                {studentSession?.fullName || 'Student'}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Plan:</span> {confirmPlan.label}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Duration:</span> {confirmPlan.durationDays} days
              </p>
              <p>
                <span className="font-semibold text-slate-700">Amount:</span> GHS {confirmPlan.amount.toLocaleString()}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Action:</span>{' '}
                {getActionLabel(snapshot?.planLabel || 'Free', confirmPlan.label)}
              </p>
            </div>
            <div className="shrink-0 px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeConfirmModal}
                disabled={requestSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitRequest(confirmPlanId)}
                disabled={requestSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60 inline-flex items-center gap-2"
              >
                {requestSubmitting ? <Loader2 size={14} className="animate-spin" /> : null}
                {requestSubmitting ? 'Sending...' : 'Request Subscription'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {paymentDetailsRequest ? (
        <div
          className="fixed inset-0 z-[72] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closePaymentDetailsModal}
          role="dialog"
          aria-modal="true"
          aria-label="Payment details"
        >
          <div
            className="w-full max-w-md max-h-[calc(100vh-2rem)] bg-slate-950 rounded-3xl border border-slate-800 shadow-2xl shadow-slate-950/30 overflow-hidden flex flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-4 border-b border-slate-800">
              <h4 className="font-display text-lg font-black text-amber-200 flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-amber-300" />
                Payment Details
              </h4>
            </div>
            <div className="flex-1 min-h-0 px-5 py-4 flex items-center justify-center">
              <div className="w-full space-y-3">
                {feedback ? (
                  <p className="text-xs text-amber-100 bg-amber-900/90 border border-amber-700 rounded-lg px-3 py-2">
                    {feedback}
                  </p>
                ) : null}
                <div className="rounded-3xl border border-slate-800 bg-slate-950 p-4 shadow-lg shadow-slate-950/10 space-y-3">
                  <div className="rounded-3xl bg-slate-900 px-4 py-4 text-center text-white shadow-sm">
                    <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">Amount due</p>
                    <p className="mt-2 text-3xl font-semibold tracking-tight text-amber-200">
                      GHS {paymentDetailsRequest.amount.toLocaleString()}
                    </p>
                  </div>
                  {paymentRecipientDisplay ? (
                  <div className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-slate-200 text-right">
                    <span className="min-w-0 flex items-baseline justify-end gap-1 whitespace-nowrap overflow-hidden">
                      <span className="text-sm font-semibold text-white whitespace-nowrap leading-none">
                        {paymentRecipientDisplay.primary}
                      </span>
                      {paymentRecipientDisplay.secondary ? (
                        <span className="text-sm font-normal text-slate-400 whitespace-nowrap leading-none">
                          ({paymentRecipientDisplay.secondary})
                        </span>
                      ) : null}
                    </span>
                  </div>
                  ) : null}
                  {paymentInstructions.instructionLines.length ? (
                    <div className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs leading-5 text-slate-200 whitespace-pre-line">
                      {paymentInstructions.instructionLines.join('\n')}
                    </div>
                  ) : paymentDetailsRequest.adminPaymentInstructions ? (
                    <div className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs leading-5 text-slate-200 whitespace-pre-line">
                      {paymentDetailsRequest.adminPaymentInstructions}
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-[11px] font-semibold text-amber-200">
                    <span>Window</span>
                    <span>24 hrs</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openTransactionModal(paymentDetailsRequest.id)}
                    className="w-full rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-950 shadow-sm shadow-amber-500/30 hover:bg-amber-400"
                  >
                    Upload payment proof
                  </button>
                </div>
              </div>
            </div>
            <div className="shrink-0 px-5 py-4 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closePaymentDetailsModal}
                disabled={transactionSubmitting || requestSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-900 disabled:opacity-60"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {transactionRequest ? (
        <div
          className="fixed inset-0 z-[72] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeTransactionModal}
          role="dialog"
          aria-modal="true"
          aria-label="Complete subscription transaction"
        >
          <div
            className="w-full max-w-md max-h-[calc(100vh-2rem)] bg-slate-950 rounded-3xl border border-slate-800 shadow-2xl shadow-slate-950/30 overflow-hidden flex flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-4 border-b border-slate-800">
              <h4 className="font-display text-lg font-black text-amber-200">Upload Payment Proof</h4>
              <p className="text-sm text-slate-400 mt-1">
                Enter your transaction reference and upload a screenshot so admin can activate your subscription.
              </p>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
              {feedback ? (
                <p className="text-xs text-amber-100 bg-amber-900/90 border border-amber-700 rounded-lg px-3 py-2">
                  {feedback}
                </p>
              ) : null}
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-300">
                <p className="font-semibold text-slate-100">{transactionRequest.planLabel}</p>
                <p className="mt-1">Reference: {transactionRequest.paymentReference}</p>
              </div>
              <input
                value={transactionIdDraft}
                onChange={(event) => setTransactionIdDraft(event.target.value)}
                placeholder="Transaction reference"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <label className="block">
                <span className="text-[11px] text-slate-400 font-semibold">Payment screenshot</span>
                <div
                  onClick={() => transactionProofInputRef.current?.click()}
                  className="mt-1 h-24 w-full rounded-2xl border border-dashed border-slate-700 bg-slate-950 text-slate-400 flex items-center justify-center cursor-pointer overflow-hidden"
                >
                  {transactionProofDraft ? (
                    <div className="relative w-full h-24">
                      <img
                        src={transactionProofDraft}
                        alt="Transaction proof preview"
                        className="w-full h-24 object-cover rounded-lg border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          clearTransactionProof();
                        }}
                        className="absolute top-1 right-1 w-7 h-7 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-amber-200 hover:text-white"
                        aria-label="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <span>Click to choose screenshot</span>
                  )}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  ref={transactionProofInputRef}
                  onChange={handleTransactionProofFileChange}
                />
              </label>
              <textarea
                rows={2}
                value={transactionNoteDraft}
                onChange={(event) => setTransactionNoteDraft(event.target.value)}
                placeholder="Optional note"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div className="shrink-0 px-5 py-4 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeTransactionModal}
                disabled={transactionSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-900 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitTransactionDetails()}
                disabled={transactionSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/25 hover:bg-amber-400 disabled:opacity-60 inline-flex items-center gap-2"
              >
                {transactionSubmitting ? <Loader2 size={14} className="animate-spin" /> : null}
                {transactionSubmitting ? 'Sending...' : 'Confirm complete transaction'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
