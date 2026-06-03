'use client';

import { useMemo, useState } from 'react';
import { Star } from 'lucide-react';

type AgentReviewItem = {
  id: string;
  rating: number;
  comment: string;
  authorName: string;
};

type Props = {
  avgRating: number | null;
  totalReviews: number;
  reviews: AgentReviewItem[];
  totalListings: number;
  listings: Array<{ id: string; name: string }>;
  schools: string[];
};

type ModalType = 'rating' | 'reviews' | 'listings' | 'schools' | null;

function renderStarRow(rating: number): string {
  const normalized = Math.max(1, Math.min(5, Math.round(rating)));
  return `${String.fromCharCode(9733).repeat(normalized)}${String.fromCharCode(9734).repeat(5 - normalized)}`;
}

export default function AgentStatsBlocks({
  avgRating,
  totalReviews,
  reviews,
  totalListings,
  listings,
  schools,
}: Props) {
  const [modal, setModal] = useState<ModalType>(null);
  const ratingDistribution = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((star) => ({
        star,
        count: reviews.filter((review) => Math.max(1, Math.min(5, Math.round(review.rating))) === star).length,
      })),
    [reviews]
  );

  return (
    <>
      <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setModal('rating')}
          className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100 transition-colors"
        >
          <p className="text-xs text-slate-500">Avg Rating</p>
          <p className="mt-1 text-lg font-black text-slate-900 inline-flex items-center gap-1">
            <Star size={14} className="fill-amber-400 text-amber-400" />
            {avgRating ?? 'N/A'}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setModal('reviews')}
          className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100 transition-colors"
        >
          <p className="text-xs text-slate-500">Total Reviews</p>
          <p className="mt-1 text-lg font-black text-slate-900">{totalReviews}</p>
        </button>
        <button
          type="button"
          onClick={() => setModal('listings')}
          className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100 transition-colors"
        >
          <p className="text-xs text-slate-500">Live Listings</p>
          <p className="mt-1 text-lg font-black text-slate-900">{totalListings}</p>
        </button>
        <button
          type="button"
          onClick={() => setModal('schools')}
          className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100 transition-colors"
        >
          <p className="text-xs text-slate-500">Schools Covered</p>
          <p className="mt-1 text-lg font-black text-slate-900">{schools.length}</p>
        </button>
      </div>

      {modal ? (
        <div
          className="fixed inset-0 z-[82] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => setModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Agent stat details"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-100">
              <h6 className="text-sm font-bold text-slate-900">
                {modal === 'rating'
                  ? 'Rating Breakdown'
                  : modal === 'reviews'
                    ? 'All Reviews'
                    : modal === 'listings'
                      ? 'Live Listing Names'
                      : 'Schools Covered'}
              </h6>
            </div>
            <div className="px-4 py-4 max-h-[58vh] overflow-y-auto">
              {modal === 'rating' ? (
                <div className="space-y-1.5">
                  {ratingDistribution.map((entry) => (
                    <p key={`dist-${entry.star}`} className="text-sm text-slate-700">
                      {entry.star} star: <span className="font-semibold">{entry.count}</span>
                    </p>
                  ))}
                </div>
              ) : null}

              {modal === 'reviews' ? (
                <div className="space-y-2">
                  {reviews.length === 0 ? (
                    <p className="text-sm text-slate-500">No written reviews yet.</p>
                  ) : (
                    reviews.map((review) => (
                      <div key={`review-${review.id}`} className="text-sm text-slate-700">
                        <p className="font-semibold">
                          {review.authorName} • {renderStarRow(review.rating)}
                        </p>
                        <p className="mt-0.5">{review.comment}</p>
                      </div>
                    ))
                  )}
                </div>
              ) : null}

              {modal === 'listings' ? (
                <div className="space-y-1.5">
                  {listings.map((listing) => (
                    <p key={`listing-${listing.id}`} className="text-sm text-slate-700">
                      {listing.name}
                    </p>
                  ))}
                </div>
              ) : null}

              {modal === 'schools' ? (
                <div className="space-y-1.5">
                  {schools.map((school) => (
                    <p key={`school-${school}`} className="text-sm text-slate-700">
                      {school}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="px-4 py-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="w-full py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
