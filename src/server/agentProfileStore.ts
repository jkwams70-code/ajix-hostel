import { promises as fs } from 'fs';
import path from 'path';

type AgentListingDetails = {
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

type AgentRoomType = {
  id: string;
  type: string;
  price: string;
  period: string;
  capacity: number;
  totalRooms: number;
  amenities: string[];
  photos: string[];
};

type StoredAgentListing = {
  id: string;
  createdAt: string;
  status: 'pending_review' | 'active' | 'archived' | 'rejected';
  haltReason?: string;
  availableRooms: number;
  totalRoomsSnapshot: number;
  listing: AgentListingDetails;
  rooms: AgentRoomType[];
};

type AgentAgencyProfile = {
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

type StoredAgentProfile = {
  email: string;
  fullName: string;
  avatar?: string;
  agency: AgentAgencyProfile | null;
  listings: StoredAgentListing[];
  updatedAt: string;
};

type AgentProfileStore = {
  version: 1;
  profiles: StoredAgentProfile[];
  updatedAt: string;
};

const STORE_DIR = path.join(process.cwd(), '.ajix-data');
const STORE_PATH = path.join(STORE_DIR, 'agent-profile-store.json');

let cache: AgentProfileStore | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function cloneStore(store: AgentProfileStore): AgentProfileStore {
  return {
    ...store,
    profiles: store.profiles.map((profile) => ({
      ...profile,
      listings: profile.listings.map((listing) => ({
        ...listing,
        rooms: [...listing.rooms],
        listing: { ...listing.listing, rules: [...listing.listing.rules], photos: [...listing.listing.photos] },
      })),
      agency: profile.agency
        ? {
            ...profile.agency,
            schools: [...profile.agency.schools],
            idImage: profile.agency.idImage,
          }
        : null,
    })),
  };
}

function isValidStoredProfile(value: unknown): value is StoredAgentProfile {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.email === 'string' &&
    typeof candidate.fullName === 'string' &&
    (typeof candidate.avatar === 'undefined' || typeof candidate.avatar === 'string') &&
    (candidate.agency === null || (typeof candidate.agency === 'object' && candidate.agency !== null)) &&
    Array.isArray(candidate.listings) &&
    typeof candidate.updatedAt === 'string'
  );
}

async function writeStore(store: AgentProfileStore) {
  await fs.mkdir(STORE_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

async function loadStore(): Promise<AgentProfileStore> {
  if (cache) {
    return cloneStore(cache);
  }

  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AgentProfileStore>;
    const profiles = Array.isArray(parsed.profiles)
      ? parsed.profiles.filter(isValidStoredProfile).map((profile) => ({
          ...profile,
          email: normalizeEmail(profile.email),
        }))
      : [];

    cache = {
      version: 1,
      profiles,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso(),
    };
  } catch {
    cache = {
      version: 1,
      profiles: [],
      updatedAt: nowIso(),
    };
    await writeStore(cache);
  }

  return cloneStore(cache);
}

async function commitStore(nextStore: AgentProfileStore) {
  cache = cloneStore(nextStore);
  writeQueue = writeQueue.then(() => writeStore(nextStore)).catch(() => undefined);
  await writeQueue;
}

async function mutateStore(mutator: (store: AgentProfileStore) => void) {
  const store = await loadStore();
  mutator(store);
  store.updatedAt = nowIso();
  await commitStore(store);
}

export async function getAgentProfileByEmail(emailInput: string): Promise<StoredAgentProfile | null> {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return null;
  }

  const store = await loadStore();
  return store.profiles.find((profile) => profile.email === email) || null;
}

export async function saveAgentProfile(profile: StoredAgentProfile): Promise<void> {
  await mutateStore((store) => {
    const index = store.profiles.findIndex((p) => p.email === profile.email);
    if (index >= 0) {
      store.profiles[index] = profile;
    } else {
      store.profiles.push(profile);
    }
  });
}

export async function listAgentProfiles(): Promise<StoredAgentProfile[]> {
  const store = await loadStore();
  return store.profiles.map((profile) => ({
    ...profile,
    listings: profile.listings.map((listing) => ({
      ...listing,
      rooms: [...listing.rooms],
      listing: {
        ...listing.listing,
        rules: [...listing.listing.rules],
        photos: [...listing.listing.photos],
      },
    })),
    agency: profile.agency
      ? {
          ...profile.agency,
          schools: [...profile.agency.schools],
          idImage: profile.agency.idImage,
        }
      : null,
  }));
}
