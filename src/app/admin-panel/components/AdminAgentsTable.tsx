'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BadgeCheck, BedDouble, ChevronLeft, ChevronRight, Eye, Flag, Image as ImageIcon, MapPin, Search, Shield, Star, ThumbsUp, Trash2, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import type { AdminAgent, AdminListing, AgentStatus } from './types';

type AgentSubscriptionState = {
  status: 'active' | 'pending' | 'expired' | 'inactive';
  endsAt: string | null;
  source: 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
  tier: 'Free' | 'Pro' | 'Plus' | 'Elite' | 'Unlimited';
  label: string;
  requestStatus: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected' | null;
  capacity: number;
  activeListings: number;
  remainingSlots: number;
};

type AgentDetailModeration = {
  status: AgentStatus;
  suspendReason?: string;
};

type AgentDetailProfile = {
  email: string;
  fullName: string;
  avatar?: string;
  updatedAt: string;
  agency: {
    agencyName: string;
    phone: string;
    whatsapp: string;
    bio: string;
    schools: string[];
    city: string;
    idType?: string;
    idNumber?: string;
    idImage?: string;
  } | null;
};

type AgentDetailResponse = {
  ok: boolean;
  error?: string;
  data?: {
    agent: AdminAgent | null;
    profile: AgentDetailProfile | null;
    moderation: AgentDetailModeration | null;
    listings: AdminListing[];
    activities: AgentDetailActivity[];
    transactions: AgentDetailTransaction[];
    subscription: {
      status: string;
      source: string;
      planLabel: string;
      startsAt: string;
      endsAt: string | null;
      note?: string | null;
      updatedAt: string;
    } | null;
  };
};

type AgentDetailActivity = {
  id: string;
  label: string;
  time: string;
  sub?: string;
};

type AgentDetailTransaction = {
  id: string;
  source: 'renewal_request' | 'subscription_record';
  planLabel: string;
  amount: number;
  status: string;
  paymentMethod: string;
  paymentReference: string;
  proofImageUrl?: string | null;
  transactionProofImageUrl?: string | null;
  transactionId?: string | null;
  note?: string | null;
  reviewNote?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
  activatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

type DetailTab = 'profile' | 'hostels' | 'security';

type HostelReviewItem = {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  likeCount: number;
  likedByMe: boolean;
  createdAt: string;
  targetType: 'hostel' | 'agent';
};

const labelClasses: Record<'Free' | 'Pro' | 'Plus' | 'Elite' | 'Unlimited', string> = {
  Free: 'bg-slate-100 text-slate-600 border border-slate-200',
  Pro: 'bg-blue-100 text-blue-700 border border-blue-200',
  Plus: 'bg-violet-100 text-violet-700 border border-violet-200',
  Elite: 'bg-amber-100 text-amber-800 border border-amber-200',
  Unlimited: 'bg-rose-100 text-rose-700 border border-rose-200',
};

const FLAG_REASON_OTHER = '__other__';
const FLAG_REASONS = [
  'Repeated complaints',
  'Policy concern',
  'Misleading information',
  'Needs urgent review',
  FLAG_REASON_OTHER,
] as const;

const SUSPEND_REASON_OTHER = '__other__';
const SUSPEND_REASONS = [
  'Repeated complaints',
  'Policy concern',
  'Misleading information',
  'Needs urgent review',
  SUSPEND_REASON_OTHER,
] as const;

const DELETE_REASON_OTHER = '__other__';
const DELETE_REASONS = [
  'Repeated complaints',
  'Policy concern',
  'Misleading information',
  'Fraudulent information',
  DELETE_REASON_OTHER,
] as const;

type Props = {
  agents: AdminAgent[];
  loading: boolean;
  onVerify: (id: string, verified: boolean) => Promise<boolean>;
  onSetStatus: (id: string, status: AgentStatus, reason?: string) => Promise<boolean>;
  onFlagAgent: (id: string, flagged: boolean, reason?: string) => Promise<boolean>;
  onDeleteAgent: (id: string, reason?: string) => Promise<boolean>;
  subscriptionStateByAgentId: Record<string, AgentSubscriptionState | undefined>;
};

const statusStyle: Record<AgentStatus, string> = {
  active: 'badge-active',
  suspended: 'badge-rejected',
  pending: 'badge-pending',
};

function formatDate(dateText: string): string {
  const parsed = new Date(dateText);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }
  return parsed.toLocaleDateString('en-GB');
}

