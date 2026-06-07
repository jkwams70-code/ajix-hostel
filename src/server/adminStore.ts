import { promises as fs } from 'fs';
import path from 'path';
import { hostelListings, schoolCatalog, type HostelListing } from '@/data/hostels';
import {
  DEFAULT_PRICE_PERIOD,
  normalizePricePeriod,
  normalizeSchoolList,
  normalizeSchoolName,
} from '@/lib/listingOptions';
import {
  clearAgentAuthAccountDeletion,
  listAgentAuthAccounts,
  markAgentAuthAccountDeleted,
  purgeExpiredAgentAuthAccounts,
  scheduleAgentAuthAccountDeletion,
} from '@/server/agentAuthStore';
import { listAgentProfiles } from '@/server/agentProfileStore';
import { getStudentAdminSnapshot } from '@/server/studentAuthStore';
import { listSupportThreadsForUser, upsertAdminSupportNotice } from '@/server/supportStore';
import {
  evaluateSubscriptionRecord,
  getAgentSubscriptionSnapshot,
  listLatestAgentSubscriptions,
  listRecentAgentRenewalRequests,
} from '@/server/monetizationStore';
import {
  findAgentPlanByLabel,
  getAgentPlanCapacity,
} from '@/lib/monetizationPlans';

export type PublicHostelListing = HostelListing & {
  agentId: string;
  photos?: string[];
  roomDetails?: PublicRoomDetail[];
};

export type PublicRoomDetail = {
  id: string;
  type: string;
  price: string;
  period: string;
  totalRooms: number;
  amenities: string[];
  photos: string[];
};

export type PublicAgentListing = {
  id: string;
  name: string;
  school: string;
  location: string;
  distance: string;
  price: string;
  period: string;
  rating: number | null;
  reviewCount: number;
  roomTypes: string[];
  amenities: string[];
  rules: string[];
  roomDetails: PublicRoomDetail[];
  available: number;
  totalRooms: number;
  image: string;
  photos?: string[];
  imageAlt: string;
  verified: boolean;
  status: AdminListingStatus;
  haltReason?: string;
};

export type PublicAgentProfile = {
  id: string;
  name: string;
  avatar?: string;
  phone: string;
  whatsapp: string;
  verified: boolean;
  status: AdminAgentStatus;
  schools: string[];
  totalListings: number;
  avgRating: number | null;
  totalReviews: number;
  joinDate: string;
  lastActivityAt: string;
  listings: PublicAgentListing[];
};

export type AdminListingStatus = 'active' | 'pending' | 'rejected' | 'draft' | 'booked' | 'halted' | 'expired';
export type AdminAgentStatus = 'active' | 'suspended' | 'pending';
export type AdminActivityType =
  | 'approval'
  | 'rejection'
  | 'new-listing'
  | 'new-agent'
  | 'agent-update'
  | 'halt'
  | 'flag'
  | 'school'
  | 'booking'
  | 'session';

export type AdminBookingStatus = 'pending' | 'accepted' | 'released' | 'rejected' | 'cancelled';
export type AdminBookingRoomSelection = {
  roomId: string;
  roomType: string;
  quantity: number;
  unitPrice: number | null;
  period: string;
  subtotal: number | null;
};

export type AdminListingRecord = {
  id: string;
  name: string;
  school: string;
  location: string;
  distance: string;
  price: string;
  period: string;
  rating: number | null;
  reviewCount: number;
  roomTypes: string[];
  amenities: string[];
  rules: string[];
  roomDetails: PublicRoomDetail[];
  available: number;
  totalRooms: number;
  verified: boolean;
  status: AdminListingStatus;
  haltReason?: string;
  flagged: boolean;
  source: 'catalog' | 'agent';
  externalRef?: string;
  submittedAt: string;
  updatedAt: string;
  image: string;
  photos?: string[];
  imageAlt: string;
  tag: string | null;
  tagColor: string;
  agentId: string;
  agentName: string;
  agentAvatar?: string;
  agentPhone: string;
  agentWhatsApp: string;
  agentEmail: string;
};

export type AdminAgentRecord = {
  id: string;
  name: string;
  avatar?: string;
  email: string;
  phone: string;
  schools: string[];
  listings: number;
  verified: boolean;
  status: AdminAgentStatus;
  flagged: boolean;
  flagReason?: string;
  suspendReason?: string;
  accountState?: 'active' | 'pending_delete' | 'deleted';
  deleteRequestedAt?: string;
  deleteDueAt?: string;
  deleteReason?: string;
  deletedAt?: string;
  purgeAt?: string;
  joinDate: string;
  avgRating: number | null;
  lastActivityAt: string;
};

export type ArchivedAgentRecord = AdminAgentRecord & {
  archivedAt: string;
};

export type ArchivedListingRecord = AdminListingRecord & {
  archivedAt: string;
  deletedAgentEmail: string;
  deletedAgentName: string;
  deletionReason?: string;
  purgeAt?: string;
};

export type ArchivedBookingRecord = AdminBookingRecord & {
  archivedAt: string;
  deletedAgentEmail: string;
  deletedAgentName: string;
  deletionReason?: string;
  purgeAt?: string;
};

export type AdminActivityRecord = {
  id: string;
  type: AdminActivityType;
  message: string;
  sub: string;
  createdAt: string;
};

export type AdminBookingRecord = {
  id: string;
  listingId: string;
  listingName: string;
  agentId: string;
  agentEmail: string;
  studentEmail?: string;
  roomType: string;
  roomSelections: AdminBookingRoomSelection[];
  requestedRooms: number;
  totalAmount: number | null;
  studentName: string;
  studentPhone: string;
  note: string;
  status: AdminBookingStatus;
  createdAt: string;
  updatedAt: string;
  respondedAt?: string;
};

type AdminStore = {
  version: 1;
  listings: AdminListingRecord[];
  agents: AdminAgentRecord[];
  bookings: AdminBookingRecord[];
  archivedAgents: ArchivedAgentRecord[];
  archivedListings: ArchivedListingRecord[];
  archivedBookings: ArchivedBookingRecord[];
  schools: string[];
  activities: AdminActivityRecord[];
  updatedAt: string;
};

