'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Star } from 'lucide-react';
import { getStudentSessionAccount } from '@/lib/studentAuthClient';

type ReviewItem = {
  id: string;
  rating: number;
  comment: string;
  authorName: string;
  authorRole: 'student' | 'agent' | 'guest';
  likeCount: number;
  likedByMe?: boolean;
  createdAt: string;
};

function getReviewClientKey(): string {
  if (typeof window === 'undefined') {
    return 'guest';
  }
  const key = 'ajix_review_client_key_v1';
  const existing = window.localStorage.getItem(key);
  if (existing && existing.trim()) {
    return existing.trim().toLowerCase();
  }
  const created = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.toLowerCase();
  window.localStorage.setItem(key, created);
  return created;
}

function truncateWithEllipsis(value: string, maxLength = 78): string {
  const compact = value.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLength) {
    return compact;
  }
  return `${compact.slice(0, maxLength).trim()}...`;
}

export default function AgentReviewCard({
  agentId,
  agentName,
  fallbackRating,
  fallbackReviewCount,
  variant = 'stacked',
}: {
  agentId: string;
  agentName: string;
  fallbackRating: number | null;
  fallbackReviewCount: number;
  variant?: 'stacked' | 'inline';
}) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [viewerName, setViewerName] = useState('guest student');
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modal, setModal] = useState<'rate' | 'review' | null>(null);
  const [ratingSelection, setRatingSelection] = useState(0);
  const [reviewDraft, setReviewDraft] = useState('');

  const loadReviews = async () => {
    try {
      const response = await fetch(
        `/api/reviews?targetType=agent&targetId=${encodeURIComponent(agentId)}&clientKey=${encodeURIComponent(getReviewClientKey())}`,
        { cache: 'no-store' }
      );
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: { reviews?: ReviewItem[] };
      };
      if (payload.ok && Array.isArray(payload.data?.reviews)) {
        setReviews(payload.data.reviews);
      }
    } catch {
      // ignore temporary review fetch issues
    }
  };

  useEffect(() => {
    void loadReviews();
    void (async () => {
      const session = await getStudentSessionAccount();
      if (session?.fullName) {
        setViewerName(session.fullName.trim().toLowerCase());
      }
    })();
  }, [agentId]);

  const ownReview = useMemo(
    () =>
      reviews.find((review) => review.authorName.trim().toLowerCase() === viewerName) || null,
    [reviews, viewerName]
  );

  const openModal = (mode: 'rate' | 'review') => {
    setRatingSelection(mode === 'rate' ? 0 : ownReview?.rating || 0);
    setReviewDraft(ownReview?.comment || '');
    setReviewMessage(null);
    setModal(mode);
  };

  const submitReview = async (rating: number, comment: string, ratingOnly: boolean) => {
    if (!comment.trim() && !ratingOnly) {
      setReviewMessage('Write a short review before posting.');
      return;
    }
    const safeComment = comment.trim() || ownReview?.comment || (ratingOnly ? 'Rating update.' : '');
    if (!safeComment) {
      setReviewMessage('Write a short review before posting.');
      return;
    }
    setSubmitting(true);
    setReviewMessage(null);
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'agent',
          targetId: agentId,
          rating,
          comment: safeComment,
          guestName: agentName || 'Guest Student',
          clientKey: getReviewClientKey(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        setReviewMessage(payload?.error || 'Unable to submit review right now.');
        return;
      }
      setModal(null);
      setReviewMessage('Review submitted.');
      await loadReviews();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={variant === 'inline' ? '' : 'mt-4'}>
      <div
        className={`flex items-center gap-1.5 ${
          variant === 'inline' ? 'justify-end' : 'justify-end'
        }`}
      >
        <button
          type="button"
          onClick={() => openModal('rate')}
          className={`inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 font-semibold text-amber-700 hover:bg-amber-100 ${
            variant === 'inline' ? 'px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs' : 'px-2 py-1 text-[11px]'
          }`}
        >
          <Star size={12} className="fill-amber-500 text-amber-500" />
          <span className="sm:hidden">Rate</span>
          <span className="hidden sm:inline">Rate this agent</span>
        </button>
        <button
          type="button"
          onClick={() => openModal('review')}
          className={`inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 font-semibold text-violet-700 hover:bg-violet-100 ${
            variant === 'inline' ? 'px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs' : 'px-2 py-1 text-[11px]'
          }`}
        >
          <MessageSquare size={12} />
          <span className="sm:hidden">Review</span>
          <span className="hidden sm:inline">Review this agent</span>
        </button>
      </div>
      {ownReview && variant !== 'inline' ? (
        <div className="mt-1.5 space-y-1">
          <button
            type="button"
            onClick={() => openModal('rate')}
            className="text-[11px] text-left font-semibold text-amber-700 hover:text-amber-800"
          >
            Your rating: {String.fromCharCode(9733).repeat(ownReview.rating)}
            {String.fromCharCode(9734).repeat(5 - ownReview.rating)}
          </button>
          <button
            type="button"
            onClick={() => openModal('review')}
            className="block text-[11px] text-left text-slate-600 hover:text-slate-800"
          >
            {truncateWithEllipsis(ownReview.comment)}
          </button>
        </div>
      ) : null}
      {reviewMessage && variant !== 'inline' ? (
        <p className="mt-2 text-[11px] text-slate-500">{reviewMessage}</p>
      ) : null}

      {modal ? (
        <div
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => setModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label={modal === 'rate' ? 'Rate agent' : 'Review agent'}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-100">
              <h6 className="text-sm font-bold text-slate-900">
                {modal === 'rate' ? 'Rate this agent' : 'Review this agent'}
              </h6>
            </div>
            <div className="px-4 py-4">
              {modal === 'rate' ? (
                <>
                  <div className="flex items-center justify-center gap-1">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={`agent-rate-star-${score}`}
                        type="button"
                        onClick={() => setRatingSelection(score)}
                        className="p-1"
                        aria-label={`Select ${score} stars`}
                      >
                        <Star
                          size={24}
                          className={score <= ratingSelection ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitReview(ratingSelection, '', true)}
                      disabled={submitting || ratingSelection < 1}
                      className="py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-60"
                    >
                      {submitting ? 'Saving...' : 'Okay'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <textarea
                    value={reviewDraft}
                    onChange={(event) => setReviewDraft(event.target.value)}
                    rows={4}
                    placeholder="Write your review about this agent"
                    className="input-field text-sm resize-none"
                  />
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitReview(ratingSelection || ownReview?.rating || 5, reviewDraft, false)}
                      disabled={submitting}
                      className="py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-60"
                    >
                      {submitting ? 'Posting...' : 'Post'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
