'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  BedDouble,
  Building2,
  Calendar,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Camera,
  Home,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Settings,
  Star,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import AppLogo from '@/components/ui/AppLogo';
import BrandWordmark from '@/components/ui/BrandWordmark';
import AppImage from '@/components/ui/AppImage';
import {
  AMENITY_PRESET_OPTIONS,
  CITY_OTHER_VALUE,
  DEFAULT_PRICE_PERIOD,
  DISTANCE_OPTIONS,
  GHANA_CITY_OPTIONS,
  PRICE_PERIOD_OPTIONS,
  ROOM_TYPE_OPTIONS,
  SCHOOL_OPTIONS,
  normalizePricePeriod,
  normalizeSchoolList,
  normalizeSchoolName,
} from '@/lib/listingOptions';
import { distributeAvailabilityByRoomType, getRoomAvailability } from '@/lib/roomAvailability';
import {
  AGENT_SUBSCRIPTION_PLANS,
  findAgentPlanByLabel,
} from '@/lib/monetizationPlans';
import type {
  AgentAgencyProfile,
  AgentListingDetails,
  AgentRoomType,
  AgentSession,
  StoredAgentListing,
  StoredAgentProfile,
} from '../lib/agentStorage';
import { uploadImageIfNeeded, uploadImageListIfNeeded } from '../lib/imageUploadClient';