type SubmitListingInput = {
  externalRef?: string;
  account: {
    fullName: string;
    email: string;
    avatar?: string;
  };
  agency: {
    agencyName: string;
    phone: string;
    whatsapp: string;
    bio: string;
    schools: string[];
    city: string;
  };
  listing: {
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
  rooms: {
    id: string;
    type: string;
    price: string;
    period: string;
    capacity: number;
    totalRooms: number;
    amenities: string[];
    photos: string[];
  }[];
};

type UpdateAgentListingInput = {
  accountEmail: string;
  listingId: string;
  externalRef?: string;
  listing: {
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
  rooms: {
    id: string;
    type: string;
    price: string;
    period: string;
    capacity: number;
    totalRooms: number;
    amenities: string[];
    photos: string[];
  }[];
};

type UpdateAgentProfileInput = {
  accountEmail: string;
  fullName: string;
  avatar?: string;
  agency: {
    agencyName: string;
    phone: string;
    whatsapp: string;
    bio: string;
    schools: string[];
    city: string;
  };
};

type SyncAgentProfileListingsInput = UpdateAgentProfileInput & {
  listings: Array<{
    id: string;
    createdAt: string;
    status: 'pending_review' | 'active' | 'draft' | 'halted' | 'rejected' | 'expired' | 'booked';
    haltReason?: string;
    availableRooms?: number;
    totalRoomsSnapshot?: number;
    listing: {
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
    rooms: {
      id: string;
      type: string;
      price: string;
      period: string;
      capacity: number;
      totalRooms: number;
      amenities: string[];
      photos: string[];
    }[];
  }>;
};

type DeleteAgentListingInput = {
  accountEmail: string;
  listingId: string;
  externalRef?: string;
};

type SubmitBookingRequestInput = {
  listingId: string;
  roomType: string;
  studentEmail?: string;
  roomSelections?: Array<{
    roomId?: string;
    roomType?: string;
    quantity?: number;
    unitPrice?: number | null;
    period?: string;
    subtotal?: number | null;
  }>;
  studentName: string;
  studentPhone: string;
  note?: string;
};

type RespondToBookingInput = {
  bookingId: string;
  agentEmail: string;
  action: 'accept' | 'release' | 'reject' | 'cancel';
};

const STORE_DIR = path.join(process.cwd(), '.ajix-data');
const STORE_PATH = path.join(STORE_DIR, 'admin-store.json');
const DEFAULT_IMAGE =
  'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1200&q=70';
const DEFAULT_IMAGE_ALT = 'Student hostel building in Ghana';
const MAX_ACTIVITY_ITEMS = 250;

let cache: AdminStore | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nowIso(): string {
  return new Date().toISOString();
}

function addDaysIso(baseIso: string, days: number): string {
  const date = new Date(baseIso);
  if (Number.isNaN(date.getTime())) {
    return baseIso;
  }
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function addMonthsIso(baseIso: string, months: number): string {
  const date = new Date(baseIso);
  if (Number.isNaN(date.getTime())) {
    return baseIso;
  }
  date.setMonth(date.getMonth() + months);
  return date.toISOString();
}

function parseDateOrNull(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function isAdminHoldReason(value: string | null | undefined): boolean {
  const reason = String(value || '').trim();
  return reason === 'Agent suspended by admin' || reason === 'Agent deleted by admin';
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function normalizePhoneDigits(value: string): string {
  return value.replace(/[^\d]/g, '');
}

function parsePriceNumeric(price: string): number {
  const numeric = Number.parseInt(price.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(numeric) ? numeric : 0;
}

function normalizeBookingRoomSelections(
  rawSelections: SubmitBookingRequestInput['roomSelections'],
  listing: AdminListingRecord,
  fallbackRoomType: string
): AdminBookingRoomSelection[] {
  const roomById = new Map(listing.roomDetails.map((room) => [room.id, room]));
  const roomByType = new Map(
    listing.roomDetails.map((room) => [room.type.trim().toLowerCase(), room] as const)
  );
  const normalized = new Map<string, AdminBookingRoomSelection>();

  for (const selection of Array.isArray(rawSelections) ? rawSelections : []) {
    const quantity = Math.max(0, Math.floor(Number(selection?.quantity || 0)));
    if (quantity <= 0) {
      continue;
    }

    const roomId = selection?.roomId?.trim() || '';
    const roomTypeInput = selection?.roomType?.trim() || '';
    const matchedRoom =
      (roomId ? roomById.get(roomId) : undefined) ||
      (roomTypeInput ? roomByType.get(roomTypeInput.toLowerCase()) : undefined);
    const resolvedRoomId = roomId || matchedRoom?.id || `any-room-${slugify(roomTypeInput || fallbackRoomType || 'room')}`;
    const resolvedRoomType = matchedRoom?.type || roomTypeInput || fallbackRoomType || 'Any room';

    const unitPriceFromInput =
      typeof selection?.unitPrice === 'number' && Number.isFinite(selection.unitPrice)
        ? Math.max(0, Math.round(selection.unitPrice))
        : null;
    const unitPriceFromListing = matchedRoom ? parsePriceNumeric(matchedRoom.price) : 0;
    const resolvedUnitPrice = unitPriceFromInput ?? (unitPriceFromListing > 0 ? unitPriceFromListing : null);

    const subtotalFromInput =
      typeof selection?.subtotal === 'number' && Number.isFinite(selection.subtotal)
        ? Math.max(0, Math.round(selection.subtotal))
        : null;
    const resolvedSubtotal =
      subtotalFromInput ?? (resolvedUnitPrice !== null ? resolvedUnitPrice * quantity : null);

    const normalizedPeriod =
      selection?.period?.trim() || matchedRoom?.period || listing.period || DEFAULT_PRICE_PERIOD;
    const key = `${resolvedRoomId}::${resolvedRoomType}`;
    const existing = normalized.get(key);
    if (existing) {
      existing.quantity += quantity;
      if (existing.subtotal !== null && resolvedSubtotal !== null) {
        existing.subtotal += resolvedSubtotal;
      } else {
        existing.subtotal = null;
      }
      continue;
    }

    normalized.set(key, {
      roomId: resolvedRoomId,
      roomType: resolvedRoomType,
      quantity,
      unitPrice: resolvedUnitPrice,
      period: normalizedPeriod,
      subtotal: resolvedSubtotal,
    });
  }

  const selections = Array.from(normalized.values());
  if (selections.length > 0) {
    return selections;
  }

  return [
    {
      roomId: 'any-room',
      roomType: fallbackRoomType || 'Any room',
      quantity: 1,
      unitPrice: null,
      period: listing.period || DEFAULT_PRICE_PERIOD,
      subtotal: null,
    },
  ];
}

function summarizeBookingSelections(selections: AdminBookingRoomSelection[]): string {
  if (!Array.isArray(selections) || selections.length === 0) {
    return 'Any room';
  }
  return selections
    .map((selection) =>
      selection.quantity > 1 ? `${selection.roomType} x${selection.quantity}` : selection.roomType
    )
    .join(', ');
}

function normalizeStoredBooking(booking: AdminBookingRecord): AdminBookingRecord {
  const roomSelections = Array.isArray(booking.roomSelections)
    ? booking.roomSelections
        .map((selection) => ({
          roomId: selection?.roomId?.trim() || `any-room-${slugify(selection?.roomType || 'room')}`,
          roomType: selection?.roomType?.trim() || booking.roomType || 'Any room',
          quantity: Math.max(0, Math.floor(Number(selection?.quantity || 0))),
          unitPrice:
            typeof selection?.unitPrice === 'number' && Number.isFinite(selection.unitPrice)
              ? Math.max(0, Math.round(selection.unitPrice))
              : null,
          period: selection?.period?.trim() || DEFAULT_PRICE_PERIOD,
          subtotal:
            typeof selection?.subtotal === 'number' && Number.isFinite(selection.subtotal)
              ? Math.max(0, Math.round(selection.subtotal))
              : null,
        }))
        .filter((selection) => selection.quantity > 0)
    : [];

  const normalizedSelections =
    roomSelections.length > 0
      ? roomSelections
      : [
          {
            roomId: 'any-room',
            roomType: booking.roomType || 'Any room',
            quantity: Math.max(1, Math.floor(Number(booking.requestedRooms || 1))),
            unitPrice: null,
            period: DEFAULT_PRICE_PERIOD,
            subtotal: null,
          },
        ];
  const requestedRooms = normalizedSelections.reduce((sum, selection) => sum + selection.quantity, 0);
  const totalAmountFromSubtotals = normalizedSelections.every((selection) => selection.subtotal !== null)
    ? normalizedSelections.reduce((sum, selection) => sum + (selection.subtotal || 0), 0)
    : null;
  const totalAmount =
    typeof booking.totalAmount === 'number' && Number.isFinite(booking.totalAmount)
      ? Math.max(0, Math.round(booking.totalAmount))
      : totalAmountFromSubtotals;

  return {
    ...booking,
    roomType: booking.roomType || summarizeBookingSelections(normalizedSelections),
    roomSelections: normalizedSelections,
    requestedRooms: Math.max(1, requestedRooms),
    totalAmount,
  };
}

function humanizeRelativeTime(createdAt: string): string {
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) {
    return 'Unknown';
  }

  const deltaSeconds = Math.max(0, Math.floor((Date.now() - created) / 1000));
  if (deltaSeconds < 60) {
    return `${deltaSeconds}s ago`;
  }
  const minutes = Math.floor(deltaSeconds / 60);
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function listingStatusFromCatalog(hostel: HostelListing): AdminListingStatus {
  if (hostel.available <= 0) {
    return 'booked';
  }
  return 'active';
}

function deriveAgentId(phone: string, email: string, fallbackName: string): string {
  const digits = normalizePhoneDigits(phone);
  if (digits) {
    return `agent-${digits.slice(-10)}`;
  }

  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail) {
    return `agent-${slugify(normalizedEmail)}`;
  }

  return `agent-${slugify(fallbackName || 'agent')}`;
}

function normalizePhotoList(...photoGroups: Array<string[] | undefined>): string[] {
  return Array.from(
    new Set(
      photoGroups
        .flatMap((group) => (Array.isArray(group) ? group : []))
        .map((photo) => photo.trim())
        .filter(Boolean)
    )
  );
}

function normalizeRulesList(rules: string[] | undefined): string[] {
  return Array.from(
    new Set((Array.isArray(rules) ? rules : []).map((rule) => rule.trim()).filter(Boolean))
  );
}

function normalizeRoomDetails(
  rooms: Array<{
    id: string;
    type: string;
    price: string;
    period?: string;
    totalRooms: number;
    amenities: string[];
    photos?: string[];
  }>
): PublicRoomDetail[] {
  const seenTypes = new Set<string>();
  const normalized: PublicRoomDetail[] = [];

  for (const room of rooms) {
    const type = room.type.trim();
    if (!type || seenTypes.has(type)) {
      continue;
    }

    seenTypes.add(type);
    normalized.push({
      id: room.id?.trim() || `room-${Date.now()}-${normalized.length + 1}`,
      type,
      price: room.price.trim(),
      period: normalizePricePeriod(room.period || DEFAULT_PRICE_PERIOD),
      totalRooms: Math.max(0, Number(room.totalRooms) || 0),
      amenities: Array.from(
        new Set((Array.isArray(room.amenities) ? room.amenities : []).map((amenity) => amenity.trim()).filter(Boolean))
      ),
      photos: normalizePhotoList(room.photos),
    });
  }

  return normalized;
}

function normalizeStoreSchools(store: AdminStore): boolean {
  let changed = false;

  for (const listing of store.listings) {
    const normalizedSchool = normalizeSchoolName(listing.school);
    if (normalizedSchool && listing.school !== normalizedSchool) {
      listing.school = normalizedSchool;
      changed = true;
    }
  }

  const nextSchools = normalizeSchoolList([
    ...schoolCatalog.map((school) => school.shortName),
    ...store.schools,
    ...store.listings.map((listing) => listing.school),
  ]);
  const currentSchools = Array.isArray(store.schools) ? store.schools : [];
  if (currentSchools.join('|') !== nextSchools.join('|')) {
    store.schools = nextSchools;
    changed = true;
  }

  return changed;
}

function toAdminListingRecord(hostel: HostelListing, index: number): AdminListingRecord {
  const createdDate = new Date(Date.now() - index * 24 * 60 * 60 * 1000).toISOString();
  const phone = hostel.agentPhone || '';
  const agentEmail = `${slugify(hostel.agentName || `agent-${index + 1}`)}@ajix-agent.local`;
  const agentId = deriveAgentId(phone, agentEmail, hostel.agentName);
  const photos = normalizePhotoList(hostel.photos, [hostel.image]);
  const image = photos[0] || hostel.image || DEFAULT_IMAGE;
  const roomDetails: PublicRoomDetail[] = hostel.roomTypes.map((roomType, roomIndex) => ({
    id: `catalog-room-${hostel.id}-${roomIndex + 1}`,
    type: roomType,
    price: hostel.price.replace(/^GHS\s*/i, '').trim(),
    period: normalizePricePeriod(hostel.period || DEFAULT_PRICE_PERIOD),
    totalRooms:
      roomIndex === 0
        ? Math.max(0, hostel.totalRooms - Math.max(0, hostel.roomTypes.length - 1))
        : 1,
    amenities: [...hostel.amenities],
    photos,
  }));

  return {
    id: hostel.id,
    name: hostel.name,
    school: normalizeSchoolName(hostel.school),
    location: hostel.location,
    distance: hostel.distance,
    price: hostel.price,
    period: normalizePricePeriod(hostel.period || DEFAULT_PRICE_PERIOD),
    rating: hostel.rating,
    reviewCount: hostel.reviewCount,
    roomTypes: [...hostel.roomTypes],
    amenities: [...hostel.amenities],
    rules: normalizeRulesList(hostel.rules),
    roomDetails,
    available: hostel.available,
    totalRooms: hostel.totalRooms,
    verified: hostel.verified,
    status: listingStatusFromCatalog(hostel),
    flagged: false,
    source: 'catalog',
    externalRef: undefined,
    submittedAt: createdDate,
    updatedAt: createdDate,
    image,
    photos,
    imageAlt: hostel.imageAlt,
    tag: hostel.tag,
    tagColor: hostel.tagColor,
    agentId,
    agentName: hostel.agentName,
    agentAvatar: hostel.agentAvatar || undefined,
    agentPhone: phone,
    agentWhatsApp: hostel.agentWhatsApp || phone,
    agentEmail,
  };
}

function migrateListingPhotos(store: AdminStore): boolean {
  const catalogPhotosById = new Map(
    hostelListings.map((hostel) => [hostel.id, normalizePhotoList(hostel.photos, [hostel.image])])
  );

  let changed = false;
  for (const listing of store.listings) {
    const catalogPhotos = listing.source === 'catalog' ? catalogPhotosById.get(listing.id) : undefined;
    const nextPhotos = normalizePhotoList(listing.photos, catalogPhotos, [listing.image]);
    const normalizedPhotos = nextPhotos.length > 0 ? nextPhotos : [DEFAULT_IMAGE];
    const nextImage = normalizedPhotos[0];

    const currentPhotos = Array.isArray(listing.photos)
      ? listing.photos.map((photo) => photo.trim()).filter(Boolean)
      : [];

    if (currentPhotos.join('|') !== normalizedPhotos.join('|')) {
      listing.photos = normalizedPhotos;
      changed = true;
    }

    if (!listing.image || listing.image !== nextImage) {
      listing.image = nextImage;
      changed = true;
    }
  }

  return changed;
}

function migrateListingMetadata(store: AdminStore): boolean {
  let changed = false;

  for (const listing of store.listings) {
    const nextPeriod = normalizePricePeriod(listing.period || DEFAULT_PRICE_PERIOD);
    if (listing.period !== nextPeriod) {
      listing.period = nextPeriod;
      changed = true;
    }

    const nextRules = normalizeRulesList((listing as Partial<AdminListingRecord>).rules);
    const currentRules = Array.isArray((listing as Partial<AdminListingRecord>).rules)
      ? ((listing as Partial<AdminListingRecord>).rules as string[])
      : [];
    if (currentRules.join('|') !== nextRules.join('|')) {
      listing.rules = nextRules;
      changed = true;
    }

    const currentRoomDetails = Array.isArray((listing as Partial<AdminListingRecord>).roomDetails)
      ? ((listing as Partial<AdminListingRecord>).roomDetails as PublicRoomDetail[])
      : [];
    const fallbackRooms = listing.roomTypes.map((roomType, index) => ({
      id: `legacy-room-${listing.id}-${index + 1}`,
      type: roomType,
      price: listing.price.replace(/^GHS\s*/i, '').trim(),
      period: normalizePricePeriod(listing.period || DEFAULT_PRICE_PERIOD),
      totalRooms:
        index === 0
          ? Math.max(0, listing.totalRooms - Math.max(0, listing.roomTypes.length - 1))
          : 1,
      amenities: [...listing.amenities],
      photos: normalizePhotoList(listing.photos, [listing.image]),
    }));
    const nextRoomDetails = normalizeRoomDetails(
      currentRoomDetails.length > 0 ? currentRoomDetails : fallbackRooms
    );
    if (JSON.stringify(currentRoomDetails) !== JSON.stringify(nextRoomDetails)) {
      listing.roomDetails = nextRoomDetails;
      changed = true;
    }

    const nextRoomTypes = nextRoomDetails.map((room) => room.type);
    if (JSON.stringify(listing.roomTypes) !== JSON.stringify(nextRoomTypes)) {
      listing.roomTypes = nextRoomTypes;
      changed = true;
    }

    const nextAmenities = Array.from(
      new Set(nextRoomDetails.flatMap((room) => room.amenities).filter(Boolean))
    );
    if (JSON.stringify(listing.amenities) !== JSON.stringify(nextAmenities)) {
      listing.amenities = nextAmenities;
      changed = true;
    }

    const nextTotalRooms = nextRoomDetails.reduce((sum, room) => sum + Math.max(0, room.totalRooms), 0);
    if (listing.totalRooms !== nextTotalRooms) {
      listing.totalRooms = nextTotalRooms;
      if (listing.status !== 'active' && listing.status !== 'booked') {
        listing.available = nextTotalRooms;
      } else {
        listing.available = Math.min(Math.max(nextTotalRooms, 0), Math.max(listing.available, 0));
      }
      changed = true;
    }

    const nextCombinedPhotos = normalizePhotoList(
      listing.photos,
      ...nextRoomDetails.map((room) => room.photos),
      [listing.image]
    );
    if (JSON.stringify(listing.photos) !== JSON.stringify(nextCombinedPhotos)) {
      listing.photos = nextCombinedPhotos;
      changed = true;
    }
    if (nextCombinedPhotos[0] && listing.image !== nextCombinedPhotos[0]) {
      listing.image = nextCombinedPhotos[0];
      changed = true;
    }
  }

  return changed;
}

function migrateCatalogListingStatuses(store: AdminStore): boolean {
  let changed = false;

  for (const listing of store.listings) {
    if (listing.source !== 'catalog') {
      continue;
    }

    const nextStatus = listing.available <= 0 ? 'booked' : 'active';
    if (listing.status !== nextStatus) {
      listing.status = nextStatus;
      changed = true;
    }

    if (nextStatus === 'booked') {
      if (listing.tag !== 'Fully Booked' || listing.tagColor !== 'bg-red-500 text-white') {
        listing.tag = 'Fully Booked';
        listing.tagColor = 'bg-red-500 text-white';
        changed = true;
      }
      continue;
    }

    if (listing.tag === 'Fully Booked' || listing.tag === 'Pending Review' || listing.tag === 'Rejected') {
      listing.tag = null;
      listing.tagColor = '';
      changed = true;
    }
  }

  return changed;
}

function agentListingDuplicateKey(listing: AdminListingRecord): string {
  const agentEmail = normalizeEmail(listing.agentEmail || '');
  const hostelName = slugify(listing.name || '');
  const school = normalizeSchoolName(listing.school || '');
  const location = slugify(listing.location || '');
  return `${agentEmail}|${hostelName}|${school}|${location}`;
}

function mergeUniqueStrings(...groups: Array<string[] | undefined>): string[] {
  return Array.from(
    new Set(
      groups
        .flatMap((group) => (Array.isArray(group) ? group : []))
        .map((value) => value.trim())
        .filter(Boolean)
    )
  );
}

function migrateAgentDuplicateListings(store: AdminStore): boolean {
  let changed = false;
  const grouped = new Map<string, AdminListingRecord[]>();

  for (const listing of store.listings) {
    if (listing.source !== 'agent') {
      continue;
    }

    const key = agentListingDuplicateKey(listing);
    if (!key || key === '|||') {
      continue;
    }

    const bucket = grouped.get(key) || [];
    bucket.push(listing);
    grouped.set(key, bucket);
  }

  const dropIds = new Set<string>();
  for (const bucket of grouped.values()) {
    if (bucket.length <= 1) {
      continue;
    }

    const sorted = [...bucket].sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.submittedAt).getTime();
      const bTime = new Date(b.updatedAt || b.submittedAt).getTime();
      if (aTime !== bTime) {
        return bTime - aTime;
      }
      return b.submittedAt.localeCompare(a.submittedAt);
    });

    const keeper = sorted[0];
    const duplicates = sorted.slice(1);

    for (const duplicate of duplicates) {
      if (!keeper.externalRef && duplicate.externalRef) {
        keeper.externalRef = duplicate.externalRef;
      }
      keeper.photos = mergeUniqueStrings(keeper.photos, duplicate.photos, [keeper.image, duplicate.image]);
      if (keeper.photos.length > 0) {
        keeper.image = keeper.photos[0];
      }
      keeper.rules = mergeUniqueStrings(keeper.rules, duplicate.rules);
      keeper.amenities = mergeUniqueStrings(keeper.amenities, duplicate.amenities);
      keeper.roomTypes = mergeUniqueStrings(keeper.roomTypes, duplicate.roomTypes);
      keeper.available = Math.max(keeper.available, duplicate.available);
      keeper.totalRooms = Math.max(keeper.totalRooms, duplicate.totalRooms);
      dropIds.add(duplicate.id);
      changed = true;
    }
  }

  if (dropIds.size > 0) {
    store.listings = store.listings.filter((listing) => !dropIds.has(listing.id));
  }

  return changed;
}

function recalculateAgents(store: AdminStore) {
  const previousById = new Map(store.agents.map((agent) => [agent.id, agent]));
  const nextById = new Map<string, AdminAgentRecord>();

  for (const listing of store.listings) {
    const ratings = listing.rating && listing.rating > 0 ? [listing.rating] : [];
    const existing = nextById.get(listing.agentId);
    if (!existing) {
      const previous = previousById.get(listing.agentId);
      nextById.set(listing.agentId, {
        id: listing.agentId,
        name: listing.agentName,
        avatar: listing.agentAvatar || previous?.avatar,
        email: listing.agentEmail,
        phone: listing.agentPhone,
        schools: [listing.school],
        listings: listing.status === 'rejected' ? 0 : 1,
        verified: previous?.verified ?? listing.verified,
        flagged: previous?.flagged ?? false,
        flagReason: previous?.flagReason,
        suspendReason: previous?.suspendReason,
        accountState: previous?.accountState ?? 'active',
        deleteRequestedAt: previous?.deleteRequestedAt,
        deleteDueAt: previous?.deleteDueAt,
        deleteReason: previous?.deleteReason,
        deletedAt: previous?.deletedAt,
        purgeAt: previous?.purgeAt,
        status: previous?.status ?? 'active',
        joinDate: listing.submittedAt,
        avgRating: ratings.length > 0 ? ratings[0] : null,
        lastActivityAt: listing.updatedAt,
      });
      continue;
    }

    if (!existing.schools.includes(listing.school)) {
      existing.schools.push(listing.school);
    }

    if (!existing.avatar && listing.agentAvatar) {
      existing.avatar = listing.agentAvatar;
    }

    if (listing.status !== 'rejected') {
      existing.listings += 1;
    }

    if (listing.rating && listing.rating > 0) {
      const count = existing.avgRating ? existing.listings : 0;
      if (existing.avgRating === null) {
        existing.avgRating = listing.rating;
      } else {
        const previousRatingSum = existing.avgRating * Math.max(1, count);
        existing.avgRating = Number(
          ((previousRatingSum + listing.rating) / (Math.max(1, count) + 1)).toFixed(1)
        );
      }
    }

    if (new Date(listing.submittedAt).getTime() < new Date(existing.joinDate).getTime()) {
      existing.joinDate = listing.submittedAt;
    }

    if (new Date(listing.updatedAt).getTime() > new Date(existing.lastActivityAt).getTime()) {
      existing.lastActivityAt = listing.updatedAt;
    }
  }

  for (const agent of previousById.values()) {
    if (nextById.has(agent.id)) {
      continue;
    }
    nextById.set(agent.id, {
      ...agent,
      schools: Array.isArray(agent.schools) ? [...new Set(agent.schools)] : [],
    });
  }

  for (const agent of nextById.values()) {
    if (!agent.status) {
      agent.status = 'active';
    }
    if (!agent.accountState) {
      agent.accountState = 'active';
    }
    if (agent.status !== 'suspended' && agent.status !== 'pending') {
      agent.suspendReason = undefined;
    }
  }

  store.agents = Array.from(nextById.values()).sort((a, b) =>
    b.lastActivityAt.localeCompare(a.lastActivityAt)
  );
}

async function syncAuthAgentsIntoStore(store: AdminStore) {
  const authAccounts = await listAgentAuthAccounts();
  if (authAccounts.length === 0) {
    return false;
  }

  const agentByEmail = new Map(store.agents.map((agent) => [normalizeEmail(agent.email), agent]));
  let changed = false;

  for (const account of authAccounts) {
    const normalizedEmail = normalizeEmail(account.email);
    if (!normalizedEmail) {
      continue;
    }
    if (account.accountState === 'deleted') {
      continue;
    }

    const existing = agentByEmail.get(normalizedEmail);
    if (existing) {
      if (!existing.name && account.fullName) {
        existing.name = account.fullName;
        changed = true;
      }
      if (!existing.avatar && account.avatar) {
        existing.avatar = account.avatar;
        changed = true;
      }
      if (!existing.joinDate && account.createdAt) {
        existing.joinDate = account.createdAt;
        changed = true;
      }
      const nextAccountState =
        account.accountState === 'pending_delete' ? 'pending_delete' : 'active';
      if (existing.accountState !== nextAccountState) {
        existing.accountState = nextAccountState;
        changed = true;
      }
      const nextDeleteRequestedAt = account.deleteRequestedAt || undefined;
      const nextDeleteDueAt = account.deleteDueAt || undefined;
      const nextDeleteReason = account.deleteReason || undefined;
      const nextDeletedAt = account.deletedAt || undefined;
      const nextPurgeAt = account.purgeAt || undefined;
      if (
        existing.deleteRequestedAt !== nextDeleteRequestedAt ||
        existing.deleteDueAt !== nextDeleteDueAt ||
        existing.deleteReason !== nextDeleteReason ||
        existing.deletedAt !== nextDeletedAt ||
        existing.purgeAt !== nextPurgeAt
      ) {
        existing.deleteRequestedAt = nextDeleteRequestedAt;
        existing.deleteDueAt = nextDeleteDueAt;
        existing.deleteReason = nextDeleteReason;
        existing.deletedAt = nextDeletedAt;
        existing.purgeAt = nextPurgeAt;
        changed = true;
      }
      continue;
    }

    const nextAgent: AdminAgentRecord = {
      id: deriveAgentId(normalizedEmail, normalizedEmail, account.fullName || 'Agent'),
      name: account.fullName || 'Agent',
      avatar: account.avatar || undefined,
      email: normalizedEmail,
      phone: '',
      schools: [],
      listings: 0,
      verified: false,
      status: 'pending',
      flagged: false,
      joinDate: account.createdAt || nowIso(),
      avgRating: null,
      lastActivityAt: account.updatedAt || account.createdAt || nowIso(),
      accountState: account.accountState === 'pending_delete' ? 'pending_delete' : 'active',
      deleteRequestedAt: account.deleteRequestedAt || undefined,
      deleteDueAt: account.deleteDueAt || undefined,
      deleteReason: account.deleteReason || undefined,
      deletedAt: account.deletedAt || undefined,
      purgeAt: account.purgeAt || undefined,
    };

    store.agents.push(nextAgent);
    changed = true;
    pushActivity(
      store,
      'new-agent',
      `New agent registered: ${nextAgent.name}`,
      'Pending verification'
    );
  }

  if (changed) {
    store.agents.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
  }

  return changed;
}

async function syncAgentProfilesIntoStore(store: AdminStore) {
  const profiles = await listAgentProfiles();
  if (profiles.length === 0) {
    return false;
  }

  let changed = false;

  for (const profile of profiles) {
    const normalizedEmail = normalizeEmail(profile.email);
    if (!normalizedEmail) {
      continue;
    }

    const agentName = profile.agency?.agencyName?.trim() || profile.fullName?.trim() || 'Agent';
    const agentPhone = profile.agency?.phone?.trim() || normalizedEmail;
    const agentId = deriveAgentId(agentPhone, normalizedEmail, agentName);
    const nextSchools = normalizeSchoolList(profile.agency?.schools || []);

    for (const sourceListing of Array.isArray(profile.listings) ? profile.listings : []) {
      const roomDetails = normalizeRoomDetails(sourceListing.rooms || []);
      const totalRooms = roomDetails.reduce((sum, room) => sum + Math.max(0, room.totalRooms), 0);
      const availableRooms = Math.max(
        0,
        Number((sourceListing as { availableRooms?: number }).availableRooms ?? totalRooms) || 0
      );
      const nextSchool = normalizeSchoolName(sourceListing.listing?.school || nextSchools[0] || '');
      const nextLocation =
        sourceListing.listing?.address?.trim() || profile.agency?.city?.trim() || '';
      const nextDistance = sourceListing.listing?.distanceToCampus?.trim() || '';
      const nextName = sourceListing.listing?.hostelName?.trim() || 'Untitled Hostel';
      const normalizedPhotos = normalizePhotoList(
        sourceListing.listing?.photos || [],
        ...roomDetails.map((room) => room.photos)
      );
      const nextImage = normalizedPhotos[0] || DEFAULT_IMAGE;
      const sourceStatus = String(sourceListing.status || '').trim().toLowerCase();
      const nextStatus: AdminListingStatus =
        sourceStatus === 'active'
          ? 'active'
          : sourceStatus === 'booked'
            ? 'booked'
            : sourceStatus === 'halted'
              ? 'halted'
              : sourceStatus === 'rejected'
                ? 'rejected'
                : sourceStatus === 'expired'
                  ? 'expired'
                  : sourceStatus === 'pending_review'
                    ? 'pending'
                    : 'draft';
      const nextTag =
        nextStatus === 'active'
          ? 'Live'
          : nextStatus === 'booked'
            ? 'Fully Booked'
            : nextStatus === 'halted'
              ? 'Halted by Admin'
              : nextStatus === 'rejected'
                ? 'Rejected'
                : nextStatus === 'expired'
                  ? 'Expired'
                  : 'Draft';
      const nextTagColor =
        nextStatus === 'active'
          ? 'bg-emerald-500 text-white'
          : nextStatus === 'booked'
            ? 'bg-red-500 text-white'
            : nextStatus === 'halted'
              ? 'bg-slate-700 text-white'
              : nextStatus === 'rejected'
                ? 'bg-rose-500 text-white'
                : nextStatus === 'expired'
                  ? 'bg-orange-500 text-white'
                  : 'bg-slate-500 text-white';

      const existingIndex = store.listings.findIndex(
        (listing) =>
          listing.source === 'agent' &&
          normalizeEmail(listing.agentEmail) === normalizedEmail &&
          (listing.externalRef === sourceListing.id ||
            listing.id === sourceListing.id ||
            (listing.name.toLowerCase() === nextName.toLowerCase() &&
              normalizeSchoolName(listing.school) === nextSchool &&
              listing.location.toLowerCase() === nextLocation.toLowerCase()))
      );

      const nextListing: AdminListingRecord = {
        id: existingIndex >= 0 ? store.listings[existingIndex].id : sourceListing.id,
        name: nextName,
        school: nextSchool,
        location: nextLocation,
        distance: nextDistance,
        price: `GHS ${roomDetails[0]?.price || '0'}`,
        period: normalizePricePeriod(
          roomDetails[0]?.period || sourceListing.listing?.period || DEFAULT_PRICE_PERIOD
        ),
        rating: existingIndex >= 0 ? store.listings[existingIndex].rating : null,
        reviewCount: existingIndex >= 0 ? store.listings[existingIndex].reviewCount : 0,
        roomTypes: roomDetails.map((room) => room.type),
        amenities: Array.from(new Set(roomDetails.flatMap((room) => room.amenities).filter(Boolean))),
        rules: normalizeRulesList(sourceListing.listing?.rules || []),
        roomDetails,
        available: availableRooms,
        totalRooms,
        verified: existingIndex >= 0 ? store.listings[existingIndex].verified : false,
        status: nextStatus,
        haltReason: nextStatus === 'halted' ? sourceListing.haltReason?.trim() || undefined : undefined,
        flagged: existingIndex >= 0 ? store.listings[existingIndex].flagged : false,
        source: 'agent',
        externalRef: sourceListing.id,
        submittedAt:
          sourceListing.createdAt || (existingIndex >= 0 ? store.listings[existingIndex].submittedAt : nowIso()),
        updatedAt: nowIso(),
        image: nextImage,
        photos: normalizedPhotos.length > 0 ? normalizedPhotos : [nextImage],
        imageAlt: nextName,
        tag: nextTag,
        tagColor: nextTagColor,
        agentId,
        agentName,
        agentAvatar: profile.avatar || undefined,
        agentPhone,
        agentWhatsApp: profile.agency?.whatsapp?.trim() || agentPhone,
        agentEmail: normalizedEmail,
      };

      if (existingIndex >= 0) {
        store.listings[existingIndex] = {
          ...store.listings[existingIndex],
          ...nextListing,
          id: store.listings[existingIndex].id,
        };
      } else {
        store.listings.unshift(nextListing);
      }
      changed = true;
    }

    if (nextSchools.length > 0) {
      for (const school of nextSchools) {
        if (!store.schools.includes(school)) {
          store.schools.push(school);
          changed = true;
        }
      }
    }
  }

  if (changed) {
    normalizeStoreSchools(store);
    recalculateAgents(store);
  }

  return changed;
}

function appendArchivedAgent(
  store: AdminStore,
  agent: AdminAgentRecord,
  archivedAt: string
) {
  store.archivedAgents.unshift({
    ...agent,
    archivedAt,
    accountState: 'deleted',
    deletedAt: archivedAt,
  });
}

function appendArchivedListings(
  store: AdminStore,
  listings: AdminListingRecord[],
  payload: {
    archivedAt: string;
    deletedAgentEmail: string;
    deletedAgentName: string;
    deletionReason?: string;
  }
) {
  if (listings.length === 0) {
    return;
  }

  store.archivedListings.unshift(
    ...listings.map((listing) => ({
      ...listing,
      archivedAt: payload.archivedAt,
      deletedAgentEmail: payload.deletedAgentEmail,
      deletedAgentName: payload.deletedAgentName,
      deletionReason: payload.deletionReason,
    }))
  );
}

function appendArchivedBookings(
  store: AdminStore,
  bookings: AdminBookingRecord[],
  payload: {
    archivedAt: string;
    deletedAgentEmail: string;
    deletedAgentName: string;
    deletionReason?: string;
  }
) {
  if (bookings.length === 0) {
    return;
  }

  store.archivedBookings.unshift(
    ...bookings.map((booking) => ({
      ...booking,
      archivedAt: payload.archivedAt,
      deletedAgentEmail: payload.deletedAgentEmail,
      deletedAgentName: payload.deletedAgentName,
      deletionReason: payload.deletionReason,
    }))
  );
}

async function processPendingAgentDeletions(store: AdminStore) {
  const authAccounts = await listAgentAuthAccounts();
  if (authAccounts.length === 0) {
    return false;
  }

  const nowMs = Date.now();
  const dueAccounts = authAccounts.filter((account) => {
    if (account.accountState !== 'pending_delete') {
      return false;
    }
    const dueMs = parseDateOrNull(account.deleteDueAt);
    return dueMs !== null && dueMs <= nowMs;
  });

  let changed = false;
  let currentAgents = [...store.agents];
  let currentListings = [...store.listings];
  let currentBookings = [...store.bookings];

  if (dueAccounts.length > 0) {
    for (const account of dueAccounts) {
      const normalizedEmail = normalizeEmail(account.email);
      const agentIndex = currentAgents.findIndex((agent) => normalizeEmail(agent.email) === normalizedEmail);
      const archivedAt = nowIso();
      const deletionReason = account.deleteReason || 'Agent deleted by admin';

      const agentRecord =
        agentIndex >= 0
          ? currentAgents[agentIndex]
          : store.agents.find((agent) => normalizeEmail(agent.email) === normalizedEmail) || null;

      if (agentRecord) {
        appendArchivedAgent(store, agentRecord, archivedAt);
      }

      const agentListings = currentListings.filter(
        (listing) => listing.source === 'agent' && normalizeEmail(listing.agentEmail) === normalizedEmail
      );
      appendArchivedListings(store, agentListings, {
        archivedAt,
        deletedAgentEmail: account.email,
        deletedAgentName: agentRecord?.name || account.fullName,
        deletionReason,
      });
      currentListings = currentListings.filter(
        (listing) =>
          !(listing.source === 'agent' && normalizeEmail(listing.agentEmail) === normalizedEmail)
      );

      const agentBookings = currentBookings.filter(
        (booking) => normalizeEmail(booking.agentEmail) === normalizedEmail
      );
      appendArchivedBookings(store, agentBookings, {
        archivedAt,
        deletedAgentEmail: account.email,
        deletedAgentName: agentRecord?.name || account.fullName,
        deletionReason,
      });
      currentBookings = currentBookings.filter(
        (booking) => normalizeEmail(booking.agentEmail) !== normalizedEmail
      );

      if (agentIndex >= 0) {
        currentAgents.splice(agentIndex, 1);
      }

      await markAgentAuthAccountDeleted(account.email);
      pushActivity(
        store,
        'agent-update',
        `${agentRecord?.name || account.fullName} moved to archive`,
        `Archived agent, hostels, and bookings after the 24-hour deletion window`
      );
      changed = true;
    }

    if (changed) {
      store.agents = currentAgents;
      store.listings = currentListings;
      store.bookings = currentBookings;
      return true;
    }
  }

  return changed;
}

export async function upsertPendingAgentVerification(input: {
  accountEmail: string;
  fullName: string;
  avatar?: string;
  agency: {
    agencyName: string;
    phone: string;
    whatsapp: string;
    bio: string;
    schools: string[];
    city: string;
  };
}) {
  const normalizedEmail = normalizeEmail(input.accountEmail);
  if (!normalizedEmail) {
    return false;
  }

  const now = nowIso();
  const nextName = input.fullName.trim() || 'Agent';
  const nextAvatar = input.avatar?.trim() || undefined;
  const nextPhone = input.agency.phone.trim();
  const nextSchools = normalizeSchoolList(input.agency.schools);
  const nextId = deriveAgentId(nextPhone || normalizedEmail, normalizedEmail, nextName);

  await mutateStore((store) => {
    const emailIndex = store.agents.findIndex((agent) => normalizeEmail(agent.email) === normalizedEmail);
    const existing =
      emailIndex >= 0
        ? store.agents[emailIndex]
        : store.agents.find((agent) => agent.id === nextId) || null;

    const nextAgent: AdminAgentRecord = existing
      ? {
          ...existing,
          id: existing.id || nextId,
          name: nextName || existing.name || 'Agent',
          avatar: nextAvatar || existing.avatar,
          email: normalizedEmail,
          phone: nextPhone || existing.phone || normalizedEmail,
          schools: Array.from(new Set([...(existing.schools || []), ...nextSchools])).sort((a, b) =>
            a.localeCompare(b)
          ),
          verified: Boolean(existing.verified),
          status: existing.status || 'pending',
          lastActivityAt: now,
        }
      : {
          id: nextId,
          name: nextName,
          avatar: nextAvatar,
          email: normalizedEmail,
          phone: nextPhone || normalizedEmail,
          schools: [...nextSchools].sort((a, b) => a.localeCompare(b)),
          listings: 0,
          verified: false,
          status: 'pending',
          flagged: false,
          joinDate: now,
          avgRating: null,
          lastActivityAt: now,
        };

    if (emailIndex >= 0) {
      store.agents[emailIndex] = nextAgent;
    } else if (existing) {
      const existingIndex = store.agents.findIndex((agent) => agent.id === existing.id);
      if (existingIndex >= 0) {
        store.agents[existingIndex] = nextAgent;
      } else {
        store.agents.push(nextAgent);
      }
    } else {
      store.agents.push(nextAgent);
      pushActivity(
        store,
        'new-agent',
        `New agent submitted profile: ${nextAgent.name}`,
        'Pending verification'
      );
    }

    store.agents.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
  });

  return true;
}

function pushActivity(
  store: AdminStore,
  type: AdminActivityType,
  message: string,
  sub: string
) {
  store.activities.unshift({
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    message,
    sub,
    createdAt: nowIso(),
  });
  if (store.activities.length > MAX_ACTIVITY_ITEMS) {
    store.activities = store.activities.slice(0, MAX_ACTIVITY_ITEMS);
  }
}

function createInitialStore(): AdminStore {
  const listings = hostelListings.map((hostel, index) => toAdminListingRecord(hostel, index));
  const schools = normalizeSchoolList([
    ...schoolCatalog.map((school) => school.shortName),
    ...listings.map((listing) => listing.school),
  ]);

  const store: AdminStore = {
    version: 1,
    listings,
    agents: [],
    bookings: [],
    archivedAgents: [],
    archivedListings: [],
    archivedBookings: [],
    schools,
    activities: [],
    updatedAt: nowIso(),
  };

  recalculateAgents(store);
  pushActivity(store, 'approval', 'Initial catalog loaded', `${listings.length} listings available`);

  return store;
}

async function persistStore(store: AdminStore) {
  store.updatedAt = nowIso();
  const payload = JSON.stringify(store, null, 2);

  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(STORE_DIR, { recursive: true });
    await fs.writeFile(STORE_PATH, payload, 'utf8');
  });

  await writeQueue;
}

async function loadStore(): Promise<AdminStore> {
  if (cache) {
    const didProcessDeletions = await processPendingAgentDeletions(cache);
    if (didProcessDeletions) {
      await persistStore(cache);
    }
    return cache;
  }

  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as AdminStore;
    if (!parsed || !Array.isArray(parsed.listings) || !Array.isArray(parsed.agents)) {
      throw new Error('Invalid store payload');
    }
    if (!Array.isArray(parsed.bookings)) {
      parsed.bookings = [];
    }
    if (!Array.isArray(parsed.archivedAgents)) {
      parsed.archivedAgents = [];
    }
    if (!Array.isArray(parsed.archivedListings)) {
      parsed.archivedListings = [];
    }
    if (!Array.isArray(parsed.archivedBookings)) {
      parsed.archivedBookings = [];
    }
    parsed.agents = parsed.agents.map((agent) => ({
      ...agent,
      flagged: Boolean((agent as Partial<AdminAgentRecord>).flagged),
      flagReason:
        typeof (agent as Partial<AdminAgentRecord>).flagReason === 'string'
          ? (agent as Partial<AdminAgentRecord>).flagReason?.trim() || undefined
          : undefined,
      suspendReason:
        typeof (agent as Partial<AdminAgentRecord>).suspendReason === 'string'
          ? (agent as Partial<AdminAgentRecord>).suspendReason?.trim() || undefined
          : undefined,
      accountState:
        (agent as Partial<AdminAgentRecord>).accountState === 'deleted' ||
        (agent as Partial<AdminAgentRecord>).accountState === 'pending_delete'
          ? (agent as Partial<AdminAgentRecord>).accountState
          : 'active',
      deleteRequestedAt:
        typeof (agent as Partial<AdminAgentRecord>).deleteRequestedAt === 'string'
          ? (agent as Partial<AdminAgentRecord>).deleteRequestedAt?.trim() || undefined
          : undefined,
      deleteDueAt:
        typeof (agent as Partial<AdminAgentRecord>).deleteDueAt === 'string'
          ? (agent as Partial<AdminAgentRecord>).deleteDueAt?.trim() || undefined
          : undefined,
      deleteReason:
        typeof (agent as Partial<AdminAgentRecord>).deleteReason === 'string'
          ? (agent as Partial<AdminAgentRecord>).deleteReason?.trim() || undefined
          : undefined,
      deletedAt:
        typeof (agent as Partial<AdminAgentRecord>).deletedAt === 'string'
          ? (agent as Partial<AdminAgentRecord>).deletedAt?.trim() || undefined
          : undefined,
      purgeAt:
        typeof (agent as Partial<AdminAgentRecord>).purgeAt === 'string'
          ? (agent as Partial<AdminAgentRecord>).purgeAt?.trim() || undefined
          : undefined,
    }));

    const didMigratePhotos = migrateListingPhotos(parsed);
    const didMigrateMetadata = migrateListingMetadata(parsed);
    const didMigrateCatalogStatuses = migrateCatalogListingStatuses(parsed);
    const didMigrateAgentDuplicates = migrateAgentDuplicateListings(parsed);
    const didNormalizeSchools = normalizeStoreSchools(parsed);
    const didProcessDeletions = await processPendingAgentDeletions(parsed);
    const didSyncAuthAgents = await syncAuthAgentsIntoStore(parsed);
    const didSyncAgentProfiles = await syncAgentProfilesIntoStore(parsed);
    cache = parsed;
    if (
      didMigratePhotos ||
      didMigrateMetadata ||
      didMigrateCatalogStatuses ||
      didMigrateAgentDuplicates ||
      didNormalizeSchools ||
      didProcessDeletions ||
      didSyncAuthAgents ||
      didSyncAgentProfiles
    ) {
      await persistStore(parsed);
    }
    return cache;
  } catch {
    const initial = createInitialStore();
    await syncAuthAgentsIntoStore(initial);
    await syncAgentProfilesIntoStore(initial);
    cache = initial;
    await persistStore(initial);
    return initial;
  }
}

