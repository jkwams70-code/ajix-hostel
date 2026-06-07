'use client';

import React, { useMemo } from 'react';

type RenewalRequest = {
  id: string;
  planLabel: string;
  amount: number;
  status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
  submittedAt: string;
  updatedAt?: string;
  reviewedAt?: string;
  transactionSubmittedAt?: string;
  reviewNote?: string;
  adminPaymentPhone?: string;
};

type Props = {
  requests: RenewalRequest[];
};

function formatDateTime(value: string): string {
  try {
    const date = new Date(value);
    if (!isFinite(date.getTime())) return 'Invalid date';
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value || 'Unknown';
  }
}

function getStatusLabel(status: RenewalRequest['status']) {
  if (status === 'transaction_submitted') return 'Payment Submitted';
  if (status === 'activated') return 'Active';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function StudentSubscriptionTracker({ requests }: Props) {
  const sortedRequests = useMemo(() => {
    return [...requests].sort((a, b) => {
      const dateA = new Date(a.updatedAt || a.submittedAt).getTime();
      const dateB = new Date(b.updatedAt || b.submittedAt).getTime();
      return dateB - dateA;
    });
  }, [requests]);

  if (requests.length === 0) {
    return <p className="text-sm text-slate-600">No subscription activity yet.</p>;
  }

  return (
    <ul className="space-y-3">
      {sortedRequests.map((request) => (
        <li key={request.id} className="border-b border-slate-200 pb-3 last:border-b-0 last:pb-0">
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-slate-900">{request.planLabel}</p>
            <p className="text-xs text-slate-500">
              {getStatusLabel(request.status)} · {formatDateTime(request.updatedAt || request.submittedAt)}
            </p>
            {request.status === 'rejected' && request.reviewNote ? (
              <p className="text-xs text-rose-600">Reason: {request.reviewNote}</p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