function formatDateTime(dateText: string): string {
  const parsed = new Date(dateText);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }
  return parsed.toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatDeleteCountdown(nowMs: number, dueAt?: string): string {
  if (!dueAt) {
    return '-';
  }
  const dueMs = new Date(dueAt).getTime();
  if (Number.isNaN(dueMs)) {
    return '-';
  }
  const remainingMs = Math.max(0, dueMs - nowMs);
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${minutes}m`;
  }
  return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
}

type AgentDetailModalProps = {
  agent: AdminAgent;
  loading: boolean;
  error: string | null;
  data: AgentDetailResponse['data'] | null;
  tab: DetailTab;
  subscription?: AgentSubscriptionState;
  onClose: () => void;
  onTabChange: (tab: DetailTab) => void;
};

function AgentDetailModal({
  agent,
  loading,
  error,
  data,
  tab,
  subscription,
  onClose,
  onTabChange,
}: AgentDetailModalProps) {
  const [avatarExpanded, setAvatarExpanded] = useState(false);
  const [idImageExpanded, setIdImageExpanded] = useState(false);
  const [proofImageExpanded, setProofImageExpanded] = useState<{ src: string; label: string } | null>(null);
  const [expandedHostelId, setExpandedHostelId] = useState<string | null>(null);
  const [hostelGalleryIndex, setHostelGalleryIndex] = useState(0);
  const [selectedRoomType, setSelectedRoomType] = useState<'all' | string>('all');
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [hostelReviews, setHostelReviews] = useState<HostelReviewItem[]>([]);
  const [reviewHostelId, setReviewHostelId] = useState<string | null>(null);
  const resolvedAgent = data?.agent || agent;
  const profile = data?.profile || null;
  const moderation = data?.moderation || null;
  const listings = data?.listings || [];
  const activities = data?.activities || [];
  const transactions = data?.transactions || [];
  const currentSubscription = data?.subscription || null;
  const avatar = profile?.avatar || resolvedAgent.avatar || '';
  const idImage = profile?.agency?.idImage || '';
  const schools = resolvedAgent.schools.length > 0 ? resolvedAgent.schools : profile?.agency?.schools || [];
  const agentStatus = resolvedAgent.status || 'pending';
  const expandedHostel = listings.find((listing) => listing.id === expandedHostelId) || null;
  const reviewHostel = listings.find((listing) => listing.id === reviewHostelId) || expandedHostel || null;
  const galleryImages = useMemo(() => {
    if (!expandedHostel) {
      return [] as string[];
    }

    const imageList = Array.isArray(expandedHostel.photos) && expandedHostel.photos.length > 0
      ? expandedHostel.photos.filter(Boolean)
      : [];
    const fallback = expandedHostel.image ? [expandedHostel.image] : [];
    return Array.from(new Set([...imageList, ...fallback]));
  }, [expandedHostel]);
  const activeGalleryImage = galleryImages[hostelGalleryIndex] || expandedHostel?.image || '';
  const hasMultipleGalleryImages = galleryImages.length > 1;
  const visibleExpandedRoomDetails = useMemo(() => {
    if (!expandedHostel) {
      return [];
    }

    const roomDetails = expandedHostel.roomDetails || [];
    if (selectedRoomType === 'all') {
      return roomDetails;
    }

    return roomDetails.filter((room) => room.type === selectedRoomType);
  }, [expandedHostel, selectedRoomType]);

  const displayHostelRating =
    hostelReviews.length > 0
      ? Number(
          (
            hostelReviews.reduce((sum, review) => sum + Math.max(1, Math.min(5, review.rating)), 0) /
            hostelReviews.length
          ).toFixed(1)
        )
      : reviewHostel?.rating ?? 0;
  const displayHostelReviewCount = hostelReviews.length > 0 ? hostelReviews.length : (reviewHostel?.reviewCount ?? 0);
  const hostelReviewDistribution = useMemo(() => {
    const distribution = [
      { star: 5, count: 0 },
      { star: 4, count: 0 },
      { star: 3, count: 0 },
      { star: 2, count: 0 },
      { star: 1, count: 0 },
    ];
    hostelReviews.forEach((review) => {
      const bucket = distribution.find((item) => item.star === Math.max(1, Math.min(5, review.rating)));
      if (bucket) {
        bucket.count += 1;
      }
    });
    return distribution;
  }, [hostelReviews]);

  const loadHostelReviews = async () => {
    if (!reviewHostel) {
      return;
    }

    try {
      const response = await fetch(
        `/api/reviews?targetType=hostel&targetId=${encodeURIComponent(reviewHostel.id)}&clientKey=admin-hostel-details`,
        { cache: 'no-store' }
      );
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: { reviews?: HostelReviewItem[] };
      };
      if (payload.ok && Array.isArray(payload.data?.reviews)) {
        setHostelReviews(payload.data.reviews);
      }
    } catch {
      // ignore temporary review fetch errors
    }
  };

  const handleToggleHostelReviewLike = async (reviewId: string) => {
    try {
      const response = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewId,
          clientKey: 'admin-hostel-details',
        }),
      });
      if (!response.ok) {
        return;
      }
      await loadHostelReviews();
    } catch {
      // ignore temporary like errors
    }
  };

  useEffect(() => {
    setHostelGalleryIndex(0);
    setReviewsOpen(false);
    setHostelReviews([]);
    setReviewHostelId(null);
  }, [expandedHostel?.id]);

  useEffect(() => {
    if (!reviewsOpen || !reviewHostel) {
      return;
    }
    void loadHostelReviews();
  }, [reviewsOpen, reviewHostel?.id]);

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-4"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Agent account details"
      >
        <div
          className="w-full max-w-5xl h-[calc(100vh-1.5rem)] sm:h-[calc(100vh-2rem)] overflow-hidden bg-white rounded-[28px] border border-slate-100 shadow-2xl flex flex-col"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-100 px-5 sm:px-6 py-4 flex items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <button
                type="button"
                onClick={() => avatar && setAvatarExpanded(true)}
                className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-100 flex items-center justify-center flex-shrink-0 ring-1 ring-slate-200 shadow-sm transition-transform hover:scale-[1.02]"
                title={avatar ? 'Expand profile photo' : 'No profile photo uploaded'}
              >
                {avatar ? (
                  <img
                    src={avatar}
                    alt={`${resolvedAgent.name} profile photo`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-bold text-slate-500 text-lg">{resolvedAgent.name.charAt(0)}</span>
                )}
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-xl font-bold text-slate-900 truncate">
                    {resolvedAgent.name}
                  </h4>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${statusStyle[agentStatus]}`}>
                    {agentStatus.charAt(0).toUpperCase() + agentStatus.slice(1)}
                  </span>
                  {resolvedAgent.verified ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-100 text-violet-700 border border-violet-200">
                      Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      Pending
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">{resolvedAgent.email}</p>
                <p className="text-xs text-slate-500 mt-0.5">{profile?.agency?.agencyName || 'No agency profile yet'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors flex-shrink-0"
            >
              Close
            </button>
          </div>

          <div className="sticky top-[72px] z-10 bg-white/95 backdrop-blur px-5 sm:px-6 pt-4 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap gap-2">
              {(['profile', 'hostels', 'security'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => onTabChange(item)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    tab === item ? 'bg-violet-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {item === 'profile' ? 'Profile' : item === 'hostels' ? 'Hostels' : 'Security'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 min-h-0 overscroll-contain">
            {loading ? (
              <div className="min-h-[320px] flex items-center justify-center text-sm text-slate-500">
                Loading account details...
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-700">
                {error}
              </div>
            ) : (
              <div className="space-y-6">
                {false && (
                  <>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="rounded-[24px] border border-slate-100 bg-gradient-to-br from-slate-50 to-white p-5 shadow-sm">
                        <div className="flex items-start gap-4">
                          <button
                            type="button"
                            onClick={() => avatar && setAvatarExpanded(true)}
                            className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 ring-4 ring-white shadow-sm flex items-center justify-center flex-shrink-0"
                            title={avatar ? 'Expand profile photo' : 'No profile photo uploaded'}
                          >
                            {avatar ? (
                              <img src={avatar} alt={`${resolvedAgent.name} profile photo`} className="w-full h-full object-cover" />
                            ) : (
                              <span className="font-bold text-slate-500 text-xl">{resolvedAgent.name.charAt(0)}</span>
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <h5 className="mt-1 text-xl font-display font-bold text-slate-900 truncate">{resolvedAgent.name}</h5>
                            <p className="text-sm text-slate-600 mt-1 truncate">{profile?.agency?.agencyName || 'No agency profile yet'}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${statusStyle[agentStatus]}`}>
                                {agentStatus.charAt(0).toUpperCase() + agentStatus.slice(1)}
                              </span>
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                {subscription?.label || 'Free'}
                              </span>
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${resolvedAgent.verified ? 'bg-violet-100 text-violet-700 border border-violet-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}`}>
                                {resolvedAgent.verified ? 'Verified' : 'Pending'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="mt-5 grid grid-cols-2 gap-3">
                          <div className="rounded-2xl bg-white border border-slate-100 p-3">
                            <p className="text-[11px] uppercase tracking-wide text-slate-400">Hostels</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">{listings.length}</p>
                          </div>
                          <div className="rounded-2xl bg-white border border-slate-100 p-3">
                            <p className="text-[11px] uppercase tracking-wide text-slate-400">Active</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">
                              {subscription?.activeListings || 0}/{subscription?.tier === 'Unlimited' ? 'âˆž' : subscription?.capacity ?? 0}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-[24px] border border-slate-100 p-5 bg-slate-50/80 shadow-sm">
                        <h5 className="text-sm font-bold text-slate-900 mb-3">Important data</h5>
                        <div className="space-y-2 text-sm text-slate-700">
                          <p><span className="font-semibold">Agent ID:</span> {resolvedAgent.id}</p>
                          <p><span className="font-semibold">Email:</span> {resolvedAgent.email}</p>
                          <p><span className="font-semibold">Phone:</span> {resolvedAgent.phone || profile?.agency?.phone || '-'}</p>
                          <p><span className="font-semibold">WhatsApp:</span> {profile?.agency?.whatsapp || resolvedAgent.phone || '-'}</p>
                          <p><span className="font-semibold">Schools:</span> {schools.join(', ') || '-'}</p>
                          <p><span className="font-semibold">Joined:</span> {formatDate(resolvedAgent.joinDate)}</p>
                          <p><span className="font-semibold">Last activity:</span> {formatDate(resolvedAgent.lastActivityAt || profile?.updatedAt || '')}</p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="rounded-[24px] border border-slate-100 p-5 bg-white shadow-sm">
                        <h5 className="text-sm font-bold text-slate-900 mb-3">Agent access</h5>
                        <div className="space-y-2 text-sm text-slate-700">
                          <p><span className="font-semibold">Status:</span> {resolvedAgent.status}</p>
                          <p><span className="font-semibold">Flagged:</span> {resolvedAgent.flagged ? 'Yes' : 'No'}</p>
                          <p><span className="font-semibold">Flag reason:</span> {resolvedAgent.flagReason || '-'}</p>
                          <p><span className="font-semibold">Suspension reason:</span> {moderation?.suspendReason || '-'}</p>
                          <p><span className="font-semibold">Profile updated:</span> {formatDate(profile?.updatedAt || '')}</p>
                          <p><span className="font-semibold">Verification:</span> {resolvedAgent.verified ? 'Verified' : 'Pending'}</p>
                        </div>
                      </div>
                      <div className="rounded-[24px] border border-slate-100 p-5 bg-white shadow-sm">
                        <h5 className="text-sm font-bold text-slate-900 mb-3">Usage</h5>
                        <div className="space-y-2 text-sm text-slate-700">
                          <p><span className="font-semibold">Plan:</span> {subscription?.label || 'Free'}</p>
                          <p><span className="font-semibold">Hostels:</span> {listings.length}</p>
                          <p><span className="font-semibold">Active listings:</span> {subscription?.activeListings || 0}</p>
                          <p><span className="font-semibold">Capacity:</span> {subscription?.tier === 'Unlimited' ? 'Unlimited' : subscription?.capacity ?? 0}</p>
                          <p><span className="font-semibold">Schools:</span> {schools.join(', ') || '-'}</p>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {tab === 'profile' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-[24px] border border-slate-100 p-5 bg-white shadow-sm space-y-3">
                      <h5 className="text-sm font-bold text-slate-900">Profile details</h5>
                      <div className="text-sm text-slate-700 space-y-2">
                        <p><span className="font-semibold">Full name:</span> {profile?.fullName || resolvedAgent.name}</p>
                        <p><span className="font-semibold">Email:</span> {profile?.email || resolvedAgent.email}</p>
                        <p><span className="font-semibold">Updated:</span> {formatDate(profile?.updatedAt || '')}</p>
                        <p><span className="font-semibold">Avatar:</span> {avatar ? 'Uploaded' : 'Not uploaded'}</p>
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-slate-100 p-5 bg-slate-50/80 shadow-sm space-y-3">
                      <h5 className="text-sm font-bold text-slate-900">Agency profile</h5>
                      <div className="text-sm text-slate-700 space-y-2">
                        <p><span className="font-semibold">Agency name:</span> {profile?.agency?.agencyName || '-'}</p>
                        <p><span className="font-semibold">Phone:</span> {profile?.agency?.phone || '-'}</p>
                        <p><span className="font-semibold">WhatsApp:</span> {profile?.agency?.whatsapp || '-'}</p>
                        <p><span className="font-semibold">City:</span> {profile?.agency?.city || '-'}</p>
                        <p><span className="font-semibold">Bio:</span> {profile?.agency?.bio || '-'}</p>
                        <p><span className="font-semibold">Schools:</span> {profile?.agency?.schools?.join(', ') || '-'}</p>
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'hostels' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h5 className="text-sm font-bold text-slate-900">Hostels</h5>
                      <p className="text-xs text-slate-500">{listings.length} listing(s)</p>
                    </div>
                    {listings.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                        No hostels registered for this agent yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                        {listings.map((listing) => {
                          const rating = typeof listing.rating === 'number' ? listing.rating : 0;
                          const availabilityLabel = listing.available <= 0
                            ? 'Fully Booked'
                            : listing.available <= 5
                              ? `${listing.available} rooms left!`
                              : `${listing.available} available`;
                          return (
                            <article
                              key={listing.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => {
                                setSelectedRoomType('all');
                                setExpandedHostelId(listing.id);
                              }}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault();
                                  setSelectedRoomType('all');
                                  setExpandedHostelId(listing.id);
                                }
                              }}
                              className="group cursor-pointer overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
                            >
                              <div className="relative h-48 overflow-hidden bg-slate-100">
                                {listing.image ? (
                                  <img
                                    src={listing.image}
                                    alt={listing.imageAlt || listing.name}
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                                  />
                                ) : null}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-black/10 to-transparent" />
                                <div className="absolute top-3 left-3 flex items-center gap-2">
                                  {listing.status !== 'active' ? (
                                    <span className="rounded-full bg-slate-900/85 px-2.5 py-1 text-[11px] font-bold text-white">
                                      {listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}
                                    </span>
                                  ) : null}
                                  {listing.flagged ? (
                                    <span className="rounded-full bg-red-500/90 px-2.5 py-1 text-[11px] font-bold text-white">
                                      Flagged
                                    </span>
                                  ) : null}
                                </div>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setReviewHostelId(listing.id);
                                    setReviewsOpen(true);
                                  }}
                                  className="absolute top-3 right-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm flex items-center gap-1 hover:bg-white transition-colors"
                                  title="Open reviews"
                                >
                                  <Star size={12} className="fill-amber-400 text-amber-400" />
                                  {rating.toFixed(1)} ({listing.reviewCount})
                                </button>
                                <div className="absolute bottom-3 left-3 flex flex-wrap gap-2 max-w-[70%]">
                                  <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm">
                                    {listing.school}
                                  </span>
                                </div>
                                <div className="absolute bottom-3 right-3 rounded-full bg-emerald-500/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
                                  {availabilityLabel}
                                </div>
                              </div>

                              <div className="p-4 sm:p-5">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <h6 className="text-base font-display font-bold text-slate-900 truncate">
                                        {listing.name}
                                      </h6>
                                      {listing.verified ? <BadgeCheck size={15} className="text-violet-600 flex-shrink-0" /> : null}
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500 line-clamp-1 flex items-center gap-1">
                                      <MapPin size={12} className="flex-shrink-0" />
                                      <span>
                                        {listing.location}
                                        {listing.distance ? ` · ${listing.distance}` : ''}
                                      </span>
                                    </p>
                                    <p className="mt-1 text-[11px] font-medium text-slate-500 line-clamp-1">
                                      Hosted by {listing.agentName}
                                    </p>
                                  </div>
                                  <div className="text-right flex-shrink-0">
                                    <p className="text-lg font-bold text-slate-900">{listing.price}</p>
                                    <p className="text-[11px] text-slate-500">per {listing.period}</p>
                                  </div>
                                </div>

                                <div className="mt-3 flex flex-wrap gap-1.5">
                                  {(listing.roomTypes || []).slice(0, 3).map((roomType) => (
                                    <span
                                      key={`${listing.id}-rt-${roomType}`}
                                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                                    >
                                      {roomType}
                                    </span>
                                  ))}
                                  {(listing.roomTypes || []).length > 3 ? (
                                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                                      +{listing.roomTypes.length - 3}
                                    </span>
                                  ) : null}
                                </div>

                                <div className="mt-3 flex flex-wrap gap-1.5">
                                  {(listing.amenities || []).slice(0, 4).map((amenity) => (
                                    <span
                                      key={`${listing.id}-am-${amenity}`}
                                      className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700"
                                    >
                                      {amenity}
                                    </span>
                                  ))}
                                </div>

                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'security' && (
                  <div className="space-y-4">
                    <div className="rounded-[24px] border border-slate-100 p-5 bg-white shadow-sm space-y-4 text-sm text-slate-700">
                      <div className="flex items-start justify-between gap-3">
                        <h5 className="text-sm font-bold text-slate-900">Security record</h5>
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${resolvedAgent.verified ? 'bg-violet-100 text-violet-700 border border-violet-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}`}>
                          {resolvedAgent.verified ? 'Verified' : 'Pending'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-slate-400">Registration ID</p>
                          <p className="mt-1 font-semibold text-slate-900">{resolvedAgent.id}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (idImage) {
                              setIdImageExpanded(true);
                            }
                          }}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition-colors ${
                            idImage ? 'hover:bg-slate-50' : 'cursor-not-allowed opacity-60'
                          }`}
                          title={idImage ? 'Open submitted ID' : 'No ID image uploaded'}
                          disabled={!idImage}
                        >
                          <ImageIcon size={16} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <p><span className="font-semibold">Verified:</span> {resolvedAgent.verified ? 'Yes' : 'No'}</p>
                        <p><span className="font-semibold">Admin status:</span> {resolvedAgent.status}</p>
                        <p><span className="font-semibold">Joined:</span> {formatDate(resolvedAgent.joinDate)}</p>
                        <p><span className="font-semibold">Last activity:</span> {formatDateTime(resolvedAgent.lastActivityAt || profile?.updatedAt || '')}</p>
                        <p><span className="font-semibold">Profile updated:</span> {formatDateTime(profile?.updatedAt || '')}</p>
                        <p><span className="font-semibold">Subscription:</span> {currentSubscription?.planLabel || subscription?.label || 'Free'}</p>
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-slate-100 p-5 bg-white shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h5 className="text-sm font-bold text-slate-900">Activity record</h5>
                        <p className="text-xs text-slate-500">{activities.length} event(s)</p>
                      </div>
                      {activities.length > 0 ? (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {activities.map((activity) => (
                            <div key={activity.id} className="rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
                              <div className="flex items-start justify-between gap-3">
                                <p className="text-sm font-semibold text-slate-900">{activity.label}</p>
                                <p className="text-[11px] font-medium text-slate-500 whitespace-nowrap">{formatDateTime(activity.time)}</p>
                              </div>
                              {activity.sub ? (
                                <p className="mt-1 text-xs text-slate-500">{activity.sub}</p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500">No activity records yet.</p>
                      )}
                    </div>

                    <div className="rounded-[24px] border border-slate-100 p-5 bg-slate-50/80 shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h5 className="text-sm font-bold text-slate-900">Transaction record</h5>
                        <p className="text-xs text-slate-500">{transactions.length} transaction(s)</p>
                      </div>
                      {transactions.length > 0 ? (
                        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                          {transactions.map((transaction) => {
                            const proofUrl = transaction.transactionProofImageUrl || transaction.proofImageUrl || '';
                            return (
                              <div key={transaction.id} className="rounded-2xl border border-slate-100 bg-white px-3 py-3">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="font-semibold text-slate-900">{transaction.planLabel}</p>
                                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                        {transaction.source === 'subscription_record' ? 'Current subscription' : 'Renewal request'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-500">
                                      {transaction.paymentMethod} · {transaction.paymentReference}
                                    </p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-sm font-bold text-slate-900">GHS {transaction.amount}</p>
                                    <p className="text-[11px] text-slate-500">{formatDateTime(transaction.submittedAt)}</p>
                                  </div>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-semibold text-slate-500">Proof</span>
                                  {proofUrl ? (
                                    <button
                                      type="button"
                                      onClick={() => setProofImageExpanded({ src: proofUrl, label: `${transaction.planLabel} proof` })}
                                      className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100"
                                    >
                                      <Eye size={12} /> Open proof
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-400">No proof uploaded</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500">No subscription transactions found.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {reviewsOpen && reviewHostel ? (
        <div
          className="fixed inset-0 z-[77] bg-black/50 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => setReviewsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Reviews and ratings"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h6 className="text-sm font-bold text-slate-900">Reviews & Ratings</h6>
              <button
                type="button"
                onClick={() => setReviewsOpen(false)}
                className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
            <div className="px-4 py-4 space-y-3 max-h-[76vh] overflow-y-auto">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  {displayHostelRating} ({displayHostelReviewCount} reviews)
                </div>
                <div className="mt-3 space-y-1.5">
                  {hostelReviewDistribution.map((bucket) => {
                    const total = Math.max(1, hostelReviews.length);
                    const pct = Math.round((bucket.count / total) * 100);
                    return (
                      <div key={`dist-${reviewHostel.id}-${bucket.star}`} className="flex items-center gap-2">
                        <div className="w-10 text-[11px] font-semibold text-slate-600">{bucket.star} star</div>
                        <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="w-10 text-right text-[11px] font-semibold text-slate-600">{bucket.count}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {hostelReviews.length === 0 ? (
                <p className="text-xs text-slate-500">No written reviews yet.</p>
              ) : (
                <div className="space-y-2">
                  {[...hostelReviews]
                    .sort((a, b) => b.likeCount - a.likeCount || b.createdAt.localeCompare(a.createdAt))
                    .map((review) => (
                      <div
                        key={`admin-review-${reviewHostel.id}-${review.id}`}
                        className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-800">{review.authorName}</p>
                          <span className="text-[11px] text-amber-600">
                            {String.fromCharCode(9733).repeat(Math.max(1, Math.min(5, review.rating)))}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{review.comment}</p>
                        <button
                          type="button"
                          onClick={() => void handleToggleHostelReviewLike(review.id)}
                          className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${
                            review.likedByMe ? 'text-violet-700' : 'text-slate-500'
                          }`}
                        >
                          <ThumbsUp size={11} /> {review.likeCount}
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {avatarExpanded && avatar ? (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAvatarExpanded(false)}
        >
          <div className="relative w-full max-w-2xl" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setAvatarExpanded(false)}
              className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full bg-white text-slate-700 text-xs font-semibold shadow-lg hover:bg-slate-50"
            >
              Close
            </button>
            <img
              src={avatar}
              alt={`${resolvedAgent.name} profile photo expanded`}
              className="w-full max-h-[80vh] object-contain rounded-[24px] bg-white shadow-2xl"
            />
          </div>
        </div>
      ) : null}

      {idImageExpanded && idImage ? (
        <div
          className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIdImageExpanded(false)}
        >
          <div className="relative w-full max-w-3xl" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setIdImageExpanded(false)}
              className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full bg-white text-slate-700 text-xs font-semibold shadow-lg hover:bg-slate-50"
            >
              Close
            </button>
            <img
              src={idImage}
              alt={`${resolvedAgent.name} submitted ID expanded`}
              className="w-full max-h-[82vh] object-contain rounded-[24px] bg-white shadow-2xl"
            />
          </div>
        </div>
      ) : null}

      {proofImageExpanded ? (
        <div
          className="fixed inset-0 z-[76] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setProofImageExpanded(null)}
        >
          <div className="relative w-full max-w-3xl" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setProofImageExpanded(null)}
              className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full bg-white text-slate-700 text-xs font-semibold shadow-lg hover:bg-slate-50"
            >
              Close
            </button>
            <div className="absolute top-3 left-3 z-10 rounded-full bg-black/55 backdrop-blur-sm px-3 py-1 text-[11px] font-semibold text-white">
              {proofImageExpanded.label}
            </div>
            <img
              src={proofImageExpanded.src}
              alt={proofImageExpanded.label}
              className="w-full max-h-[82vh] object-contain rounded-[24px] bg-white shadow-2xl"
            />
          </div>
        </div>
      ) : null}

      {expandedHostel ? (
        <div
          className="fixed inset-0 z-[72] bg-slate-950/75 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-4"
          onClick={() => setExpandedHostelId(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[calc(100vh-1.5rem)] sm:max-h-[calc(100vh-2rem)] overflow-hidden bg-white rounded-[28px] border border-slate-100 shadow-2xl flex flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-100 px-5 sm:px-6 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">Hostel details</p>
                <h4 className="mt-1 font-display text-xl font-bold text-slate-900 truncate">{expandedHostel.name}</h4>
                <p className="text-xs text-slate-500 mt-1">
                  {expandedHostel.location} · {expandedHostel.school}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedHostelId(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors flex-shrink-0"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 min-h-0 overscroll-contain">
              <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-4">
                <div className="rounded-[24px] overflow-hidden border border-slate-100 bg-white shadow-sm">
                  <div className="relative h-72 sm:h-80 bg-slate-100">
                    {activeGalleryImage ? (
                      <img
                        src={activeGalleryImage}
                        alt={expandedHostel.imageAlt || expandedHostel.name}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
                    <div className="absolute top-4 left-4 flex flex-wrap gap-2 max-w-[70%]">
                      <span className="rounded-full bg-slate-900/85 px-2.5 py-1 text-[11px] font-bold text-white">
                        {expandedHostel.status.charAt(0).toUpperCase() + expandedHostel.status.slice(1)}
                      </span>
                      {expandedHostel.flagged ? (
                        <span className="rounded-full bg-red-500/90 px-2.5 py-1 text-[11px] font-bold text-white">
                          Flagged
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewHostelId(expandedHostel.id);
                        setReviewsOpen(true);
                      }}
                      className="absolute top-4 right-4 rounded-full bg-white/95 px-3 py-1.5 text-sm font-bold text-slate-800 shadow-sm flex items-center gap-1 hover:bg-white transition-colors"
                      title="Open reviews"
                    >
                      <Star size={13} className="fill-amber-400 text-amber-400" />
                      {displayHostelRating.toFixed(1)} ({displayHostelReviewCount})
                    </button>
                    <div className="absolute bottom-4 left-4 flex flex-wrap gap-2 max-w-[72%]">
                      <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm">
                        {expandedHostel.school}
                      </span>
                      <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm">
                        {expandedHostel.available <= 0
                          ? 'Fully booked'
                          : expandedHostel.available <= 5
                            ? `${expandedHostel.available} rooms left!`
                            : `${expandedHostel.available} available`}
                      </span>
                    </div>
                    {hasMultipleGalleryImages ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setHostelGalleryIndex((previous) =>
                              previous === 0 ? galleryImages.length - 1 : previous - 1
                            )
                          }
                          className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                          aria-label="Previous hostel image"
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setHostelGalleryIndex((previous) =>
                              previous === galleryImages.length - 1 ? 0 : previous + 1
                            )
                          }
                          className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                          aria-label="Next hostel image"
                        >
                          <ChevronRight size={18} />
                        </button>
                        <div className="absolute bottom-4 right-4 px-2.5 py-1 rounded-full bg-black/50 text-white text-xs font-semibold">
                          Image {hostelGalleryIndex + 1} of {galleryImages.length}
                        </div>
                      </>
                    ) : null}
                  </div>

                  <div className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h5 className="text-2xl font-display font-bold text-slate-900">{expandedHostel.name}</h5>
                        <p className="text-sm text-slate-500 mt-1">{expandedHostel.location}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-3xl font-bold text-slate-900">{expandedHostel.price}</p>
                        <p className="text-xs text-slate-500">per {expandedHostel.period}</p>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3">
                        <p className="text-[11px] uppercase tracking-wide text-slate-400">Available</p>
                        <p className="mt-1 text-lg font-bold text-slate-900">{expandedHostel.available}</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3">
                        <p className="text-[11px] uppercase tracking-wide text-slate-400">Rooms</p>
                        <p className="mt-1 text-lg font-bold text-slate-900">{expandedHostel.totalRooms}</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3">
                        <p className="text-[11px] uppercase tracking-wide text-slate-400">Distance</p>
                        <p className="mt-1 text-lg font-bold text-slate-900">{expandedHostel.distance}</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3">
                        <p className="text-[11px] uppercase tracking-wide text-slate-400">Updated</p>
                        <p className="mt-1 text-lg font-bold text-slate-900">{formatDate(expandedHostel.updatedAt)}</p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {(expandedHostel.roomTypes || []).map((roomType) => (
                        <span
                          key={`${expandedHostel.id}-roomtype-${roomType}`}
                          className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                        >
                          {roomType}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-[24px] border border-slate-100 p-5 bg-white shadow-sm">
                    <h5 className="text-sm font-bold text-slate-900 mb-3">Amenities</h5>
                    <div className="flex flex-wrap gap-2">
                      {(expandedHostel.amenities || []).length > 0 ? (
                        expandedHostel.amenities.map((amenity) => (
                          <span
                            key={`${expandedHostel.id}-amenity-${amenity}`}
                            className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2.5 py-1 text-[11px] font-medium text-violet-700"
                          >
                            {amenity}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">No amenities listed</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-slate-100 p-5 bg-white shadow-sm">
                    <h5 className="text-sm font-bold text-slate-900 mb-3">Rules</h5>
                    <div className="flex flex-wrap gap-2">
                      {(expandedHostel.rules || []).length > 0 ? (
                        (expandedHostel.rules || []).map((rule) => (
                          <span
                            key={`${expandedHostel.id}-rule-${rule}`}
                            className="rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200"
                          >
                            {rule}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">No rules listed</span>
                      )}
                    </div>
                  </div>

                    <div className="rounded-[24px] border border-slate-100 p-5 bg-slate-50/80 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <h5 className="text-sm font-bold text-slate-900">Room Type Gallery</h5>
                        <span className="text-xs text-slate-500">
                          {visibleExpandedRoomDetails.length} visible room type{visibleExpandedRoomDetails.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 mb-4">
                        <button
                          type="button"
                          onClick={() => setSelectedRoomType('all')}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                            selectedRoomType === 'all'
                              ? 'bg-violet-100 text-violet-700 border-violet-200'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          All Rooms
                        </button>
                        {(expandedHostel.roomTypes || []).map((roomType) => (
                          <button
                            key={`${expandedHostel.id}-gallery-${roomType}`}
                            type="button"
                            onClick={() => setSelectedRoomType(roomType)}
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                              selectedRoomType === roomType
                                ? 'bg-violet-100 text-violet-700 border-violet-200'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <BedDouble size={12} /> {roomType}
                          </button>
                        ))}
                      </div>

                      {visibleExpandedRoomDetails.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {visibleExpandedRoomDetails.map((room) => (
                            <div key={`${expandedHostel.id}-room-${room.id}`} className="rounded-2xl bg-white border border-slate-100 p-4">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="font-semibold text-slate-900">{room.type}</p>
                                  <p className="text-xs text-slate-500">{room.period || expandedHostel.period}</p>
                                </div>
                                <p className="text-sm font-bold text-slate-900">{room.price}</p>
                              </div>
                              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
                                <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700">Total: {room.totalRooms}</span>
                                <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700">Amenities: {room.amenities.length}</span>
                                <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700">Photos: {room.photos.length}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500">No room details were submitted for this hostel.</p>
                      )}
                    </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default function AdminAgentsTable({
  agents,
  loading,
  onVerify,
  onSetStatus,
  subscriptionStateByAgentId,
  onFlagAgent,
  onDeleteAgent,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AgentStatus | 'all' | 'deleted'>('all');
  const [actioning, setActioning] = useState<string | null>(null);
  const [detailAgent, setDetailAgent] = useState<AdminAgent | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AgentDetailResponse['data'] | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('profile');
  const [flagAgent, setFlagAgent] = useState<AdminAgent | null>(null);
  const [flagReason, setFlagReason] = useState<string>(FLAG_REASONS[0]);
  const [customFlagReason, setCustomFlagReason] = useState('');
  const [suspendAgent, setSuspendAgent] = useState<AdminAgent | null>(null);
  const [suspendReason, setSuspendReason] = useState<string>(SUSPEND_REASONS[0]);
  const [customSuspendReason, setCustomSuspendReason] = useState('');
  const [deleteAgent, setDeleteAgent] = useState<AdminAgent | null>(null);
  const [deleteReason, setDeleteReason] = useState<string>(DELETE_REASONS[0]);
  const [customDeleteReason, setCustomDeleteReason] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const detailRequestRef = useRef(0);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return agents.filter((agent) => {
      const matchSearch =
        !query ||
        agent.name.toLowerCase().includes(query) ||
        agent.email.toLowerCase().includes(query) ||
        agent.phone.toLowerCase().includes(query);
      const matchStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'deleted'
            ? agent.accountState === 'pending_delete' || agent.accountState === 'deleted'
            : agent.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [agents, search, statusFilter]);

  const runAction = async (
    actionKey: string,
    run: () => Promise<boolean>,
    successMessage: string,
    failureMessage: string
  ) => {
    setActioning(actionKey);
    const ok = await run();
    setActioning(null);

    if (ok) {
      toast.success(successMessage);
    } else {
      toast.error(failureMessage);
    }
  };

  const executeFlagAction = async () => {
    if (!flagAgent) {
      return;
    }

    const normalizedReason = flagReason === FLAG_REASON_OTHER ? customFlagReason.trim() : flagReason.trim();
    if (!normalizedReason) {
      toast.error('Please select or enter a flag reason');
      return;
    }

    await runAction(
      `flag-agent-${flagAgent.id}`,
      () => onFlagAgent(flagAgent.id, true, normalizedReason),
      'Agent flagged and notified',
      'Unable to flag agent'
    );
    setFlagAgent(null);
    setFlagReason(FLAG_REASONS[0]);
    setCustomFlagReason('');
  };

  const executeSuspendAction = async () => {
    if (!suspendAgent) {
      return;
    }

    const normalizedReason =
      suspendReason === SUSPEND_REASON_OTHER ? customSuspendReason.trim() : suspendReason.trim();
    if (!normalizedReason) {
      toast.error('Please select or enter a suspension reason');
      return;
    }

    await runAction(
      `suspend-agent-${suspendAgent.id}`,
      () => onSetStatus(suspendAgent.id, 'suspended', normalizedReason),
      'Agent suspended and notified',
      'Unable to suspend agent'
    );
    setSuspendAgent(null);
    setSuspendReason(SUSPEND_REASONS[0]);
    setCustomSuspendReason('');
  };

  const executeDeleteAction = async () => {
    if (!deleteAgent) {
      return;
    }

    const normalizedReason =
      deleteReason === DELETE_REASON_OTHER ? customDeleteReason.trim() : deleteReason.trim();
    if (!normalizedReason) {
      toast.error('Please select or enter a deletion reason');
      return;
    }

    await runAction(
      `delete-agent-${deleteAgent.id}`,
      () => onDeleteAgent(deleteAgent.id, normalizedReason),
      'Agent deletion scheduled',
      'Unable to schedule deletion'
    );
    setDeleteAgent(null);
    setDeleteReason(DELETE_REASONS[0]);
    setCustomDeleteReason('');
  };

  const closeDetailModal = () => {
    detailRequestRef.current += 1;
    setDetailAgent(null);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(false);
    setDetailTab('profile');
  };

  const openAgentDetails = async (agent: AdminAgent) => {
    setDetailAgent(agent);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(true);
    setDetailTab('profile');

    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;

    try {
      const response = await fetch(`/api/admin/agents/details?accountEmail=${encodeURIComponent(agent.email)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      const payload = (await response.json()) as AgentDetailResponse;
      if (detailRequestRef.current !== requestId) {
        return;
      }
      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error || 'Unable to load agent details');
      }
      setDetailData(payload.data);
    } catch (error) {
      if (detailRequestRef.current !== requestId) {
        return;
      }
      setDetailError(error instanceof Error ? error.message : 'Unable to load agent details');
      setDetailData(null);
    } finally {
      if (detailRequestRef.current === requestId) {
        setDetailLoading(false);
      }
    }
  };

  const detailResolvedAgent = detailData?.agent || detailAgent;
  const detailProfile = detailData?.profile || null;
  const detailModeration = detailData?.moderation || null;
  const detailAvatar = detailProfile?.avatar || detailResolvedAgent?.avatar || '';
  const detailIdImage = detailProfile?.agency?.idImage || '';
  const detailSchools = detailResolvedAgent?.schools?.length
    ? detailResolvedAgent.schools
    : detailProfile?.agency?.schools || [];
  return (
    <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">Registered Agents</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {filtered.length} agents · {agents.filter((agent) => !agent.verified).length} awaiting verification
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search agents..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 w-44 bg-slate-50"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as AgentStatus | 'all' | 'deleted')}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 bg-slate-50 text-slate-700 font-semibold"
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deleted">Deleted</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              {['Agent', 'Contact', 'Schools', 'Listings', 'Active Listings', 'Avg Rating', 'Verified', 'Status', 'Joined', 'Actions'].map((heading) => (
                <th key={`agent-header-${heading}`} className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-500">
                  Loading agents...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-500">
                  No agents match the current filters.
                </td>
              </tr>
            ) : (
              filtered.map((agent, index) => (
                <tr
                  key={agent.id}
                  className={`border-b border-slate-50 hover:bg-violet-50/30 transition-colors ${
                    index % 2 === 0 ? 'bg-white' : 'bg-slate-50/20'
                  }`}
                >
                  <td className="px-4 py-3">
                    <div
                      className="flex items-center gap-2.5 cursor-pointer"
                      onClick={() => void openAgentDetails(agent)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          void openAgentDetails(agent);
                        }
                      }}
                    >
                      <div className="w-8 h-8 gradient-primary rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                        {agent.name.charAt(0)}
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void openAgentDetails(agent);
                          }}
                          className="text-xs font-bold text-slate-900 hover:text-violet-700 underline decoration-transparent hover:decoration-violet-500"
                          title="Open agent profile"
                        >
                          {agent.name}
                        </button>
                        <div className="text-xs text-slate-400">{agent.id}</div>
                          <div className="mt-0.5">
                            {(() => {
                              const subscription = subscriptionStateByAgentId[agent.id];
                              const label = (subscription?.label || 'Free') as keyof typeof labelClasses;
                              return (
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${labelClasses[label] || labelClasses.Free}`}
                                  >
                                    {label}
                                  </span>
                                  {agent.flagged && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 text-red-700 border border-red-200">
                                      Flagged
                                    </span>
                                  )}
                                </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs text-slate-700 font-medium">{agent.email}</div>
                    <div className="text-xs text-slate-400">{agent.phone}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {agent.schools.map((school) => (
                        <span key={`${agent.id}-school-${school}`} className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-semibold">
                          {school}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums">{agent.listings}</td>
                  <td className="px-4 py-3">
                    {(() => {
                      const subscription = subscriptionStateByAgentId[agent.id];
                      const activeListings = subscription?.activeListings || 0;
                      const capacity = subscription?.capacity || 0;
                      const remainingSlots = subscription?.remainingSlots || 0;
                      const capacityLabel = subscription?.tier === 'Unlimited' ? 'Unlimited' : String(capacity || 0);
                      const remainingLabel =
                        subscription?.tier === 'Unlimited' ? 'Unlimited' : String(remainingSlots);
                      return (
                        <div className="leading-tight">
                          <div className="text-xs font-bold text-slate-900">
                            {activeListings}/{capacityLabel}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {remainingLabel} left
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    {agent.avgRating !== null ? (
                      <span className={`text-xs font-bold ${agent.avgRating < 3 ? 'text-red-600' : 'text-amber-600'}`}>
                        â˜… {agent.avgRating}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">No reviews</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {agent.verified ? (
                      <BadgeCheck size={18} className="text-violet-600" />
                    ) : (
                      <AlertTriangle size={18} className="text-amber-500" />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                          agent.accountState === 'pending_delete'
                            ? 'bg-rose-100 text-rose-700 border border-rose-200'
                            : agent.accountState === 'deleted'
                              ? 'bg-slate-200 text-slate-700 border border-slate-300'
                              : statusStyle[agent.status]
                        }`}
                      >
                        {agent.accountState === 'pending_delete'
                          ? 'Deleted'
                          : agent.accountState === 'deleted'
                            ? 'Archived'
                            : agent.status.charAt(0).toUpperCase() + agent.status.slice(1)}
                      </span>
                      {agent.accountState === 'pending_delete' && agent.deleteDueAt ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-100">
                          {formatDeleteCountdown(nowMs, agent.deleteDueAt)} left
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(agent.joinDate)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {!agent.verified && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `verify-${agent.id}`,
                              () => onVerify(agent.id, true),
                              'Agent verified successfully',
                              'Unable to verify agent'
                            )
                          }
                          disabled={actioning === `verify-${agent.id}`}
                          title="Verify agent"
                          className="p-1.5 rounded-lg text-violet-600 hover:bg-violet-50 transition-colors disabled:opacity-50"
                        >
                          <Shield size={14} />
                        </button>
                      )}

                      {agent.status !== 'suspended' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSuspendAgent(agent);
                            setSuspendReason(SUSPEND_REASONS[0]);
                            setCustomSuspendReason('');
                          }}
                          title="Suspend agent"
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                        >
                          <UserX size={14} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `activate-${agent.id}`,
                              () => onSetStatus(agent.id, 'active'),
                              'Agent reactivated',
                              'Unable to reactivate agent'
                            )
                          }
                          disabled={actioning === `activate-${agent.id}`}
                          title="Reactivate agent"
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors disabled:opacity-50"
                        >
                          <UserCheck size={14} />
                        </button>
                      )}

                      {agent.accountState === 'pending_delete' ? (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `restore-${agent.id}`,
                              () => onSetStatus(agent.id, 'active'),
                              'Agent restored',
                              'Unable to restore agent'
                            )
                          }
                          disabled={actioning === `restore-${agent.id}`}
                          title="Restore agent"
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors disabled:opacity-50"
                        >
                          <UserCheck size={14} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteAgent(agent);
                            setDeleteReason(DELETE_REASONS[0]);
                            setCustomDeleteReason('');
                          }}
                          title="Delete agent"
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}

                      {agent.flagged ? (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `unflag-${agent.id}`,
                              () => onFlagAgent(agent.id, false),
                              'Agent flag cleared',
                              'Unable to clear agent flag'
                            )
                          }
                          disabled={actioning === `unflag-${agent.id}`}
                          title="Clear agent flag"
                          className="p-1.5 rounded-lg text-red-600 bg-red-50 hover:bg-red-100 transition-colors disabled:opacity-50"
                        >
                          <Flag size={14} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setFlagAgent(agent)}
                          title="Flag agent"
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                        >
                          <Flag size={14} />
                        </button>
                      )}

                      <button
                        type="button"
                        title="View profile"
                        onClick={(event) => {
                          event.stopPropagation();
                          void openAgentDetails(agent);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
                      >
                        <Eye size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {detailAgent && (
        <AgentDetailModal
          agent={detailAgent}
          loading={detailLoading}
          error={detailError}
          data={detailData}
          tab={detailTab}
          subscription={detailResolvedAgent ? subscriptionStateByAgentId[detailResolvedAgent.id] : undefined}
          onClose={closeDetailModal}
          onTabChange={setDetailTab}
        />
      )}

      {suspendAgent && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => {
            if (actioning === `suspend-agent-${suspendAgent.id}`) {
              return;
            }
            setSuspendAgent(null);
            setSuspendReason(SUSPEND_REASONS[0]);
            setCustomSuspendReason('');
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Suspend agent"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-red-600">
                <AlertTriangle size={18} />
              </div>
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900">Suspend Agent</h4>
                <p className="text-sm text-slate-600 mt-1">
                  Choose a reason for suspending {suspendAgent.name}. The agent will receive this in their inbox.
                </p>
              </div>
            </div>
            <div className="px-5 pt-4 pb-1 space-y-3">
              <label className="text-xs font-semibold text-slate-700">Reason for suspension</label>
              <select
                value={suspendReason}
                onChange={(event) => setSuspendReason(event.target.value)}
                className="w-full input-field"
              >
                {SUSPEND_REASONS.map((option) => (
                  <option key={`suspend-reason-${option}`} value={option}>
                    {option === SUSPEND_REASON_OTHER ? 'Other (write custom reason)' : option}
                  </option>
                ))}
              </select>
              {suspendReason === SUSPEND_REASON_OTHER && (
                <textarea
                  value={customSuspendReason}
                  onChange={(event) => setCustomSuspendReason(event.target.value)}
                  rows={3}
                  placeholder="Write custom reason"
                  className="w-full input-field resize-none"
                />
              )}
            </div>
            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSuspendAgent(null);
                  setSuspendReason(SUSPEND_REASONS[0]);
                  setCustomSuspendReason('');
                }}
                disabled={actioning === `suspend-agent-${suspendAgent.id}`}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeSuspendAction()}
                disabled={actioning === `suspend-agent-${suspendAgent.id}`}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-60"
              >
                {actioning === `suspend-agent-${suspendAgent.id}` ? 'Applying...' : 'Suspend Agent'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteAgent && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => {
            if (actioning === `delete-agent-${deleteAgent.id}`) {
              return;
            }
            setDeleteAgent(null);
            setDeleteReason(DELETE_REASONS[0]);
            setCustomDeleteReason('');
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Delete agent"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600">
                <Trash2 size={18} />
              </div>
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900">Delete Agent</h4>
                <p className="text-sm text-slate-600 mt-1">
                  This will mark {deleteAgent.name} as deleted for 24 hours, halt all live hostels immediately, and move the account into archive if it is not restored.
                </p>
              </div>
            </div>
            <div className="px-5 pt-4 pb-1 space-y-3">
              <label className="text-xs font-semibold text-slate-700">Reason for deletion</label>
              <select
                value={deleteReason}
                onChange={(event) => setDeleteReason(event.target.value)}
                className="w-full input-field"
              >
                {DELETE_REASONS.map((option) => (
                  <option key={`delete-reason-${option}`} value={option}>
                    {option === DELETE_REASON_OTHER ? 'Other (write custom reason)' : option}
                  </option>
                ))}
              </select>
              {deleteReason === DELETE_REASON_OTHER && (
                <textarea
                  value={customDeleteReason}
                  onChange={(event) => setCustomDeleteReason(event.target.value)}
                  rows={3}
                  placeholder="Write custom reason"
                  className="w-full input-field resize-none"
                />
              )}
            </div>
            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteAgent(null);
                  setDeleteReason(DELETE_REASONS[0]);
                  setCustomDeleteReason('');
                }}
                disabled={actioning === `delete-agent-${deleteAgent.id}`}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeDeleteAction()}
                disabled={actioning === `delete-agent-${deleteAgent.id}`}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700 transition-colors disabled:opacity-60"
              >
                {actioning === `delete-agent-${deleteAgent.id}` ? 'Applying...' : 'Delete Agent'}
              </button>
            </div>
          </div>
        </div>
      )}

      {flagAgent && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => {
            if (actioning === `flag-agent-${flagAgent.id}`) {
              return;
            }
            setFlagAgent(null);
            setFlagReason(FLAG_REASONS[0]);
            setCustomFlagReason('');
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Flag agent"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-bold text-slate-900">Flag Agent</h4>
              <p className="text-sm text-slate-600 mt-1">
                Choose a reason for flagging {flagAgent.name}. The agent will receive this in their inbox.
              </p>
            </div>
            <div className="px-5 pt-4 pb-1 space-y-3">
              <label className="text-xs font-semibold text-slate-700">Reason for flag</label>
              <select
                value={flagReason}
                onChange={(event) => setFlagReason(event.target.value)}
                className="w-full input-field"
              >
                {FLAG_REASONS.map((option) => (
                  <option key={`flag-reason-${option}`} value={option}>
                    {option === FLAG_REASON_OTHER ? 'Other (write custom reason)' : option}
                  </option>
                ))}
              </select>
              {flagReason === FLAG_REASON_OTHER && (
                <textarea
                  value={customFlagReason}
                  onChange={(event) => setCustomFlagReason(event.target.value)}
                  rows={3}
                  placeholder="Write custom reason"
                  className="w-full input-field resize-none"
                />
              )}
            </div>
            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFlagAgent(null);
                  setFlagReason(FLAG_REASONS[0]);
                  setCustomFlagReason('');
                }}
                disabled={actioning === `flag-agent-${flagAgent.id}`}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeFlagAction()}
                disabled={actioning === `flag-agent-${flagAgent.id}`}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-60"
              >
                {actioning === `flag-agent-${flagAgent.id}` ? 'Applying...' : 'Flag Agent'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