async function mutateStore(mutator: (store: AdminStore) => void | Promise<void>) {
  const store = await loadStore();
  await mutator(store);
  await processPendingAgentDeletions(store);
  migrateListingMetadata(store);
  migrateCatalogListingStatuses(store);
  migrateAgentDuplicateListings(store);
  normalizeStoreSchools(store);
  recalculateAgents(store);
  await persistStore(store);
}

function toPublicListing(listing: AdminListingRecord): PublicHostelListing {
  const photos =
    Array.isArray(listing.photos) && listing.photos.length > 0
      ? listing.photos.filter(Boolean)
      : [listing.image];
  const roomTypes = Array.isArray(listing.roomTypes) ? listing.roomTypes.filter(Boolean) : [];
  const amenities = Array.isArray(listing.amenities) ? listing.amenities.filter(Boolean) : [];
  const rules = normalizeRulesList((listing as Partial<AdminListingRecord>).rules);
  const roomDetails = Array.isArray((listing as Partial<AdminListingRecord>).roomDetails)
    ? (listing as Partial<AdminListingRecord>).roomDetails || []
    : [];

  return {
    id: listing.id,
    name: listing.name,
    school: listing.school,
    location: listing.location,
    distance: listing.distance,
    price: listing.price,
    period: listing.period,
    rating: listing.rating ?? 0,
    reviewCount: listing.reviewCount,
    roomTypes: [...roomTypes],
    amenities: [...amenities],
    rules,
    roomDetails: roomDetails.map((room) => ({
      ...room,
      amenities: Array.isArray(room.amenities) ? [...room.amenities] : [],
      photos: Array.isArray(room.photos) ? [...room.photos] : [],
    })),
    available: listing.available,
    totalRooms: listing.totalRooms,
    verified: listing.verified,
    agentId: listing.agentId,
    agentName: listing.agentName,
    agentAvatar: listing.agentAvatar,
    agentPhone: listing.agentPhone,
    agentWhatsApp: listing.agentWhatsApp,
    image: listing.image,
    photos,
    imageAlt: listing.imageAlt,
    tag: listing.tag,
    tagColor: listing.tagColor,
  };
}

