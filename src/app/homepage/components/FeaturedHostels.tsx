'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import AppImage from '@/components/ui/AppImage';
import { distributeAvailabilityByRoomType, getRoomAvailability } from '@/lib/roomAvailability';
import {
  getStudentSessionAccount,
  type StudentAuthAccount,
} from '@/lib/studentAuthClient';
import {
  ArrowRight,
  BadgeCheck,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutGrid,
  List,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Shield,
  Star,
  ThumbsUp,
  Wifi,
  Wind,
  X,
  Zap,
} from 'lucide-react';

const ALL_SCHOOLS_FILTER = 'All';
const SEARCH_DEBOUNCE_MS = 300;
const INITIAL_VISIBLE_HOSTELS = 6;
const HOSTELS_BATCH_SIZE = 6;
const HOSTELS_AUTO_REFRESH_MS = 10000;

function formatContactNumber(value: string, fallback: string): string {
  const normalized = value.trim();
  return normalized || fallback;
}

function toWhatsAppHref(value: string): string {
  const digitsOnly = value.replace(/[^\d]/g, '');
  return digitsOnly ? `https://wa.me/${digitsOnly}` : '#';
}

function parseCurrencyAmount(value: string): number | null {
  const normalized = value.replace(/,/g, '').match(/(\d+(\.\d+)?)/);
  if (!normalized || !normalized[1]) {
    return null;
  }
  const amount = Number.parseFloat(normalized[1]);
  return Number.isFinite(amount) ? Math.round(amount) : null;
}

function formatCurrencyAmount(amount: number): string {
  return `GHS ${amount.toLocaleString()}`;
}

function buildAgentProfileHref(agentId: string): string {
  return `/agents/${encodeURIComponent(agentId)}`;
}

const schoolColorByName: Record<string, string> = {
  'UG Legon': 'bg-blue-100 text-blue-700',
  KNUST: 'bg-emerald-100 text-emerald-700',
  UDS: 'bg-orange-100 text-orange-700',
  UHAS: 'bg-pink-100 text-pink-700',
  UPSA: 'bg-violet-100 text-violet-700',
  UCC: 'bg-cyan-100 text-cyan-700',
};

function schoolBadgeClasses(school: string): string {
  return schoolColorByName[school] ?? 'bg-slate-100 text-slate-700';
}

type HostelListing = {
  id: string;
  name: string;
  school: string;
  location: string;
  distance: string;
  price: string;
  period: string;
  rating: number;
  reviewCount: number;
  roomTypes: string[];
  amenities: string[];
  rules?: string[];
  roomDetails?: {
    id: string;
    type: string;
    price: string;
    period?: string;
    totalRooms: number;
    amenities: string[];
    photos: string[];
  }[];
  available: number;
  totalRooms: number;
  verified: boolean;
  agentId: string;
  agentName: string;
  agentAvatar?: string;
  agentPhone: string;
  agentWhatsApp: string;
  image: string;
  photos?: string[];
  imageAlt: string;
  tag: string | null;
  tagColor: string;
  contactLocked?: boolean;
  topReview?: {
    id: string;
    comment: string;
    authorName: string;
    likeCount: number;
  } | null;
};

type HostelsApiResponse = {
  data?: HostelListing[];
};

const amenityIcons: Record<string, React.ReactNode> = {
  WiFi: <Wifi size={12} />,
  Generator: <Zap size={12} />,
  'A/C': <Wind size={12} />,
  Security: <Shield size={12} />,
};

interface FeaturedHostelsProps {
  sectionId?: string;
  schoolFilter: string;
  schoolFilters: string[];
  searchQuery: string;
  onSchoolFilterChange: (filter: string) => void;
}

type HostelsViewMode = 'cards' | 'list';
type StudentBookingRecord = {
  id: string;
  listingName: string;
  roomType: string;
  requestedRooms: number;
  totalAmount: number | null;
  status: 'pending' | 'accepted' | 'released' | 'rejected' | 'cancelled';
  createdAt: string;
  updatedAt: string;
};

type StudentAccessRequest = {
  id: string;
  viewerKey: string;
  accessCode?: string;
  actorType: 'guest' | 'student';
  studentEmail?: string;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  planId: 'guest_7day' | 'member_annual';
  planLabel: string;
  durationDays: number;
  amount: number;
  status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  studentTransactionId?: string;
  studentTransactionProofImageUrl?: string;
  reviewNote?: string;
  submittedAt: string;
  updatedAt: string;
};

type StudentAccessUnlock = {
  id: string;
  scope: 'global' | 'listing';
  endsAt: string | null;
  updatedAt: string;
};