type Props = {
  session: AgentSession;
  profile: StoredAgentProfile | null;
  subscription: {
    isActive: boolean;
    effectiveStatus: 'active' | 'due_soon' | 'expired' | 'inactive';
    daysLeft: number | null;
    status: 'active' | 'inactive';
    source: 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
    planLabel: string;
    startsAt: string | null;
    endsAt: string | null;
    updatedAt: string | null;
    renewalRequests: Array<{
      id: string;
      planLabel: string;
      durationDays: number;
      amount: number;
      promoCode: string;
      paymentMethod: 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
      paymentReference: string;
      proofImageUrl: string;
      note: string;
      status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
      adminPaymentPhone: string;
      adminPaymentInstructions: string;
      agentTransactionId: string;
      agentTransactionProofImageUrl: string;
      transactionSubmittedAt: string | null;
      activatedAt: string | null;
      submittedAt: string;
      reviewedAt: string | null;
      reviewNote: string;
    }>;
  } | null;
  agentModeration?: {
    status: 'active' | 'suspended' | 'pending';
    suspendReason?: string;
    deleteRequestedAt?: string;
    deleteDueAt?: string;
    deleteReason?: string;
  } | null;
  resolvedListingStatuses?: Array<{
    id: string;
    externalRef?: string;
    name?: string;
    status: 'active' | 'pending' | 'rejected' | 'draft' | 'booked' | 'halted' | 'expired';
    haltReason?: string;
  }>;
  bookings: Array<{
    id: string;
    listingId: string;
    listingName: string;
    roomType: string;
    roomSelections: Array<{
      roomId: string;
      roomType: string;
      quantity: number;
      unitPrice: number | null;
      period: string;
      subtotal: number | null;
    }>;
    requestedRooms: number;
    totalAmount: number | null;
    studentName: string;
    studentPhone: string;
    note: string;
    status: 'pending' | 'accepted' | 'released' | 'rejected' | 'cancelled';
    createdAt: string;
    updatedAt: string;
    respondedAt?: string;
  }>;
  onAddListing: () => void;
  onUpdateProfile: (
    fullName: string,
    avatar: string,
    agency: AgentAgencyProfile
  ) => Promise<void> | void;
  onUpdateListing: (
    listingId: string,
    listing: AgentListingDetails,
    rooms: AgentRoomType[]
  ) => Promise<void> | void;
  onDeleteListing: (listingId: string) => Promise<void> | void;
  onRespondBooking: (
    bookingId: string,
    action: 'accept' | 'release' | 'reject' | 'cancel'
  ) => Promise<boolean>;
  onSubmitRenewalRequest: (input: {
    planLabel: string;
    durationDays: number;
    amount: number;
    promoCode?: string;
    paymentMethod: 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
    paymentReference: string;
    proofImageUrl?: string;
    note?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSubmitRenewalTransaction: (input: {
    requestId: string;
    transactionId: string;
    proofImageUrl: string;
    note?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<boolean>;
};

type ListingDraft = {
  listingId: string;
  listing: AgentListingDetails;
  rooms: AgentRoomType[];
};

type ProfileDraft = {
  fullName: string;
  avatar: string;
  agency: AgentAgencyProfile;
};

type DeleteConfirmState = {
  id: string;
  name: string;
};

type SupportMessage = {
  id: string;
  senderRole: 'student' | 'agent' | 'admin';
  senderName: string;
  content: string;
  createdAt: string;
};

type SupportThread = {
  id: string;
  subject: string;
  status: 'open' | 'resolved';
  messages: SupportMessage[];
  updatedAt: string;
};

const AGENT_SUPPORT_SEEN_KEY = 'ajix_agent_support_seen_at_v1';

function readSupportSeenAt(key: string): number {
  if (typeof window === 'undefined') {
    return 0;
  }
  const value = Number(window.localStorage.getItem(key));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function writeSupportSeenAt(key: string, value: number) {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(key, String(value));
}

function getLatestAdminMessageTimestamp(threads: SupportThread[]): number {
  let latest = 0;
  threads.forEach((thread) => {
    thread.messages.forEach((message) => {
      if (message.senderRole !== 'admin') {
        return;
      }
      const timestamp = new Date(message.createdAt).getTime();
      if (Number.isFinite(timestamp) && timestamp > latest) {
        latest = timestamp;
      }
    });
  });
  return latest;
}

function formatDate(dateText: string): string {
  const parsed = new Date(dateText);
  if (Number.isNaN(parsed.getTime())) {
    return 'Unknown date';
  }

  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(dateText?: string | null): string {
  if (!dateText) {
    return 'Not set';
  }
  const parsed = new Date(dateText);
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

function formatCurrencyAmount(amount: number): string {
  return `GHS ${amount.toLocaleString()}`;
}

function normalizeLookupKey(value: string): string {
  return value.trim().toLowerCase();
}

function listingStatusLabel(status: string, subscriptionActive?: boolean): string {
  // Unified labels: live, draft, fully booked, expired, halted
  if (status === 'pending_review') return 'Draft';
  if (status === 'halted') return 'Halted';
  if (status === 'rejected') return 'Rejected';
  if (status === 'booked') return 'Fully Booked';

  // For 'active' or other live-like statuses, reflect subscription state
  if (status === 'active') {
    if (subscriptionActive === false) return 'Expired';
    return 'Live';
  }

  // Draft: listings that are not active and not halted/rejected
  if (status === 'draft') return 'Draft';

  // Fallback: if subscription not active, show Draft, otherwise Live
  if (subscriptionActive === false) return 'Draft';
  return 'Live';
}

function listingStatusBadgeClass(status: string, subscriptionActive?: boolean): string {
  // Map unified labels to badge classes
  if (status === 'pending_review') return 'bg-slate-500 text-white';
  if (status === 'halted') return 'bg-slate-700 text-white';
  if (status === 'rejected') return 'bg-red-500 text-white';
  if (status === 'booked') return 'bg-red-500 text-white';

  if (status === 'active') {
    if (subscriptionActive === false) return 'bg-slate-500 text-white'; // expired
    return 'bg-emerald-500 text-white';
  }

  if (status === 'draft' || subscriptionActive === false) return 'bg-slate-500 text-white';

  return 'bg-emerald-500 text-white';
}

function listingHaltReason(status: StoredAgentListing['status'], reason?: string): string | null {
  if (status !== 'halted') {
    return null;
  }
  const normalized = (reason || '').trim();
  return normalized || 'Temporarily hidden by admin.';
}

const AGENT_PLAN_ACCENTS: Record<string, { border: string; bg: string; pill: string; text: string; chip: string }> = {
  free: {
    border: 'border-slate-200',
    bg: 'bg-slate-50/60',
    pill: 'bg-slate-100 text-slate-700 border-slate-200',
    text: 'text-slate-700',
    chip: 'bg-slate-900 text-white',
  },
  pro: {
    border: 'border-sky-300',
    bg: 'bg-sky-50/70',
    pill: 'bg-sky-100 text-sky-800 border-sky-200',
    text: 'text-sky-800',
    chip: 'bg-sky-600 text-white',
  },
  plus: {
    border: 'border-emerald-300',
    bg: 'bg-emerald-50/70',
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    text: 'text-emerald-800',
    chip: 'bg-emerald-600 text-white',
  },
  elite: {
    border: 'border-amber-300',
    bg: 'bg-amber-50/75',
    pill: 'bg-amber-100 text-amber-800 border-amber-200',
    text: 'text-amber-800',
    chip: 'bg-amber-500 text-slate-950',
  },
  unlimited: {
    border: 'border-rose-300',
    bg: 'bg-rose-50/75',
    pill: 'bg-rose-100 text-rose-800 border-rose-200',
    text: 'text-rose-800',
    chip: 'bg-rose-600 text-white',
  },
};

function getAgentPlanAccent(planId: string) {
  return AGENT_PLAN_ACCENTS[planId] || AGENT_PLAN_ACCENTS.free;
}

function getListingRoomAvailability(entry: StoredAgentListing) {
  const fallbackTotal = entry.rooms.reduce(
    (sum, room) => sum + Math.max(0, room.totalRooms || 0),
    0
  );
  const totalRooms = Math.max(0, Number(entry.totalRoomsSnapshot) || fallbackTotal);
  const availableRooms =
    typeof entry.availableRooms === 'number'
      ? entry.availableRooms
      : totalRooms;
  return getRoomAvailability(availableRooms, totalRooms);
}

function deepCloneListing(entry: StoredAgentListing): ListingDraft {
  return {
    listingId: entry.id,
    listing: {
      ...entry.listing,
      school: normalizeSchoolName(entry.listing.school || ''),
      period: normalizePricePeriod(entry.listing.period || DEFAULT_PRICE_PERIOD),
      rules: Array.isArray(entry.listing.rules) ? [...entry.listing.rules] : [],
      photos: [...entry.listing.photos],
    },
    rooms: entry.rooms.map((room) => ({
      ...room,
      period: normalizePricePeriod(room.period || entry.listing.period || DEFAULT_PRICE_PERIOD),
      amenities: [...room.amenities],
      photos: Array.isArray(room.photos) ? [...room.photos] : [],
    })),
  };
}

export default function AgentDashboard({
  session,
  profile,
  subscription,
  agentModeration,
  resolvedListingStatuses = [],
  bookings,
  onAddListing,
  onUpdateProfile,
  onUpdateListing,
  onDeleteListing,
  onRespondBooking,
  onSubmitRenewalRequest,
  onSubmitRenewalTransaction,
  onSignOut,
  onDeleteAccount,
}: Props) {
  const listings = profile?.listings ?? [];
  const totalRooms = listings.reduce(
    (sum, listing) => sum + listing.rooms.reduce((roomSum, room) => roomSum + (room.totalRooms || 0), 0),
    0
  );
  const draftCount = listings.filter(
    (listing) => listing.status === 'draft' || listing.status === 'pending_review'
  ).length;
  const subscriptionActive = subscription ? subscription.isActive : false;
  const subscriptionPlans = AGENT_SUBSCRIPTION_PLANS;
  const planById = useMemo(
    () => new Map(subscriptionPlans.map((plan) => [plan.id, plan])),
    [subscriptionPlans]
  );
  const currentPlanId = useMemo(() => {
    if (subscription?.planLabel) {
      const byLabel = subscriptionPlans.find((plan) =>
        plan.label.toLowerCase() === subscription.planLabel.toLowerCase() ||
        subscription.planLabel.toLowerCase().includes(plan.label.toLowerCase())
      );
      if (byLabel) {
        return byLabel.id;
      }
    }

    const activatedRequest = subscription?.renewalRequests?.find(
      (entry) => entry.status === 'activated'
    );
    const byApprovedLabel = activatedRequest
      ? subscriptionPlans.find((plan) =>
          activatedRequest.planLabel.toLowerCase().includes(plan.label.toLowerCase())
        )
      : null;
    if (byApprovedLabel) {
      return byApprovedLabel.id;
    }
    if (subscription?.source === 'subscription') {
      const lowestPaidPlan = subscriptionPlans.find((plan) => plan.isPaid);
      return lowestPaidPlan?.id || 'free';
    }
    return 'free';
  }, [subscription?.planLabel, subscription?.renewalRequests, subscription?.source, subscriptionPlans]);
  const currentPlan = planById.get(currentPlanId) || subscriptionPlans[0];
  const currentPlanRank = currentPlan?.rank ?? 0;
  const latestRenewalRequest = subscription?.renewalRequests?.[0] || null;
  const subscriptionProcessActive = Boolean(
    latestRenewalRequest && ['pending', 'accepted', 'transaction_submitted'].includes(latestRenewalRequest.status)
  );
  const currentStatusTone =
    latestRenewalRequest?.status === 'activated'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 shadow-sm shadow-emerald-100'
      : subscriptionProcessActive
        ? 'border-amber-300 bg-amber-50 text-amber-950 shadow-sm shadow-amber-100'
        : 'border-slate-200 bg-slate-50 text-slate-600';
  const subscriptionSignalKey = useMemo(() => {
    const requests = subscription?.renewalRequests ?? [];
    const signalRequests = requests.filter(
      (entry) => entry.status === 'accepted' || entry.status === 'rejected' || entry.status === 'activated'
    );
    if (signalRequests.length === 0) {
      return null;
    }
    const getSignalTimestamp = (entry: (typeof signalRequests)[number]) =>
      new Date(
        entry.activatedAt ||
          entry.reviewedAt ||
          entry.transactionSubmittedAt ||
          entry.submittedAt
      ).getTime();
    const latestSignal = [...signalRequests].sort(
      (a, b) => getSignalTimestamp(b) - getSignalTimestamp(a)
    )[0];
    return `${latestSignal.id}|${latestSignal.status}|${latestSignal.activatedAt || ''}|${
      latestSignal.reviewedAt || ''
    }|${latestSignal.transactionSubmittedAt || ''}|${latestSignal.submittedAt}`;
  }, [subscription?.renewalRequests]);

  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [profileDraft, setProfileDraft] = useState<ProfileDraft | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [viewerListingId, setViewerListingId] = useState<string | null>(null);
  const [viewerGalleryIndex, setViewerGalleryIndex] = useState(0);
  const [roomAmenityDrafts, setRoomAmenityDrafts] = useState<Record<string, string>>({});
  const [rulesDraftText, setRulesDraftText] = useState('');
  const [profileSchoolPickerOpen, setProfileSchoolPickerOpen] = useState(false);
  const [profileCustomSchool, setProfileCustomSchool] = useState('');
  const [profileCityOther, setProfileCityOther] = useState('');
  const [deletingListingId, setDeletingListingId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(null);
  const [bookingActioningId, setBookingActioningId] = useState<string | null>(null);
  const [accountDeleteConfirmOpen, setAccountDeleteConfirmOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportThreads, setSupportThreads] = useState<SupportThread[]>([]);
  const [supportLoading, setSupportLoading] = useState(false);
  const supportLoadedRef = useRef(false);
  const [supportSeenAt, setSupportSeenAt] = useState<number>(() => readSupportSeenAt(AGENT_SUPPORT_SEEN_KEY));
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessageDraft, setSupportMessageDraft] = useState('');
  const [supportReplyDrafts, setSupportReplyDrafts] = useState<Record<string, string>>({});
  const [activeSupportReplyThreadId, setActiveSupportReplyThreadId] = useState<string | null>(null);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [confirmPlanId, setConfirmPlanId] = useState<string | null>(null);
  const [renewalSubmitting, setRenewalSubmitting] = useState(false);
  const [renewalFeedback, setRenewalFeedback] = useState<string | null>(null);
  const [seenSubscriptionSignalKey, setSeenSubscriptionSignalKey] = useState<string | null>(null);
  const [paymentDetailsRequestId, setPaymentDetailsRequestId] = useState<string | null>(null);
  const [transactionRequestId, setTransactionRequestId] = useState<string | null>(null);
  const [transactionIdDraft, setTransactionIdDraft] = useState('');
  const [transactionProofDraft, setTransactionProofDraft] = useState('');
  const [transactionNoteDraft, setTransactionNoteDraft] = useState('');
  const renewalFeedbackTimerRef = useRef<number | null>(null);
  const agentSupportSeenKey = useMemo(
    () =>
      session.email ? `${AGENT_SUPPORT_SEEN_KEY}:${session.email.toLowerCase()}` : AGENT_SUPPORT_SEEN_KEY,
    [session.email]
  );
  const confirmPlan = confirmPlanId ? planById.get(confirmPlanId) || null : null;
  const hasUnreadSubscriptionSignal = Boolean(
    subscriptionSignalKey && subscriptionSignalKey !== seenSubscriptionSignalKey
  );
  const suspensionReason = useMemo(() => {
    const directReason = agentModeration?.suspendReason?.trim() || '';
    if (directReason && directReason.toLowerCase() !== 'suspended by admin') {
      return directReason;
    }

    const suspensionThread = supportThreads.find(
      (thread) => thread.subject.trim().toLowerCase() === 'account suspended'
    );
    const latestAdminMessage = suspensionThread?.messages
      .slice()
      .reverse()
      .find((message) => message.senderRole === 'admin' && message.content.trim().length > 0)?.content;
    const reasonMatch = latestAdminMessage?.match(/(?:^|\s)Reason:\s*(.+)$/i);
    const parsedReason = reasonMatch?.[1]?.trim().replace(/[.。]+$/, '').trim() || '';
    return parsedReason;
  }, [agentModeration?.suspendReason, supportThreads]);
  const deletionReason = useMemo(() => {
    const directReason = agentModeration?.deleteReason?.trim() || '';
    if (directReason) {
      return directReason;
    }

    const deletionThread = supportThreads.find(
      (thread) => thread.subject.trim().toLowerCase() === 'account scheduled for deletion'
    );
    const latestAdminMessage = deletionThread?.messages
      .slice()
      .reverse()
      .find((message) => message.senderRole === 'admin' && message.content.trim().length > 0)?.content;
    const reasonMatch = latestAdminMessage?.match(/(?:^|\s)Reason:\s*(.+)$/i);
    const parsedReason = reasonMatch?.[1]?.trim().replace(/[.ã€‚]+$/, '').trim() || '';
    return parsedReason;
  }, [agentModeration?.deleteReason, supportThreads]);
  const hasUnreadSupportMessages = useMemo(
    () => getLatestAdminMessageTimestamp(supportThreads) > supportSeenAt,
    [supportThreads, supportSeenAt]
  );
  const resolvedListingStatusByKey = useMemo(() => {
    const map = new Map<string, { status: string; haltReason?: string }>();
    resolvedListingStatuses.forEach((item) => {
      const nextStatus = {
        status: item.status,
        haltReason: item.haltReason,
      };
      map.set(item.id, nextStatus);
      if (item.externalRef?.trim()) {
        map.set(item.externalRef.trim(), nextStatus);
      }
      if (item.name?.trim()) {
        map.set(normalizeLookupKey(item.name), nextStatus);
      }
    });
    return map;
  }, [resolvedListingStatuses]);

  const resolveListingStatus = useCallback(
    (entry: StoredAgentListing) => {
      const resolved =
        resolvedListingStatusByKey.get(entry.id) ||
        resolvedListingStatusByKey.get(normalizeLookupKey(entry.listing.hostelName || ''));
      return {
        status: resolved?.status || entry.status,
        haltReason: resolved?.haltReason || entry.haltReason,
      };
    },
    [resolvedListingStatusByKey]
  );

  const showRenewalFeedback = (message: string) => {
    if (renewalFeedbackTimerRef.current !== null) {
      window.clearTimeout(renewalFeedbackTimerRef.current);
    }
    setRenewalFeedback(message);
    renewalFeedbackTimerRef.current = window.setTimeout(() => {
      setRenewalFeedback(null);
      renewalFeedbackTimerRef.current = null;
    }, 5000);
  };

  const openPaymentDetailsModal = (requestId: string) => {
    setPaymentDetailsRequestId(requestId);
    setTransactionIdDraft('');
    setTransactionProofDraft('');
    setTransactionNoteDraft('');
    setRenewalFeedback(null);
  };

  const closePaymentDetailsModal = () => {
    if (renewalSubmitting) {
      return;
    }
    setPaymentDetailsRequestId(null);
  };

  useEffect(() => {
    return () => {
      if (renewalFeedbackTimerRef.current !== null) {
        window.clearTimeout(renewalFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setSupportSeenAt(readSupportSeenAt(agentSupportSeenKey));
  }, [agentSupportSeenKey]);

  const editingEntry = useMemo(
    () => listings.find((entry) => entry.id === draft?.listingId) ?? null,
    [listings, draft?.listingId]
  );
  const viewingEntry = useMemo(
    () => listings.find((entry) => entry.id === viewerListingId) ?? null,
    [listings, viewerListingId]
  );
  const resolvedViewingEntry = useMemo(
    () => (viewingEntry ? resolveListingStatus(viewingEntry) : null),
    [viewingEntry, resolveListingStatus]
  );
  const viewingRoomAvailabilityByType = useMemo(() => {
    if (!viewingEntry) {
      return new Map<string, { totalRooms: number; availableRooms: number; bookedRooms: number }>();
    }
    const availability = getListingRoomAvailability(viewingEntry);
    const distribution = distributeAvailabilityByRoomType(
      viewingEntry.rooms.map((room) => ({ id: room.id, totalRooms: room.totalRooms || 0 })),
      availability.availableRooms,
      availability.totalRooms
    );
    return new Map(distribution.map((item) => [item.id, item]));
  }, [viewingEntry]);
  const schoolOptions = useMemo(
    () => normalizeSchoolList([...SCHOOL_OPTIONS, ...listings.map((entry) => entry.listing.school).filter(Boolean)]),
    [listings]
  );

  useEffect(() => {
    if (!draft && !profileDraft && !viewingEntry && !subscriptionModalOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [draft, profileDraft, viewingEntry, subscriptionModalOpen]);

  const openEditor = (entry: StoredAgentListing) => {
    const nextDraft = deepCloneListing(entry);
    setDraft(nextDraft);
    setRulesDraftText(Array.isArray(nextDraft.listing.rules) ? nextDraft.listing.rules.join('\n') : '');
  };

  const closeEditor = () => {
    if (saving) {
      return;
    }
    setDraft(null);
    setRoomAmenityDrafts({});
    setRulesDraftText('');
  };

  const openViewer = (entry: StoredAgentListing) => {
    setViewerListingId(entry.id);
    setViewerGalleryIndex(0);
  };

  const closeViewer = () => {
    setViewerListingId(null);
    setViewerGalleryIndex(0);
  };

  const openProfileEditor = () => {
    const agency = profile?.agency ?? {
      agencyName: '',
      phone: '',
      whatsapp: '',
      bio: '',
      schools: [],
      city: '',
      idType: '',
      idNumber: '',
    };

    const normalizedSchools = normalizeSchoolList([...agency.schools]);
    const city = agency.city.trim();
    const cityIsKnown = GHANA_CITY_OPTIONS.includes(city as (typeof GHANA_CITY_OPTIONS)[number]);

    setProfileDraft({
      fullName: profile?.fullName || session.fullName || '',
      avatar: profile?.avatar || session.avatar || '',
      agency: {
        ...agency,
        schools: normalizedSchools,
        city: cityIsKnown ? city : city ? CITY_OTHER_VALUE : '',
      },
    });

    const customSchool = normalizedSchools.find(
      (school) => !schoolOptions.includes(school)
    );
    setProfileCustomSchool(customSchool || '');

    if (city && !cityIsKnown) {
      setProfileCityOther(city);
    } else {
      setProfileCityOther('');
    }
  };

  const closeProfileEditor = () => {
    if (savingProfile) {
      return;
    }
    setProfileDraft(null);
    setProfileSchoolPickerOpen(false);
    setProfileCustomSchool('');
    setProfileCityOther('');
  };

  const updateProfileField = (field: keyof ProfileDraft, value: string) => {
    if (!profileDraft || field === 'agency') {
      return;
    }

    setProfileDraft({
      ...profileDraft,
      [field]: value,
    });
  };

  const updateAgencyField = (field: keyof AgentAgencyProfile, value: string | string[]) => {
    if (!profileDraft) {
      return;
    }

    setProfileDraft({
      ...profileDraft,
      agency: {
        ...profileDraft.agency,
        [field]: value,
      },
    });
  };

  const toggleProfileSchool = (school: string) => {
    if (!profileDraft) {
      return;
    }

    const current = profileDraft.agency.schools;
    const nextSchools = current.includes(school)
      ? current.filter((item) => item !== school)
      : [...current, school];

    updateAgencyField('schools', nextSchools);
  };

  const handleProfileAvatarUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile || !profileDraft) {
      return;
    }

    if (!selectedFile.type.startsWith('image/')) {
      return;
    }

    if (selectedFile.size > 4 * 1024 * 1024) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setProfileDraft({
        ...profileDraft,
        avatar: result,
      });
    };
    reader.readAsDataURL(selectedFile);
  };

  const updateDraftListing = <K extends keyof AgentListingDetails>(
    field: K,
    value: AgentListingDetails[K]
  ) => {
    if (!draft) {
      return;
    }

    setDraft({
      ...draft,
      listing: {
        ...draft.listing,
        [field]: value,
      },
    });
  };

  const updateRoomField = (
    roomId: string,
    field: keyof AgentRoomType,
    value: string | number | string[]
  ) => {
    if (!draft) {
      return;
    }

    setDraft({
      ...draft,
      rooms: draft.rooms.map((room) => (room.id === roomId ? { ...room, [field]: value } : room)),
    });
  };

  const addRoomDetail = () => {
    if (!draft) {
      return;
    }

    const usedTypes = new Set(draft.rooms.map((room) => room.type).filter(Boolean));
    if (usedTypes.size >= ROOM_TYPE_OPTIONS.length) {
      return;
    }

    setDraft({
      ...draft,
      rooms: [
        ...draft.rooms,
        {
          id: `room_${Date.now()}`,
          type: '',
          price: '',
          period: normalizePricePeriod(draft.listing.period || DEFAULT_PRICE_PERIOD),
          capacity: 1,
          totalRooms: 0,
          amenities: [],
          photos: [],
        },
      ],
    });
  };

  const removeRoomDetail = (roomId: string) => {
    if (!draft || draft.rooms.length <= 1) {
      return;
    }

    setDraft({
      ...draft,
      rooms: draft.rooms.filter((room) => room.id !== roomId),
    });
    setRoomAmenityDrafts((previous) => {
      const next = { ...previous };
      delete next[roomId];
      return next;
    });
  };

  const toggleRoomAmenity = (roomId: string, amenity: string) => {
    if (!draft) {
      return;
    }

    const room = draft.rooms.find((item) => item.id === roomId);
    if (!room) {
      return;
    }

    const hasAmenity = room.amenities.includes(amenity);
    const nextAmenities = hasAmenity
      ? room.amenities.filter((item) => item !== amenity)
      : [...room.amenities, amenity];

    updateRoomField(roomId, 'amenities', nextAmenities);
  };

  const addCustomRoomAmenity = (roomId: string) => {
    const draftAmenity = roomAmenityDrafts[roomId]?.trim() || '';
    if (!draftAmenity || !draft) {
      return;
    }

    const room = draft.rooms.find((item) => item.id === roomId);
    if (!room) {
      return;
    }

    if (room.amenities.some((amenity) => amenity.toLowerCase() === draftAmenity.toLowerCase())) {
      setRoomAmenityDrafts((prev) => ({ ...prev, [roomId]: '' }));
      return;
    }

    updateRoomField(roomId, 'amenities', [...room.amenities, draftAmenity]);
    setRoomAmenityDrafts((prev) => ({ ...prev, [roomId]: '' }));
  };

  const removePhotoAtIndex = (index: number) => {
    if (!draft) {
      return;
    }

    const nextPhotos = draft.listing.photos.filter((_, idx) => idx !== index);
    updateDraftListing('photos', nextPhotos);
  };

  const setCoverPhotoAtIndex = (index: number) => {
    if (!draft) {
      return;
    }
    const selectedPhoto = draft.listing.photos[index];
    if (!selectedPhoto) {
      return;
    }

    const nextPhotos = [selectedPhoto, ...draft.listing.photos.filter((_, idx) => idx !== index)];
    updateDraftListing('photos', nextPhotos);
  };

  const removeRoomPhotoAtIndex = (roomId: string, photoIndex: number) => {
    if (!draft) {
      return;
    }
    const room = draft.rooms.find((item) => item.id === roomId);
    if (!room) {
      return;
    }
    const nextRoomPhotos = room.photos.filter((_, index) => index !== photoIndex);
    updateRoomField(roomId, 'photos', nextRoomPhotos);
  };

  const handleListingPhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!draft || files.length === 0) {
      return;
    }

    Promise.all(
      files
        .filter((file) => file.type.startsWith('image/') && file.size <= 6 * 1024 * 1024)
        .map(
          (file) =>
            new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.readAsDataURL(file);
            })
        )
    ).then((uploadedPhotos) => {
      const nextPhotos = [...draft.listing.photos, ...uploadedPhotos.filter(Boolean)];
      updateDraftListing('photos', nextPhotos);
    });

    event.target.value = '';
  };

  const handleRoomPhotoUpload = (roomId: string, event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!draft || files.length === 0) {
      return;
    }

    const room = draft.rooms.find((item) => item.id === roomId);
    if (!room) {
      return;
    }

    Promise.all(
      files
        .filter((file) => file.type.startsWith('image/') && file.size <= 6 * 1024 * 1024)
        .map(
          (file) =>
            new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.readAsDataURL(file);
            })
        )
    ).then((uploadedPhotos) => {
      const filteredUploads = uploadedPhotos.filter(Boolean);
      updateRoomField(roomId, 'photos', [...room.photos, ...filteredUploads]);
      updateDraftListing(
        'photos',
        Array.from(new Set([...(draft.listing.photos || []), ...filteredUploads]))
      );
    });

    event.target.value = '';
  };

  const handleSaveListing = async () => {
    if (!draft) {
      return;
    }

    setSaving(true);
    try {
      const roomPhotos = draft.rooms.flatMap((room) => (Array.isArray(room.photos) ? room.photos : []));
      const normalizedPhotos = Array.from(
        new Set([...draft.listing.photos.filter(Boolean), ...roomPhotos.filter(Boolean)])
      );
      const normalizedListing: AgentListingDetails = {
        ...draft.listing,
        school: normalizeSchoolName(draft.listing.school),
        period: normalizePricePeriod(
          draft.rooms[0]?.period || draft.listing.period || DEFAULT_PRICE_PERIOD
        ),
        rules: rulesDraftText
          .split(/\r?\n/)
          .map((rule) => rule.trim())
          .filter(Boolean),
        photos: normalizedPhotos,
      };
      const normalizedRooms = draft.rooms.map((room) => ({
        ...room,
        type: room.type.trim(),
        price: room.price.trim(),
        period: normalizePricePeriod(room.period || draft.listing.period || DEFAULT_PRICE_PERIOD),
        amenities: Array.from(new Set(room.amenities.map((amenity) => amenity.trim()).filter(Boolean))),
        photos: Array.from(new Set((Array.isArray(room.photos) ? room.photos : []).filter(Boolean))),
      }));
      const uploadedRooms = await Promise.all(
        normalizedRooms.map(async (room) => ({
          ...room,
          photos: await uploadImageListIfNeeded(room.photos, 'hostel-room'),
        }))
      );
      const uploadedListingPhotos = await uploadImageListIfNeeded(normalizedListing.photos, 'hostel-listing');
      const normalizedListingWithUploads: AgentListingDetails = {
        ...normalizedListing,
        photos: Array.from(
          new Set([
            ...uploadedListingPhotos,
            ...uploadedRooms.flatMap((room) => room.photos || []),
          ])
        ),
      };

      await onUpdateListing(draft.listingId, normalizedListingWithUploads, uploadedRooms);
      setDraft(null);
      setRoomAmenityDrafts({});
      setRulesDraftText('');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteListingEntry = (entry: StoredAgentListing) => {
    if (deletingListingId) {
      return;
    }
    setDeleteConfirm({
      id: entry.id,
      name: entry.listing.hostelName || 'this hostel',
    });
  };

  const performDeleteListing = async () => {
    if (!deleteConfirm || deletingListingId) {
      return;
    }

    const targetId = deleteConfirm.id;
    setDeletingListingId(targetId);
    try {
      await onDeleteListing(targetId);
      if (draft?.listingId === targetId) {
        setDraft(null);
        setRoomAmenityDrafts({});
        setRulesDraftText('');
      }
      if (viewerListingId === targetId) {
        closeViewer();
      }
      setDeleteConfirm(null);
    } finally {
      setDeletingListingId(null);
    }
  };

  const handleSaveProfile = async () => {
    if (!profileDraft) {
      return;
    }

    setSavingProfile(true);
    try {
      const customSchool = normalizeSchoolName(profileCustomSchool);
      const normalizedAgency: AgentAgencyProfile = {
        ...profileDraft.agency,
        schools: normalizeSchoolList(
          customSchool
            ? [...profileDraft.agency.schools, customSchool]
            : [...profileDraft.agency.schools]
        ),
        city:
          profileDraft.agency.city === CITY_OTHER_VALUE
            ? profileCityOther.trim()
            : profileDraft.agency.city.trim(),
      };
      const uploadedAvatar = await uploadImageIfNeeded(profileDraft.avatar.trim(), 'agent-avatar');
      await onUpdateProfile(profileDraft.fullName.trim(), uploadedAvatar, normalizedAgency);
      setProfileDraft(null);
      setProfileSchoolPickerOpen(false);
      setProfileCustomSchool('');
      setProfileCityOther('');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBookingAction = async (
    bookingId: string,
    action: 'accept' | 'release' | 'reject' | 'cancel'
  ) => {
    if (bookingActioningId) {
      return;
    }
    setBookingActioningId(bookingId);
    try {
      await onRespondBooking(bookingId, action);
    } finally {
      setBookingActioningId(null);
    }
  };

  const handleDeleteAccount = async () => {
    if (deletingAccount) {
      return;
    }
    setDeletingAccount(true);
    try {
      const ok = await onDeleteAccount();
      if (ok) {
        setAccountDeleteConfirmOpen(false);
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const closeSubscriptionModal = () => {
    if (renewalSubmitting) {
      return;
    }
    setSubscriptionModalOpen(false);
    setConfirmPlanId(null);
    setTransactionRequestId(null);
    setRenewalFeedback(null);
  };

  const openSubscriptionModal = () => {
    setRenewalFeedback(null);
    setConfirmPlanId(null);
    setSeenSubscriptionSignalKey(subscriptionSignalKey || null);
    setSubscriptionModalOpen(true);
  };

  const submitRenewalRequest = async (planId: string) => {
    const plan = planById.get(planId);
    if (!plan || !plan.isPaid) {
      showRenewalFeedback('Only paid subscription plans can be requested.');
      return;
    }

    setRenewalSubmitting(true);
    setRenewalFeedback(null);
    try {
      const paymentReference = `SUB-${plan.id.toUpperCase()}-${Date.now()}`;
      const result = await onSubmitRenewalRequest({
        planLabel: plan.label,
        durationDays: plan.durationDays,
        amount: plan.amount,
        paymentMethod: 'other',
        paymentReference,
        note: `${currentPlan?.label || 'Free'} to ${plan.label} request`,
      });
      if (!result.ok) {
        showRenewalFeedback(
          result.error || 'Unable to submit subscription request. Please try again.'
        );
        setConfirmPlanId(null);
        return;
      }
      showRenewalFeedback(
        'Subscription request sent successfully. You will receive a response shortly.'
      );
      setConfirmPlanId(null);
      setSubscriptionModalOpen(false);
    } finally {
      setRenewalSubmitting(false);
    }
  };

  const openTransactionModal = (requestId: string) => {
    setTransactionRequestId(requestId);
    setPaymentDetailsRequestId(null);
    setTransactionIdDraft('');
    setTransactionProofDraft('');
    setTransactionNoteDraft('');
  };

  const openPaymentAndTransactionFlow = (requestId: string) => {
    openPaymentDetailsModal(requestId);
  };

  const closeTransactionModal = () => {
    if (renewalSubmitting) {
      return;
    }
    setTransactionRequestId(null);
    setTransactionIdDraft('');
    setTransactionProofDraft('');
    setTransactionNoteDraft('');
  };

  const submitTransactionDetails = async () => {
    if (!transactionRequestId || !transactionIdDraft.trim() || !transactionProofDraft.trim()) {
      showRenewalFeedback('Enter transaction ID and upload screenshot before confirming.');
      return;
    }
    setRenewalSubmitting(true);
    setRenewalFeedback(null);
    try {
      const uploadedProof = await uploadImageIfNeeded(transactionProofDraft, 'subscription-payment');
      const result = await onSubmitRenewalTransaction({
        requestId: transactionRequestId,
        transactionId: transactionIdDraft.trim(),
        proofImageUrl: uploadedProof,
        note: transactionNoteDraft.trim() || undefined,
      });
      if (!result.ok) {
        showRenewalFeedback(
          result.error || 'Unable to send transaction details. Please try again.'
        );
        return;
      }
      showRenewalFeedback(
        'Your transaction details have been sent successfully. Expect a response shortly.'
      );
      setTransactionRequestId(null);
      setConfirmPlanId(null);
      setSubscriptionModalOpen(false);
    } finally {
      setRenewalSubmitting(false);
    }
  };

  useEffect(() => {
    if (!subscriptionModalOpen) {
      return;
    }
    setSeenSubscriptionSignalKey(subscriptionSignalKey || null);
  }, [subscriptionModalOpen, subscriptionSignalKey]);

  const loadSupportThreads = useCallback(async () => {
    try {
      if (!supportLoadedRef.current) {
        setSupportLoading(true);
      }
      const response = await fetch('/api/support?role=agent', { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: { threads?: SupportThread[] };
      };
      if (payload.ok && Array.isArray(payload.data?.threads)) {
        setSupportThreads(payload.data.threads);
        supportLoadedRef.current = true;
      }
    } finally {
      if (!supportLoadedRef.current) {
        setSupportLoading(false);
      }
    }
  }, []);

  const markSupportMessagesSeen = useCallback(() => {
    const nextSeenAt = Date.now();
    setSupportSeenAt(nextSeenAt);
    writeSupportSeenAt(agentSupportSeenKey, nextSeenAt);
  }, [agentSupportSeenKey]);

  useEffect(() => {
    if (!session.email) {
      setSupportThreads([]);
      return;
    }
    void loadSupportThreads();
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      void loadSupportThreads();
    }, 60000);
    return () => {
      window.clearInterval(pollId);
    };
  }, [loadSupportThreads, session.email]);

  

  const transactionProofInputRef = useRef<HTMLInputElement | null>(null);

  const handleTransactionProofFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      return;
    }
    if (!selectedFile.type.startsWith('image/')) {
      showRenewalFeedback('Selected file is not an image.');
      return;
    }
    if (selectedFile.size > 6 * 1024 * 1024) {
      showRenewalFeedback('Screenshot is too large. Use an image smaller than 6MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setTransactionProofDraft(typeof reader.result === 'string' ? reader.result : '');
      setRenewalFeedback(null);
    };
    reader.readAsDataURL(selectedFile);
  };

  const clearTransactionProof = () => {
    setTransactionProofDraft('');
    setRenewalFeedback(null);
    if (transactionProofInputRef.current) {
      transactionProofInputRef.current.value = '';
    }
  };

  const submitSupportThread = async () => {
    if (!supportSubject.trim() || !supportMessageDraft.trim()) {
      return;
    }
    const response = await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roleHint: 'agent',
        subject: supportSubject,
        message: supportMessageDraft,
      }),
    });
    if (!response.ok) {
      return;
    }
    setSupportSubject('');
    setSupportMessageDraft('');
    await loadSupportThreads();
  };

  const submitSupportReply = async (threadId: string) => {
    const message = (supportReplyDrafts[threadId] || '').trim();
    if (!message) {
      return;
    }
    const response = await fetch('/api/support', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roleHint: 'agent',
        threadId,
        message,
      }),
    });
    if (!response.ok) {
      return;
    }
    setSupportReplyDrafts((previous) => ({ ...previous, [threadId]: '' }));
    setActiveSupportReplyThreadId(null);
    await loadSupportThreads();
  };

  const visibleSupportThreads = useMemo<SupportThread[]>(() => {
    return [...supportThreads]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 5);
  }, [supportThreads]);

  useEffect(() => {
    if (!supportOpen || !activeSupportReplyThreadId) {
      return;
    }
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) {
        return;
      }
      if (target.closest('[data-support-reply-area]') || target.closest('[data-support-reply-button]')) {
        return;
      }
      setActiveSupportReplyThreadId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [supportOpen, activeSupportReplyThreadId]);

  const paymentDetailsRequest = paymentDetailsRequestId
    ? subscription?.renewalRequests?.find((request) => request.id === paymentDetailsRequestId) || null
    : null;
  const paymentInstructions = splitPaymentInstructions(paymentDetailsRequest?.adminPaymentInstructions);
  const paymentDetailsAmount = paymentDetailsRequest
    ? findAgentPlanByLabel(paymentDetailsRequest.planLabel)?.amount ?? paymentDetailsRequest.amount
    : 0;
  const paymentRecipientDisplay = paymentInstructions.recipientLine
    ? parseRecipientDisplay(paymentInstructions.recipientLine)
    : paymentDetailsRequest?.adminPaymentPhone
      ? parseRecipientDisplay(paymentDetailsRequest.adminPaymentPhone)
      : null;
  const transactionRequest = transactionRequestId
    ? subscription?.renewalRequests?.find((request) => request.id === transactionRequestId) || null
    : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 via-slate-50 to-amber-50">
      <header className="bg-white/90 backdrop-blur-sm border-b border-slate-100 sticky top-0 z-40">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/homepage" className="flex items-center gap-2">
            <AppLogo size={30} />
            <BrandWordmark
              titleClassName="text-slate-900"
              xClassName="text-gradient"
              subtitleClassName="text-slate-500"
            />
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/homepage"
              aria-label="Homepage"
              className="text-xs font-semibold text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg bg-white flex items-center justify-center sm:justify-start gap-0 sm:gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2"
            >
              <Home size={13} />
              <span className="hidden sm:inline">Homepage</span>
            </Link>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign Out"
              className="text-xs font-semibold text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg bg-white flex items-center justify-center sm:justify-start gap-0 sm:gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSupportOpen(true);
                markSupportMessagesSeen();
                void loadSupportThreads();
              }}
              aria-label="Messages"
              className="relative text-xs font-semibold text-violet-700 hover:text-violet-800 border border-violet-200 rounded-lg bg-white flex items-center justify-center sm:justify-start gap-0 sm:gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2"
            >
              <MessageCircle size={13} />
              <span className="hidden sm:inline">Messages</span>
              {hasUnreadSupportMessages ? (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              ) : null}
            </button>
            <button
              type="button"
              onClick={openSubscriptionModal}
              aria-label="Subscriptions"
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg bg-white flex items-center justify-center sm:justify-start gap-0 sm:gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2"
            >
              <CreditCard size={13} />
              <span className="hidden sm:inline">Subscriptions</span>
            </button>
            <button
              type="button"
              onClick={() => setAccountDeleteConfirmOpen(true)}
              aria-label="Delete Account"
              className="text-xs font-semibold text-red-600 hover:text-red-700 border border-red-200 rounded-lg bg-white flex items-center justify-center sm:justify-start gap-0 sm:gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2"
            >
              <Trash2 size={13} />
              <span className="hidden sm:inline">Delete Account</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {renewalFeedback ? (
          <div className="mb-4 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5">
            <p className="text-sm font-semibold text-violet-800">{renewalFeedback}</p>
          </div>
        ) : null}
        {agentModeration?.status === 'pending' ? (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-sm font-bold text-amber-900">Verification pending</p>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              Your account details have been sent to admin for review. You can use your dashboard now,
              but your profile is not verified yet.
            </p>
          </div>
        ) : null}
        {agentModeration?.deleteDueAt ? (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
            <p className="text-sm font-bold text-rose-900">Account scheduled for deletion</p>
            <p className="text-xs text-rose-800 mt-1 leading-relaxed">
              Your account has been marked for deletion and will be removed after the 24-hour window unless admin reactivates it first.
              {deletionReason ? ` Reason: ${deletionReason}` : ''}
            </p>
          </div>
        ) : null}
        <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 mb-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              {profile?.avatar || session.avatar ? (
                <img
                  src={profile?.avatar || session.avatar}
                  alt={`${profile?.fullName || session.fullName || 'Agent'} avatar`}
                  className="w-14 h-14 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-14 h-14 rounded-full gradient-primary text-white text-lg font-bold flex items-center justify-center">
                  {(profile?.fullName || session.fullName || 'A').charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-violet-700 uppercase tracking-wider">Agent Dashboard</p>
                <h1 className="font-display text-2xl font-black text-slate-900 mt-1">
                  Welcome back, {profile?.fullName || session.fullName || 'Agent'}
                </h1>
                <p className="text-sm text-slate-500 mt-1">{session.email}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <StatCard label="Listings" value={String(listings.length)} icon={Home} />
              <StatCard label="Draft" value={String(draftCount)} icon={CheckCircle2} />
              <StatCard label="Total Rooms" value={String(totalRooms)} icon={BedDouble} />
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
          <div className="xl:col-span-1">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 h-full min-h-[430px]">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold text-slate-900">Agency Profile</h2>
                <button
                  type="button"
                  onClick={openProfileEditor}
                  className="text-xs font-semibold text-violet-700 hover:text-violet-900 inline-flex items-center gap-1"
                >
                  <Settings size={13} /> Edit Profile
                </button>
              </div>
              {profile?.agency ? (
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-2">
                    {profile.avatar || session.avatar ? (
                      <img
                        src={profile.avatar || session.avatar}
                        alt={`${profile.fullName || session.fullName || 'Agent'} avatar`}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full gradient-primary text-white text-xs font-bold flex items-center justify-center">
                        {(profile.fullName || session.fullName || 'A').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{profile.fullName || session.fullName || '-'}</p>
                      <p className="text-xs text-slate-500">Profile photo</p>
                    </div>
                  </div>
                  {agentModeration?.status === 'suspended' ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                      <p className="text-[11px] font-black uppercase tracking-[0.2em] text-rose-700">Suspended</p>
                      {suspensionReason ? (
                        <p className="mt-1 text-xs font-semibold text-rose-900">{suspensionReason}</p>
                      ) : null}
                    </div>
                  ) : null}
                  {agentModeration?.deleteDueAt ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                      <p className="text-[11px] font-black uppercase tracking-[0.2em] text-rose-700">
                        Deletion pending
                      </p>
                      <p className="mt-1 text-xs font-semibold text-rose-900">
                        {deletionReason || '24-hour deletion notice issued.'}
                      </p>
                    </div>
                  ) : null}
                  {agentModeration?.status === 'pending' ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                      <p className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-700">
                        Pending Verification
                      </p>
                      <p className="mt-1 text-xs font-semibold text-amber-900">
                        Admin is reviewing your account details.
                      </p>
                    </div>
                  ) : null}
                  <ProfileRow icon={Building2} label={profile.agency.agencyName || '-'} />
                  <ProfileRow icon={Phone} label={profile.agency.phone || '-'} />
                  <ProfileRow icon={MessageCircle} label={profile.agency.whatsapp || '-'} />
                  <ProfileRow icon={MapPin} label={profile.agency.city || '-'} />
                  <ProfileRow icon={User} label={profile.fullName || session.fullName || '-'} />
                  <div className="pt-1">
                    <p className="text-xs text-slate-500 leading-relaxed">{profile.agency.bio || 'No agency bio yet.'}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-slate-500">
                    {agentModeration?.status === 'pending'
                      ? 'Your account is pending verification. Complete your agency profile so admin can review it.'
                      : 'Your agency profile has not been completed yet.'}
                  </p>
                  <button type="button" onClick={onAddListing} className="btn-primary text-xs px-3.5 py-2.5">
                    Complete Setup
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="xl:col-span-2">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 h-full min-h-[430px] flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold text-slate-900">Booking Requests</h2>
                <span className="text-xs font-semibold text-slate-500">
                  {bookings.filter((item) => item.status === 'pending').length} pending
                </span>
              </div>

              {bookings.length === 0 ? (
                <p className="text-sm text-slate-500">No booking requests yet.</p>
              ) : (
                <div className="space-y-3 max-h-[360px] xl:max-h-none xl:flex-1 xl:overflow-y-auto pr-1">
                  {bookings.slice(0, 12).map((booking) => (
                    <article key={booking.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{booking.listingName}</p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {booking.studentName} ({booking.studentPhone}) requested {booking.roomType}
                          </p>
                          {Array.isArray(booking.roomSelections) && booking.roomSelections.length > 0 ? (
                            <div className="mt-1 space-y-1">
                              {booking.roomSelections.map((selection) => (
                                <p
                                  key={`${booking.id}-${selection.roomId}-${selection.roomType}`}
                                  className="text-[11px] text-slate-600"
                                >
                                  {selection.roomType}: {selection.quantity} room
                                  {selection.quantity === 1 ? '' : 's'} •{' '}
                                  {selection.subtotal !== null
                                    ? formatCurrencyAmount(selection.subtotal)
                                    : 'Price set by agent'}
                                </p>
                              ))}
                            </div>
                          ) : null}
                          <p className="text-[11px] font-semibold text-violet-700 mt-1">
                            Total Rooms: {Math.max(1, booking.requestedRooms || 1)}
                            {typeof booking.totalAmount === 'number'
                              ? ` • Total Price: ${formatCurrencyAmount(booking.totalAmount)}`
                              : ''}
                          </p>
                          {booking.note ? (
                            <p className="text-xs text-slate-500 mt-1">{booking.note}</p>
                          ) : null}
                          <p className="text-[11px] text-slate-400 mt-1">{formatDate(booking.createdAt)}</p>
                        </div>
                        <div className="flex-shrink-0 text-[11px] font-bold px-2 py-1 rounded-full bg-white border border-slate-200 text-slate-600">
                          {booking.status}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        {booking.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              disabled={bookingActioningId === booking.id}
                              onClick={() => void handleBookingAction(booking.id, 'accept')}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={bookingActioningId === booking.id}
                              onClick={() => void handleBookingAction(booking.id, 'reject')}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={bookingActioningId === booking.id}
                              onClick={() => void handleBookingAction(booking.id, 'cancel')}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </>
                        ) : booking.status === 'accepted' ? (
                          <>
                            <button
                              type="button"
                              disabled={bookingActioningId === booking.id}
                              onClick={() => void handleBookingAction(booking.id, 'cancel')}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-amber-200 text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={bookingActioningId === booking.id}
                              onClick={() => void handleBookingAction(booking.id, 'release')}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Release
                            </button>
                          </>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

          </div>

          <div className="xl:col-span-3">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold text-slate-900">Your Hostel Listings</h2>
                <button type="button" onClick={onAddListing} className="text-xs font-semibold text-violet-700 hover:text-violet-900">
                  + Add New Hostel
                </button>
              </div>
              {!subscriptionActive ? (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 font-semibold">
                  Subscription paused: listings stay editable here but are hidden from homepage until reactivated by admin.
                </div>
              ) : null}

              {listings.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                  <p className="text-sm text-slate-600 mb-3">You have no hostels listed yet.</p>
                  <button type="button" onClick={onAddListing} className="btn-primary text-xs px-3.5 py-2.5">
                    Add Your First Hostel
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {listings.map((entry) => {
                    const cover = entry.listing.photos[0] || '';
                    const firstRoomPrice = entry.rooms[0]?.price || '0';
                    const listingPeriod = normalizePricePeriod(
                      entry.rooms[0]?.period || entry.listing.period || DEFAULT_PRICE_PERIOD
                    );
                    const availability = getListingRoomAvailability(entry);
                    const listingState = resolveListingStatus(entry);

                    return (
                      <article
                        key={entry.id}
                        className={`relative bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm cursor-pointer hover:shadow-md transition-shadow ${
                          listingState.status === 'halted' ? 'ring-1 ring-slate-300' : ''
                        }`}
                        onClick={() => openViewer(entry)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            openViewer(entry);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        <div className="relative h-40 bg-slate-100">
                          {cover ? (
                            <AppImage
                              src={cover}
                              alt={entry.listing.hostelName}
                              fill
                              className="object-cover"
                              sizes="(max-width: 768px) 100vw, 50vw"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                              No Photo
                            </div>
                          )}
                          <span
                            className={`absolute top-3 left-3 text-xs font-bold px-2.5 py-1 rounded-full ${listingStatusBadgeClass(listingState.status, subscriptionActive)}`}
                          >
                            {listingStatusLabel(listingState.status, subscriptionActive)}
                          </span>
                          {!subscriptionActive ? (
                            <span className="absolute top-3 right-3 text-[11px] font-semibold px-2 py-1 rounded-md bg-red-600 text-white shadow-sm">
                              Subscribe to publish
                            </span>
                          ) : null}
                          {listingState.status === 'halted' && (
                            <span className="absolute top-11 left-3 max-w-[80%] text-[11px] font-semibold px-2 py-1 rounded-md bg-white/95 text-slate-700 border border-slate-200 shadow-sm">
                              {listingHaltReason(listingState.status as StoredAgentListing['status'], listingState.haltReason)}
                            </span>
                          )}
                        </div>

                        <div className="p-4">
                          <h3 className="font-display text-base font-bold text-slate-900 truncate">
                            {entry.listing.hostelName || 'Untitled Hostel'}
                          </h3>
                          <div className="flex items-center gap-1 text-slate-500 text-xs mt-1 mb-3">
                            <MapPin size={12} className="flex-shrink-0" />
                            <span className="truncate">
                              {entry.listing.school || 'School not set'} - {entry.listing.address || 'Address not set'}
                            </span>
                          </div>

                          <p className="text-xs text-slate-600 line-clamp-2 mb-3">
                            {entry.listing.description || 'No description yet.'}
                          </p>

                          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                            <div>
                              <span className="font-display text-lg font-black text-slate-900">GHS {firstRoomPrice}</span>
                              <span className="text-xs text-slate-400 ml-1">{listingPeriod}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openEditor(entry);
                                }}
                                className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                              >
                                Edit Listing
                              </button>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleDeleteListingEntry(entry);
                                }}
                                disabled={deletingListingId === entry.id}
                                className="px-3 py-2 rounded-xl text-xs font-semibold border border-red-200 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-60"
                              >
                                {deletingListingId === entry.id ? 'Deleting...' : 'Delete'}
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <BedDouble size={11} /> {entry.rooms.length} room type(s)
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Home size={11} /> Left {availability.availableRooms} | Booked {availability.bookedRooms}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar size={11} /> {formatDate(entry.createdAt)}
                            </span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {viewingEntry && (
        <div
          className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm px-4 py-6 sm:py-10 overflow-y-auto"
          onClick={closeViewer}
          role="dialog"
          aria-modal="true"
          aria-label="View listing"
        >
          <div
            className="mx-auto w-full max-w-4xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative h-56 sm:h-72 bg-slate-100">
              <AppImage
                src={viewingEntry.listing.photos[viewerGalleryIndex] || viewingEntry.listing.photos[0] || ''}
                alt={viewingEntry.listing.hostelName || 'Hostel photo'}
                fill
                priority
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 1024px"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />

              {viewingEntry.listing.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setViewerGalleryIndex((index) =>
                        index === 0 ? viewingEntry.listing.photos.length - 1 : index - 1
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                    aria-label="Previous image"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewerGalleryIndex((index) =>
                        index === viewingEntry.listing.photos.length - 1 ? 0 : index + 1
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                    aria-label="Next image"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={closeViewer}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-slate-700 hover:bg-white flex items-center justify-center shadow-sm"
                aria-label="Close viewer"
              >
                <X size={16} />
              </button>

              <div className="absolute left-4 bottom-4 text-white">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-display text-2xl sm:text-3xl font-black">
                    {viewingEntry.listing.hostelName || 'Untitled Hostel'}
                  </h3>
                  {resolvedViewingEntry?.status !== 'draft' && (
                    <BadgeCheck size={20} className="text-violet-300" />
                  )}
                </div>
                <p className="text-sm text-white/90">
                  {viewingEntry.listing.address || 'Address not set'} - {viewingEntry.listing.school || 'School not set'}
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-5">
                <div className="space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    {viewingEntry.listing.distanceToCampus || 'Distance not set'}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full font-semibold ${
                      !subscriptionActive && resolvedViewingEntry?.status !== 'draft' && resolvedViewingEntry?.status !== 'halted' && resolvedViewingEntry?.status !== 'rejected'
                        ? 'bg-slate-200 text-slate-700'
                        : resolvedViewingEntry?.status === 'draft'
                          ? 'bg-slate-200 text-slate-700'
                          : resolvedViewingEntry?.status === 'halted'
                            ? 'bg-slate-200 text-slate-700'
                            : resolvedViewingEntry?.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {listingStatusLabel(resolvedViewingEntry?.status || viewingEntry.status, subscriptionActive)}
                  </span>
                  </div>
                  {resolvedViewingEntry?.status === 'halted' && (
                    <div className="px-2.5 py-1.5 rounded-md bg-slate-100 text-slate-600 font-medium inline-block">
                      Reason: {listingHaltReason(resolvedViewingEntry.status as StoredAgentListing['status'], resolvedViewingEntry.haltReason)}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-2">Description</h4>
                  <p className="text-sm text-slate-600">
                    {viewingEntry.listing.description || 'No description yet.'}
                  </p>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-2">Room Types</h4>
                  <div className="flex flex-wrap gap-2">
                    {viewingEntry.rooms.map((room) => (
                      <span
                        key={`${viewingEntry.id}-room-${room.id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md"
                      >
                        <BedDouble size={12} /> {room.type} - Left {viewingRoomAvailabilityByType.get(room.id)?.availableRooms ?? 0} | Booked {viewingRoomAvailabilityByType.get(room.id)?.bookedRooms ?? room.totalRooms} | Total {room.totalRooms} - {room.period || viewingEntry.listing.period}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-2">Amenities</h4>
                  <div className="flex flex-wrap gap-2">
                    {Array.from(new Set(viewingEntry.rooms.flatMap((room) => room.amenities))).map((amenity) => (
                      <span
                        key={`${viewingEntry.id}-amenity-${amenity}`}
                        className="text-xs font-semibold bg-violet-50 text-violet-700 px-2.5 py-1 rounded-md"
                      >
                        {amenity}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-2">Hostel Rules</h4>
                  {Array.isArray(viewingEntry.listing.rules) && viewingEntry.listing.rules.length > 0 ? (
                    <ul className="text-sm text-slate-600 space-y-1">
                      {viewingEntry.listing.rules.map((rule, index) => (
                        <li key={`${viewingEntry.id}-rule-${index}`}>- {rule}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-500 italic">No rules added.</p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-1">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 mb-1">Starting Price</p>
                  <p className="font-display text-3xl font-black text-slate-900">
                    GHS {viewingEntry.rooms[0]?.price || '0'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {normalizePricePeriod(
                      viewingEntry.rooms[0]?.period || viewingEntry.listing.period || DEFAULT_PRICE_PERIOD
                    )}
                  </p>

                  <div className="mt-4 text-xs text-slate-600">
                    {(() => {
                      const availability = getListingRoomAvailability(viewingEntry);
                      return `Total: ${availability.totalRooms} | Left: ${availability.availableRooms} | Booked: ${availability.bookedRooms}`;
                    })()}
                  </div>

                  <div className="mt-3 flex items-center gap-1">
                    <Star size={14} className="fill-amber-400 text-amber-400" />
                    <span className="text-sm font-semibold text-slate-800">
                      Awaiting student ratings
                    </span>
                  </div>

                  <div className="space-y-2 mt-4 pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        closeViewer();
                        openEditor(viewingEntry);
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 transition-colors"
                    >
                      Edit Listing
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteListingEntry(viewingEntry)}
                      disabled={deletingListingId === viewingEntry.id}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-red-200 text-red-600 text-sm font-semibold hover:bg-red-50 transition-colors disabled:opacity-60"
                    >
                      <Trash2 size={14} />
                      {deletingListingId === viewingEntry.id ? 'Deleting...' : 'Delete Listing'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {profileDraft && (
        <div
          className="fixed inset-0 z-[72] bg-black/50 backdrop-blur-sm px-4 py-6 sm:py-10 overflow-y-auto"
          onClick={closeProfileEditor}
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
        >
          <div
            className="mx-auto w-full max-w-2xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-black text-slate-900">Edit Profile</h3>
                <p className="text-xs text-slate-500">Update your agency details</p>
              </div>
              <button
                type="button"
                onClick={closeProfileEditor}
                className="w-9 h-9 rounded-full border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 flex items-center justify-center"
                aria-label="Close profile editor"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex items-center gap-3">
                <label className="relative cursor-pointer group">
                  {profileDraft.avatar ? (
                    <img
                      src={profileDraft.avatar}
                      alt={`${profileDraft.fullName || 'Agent'} avatar`}
                      className="w-16 h-16 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full gradient-primary text-white text-lg font-bold flex items-center justify-center border border-slate-200">
                      {(profileDraft.fullName || 'A').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute -right-1 -bottom-1 w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-600 group-hover:text-violet-700 transition-colors">
                    <Camera size={13} />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleProfileAvatarUpload}
                  />
                </label>
                <div>
                  <p className="text-sm font-semibold text-slate-800">Profile Photo</p>
                  <p className="text-xs text-slate-500">Click avatar to change picture</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Full Name">
                  <input
                    value={profileDraft.fullName}
                    onChange={(event) => updateProfileField('fullName', event.target.value)}
                    className="input-field"
                  />
                </Field>
                <Field label="Agency Name">
                  <input
                    value={profileDraft.agency.agencyName}
                    onChange={(event) => updateAgencyField('agencyName', event.target.value)}
                    className="input-field"
                  />
                </Field>
                <Field label="City">
                  <select
                    value={profileDraft.agency.city}
                    onChange={(event) => updateAgencyField('city', event.target.value)}
                    className="input-field"
                  >
                    <option value="">Select city</option>
                    {GHANA_CITY_OPTIONS.map((city) => (
                      <option key={`profile-city-${city}`} value={city}>
                        {city}
                      </option>
                    ))}
                    <option value={CITY_OTHER_VALUE}>Other</option>
                  </select>
                  {profileDraft.agency.city === CITY_OTHER_VALUE && (
                    <input
                      value={profileCityOther}
                      onChange={(event) => setProfileCityOther(event.target.value)}
                      placeholder="Type city"
                      className="input-field mt-2"
                    />
                  )}
                </Field>
                <Field label="Phone">
                  <input
                    value={profileDraft.agency.phone}
                    onChange={(event) => updateAgencyField('phone', event.target.value)}
                    className="input-field"
                  />
                </Field>
                <Field label="WhatsApp">
                  <input
                    value={profileDraft.agency.whatsapp}
                    onChange={(event) => updateAgencyField('whatsapp', event.target.value)}
                    className="input-field"
                  />
                </Field>
              </div>

              <Field label="Schools Covered">
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setProfileSchoolPickerOpen((open) => !open)}
                    className="w-full input-field text-left flex items-center justify-between"
                  >
                    <span>
                      {profileDraft.agency.schools.length > 0
                        ? profileDraft.agency.schools.join(', ')
                        : 'Select schools'}
                    </span>
                    <ChevronRight size={14} className={`transition-transform ${profileSchoolPickerOpen ? 'rotate-90' : ''}`} />
                  </button>

                  {profileSchoolPickerOpen && (
                    <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-2 max-h-52 overflow-y-auto">
                      {schoolOptions.map((school) => (
                        <div
                          key={`profile-school-${school}`}
                          className="flex items-center gap-2 px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50 rounded"
                        >
                          <input
                            type="checkbox"
                            checked={profileDraft.agency.schools.includes(school)}
                            onChange={() => toggleProfileSchool(school)}
                            className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                          />
                          <span>{school}</span>
                        </div>
                      ))}
                      <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50 rounded">
                        <input
                          type="checkbox"
                          checked={profileDraft.agency.schools.includes(profileCustomSchool)}
                          onChange={() => {
                            if (!profileCustomSchool.trim()) {
                              return;
                            }
                            toggleProfileSchool(profileCustomSchool.trim());
                          }}
                          className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                        />
                        <span>Other</span>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      value={profileCustomSchool}
                      onChange={(event) => setProfileCustomSchool(event.target.value)}
                      placeholder="Other school"
                      className="input-field"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmedSchool = normalizeSchoolName(profileCustomSchool);
                        if (!trimmedSchool) {
                          return;
                        }
                        if (!profileDraft.agency.schools.includes(trimmedSchool)) {
                          updateAgencyField('schools', [...profileDraft.agency.schools, trimmedSchool]);
                        }
                        setProfileCustomSchool(trimmedSchool);
                      }}
                      className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </Field>

              <Field label="Bio">
                <textarea
                  value={profileDraft.agency.bio}
                  onChange={(event) => updateAgencyField('bio', event.target.value)}
                  rows={4}
                  className="input-field resize-none"
                />
              </Field>
            </div>

            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeProfileEditor}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                disabled={savingProfile}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                className="btn-primary px-4 py-2 text-sm"
                disabled={savingProfile}
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div
          className="fixed inset-0 z-[73] bg-black/50 backdrop-blur-sm px-4 py-6 sm:py-10 overflow-y-auto"
          onClick={() => (deletingListingId ? null : setDeleteConfirm(null))}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete listing"
        >
          <div
            className="mx-auto w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-black text-slate-900">Delete Listing</h3>
              <p className="text-xs text-slate-500 mt-1">
                This will remove <span className="font-semibold text-slate-700">{deleteConfirm.name}</span> from your dashboard and hide it from students.
              </p>
            </div>
            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                disabled={Boolean(deletingListingId)}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void performDeleteListing()}
                disabled={Boolean(deletingListingId)}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-red-200 bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-60"
              >
                {deletingListingId ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {draft && (
        <div
          className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm px-4 py-6 sm:py-10 overflow-y-auto"
          onClick={closeEditor}
          role="dialog"
          aria-modal="true"
          aria-label="Edit listing"
        >
          <div
            className="mx-auto w-full max-w-3xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-black text-slate-900">Edit Listing</h3>
                <p className="text-xs text-slate-500">
                  {editingEntry?.listing.hostelName || draft.listing.hostelName || 'Hostel'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                className="w-9 h-9 rounded-full border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 flex items-center justify-center"
                aria-label="Close editor"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Hostel Name">
                  <input
                    value={draft.listing.hostelName}
                    onChange={(event) => updateDraftListing('hostelName', event.target.value)}
                    className="input-field"
                  />
                </Field>
                <Field label="School">
                  <select
                    value={draft.listing.school}
                    onChange={(event) => updateDraftListing('school', event.target.value)}
                    className="input-field"
                  >
                    <option value="">Select school</option>
                    {schoolOptions.map((school) => (
                      <option key={`edit-school-${school}`} value={school}>
                        {school}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Address">
                  <input
                    value={draft.listing.address}
                    onChange={(event) => updateDraftListing('address', event.target.value)}
                    className="input-field"
                  />
                </Field>
                <Field label="Distance to Campus">
                  <select
                    value={draft.listing.distanceToCampus}
                    onChange={(event) => updateDraftListing('distanceToCampus', event.target.value)}
                    className="input-field"
                  >
                    <option value="">Select distance</option>
                    {DISTANCE_OPTIONS.map((distance) => (
                      <option key={`edit-distance-${distance}`} value={distance}>
                        {distance}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Nearest Landmark">
                  <input
                    value={draft.listing.nearestLandmark}
                    onChange={(event) => updateDraftListing('nearestLandmark', event.target.value)}
                    className="input-field"
                  />
                </Field>
              </div>

              <Field label="Description">
                <textarea
                  value={draft.listing.description}
                  onChange={(event) => updateDraftListing('description', event.target.value)}
                  rows={4}
                  className="input-field resize-none"
                />
              </Field>

              <Field label="Hostel Rules (one per line)">
                <textarea
                  value={rulesDraftText}
                  onChange={(event) => setRulesDraftText(event.target.value)}
                  rows={3}
                  className="input-field resize-none"
                />
              </Field>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Photos</p>
                  <p className="text-xs text-slate-400">Tap an image to set it as the cover</p>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {draft.listing.photos.map((photo, index) => (
                    <div
                      key={`edit-photo-${index}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setCoverPhotoAtIndex(index)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setCoverPhotoAtIndex(index);
                        }
                      }}
                      className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-violet-500"
                    >
                      <img src={photo} alt={`Listing photo ${index + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          removePhotoAtIndex(index);
                        }}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/90 text-slate-600 hover:text-red-600 flex items-center justify-center border border-slate-200"
                        aria-label="Remove photo"
                      >
                        <X size={12} />
                      </button>
                      <span
                        className={`absolute bottom-1 left-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-white ${
                          index === 0 ? 'bg-violet-600' : 'bg-slate-700/80'
                        }`}
                      >
                        {index === 0 ? 'Cover' : 'Tap to set cover'}
                      </span>
                    </div>
                  ))}
                  <label className="aspect-square rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer">
                    <Plus size={18} className="text-slate-500" />
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={handleListingPhotoUpload}
                    />
                  </label>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Room Details</p>
                <div className="space-y-3">
                  {draft.rooms.map((room) => {
                    const amenityOptions = [
                      ...AMENITY_PRESET_OPTIONS,
                      ...room.amenities.filter(
                        (amenity) =>
                          !AMENITY_PRESET_OPTIONS.includes(
                            amenity as (typeof AMENITY_PRESET_OPTIONS)[number]
                        )
                      ),
                    ];
                    const availableRoomTypeOptions: string[] = ROOM_TYPE_OPTIONS.filter(
                      (roomType) =>
                        room.type === roomType ||
                        !draft.rooms.some(
                          (otherRoom) => otherRoom.id !== room.id && otherRoom.type === roomType
                        )
                    );
                    if (room.type && !availableRoomTypeOptions.includes(room.type)) {
                      availableRoomTypeOptions.unshift(room.type);
                    }

                    return (
                      <div
                        key={`edit-room-${room.id}`}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3"
                      >
                      <div className="sm:col-span-2 flex items-center justify-between">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Room Detail
                        </p>
                        {draft.rooms.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRoomDetail(room.id)}
                            className="text-[11px] font-semibold text-red-600 hover:text-red-700"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <Field label="Type">
                        <select
                          value={room.type}
                          onChange={(event) => updateRoomField(room.id, 'type', event.target.value)}
                          className="input-field"
                        >
                          <option value="">Select room type</option>
                          {availableRoomTypeOptions.map((roomType) => (
                            <option key={`edit-room-type-${room.id}-${roomType}`} value={roomType}>
                              {roomType}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Pricing Period">
                        <select
                          value={room.period || DEFAULT_PRICE_PERIOD}
                          onChange={(event) => updateRoomField(room.id, 'period', normalizePricePeriod(event.target.value))}
                          className="input-field"
                        >
                          {PRICE_PERIOD_OPTIONS.map((period) => (
                            <option key={`edit-room-period-${room.id}-${period}`} value={period}>
                              {period}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Price (GHS)">
                        <input
                          value={room.price}
                          onChange={(event) => updateRoomField(room.id, 'price', event.target.value)}
                          className="input-field"
                        />
                      </Field>
                      <Field label="Number of Rooms">
                        <input
                          type="number"
                          min={0}
                          value={room.totalRooms}
                          onChange={(event) => updateRoomField(room.id, 'totalRooms', Number(event.target.value) || 0)}
                          className="input-field"
                        />
                      </Field>
                      <div className="sm:col-span-2">
                        <Field label="Amenities">
                          <details className="rounded-xl border border-slate-200 bg-white p-2">
                            <summary className="cursor-pointer text-sm font-semibold text-slate-700">
                              {room.amenities.length > 0
                                ? `${room.amenities.length} selected`
                                : 'Select amenities'}
                            </summary>
                            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {amenityOptions.map((amenity) => (
                                <div
                                  key={`amenity-option-${room.id}-${amenity}`}
                                  className="flex items-center gap-2 text-xs text-slate-700"
                                >
                                  <input
                                    type="checkbox"
                                    checked={room.amenities.includes(amenity)}
                                    onChange={() => toggleRoomAmenity(room.id, amenity)}
                                    className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                                  />
                                  <span>{amenity}</span>
                                </div>
                              ))}
                            </div>
                            <div className="mt-2 flex gap-2">
                              <input
                                value={roomAmenityDrafts[room.id] || ''}
                                onChange={(event) =>
                                  setRoomAmenityDrafts((prev) => ({ ...prev, [room.id]: event.target.value }))
                                }
                                className="input-field text-xs"
                                placeholder="Other amenity"
                              />
                              <button
                                type="button"
                                onClick={() => addCustomRoomAmenity(room.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
                              >
                                Add
                              </button>
                            </div>
                          </details>
                        </Field>
                      </div>

                      <div className="sm:col-span-2">
                        <Field label="Room Type Photos">
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {room.photos.map((photo, photoIndex) => (
                              <div
                                key={`edit-room-photo-${room.id}-${photoIndex}`}
                                className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                              >
                                <img
                                  src={photo}
                                  alt={`${room.type || 'Room'} photo ${photoIndex + 1}`}
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeRoomPhotoAtIndex(room.id, photoIndex)}
                                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/90 text-slate-600 hover:text-red-600 flex items-center justify-center border border-slate-200"
                                  aria-label="Remove room photo"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            ))}
                            <label className="aspect-square rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer">
                              <Plus size={16} className="text-slate-500" />
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={(event) => handleRoomPhotoUpload(room.id, event)}
                              />
                            </label>
                          </div>
                        </Field>
                      </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={addRoomDetail}
                  disabled={
                    new Set(draft.rooms.map((room) => room.type).filter(Boolean)).size >=
                    ROOM_TYPE_OPTIONS.length
                  }
                  className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus size={14} />
                  Add Another Room Detail
                </button>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!editingEntry) {
                      return;
                    }
                    handleDeleteListingEntry(editingEntry);
                  }}
                disabled={!editingEntry || saving || deletingListingId === editingEntry.id}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-red-200 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-60"
              >
                {editingEntry && deletingListingId === editingEntry.id ? 'Deleting...' : 'Delete Listing'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveListing}
                  className="btn-primary px-4 py-2 text-sm"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {subscriptionModalOpen && (
        <div
          className="fixed inset-0 z-[71] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={closeSubscriptionModal}
          role="dialog"
          aria-modal="true"
          aria-label="Subscription plans"
        >
          <div
            className="w-full max-w-4xl max-h-[calc(100vh-2rem)] bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden flex flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-black text-slate-900">Subscription</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose a plan badge. Current subscription is clearly marked.
                </p>
              </div>
              <button
                type="button"
                onClick={closeSubscriptionModal}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              {renewalFeedback ? (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {renewalFeedback}
                </p>
              ) : null}
              <div className={`rounded-xl px-4 py-3 text-xs space-y-1 transition-colors ${currentStatusTone}`}>
                <p className="font-semibold text-slate-900">Current status</p>
                <p>
                  Subscription:{' '}
                  <span className="font-semibold text-slate-900">{subscription?.planLabel || 'Free'}</span> ·{' '}
                  {subscription?.isActive ? 'live' : 'inactive'}
                </p>
                {latestRenewalRequest ? (
                  <p>
                    Latest request:{' '}
                    <span className="font-semibold text-slate-900">{latestRenewalRequest.planLabel}</span> ·{' '}
                    {latestRenewalRequest.status === 'accepted'
                      ? 'Awaiting payment'
                      : latestRenewalRequest.status === 'transaction_submitted'
                        ? 'Payment Submitted'
                        : latestRenewalRequest.status === 'activated'
                          ? 'Live'
                          : latestRenewalRequest.status.charAt(0).toUpperCase() +
                            latestRenewalRequest.status.slice(1)}
                  </p>
                ) : null}
                {latestRenewalRequest && latestRenewalRequest.status !== 'rejected' ? (
                  <p className="text-[11px] font-medium text-slate-600">
                    Admin activates within 24 hrs. Contact support if delayed.
                  </p>
                ) : null}
                {latestRenewalRequest?.status === 'accepted' ? (
                  <button
                    type="button"
                    onClick={() => openPaymentDetailsModal(latestRenewalRequest.id)}
                    className="mt-2 inline-flex items-center justify-center rounded-lg bg-amber-500 px-3 py-2 text-[11px] font-semibold text-slate-950 shadow-sm shadow-amber-200 hover:bg-amber-400"
                  >
                    View payment details
                  </button>
                ) : null}
              </div>
              {subscription?.renewalRequests?.length ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <p className="text-xs font-bold text-slate-700">Subscription Updates</p>
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {subscription.renewalRequests.slice(0, 8).map((request) => (
                      <div key={`sub-update-${request.id}`} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-amber-700">
                              {request.planLabel} | GHS {request.amount.toLocaleString()}
                            </p>
                            <p className="text-[11px] text-slate-500">{formatDateTime(request.submittedAt)}</p>
                          </div>
                            <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              request.status === 'activated'
                                ? 'bg-emerald-100 text-emerald-700'
                                : request.status === 'accepted'
                                  ? 'bg-blue-100 text-blue-700'
                                  : request.status === 'transaction_submitted'
                                    ? 'bg-violet-100 text-violet-700'
                                    : request.status === 'rejected' && request.reviewNote?.includes('expired')
                                      ? 'bg-orange-100 text-orange-700'
                                      : request.status === 'rejected'
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {request.status === 'rejected' && request.reviewNote?.includes('expired')
                              ? 'expired'
                              : request.status === 'accepted'
                                ? 'accepted'
                                : request.status === 'transaction_submitted'
                                  ? 'transaction sent'
                                  : request.status}
                          </span>
                        </div>
                        {request.status === 'activated' ? (
                          <p className="mt-1.5 text-[11px] text-emerald-700 font-semibold">
                            Subscription completed successfully. Thank you.
                          </p>
                        ) : null}
                        {request.status === 'rejected' && request.reviewNote ? (
                          <p className="mt-1.5 text-[11px] text-rose-700">Reason: {request.reviewNote}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="flex flex-col sm:flex-row gap-4 overflow-x-auto pb-1 pr-1">
                {subscriptionPlans.map((plan) => {
                  const isCurrent = plan.id === currentPlanId;
                  const isUpgrade = plan.rank > currentPlanRank;
                  const actionLabel = isCurrent
                    ? plan.isPaid
                      ? 'Renew'
                      : 'Current Plan'
                    : isUpgrade
                      ? 'Upgrade'
                      : 'Subscribe';
                  const canSubmit = plan.isPaid;
                  const planActionLocked = subscriptionProcessActive || renewalSubmitting || !canSubmit;
                  const accent = getAgentPlanAccent(plan.id);
                  const primaryFeature = plan.features[0];
                  const secondaryFeatures = plan.features.slice(1);
                  return (
                    <div
                      key={`subscription-plan-${plan.id}`}
                      className={`group rounded-xl border w-full sm:flex-shrink-0 sm:w-[280px] shadow-sm ${
                        isCurrent ? `${accent.border} ${accent.bg}` : `${accent.border} bg-white`
                      }`}
                    >
                      <div className="w-full text-left px-4 py-3">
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
                          </div>
                          <div className="text-right">
                            <p className={`text-sm font-black ${accent.text}`}>
                              {plan.isPaid ? `GHS ${plan.amount.toLocaleString()}` : 'Free'}
                            </p>
                            <p className="text-[11px] text-slate-500 font-semibold">
                              {plan.isPaid ? 'Annual' : 'Starter'}
                            </p>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {isCurrent ? (
                            <span
                              className={`inline-flex items-center rounded-full text-[10px] font-bold px-2 py-0.5 shadow-sm ${
                                subscriptionProcessActive
                                  ? 'bg-amber-500 text-slate-950'
                                  : subscription?.isActive
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-violet-600 text-white'
                              }`}
                            >
                              Your Current Subscription{subscription?.endsAt ? ` · ends ${formatDateTime(subscription.endsAt)}` : ''}
                            </span>
                          ) : null}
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
                              disabled={planActionLocked}
                              className={`w-full rounded-lg px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                                planActionLocked
                                  ? 'bg-slate-100 text-slate-400 border border-slate-200'
                                  : `${accent.chip} hover:opacity-90`
                              } disabled:cursor-not-allowed disabled:opacity-70`}
                            >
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
            <div className="shrink-0 px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeSubscriptionModal}
                disabled={renewalSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {subscriptionModalOpen && confirmPlanId ? (
        <div
          className="fixed inset-0 z-[72] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => (renewalSubmitting ? null : setConfirmPlanId(null))}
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
              <p><span className="font-semibold text-slate-700">Agent:</span> {profile?.fullName || session.fullName}</p>
              <p><span className="font-semibold text-slate-700">Plan:</span> {confirmPlan?.label}</p>
              <p><span className="font-semibold text-slate-700">Duration:</span> {confirmPlan?.isPaid ? 'Annual' : 'Starter'}</p>
              <p><span className="font-semibold text-slate-700">Amount:</span> GHS {(confirmPlan?.amount || 0).toLocaleString()}</p>
              <p><span className="font-semibold text-slate-700">Action:</span> {confirmPlan?.id === currentPlanId ? 'Renew' : (confirmPlan?.rank || 0) > currentPlanRank ? 'Upgrade' : 'Subscribe'}</p>
            </div>
            <div className="shrink-0 px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPlanId(null)}
                disabled={renewalSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitRenewalRequest(confirmPlanId)}
                disabled={renewalSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60"
              >
                {renewalSubmitting ? 'Sending...' : 'Request Subscription'}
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
                {renewalFeedback ? (
                  <p className="text-xs text-amber-100 bg-amber-900/90 border border-amber-700 rounded-lg px-3 py-2">
                    {renewalFeedback}
                  </p>
                ) : null}
                <div className="rounded-3xl border border-slate-800 bg-slate-950 p-4 shadow-lg shadow-slate-950/10 space-y-3">
                  <div className="rounded-3xl bg-slate-900 px-4 py-4 text-center text-white shadow-sm">
                    <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">Amount due</p>
                    <p className="mt-2 text-3xl font-semibold tracking-tight text-amber-200">
                      GHS {paymentDetailsAmount.toLocaleString()}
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
                disabled={renewalSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-900 disabled:opacity-60"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {subscriptionModalOpen && transactionRequestId ? (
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
              {renewalFeedback ? (
                <p className="text-xs text-amber-100 bg-amber-900/90 border border-amber-700 rounded-lg px-3 py-2">
                  {renewalFeedback}
                </p>
              ) : null}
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
                  className="mt-1 h-24 w-full rounded-2xl border border-dashed border-slate-700 bg-slate-950 text-slate-400 flex items-center justify-center cursor-pointer"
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
                        onClick={(e) => {
                          e.stopPropagation();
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
                disabled={renewalSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-900 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitTransactionDetails()}
                disabled={renewalSubmitting}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/25 hover:bg-amber-400 disabled:opacity-60"
              >
                {renewalSubmitting ? 'Sending...' : 'Confirm complete transaction'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {accountDeleteConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => (deletingAccount ? null : setAccountDeleteConfirmOpen(false))}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-black text-slate-900">Delete Agent Account</h3>
              <p className="text-sm text-slate-600 mt-1">
                This removes your account, profile, hostel listings, and linked booking records from AJIX.
              </p>
            </div>
            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setAccountDeleteConfirmOpen(false)}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => void handleDeleteAccount()}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deletingAccount ? 'Deleting...' : 'Yes, Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {supportOpen && (
        <div
          className="fixed inset-0 z-[71] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => {
            setSupportOpen(false);
            setActiveSupportReplyThreadId(null);
          }}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-black text-slate-900">Messages to AJIX Admin</h3>
                <p className="text-xs text-slate-500 mt-0.5">Ask for help, send feedback, or report an issue.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSupportOpen(false);
                  setActiveSupportReplyThreadId(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <input
                  value={supportSubject}
                  onChange={(event) => setSupportSubject(event.target.value)}
                  placeholder="Message subject (for example: Listing issue)"
                  className="input-field text-xs"
                />
                <textarea
                  value={supportMessageDraft}
                  onChange={(event) => setSupportMessageDraft(event.target.value)}
                  rows={3}
                  placeholder="Write your message to admin"
                  className="input-field text-xs resize-none"
                />
                <button
                  type="button"
                  onClick={() => void submitSupportThread()}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-violet-600 text-white hover:bg-violet-700"
                >
                  Send message
                </button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {supportLoading ? (
                  <p className="text-xs text-slate-500">Loading messages...</p>
                ) : visibleSupportThreads.length === 0 ? (
                  <p className="text-xs text-slate-500">No messages yet.</p>
                ) : (
                  visibleSupportThreads.map((thread) => (
                    <div key={thread.id} className="rounded-xl border border-slate-300 bg-white p-2">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-slate-800">{thread.subject}</p>
                      </div>
                      <div className="mt-1 space-y-0.5">
                        {thread.messages.map((message) => (
                          <p
                            key={message.id}
                            className={`text-[11px] leading-snug ${
                              message.senderRole === 'admin' ? 'text-violet-700' : 'text-slate-700'
                            }`}
                          >
                            <span className="font-semibold">
                              {message.senderRole === 'admin' ? 'Admin:' : 'You:'}
                            </span>{' '}
                            {message.content}
                          </p>
                        ))}
                      </div>
                      <div className="mt-1.5 border-t border-slate-200 pt-1.5">
                        <button
                          type="button"
                          data-support-reply-button
                          onClick={() =>
                            setActiveSupportReplyThreadId((previous) =>
                              previous === thread.id ? null : thread.id
                            )
                          }
                          className="text-[11px] font-semibold text-violet-700 hover:text-violet-900"
                        >
                          Reply
                        </button>
                        {activeSupportReplyThreadId === thread.id ? (
                          <div data-support-reply-area className="mt-2 flex gap-1.5">
                            <input
                              value={supportReplyDrafts[thread.id] || ''}
                              onChange={(event) =>
                                setSupportReplyDrafts((previous) => ({
                                  ...previous,
                                  [thread.id]: event.target.value,
                                }))
                              }
                              placeholder="Reply in this thread"
                              className="input-field text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => void submitSupportReply(thread.id)}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 text-white"
                            >
                              Send
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div className="bg-slate-50 border border-slate-100 rounded-xl px-3.5 py-3 min-w-[104px]">
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="text-xs text-slate-500 font-semibold">{label}</p>
        <Icon size={12} className="text-violet-600" />
      </div>
      <p className="font-display text-xl font-black text-slate-900">{value}</p>
    </div>
  );
}

function ProfileRow({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-2 text-slate-700">
      <Icon size={13} className="text-violet-600" />
      <span>{label}</span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="block">
      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{label}</p>
      {children}
    </div>
  );
}