function toPublicAgentListing(listing: AdminListingRecord): PublicAgentListing {
  const photos =
    Array.isArray(listing.photos) && listing.photos.length > 0
      ? listing.photos.filter(Boolean)
      : [listing.image];
  const roomTypes = Array.isArray(listing.roomTypes) ? listing.roomTypes.filter(Boolean) : [];
  const amenities = Array.isArray(listing.amenities) ? listing.amenities.filter(Boolean) : [];
  const rules = normalizeRulesList((listing as Partial<AdminListingRecord>).rules);
  const roomDetails = Array.isArray((listing as Partial<AdminListingRecord>).roomDetails)
    ? (listing as Partial<AdminListingRecord>).roomDetails || []
    : [];

  return {
    id: listing.id,
    name: listing.name,
    school: listing.school,
    location: listing.location,
    distance: listing.distance,
    price: listing.price,
    period: listing.period,
    rating: listing.rating,
    reviewCount: listing.reviewCount,
    roomTypes: [...roomTypes],
    amenities: [...amenities],
    rules,
    roomDetails: roomDetails.map((room) => ({
      ...room,
      amenities: Array.isArray(room.amenities) ? [...room.amenities] : [],
      photos: Array.isArray(room.photos) ? [...room.photos] : [],
    })),
    available: listing.available,
    totalRooms: listing.totalRooms,
    image: listing.image,
    photos,
    imageAlt: listing.imageAlt,
    verified: listing.verified,
    status: listing.status,
    haltReason: listing.haltReason,
  };
}

type LiveAgentSubscriptionState = {
  status: 'active' | 'pending' | 'expired' | 'free';
  tier: 'Free' | 'Pro' | 'Plus' | 'Elite' | 'Unlimited';
  planLabel: string | null;
  endsAt: string | null;
  requestStatus: string | null;
  capacity: number;
  activeListings: number;
  remainingSlots: number;
};

function normalizeAgentTierLabel(planLabel: string | null | undefined): LiveAgentSubscriptionState['tier'] {
  const text = String(planLabel || '').trim().toLowerCase();
  if (text.includes('unlimited')) {
    return 'Unlimited';
  }
  if (text.includes('elite')) {
    return 'Elite';
  }
  if (text.includes('plus')) {
    return 'Plus';
  }
  if (text.includes('pro')) {
    return 'Pro';
  }
  return 'Free';
}

function getSubscriptionTierPriority(planLabel: string | null | undefined): number {
  const tier = normalizeAgentTierLabel(planLabel);
  switch (tier) {
    case 'Unlimited':
      return 40;
    case 'Elite':
      return 30;
    case 'Plus':
      return 20;
    case 'Pro':
      return 10;
    default:
      return 0;
  }
}

function chooseBestSubscriptionRecord(
  records: Array<NonNullable<Awaited<ReturnType<typeof listLatestAgentSubscriptions>>[number]> | null | undefined>
) {
  return (
      records
      .filter((record): record is NonNullable<typeof record> => Boolean(record))
      .sort((a, b) => {
        const aEvaluation = evaluateSubscriptionRecord(a);
        const bEvaluation = evaluateSubscriptionRecord(b);
        const aStatusScore = aEvaluation.isActive ? 3 : aEvaluation.effectiveStatus === 'expired' ? 2 : 1;
        const bStatusScore = bEvaluation.isActive ? 3 : bEvaluation.effectiveStatus === 'expired' ? 2 : 1;
        if (aStatusScore !== bStatusScore) {
          return bStatusScore - aStatusScore;
        }

        const sourceRank = (source: string | undefined) => {
          switch ((source || '').toLowerCase()) {
            case 'subscription':
              return 3;
            case 'trial':
            case 'promo':
              return 2;
            case 'manual':
            case 'default':
              return 1;
            default:
              return 0;
          }
        };
        const aSourceScore = sourceRank(a.source);
        const bSourceScore = sourceRank(b.source);
        if (aSourceScore !== bSourceScore) {
          return bSourceScore - aSourceScore;
        }

        const aTierScore = getSubscriptionTierPriority(a.planLabel);
        const bTierScore = getSubscriptionTierPriority(b.planLabel);
        if (aTierScore !== bTierScore) {
          return bTierScore - aTierScore;
        }
        return new Date(b.updatedAt || b.startsAt).getTime() - new Date(a.updatedAt || a.startsAt).getTime();
      })[0] || null
  );
}

function chooseBestRenewalRequest(
  records: Array<NonNullable<Awaited<ReturnType<typeof listRecentAgentRenewalRequests>>[number]> | null | undefined>
) {
  const requestScore: Record<string, number> = {
    pending: 4,
    accepted: 3,
    transaction_submitted: 2,
    activated: 1,
    rejected: 0,
  };

  return (
    records
      .filter((record): record is NonNullable<typeof record> => Boolean(record))
      .sort((a, b) => {
        const aScore = requestScore[a.status] ?? 0;
        const bScore = requestScore[b.status] ?? 0;
        if (aScore !== bScore) {
          return bScore - aScore;
        }
        return new Date(b.updatedAt || b.submittedAt).getTime() - new Date(a.updatedAt || a.submittedAt).getTime();
      })[0] || null
  );
}

function buildAgentLookupKeys(agent: Pick<AdminAgentRecord, 'id' | 'email' | 'phone'>) {
  const keys = new Set<string>();
  const normalizedId = String(agent.id || '').trim();
  if (normalizedId) {
    keys.add(normalizedId);
  }

  const normalizedEmail = normalizeEmail(agent.email || '');
  if (normalizedEmail) {
    keys.add(`agent-${slugify(normalizedEmail)}`);
  }

  const phoneDigits = normalizePhoneDigits(agent.phone || '');
  if (phoneDigits) {
    keys.add(`agent-${phoneDigits.slice(-10)}`);
  }

  return Array.from(keys);
}

