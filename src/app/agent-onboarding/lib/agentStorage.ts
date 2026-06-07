'use client';

import {
  DEFAULT_PRICE_PERIOD,
  normalizePricePeriod,
  normalizeSchoolList,
  normalizeSchoolName,
} from '@/lib/listingOptions';

export const AGENT_ACCOUNT_STORAGE_KEY = 'ajix_agent_accounts_v1';
export const AGENT_SESSION_STORAGE_KEY = 'ajix_agent_session_v1';
export const AGENT_PROFILE_STORAGE_KEY = 'ajix_agent_profiles_v1';

export type StoredAgentAccount = {
  fullName: string;
  email: string;
  password: string;
  avatar?: string;
  createdAt: string;
};

export type AgentSession = {
  email: string;
  fullName: string;
  avatar?: string;
  loggedInAt: string;
};

export type AgentAgencyProfile = {
  agencyName: string;
  phone: string;
  whatsapp: string;
  bio: string;
  schools: string[];
  city: string;
  idType: string;
  idNumber: string;
  idImage?: string;
};

export type AgentListingDetails = {
  hostelName: string;
  school: string;
  address: string;
  description: string;
  nearestLandmark: string;
  distanceToCampus: string;
  period: string;
  rules: string[];
  photos: string[];
};

export type AgentRoomType = {
  id: string;
  type: string;
  price: string;
  period: string;
  capacity: number;
  totalRooms: number;
  amenities: string[];
  photos: string[];
};

export type StoredAgentListing = {
  id: string;
  createdAt: string;
  status: 'pending_review' | 'live' | 'draft' | 'halted' | 'rejected' | 'expired' | 'booked';
  haltReason?: string;
  availableRooms?: number;
  totalRoomsSnapshot?: number;
  listing: AgentListingDetails;
  rooms: AgentRoomType[];
};

export type StoredAgentProfile = {
  email: string;
  fullName: string;
  avatar?: string;
  agency: AgentAgencyProfile | null;
  listings: StoredAgentListing[];
  updatedAt: string;
};

type AddListingInput = {
  email: string;
  fullName: string;
  avatar?: string;
  agency: AgentAgencyProfile;
  listing: AgentListingDetails;
  rooms: AgentRoomType[];
};

type UpdateListingInput = {
  email: string;
  listingId: string;
  listing: AgentListingDetails;
  rooms: AgentRoomType[];
};

type RemapListingIdInput = {
  email: string;
  fromListingId: string;
  toListingId: string;
};

type RemoveListingInput = {
  email: string;
  listingId: string;
};

type SyncListingStatusInput = {
  email: string;
  statuses: Array<{
    id: string;
    externalRef?: string;
    name?: string;
    status: 'active' | 'pending' | 'rejected' | 'draft' | 'booked' | 'halted' | 'expired';
    haltReason?: string;
    available?: number;
    totalRooms?: number;
  }>;
};

type UpdateProfileInput = {
  email: string;
  fullName: string;
  avatar?: string;
  agency: AgentAgencyProfile;
};

function normalizeAgencyProfile(agency: AgentAgencyProfile): AgentAgencyProfile {
  return {
    ...agency,
    schools: normalizeSchoolList(agency.schools.map((school) => school.trim()).filter(Boolean)),
    city: agency.city.trim(),
    idImage: agency.idImage?.trim() || undefined,
  };
}

function normalizeListingDetails(listing: AgentListingDetails): AgentListingDetails {
  return {
    ...listing,
    school: normalizeSchoolName(listing.school),
    period: normalizePricePeriod(listing.period || DEFAULT_PRICE_PERIOD),
    rules: Array.isArray(listing.rules)
      ? listing.rules.map((rule) => rule.trim()).filter(Boolean)
      : [],
    photos: Array.isArray(listing.photos) ? listing.photos.filter(Boolean) : [],
  };
}

function normalizeRoomTypes(rooms: AgentRoomType[]): AgentRoomType[] {
  return rooms.map((room) => ({
    ...room,
    type: room.type.trim(),
    price: room.price.trim(),
    period: normalizePricePeriod(room.period || DEFAULT_PRICE_PERIOD),
    capacity: Math.max(1, Number(room.capacity) || 1),
    totalRooms: Math.max(0, Number(room.totalRooms) || 0),
    amenities: Array.from(
      new Set(
        (Array.isArray(room.amenities) ? room.amenities : [])
          .map((amenity) => amenity.trim())
          .filter(Boolean)
      )
    ),
    photos: Array.isArray(room.photos) ? room.photos.filter(Boolean) : [],
  }));
}