type ReviewItem = {
  id: string;
  targetType: 'hostel' | 'agent';
  targetId: string;
  rating: number;
  comment: string;
  authorName: string;
  authorRole: 'student' | 'agent' | 'guest';
  likeCount: number;
  likedByMe?: boolean;
  createdAt: string;
  updatedAt: string;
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

function getStoredGuestAccessCode(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  const value = window.localStorage.getItem('ajix_guest_access_code_v1');
  return value?.trim().toLowerCase() || '';
}

function saveGuestAccessCode(code: string) {
  if (typeof window === 'undefined') {
    return;
  }
  const normalized = code.trim().toLowerCase();
  if (!normalized) {
    window.localStorage.removeItem('ajix_guest_access_code_v1');
    return;
  }
  window.localStorage.setItem('ajix_guest_access_code_v1', normalized);
}

export default function FeaturedHostels({
  sectionId,
  schoolFilter,
  schoolFilters,
  searchQuery,
  onSchoolFilterChange,
}: FeaturedHostelsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [savedHostels, setSavedHostels] = useState<string[]>([]);
  const [contactOpen, setContactOpen] = useState<string | null>(null);
  const [hostels, setHostels] = useState<HostelListing[]>([]);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_HOSTELS);
  const [selectedHostel, setSelectedHostel] = useState<HostelListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [queryOpenedHostelId, setQueryOpenedHostelId] = useState<string | null>(null);
  const [selectedReviewsHostel, setSelectedReviewsHostel] = useState<HostelListing | null>(null);
  const [viewMode, setViewMode] = useState<HostelsViewMode>('cards');
  const [studentSession, setStudentSession] = useState<StudentAuthAccount | null>(null);
  const [studentBookings, setStudentBookings] = useState<StudentBookingRecord[]>([]);
  const [unlockingHostelId, setUnlockingHostelId] = useState<string | null>(null);
  const [unlockMessageByHostel, setUnlockMessageByHostel] = useState<Record<string, string>>({});
  const [unlockTargetHostelId, setUnlockTargetHostelId] = useState<string | null>(null);
  const [accessPlanId, setAccessPlanId] = useState<'guest_7day' | 'member_annual'>('guest_7day');
  const [accessSubmitting, setAccessSubmitting] = useState(false);
  const [accessStatusLoading, setAccessStatusLoading] = useState(false);
  const [accessFeedback, setAccessFeedback] = useState<string | null>(null);
  const [accessRequests, setAccessRequests] = useState<StudentAccessRequest[]>([]);
  const [accessUnlocks, setAccessUnlocks] = useState<StudentAccessUnlock[]>([]);
  const [guestUnlockName, setGuestUnlockName] = useState('');
  const [guestUnlockPhone, setGuestUnlockPhone] = useState('');
  const [guestUnlockEmail, setGuestUnlockEmail] = useState('');
  const [guestAccessCodeInput, setGuestAccessCodeInput] = useState('');
  const [guestAccessCode, setGuestAccessCode] = useState('');
  const [transactionRequestId, setTransactionRequestId] = useState<string | null>(null);
  const [transactionIdDraft, setTransactionIdDraft] = useState('');
  const [transactionProofDraft, setTransactionProofDraft] = useState('');
  const suppressQueryDrivenOpenRef = useRef(false);

  const openHostelIdFromQuery = searchParams.get('openHostel');
  const studentView = searchParams.get('studentView')?.trim() || '';

  const syncOpenHostelQuery = (hostelId: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (hostelId) {
      params.set('openHostel', hostelId);
    } else {
      params.delete('openHostel');
    }
    const nextQuery = params.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  };

  const openHostelDetails = (hostel: HostelListing) => {
    setSelectedHostel(hostel);
    setQueryOpenedHostelId(hostel.id);
    syncOpenHostelQuery(hostel.id);
  };

  const closeHostelDetails = () => {
    suppressQueryDrivenOpenRef.current = true;
    setSelectedHostel(null);
    setQueryOpenedHostelId(null);
    syncOpenHostelQuery(null);
  };

  useEffect(() => {
    const loadStudentBookings = async () => {
      try {
        const response = await fetch('/api/bookings/student', {
          method: 'GET',
          cache: 'no-store',
        });
        if (!response.ok) {
          setStudentBookings([]);
          return;
        }
        const payload = (await response.json()) as {
          ok?: boolean;
          data?: { bookings?: StudentBookingRecord[] };
        };
        if (!payload.ok || !Array.isArray(payload.data?.bookings)) {
          setStudentBookings([]);
          return;
        }
        setStudentBookings(payload.data.bookings);
      } catch {
        setStudentBookings([]);
      }
    };

    const loadStudentSession = async () => {
      const session = await getStudentSessionAccount();
      setStudentSession(session);
      if (session?.favoriteHostelIds && session.favoriteHostelIds.length > 0) {
        setSavedHostels(session.favoriteHostelIds);
      }
      if (session) {
        await loadStudentBookings();
      } else {
        setStudentBookings([]);
      }
    };
    void loadStudentSession();

    const onAuthRefresh = () => {
      void loadStudentSession();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'ajix_student_auth_refresh') {
        void loadStudentSession();
      }
    };
    window.addEventListener('ajix_student_auth_refresh', onAuthRefresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('ajix_student_auth_refresh', onAuthRefresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (!studentSession) {
      return;
    }
    const syncFavorites = async () => {
      try {
        const response = await fetch('/api/students/favorites', {
          method: 'GET',
          cache: 'no-store',
        });
        if (!response.ok) {
          return;
        }
        const payload = (await response.json()) as {
          ok?: boolean;
          data?: { favorites?: string[] };
        };
        if (!payload.ok || !Array.isArray(payload.data?.favorites)) {
          return;
        }
        setSavedHostels(payload.data.favorites);
      } catch {
        // ignore temporary sync errors
      }
    };
    void syncFavorites();
  }, [studentSession?.email]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [searchQuery]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setRefreshToken((prev) => prev + 1);
    }, HOSTELS_AUTO_REFRESH_MS);

    const onFocus = () => {
      setRefreshToken((prev) => prev + 1);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'ajix_data_refresh') {
        setRefreshToken((prev) => prev + 1);
      }
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHostels() {
      try {
        setLoading(true);
        setLoadError(null);

        const params = new URLSearchParams();
        params.set('school', schoolFilter || ALL_SCHOOLS_FILTER);
        params.set('sort', 'rating');

        if (debouncedQuery) {
          params.set('q', debouncedQuery);
        }

        const response = await fetch(`/api/hostels?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
          headers: {
            'x-ajix-client-key': getReviewClientKey(),
          },
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch hostels: ${response.status}`);
        }

        const payload = (await response.json()) as HostelsApiResponse;
        const nextHostels = Array.isArray(payload.data) ? payload.data : [];
        setHostels(nextHostels);
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') {
          return;
        }
        setLoadError('Unable to load hostels right now.');
      } finally {
        setLoading(false);
      }
    }

    loadHostels();

    return () => {
      controller.abort();
    };
  }, [schoolFilter, debouncedQuery, refreshToken]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_HOSTELS);
    setViewMode('cards');
    setContactOpen(null);
  }, [schoolFilter, debouncedQuery]);

  useEffect(() => {
    if (!selectedHostel) {
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeHostelDetails();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [pathname, router, searchParams, selectedHostel]);

  useEffect(() => {
    if (suppressQueryDrivenOpenRef.current) {
      if (!openHostelIdFromQuery) {
        suppressQueryDrivenOpenRef.current = false;
      }
      return;
    }

    if (!openHostelIdFromQuery) {
      return;
    }

    if (queryOpenedHostelId === openHostelIdFromQuery) {
      return;
    }

    const matchedHostel = hostels.find((hostel) => hostel.id === openHostelIdFromQuery);
    if (!matchedHostel) {
      return;
    }

    setSelectedHostel(matchedHostel);
    setQueryOpenedHostelId(openHostelIdFromQuery);
  }, [openHostelIdFromQuery, queryOpenedHostelId, hostels]);

  const filters = useMemo(() => {
    const merged = new Set([ALL_SCHOOLS_FILTER, ...schoolFilters]);
    if (schoolFilter) {
      merged.add(schoolFilter);
    }

    return Array.from(merged);
  }, [schoolFilter, schoolFilters]);

  const visibleHostels = useMemo(() => {
    if (studentView === 'saved' && studentSession) {
      return hostels.filter((hostel) => savedHostels.includes(hostel.id));
    }
    return hostels;
  }, [hostels, savedHostels, studentSession, studentView]);

  useEffect(() => {
    if (visibleHostels.length <= 0) {
      setVisibleCount(INITIAL_VISIBLE_HOSTELS);
      return;
    }

    setVisibleCount((previous) =>
      previous < INITIAL_VISIBLE_HOSTELS
        ? Math.min(INITIAL_VISIBLE_HOSTELS, visibleHostels.length)
        : Math.min(previous, visibleHostels.length)
    );
  }, [visibleHostels.length]);

  const toggleSave = async (id: string) => {
    if (!studentSession) {
      setSavedHostels((prev) =>
        prev.includes(id) ? prev.filter((savedId) => savedId !== id) : [...prev, id]
      );
      return;
    }

    try {
      const response = await fetch('/api/students/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostelId: id }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        data?: { favorites?: string[] };
      } | null;
      if (!response.ok || !payload?.ok || !Array.isArray(payload.data?.favorites)) {
        return;
      }
      setSavedHostels(payload.data.favorites);
    } catch {
      // ignore temporary save error
    }
  };

  const latestAccessRequest = useMemo(
    () =>
      [...accessRequests].sort(
        (a, b) =>
          new Date(b.updatedAt || b.submittedAt).getTime() -
          new Date(a.updatedAt || a.submittedAt).getTime()
      )[0] || null,
    [accessRequests]
  );

  const hasActiveGlobalUnlock = useMemo(() => {
    const now = Date.now();
    return accessUnlocks.some((unlock) => {
      if (unlock.scope !== 'global') {
        return false;
      }
      if (!unlock.endsAt) {
        return true;
      }
      const endsMs = new Date(unlock.endsAt).getTime();
      return Number.isFinite(endsMs) && endsMs > now;
    });
  }, [accessUnlocks]);

  const loadStudentAccessStatus = async (clientKeyOverride?: string) => {
    try {
      setAccessStatusLoading(true);
      const clientKey = clientKeyOverride || guestAccessCode || getReviewClientKey();
      const response = await fetch(
        `/api/students/access?clientKey=${encodeURIComponent(clientKey)}`,
        { cache: 'no-store' }
      );
      const payload = (await response.json().catch(() => null)) as
        | {
            ok?: boolean;
            data?: { requests?: StudentAccessRequest[]; unlocks?: StudentAccessUnlock[] };
          }
        | null;
      if (!response.ok || !payload?.ok) {
        return;
      }
      const requests = Array.isArray(payload.data?.requests) ? payload.data.requests : [];
      const unlocks = Array.isArray(payload.data?.unlocks) ? payload.data.unlocks : [];
      setAccessRequests(requests);
      setAccessUnlocks(unlocks);
      const newestCode = requests.find((request) => request.accessCode)?.accessCode;
      if (newestCode) {
        saveGuestAccessCode(newestCode);
        setGuestAccessCode(newestCode);
        setGuestAccessCodeInput(newestCode);
      }
    } finally {
      setAccessStatusLoading(false);
    }
  };

  useEffect(() => {
    const storedCode = getStoredGuestAccessCode();
    if (storedCode) {
      setGuestAccessCode(storedCode);
      setGuestAccessCodeInput(storedCode);
    }
    void loadStudentAccessStatus(storedCode || undefined);
  }, [studentSession?.email]);

  const canLoadMore = visibleCount < visibleHostels.length;
  const hasExpandedCards = visibleCount > INITIAL_VISIBLE_HOSTELS;
  const handleUnlockContact = async (hostelId: string) => {
    setUnlockTargetHostelId(hostelId);
    setUnlockMessageByHostel((previous) => ({
      ...previous,
      [hostelId]: '',
    }));
    setAccessFeedback(null);
    await loadStudentAccessStatus();
  };

  const handleSubmitAccessRequest = async () => {
    if (!unlockTargetHostelId) {
      return;
    }
    if (!studentSession && !guestUnlockPhone.trim()) {
      setAccessFeedback('Enter your phone number so we can track your request.');
      return;
    }
    setAccessSubmitting(true);
    try {
      const selectedPlan =
        accessPlanId === 'guest_7day'
          ? { planLabel: 'Guest Access (7 Days)', amount: 20, durationDays: 7 }
          : { planLabel: 'Member Annual', amount: 100, durationDays: 365 };
      const response = await fetch('/api/students/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request',
          planId: accessPlanId,
          planLabel: selectedPlan.planLabel,
          amount: selectedPlan.amount,
          durationDays: selectedPlan.durationDays,
          clientKey: guestAccessCode || getReviewClientKey(),
          guestName: studentSession ? undefined : guestUnlockName.trim(),
          guestPhone: studentSession ? undefined : guestUnlockPhone.trim(),
          guestEmail: studentSession ? undefined : guestUnlockEmail.trim(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; data?: { request?: StudentAccessRequest } }
        | null;
      if (!response.ok || !payload?.ok) {
        setAccessFeedback(payload?.error || 'Unable to submit unlock request right now.');
        return;
      }
      const returnedRequest = payload.data?.request;
      if (returnedRequest?.accessCode) {
        saveGuestAccessCode(returnedRequest.accessCode);
        setGuestAccessCode(returnedRequest.accessCode);
        setGuestAccessCodeInput(returnedRequest.accessCode);
      }
      setAccessFeedback('Request sent successfully. You will receive a response shortly.');
      await loadStudentAccessStatus(returnedRequest?.accessCode || guestAccessCode || undefined);
    } catch {
      setAccessFeedback('Unable to submit unlock request right now.');
    } finally {
      setAccessSubmitting(false);
    }
  };

  

  const transactionProofInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleTransactionProofFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      return;
    }
    if (!selectedFile.type.startsWith('image/')) {
      setAccessFeedback('Selected file is not an image.');
      return;
    }
    if (selectedFile.size > 6 * 1024 * 1024) {
      setAccessFeedback('Screenshot is too large. Use an image smaller than 6MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setTransactionProofDraft(typeof reader.result === 'string' ? reader.result : '');
      setAccessFeedback(null);
    };
    reader.readAsDataURL(selectedFile);
  };

    const clearTransactionProof = () => {
      setTransactionProofDraft('');
      setAccessFeedback(null);
      if (transactionProofInputRef.current) {
        transactionProofInputRef.current.value = '';
      }
    };

  const handleSubmitTransaction = async () => {
    if (!transactionRequestId || !transactionIdDraft.trim() || !transactionProofDraft.trim()) {
      setAccessFeedback('Enter transaction ID and paste screenshot before confirming.');
      return;
    }
    setAccessSubmitting(true);
    try {
      const uploadedProof = transactionProofDraft;
      const response = await fetch('/api/students/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submitTransaction',
          requestId: transactionRequestId,
          transactionId: transactionIdDraft.trim(),
          proofImageUrl: uploadedProof,
          clientKey: getReviewClientKey(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (!response.ok || !payload?.ok) {
        setAccessFeedback(payload?.error || 'Unable to send transaction details.');
        return;
      }
      setAccessFeedback('Your transaction details have been sent successfully.');
      setTransactionRequestId(null);
      setTransactionIdDraft('');
      setTransactionProofDraft('');
      await loadStudentAccessStatus();
    } catch {
      setAccessFeedback('Unable to send transaction details.');
    } finally {
      setAccessSubmitting(false);
    }
  };

  useEffect(() => {
    if (!hasActiveGlobalUnlock || !unlockTargetHostelId) {
      return;
    }
    setUnlockMessageByHostel((previous) => ({
      ...previous,
      [unlockTargetHostelId]: 'Full content unlocked successfully.',
    }));
    setUnlockTargetHostelId(null);
    setRefreshToken((prev) => prev + 1);
  }, [hasActiveGlobalUnlock, unlockTargetHostelId]);

  const closeUnlockModal = () => {
    setUnlockTargetHostelId(null);
    setAccessFeedback(null);
    setTransactionRequestId(null);
    setTransactionIdDraft('');
    setTransactionProofDraft('');
  };
  const handleLoadMore = () => {
    setVisibleCount((previous) => Math.min(previous + HOSTELS_BATCH_SIZE, visibleHostels.length));
  };
  const handleCollapseCards = () => {
    setVisibleCount(Math.min(INITIAL_VISIBLE_HOSTELS, visibleHostels.length));
  };

  return (
    <section id={sectionId} className="py-16 bg-white">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <div className="inline-flex items-center gap-2 bg-amber-100 text-amber-700 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider mb-3">
              Featured Listings
            </div>
            <h2 className="font-display text-3xl lg:text-4xl font-black text-slate-900">
              Top-Rated Hostels Right Now
            </h2>
            <p className="text-slate-500 mt-2 text-base font-body">
              Handpicked based on student reviews and availability
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onSchoolFilterChange(ALL_SCHOOLS_FILTER);
              setViewMode('list');
            }}
            className="hidden sm:flex items-center gap-2 text-sm font-semibold text-violet-700 hover:text-violet-900 transition-colors flex-shrink-0"
          >
            View all listings <ArrowRight size={16} />
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 mb-8 scrollbar-hide">
          {filters.map((filterName) => (
            <button
              type="button"
              key={`filter-${filterName}`}
              onClick={() => onSchoolFilterChange(filterName)}
              className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition-all duration-150 ${
                schoolFilter === filterName
                  ? 'gradient-primary text-white shadow-md'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {filterName}
            </button>
          ))}
        </div>

        {studentSession ? (
          <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              Signed in as <span className="font-semibold text-slate-800">{studentSession.fullName}</span>.
              Saved: {savedHostels.length} | Bookings: {studentBookings.length}
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/homepage?studentView=saved#featured-hostels"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  studentView === 'saved'
                    ? 'bg-violet-100 text-violet-700 border-violet-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Saved Hostels
              </Link>
              <Link
                href="/homepage?studentView=bookings#featured-hostels"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  studentView === 'bookings'
                    ? 'bg-violet-100 text-violet-700 border-violet-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                My Bookings
              </Link>
              <Link
                href="/homepage#featured-hostels"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              >
                All Hostels
              </Link>
            </div>
          </div>
        ) : null}

        {studentSession && studentView === 'bookings' ? (
          <div className="mb-5 rounded-xl border border-slate-200 bg-white p-3">
            <h3 className="text-sm font-semibold text-slate-800 mb-2">My Booking Timeline</h3>
            {studentBookings.length === 0 ? (
              <p className="text-xs text-slate-500">No booking requests yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {studentBookings.slice(0, 10).map((booking) => (
                  <div
                    key={`timeline-${booking.id}`}
                    className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">{booking.listingName}</p>
                        <p className="text-[11px] text-slate-500">
                          {booking.roomType} | {booking.requestedRooms} room
                          {booking.requestedRooms === 1 ? '' : 's'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Last updated: {new Date(booking.updatedAt).toLocaleString('en-GB')}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          booking.status === 'released'
                            ? 'bg-emerald-100 text-emerald-700'
                            : booking.status === 'accepted'
                              ? 'bg-blue-100 text-blue-700'
                              : booking.status === 'pending'
                                ? 'bg-amber-100 text-amber-700'
                                : booking.status === 'cancelled'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {loading && visibleHostels.length > 0 && (
          <div className="mb-4 text-xs font-semibold text-violet-700">Updating listings...</div>
        )}

        {loadError && visibleHostels.length === 0 ? (
          <div className="border border-red-200 rounded-2xl bg-red-50 p-8 text-center">
            <h3 className="font-display text-2xl font-black text-red-900">
              Could not load hostels
            </h3>
            <p className="text-red-700 mt-2 text-sm max-w-md mx-auto">{loadError}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRefreshToken((prev) => prev + 1)}
                className="btn-primary px-5 py-2.5 text-sm"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => onSchoolFilterChange(ALL_SCHOOLS_FILTER)}
                className="px-5 py-2.5 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                Reset filters
              </button>
            </div>
          </div>
        ) : loading && visibleHostels.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={`hostel-skeleton-${index}`}
                className="h-80 rounded-2xl border border-slate-100 bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : visibleHostels.length === 0 ? (
          <div className="border border-slate-200 rounded-2xl bg-slate-50 p-8 text-center">
            <h3 className="font-display text-2xl font-black text-slate-900">
              {studentView === 'saved' && studentSession
                ? 'No saved hostels yet'
                : 'No hostels match this search'}
            </h3>
            <p className="text-slate-500 mt-2 text-sm max-w-md mx-auto">
              {studentView === 'saved' && studentSession
                ? 'Save hostels with the heart icon to see them here anytime.'
                : 'Try a different keyword or reset filters to explore more listings.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onSchoolFilterChange(ALL_SCHOOLS_FILTER)}
                className="btn-primary px-5 py-2.5 text-sm"
              >
                {studentView === 'saved' && studentSession ? 'Browse hostels' : 'Show all schools'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {loadError && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                {loadError}
              </div>
            )}
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="text-xs font-semibold text-slate-500">
                Showing{' '}
                {viewMode === 'list'
                  ? visibleHostels.length
                  : Math.min(visibleCount, visibleHostels.length)}{' '}
                of {visibleHostels.length}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    viewMode === 'cards'
                      ? 'bg-violet-100 text-violet-700 border-violet-200'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <LayoutGrid size={13} /> Cards
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSchoolFilterChange(ALL_SCHOOLS_FILTER);
                    setViewMode('list');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    viewMode === 'list'
                      ? 'bg-violet-100 text-violet-700 border-violet-200'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <List size={13} /> List
                </button>
              </div>
            </div>

            {viewMode === 'list' ? (
              <div className="rounded-2xl border border-slate-100 overflow-hidden bg-white">
                {visibleHostels.map((hostel) => (
                  <HostelListRow
                    key={hostel.id}
                    hostel={hostel}
                    onViewDetails={() => openHostelDetails(hostel)}
                    onOpenReviews={() => setSelectedReviewsHostel(hostel)}
                    onContactToggle={() =>
                      setContactOpen(contactOpen === hostel.id ? null : hostel.id)
                    }
                    contactOpen={contactOpen === hostel.id}
                    onUnlockContact={() => void handleUnlockContact(hostel.id)}
                    unlocking={unlockingHostelId === hostel.id}
                    unlockMessage={unlockMessageByHostel[hostel.id] || ''}
                  />
                ))}
                <div className="border-t border-slate-100 p-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('cards');
                      handleCollapseCards();
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Close list
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-3 gap-6">
                  {visibleHostels.slice(0, visibleCount).map((hostel, index) => (
                    <HostelCard
                      key={hostel.id}
                      hostel={hostel}
                      saved={savedHostels.includes(hostel.id)}
                      onSave={() => toggleSave(hostel.id)}
                      onViewDetails={() => openHostelDetails(hostel)}
                      onOpenReviews={() => setSelectedReviewsHostel(hostel)}
                      contactOpen={contactOpen === hostel.id}
                      onContactToggle={() =>
                        setContactOpen(contactOpen === hostel.id ? null : hostel.id)
                      }
                      onUnlockContact={() => void handleUnlockContact(hostel.id)}
                      unlocking={unlockingHostelId === hostel.id}
                      unlockMessage={unlockMessageByHostel[hostel.id] || ''}
                      imagePriority={index < 1}
                    />
                  ))}
                </div>
                {(canLoadMore || hasExpandedCards) && (
                  <div className="mt-6 flex justify-center gap-3">
                    {canLoadMore && (
                      <button
                        type="button"
                        onClick={handleLoadMore}
                        className="px-5 py-2.5 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Load more hostels
                      </button>
                    )}
                    {hasExpandedCards && (
                      <button
                        type="button"
                        onClick={handleCollapseCards}
                        className="px-5 py-2.5 text-sm font-semibold rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                      >
                        Close
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}

        <HostelDetailsModal
          hostel={selectedHostel}
          onClose={closeHostelDetails}
          studentSession={studentSession}
          onUnlockContact={handleUnlockContact}
          unlockingHostelId={unlockingHostelId}
          unlockMessage={selectedHostel ? unlockMessageByHostel[selectedHostel.id] || '' : ''}
        />
        <HostelReviewsModal
          hostel={selectedReviewsHostel}
          onClose={() => setSelectedReviewsHostel(null)}
        />
        {unlockTargetHostelId ? (
          <div
            className="fixed inset-0 z-[79] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
            onClick={closeUnlockModal}
            role="dialog"
            aria-modal="true"
            aria-label="Unlock full content"
          >
            <div
              className="w-full max-w-2xl rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h4 className="font-display text-lg font-black text-slate-900">Unlock Full Content</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Reveal hostel name, agent name and full contact access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeUnlockModal}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                >
                  Close
                </button>
              </div>
              <div className="px-5 py-4 space-y-4 max-h-[76vh] overflow-y-auto">
                {(!latestAccessRequest || latestAccessRequest.status === 'rejected') ? (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setAccessPlanId('guest_7day')}
                        className={`rounded-xl border p-3 text-left ${
                          accessPlanId === 'guest_7day'
                            ? 'border-amber-300 bg-amber-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-sm font-bold text-slate-900">Guest Access (7 Days)</p>
                        <p className="text-xs text-slate-500 mt-0.5">GHS 20</p>
                        <ul className="mt-2 space-y-1 text-xs text-slate-700">
                          <li>Unlock all hostel names</li>
                          <li>Unlock all agent names</li>
                          <li>Unlock all agent contacts</li>
                        </ul>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccessPlanId('member_annual')}
                        className={`rounded-xl border p-3 text-left ${
                          accessPlanId === 'member_annual'
                            ? 'border-violet-300 bg-violet-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-sm font-bold text-slate-900">Member Annual</p>
                        <p className="text-xs text-slate-500 mt-0.5">GHS 100</p>
                        <ul className="mt-2 space-y-1 text-xs text-slate-700">
                          <li>All Guest Access benefits</li>
                          <li>Periodic agent rating updates</li>
                          <li>Choice-hostel notifications</li>
                          <li>Periodic promotion announcements</li>
                        </ul>
                        {!studentSession ? (
                          <p className="mt-2 text-[11px] font-semibold text-violet-700">
                            Nice choice: sign in as member to enjoy annual benefits better.
                          </p>
                        ) : null}
                      </button>
                    </div>

                    {!studentSession ? (
                      <>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <p className="text-xs font-semibold text-slate-700">Guest details</p>
                          <input
                            value={guestUnlockName}
                            onChange={(event) => setGuestUnlockName(event.target.value)}
                            placeholder="Your name (optional)"
                            className="input-field text-xs"
                          />
                          <input
                            value={guestUnlockPhone}
                            onChange={(event) => setGuestUnlockPhone(event.target.value)}
                            placeholder="Phone number (required)"
                            className="input-field text-xs"
                          />
                          <input
                            value={guestUnlockEmail}
                            onChange={(event) => setGuestUnlockEmail(event.target.value)}
                            placeholder="Email (optional)"
                            className="input-field text-xs"
                          />
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <p className="text-xs font-semibold text-slate-700">Existing guest access code</p>
                          <input
                            value={guestAccessCodeInput}
                            onChange={(event) => setGuestAccessCodeInput(event.target.value)}
                            placeholder="Enter access code from another device"
                            className="input-field text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const normalized = guestAccessCodeInput.trim().toLowerCase();
                              if (normalized) {
                                saveGuestAccessCode(normalized);
                                setGuestAccessCode(normalized);
                                void loadStudentAccessStatus(normalized);
                                setAccessFeedback('Guest code applied. Checking access status...');
                              }
                            }}
                            className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                          >
                            Use code
                          </button>
                        </div>
                      </>
                    ) : null}
                  </>
                ) : null}

                {latestAccessRequest ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                    <p className="text-xs font-bold text-slate-700">Latest request status</p>
                    <p className="text-xs text-slate-700">
                      {latestAccessRequest.planLabel} | {latestAccessRequest.status}
                    </p>
                    {latestAccessRequest.status === 'accepted' ? (
                      <div className="space-y-1">
                        {latestAccessRequest.adminPaymentPhone ? (
                          <p className="text-xs text-slate-600">
                            Transfer number:{' '}
                            <span className="font-semibold">{latestAccessRequest.adminPaymentPhone}</span>
                          </p>
                        ) : null}
                        {latestAccessRequest.adminPaymentInstructions ? (
                          <p className="text-xs text-slate-600">{latestAccessRequest.adminPaymentInstructions}</p>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setTransactionRequestId(latestAccessRequest.id)}
                          className="inline-flex items-center px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700"
                        >
                          Complete transaction
                        </button>
                      </div>
                    ) : null}
                    {latestAccessRequest.accessCode ? (
                      <p className="text-xs text-slate-700">
                        Guest access code:{' '}
                        <span className="font-semibold">{latestAccessRequest.accessCode}</span>
                        {latestAccessRequest.status !== 'activated' ? (
                          <span className="text-slate-500"> (valid after activation)</span>
                        ) : null}
                      </p>
                    ) : null}
                    {latestAccessRequest.status === 'activated' ? (
                      <p className="text-xs font-semibold text-emerald-700">
                        Access activated. Full content is now unlocked.
                      </p>
                    ) : null}
                    {latestAccessRequest.status === 'rejected' && latestAccessRequest.reviewNote ? (
                      <p className="text-xs text-rose-700">Reason: {latestAccessRequest.reviewNote}</p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void loadStudentAccessStatus()}
                    className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {accessStatusLoading ? 'Checking...' : 'Check status'}
                  </button>
                  {latestAccessRequest && latestAccessRequest.status !== 'rejected' ? (
                    <div className="px-3 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700">
                      Request sent
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSubmitAccessRequest()}
                      disabled={accessSubmitting}
                      className="px-3 py-2 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 disabled:opacity-60"
                    >
                      {accessSubmitting ? 'Sending...' : 'Request access'}
                    </button>
                  )}
                </div>

                {accessFeedback ? (
                  <p className="text-xs text-slate-600">{accessFeedback}</p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
        {transactionRequestId ? (
          <div
            className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
            onClick={() => {
              if (accessSubmitting) {
                return;
              }
              setTransactionRequestId(null);
            }}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-100">
                <h6 className="text-sm font-bold text-slate-900">Complete Transaction</h6>
              </div>
              <div className="px-4 py-4 space-y-2.5">
                <input
                  value={transactionIdDraft}
                  onChange={(event) => setTransactionIdDraft(event.target.value)}
                  placeholder="Transaction ID"
                  className="input-field text-xs"
                />
                <div
                  onClick={() => transactionProofInputRef.current?.click()}
                  className="input-field text-xs mt-1 h-24 flex items-center justify-center text-slate-400 cursor-pointer"
                >
                  {transactionProofDraft ? (
                    <div className="relative w-full h-24">
                      <img
                        src={transactionProofDraft}
                        alt="Transaction proof"
                        className="w-full h-24 object-cover rounded-lg border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearTransactionProof();
                        }}
                        className="absolute top-1 right-1 w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600"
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
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTransactionRequestId(null)}
                    disabled={accessSubmitting}
                    className="py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSubmitTransaction()}
                    disabled={accessSubmitting}
                    className="py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 disabled:opacity-60"
                  >
                    {accessSubmitting ? 'Sending...' : 'Confirm transaction'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function HostelListRow({
  hostel,
  onViewDetails,
  onOpenReviews,
  onContactToggle,
  contactOpen,
  onUnlockContact,
  unlocking,
  unlockMessage,
}: {
  hostel: HostelListing;
  onViewDetails: () => void;
  onOpenReviews: () => void;
  onContactToggle: () => void;
  contactOpen: boolean;
  onUnlockContact: () => void;
  unlocking: boolean;
  unlockMessage: string;
}) {
  const callNumber = formatContactNumber(hostel.agentPhone, 'No phone');
  const whatsappNumber = formatContactNumber(hostel.agentWhatsApp, callNumber);
  const whatsappHref = toWhatsAppHref(whatsappNumber);
  const availability = getRoomAvailability(hostel.available, hostel.totalRooms);

  return (
    <article className="border-b last:border-b-0 border-slate-100 p-3 sm:p-4 hover:bg-slate-50/60 transition-colors">
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onViewDetails}
          className="relative w-20 h-16 sm:w-24 sm:h-16 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0"
          aria-label={`View ${hostel.name}`}
        >
          <AppImage
            src={hostel.image}
            alt={hostel.imageAlt}
            fill
            className="object-cover"
            sizes="96px"
          />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onViewDetails}
              className={`font-display text-sm sm:text-base font-bold text-slate-900 hover:text-violet-700 truncate ${
                hostel.contactLocked ? 'blur-sm' : ''
              }`}
            >
              {hostel.name}
            </button>
            {hostel.contactLocked ? (
              <button
                type="button"
                onClick={onUnlockContact}
                className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold hover:bg-amber-600"
              >
                Unlock full content
              </button>
            ) : null}
            {hostel.verified && <BadgeCheck size={14} className="text-violet-600" />}
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${schoolBadgeClasses(hostel.school)}`}>
              {hostel.school}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {hostel.location} - {hostel.distance}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-900">
              {hostel.price} <span className="text-slate-400 font-medium">{hostel.period}</span>
            </span>
            <span className="text-slate-600">
              Left: {availability.availableRooms} | Booked: {availability.bookedRooms}
            </span>
            <button
              type="button"
              onClick={onOpenReviews}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-violet-700"
            >
              <Star size={12} className="fill-amber-400 text-amber-400" />
              {hostel.rating} ({hostel.reviewCount})
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-2 justify-start">
          <button
            type="button"
            onClick={onViewDetails}
            className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            View
          </button>
          <button
            type="button"
            onClick={onContactToggle}
            className="px-3 py-2 rounded-xl text-xs font-semibold gradient-primary text-white hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            Contact
          </button>
        </div>
      </div>

      {contactOpen && (
        <div className="mt-3 p-3 bg-violet-50 rounded-xl border border-violet-100">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className={`text-xs font-semibold text-slate-700 ${hostel.contactLocked ? 'blur-sm' : ''}`}>
              {hostel.agentName}
            </div>
            {!hostel.contactLocked ? (
              <Link
                href={buildAgentProfileHref(hostel.agentId)}
                className="text-xs font-semibold text-violet-700 hover:text-violet-900"
              >
                Agent Profile
              </Link>
            ) : null}
          </div>
          {hostel.contactLocked ? (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-600">
                Full content is locked. Unlock to reveal hostel name, agent name and contact.
              </p>
              <button
                type="button"
                onClick={onUnlockContact}
                disabled={unlocking}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors disabled:opacity-60"
              >
                {unlocking ? 'Opening...' : 'Unlock full content'}
              </button>
              {unlockMessage ? <p className="text-[11px] text-slate-500">{unlockMessage}</p> : null}
            </div>
          ) : (
            <div className="flex gap-2">
              <a
                href={`tel:${callNumber}`}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 transition-colors"
              >
                <Phone size={12} /> {callNumber}
              </a>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors"
              >
                <MessageCircle size={12} /> {whatsappNumber}
              </a>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function HostelCard({
  hostel,
  saved,
  onSave,
  onViewDetails,
  onOpenReviews,
  contactOpen,
  onContactToggle,
  onUnlockContact,
  unlocking,
  unlockMessage,
  imagePriority,
}: {
  hostel: HostelListing;
  saved: boolean;
  onSave: () => void;
  onViewDetails: () => void;
  onOpenReviews: () => void;
  contactOpen: boolean;
  onContactToggle: () => void;
  onUnlockContact: () => void;
  unlocking: boolean;
  unlockMessage: string;
  imagePriority: boolean;
}) {
  const callNumber = formatContactNumber(hostel.agentPhone, 'No phone');
  const whatsappNumber = formatContactNumber(hostel.agentWhatsApp, callNumber);
  const whatsappHref = toWhatsAppHref(whatsappNumber);
  const availability = getRoomAvailability(hostel.available, hostel.totalRooms);

  return (
    <div
      className="bg-white rounded-2xl border border-slate-100 overflow-hidden card-hover group shadow-sm cursor-pointer"
      onClick={onViewDetails}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onViewDetails();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`View details for ${hostel.name}`}
    >
      <div className="relative h-48 overflow-hidden bg-slate-100">
        <AppImage
          src={hostel.image}
          alt={hostel.imageAlt}
          fill
          priority={imagePriority}
          loading={imagePriority ? 'eager' : 'lazy'}
          className="object-cover transition-opacity duration-200 group-hover:opacity-95"
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSave();
          }}
          className="absolute top-3 right-3 w-8 h-8 bg-white/95 rounded-full flex items-center justify-center shadow-sm hover:bg-white transition-colors"
          aria-label="Save hostel"
        >
          <Heart size={15} className={saved ? 'fill-red-500 text-red-500' : 'text-slate-400'} />
        </button>

        <div
          className={`absolute bottom-3 left-3 rounded-full px-2.5 py-1 text-xs font-bold ${schoolBadgeClasses(
            hostel.school
          )}`}
        >
          {hostel.school}
        </div>

        {availability.availableRooms === 0 ? (
          <div className="absolute bottom-3 right-3 bg-red-500 text-white text-xs font-bold px-2.5 py-1 rounded-full">
            Fully Booked
          </div>
        ) : availability.availableRooms <= 5 ? (
          <div className="absolute bottom-3 right-3 bg-amber-500 text-white text-xs font-bold px-2.5 py-1 rounded-full">
            {availability.availableRooms} rooms left!
          </div>
        ) : (
          <div className="absolute bottom-3 right-3 bg-emerald-500 text-white text-xs font-bold px-2.5 py-1 rounded-full">
            {availability.availableRooms} available
          </div>
        )}
      </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className={`font-display text-base font-bold text-slate-900 truncate ${hostel.contactLocked ? 'blur-sm' : ''}`}>
              {hostel.name}
            </h3>
            {hostel.contactLocked ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onUnlockContact();
                }}
                className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold hover:bg-amber-600"
              >
                Unlock full content
              </button>
            ) : null}
            {hostel.verified && <BadgeCheck size={16} className="text-violet-600 flex-shrink-0" />}
          </div>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpenReviews();
            }}
            className="flex items-center gap-1 flex-shrink-0 hover:text-violet-700"
          >
            <Star size={13} className="fill-amber-400 text-amber-400" />
            <span className="text-sm font-bold text-slate-800">{hostel.rating}</span>
            <span className="text-xs text-slate-400">({hostel.reviewCount})</span>
          </button>
        </div>

        <div className="flex items-center gap-1 text-slate-500 text-xs mb-3">
          <MapPin size={12} className="flex-shrink-0" />
          <span>
            {hostel.location} - {hostel.distance}
          </span>
        </div>

        {hostel.topReview?.comment ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onViewDetails();
            }}
            className="w-full mb-3 text-left rounded-xl border border-violet-100 bg-violet-50 px-3 py-2 hover:bg-violet-100/70 transition-colors"
            title="Open reviews"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-violet-700">Top Review</span>
              <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                <ThumbsUp size={11} /> {hostel.topReview.likeCount}
              </span>
            </div>
            <p className="text-xs text-slate-700 mt-1 line-clamp-2">&quot;{hostel.topReview.comment}&quot;</p>
            <p className="text-[11px] text-slate-500 mt-1">- {hostel.topReview.authorName}</p>
          </button>
        ) : null}

        <div className="flex items-center gap-2 mb-3">
          <AgentAvatar
            name={hostel.agentName}
            avatar={hostel.agentAvatar}
            sizeClassName="w-6 h-6 text-[10px]"
          />
          {hostel.contactLocked ? (
            <span className="text-xs font-semibold text-slate-700 truncate blur-sm">{hostel.agentName}</span>
          ) : (
            <Link
              href={buildAgentProfileHref(hostel.agentId)}
              onClick={(event) => event.stopPropagation()}
              className="text-xs font-semibold text-slate-700 hover:text-violet-700 transition-colors underline decoration-transparent hover:decoration-violet-600 truncate"
            >
              {hostel.agentName}
            </Link>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {hostel.roomTypes.map((roomType) => (
            <span
              key={`${hostel.id}-rt-${roomType}`}
              className="text-xs font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md"
            >
              {roomType}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 mb-4">
          {hostel.amenities.map((amenity) => (
            <span
              key={`${hostel.id}-am-${amenity}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 bg-violet-50 px-2 py-0.5 rounded-md"
            >
              {amenityIcons[amenity]}
              {amenity}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <div>
            <span className="font-display text-xl font-black text-slate-900">{hostel.price}</span>
            <span className="text-xs text-slate-400 ml-1">{hostel.period}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onViewDetails();
              }}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              View Hostel
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onContactToggle();
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 ${
                availability.availableRooms === 0
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'gradient-primary text-white hover:opacity-90 active:scale-95 shadow-sm'
              }`}
              disabled={availability.availableRooms === 0}
            >
              <Phone size={13} />
              Contact
            </button>
          </div>
        </div>

        {contactOpen && availability.availableRooms > 0 && (
          <div
            className="mt-3 p-3 bg-violet-50 rounded-xl border border-violet-100 animate-fade-in"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-2 mb-2">
              <AgentAvatar
                name={hostel.agentName}
                avatar={hostel.agentAvatar}
                sizeClassName="w-8 h-8 text-xs"
              />
              <div>
                <Link
                  href={buildAgentProfileHref(hostel.agentId)}
                  onClick={(event) => event.stopPropagation()}
                  className={`text-xs font-bold text-slate-800 hover:text-violet-700 transition-colors underline decoration-transparent hover:decoration-violet-600 ${
                    hostel.contactLocked ? 'pointer-events-none blur-sm' : ''
                  }`}
                >
                  {hostel.agentName}
                </Link>
                <div className="text-xs text-slate-500">Verified Agent</div>
              </div>
            </div>
            {hostel.contactLocked ? (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-600">
                  Full content is locked. Unlock to reveal hostel name, agent name and contact.
                </p>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onUnlockContact();
                  }}
                  disabled={unlocking}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors disabled:opacity-60"
                >
                  {unlocking ? 'Opening...' : 'Unlock full content'}
                </button>
                {unlockMessage ? <p className="text-[11px] text-slate-500">{unlockMessage}</p> : null}
              </div>
            ) : (
              <div className="flex gap-2">
                <a
                  href={`tel:${callNumber}`}
                  onClick={(event) => event.stopPropagation()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 transition-colors"
                >
                  <Phone size={12} /> {callNumber}
                </a>
                <a
                  href={whatsappHref}
                  onClick={(event) => event.stopPropagation()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors"
                >
                  <MessageCircle size={12} /> {whatsappNumber}
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function HostelReviewsModal({
  hostel,
  onClose,
}: {
  hostel: HostelListing | null;
  onClose: () => void;
}) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const displayRating =
    reviews.length > 0
      ? Number((reviews.reduce((sum, review) => sum + Math.max(1, Math.min(5, review.rating)), 0) / reviews.length).toFixed(1))
      : hostel?.rating ?? 0;
  const displayReviewCount = reviews.length > 0 ? reviews.length : (hostel?.reviewCount ?? 0);
  const reviewDistribution = useMemo(() => {
    const distribution = [
      { star: 5, count: 0 },
      { star: 4, count: 0 },
      { star: 3, count: 0 },
      { star: 2, count: 0 },
      { star: 1, count: 0 },
    ];
    reviews.forEach((review) => {
      const bucket = distribution.find((item) => item.star === Math.max(1, Math.min(5, review.rating)));
      if (bucket) {
        bucket.count += 1;
      }
    });
    return distribution;
  }, [reviews]);

  useEffect(() => {
    if (!hostel) {
      setReviews([]);
      return;
    }
    const load = async () => {
      try {
        const response = await fetch(
          `/api/reviews?targetType=hostel&targetId=${encodeURIComponent(hostel.id)}&clientKey=${encodeURIComponent(getReviewClientKey())}`,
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
        // ignore temporary review fetch errors
      }
    };
    void load();
  }, [hostel?.id]);

  const handleToggleReviewLike = async (reviewId: string) => {
    try {
      const response = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewId,
          clientKey: getReviewClientKey(),
        }),
      });
      if (!response.ok || !hostel) {
        return;
      }
      const reload = await fetch(
        `/api/reviews?targetType=hostel&targetId=${encodeURIComponent(hostel.id)}&clientKey=${encodeURIComponent(getReviewClientKey())}`,
        { cache: 'no-store' }
      );
      if (!reload.ok) {
        return;
      }
      const payload = (await reload.json()) as {
        ok?: boolean;
        data?: { reviews?: ReviewItem[] };
      };
      if (payload.ok && Array.isArray(payload.data?.reviews)) {
        setReviews(payload.data.reviews);
      }
    } catch {
      // ignore temporary like errors
    }
  };

  if (!hostel) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[78] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="All hostel reviews"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <h6 className="text-sm font-bold text-slate-900">Reviews & Ratings</h6>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <div className="px-4 py-4 space-y-3 max-h-[76vh] overflow-y-auto">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Star size={14} className="fill-amber-400 text-amber-400" />
              {displayRating} ({displayReviewCount} reviews)
            </div>
            <div className="mt-3 space-y-1.5">
              {reviewDistribution.map((bucket) => {
                const total = Math.max(1, reviews.length);
                const pct = Math.round((bucket.count / total) * 100);
                return (
                  <div key={`dist-${hostel.id}-${bucket.star}`} className="flex items-center gap-2">
                    <div className="w-10 text-[11px] font-semibold text-slate-600">
                      {bucket.star} star
                    </div>
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="w-10 text-right text-[11px] font-semibold text-slate-600">
                      {bucket.count}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500">No written reviews yet.</p>
          ) : (
            <div className="space-y-2">
              {[...reviews]
                .sort((a, b) => b.likeCount - a.likeCount || b.createdAt.localeCompare(a.createdAt))
                .map((review) => (
                  <div
                    key={`all-review-${hostel.id}-${review.id}`}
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
                      onClick={() => void handleToggleReviewLike(review.id)}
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
  );
}

function HostelDetailsModal({
  hostel,
  onClose,
  studentSession,
  onUnlockContact,
  unlockingHostelId,
  unlockMessage,
}: {
  hostel: HostelListing | null;
  onClose: () => void;
  studentSession: StudentAuthAccount | null;
  onUnlockContact: (hostelId: string) => Promise<void> | void;
  unlockingHostelId: string | null;
  unlockMessage: string;
}) {
  const [selectedRoomType, setSelectedRoomType] = useState<string>('all');
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [bookingRoomQuantities, setBookingRoomQuantities] = useState<Record<string, number>>({});
  const [bookingName, setBookingName] = useState('');
  const [bookingPhone, setBookingPhone] = useState('');
  const [bookingNote, setBookingNote] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingMessage, setBookingMessage] = useState<string | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [studentBookings, setStudentBookings] = useState<StudentBookingRecord[]>([]);
  const [hostelReviews, setHostelReviews] = useState<ReviewItem[]>([]);
  const [hostelReviewRating, setHostelReviewRating] = useState(5);
  const [hostelReviewComment, setHostelReviewComment] = useState('');
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewSubmittingTarget, setReviewSubmittingTarget] = useState<'hostel' | null>(null);
  const [feedbackModal, setFeedbackModal] = useState<'rate' | 'review' | null>(null);
  const [reviewsExplorerOpen, setReviewsExplorerOpen] = useState(false);
  const [ratingSelection, setRatingSelection] = useState(0);
  const [reviewDraft, setReviewDraft] = useState('');

  const roomDetails = useMemo(() => {
    if (!hostel || !Array.isArray(hostel.roomDetails)) {
      return [] as NonNullable<HostelListing['roomDetails']>;
    }
    return hostel.roomDetails.filter((room) => room.type);
  }, [hostel]);

  const selectedRoomDetail = useMemo(() => {
    if (selectedRoomType === 'all') {
      return null;
    }
    return roomDetails.find((room) => room.type === selectedRoomType) || null;
  }, [roomDetails, selectedRoomType]);
  const visibleRoomDetails = useMemo(
    () => (selectedRoomDetail ? [selectedRoomDetail] : roomDetails),
    [roomDetails, selectedRoomDetail]
  );

  const galleryImages = useMemo(() => {
    if (!hostel) {
      return [] as string[];
    }

    if (selectedRoomDetail && Array.isArray(selectedRoomDetail.photos) && selectedRoomDetail.photos.length > 0) {
      return selectedRoomDetail.photos;
    }

    const uploadedPhotos = Array.isArray(hostel.photos)
      ? hostel.photos.filter(Boolean)
      : [];
    const fallback = hostel.image ? [hostel.image] : [];
    return Array.from(new Set([...uploadedPhotos, ...fallback]));
  }, [hostel, selectedRoomDetail]);

  useEffect(() => {
    setGalleryIndex(0);
    setSelectedRoomType('all');
    setBookingRoomQuantities(
      roomDetails.reduce<Record<string, number>>((result, room) => {
        result[room.id] = 0;
        return result;
      }, {})
    );
    setBookingName('');
    setBookingPhone('');
    setBookingNote('');
    setBookingMessage(null);
    setBookingModalOpen(false);
    setReviewsExplorerOpen(false);
  }, [hostel?.id, roomDetails]);

  const availability = getRoomAvailability(hostel?.available ?? 0, hostel?.totalRooms ?? 0);
  const roomAvailabilityByType = useMemo(() => {
    const distribution = distributeAvailabilityByRoomType(
      roomDetails.map((room) => ({ id: room.id, totalRooms: room.totalRooms })),
      availability.availableRooms,
      availability.totalRooms
    );
    return new Map(distribution.map((item) => [item.id, item]));
  }, [roomDetails, availability.availableRooms, availability.totalRooms]);

  const selectedRoomTypeForBooking =
    selectedRoomType === 'all' ? 'Any room' : selectedRoomType;
  const bookingRoomSelections = useMemo(
    () =>
      roomDetails.map((room) => {
        const counts = roomAvailabilityByType.get(room.id);
        const availableRooms = Math.max(0, counts?.availableRooms ?? 0);
        const quantity = Math.max(
          0,
          Math.min(availableRooms, Math.floor(Number(bookingRoomQuantities[room.id] || 0)))
        );
        const unitPrice = parseCurrencyAmount(room.price);
        const subtotal = unitPrice !== null ? unitPrice * quantity : null;
        return {
          room,
          availableRooms,
          quantity,
          unitPrice,
          subtotal,
          period: room.period || hostel?.period || '',
        };
      }),
    [bookingRoomQuantities, hostel?.period, roomAvailabilityByType, roomDetails]
  );
  const selectedBookingSelections = useMemo(
    () => bookingRoomSelections.filter((item) => item.quantity > 0),
    [bookingRoomSelections]
  );
  const selectedBookingRoomCount = selectedBookingSelections.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const selectedBookingTotalAmount =
    selectedBookingSelections.length > 0 &&
    selectedBookingSelections.every((item) => item.subtotal !== null)
      ? selectedBookingSelections.reduce((sum, item) => sum + (item.subtotal || 0), 0)
      : null;
  const selectedBookingRoomSummary =
    selectedBookingSelections.length > 0
      ? selectedBookingSelections
          .map((item) =>
            item.quantity > 1 ? `${item.room.type} x${item.quantity}` : item.room.type
          )
          .join(', ')
      : selectedRoomTypeForBooking;
  const refreshStudentBookings = async () => {
    if (!studentSession) {
      setStudentBookings([]);
      return;
    }
    try {
      const response = await fetch('/api/bookings/student', {
        method: 'GET',
        cache: 'no-store',
      });
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: { bookings?: StudentBookingRecord[] };
      };
      if (!payload.ok || !Array.isArray(payload.data?.bookings)) {
        return;
      }
      setStudentBookings(payload.data.bookings.slice(0, 8));
    } catch {
      // ignore temporary fetch errors
    }
  };

  useEffect(() => {
    if (studentSession) {
      setBookingName(studentSession.fullName || '');
      setBookingPhone(studentSession.phone || '');
      void refreshStudentBookings();
      return;
    }
    setStudentBookings([]);
  }, [studentSession?.email]);

  const loadReviews = async () => {
    if (!hostel) {
      return;
    }
    const clientKey = getReviewClientKey();
    try {
      const hostelResponse = await fetch(
        `/api/reviews?targetType=hostel&targetId=${encodeURIComponent(hostel.id)}&clientKey=${encodeURIComponent(clientKey)}`,
        { cache: 'no-store' }
      );

      if (hostelResponse.ok) {
        const hostelPayload = (await hostelResponse.json()) as {
          ok?: boolean;
          data?: { reviews?: ReviewItem[] };
        };
        if (hostelPayload.ok && Array.isArray(hostelPayload.data?.reviews)) {
          setHostelReviews(hostelPayload.data.reviews);
        }
      }
    } catch {
      // ignore temporary review fetch errors
    }
  };

  useEffect(() => {
    void loadReviews();
  }, [hostel?.id, studentSession?.email]);

  const viewerName = (studentSession?.fullName || bookingName || 'Guest Student').trim().toLowerCase();
  const ownHostelReview = hostelReviews.find(
    (review) => review.targetType === 'hostel' && review.authorName.trim().toLowerCase() === viewerName
  ) || null;

  const hostelDisplayRating =
    hostelReviews.length > 0
      ? Number(
          (
            hostelReviews.reduce((sum, review) => sum + Math.max(1, Math.min(5, review.rating)), 0) /
            hostelReviews.length
          ).toFixed(1)
        )
      : hostel?.rating ?? 0;
  const hostelDisplayReviewCount = hostelReviews.length > 0 ? hostelReviews.length : (hostel?.reviewCount ?? 0);
  const reviewDistribution = useMemo(() => {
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

  const openFeedbackModal = (mode: 'rate' | 'review') => {
    setRatingSelection(mode === 'rate' ? 0 : ownHostelReview?.rating || hostelReviewRating || 0);
    setReviewDraft(ownHostelReview?.comment || hostelReviewComment || '');
    setReviewMessage(null);
    setFeedbackModal(mode);
  };

  if (!hostel) {
    return null;
  }

  const activeImage = galleryImages[galleryIndex] || hostel.image;
  const hasMultipleImages = galleryImages.length > 1;
  const displayPrice = selectedRoomDetail?.price
    ? selectedRoomDetail.price.trim().toUpperCase().startsWith('GHS')
      ? selectedRoomDetail.price
      : `GHS ${selectedRoomDetail.price}`
    : hostel.price;
  const displayPriceText = selectedRoomDetail
    ? displayPrice
    : displayPrice.trim().endsWith('+')
      ? displayPrice
      : `${displayPrice}+`;
  const displayPeriod = selectedRoomDetail?.period || hostel.period;
  const displayAmenities =
    selectedRoomDetail && selectedRoomDetail.amenities.length > 0
      ? selectedRoomDetail.amenities
      : hostel.amenities;
  const callNumber = formatContactNumber(hostel.agentPhone, 'No phone');
  const whatsappNumber = formatContactNumber(hostel.agentWhatsApp, callNumber);
  const whatsappHref = toWhatsAppHref(whatsappNumber);
  const contactUnlocking = unlockingHostelId === hostel.id;
  const handleRequestBooking = async () => {
    if (!bookingName.trim() || !bookingPhone.trim()) {
      setBookingMessage('Enter your name and phone number to request booking.');
      return;
    }
    if (roomDetails.length > 0 && selectedBookingRoomCount <= 0) {
      setBookingMessage('Select at least one room type and quantity to continue.');
      return;
    }

    setBookingSubmitting(true);
    setBookingMessage(null);
    try {
      const fallbackUnitPrice = parseCurrencyAmount(displayPrice);
      const roomSelectionsPayload =
        selectedBookingSelections.length > 0
          ? selectedBookingSelections.map((item) => ({
              roomId: item.room.id,
              roomType: item.room.type,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              period: item.period,
              subtotal: item.subtotal,
            }))
          : [
              {
                roomId: 'any-room',
                roomType: selectedRoomTypeForBooking,
                quantity: 1,
                unitPrice: fallbackUnitPrice,
                period: displayPeriod,
                subtotal: fallbackUnitPrice,
              },
            ];
      const response = await fetch('/api/bookings/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: hostel.id,
          roomType: selectedBookingRoomSummary,
          studentEmail: studentSession?.email || '',
          roomSelections: roomSelectionsPayload,
          studentName: bookingName.trim(),
          studentPhone: bookingPhone.trim(),
          note: bookingNote.trim(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !payload?.ok) {
        setBookingMessage(payload?.error || 'Unable to submit booking request right now.');
        return;
      }

      setBookingMessage('Booking request sent. The agent will respond from their dashboard.');
      setBookingNote('');
      setBookingRoomQuantities(
        roomDetails.reduce<Record<string, number>>((result, room) => {
          result[room.id] = 0;
          return result;
        }, {})
      );
      if (studentSession) {
        void refreshStudentBookings();
      }
    } catch {
      setBookingMessage('Unable to submit booking request right now.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleSubmitReview = async (
    targetType: 'hostel',
    ratingOverride?: number,
    commentOverride?: string,
    ratingOnly = false
  ) => {
    if (!hostel) {
      return;
    }
    const rating = Math.max(
      1,
      Math.min(
        5,
        Number(
          ratingOverride ??
            hostelReviewRating ??
            5
        ) || 5
      )
    );
    const existing = ownHostelReview;
    const rawComment =
      commentOverride ??
      hostelReviewComment ??
      '';
    const normalizedComment = rawComment.trim();
    const comment = normalizedComment || existing?.comment || (ratingOnly ? 'Rating update.' : '');
    if (!comment.trim()) {
      setReviewMessage('Write a short comment before submitting your review.');
      return;
    }

    setReviewSubmittingTarget(targetType);
    setReviewMessage(null);
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId: targetType === 'hostel' ? hostel.id : hostel.agentId,
          rating,
          comment: comment.trim(),
          guestName: bookingName.trim() || 'Guest Student',
          clientKey: getReviewClientKey(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!response.ok || !payload?.ok) {
        setReviewMessage(payload?.error || 'Unable to submit review right now.');
        return;
      }

      setHostelReviewRating(rating);
      setHostelReviewComment('');
      setReviewMessage('Review submitted.');
      await loadReviews();
    } catch {
      setReviewMessage('Unable to submit review right now.');
    } finally {
      setReviewSubmittingTarget(null);
    }
  };

  const handleToggleReviewLike = async (reviewId: string) => {
    try {
      const response = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewId,
          clientKey: getReviewClientKey(),
        }),
      });
      if (!response.ok) {
        return;
      }
      await loadReviews();
    } catch {
      // ignore temporary like errors
    }
  };

  const handleRateFromModal = async () => {
    if (!feedbackModal) {
      return;
    }
    if (ratingSelection < 1) {
      setReviewMessage('Select at least one star.');
      return;
    }
    await handleSubmitReview('hostel', ratingSelection, undefined, true);
    setFeedbackModal(null);
  };

  const handleReviewFromModal = async () => {
    if (!feedbackModal) {
      return;
    }
    if (!reviewDraft.trim()) {
      setReviewMessage('Write a short review before posting.');
      return;
    }
    await handleSubmitReview('hostel', ratingSelection || undefined, reviewDraft, false);
    setFeedbackModal(null);
  };

  const handlePreviousImage = () => {
    setGalleryIndex((previous) =>
      previous === 0 ? galleryImages.length - 1 : previous - 1
    );
  };
  const handleNextImage = () => {
    setGalleryIndex((previous) =>
      previous === galleryImages.length - 1 ? 0 : previous + 1
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm px-4 py-6 sm:py-10 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Hostel details"
    >
      <div
        className="mx-auto w-full max-w-4xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative h-56 sm:h-72 bg-slate-100">
          <AppImage
            src={activeImage}
            alt={hostel.imageAlt}
            fill
            priority
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 1024px"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
          {hasMultipleImages && (
            <>
              <button
                type="button"
                onClick={handlePreviousImage}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                aria-label="Previous hostel image"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={handleNextImage}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                aria-label="Next hostel image"
              >
                <ChevronRight size={18} />
              </button>
              <div className="absolute bottom-4 right-4 px-2.5 py-1 rounded-full bg-black/50 text-white text-xs font-semibold">
                Image {galleryIndex + 1} of {galleryImages.length}
              </div>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-slate-700 hover:bg-white flex items-center justify-center shadow-sm"
            aria-label="Close hostel details"
          >
            <X size={16} />
          </button>
          <div className="absolute left-4 top-4 z-10 max-w-[calc(100%-5rem)] flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setReviewsExplorerOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-black/55 backdrop-blur-sm px-2 py-1 text-xs font-semibold text-white hover:bg-black/70"
            >
              <Star size={12} className="fill-amber-400 text-amber-400" />
              {hostelDisplayRating} ({hostelDisplayReviewCount})
            </button>
            <button
              type="button"
              onClick={() => openFeedbackModal('rate')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/30 bg-black/45 backdrop-blur-sm px-2 py-1 text-[11px] font-semibold text-white hover:bg-black/60"
            >
              <Star size={11} className="fill-amber-300 text-amber-300" /> Rate
            </button>
            <button
              type="button"
              onClick={() => openFeedbackModal('review')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/30 bg-black/45 backdrop-blur-sm px-2 py-1 text-[11px] font-semibold text-white hover:bg-black/60"
            >
              <MessageSquare size={11} /> Review
            </button>
          </div>
          <div className="absolute left-4 bottom-4 text-white">
            <div className="flex items-center gap-2 mb-1">
              <h3 className={`font-display text-2xl sm:text-3xl font-black ${hostel.contactLocked ? 'blur-sm' : ''}`}>
                {hostel.name}
              </h3>
              {hostel.verified && <BadgeCheck size={20} className="text-violet-300" />}
              {hostel.contactLocked ? (
                <button
                  type="button"
                  onClick={() => void onUnlockContact(hostel.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500/95 px-2 py-1 text-[11px] font-bold text-white hover:bg-amber-600"
                >
                  Unlock full content
                </button>
              ) : null}
            </div>
            <p className="text-sm text-white/90">{hostel.location} - {hostel.school}</p>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {reviewMessage ? (
            <p className="mb-3 text-[11px] text-slate-500">{reviewMessage}</p>
          ) : null}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                  {hostel.distance}
                </span>
                {hostel.tag && (
                  <span className={`px-2.5 py-1 rounded-full font-semibold ${hostel.tagColor}`}>
                    {hostel.tag}
                  </span>
                )}
              </div>

            <div>
              <h4 className="text-sm font-bold text-slate-800 mb-2">Room Type Gallery</h4>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRoomType('all');
                    setGalleryIndex(0);
                  }}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                    selectedRoomType === 'all'
                      ? 'bg-violet-100 text-violet-700 border-violet-200'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  All Rooms
                </button>
                {roomDetails.map((room) => (
                  <button
                    key={`${hostel.id}-detail-room-${room.id}`}
                    type="button"
                    onClick={() => {
                      setSelectedRoomType(room.type);
                      setGalleryIndex(0);
                    }}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                      selectedRoomType === room.type
                        ? 'bg-violet-100 text-violet-700 border-violet-200'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <BedDouble size={12} /> {room.type}
                  </button>
                ))}
              </div>
            </div>

            {roomDetails.length > 0 && (
              <div>
                <div className="space-y-2">
                  {visibleRoomDetails.map((room) => {
                    const counts = roomAvailabilityByType.get(room.id);
                    return (
                      <div
                        key={`${hostel.id}-occupancy-${room.id}`}
                        className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                      >
                        <div className="text-sm font-semibold text-slate-800">{room.type}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          <span className="rounded-md bg-slate-200 px-2 py-0.5 text-slate-700">
                            Total: {counts?.totalRooms ?? room.totalRooms}
                          </span>
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-700">
                            Booked: {counts?.bookedRooms ?? room.totalRooms}
                          </span>
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-700">
                            Left: {counts?.availableRooms ?? 0}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-sm font-bold text-slate-800 mb-2">Amenities</h4>
              <div className="flex flex-wrap gap-2">
                {displayAmenities.map((amenity) => (
                  <span
                    key={`${hostel.id}-detail-amenity-${amenity}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold bg-violet-50 text-violet-700 px-2.5 py-1 rounded-md"
                  >
                    {amenityIcons[amenity]} {amenity}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-800 mb-2">Hostel Rules</h4>
              {Array.isArray(hostel.rules) && hostel.rules.length > 0 ? (
                <ul className="text-sm text-slate-600 space-y-1">
                  {hostel.rules.map((rule, index) => (
                    <li key={`${hostel.id}-rule-${index}`}>- {rule}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 italic">No rules provided by agent.</p>
              )}
            </div>
          </div>

            <div className="lg:col-span-1">
            <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-500">Hostel Price</p>
              <p className="font-display text-4xl leading-none font-black text-amber-600 mt-1">
                {displayPriceText}
              </p>
              <p className="text-xs font-semibold text-slate-500 mt-1">{displayPeriod}</p>
              <button
                type="button"
                onClick={() => {
                  setBookingMessage(null);
                  setBookingModalOpen(true);
                }}
                className="mt-3 w-full inline-flex items-center justify-center rounded-lg bg-amber-500 px-3 py-2.5 text-sm font-semibold text-white hover:bg-amber-600 transition-colors"
              >
                Book this hostel
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <AgentAvatar
                    name={hostel.agentName}
                    avatar={hostel.agentAvatar}
                    sizeClassName="w-8 h-8 text-xs"
                  />
                  <div>
                    {hostel.contactLocked ? (
                      <span className="text-sm font-semibold text-slate-800 blur-sm">{hostel.agentName}</span>
                    ) : (
                      <Link
                        href={buildAgentProfileHref(hostel.agentId)}
                        className="text-sm font-semibold text-slate-800 hover:text-violet-700 transition-colors underline decoration-transparent hover:decoration-violet-600"
                      >
                        {hostel.agentName}
                      </Link>
                    )}
                    <p className="text-xs text-slate-500">Listing Agent</p>
                  </div>
                </div>
                <div className="space-y-2 mt-3">
                  {hostel.contactLocked ? (
                    <>
                      <p className="text-xs text-slate-600">
                        Full content is locked. Unlock to reveal hostel name, agent name and contact.
                      </p>
                      <button
                        type="button"
                        onClick={() => void onUnlockContact(hostel.id)}
                        disabled={contactUnlocking}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-semibold hover:bg-amber-600 transition-colors disabled:opacity-60"
                      >
                        {contactUnlocking ? 'Opening...' : 'Unlock full content'}
                      </button>
                      {unlockMessage ? <p className="text-xs text-slate-500">{unlockMessage}</p> : null}
                    </>
                  ) : (
                    <>
                      <a
                        href={`tel:${callNumber}`}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 transition-colors"
                      >
                        <Phone size={14} /> {callNumber}
                      </a>
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-semibold hover:bg-emerald-600 transition-colors"
                      >
                        <MessageCircle size={14} /> {whatsappNumber}
                      </a>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        {bookingModalOpen ? (
          <div
            className="fixed inset-0 z-[74] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
            onClick={() => setBookingModalOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Book hostel"
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <h6 className="text-sm font-bold text-slate-900">Book this hostel</h6>
                <button
                  type="button"
                  onClick={() => setBookingModalOpen(false)}
                  className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Close
                </button>
              </div>

              <div className="px-4 py-4 space-y-2 max-h-[76vh] overflow-y-auto">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  {studentSession ? (
                    <p className="text-[11px] font-semibold text-emerald-700">
                      Signed in as {studentSession.fullName}. Booking details auto-fill for you.
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Continue as guest, or sign in from homepage if you want bookings saved to your account.
                    </p>
                  )}
                </div>

                {roomDetails.length > 0 ? (
                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
                    {bookingRoomSelections.map((item) => (
                      <div
                        key={`${hostel.id}-booking-room-${item.room.id}`}
                        className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-800">{item.room.type}</p>
                            <p className="text-[10px] text-slate-500">
                              Left {item.availableRooms} | {item.room.price} {item.period}
                            </p>
                          </div>
                          <select
                            value={item.quantity}
                            onChange={(event) => {
                              const quantity = Math.max(
                                0,
                                Math.min(item.availableRooms, Number(event.target.value) || 0)
                              );
                              setBookingRoomQuantities((previous) => ({
                                ...previous,
                                [item.room.id]: quantity,
                              }));
                            }}
                            className="input-field text-[11px] h-8 py-1 px-2 min-w-[82px]"
                          >
                            {Array.from({ length: item.availableRooms + 1 }, (_, index) => (
                              <option key={`${item.room.id}-qty-${index}`} value={index}>
                                {index === 0 ? '0 room' : `${index} room${index > 1 ? 's' : ''}`}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="mt-1 text-[10px] text-slate-600">
                          Subtotal:{' '}
                          <span className="font-semibold text-slate-800">
                            {item.subtotal !== null
                              ? formatCurrencyAmount(item.subtotal)
                              : 'Set room price'}
                          </span>
                        </div>
                      </div>
                    ))}
                    <div className="rounded-lg bg-violet-50 px-2.5 py-2 text-[11px] text-violet-800">
                      <p className="font-semibold">
                        Selected: {selectedBookingRoomCount} room
                        {selectedBookingRoomCount === 1 ? '' : 's'}
                      </p>
                      <p className="mt-0.5 font-semibold">
                        Total:{' '}
                        {selectedBookingTotalAmount !== null
                          ? formatCurrencyAmount(selectedBookingTotalAmount)
                          : 'Price depends on room setup'}
                      </p>
                    </div>
                  </div>
                ) : null}

                <input
                  value={bookingName}
                  onChange={(event) => setBookingName(event.target.value)}
                  placeholder="Your full name"
                  className="input-field text-xs"
                />
                <input
                  value={bookingPhone}
                  onChange={(event) => setBookingPhone(event.target.value)}
                  placeholder="Phone number"
                  className="input-field text-xs"
                />
                <textarea
                  value={bookingNote}
                  onChange={(event) => setBookingNote(event.target.value)}
                  placeholder={`Optional note (${selectedBookingRoomSummary})`}
                  rows={2}
                  className="input-field text-xs resize-none"
                />
                <button
                  type="button"
                  onClick={handleRequestBooking}
                  disabled={bookingSubmitting || availability.availableRooms <= 0}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-semibold hover:bg-amber-600 transition-colors disabled:opacity-60"
                >
                  {bookingSubmitting ? 'Submitting...' : 'Request Booking'}
                </button>
                {bookingMessage ? (
                  <p className="text-[11px] text-slate-500">{bookingMessage}</p>
                ) : null}

                {studentSession ? (
                  <details className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                      My Booking History ({studentBookings.length})
                    </summary>
                    {studentBookings.length === 0 ? (
                      <p className="mt-2 text-[11px] text-slate-500">No bookings yet.</p>
                    ) : (
                      <div className="mt-2 space-y-2 max-h-44 overflow-y-auto pr-1">
                        {studentBookings.map((booking) => (
                          <div
                            key={booking.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] font-semibold text-slate-800">
                                  {booking.listingName}
                                </p>
                                <p className="text-[10px] text-slate-500">
                                  {booking.roomType} | {booking.requestedRooms} room
                                  {booking.requestedRooms === 1 ? '' : 's'}
                                </p>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  booking.status === 'released'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : booking.status === 'accepted'
                                      ? 'bg-blue-100 text-blue-700'
                                      : booking.status === 'pending'
                                        ? 'bg-amber-100 text-amber-700'
                                        : booking.status === 'cancelled'
                                          ? 'bg-slate-100 text-slate-700'
                                          : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {booking.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </details>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
        {reviewsExplorerOpen ? (
          <div
            className="fixed inset-0 z-[76] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
            onClick={() => setReviewsExplorerOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="All hostel reviews"
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <h6 className="text-sm font-bold text-slate-900">Reviews & Ratings</h6>
                <button
                  type="button"
                  onClick={() => setReviewsExplorerOpen(false)}
                  className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Close
                </button>
              </div>
              <div className="px-4 py-4 space-y-3 max-h-[76vh] overflow-y-auto">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <Star size={14} className="fill-amber-400 text-amber-400" />
                    {hostelDisplayRating} ({hostelDisplayReviewCount} reviews)
                  </div>
                  <div className="mt-3 space-y-1.5">
                    {reviewDistribution.map((bucket) => {
                      const total = Math.max(1, hostelReviews.length);
                      const pct = Math.round((bucket.count / total) * 100);
                      return (
                        <div key={`dist-${bucket.star}`} className="flex items-center gap-2">
                          <div className="w-10 text-[11px] font-semibold text-slate-600">
                            {bucket.star} star
                          </div>
                          <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="w-10 text-right text-[11px] font-semibold text-slate-600">
                            {bucket.count}
                          </div>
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
                          key={`all-review-${review.id}`}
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
                            onClick={() => void handleToggleReviewLike(review.id)}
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
        {feedbackModal ? (
          <div
            className="fixed inset-0 z-[75] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
            onClick={() => setFeedbackModal(null)}
            role="dialog"
            aria-modal="true"
            aria-label={feedbackModal === 'rate' ? 'Rate listing' : 'Write review'}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-100">
                <h6 className="text-sm font-bold text-slate-900">
                  {feedbackModal === 'rate' ? 'Rate this hostel' : 'Review this hostel'}
                </h6>
              </div>
              <div className="px-4 py-4">
                {feedbackModal === 'rate' ? (
                  <>
                    <div className="flex items-center justify-center gap-1">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={`rate-star-hostel-${score}`}
                          type="button"
                          onClick={() => setRatingSelection(score)}
                          className="p-1"
                          aria-label={`Select ${score} stars`}
                        >
                          <Star
                            size={24}
                            className={
                              score <= ratingSelection
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300'
                            }
                          />
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setFeedbackModal(null)}
                        className="py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRateFromModal()}
                        disabled={reviewSubmittingTarget === 'hostel' || ratingSelection < 1}
                        className="py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-60"
                      >
                        {reviewSubmittingTarget === 'hostel' ? 'Saving...' : 'Okay'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <textarea
                      value={reviewDraft}
                      onChange={(event) => setReviewDraft(event.target.value)}
                      rows={4}
                      placeholder="Write your review about this hostel"
                      className="input-field text-sm resize-none"
                    />
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setFeedbackModal(null)}
                        className="py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReviewFromModal()}
                        disabled={reviewSubmittingTarget === 'hostel'}
                        className="py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-60"
                      >
                        {reviewSubmittingTarget === 'hostel' ? 'Posting...' : 'Post'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  </div>
  );
}

function AgentAvatar({
  name,
  avatar,
  sizeClassName,
}: {
  name: string;
  avatar?: string;
  sizeClassName: string;
}) {
  if (avatar) {
    return (
      <img
        src={avatar}
        alt={`${name} avatar`}
        className={`${sizeClassName} rounded-full object-cover border border-slate-200 flex-shrink-0`}
        loading="lazy"
      />
    );
  }

  return (
    <div className={`${sizeClassName} rounded-full gradient-primary text-white font-bold flex items-center justify-center flex-shrink-0`}>
      {name.charAt(0).toUpperCase()}
    </div>
  );
}