async function buildLiveAgentSubscriptionStateMap(
  agents: Array<Pick<AdminAgentRecord, 'id' | 'email' | 'phone'>>,
  listings: AdminListingRecord[]
) {
  const uniqueAgents = agents.filter((agent) => Boolean(agent.id));
  if (uniqueAgents.length === 0) {
    return new Map<string, LiveAgentSubscriptionState>();
  }

  const [subscriptions, renewalRequests] = await Promise.all([
    listLatestAgentSubscriptions(),
    listRecentAgentRenewalRequests(),
  ]);

  const latestSubscriptionByAgentId = new Map<string, (typeof subscriptions)[number]>();
  subscriptions
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .forEach((entry) => {
      if (!latestSubscriptionByAgentId.has(entry.agentId)) {
        latestSubscriptionByAgentId.set(entry.agentId, entry);
      }
    });

  const latestRequestByAgentId = new Map<string, (typeof renewalRequests)[number]>();
  renewalRequests
    .slice()
    .sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.submittedAt).getTime();
      const bTime = new Date(b.updatedAt || b.submittedAt).getTime();
      return bTime - aTime;
    })
    .forEach((entry) => {
      if (!latestRequestByAgentId.has(entry.agentId)) {
        latestRequestByAgentId.set(entry.agentId, entry);
      }
    });

  const inProcessStatuses = new Set(['pending', 'accepted', 'transaction_submitted']);
  const stateByAgentId = new Map<string, LiveAgentSubscriptionState>();
  const activeListingCounts = new Map<string, number>();
  listings.forEach((listing) => {
    if (listing.source !== 'agent') {
      return;
    }
    if (listing.status !== 'active' && listing.status !== 'booked') {
      return;
    }
    activeListingCounts.set(listing.agentId, (activeListingCounts.get(listing.agentId) || 0) + 1);
  });

  uniqueAgents.forEach((agent) => {
    const lookupKeys = buildAgentLookupKeys(agent);
    const matchingSubscriptions = lookupKeys.map((key) => latestSubscriptionByAgentId.get(key) || null);
    const matchingRequests = lookupKeys.map((key) => latestRequestByAgentId.get(key) || null);
    const paidSubscription = chooseBestSubscriptionRecord(
      matchingSubscriptions.filter((record) => {
        if (!record) {
          return false;
        }
        const tier = normalizeAgentTierLabel(record.planLabel || null);
        return tier !== 'Free' || record.source === 'subscription' || record.source === 'trial' || record.source === 'promo';
      })
    );
    const subscription =
      paidSubscription ||
      chooseBestSubscriptionRecord(matchingSubscriptions);
    const request = chooseBestRenewalRequest(matchingRequests);
    const activatedRequest =
      matchingRequests
        .filter((record): record is NonNullable<typeof record> => record !== null && record.status === 'activated')
        .sort((a, b) => new Date(b.updatedAt || b.submittedAt).getTime() - new Date(a.updatedAt || a.submittedAt).getTime())[0] || null;
    const evaluation = evaluateSubscriptionRecord(subscription);
    const requestStatus = activatedRequest?.status || request?.status || null;
    const requestInProcess =
      requestStatus === 'pending' ||
      requestStatus === 'accepted' ||
      requestStatus === 'transaction_submitted';
    const planLabel = String(
      (subscription && normalizeAgentTierLabel(subscription.planLabel) !== 'Free'
        ? subscription.planLabel
        : activatedRequest?.planLabel || subscription?.planLabel || request?.planLabel || '')
    ).trim() || null;
    const normalizedTier = normalizeAgentTierLabel(planLabel);
    const tier = normalizedTier;
    let status: LiveAgentSubscriptionState['status'] = 'free';
    if ((subscription?.status === 'active' && evaluation.isActive && normalizedTier !== 'Free') || activatedRequest) {
      status = 'active';
    } else if (requestInProcess) {
      status = 'pending';
    } else if (subscription?.status === 'active' && evaluation.effectiveStatus === 'expired') {
      status = 'expired';
    }

    const capacity = status === 'active' ? getAgentPlanCapacity(tier.toLowerCase()) : 0;
    const activeListings = activeListingCounts.get(agent.id) || 0;
    const remainingSlots = Math.max(0, capacity - activeListings);

    stateByAgentId.set(agent.id, {
      status,
      tier,
      planLabel,
      endsAt: subscription?.endsAt || null,
      requestStatus,
      capacity,
      activeListings,
      remainingSlots,
    });
  });

  return stateByAgentId;
}

function deriveLiveListingStatus(
  listing: AdminListingRecord,
  subscriptionState: LiveAgentSubscriptionState | undefined
): AdminListingStatus {
  if (listing.status === 'halted' || listing.status === 'rejected') {
    return listing.status;
  }

  if (listing.source !== 'agent') {
    return listing.status;
  }

  if (listing.status === 'active' && listing.available <= 0) {
    return 'booked';
  }

  if (subscriptionState?.status === 'active') {
    return listing.available <= 0 ? 'booked' : 'active';
  }

  const requestInProcess =
    subscriptionState?.requestStatus === 'pending' ||
    subscriptionState?.requestStatus === 'accepted' ||
    subscriptionState?.requestStatus === 'transaction_submitted';

  if (requestInProcess) {
    return 'draft';
  }

  if (subscriptionState?.status === 'expired') {
    return 'expired';
  }

  return 'draft';
}

async function buildLiveListingSnapshot(store: { listings: AdminListingRecord[]; agents: AdminAgentRecord[] }) {
  const subscriptionStateByAgentId = await buildLiveAgentSubscriptionStateMap(store.agents, store.listings);
  const agentStatusById = new Map(store.agents.map((agent) => [agent.id, agent.status]));
  const groupedListings = new Map<string, AdminListingRecord[]>();
  store.listings.forEach((listing) => {
    const bucket = groupedListings.get(listing.agentId) || [];
    bucket.push(listing);
    groupedListings.set(listing.agentId, bucket);
  });

  const nextListings: AdminListingRecord[] = [];

  for (const [agentId, listings] of groupedListings.entries()) {
    const subscriptionState = subscriptionStateByAgentId.get(agentId);
    const agentStatus = agentStatusById.get(agentId) || 'active';
    const orderedListings = [...listings].sort((left, right) => {
      const leftTime = new Date(left.submittedAt || left.updatedAt).getTime();
      const rightTime = new Date(right.submittedAt || right.updatedAt).getTime();
      if (leftTime !== rightTime) {
        return leftTime - rightTime;
      }

      const leftUpdated = new Date(left.updatedAt || left.submittedAt).getTime();
      const rightUpdated = new Date(right.updatedAt || right.submittedAt).getTime();
      if (leftUpdated !== rightUpdated) {
        return leftUpdated - rightUpdated;
      }

      return String(left.id || '').localeCompare(String(right.id || ''));
    });

    let activeSlotsUsed = 0;
    const maxActiveSlots =
      subscriptionState?.status === 'active' && agentStatus === 'active'
        ? Math.max(0, subscriptionState.capacity || 0)
        : 0;

    for (const listing of orderedListings) {
      const nextListing = {
        ...listing,
      } as AdminListingRecord;

      let nextStatus: AdminListingStatus = listing.status;
      const suspendedByAdmin = listing.status === 'halted' && isAdminHoldReason(listing.haltReason);
      if (agentStatus === 'suspended' && listing.source === 'agent') {
        if (listing.status === 'active' || listing.status === 'booked') {
          nextStatus = 'halted';
        } else if (suspendedByAdmin) {
          nextStatus = 'halted';
        } else {
          nextStatus = listing.status;
        }
      } else if (listing.status === 'rejected') {
        nextStatus = listing.status;
      } else if (listing.status === 'halted' && !suspendedByAdmin) {
        nextStatus = listing.status;
      } else if (listing.source !== 'agent') {
        nextStatus = listing.status;
      } else if (subscriptionState?.status === 'expired') {
        nextStatus = 'expired';
      } else if (subscriptionState?.status === 'active' && activeSlotsUsed < maxActiveSlots) {
        nextStatus = listing.available <= 0 ? 'booked' : 'active';
        activeSlotsUsed += 1;
      } else {
        nextStatus = 'draft';
      }

      nextListing.status = nextStatus;

      if (nextStatus === 'halted') {
        nextListing.tag = 'Halted by Admin';
        nextListing.tagColor = 'bg-slate-700 text-white';
        nextListing.haltReason = listing.haltReason || 'Temporarily halted by admin';
      } else if (nextStatus === 'rejected') {
        nextListing.tag = 'Rejected';
        nextListing.tagColor = 'bg-red-500 text-white';
      } else if (nextStatus === 'expired') {
        nextListing.tag = 'Expired';
        nextListing.tagColor = 'bg-orange-500 text-white';
        nextListing.haltReason = undefined;
      } else if (nextStatus === 'draft') {
        nextListing.tag = 'Draft';
        nextListing.tagColor = 'bg-slate-500 text-white';
        nextListing.haltReason = undefined;
      } else if (nextStatus === 'active' || nextStatus === 'booked') {
        nextListing.haltReason = undefined;
        if (nextStatus === 'booked') {
          nextListing.tag = 'Fully Booked';
          nextListing.tagColor = 'bg-red-500 text-white';
        } else if (
          !nextListing.tag ||
          nextListing.tag === 'Rejected' ||
          nextListing.tag === 'Halted by Admin' ||
          nextListing.tag === 'Expired' ||
          nextListing.tag === 'Draft'
        ) {
          nextListing.tag = nextListing.source === 'agent' ? 'New Listing' : null;
          nextListing.tagColor = nextListing.tag ? 'bg-blue-500 text-white' : '';
        }
      }

      nextListings.push(nextListing);
    }
  }

  return nextListings.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDashboardSnapshot() {
  const store = await loadStore();
  const studentOverview = await getStudentAdminSnapshot();
  const listings = await buildLiveListingSnapshot(store);
  return clone({
    listings,
    agents: store.agents,
    archivedAgents: store.archivedAgents,
    archivedListings: store.archivedListings,
    archivedBookings: store.archivedBookings,
    bookings: store.bookings,
    studentOverview,
    schools: store.schools,
    activities: store.activities,
    updatedAt: store.updatedAt,
  });
}

export async function getPublicHostelsSnapshot() {
  const store = await loadStore();
  const liveListings = await buildLiveListingSnapshot(store);
  return liveListings
    .filter((listing) => listing.status === 'active')
    .map((listing) => toPublicListing(listing));
}

export async function getPublicHostelsReport() {
  const store = await loadStore();
  const liveListings = await buildLiveListingSnapshot(store);
  const totalCandidates = liveListings.length;
  const visible = liveListings.filter((listing) => listing.status === 'active').map((listing) => toPublicListing(listing));
  const hidden = liveListings.filter((listing) => listing.status !== 'active').map((listing) => toPublicListing(listing));
  return {
    items: visible,
    totalCandidates,
    visibleCount: visible.length,
    hiddenCount: hidden.length,
    hiddenListings: hidden,
  };
}

export async function getPublicAgentProfile(agentId: string) {
  const normalizedId = agentId.trim();
  if (!normalizedId) {
    return null;
  }

  const store = await loadStore();
  const agent = store.agents.find((item) => item.id === normalizedId);
  if (!agent) {
    return null;
  }

  const visibleByStatus = (await buildLiveListingSnapshot(store))
    .filter((listing) => listing.agentId === normalizedId && listing.status === 'active')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const publicListings = visibleByStatus;

  const ratings = publicListings
    .map((listing) => listing.rating)
    .filter((rating): rating is number => typeof rating === 'number' && rating > 0);
  const avgRating =
    ratings.length > 0
      ? Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1))
      : agent.avgRating;
  const totalReviews = publicListings.reduce((sum, listing) => sum + listing.reviewCount, 0);
  const schools = Array.from(new Set(publicListings.map((listing) => listing.school))).sort((a, b) =>
    a.localeCompare(b)
  );

  const profile: PublicAgentProfile = {
    id: agent.id,
    name: agent.name,
    avatar: agent.avatar || publicListings[0]?.agentAvatar || undefined,
    phone: agent.phone,
    whatsapp: publicListings[0]?.agentWhatsApp || agent.phone,
    verified: agent.verified,
    status: agent.status,
    schools: schools.length > 0 ? schools : [...agent.schools].sort((a, b) => a.localeCompare(b)),
    totalListings: publicListings.length,
    avgRating,
    totalReviews,
    joinDate: agent.joinDate,
    lastActivityAt: agent.lastActivityAt,
    listings: publicListings.map((listing) => toPublicAgentListing(listing)),
  };

  return profile;
}

export async function addSchool(name: string) {
  const normalized = normalizeSchoolName(name);
  if (!normalized) {
    return false;
  }

  let created = false;
  await mutateStore((store) => {
    const exists = store.schools.some(
      (school) => school.toLowerCase() === normalized.toLowerCase()
    );
    if (exists) {
      return;
    }

    store.schools = normalizeSchoolList([...store.schools, normalized]);
    pushActivity(store, 'school', `School added: ${normalized}`, 'Added from admin panel');
    created = true;
  });

  return created;
}

export async function getAgentNoticeTarget(agentIdInput: string) {
  const agentId = String(agentIdInput || '').trim();
  if (!agentId) {
    return null;
  }

  const store = await loadStore();
  const agent = store.agents.find((item) => item.id === agentId);
  if (!agent) {
    return null;
  }

  const email = String(agent.email || '').trim();
  const name = String(agent.name || '').trim();
  if (!email || !name) {
    return null;
  }

  return { email, name };
}

async function sendAgentNotice(
  owner: { email: string; name: string } | null | undefined,
  subject: string,
  message: string
) {
  const email = String(owner?.email || '').trim();
  const name = String(owner?.name || '').trim();
  if (!email || !name) {
    return;
  }

  try {
    await upsertAdminSupportNotice({
      ownerRole: 'agent',
      ownerKey: email,
      ownerName: name,
      subject,
      message,
    });
  } catch {
    // Best effort only.
  }
}

export async function setListingStatus(id: string, status: AdminListingStatus, reason?: string) {
  let found = false;
  let notice:
    | {
        email: string;
        name: string;
        subject: string;
        message: string;
      }
    | null = null;

  await mutateStore((store) => {
    const listing = store.listings.find((item) => item.id === id);
    if (!listing) {
      return;
    }
    found = true;

    listing.status = status;
    listing.updatedAt = nowIso();

    if (status === 'active' && listing.available <= 0) {
      listing.status = 'booked';
    }

    if (status === 'rejected') {
      listing.tag = 'Rejected';
      listing.tagColor = 'bg-red-500 text-white';
      listing.haltReason = undefined;
    } else if (status === 'halted') {
      const normalizedReason = (reason || '').trim();
      listing.haltReason = normalizedReason || 'Temporarily halted by admin';
      listing.tag = 'Halted by Admin';
      listing.tagColor = 'bg-slate-700 text-white';
    } else if (status === 'active' || status === 'booked') {
      listing.haltReason = undefined;
      if (listing.available <= 0) {
        listing.tag = 'Fully Booked';
        listing.tagColor = 'bg-red-500 text-white';
      } else if (
        !listing.tag ||
        listing.tag === 'Pending Review' ||
        listing.tag === 'Rejected' ||
        listing.tag === 'Halted by Admin'
      ) {
        listing.tag = listing.source === 'agent' ? 'New Listing' : null;
        listing.tagColor = listing.tag ? 'bg-blue-500 text-white' : '';
      }
    }

    if (status === 'active' || status === 'booked') {
      pushActivity(store, 'approval', `${listing.name} approved`, `School: ${listing.school}`);
      notice = {
        email: listing.agentEmail,
        name: listing.agentName,
        subject: `Listing restored: ${listing.name}`,
        message: `${listing.name} is back live and visible on the homepage.`,
      };
    } else if (status === 'rejected') {
      pushActivity(store, 'rejection', `${listing.name} rejected`, `School: ${listing.school}`);
      notice = {
        email: listing.agentEmail,
        name: listing.agentName,
        subject: `Listing rejected: ${listing.name}`,
        message: `${listing.name} was rejected by admin. Please review the listing details and try again.`,
      };
    } else if (status === 'halted') {
      pushActivity(
        store,
        'halt',
        `${listing.name} halted`,
        `${listing.haltReason || 'Hidden from homepage until restored'}`
      );
      notice = {
        email: listing.agentEmail,
        name: listing.agentName,
        subject: `Listing halted: ${listing.name}`,
        message: `${listing.name} is currently halted${listing.haltReason ? ` — ${listing.haltReason}` : ''}.`,
      };
    }
  });

  if (notice) {
    const noticeDetails = notice as unknown as {
      email: string;
      name: string;
      subject: string;
      message: string;
    };
    await sendAgentNotice(
      { email: noticeDetails.email, name: noticeDetails.name },
      noticeDetails.subject,
      noticeDetails.message
    );
  }

  return found;
}

