'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AgentDashboard from './AgentDashboard';
import AgentOnboardingWizard, { type OnboardingData } from './AgentOnboardingWizard';
import {
  clearAgentSession,
  deleteAgentLocalDataByEmail,
  getAgentProfileByEmail,
  readAgentSession,
  remapAgentListingIdForEmail,
  removeAgentListingForEmail,
  saveAgentSession,
  syncAgentListingStatusesForEmail,
  updateAgentListingForEmail,
  updateAgentProfileForEmail,
  type AgentSession,
  type AgentAgencyProfile,
  type AgentListingDetails,
  type AgentRoomType,
  type StoredAgentProfile,
} from '../lib/agentStorage';
import {
  deleteAgentAccount,
  getAgentSessionAccount,
  logoutAgentAccount,
} from '../lib/agentAuthClient';

type ViewMode = 'loading' | 'onboarding' | 'dashboard';

export type AgentBookingRecord = {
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
};

type WizardState = {
  key: number;
  initialStep: number;
  minStep: number;
  flow: WizardFlow;
  initialData?: Partial<OnboardingData>;
};

type WizardFlow = 'full' | 'listing';

type AgentSubscriptionState = {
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
};

type AgentModerationState = {
  status: 'active' | 'suspended' | 'pending';
  suspendReason?: string;
  deleteRequestedAt?: string;
  deleteDueAt?: string;
  deleteReason?: string;
};

type ResolvedListingStatus = {
  id: string;
  externalRef?: string;
  name?: string;
  status: 'active' | 'pending' | 'rejected' | 'draft' | 'booked' | 'halted' | 'expired';
  haltReason?: string;
};

type ActionResult = {
  ok: boolean;
  error?: string;
};

function buildOnboardingSeed(
  session: AgentSession | null,
  profile: StoredAgentProfile | null,
  flow: WizardFlow
): WizardState {
  if (!session) {
    return {
      key: Date.now(),
      initialStep: 1,
      minStep: 1,
      flow: 'full',
      initialData: undefined,
    };
  }

  return {
    key: Date.now(),
    initialStep: 1,
    minStep: 1,
    flow,
    initialData: {
      account: {
        fullName: session.fullName,
        email: session.email,
        password: '',
        confirmPassword: '',
        avatar: session.avatar || profile?.avatar || '',
        agreeTerms: true,
      },
      agency: profile?.agency ?? {
        agencyName: '',
        phone: '',
        whatsapp: '',
        bio: '',
        schools: [],
        city: '',
        idType: '',
        idNumber: '',
        idImage: '',
      },
      rooms: [],
    },
  };
}