function inBrowser(): boolean {
  return typeof window !== 'undefined';
}

function readJsonStorage<T>(key: string, fallback: T): T {
  if (!inBrowser()) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }

    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage<T>(key: string, value: T) {
  if (!inBrowser()) {
    return;
  }

  window.localStorage.setItem(key, JSON.stringify(value));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeLookupKey(value: string): string {
  return value.trim().toLowerCase();
}

export function readStoredAccounts(): StoredAgentAccount[] {
  const parsed = readJsonStorage<StoredAgentAccount[]>(AGENT_ACCOUNT_STORAGE_KEY, []);
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.filter(
    (item) =>
      typeof item?.fullName === 'string' &&
      typeof item?.email === 'string' &&
      typeof item?.password === 'string' &&
      (typeof item?.avatar === 'undefined' || typeof item?.avatar === 'string') &&
      typeof item?.createdAt === 'string'
  );
}

export function saveStoredAccounts(accounts: StoredAgentAccount[]) {
  writeJsonStorage(AGENT_ACCOUNT_STORAGE_KEY, accounts);
}

export function readAgentSession(): AgentSession | null {
  const parsed = readJsonStorage<AgentSession | null>(AGENT_SESSION_STORAGE_KEY, null);
  if (!parsed) {
    return null;
  }

  if (
    typeof parsed.email !== 'string' ||
    typeof parsed.fullName !== 'string' ||
    (typeof parsed.avatar !== 'undefined' && typeof parsed.avatar !== 'string') ||
    typeof parsed.loggedInAt !== 'string'
  ) {
    return null;
  }

  return {
    email: normalizeEmail(parsed.email),
    fullName: parsed.fullName,
    avatar: parsed.avatar?.trim() || undefined,
    loggedInAt: parsed.loggedInAt,
  };
}

export function saveAgentSession(account: Pick<StoredAgentAccount, 'email' | 'fullName' | 'avatar'>) {
  const session: AgentSession = {
    email: normalizeEmail(account.email),
    fullName: account.fullName.trim(),
    avatar: account.avatar?.trim() || undefined,
    loggedInAt: new Date().toISOString(),
  };

  writeJsonStorage(AGENT_SESSION_STORAGE_KEY, session);
}

export function clearAgentSession() {
  if (!inBrowser()) {
    return;
  }

  window.localStorage.removeItem(AGENT_SESSION_STORAGE_KEY);
}

export function deleteAgentLocalDataByEmail(emailInput: string) {
  const normalizedEmail = normalizeEmail(emailInput);
  if (!normalizedEmail || !inBrowser()) {
    return;
  }

  const nextAccounts = readStoredAccounts().filter(
    (account) => normalizeEmail(account.email) !== normalizedEmail
  );
  saveStoredAccounts(nextAccounts);

  const nextProfiles = readAgentProfiles().filter(
    (profile) => normalizeEmail(profile.email) !== normalizedEmail
  );
  saveAgentProfiles(nextProfiles);

  const activeSession = readAgentSession();
  if (activeSession && normalizeEmail(activeSession.email) === normalizedEmail) {
    clearAgentSession();
  }
}

export function readAgentProfiles(): StoredAgentProfile[] {
  const parsed = readJsonStorage<StoredAgentProfile[]>(AGENT_PROFILE_STORAGE_KEY, []);
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed
    .filter(
      (profile) =>
        typeof profile?.email === 'string' &&
        typeof profile?.fullName === 'string' &&
        (typeof profile?.avatar === 'undefined' || typeof profile?.avatar === 'string') &&
        Array.isArray(profile?.listings) &&
        typeof profile?.updatedAt === 'string'
    )
    .map((profile) => ({
      ...profile,
      agency: profile.agency ? normalizeAgencyProfile(profile.agency) : null,
      listings: profile.listings.map((entry) => {
        const normalizedRooms = normalizeRoomTypes(Array.isArray(entry.rooms) ? entry.rooms : []);
        const fallbackTotalRooms = normalizedRooms.reduce(
          (sum, room) => sum + Math.max(0, Number(room.totalRooms) || 0),
          0
        );
        const normalizedTotalRooms = Math.max(
          0,
          Number(entry.totalRoomsSnapshot) || fallbackTotalRooms
        );
        const normalizedAvailableRooms = Math.min(
          normalizedTotalRooms,
          Math.max(0, Number(entry.availableRooms) || fallbackTotalRooms)
        );
        return {
          ...entry,
          haltReason: typeof entry.haltReason === 'string' ? entry.haltReason.trim() || undefined : undefined,
          availableRooms: normalizedAvailableRooms,
          totalRoomsSnapshot: normalizedTotalRooms,
          listing: normalizeListingDetails({
            ...entry.listing,
            period: entry.listing?.period || DEFAULT_PRICE_PERIOD,
            rules: Array.isArray(entry.listing?.rules) ? entry.listing.rules : [],
          }),
          rooms: normalizedRooms,
        };
      }),
    }));
}

function saveAgentProfiles(profiles: StoredAgentProfile[]) {
  writeJsonStorage(AGENT_PROFILE_STORAGE_KEY, profiles);
}

export function getAgentProfileByEmail(email: string): StoredAgentProfile | null {
  const normalizedEmail = normalizeEmail(email);
  const profiles = readAgentProfiles();
  return profiles.find((profile) => normalizeEmail(profile.email) === normalizedEmail) ?? null;
}

export function addAgentListingForEmail(input: AddListingInput): StoredAgentProfile {
  const now = new Date().toISOString();
  const normalizedEmail = normalizeEmail(input.email);
  const profiles = readAgentProfiles();
  const profileIndex = profiles.findIndex(
    (profile) => normalizeEmail(profile.email) === normalizedEmail
  );

  const existingProfile =
    profileIndex >= 0
      ? profiles[profileIndex]
      : {
          email: normalizedEmail,
          fullName: input.fullName.trim() || 'Agent',
          avatar: input.avatar?.trim() || undefined,
          agency: null,
          listings: [],
          updatedAt: now,
        };

  const normalizedRooms = normalizeRoomTypes(input.rooms);
  const listingTotalRooms = normalizedRooms.reduce(
    (sum, room) => sum + Math.max(0, Number(room.totalRooms) || 0),
    0
  );
  const nextListing: StoredAgentListing = {
    id: `listing_${Date.now()}`,
    createdAt: now,
    status: 'pending_review',
    haltReason: undefined,
    availableRooms: listingTotalRooms,
    totalRoomsSnapshot: listingTotalRooms,
    listing: normalizeListingDetails(input.listing),
    rooms: normalizedRooms,
  };

  const normalizedAgency = normalizeAgencyProfile(input.agency);
  const nextProfile: StoredAgentProfile = {
    ...existingProfile,
    email: normalizedEmail,
    fullName: input.fullName.trim() || existingProfile.fullName || 'Agent',
    avatar: input.avatar?.trim() || existingProfile.avatar || undefined,
    agency: {
      ...normalizedAgency,
      schools: [...normalizedAgency.schools],
    },
    listings: [nextListing, ...existingProfile.listings],
    updatedAt: now,
  };

  const nextProfiles =
    profileIndex >= 0
      ? profiles.map((profile, index) => (index === profileIndex ? nextProfile : profile))
      : [nextProfile, ...profiles];

  saveAgentProfiles(nextProfiles);
  return nextProfile;
}

export function updateAgentListingForEmail(input: UpdateListingInput): StoredAgentProfile | null {
  const normalizedEmail = normalizeEmail(input.email);
  const profiles = readAgentProfiles();
  const profileIndex = profiles.findIndex(
    (profile) => normalizeEmail(profile.email) === normalizedEmail
  );
  if (profileIndex < 0) {
    return null;
  }

  const existingProfile = profiles[profileIndex];
  const listingIndex = existingProfile.listings.findIndex((entry) => entry.id === input.listingId);
  if (listingIndex < 0) {
    return null;
  }

  const normalizedRooms = normalizeRoomTypes(input.rooms);
  const listingTotalRooms = normalizedRooms.reduce(
    (sum, room) => sum + Math.max(0, Number(room.totalRooms) || 0),
    0
  );
  const now = new Date().toISOString();
  const nextListings = existingProfile.listings.map((entry, index) => {
    if (index !== listingIndex) {
      return entry;
    }

    return {
      ...entry,
      listing: normalizeListingDetails(input.listing),
      rooms: normalizedRooms,
      totalRoomsSnapshot: listingTotalRooms,
      availableRooms:
        entry.status === 'live'
          ? Math.min(
              Math.max(0, entry.availableRooms ?? listingTotalRooms),
              listingTotalRooms
            )
          : listingTotalRooms,
    };
  });

  const nextProfile: StoredAgentProfile = {
    ...existingProfile,
    listings: nextListings,
    updatedAt: now,
  };

  const nextProfiles = profiles.map((profile, index) => (index === profileIndex ? nextProfile : profile));
  saveAgentProfiles(nextProfiles);
  return nextProfile;
}

export function remapAgentListingIdForEmail(input: RemapListingIdInput): StoredAgentProfile | null {
  const normalizedEmail = normalizeEmail(input.email);
  const fromListingId = input.fromListingId.trim();
  const toListingId = input.toListingId.trim();
  if (!fromListingId || !toListingId) {
    return null;
  }

  const profiles = readAgentProfiles();
  const profileIndex = profiles.findIndex(
    (profile) => normalizeEmail(profile.email) === normalizedEmail
  );
  if (profileIndex < 0) {
    return null;
  }

  const existingProfile = profiles[profileIndex];
  const listingIndex = existingProfile.listings.findIndex((entry) => entry.id === fromListingId);
  if (listingIndex < 0) {
    return null;
  }

  const duplicateIndex = existingProfile.listings.findIndex((entry) => entry.id === toListingId);
  const now = new Date().toISOString();

  const remappedListing = {
    ...existingProfile.listings[listingIndex],
    id: toListingId,
  };

  let nextListings = existingProfile.listings.filter((_, index) => index !== listingIndex);
  if (duplicateIndex >= 0) {
    nextListings = nextListings.filter((entry) => entry.id !== toListingId);
  }
  nextListings.unshift(remappedListing);

  const nextProfile: StoredAgentProfile = {
    ...existingProfile,
    listings: nextListings,
    updatedAt: now,
  };

  const nextProfiles = profiles.map((profile, index) => (index === profileIndex ? nextProfile : profile));
  saveAgentProfiles(nextProfiles);
  return nextProfile;
}

export function removeAgentListingForEmail(input: RemoveListingInput): StoredAgentProfile | null {
  const normalizedEmail = normalizeEmail(input.email);
  const normalizedListingId = input.listingId.trim();
  if (!normalizedListingId) {
    return null;
  }

  const profiles = readAgentProfiles();
  const profileIndex = profiles.findIndex(
    (profile) => normalizeEmail(profile.email) === normalizedEmail
  );
  if (profileIndex < 0) {
    return null;
  }

  const existingProfile = profiles[profileIndex];
  const nextListings = existingProfile.listings.filter((entry) => entry.id !== normalizedListingId);
  if (nextListings.length === existingProfile.listings.length) {
    return null;
  }

  const nextProfile: StoredAgentProfile = {
    ...existingProfile,
    listings: nextListings,
    updatedAt: new Date().toISOString(),
  };

  const nextProfiles = profiles.map((profile, index) => (index === profileIndex ? nextProfile : profile));
  saveAgentProfiles(nextProfiles);
  return nextProfile;
}

function mapServerStatusToAgentStatus(
  status: 'active' | 'pending' | 'rejected' | 'draft' | 'booked' | 'halted' | 'expired'
): StoredAgentListing['status'] {
  if (status === 'rejected') {
    return 'rejected';
  }
  if (status === 'halted') {
    return 'halted';
  }
  if (status === 'booked') {
    return 'booked';
  }
  if (status === 'expired') {
    return 'expired';
  }
  if (status === 'draft' || status === 'pending') {
    return 'draft';
  }
  return 'live';
}

export function syncAgentListingStatusesForEmail(input: SyncListingStatusInput): StoredAgentProfile | null {
  const normalizedEmail = normalizeEmail(input.email);
  const profiles = readAgentProfiles();
  const profileIndex = profiles.findIndex(
    (profile) => normalizeEmail(profile.email) === normalizedEmail
  );
  if (profileIndex < 0) {
    return null;
  }

  const existingProfile = profiles[profileIndex];
  const statusByListingKey = new Map<string, {
    status: StoredAgentListing['status'];
    haltReason?: string;
    availableRooms: number;
    totalRoomsSnapshot: number;
  }>();
  input.statuses
    .filter((item) => item && typeof item.id === 'string')
    .forEach((item) => {
      const nextMeta = {
        status: mapServerStatusToAgentStatus(item.status),
        haltReason:
          item.status === 'halted' && typeof item.haltReason === 'string'
            ? item.haltReason.trim() || undefined
            : undefined,
        availableRooms: Math.max(0, Number(item.available) || 0),
        totalRoomsSnapshot: Math.max(0, Number(item.totalRooms) || 0),
      };
      statusByListingKey.set(item.id, nextMeta);
      if (typeof item.externalRef === 'string' && item.externalRef.trim()) {
        statusByListingKey.set(item.externalRef.trim(), nextMeta);
      }
      if (typeof item.name === 'string' && item.name.trim()) {
        statusByListingKey.set(normalizeLookupKey(item.name), nextMeta);
      }
    });

  let changed = false;
  const nextListings = existingProfile.listings.map((entry) => {
    const nextMeta =
      statusByListingKey.get(entry.id) ||
      statusByListingKey.get(normalizeLookupKey(entry.listing.hostelName || ''));
    if (!nextMeta) {
      return entry;
    }
    const nextStatus = nextMeta.status;
    const nextReason = nextMeta.haltReason;
    const nextAvailable = nextMeta.availableRooms;
    const nextTotal = nextMeta.totalRoomsSnapshot;
    const hasReasonChanged = (entry.haltReason || '') !== (nextReason || '');
    const hasAvailableChanged = (entry.availableRooms || 0) !== nextAvailable;
    const hasTotalChanged = (entry.totalRoomsSnapshot || 0) !== nextTotal;
    if (nextStatus === entry.status && !hasReasonChanged && !hasAvailableChanged && !hasTotalChanged) {
      return entry;
    }
    changed = true;
    return {
      ...entry,
      status: nextStatus,
      haltReason: nextReason,
      availableRooms: nextAvailable,
      totalRoomsSnapshot: nextTotal,
    };
  });

  if (!changed) {
    return null;
  }

  const nextProfile: StoredAgentProfile = {
    ...existingProfile,
    listings: nextListings,
    updatedAt: new Date().toISOString(),
  };

  const nextProfiles = profiles.map((profile, index) => (index === profileIndex ? nextProfile : profile));
  saveAgentProfiles(nextProfiles);
  return nextProfile;
}

export function updateAgentProfileForEmail(input: UpdateProfileInput): StoredAgentProfile {
  const normalizedEmail = normalizeEmail(input.email);
  const now = new Date().toISOString();
  const profiles = readAgentProfiles();
  const profileIndex = profiles.findIndex(
    (profile) => normalizeEmail(profile.email) === normalizedEmail
  );

  const existingProfile =
    profileIndex >= 0
      ? profiles[profileIndex]
      : {
          email: normalizedEmail,
          fullName: input.fullName.trim() || 'Agent',
          avatar: input.avatar?.trim() || undefined,
          agency: null,
          listings: [],
          updatedAt: now,
        };

  const normalizedAgency = normalizeAgencyProfile(input.agency);
  const nextProfile: StoredAgentProfile = {
    ...existingProfile,
    email: normalizedEmail,
    fullName: input.fullName.trim() || existingProfile.fullName || 'Agent',
    avatar: input.avatar?.trim() || existingProfile.avatar || undefined,
    agency: {
      ...normalizedAgency,
      schools: [...normalizedAgency.schools],
    },
    updatedAt: now,
  };

  const nextProfiles =
    profileIndex >= 0
      ? profiles.map((profile, index) => (index === profileIndex ? nextProfile : profile))
      : [nextProfile, ...profiles];
  saveAgentProfiles(nextProfiles);

  const accounts = readStoredAccounts();
  const nextAccounts = accounts.map((account) =>
    normalizeEmail(account.email) === normalizedEmail
      ? {
          ...account,
          fullName: nextProfile.fullName,
          avatar: nextProfile.avatar,
        }
      : account
  );
  saveStoredAccounts(nextAccounts);

  return nextProfile;
}