export async function activateDraftListingsForAgent(agentIdInput: string) {
  const agentId = String(agentIdInput || '').trim();
  if (!agentId) {
    return { ok: false as const, reason: 'invalid_agent_id' as const };
  }

  let activatedCount = 0;

  await mutateStore((store) => {
    const draftListings = store.listings.filter(
      (listing) => listing.agentId === agentId && listing.source === 'agent' && listing.status === 'draft'
    );

    if (draftListings.length === 0) {
      return;
    }

    for (const listing of draftListings) {
      listing.status = listing.available <= 0 ? 'booked' : 'active';
      listing.updatedAt = nowIso();
      listing.haltReason = undefined;
      if (listing.available <= 0) {
        listing.tag = 'Fully Booked';
        listing.tagColor = 'bg-red-500 text-white';
      } else if (
        !listing.tag ||
        listing.tag === 'Pending Review' ||
        listing.tag === 'Rejected' ||
        listing.tag === 'Halted by Admin'
      ) {
        listing.tag = 'New Listing';
        listing.tagColor = 'bg-blue-500 text-white';
      }
      activatedCount += 1;
    }

    const agent = store.agents.find((item) => item.id === agentId);
    const actorName = agent?.name || agentId;
    pushActivity(
      store,
      'approval',
      `${activatedCount} draft listing${activatedCount === 1 ? '' : 's'} published`,
      `Agent: ${actorName}`
    );
  });

  return { ok: true as const, activatedCount };
}

export async function setListingFlag(id: string, flagged: boolean) {
  let found = false;
  let notice:
    | {
        email: string;
        name: string;
        subject: string;
        message: string;
      }
    | null = null;
  await mutateStore((store) => {
    const listing = store.listings.find((item) => item.id === id);
    if (!listing) {
      return;
    }
    found = true;
    listing.flagged = flagged;
    listing.updatedAt = nowIso();
    if (flagged) {
      pushActivity(store, 'flag', `${listing.name} flagged`, `Needs moderation review`);
      notice = {
        email: listing.agentEmail,
        name: listing.agentName,
        subject: `Listing flagged: ${listing.name}`,
        message: `${listing.name} was flagged by admin and may need attention.`,
      };
    } else {
      pushActivity(store, 'flag', `${listing.name} unflagged`, `Flag resolved`);
      notice = {
        email: listing.agentEmail,
        name: listing.agentName,
        subject: `Listing flag cleared: ${listing.name}`,
        message: `${listing.name} is no longer flagged.`,
      };
    }
  });

  if (notice) {
    const noticeDetails = notice as unknown as {
      email: string;
      name: string;
      subject: string;
      message: string;
    };
    await sendAgentNotice(
      { email: noticeDetails.email, name: noticeDetails.name },
      noticeDetails.subject,
      noticeDetails.message
    );
  }

  return found;
}

export async function setAgentVerified(id: string, verified: boolean) {
  let found = false;
  let notice:
    | {
        email: string;
        name: string;
        subject: string;
        message: string;
      }
    | null = null;
  await mutateStore((store) => {
    const agent = store.agents.find((item) => item.id === id);
    if (!agent) {
      return;
    }
    found = true;
    agent.verified = verified;
    if (verified && agent.status === 'pending') {
      agent.status = 'active';
      agent.suspendReason = undefined;
    } else if (!verified && agent.status === 'active') {
      agent.status = 'pending';
    }
    agent.lastActivityAt = nowIso();

    for (const listing of store.listings) {
      if (listing.agentId === id && listing.source === 'agent') {
        listing.verified = verified;
        listing.updatedAt = nowIso();
      }
    }

    pushActivity(
      store,
      'agent-update',
      `${agent.name} ${verified ? 'verified' : 'verification removed'}`,
      `Agent status updated`
    );
    notice = {
      email: agent.email,
      name: agent.name,
      subject: verified ? 'Agent verified' : 'Agent verification removed',
      message: verified
        ? 'Your agent profile has been verified by admin.'
        : 'Your agent verification has been removed by admin.',
    };
  });

  if (notice) {
    const noticeDetails = notice as unknown as {
      email: string;
      name: string;
      subject: string;
      message: string;
    };
    await sendAgentNotice(
      { email: noticeDetails.email, name: noticeDetails.name },
      noticeDetails.subject,
      noticeDetails.message
    );
  }

  return found;
}

export async function setAgentStatus(id: string, status: AdminAgentStatus, reason?: string) {
  let found = false;
  let reactivatedEmail = '';
  let notice:
    | {
        email: string;
        name: string;
        subject: string;
        message: string;
      }
    | null = null;
  await mutateStore((store) => {
    const agent = store.agents.find((item) => item.id === id);
    if (!agent) {
      return;
    }
    found = true;
    agent.status = status;
    agent.lastActivityAt = nowIso();

    if (status === 'suspended') {
      let haltedCount = 0;
      const normalizedReason = String(reason || '').trim();
      agent.suspendReason = normalizedReason || 'Suspended by admin';
      for (const listing of store.listings) {
        if (
          listing.agentId === id &&
          listing.source === 'agent' &&
          (listing.status === 'active' || listing.status === 'booked')
        ) {
          listing.status = 'halted';
          listing.haltReason = 'Agent deleted by admin';
          listing.tag = 'Halted by Admin';
          listing.tagColor = 'bg-slate-700 text-white';
          listing.updatedAt = nowIso();
          haltedCount += 1;
        }
      }
      notice = {
        email: agent.email,
        name: agent.name,
        subject: 'Account suspended',
        message:
          haltedCount > 0
            ? `Your agent account has been suspended. ${haltedCount} live hostel${haltedCount === 1 ? '' : 's'} were halted and hidden from the homepage. Draft hostels remain editable.${normalizedReason ? ` Reason: ${normalizedReason}` : ''}`
            : `Your agent account has been suspended. Any live hostels are hidden from the homepage while draft hostels remain editable.${normalizedReason ? ` Reason: ${normalizedReason}` : ''}`,
      };
    } else if (status === 'active') {
      agent.suspendReason = undefined;
      agent.deleteRequestedAt = undefined;
      agent.deleteDueAt = undefined;
      agent.deleteReason = undefined;
      agent.deletedAt = undefined;
      agent.purgeAt = undefined;
      agent.accountState = 'active';
      let restoredCount = 0;
      for (const listing of store.listings) {
        if (
          listing.agentId === id &&
          listing.source === 'agent' &&
          listing.status === 'halted' &&
          isAdminHoldReason(listing.haltReason)
        ) {
          listing.status = listing.available <= 0 ? 'booked' : 'active';
          listing.haltReason = undefined;
          listing.tag = listing.status === 'booked' ? 'Fully Booked' : 'New Listing';
          listing.tagColor = listing.status === 'booked' ? 'bg-red-500 text-white' : 'bg-blue-500 text-white';
          listing.updatedAt = nowIso();
          restoredCount += 1;
        }
      }
      reactivatedEmail = agent.email;
      notice = {
        email: agent.email,
        name: agent.name,
        subject: 'Account reactivated',
        message:
          restoredCount > 0
            ? `Your agent account is active again. ${restoredCount} halted hostel${restoredCount === 1 ? '' : 's'} were restored and returned to the homepage.`
            : 'Your agent account is active again. Hidden hostels will return once the subscription is active.',
      };
    }

    pushActivity(store, 'agent-update', `${agent.name} marked as ${status}`, 'Agent moderation update');
  });

  if (reactivatedEmail) {
    await clearAgentAuthAccountDeletion(reactivatedEmail);
  }

  if (notice) {
    const noticeDetails = notice as unknown as {
      email: string;
      name: string;
      subject: string;
      message: string;
    };
    await sendAgentNotice(
      { email: noticeDetails.email, name: noticeDetails.name },
      noticeDetails.subject,
      noticeDetails.message
    );
  }

  return found;
}

export async function scheduleAgentDeletion(id: string, reason?: string) {
  let found = false;
  let notice:
    | {
        email: string;
        name: string;
        subject: string;
        message: string;
      }
    | null = null;
  const normalizedReason = String(reason || '').trim() || 'Deleted by admin';

  await mutateStore(async (store) => {
    const agent = store.agents.find((item) => item.id === id);
    if (!agent) {
      return;
    }

    found = true;
    const now = nowIso();
    const deleteDueAt = addDaysIso(now, 1);
    agent.status = 'suspended';
    agent.accountState = 'pending_delete';
    agent.deleteRequestedAt = now;
    agent.deleteDueAt = deleteDueAt;
    agent.deleteReason = normalizedReason;
    agent.deletedAt = undefined;
    agent.purgeAt = undefined;
    agent.suspendReason = normalizedReason;
    agent.lastActivityAt = now;

    let haltedCount = 0;
    for (const listing of store.listings) {
      if (
        listing.agentId === id &&
        listing.source === 'agent' &&
        (listing.status === 'active' || listing.status === 'booked')
      ) {
        listing.status = 'halted';
        listing.haltReason = 'Agent deleted by admin';
        listing.tag = 'Halted by Admin';
        listing.tagColor = 'bg-slate-700 text-white';
        listing.updatedAt = now;
        haltedCount += 1;
      }
    }

    await scheduleAgentAuthAccountDeletion(agent.email, normalizedReason);
    notice = {
      email: agent.email,
      name: agent.name,
      subject: 'Account deleted - restore within 24 hours',
      message:
        `Your agent account has been marked as deleted and will move to archive in 24 hours if it is not restored. ` +
        `${haltedCount} live hostel${haltedCount === 1 ? '' : 's'} were halted and hidden from the homepage. ` +
        `Draft hostels remain editable.${normalizedReason ? ` Reason: ${normalizedReason}` : ''}`,
    };

    pushActivity(
      store,
      'agent-update',
      `${agent.name} marked deleted`,
      `24-hour restore window started${normalizedReason ? ` | Reason: ${normalizedReason}` : ''}`
    );
  });

  const noticeDetails = notice as
    | {
        email: string;
        name: string;
        subject: string;
        message: string;
      }
    | null;
  if (noticeDetails) {
    await sendAgentNotice(
      { email: noticeDetails.email, name: noticeDetails.name },
      noticeDetails.subject,
      noticeDetails.message
    );
  }

  return found;
}

export async function setAgentFlag(id: string, flagged: boolean, reason?: string) {
  let found = false;
  let notice:
    | {
        email: string;
        name: string;
        subject: string;
        message: string;
      }
    | null = null;

  await mutateStore((store) => {
    const agent = store.agents.find((item) => item.id === id);
    if (!agent) {
      return;
    }

    found = true;
    agent.flagged = flagged;
    agent.flagReason = flagged ? (reason || 'Needs review').trim() || 'Needs review' : undefined;
    agent.lastActivityAt = nowIso();

    if (flagged) {
      pushActivity(store, 'flag', `${agent.name} flagged`, agent.flagReason || 'Needs review');
      notice = {
        email: agent.email,
        name: agent.name,
        subject: 'Account flagged',
        message: `${agent.name} was flagged by admin${agent.flagReason ? `: ${agent.flagReason}` : ''}.`,
      };
    } else {
      pushActivity(store, 'flag', `${agent.name} unflagged`, 'Flag cleared');
      notice = {
        email: agent.email,
        name: agent.name,
        subject: 'Account flag cleared',
        message: `The admin flag on ${agent.name} has been cleared.`,
      };
    }
  });

  if (notice) {
    const noticeDetails = notice as unknown as {
      email: string;
      name: string;
      subject: string;
      message: string;
    };
    await sendAgentNotice(
      { email: noticeDetails.email, name: noticeDetails.name },
      noticeDetails.subject,
      noticeDetails.message
    );
  }

  return found;
}