export default function AgentPortal() {
  const router = useRouter();
  const [mode, setMode] = useState<ViewMode>('loading');
  const [session, setSession] = useState<AgentSession | null>(null);
  const [profile, setProfile] = useState<StoredAgentProfile | null>(null);
  const [bookings, setBookings] = useState<AgentBookingRecord[]>([]);
  const [agentModeration, setAgentModeration] = useState<AgentModerationState | null>(null);
  const [resolvedListingStatuses, setResolvedListingStatuses] = useState<ResolvedListingStatus[]>([]);
  const [wizardState, setWizardState] = useState<WizardState>({
    key: 0,
    initialStep: 1,
    minStep: 1,
    flow: 'full',
  });
  const [subscription, setSubscription] = useState<AgentSubscriptionState | null>(null);
  const syncedListingRefs = useRef<Set<string>>(new Set());

  const hydrate = useCallback(async () => {
    const serverSession = await getAgentSessionAccount();
    if (!serverSession) {
      // No session, redirect to login
      router.replace('/agent-onboarding/login');
      return;
    }

    if (serverSession) {
      saveAgentSession({
        email: serverSession.email,
        fullName: serverSession.fullName,
        avatar: serverSession.avatar || '',
      });
    }

    const activeSession = {
      email: serverSession.email,
      fullName: serverSession.fullName,
      avatar: serverSession.avatar || undefined,
      loggedInAt: new Date().toISOString(),
    };

    // First check localStorage for profile
    let agentProfile = getAgentProfileByEmail(activeSession.email);
    let serverProfile = null;

    try {
      const response = await fetch('/api/agents/profile-sync', {
        method: 'GET',
        cache: 'no-store',
      });
      const parsed = await response.json();
      if (parsed.ok && parsed.data?.profile) {
        serverProfile = parsed.data.profile;
      }
    } catch {
      // server fetch failed, continue with local profile if available
    }

    if (!agentProfile && serverProfile) {
      agentProfile = serverProfile;
    }

    if (agentProfile) {
      try {
        await fetch('/api/agents/profile-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(agentProfile),
        });
      } catch {
        // ignore sync failure; still proceed with local profile
      }
    }

    setSession(activeSession);
    setProfile(agentProfile);
    setMode('dashboard');
  }, [router]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!session || !profile || profile.listings.length === 0) {
      return;
    }

    const syncListings = async () => {
      for (const entry of profile.listings) {
        const clientReference = `legacy:${session.email}:${entry.id}`;
        if (syncedListingRefs.current.has(clientReference)) {
          continue;
        }
        syncedListingRefs.current.add(clientReference);

        try {
          const response = await fetch('/api/listings/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientReference,
              account: {
                fullName: profile.fullName || session.fullName,
                email: session.email,
                avatar: profile.avatar || session.avatar || '',
              },
              agency: profile.agency ?? {
                agencyName: profile.fullName || session.fullName,
                phone: '',
                whatsapp: '',
                bio: '',
                schools: [],
                city: '',
              },
              listing: entry.listing,
              rooms: entry.rooms,
            }),
          });
          if (response.ok) {
            const payload = (await response.json()) as { data?: { listingId?: string } };
            const serverListingId = payload?.data?.listingId?.trim() || '';
            if (serverListingId && serverListingId !== entry.id) {
              const remapped = remapAgentListingIdForEmail({
                email: session.email,
                fromListingId: entry.id,
                toListingId: serverListingId,
              });
              if (remapped) {
                setProfile(remapped);
              }
            }
          }
        } catch {
          // Ignore sync failures; new submissions still sync from StepReview directly.
        }
      }
    };

    syncListings();
  }, [session, profile]);

  useEffect(() => {
    if (!session) {
      setSubscription(null);
      return;
    }

    const loadSubscription = async () => {
      try {
        const accountEmail = session?.email || readAgentSession()?.email || '';
        const query = new URLSearchParams();
        if (accountEmail) {
          query.set('accountEmail', accountEmail);
        }
        const response = await fetch(
          `/api/agents/subscription${query.toString() ? `?${query.toString()}` : ''}`,
          {
          method: 'GET',
          cache: 'no-store',
          }
        );
        if (!response.ok) {
          return;
        }
        const payload = (await response.json()) as {
          ok?: boolean;
          data?: {
            isActive?: boolean;
            effectiveStatus?: 'active' | 'due_soon' | 'expired' | 'inactive';
            daysLeft?: number | null;
            status?: 'active' | 'inactive';
            source?: 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
            startsAt?: string | null;
            endsAt?: string | null;
            updatedAt?: string | null;
            renewalRequests?: Array<{
              id?: string;
              planLabel?: string;
              durationDays?: number;
              amount?: number;
              promoCode?: string;
              paymentMethod?: 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
              paymentReference?: string;
              proofImageUrl?: string;
              note?: string;
              status?: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
              adminPaymentPhone?: string;
              adminPaymentInstructions?: string;
              agentTransactionId?: string;
              agentTransactionProofImageUrl?: string;
              transactionSubmittedAt?: string | null;
              activatedAt?: string | null;
              submittedAt?: string;
              reviewedAt?: string | null;
              reviewNote?: string;
            }>;
          };
        };
        if (!payload.ok || !payload.data) {
          return;
        }
        setSubscription({
          planLabel: (payload as any).data?.planLabel || 'Free',
          isActive: Boolean(payload.data.isActive),
          effectiveStatus: payload.data.effectiveStatus || 'active',
          daysLeft: typeof payload.data.daysLeft === 'number' ? payload.data.daysLeft : null,
          status: payload.data.status || 'active',
          source: payload.data.source || 'default',
          startsAt: payload.data.startsAt || null,
          endsAt: payload.data.endsAt || null,
          updatedAt: payload.data.updatedAt || null,
          renewalRequests: Array.isArray(payload.data.renewalRequests)
            ? payload.data.renewalRequests.map((entry, index) => ({
                id: entry.id || `request-${index}`,
                planLabel: entry.planLabel || 'Subscription',
                durationDays: Math.max(1, Number(entry.durationDays) || 30),
                amount: Math.max(0, Number(entry.amount) || 0),
                promoCode: entry.promoCode || '',
                paymentMethod: entry.paymentMethod || 'mobile_money',
                paymentReference: entry.paymentReference || '',
                proofImageUrl: entry.proofImageUrl || '',
                note: entry.note || '',
                status: entry.status || 'pending',
                adminPaymentPhone: entry.adminPaymentPhone || '',
                adminPaymentInstructions: entry.adminPaymentInstructions || '',
                agentTransactionId: entry.agentTransactionId || '',
                agentTransactionProofImageUrl: entry.agentTransactionProofImageUrl || '',
                transactionSubmittedAt: entry.transactionSubmittedAt || null,
                activatedAt: entry.activatedAt || null,
                submittedAt: entry.submittedAt || new Date().toISOString(),
                reviewedAt: entry.reviewedAt || null,
                reviewNote: entry.reviewNote || '',
              }))
            : [],
        });
      } catch {
        // Ignore temporary subscription fetch failures.
      }
    };

    void loadSubscription();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      void loadSubscription();
    }, 60000);
    const onFocus = () => {
      void loadSubscription();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [session?.email]);

  useEffect(() => {
    if (!session) {
      setBookings([]);
      return;
    }

    const loadBookings = async () => {
      try {
        const params = new URLSearchParams();
        params.set('accountEmail', session.email);
        const response = await fetch(`/api/bookings/agent?${params.toString()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (!response.ok) {
          return;
        }
        const payload = (await response.json()) as {
          ok?: boolean;
          data?: { bookings?: AgentBookingRecord[] };
        };
        if (!payload.ok || !Array.isArray(payload.data?.bookings)) {
          return;
        }
        setBookings(payload.data.bookings);
      } catch {
        // Ignore temporary fetch failures.
      }
    };

    void loadBookings();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      void loadBookings();
    }, 60000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [session]);

  useEffect(() => {
    if (!session || !profile) {
      return;
    }

    const syncStatuses = async () => {
      try {
        const params = new URLSearchParams();
        params.set('accountEmail', session.email);
        const response = await fetch(`/api/agents/profile?${params.toString()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (!response.ok) {
          return;
        }
        const payload = (await response.json()) as {
          ok?: boolean;
          data?: {
            listings?: ResolvedListingStatus[];
            agentStatus?: AgentModerationState['status'];
            agentSuspensionReason?: string;
            agentDeleteRequestedAt?: string;
            agentDeleteDueAt?: string;
            agentDeleteReason?: string;
          };
        };
        if (!payload.ok || !payload.data?.listings) {
          return;
        }
        setResolvedListingStatuses(payload.data.listings);
        const syncedProfile = syncAgentListingStatusesForEmail({
          email: session.email,
          statuses: payload.data.listings,
        });
        if (syncedProfile) {
          setProfile(syncedProfile);
        }
        setAgentModeration({
          status: payload.data.agentStatus || 'active',
          suspendReason: payload.data.agentSuspensionReason || undefined,
          deleteRequestedAt: payload.data.agentDeleteRequestedAt || undefined,
          deleteDueAt: payload.data.agentDeleteDueAt || undefined,
          deleteReason: payload.data.agentDeleteReason || undefined,
        });
      } catch {
        // Ignore temporary sync failures.
      }
    };

    syncStatuses();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      void syncStatuses();
    }, 60000);
    const onFocus = () => {
      void syncStatuses();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [session, profile]);

  const handleSignOut = () => {
    void logoutAgentAccount();
    clearAgentSession();
    setSession(null);
    setProfile(null);
    setBookings([]);
    setAgentModeration(null);
    setResolvedListingStatuses([]);
    setWizardState(buildOnboardingSeed(null, null, 'full'));
    setMode('onboarding');
  };

  const handleDeleteAccount = async () => {
    const activeSession = readAgentSession();
    const targetEmail = activeSession?.email || session?.email || '';
    if (!targetEmail) {
      return false;
    }

    const result = await deleteAgentAccount();
    if (!result.ok) {
      return false;
    }

    deleteAgentLocalDataByEmail(targetEmail);
    clearAgentSession();
    setSession(null);
    setProfile(null);
    setBookings([]);
    setAgentModeration(null);
    setResolvedListingStatuses([]);
    setWizardState(buildOnboardingSeed(null, null, 'full'));
    setMode('onboarding');
    return true;
  };

  const handleAddListing = () => {
    const activeSession = readAgentSession();
    if (!activeSession) {
      setWizardState(buildOnboardingSeed(null, null, 'full'));
      setMode('onboarding');
      return;
    }

    const activeProfile = getAgentProfileByEmail(activeSession.email);
    setSession(activeSession);
    setProfile(activeProfile);
    setWizardState(buildOnboardingSeed(activeSession, activeProfile, 'listing'));
    setMode('onboarding');
  };

  const handleUpdateListing = async (
    listingId: string,
    listing: AgentListingDetails,
    rooms: AgentRoomType[]
  ) => {
    const activeSession = readAgentSession();
    if (!activeSession) {
      return;
    }

    const updatedProfile = updateAgentListingForEmail({
      email: activeSession.email,
      listingId,
      listing,
      rooms,
    });
    if (updatedProfile) {
      setProfile(updatedProfile);
    }

    try {
      const clientReference = `legacy:${activeSession.email}:${listingId}`;
      const buildUpdateBody = (compactPhotos: boolean) => ({
        accountEmail: activeSession.email,
        listingId,
        clientReference,
        listing: compactPhotos
          ? {
              ...listing,
              photos: [],
            }
          : listing,
        rooms: compactPhotos
          ? rooms.map((room) => ({
              ...room,
              photos: [],
            }))
          : rooms,
      });

      const updateBody = buildUpdateBody(false);

      let updateResponse = await fetch('/api/listings/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateBody),
      });

      if (updateResponse.status === 404) {
        await fetch('/api/listings/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientReference,
            account: {
              fullName: profile?.fullName || activeSession.fullName,
              email: activeSession.email,
              avatar: profile?.avatar || activeSession.avatar || '',
            },
            agency: profile?.agency ?? {
              agencyName: profile?.fullName || activeSession.fullName,
              phone: '',
              whatsapp: '',
              bio: '',
              schools: [],
              city: '',
            },
            listing,
            rooms,
          }),
        });

        updateResponse = await fetch('/api/listings/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateBody),
        });
      }

      if (!updateResponse.ok) {
        const compactUpdateResponse = await fetch('/api/listings/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildUpdateBody(true)),
        });
        if (!compactUpdateResponse.ok) {
          throw new Error('Server sync failed');
        }
      }
    } catch {
      // Local storage remains updated even if server sync fails temporarily.
    }
  };

  const handleUpdateProfile = async (
    fullName: string,
    avatar: string,
    agency: AgentAgencyProfile
  ) => {
    const activeSession = readAgentSession();
    if (!activeSession) {
      return;
    }

    const updatedProfile = updateAgentProfileForEmail({
      email: activeSession.email,
      fullName,
      avatar,
      agency,
    });
    setProfile(updatedProfile);

    const nextSession: AgentSession = {
      ...activeSession,
      fullName: updatedProfile.fullName,
      avatar: updatedProfile.avatar,
    };
    saveAgentSession({
      email: nextSession.email,
      fullName: nextSession.fullName,
      avatar: nextSession.avatar,
    });
    setSession(nextSession);

    try {
      await fetch('/api/agents/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountEmail: activeSession.email,
          fullName: updatedProfile.fullName,
          avatar: updatedProfile.avatar || '',
          agency: updatedProfile.agency,
        }),
      });
    } catch {
      // Local profile remains updated if network sync fails.
    }
  };

  const handleDeleteListing = async (listingId: string) => {
    const activeSession = readAgentSession();
    if (!activeSession) {
      return;
    }

    const updatedProfile = removeAgentListingForEmail({
      email: activeSession.email,
      listingId,
    });
    if (updatedProfile) {
      setProfile(updatedProfile);
    }

    try {
      const clientReference = `legacy:${activeSession.email}:${listingId}`;
      let response = await fetch('/api/listings/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountEmail: activeSession.email,
          listingId,
          clientReference,
        }),
      });

      if (response.status === 404) {
        response = await fetch('/api/listings/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountEmail: activeSession.email,
            listingId,
          }),
        });
      }

      if (!response.ok) {
        throw new Error('Delete sync failed');
      }
    } catch {
      // Local storage remains updated even if server sync fails temporarily.
    }
  };

  const handleOpenDashboard = () => {
    if (session) {
      setMode('dashboard');
      return;
    }
    void hydrate();
  };

  const handleRespondBooking = async (
    bookingId: string,
    action: 'accept' | 'release' | 'reject' | 'cancel'
  ) => {
    const activeSession = readAgentSession();
    const accountEmail = activeSession?.email || session?.email || '';
    const response = await fetch('/api/bookings/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookingId,
        action,
        accountEmail,
      }),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      data?: { bookingId?: string; status?: AgentBookingRecord['status'] };
    } | null;
    if (!response.ok || !payload?.ok) {
      return false;
    }

    const nextStatus = payload.data?.status;
    if (nextStatus) {
      setBookings((previous) =>
        previous.map((booking) =>
          booking.id === bookingId
            ? {
                ...booking,
                status: nextStatus,
                updatedAt: new Date().toISOString(),
                respondedAt: new Date().toISOString(),
              }
            : booking
        )
      );
    }

    const activeSessionAfterAction = readAgentSession();
    if (activeSessionAfterAction) {
      try {
        const params = new URLSearchParams();
        params.set('accountEmail', activeSessionAfterAction.email);
        const syncResponse = await fetch(`/api/agents/profile?${params.toString()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (syncResponse.ok) {
          const syncPayload = (await syncResponse.json()) as {
            ok?: boolean;
            data?: {
              listings?: ResolvedListingStatus[];
              agentStatus?: AgentModerationState['status'];
              agentSuspensionReason?: string;
              agentDeleteRequestedAt?: string;
              agentDeleteDueAt?: string;
              agentDeleteReason?: string;
            };
          };
          if (syncPayload.ok && syncPayload.data?.listings) {
            setResolvedListingStatuses(syncPayload.data.listings);
            const syncedProfile = syncAgentListingStatusesForEmail({
              email: activeSessionAfterAction.email,
              statuses: syncPayload.data.listings,
            });
            if (syncedProfile) {
              setProfile(syncedProfile);
            }
            setAgentModeration({
              status: syncPayload.data.agentStatus || 'active',
              suspendReason: syncPayload.data.agentSuspensionReason || undefined,
              deleteRequestedAt: syncPayload.data.agentDeleteRequestedAt || undefined,
              deleteDueAt: syncPayload.data.agentDeleteDueAt || undefined,
              deleteReason: syncPayload.data.agentDeleteReason || undefined,
            });
          }
        }
      } catch {
        // Ignore transient sync errors.
      }
    }

    window.localStorage.setItem('ajix_data_refresh', String(Date.now()));
    return true;
  };

  const handleSubmitRenewalRequest = async (input: {
    planLabel: string;
    durationDays: number;
    amount: number;
    promoCode?: string;
    paymentMethod: 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
    paymentReference: string;
    proofImageUrl?: string;
    note?: string;
  }): Promise<ActionResult> => {
    try {
      const accountEmail = session?.email || readAgentSession()?.email || '';
      const response = await fetch('/api/agents/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request',
          accountEmail,
          ...input,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!response.ok || !payload?.ok) {
        return { ok: false, error: payload?.error || 'Unable to submit subscription request.' };
      }
      const refreshResponse = await fetch('/api/agents/subscription', {
        method: 'GET',
        cache: 'no-store',
      });
      if (refreshResponse.ok) {
        const refreshedPayload = (await refreshResponse.json()) as {
          ok?: boolean;
          data?: {
            isActive?: boolean;
            effectiveStatus?: 'active' | 'due_soon' | 'expired' | 'inactive';
            daysLeft?: number | null;
            status?: 'active' | 'inactive';
            source?: 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
            planLabel?: string;
            startsAt?: string | null;
            endsAt?: string | null;
            updatedAt?: string | null;
            renewalRequests?: AgentSubscriptionState['renewalRequests'];
          };
        };
        if (refreshedPayload.ok && refreshedPayload.data) {
          setSubscription({
            isActive: Boolean(refreshedPayload.data.isActive),
            effectiveStatus: refreshedPayload.data.effectiveStatus || 'active',
            daysLeft:
              typeof refreshedPayload.data.daysLeft === 'number'
                ? refreshedPayload.data.daysLeft
                : null,
            status: refreshedPayload.data.status || 'active',
            source: refreshedPayload.data.source || 'default',
            planLabel: refreshedPayload.data.planLabel || 'Free',
            startsAt: refreshedPayload.data.startsAt || null,
            endsAt: refreshedPayload.data.endsAt || null,
            updatedAt: refreshedPayload.data.updatedAt || null,
            renewalRequests: Array.isArray(refreshedPayload.data.renewalRequests)
              ? refreshedPayload.data.renewalRequests
              : [],
          });
        }
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network issue. Please check your connection and try again.' };
    }
  };

  const handleSubmitRenewalTransaction = async (input: {
    requestId: string;
    transactionId: string;
    proofImageUrl: string;
    note?: string;
  }): Promise<ActionResult> => {
    try {
      const accountEmail = session?.email || readAgentSession()?.email || '';
      const response = await fetch('/api/agents/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submitTransaction',
          accountEmail,
          requestId: input.requestId,
          transactionId: input.transactionId,
          proofImageUrl: input.proofImageUrl,
          note: input.note,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!response.ok || !payload?.ok) {
        return { ok: false, error: payload?.error || 'Unable to send transaction details.' };
      }
      const refreshResponse = await fetch('/api/agents/subscription', {
        method: 'GET',
        cache: 'no-store',
      });
      if (refreshResponse.ok) {
        const refreshedPayload = (await refreshResponse.json()) as {
          ok?: boolean;
          data?: {
            isActive?: boolean;
            effectiveStatus?: 'active' | 'due_soon' | 'expired' | 'inactive';
            daysLeft?: number | null;
            status?: 'active' | 'inactive';
            source?: 'default' | 'manual' | 'trial' | 'promo' | 'subscription';
            planLabel?: string;
            startsAt?: string | null;
            endsAt?: string | null;
            updatedAt?: string | null;
            renewalRequests?: AgentSubscriptionState['renewalRequests'];
          };
        };
        if (refreshedPayload.ok && refreshedPayload.data) {
          setSubscription({
            isActive: Boolean(refreshedPayload.data.isActive),
            effectiveStatus: refreshedPayload.data.effectiveStatus || 'active',
            daysLeft:
              typeof refreshedPayload.data.daysLeft === 'number'
                ? refreshedPayload.data.daysLeft
                : null,
            status: refreshedPayload.data.status || 'active',
            source: refreshedPayload.data.source || 'default',
            planLabel: refreshedPayload.data.planLabel || 'Free',
            startsAt: refreshedPayload.data.startsAt || null,
            endsAt: refreshedPayload.data.endsAt || null,
            updatedAt: refreshedPayload.data.updatedAt || null,
            renewalRequests: Array.isArray(refreshedPayload.data.renewalRequests)
              ? refreshedPayload.data.renewalRequests
              : [],
          });
        }
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network issue. Please check your connection and try again.' };
    }
  };

  if (mode === 'loading') {
    return <div className="min-h-screen bg-slate-50" />;
  }

  if (mode === 'onboarding') {
    return (
      <AgentOnboardingWizard
        key={wizardState.key}
        initialStep={wizardState.initialStep}
        minStep={wizardState.minStep}
        initialData={wizardState.initialData}
        flow={wizardState.flow}
        onOpenDashboard={handleOpenDashboard}
      />
    );
  }

  if (mode === 'dashboard' && session) {
    return (
      <AgentDashboard
        session={session}
        profile={profile}
        subscription={subscription}
        agentModeration={agentModeration}
        resolvedListingStatuses={resolvedListingStatuses}
        onAddListing={handleAddListing}
        onUpdateProfile={handleUpdateProfile}
        onUpdateListing={handleUpdateListing}
        onDeleteListing={handleDeleteListing}
        bookings={bookings}
        onRespondBooking={handleRespondBooking}
        onSubmitRenewalRequest={handleSubmitRenewalRequest}
        onSubmitRenewalTransaction={handleSubmitRenewalTransaction}
        onSignOut={handleSignOut}
        onDeleteAccount={handleDeleteAccount}
      />
    );
  }

  // Should not reach here due to redirects, but show loading just in case
  return <div className="min-h-screen bg-slate-50" />;
}