export async function submitAgentListing(payload: SubmitListingInput) {
  let listingId = '';
  await mutateStore(async (store) => {
    const submittedAt = nowIso();
    const agentPhone = payload.agency.phone || payload.account.email;
    const agentEmail = normalizeEmail(payload.account.email);
    const agentName = payload.agency.agencyName?.trim() || payload.account.fullName || 'Agent';
    const agentId = deriveAgentId(agentPhone, agentEmail, agentName);

    const roomDetails = normalizeRoomDetails(
      payload.rooms.map((room) => ({
        id: room.id,
        type: room.type,
        price: room.price,
        period: room.period,
        totalRooms: room.totalRooms,
        amenities: room.amenities,
        photos: room.photos,
      }))
    );
    const totalRooms = roomDetails.reduce((sum, room) => sum + Math.max(0, room.totalRooms || 0), 0);
    const amenities = Array.from(new Set(roomDetails.flatMap((room) => room.amenities).filter(Boolean)));
    const roomTypes = roomDetails.map((room) => room.type);
    const distance = payload.listing.distanceToCampus.trim() || '';
    const location = payload.listing.address.trim() || payload.agency.city.trim() || '';
    const nextSchool = normalizeSchoolName(
      payload.listing.school || payload.agency.schools[0] || ''
    );
    const nextPeriod = normalizePricePeriod(
      roomDetails[0]?.period || payload.listing.period || DEFAULT_PRICE_PERIOD
    );
    const rules = normalizeRulesList(payload.listing.rules);
    const normalizedPhotos = normalizePhotoList(
      payload.listing.photos,
      ...roomDetails.map((room) => room.photos)
    );
    const image = normalizedPhotos[0] || DEFAULT_IMAGE;
    const normalizedExternalRef = payload.externalRef?.trim() || '';

    if (normalizedExternalRef) {
      const existingByRef = store.listings.find(
        (listing) => listing.source === 'agent' && listing.externalRef === normalizedExternalRef
      );
      if (existingByRef) {
        listingId = existingByRef.id;
        return;
      }
    }

    const existingLikelyDuplicate = store.listings.find((listing) => {
      if (listing.source !== 'agent') {
        return false;
      }
      return (
        normalizeEmail(listing.agentEmail) === normalizeEmail(agentEmail) &&
        listing.name.toLowerCase() === (payload.listing.hostelName || 'Untitled Hostel').toLowerCase() &&
        listing.school.toLowerCase() === nextSchool.toLowerCase() &&
        listing.location.toLowerCase() === location.toLowerCase()
      );
    });
    if (existingLikelyDuplicate) {
      if (normalizedExternalRef && existingLikelyDuplicate.externalRef !== normalizedExternalRef) {
        existingLikelyDuplicate.externalRef = normalizedExternalRef;
        existingLikelyDuplicate.updatedAt = submittedAt;
      }
      listingId = existingLikelyDuplicate.id;
      return;
    }

    const subscriptionSnapshot = await getAgentSubscriptionSnapshot(agentId);
    const currentPlan = findAgentPlanByLabel(subscriptionSnapshot.latest?.planLabel || '') ?? null;
    const planCapacity = getAgentPlanCapacity(currentPlan?.id || 'free');
    const existingAgentListings = store.listings.filter(
      (item) =>
        item.source === 'agent' &&
        item.agentId === agentId &&
        item.status !== 'draft' &&
        item.status !== 'rejected'
    ).length;

    const shouldPublish = subscriptionSnapshot.isActive && planCapacity > 0 && existingAgentListings < planCapacity;

    listingId = `lst-${Date.now()}`;
    const listing: AdminListingRecord = {
      id: listingId,
      name: payload.listing.hostelName || 'Untitled Hostel',
      school: nextSchool,
      location,
      distance,
      price: `GHS ${roomDetails[0]?.price || payload.rooms[0]?.price || '0'}`,
      period: nextPeriod,
      rating: null,
      reviewCount: 0,
      roomTypes,
      amenities,
      rules,
      roomDetails,
      available: totalRooms,
      totalRooms,
      verified: false,
      status: shouldPublish ? 'active' : 'draft',
      flagged: false,
      source: 'agent',
      externalRef: normalizedExternalRef || undefined,
      submittedAt,
      updatedAt: submittedAt,
      image,
      photos: normalizedPhotos.length > 0 ? normalizedPhotos : [image],
      imageAlt: payload.listing.hostelName || DEFAULT_IMAGE_ALT,
      tag: shouldPublish ? 'Live' : 'Draft',
      tagColor: shouldPublish ? 'bg-emerald-500 text-white' : 'bg-slate-500 text-white',
      agentId,
      agentName,
      agentAvatar: payload.account.avatar?.trim() || undefined,
      agentPhone,
      agentWhatsApp: payload.agency.whatsapp || agentPhone,
      agentEmail,
    };

    store.listings.unshift(listing);
    if (!store.schools.includes(listing.school)) {
      store.schools.push(listing.school);
      store.schools.sort((a, b) => a.localeCompare(b));
    }

    pushActivity(store, 'new-listing', `New listing submitted: ${listing.name}`, `Agent: ${agentName}`);

    const existingAgent = store.agents.find((agent) => agent.id === agentId);
    if (!existingAgent) {
      pushActivity(store, 'new-agent', `New agent submitted listing: ${agentName}`, listing.school);
    }
  });

  return listingId;
}

export async function updateAgentListing(payload: UpdateAgentListingInput) {
  const normalizedEmail = normalizeEmail(payload.accountEmail);
  const normalizedListingId = payload.listingId.trim();
  const normalizedExternalRef = payload.externalRef?.trim() || '';
  const fallbackExternalRef = `legacy:${normalizedEmail}:${normalizedListingId}`;
  if (!normalizedEmail || !normalizedListingId) {
    return false;
  }

  let updated = false;

  await mutateStore((store) => {
    const listing = store.listings.find(
      (item) =>
        item.source === 'agent' &&
        normalizeEmail(item.agentEmail) === normalizedEmail &&
        (item.id === normalizedListingId ||
          item.externalRef === normalizedExternalRef ||
          item.externalRef === fallbackExternalRef)
    );
    if (!listing) {
      return;
    }

    const roomDetails = normalizeRoomDetails(
      payload.rooms.map((room) => ({
        id: room.id,
        type: room.type,
        price: room.price,
        period: room.period,
        totalRooms: room.totalRooms,
        amenities: room.amenities,
        photos: room.photos,
      }))
    );
    const totalRooms = roomDetails.reduce((sum, room) => sum + Math.max(0, room.totalRooms || 0), 0);
    const roomTypes = roomDetails.map((room) => room.type);
    const amenities = Array.from(new Set(roomDetails.flatMap((room) => room.amenities).filter(Boolean)));
    const normalizedPhotos = normalizePhotoList(
      payload.listing.photos,
      ...roomDetails.map((room) => room.photos),
      [listing.image]
    );
    const nextImage = normalizedPhotos[0] || listing.image || DEFAULT_IMAGE;
    const nextSchool = normalizeSchoolName(payload.listing.school.trim() || listing.school);
    const nextLocation = payload.listing.address.trim() || listing.location;
    const nextDistance = payload.listing.distanceToCampus.trim() || listing.distance;
    const nextName = payload.listing.hostelName.trim() || listing.name;
    const nextPrice = roomDetails[0]?.price ? `GHS ${roomDetails[0].price}` : listing.price;
    const nextPeriod = normalizePricePeriod(
      roomDetails[0]?.period || payload.listing.period || listing.period || DEFAULT_PRICE_PERIOD
    );
    const nextRules = normalizeRulesList(payload.listing.rules);

    listing.name = nextName;
    listing.school = nextSchool;
    listing.location = nextLocation;
    listing.distance = nextDistance;
    listing.price = nextPrice;
    listing.period = nextPeriod;
    listing.roomTypes = roomTypes.length > 0 ? roomTypes : listing.roomTypes;
    listing.amenities = amenities;
    listing.rules = nextRules;
    listing.roomDetails = roomDetails;
    listing.totalRooms = totalRooms;
    listing.available =
      listing.status === 'active' || listing.status === 'booked'
        ? Math.min(Math.max(totalRooms, 0), Math.max(listing.available, 0))
        : Math.max(totalRooms, 0);
    if (
      listing.source === 'agent' &&
      listing.status !== 'rejected' &&
      listing.status !== 'halted' &&
      listing.status !== 'draft'
    ) {
      listing.status = listing.available <= 0 ? 'booked' : 'active';
      if (listing.status === 'booked') {
        listing.tag = 'Fully Booked';
        listing.tagColor = 'bg-red-500 text-white';
      } else if (listing.tag === 'Pending Review' || listing.tag === 'Rejected' || !listing.tag) {
        listing.tag = 'New Listing';
        listing.tagColor = 'bg-blue-500 text-white';
      }
    }
    listing.image = nextImage;
    listing.photos = normalizedPhotos.length > 0 ? normalizedPhotos : [nextImage];
    listing.imageAlt = nextName || listing.imageAlt;
    if (normalizedExternalRef && listing.externalRef !== normalizedExternalRef) {
      listing.externalRef = normalizedExternalRef;
    } else if (!listing.externalRef) {
      listing.externalRef = fallbackExternalRef;
    }
    listing.updatedAt = nowIso();

    if (!store.schools.includes(nextSchool)) {
      store.schools.push(nextSchool);
      store.schools.sort((a, b) => a.localeCompare(b));
    }

    pushActivity(store, 'agent-update', `${listing.agentName} updated ${listing.name}`, 'Listing details updated');
    updated = true;
  });

  return updated;
}

export async function updateAgentProfile(payload: UpdateAgentProfileInput) {
  const normalizedEmail = normalizeEmail(payload.accountEmail);
  if (!normalizedEmail) {
    return false;
  }

  const nextName = payload.fullName.trim();
  const nextAvatar = payload.avatar?.trim() || undefined;
  const nextPhone = payload.agency.phone.trim();
  const nextWhatsApp = payload.agency.whatsapp.trim() || nextPhone;

  let updated = false;

  await mutateStore((store) => {
    for (const listing of store.listings) {
      if (listing.source !== 'agent' || normalizeEmail(listing.agentEmail) !== normalizedEmail) {
        continue;
      }

      if (nextName) {
        listing.agentName = nextName;
      }
      listing.agentAvatar = nextAvatar;
      listing.agentPhone = nextPhone || listing.agentPhone;
      listing.agentWhatsApp = nextWhatsApp || listing.agentWhatsApp;
      listing.updatedAt = nowIso();
      updated = true;
    }

    for (const school of normalizeSchoolList(payload.agency.schools)) {
      const normalizedSchool = school.trim();
      if (!normalizedSchool) {
        continue;
      }
      if (!store.schools.includes(normalizedSchool)) {
        store.schools.push(normalizedSchool);
      }
    }
    store.schools.sort((a, b) => a.localeCompare(b));

    if (updated) {
      pushActivity(
        store,
        'agent-update',
        `${nextName || 'Agent'} updated profile`,
        'Agency profile details updated'
      );
    }
  });

  return updated;
}

function mapAgentProfileListingStatusToAdmin(
  status: SyncAgentProfileListingsInput['listings'][number]['status']
): AdminListingStatus {
  if (status === 'active') {
    return 'active';
  }
  if (status === 'booked') {
    return 'booked';
  }
  if (status === 'halted') {
    return 'halted';
  }
  if (status === 'rejected') {
    return 'rejected';
  }
  if (status === 'expired') {
    return 'expired';
  }
  if (status === 'pending_review') {
    return 'pending';
  }
  return 'draft';
}

export async function syncAgentProfileListings(payload: SyncAgentProfileListingsInput) {
  const normalizedEmail = normalizeEmail(payload.accountEmail);
  if (!normalizedEmail) {
    return false;
  }

  const now = nowIso();
  const agentName = payload.agency.agencyName.trim() || payload.fullName.trim() || 'Agent';
  const agentPhone = payload.agency.phone.trim() || normalizedEmail;
  const agentId = deriveAgentId(agentPhone, normalizedEmail, agentName);
  const nextSchools = normalizeSchoolList(payload.agency.schools);

  let changed = false;

  await mutateStore((store) => {
    for (const sourceListing of payload.listings) {
      const roomDetails = normalizeRoomDetails(sourceListing.rooms);
      const totalRooms = roomDetails.reduce((sum, room) => sum + Math.max(0, room.totalRooms), 0);
      const availableRooms = Math.max(
        0,
        Number(sourceListing.availableRooms ?? totalRooms) || 0
      );
      const nextSchool = normalizeSchoolName(
        sourceListing.listing.school || nextSchools[0] || ''
      );
      const nextLocation =
        sourceListing.listing.address.trim() || payload.agency.city.trim() || '';
      const nextDistance = sourceListing.listing.distanceToCampus.trim() || '';
      const nextName = sourceListing.listing.hostelName.trim() || 'Untitled Hostel';
      const normalizedPhotos = normalizePhotoList(
        sourceListing.listing.photos,
        ...roomDetails.map((room) => room.photos)
      );
      const nextImage = normalizedPhotos[0] || DEFAULT_IMAGE;
      const nextStatus = mapAgentProfileListingStatusToAdmin(sourceListing.status);
      const nextTag =
        nextStatus === 'active'
          ? 'Live'
          : nextStatus === 'booked'
            ? 'Fully Booked'
            : nextStatus === 'halted'
              ? 'Halted by Admin'
              : nextStatus === 'rejected'
                ? 'Rejected'
                : 'Draft';
      const nextTagColor =
        nextStatus === 'active'
          ? 'bg-emerald-500 text-white'
          : nextStatus === 'booked'
            ? 'bg-red-500 text-white'
            : nextStatus === 'halted'
              ? 'bg-slate-700 text-white'
              : nextStatus === 'rejected'
                ? 'bg-rose-500 text-white'
                : 'bg-slate-500 text-white';

      const existingIndex = store.listings.findIndex(
        (listing) =>
          listing.source === 'agent' &&
          normalizeEmail(listing.agentEmail) === normalizedEmail &&
          (listing.externalRef === sourceListing.id ||
            listing.id === sourceListing.id ||
            (listing.name.toLowerCase() === nextName.toLowerCase() &&
              normalizeSchoolName(listing.school) === nextSchool &&
              listing.location.toLowerCase() === nextLocation.toLowerCase()))
      );

      const baseListing: AdminListingRecord = {
        id: existingIndex >= 0 ? store.listings[existingIndex].id : sourceListing.id,
        name: nextName,
        school: nextSchool,
        location: nextLocation,
        distance: nextDistance,
        price: `GHS ${roomDetails[0]?.price || '0'}`,
        period: normalizePricePeriod(roomDetails[0]?.period || sourceListing.listing.period || DEFAULT_PRICE_PERIOD),
        rating: existingIndex >= 0 ? store.listings[existingIndex].rating : null,
        reviewCount: existingIndex >= 0 ? store.listings[existingIndex].reviewCount : 0,
        roomTypes: roomDetails.map((room) => room.type),
        amenities: Array.from(new Set(roomDetails.flatMap((room) => room.amenities).filter(Boolean))),
        rules: normalizeRulesList(sourceListing.listing.rules),
        roomDetails,
        available: availableRooms,
        totalRooms,
        verified: existingIndex >= 0 ? store.listings[existingIndex].verified : false,
        status: nextStatus,
        haltReason: nextStatus === 'halted' ? sourceListing.haltReason?.trim() || undefined : undefined,
        flagged: existingIndex >= 0 ? store.listings[existingIndex].flagged : false,
        source: 'agent',
        externalRef: sourceListing.id,
        submittedAt:
          sourceListing.createdAt || (existingIndex >= 0 ? store.listings[existingIndex].submittedAt : now),
        updatedAt: now,
        image: nextImage,
        photos: normalizedPhotos.length > 0 ? normalizedPhotos : [nextImage],
        imageAlt: nextName,
        tag: nextTag,
        tagColor: nextTagColor,
        agentId,
        agentName,
        agentAvatar: payload.avatar?.trim() || undefined,
        agentPhone,
        agentWhatsApp: payload.agency.whatsapp.trim() || agentPhone,
        agentEmail: normalizedEmail,
      };

      if (existingIndex >= 0) {
        store.listings[existingIndex] = {
          ...store.listings[existingIndex],
          ...baseListing,
          id: store.listings[existingIndex].id,
        };
      } else {
        store.listings.unshift(baseListing);
      }
      changed = true;
    }

    if (changed) {
      if (!store.schools.includes(payload.agency.city.trim())) {
        // no-op if city empty; handled by listing schools below
      }
      for (const school of nextSchools) {
        if (!store.schools.includes(school)) {
          store.schools.push(school);
        }
      }
      normalizeStoreSchools(store);
      recalculateAgents(store);
    }
  });

  return changed;
}

export async function deleteAgentListing(payload: DeleteAgentListingInput) {
  const normalizedEmail = normalizeEmail(payload.accountEmail);
  const normalizedListingId = payload.listingId.trim();
  const normalizedExternalRef = payload.externalRef?.trim() || '';
  const fallbackExternalRef = `legacy:${normalizedEmail}:${normalizedListingId}`;
  if (!normalizedEmail || !normalizedListingId) {
    return false;
  }

  let deleted = false;

  await mutateStore((store) => {
    const listingIndex = store.listings.findIndex(
      (item) =>
        item.source === 'agent' &&
        normalizeEmail(item.agentEmail) === normalizedEmail &&
        (item.id === normalizedListingId ||
          item.externalRef === normalizedExternalRef ||
          item.externalRef === fallbackExternalRef)
    );
    if (listingIndex < 0) {
      return;
    }

    const [removed] = store.listings.splice(listingIndex, 1);
    if (removed) {
      pushActivity(
        store,
        'agent-update',
        `${removed.agentName} deleted ${removed.name}`,
        'Listing removed by agent'
      );
    }
    deleted = true;
  });

  return deleted;
}

export async function deleteAgentAccountData(accountEmail: string) {
  const normalizedEmail = normalizeEmail(accountEmail);
  if (!normalizedEmail) {
    return { ok: false as const, deletedListings: 0, deletedBookings: 0 };
  }

  let deletedListings = 0;
  let deletedBookings = 0;
  let agentName = 'Agent';

  await mutateStore((store) => {
    const matchingListings = store.listings.filter(
      (listing) =>
        listing.source === 'agent' && normalizeEmail(listing.agentEmail) === normalizedEmail
    );
    if (matchingListings.length > 0) {
      agentName = matchingListings[0].agentName || agentName;
    }

    deletedListings = matchingListings.length;
    if (deletedListings > 0) {
      store.listings = store.listings.filter(
        (listing) =>
          !(
            listing.source === 'agent' && normalizeEmail(listing.agentEmail) === normalizedEmail
          )
      );
      recalculateAgents(store);
    }

    const beforeBookings = store.bookings.length;
    store.bookings = store.bookings.filter(
      (booking) => normalizeEmail(booking.agentEmail) !== normalizedEmail
    );
    deletedBookings = beforeBookings - store.bookings.length;

    pushActivity(
      store,
      'agent-update',
      `${agentName} deleted account`,
      `Removed ${deletedListings} listing(s) and ${deletedBookings} booking(s)`
    );
  });

  return { ok: true as const, deletedListings, deletedBookings };
}

export async function deleteStudentAccountData(accountEmail: string) {
  const normalizedEmail = normalizeEmail(accountEmail);
  if (!normalizedEmail) {
    return { ok: false as const, deletedBookings: 0 };
  }

  let deletedBookings = 0;

  await mutateStore((store) => {
    const before = store.bookings.length;
    store.bookings = store.bookings.filter(
      (booking) => normalizeEmail(booking.studentEmail || '') !== normalizedEmail
    );
    deletedBookings = before - store.bookings.length;

    pushActivity(
      store,
      'session',
      `Student account deleted`,
      `${normalizedEmail} removed account (${deletedBookings} booking record(s) removed)`
    );
  });

  return { ok: true as const, deletedBookings };
}

export async function recordSessionActivity(message: string, sub: string) {
  const normalizedMessage = message.trim();
  const normalizedSub = sub.trim();
  if (!normalizedMessage) {
    return;
  }

  await mutateStore((store) => {
    pushActivity(
      store,
      'session',
      normalizedMessage,
      normalizedSub || 'Session activity'
    );
  });
}

export async function getAgentListingStatusesByEmail(accountEmail: string) {
  const normalizedEmail = normalizeEmail(accountEmail);
  if (!normalizedEmail) {
    return [];
  }

  const store = await loadStore();
  const liveListings = await buildLiveListingSnapshot(store);
  return liveListings
    .filter((listing) => listing.source === 'agent' && normalizeEmail(listing.agentEmail) === normalizedEmail)
    .map((listing) => ({
      id: listing.id,
      externalRef: listing.externalRef || '',
      status: listing.status,
      haltReason: listing.haltReason || '',
      updatedAt: listing.updatedAt,
      name: listing.name,
      available: listing.available,
      totalRooms: listing.totalRooms,
    }));
}

export async function getAgentIdentityByEmail(accountEmail: string): Promise<{
  agentId: string;
  agentName: string;
} | null> {
  const normalizedEmail = normalizeEmail(accountEmail);
  if (!normalizedEmail) {
    return null;
  }

  const store = await loadStore();
  const directAgent = store.agents.find((agent) => normalizeEmail(agent.email) === normalizedEmail);
  if (directAgent) {
    return {
      agentId: directAgent.id,
      agentName: directAgent.name,
    };
  }

  const listingAgent = store.listings.find(
    (listing) => listing.source === 'agent' && normalizeEmail(listing.agentEmail) === normalizedEmail
  );
  if (!listingAgent) {
    return null;
  }

  return {
    agentId: listingAgent.agentId,
    agentName: listingAgent.agentName,
  };
}

export async function getAgentModerationByEmail(accountEmail: string): Promise<{
  status: AdminAgentStatus;
  suspendReason?: string;
  accountState?: 'active' | 'pending_delete' | 'deleted';
  deleteRequestedAt?: string;
  deleteDueAt?: string;
  deleteReason?: string;
} | null> {
  const normalizedEmail = normalizeEmail(accountEmail);
  if (!normalizedEmail) {
    return null;
  }

  const store = await loadStore();
  const agent = store.agents.find((item) => normalizeEmail(item.email) === normalizedEmail);
  if (!agent) {
    return null;
  }

  const supportThreads = await listSupportThreadsForUser({
    ownerRole: 'agent',
    ownerKey: normalizedEmail,
  });
  const suspensionThread = supportThreads.find(
    (thread) => thread.subject.trim().toLowerCase() === 'account suspended'
  );
  const latestSuspensionMessage = suspensionThread?.messages
    .slice()
    .reverse()
    .find((message) => message.senderRole === 'admin' && message.content.trim().length > 0)?.content;
  const parsedSuspensionReason = (() => {
    const message = latestSuspensionMessage?.trim() || '';
    if (!message) {
      return undefined;
    }
    const reasonMatch = message.match(/(?:^|\s)Reason:\s*(.+)$/i);
    if (reasonMatch?.[1]) {
      return reasonMatch[1].trim().replace(/[.。]+$/, '').trim() || undefined;
    }
    return undefined;
  })();

  return {
    status: agent.status,
    suspendReason: agent.suspendReason || parsedSuspensionReason || undefined,
    accountState: agent.accountState || 'active',
    deleteRequestedAt: agent.deleteRequestedAt,
    deleteDueAt: agent.deleteDueAt,
    deleteReason: agent.deleteReason,
  };
}

export async function submitBookingRequest(input: SubmitBookingRequestInput) {
  const listingId = input.listingId.trim();
  const studentName = input.studentName.trim();
  const studentPhone = input.studentPhone.trim();
  const studentEmail = normalizeEmail(input.studentEmail || '');
  const roomType = input.roomType.trim();
  const note = input.note?.trim() || '';
  if (!listingId || !studentName || !studentPhone) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  let result:
    | { ok: true; bookingId: string }
    | { ok: false; reason: 'invalid_input' | 'listing_not_found' | 'listing_unavailable' } = {
    ok: false,
    reason: 'invalid_input',
  };

  await mutateStore((store) => {
    const listing = store.listings.find((item) => item.id === listingId);
    if (!listing) {
      result = { ok: false, reason: 'listing_not_found' };
      return;
    }

    if (
      listing.available <= 0 ||
      (listing.status !== 'active' && listing.status !== 'booked')
    ) {
      result = { ok: false, reason: 'listing_unavailable' };
      return;
    }

    const roomSelections = normalizeBookingRoomSelections(input.roomSelections, listing, roomType || 'Any room');
    const requestedRooms = roomSelections.reduce((sum, selection) => sum + selection.quantity, 0);
    if (requestedRooms <= 0 || listing.available < requestedRooms) {
      result = { ok: false, reason: 'listing_unavailable' };
      return;
    }
    const roomSummary = summarizeBookingSelections(roomSelections);
    const totalAmount = roomSelections.every((selection) => selection.subtotal !== null)
      ? roomSelections.reduce((sum, selection) => sum + (selection.subtotal || 0), 0)
      : null;

    const bookingId = `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = nowIso();
    const nextBooking: AdminBookingRecord = {
      id: bookingId,
      listingId: listing.id,
      listingName: listing.name,
      agentId: listing.agentId,
      agentEmail: normalizeEmail(listing.agentEmail),
      studentEmail: studentEmail || undefined,
      roomType: roomSummary,
      roomSelections,
      requestedRooms,
      totalAmount,
      studentName,
      studentPhone,
      note,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    store.bookings.unshift(nextBooking);
    if (store.bookings.length > 5000) {
      store.bookings = store.bookings.slice(0, 5000);
    }
    pushActivity(
      store,
      'booking',
      `New booking request for ${listing.name}`,
      `${studentName} requested ${nextBooking.roomType} (${requestedRooms} room${requestedRooms > 1 ? 's' : ''})`
    );
    result = { ok: true, bookingId };
  });

  return result;
}

export async function getAgentBookingsByEmail(accountEmail: string) {
  const normalizedEmail = normalizeEmail(accountEmail);
  if (!normalizedEmail) {
    return [];
  }
  const store = await loadStore();
  return store.bookings
    .filter((booking) => normalizeEmail(booking.agentEmail) === normalizedEmail)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((booking) => normalizeStoredBooking({ ...booking }));
}

export async function getStudentBookingsByEmail(accountEmail: string) {
  const normalizedEmail = normalizeEmail(accountEmail);
  if (!normalizedEmail) {
    return [];
  }
  const store = await loadStore();
  return store.bookings
    .filter((booking) => normalizeEmail(booking.studentEmail || '') === normalizedEmail)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((booking) => normalizeStoredBooking({ ...booking }));
}

export async function respondToBookingRequest(input: RespondToBookingInput) {
  const bookingId = input.bookingId.trim();
  const agentEmail = normalizeEmail(input.agentEmail);
  const action = input.action;
  if (!bookingId || !agentEmail) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  let result:
    | { ok: true; bookingId: string; status: AdminBookingStatus }
    | {
        ok: false;
        reason:
          | 'invalid_input'
          | 'booking_not_found'
          | 'unauthorized'
          | 'invalid_state'
          | 'listing_unavailable';
      } = {
    ok: false,
    reason: 'invalid_input',
  };

  await mutateStore((store) => {
    const booking = store.bookings.find((item) => item.id === bookingId);
    if (!booking) {
      result = { ok: false, reason: 'booking_not_found' };
      return;
    }
    if (normalizeEmail(booking.agentEmail) !== agentEmail) {
      result = { ok: false, reason: 'unauthorized' };
      return;
    }

    const listing = store.listings.find((item) => item.id === booking.listingId);
    if (!listing) {
      result = { ok: false, reason: 'listing_unavailable' };
      return;
    }

    const now = nowIso();
    const normalizedBooking = normalizeStoredBooking(booking);
    const requestedRooms = Math.max(1, normalizedBooking.requestedRooms);
    booking.requestedRooms = requestedRooms;
    booking.roomSelections = normalizedBooking.roomSelections;
    booking.totalAmount = normalizedBooking.totalAmount;
    booking.roomType = normalizedBooking.roomType;
    const setListingVisualAvailabilityState = () => {
      listing.available = Math.max(0, Math.min(listing.totalRooms, listing.available));
      if (listing.available <= 0) {
        listing.status = 'booked';
        listing.tag = 'Fully Booked';
        listing.tagColor = 'bg-red-500 text-white';
      } else if (listing.status === 'booked') {
        listing.status = 'active';
        if (listing.source === 'agent') {
          listing.tag = 'New Listing';
          listing.tagColor = 'bg-blue-500 text-white';
        } else {
          listing.tag = null;
          listing.tagColor = '';
        }
      }
      listing.updatedAt = now;
    };

    if (action === 'accept') {
      if (booking.status !== 'pending') {
        result = { ok: false, reason: 'invalid_state' };
        return;
      }
      booking.status = 'accepted';
      booking.respondedAt = now;
      booking.updatedAt = now;
      pushActivity(
        store,
        'booking',
        `Booking accepted (awaiting release) for ${listing.name}`,
        `${booking.studentName} | ${booking.roomType} (${requestedRooms} room${requestedRooms > 1 ? 's' : ''})`
      );
      result = { ok: true, bookingId: booking.id, status: booking.status };
      return;
    }

    if (action === 'release') {
      if (booking.status !== 'accepted') {
        result = { ok: false, reason: 'invalid_state' };
        return;
      }
      if (
        listing.available < requestedRooms ||
        (listing.status !== 'active' && listing.status !== 'booked')
      ) {
        result = { ok: false, reason: 'listing_unavailable' };
        return;
      }
      listing.available -= requestedRooms;
      setListingVisualAvailabilityState();
      booking.status = 'released';
      booking.respondedAt = now;
      booking.updatedAt = now;
      pushActivity(
        store,
        'booking',
        `Room released for ${listing.name}`,
        `${booking.studentName} | ${booking.roomType} (${requestedRooms} room${requestedRooms > 1 ? 's' : ''})`
      );
      result = { ok: true, bookingId: booking.id, status: booking.status };
      return;
    }

    if (action === 'reject') {
      if (booking.status !== 'pending') {
        result = { ok: false, reason: 'invalid_state' };
        return;
      }
      booking.status = 'rejected';
      booking.respondedAt = now;
      booking.updatedAt = now;
      pushActivity(
        store,
        'booking',
        `Booking rejected for ${listing.name}`,
        `${booking.studentName} | ${booking.roomType}`
      );
      result = { ok: true, bookingId: booking.id, status: booking.status };
      return;
    }

    if (action === 'cancel') {
      if (booking.status !== 'pending' && booking.status !== 'accepted') {
        result = { ok: false, reason: 'invalid_state' };
        return;
      }
      booking.status = 'cancelled';
      booking.respondedAt = now;
      booking.updatedAt = now;
      pushActivity(
        store,
        'booking',
        `Booking cancelled for ${listing.name}`,
        `${booking.studentName} | ${booking.roomType}`
      );
      result = { ok: true, bookingId: booking.id, status: booking.status };
    }
  });

  return result;
}

export async function buildSchoolsForHomepage() {
  const store = await loadStore();
  const activeListings = (await buildLiveListingSnapshot(store)).filter(
    (listing) => listing.status === 'active'
  );

  const catalogByShortName = new Map(schoolCatalog.map((school) => [school.shortName, school]));
  const allSchools = normalizeSchoolList([...store.schools, ...activeListings.map((listing) => listing.school)]);

  return allSchools.map((shortName, index) => {
    const relatedListings = activeListings.filter((listing) => listing.school === shortName);
    const availableRooms = relatedListings.reduce((sum, listing) => sum + listing.available, 0);
    const prices = relatedListings
      .map((listing) => parsePriceNumeric(listing.price))
      .filter((value) => value > 0);
    const lowestListingPrice = prices.length > 0 ? Math.min(...prices) : null;

    const catalogItem = catalogByShortName.get(shortName);
    if (catalogItem) {
      return {
        ...catalogItem,
        stats: {
          listingCount: relatedListings.length,
          availableRooms,
          lowestListingPrice,
        },
      };
    }

    return {
      id: `school-custom-${slugify(shortName || `school-${index + 1}`)}`,
      name: shortName,
      shortName,
      heroLabel: shortName,
      location: 'Ghana',
      hostelCount: relatedListings.length,
      startingPrice:
        lowestListingPrice !== null ? `GHS ${lowestListingPrice}` : 'GHS 0',
      color: 'from-slate-600 to-slate-800',
      accent: 'bg-slate-100 text-slate-700',
      emoji: shortName.slice(0, 2).toUpperCase(),
      popular: false,
      stats: {
        listingCount: relatedListings.length,
        availableRooms,
        lowestListingPrice,
      },
    };
  });
}

export function formatActivityTime(createdAt: string): string {
  return humanizeRelativeTime(createdAt);
}
