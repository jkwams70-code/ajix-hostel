import { NextRequest, NextResponse } from 'next/server';
import { submitAgentListing } from '@/server/adminStore';
import { normalizeImageArray, normalizeImageValue } from '@/server/imageNormalization';

type SubmitListingPayload = {
  clientReference?: string;
  account?: {
    fullName?: string;
    email?: string;
    avatar?: string;
  };
  agency?: {
    agencyName?: string;
    phone?: string;
    whatsapp?: string;
    bio?: string;
    schools?: string[];
    city?: string;
  };
  listing?: {
    hostelName?: string;
    school?: string;
    address?: string;
    description?: string;
    nearestLandmark?: string;
    distanceToCampus?: string;
    period?: string;
    rules?: string[];
    photos?: string[];
  };
  rooms?: {
    id: string;
    type: string;
    price: string;
    period?: string;
    capacity: number;
    totalRooms: number;
    amenities: string[];
    photos?: string[];
  }[];
};

function toArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => String(item ?? '')).filter(Boolean);
}

export async function POST(request: NextRequest) {
  let payload: SubmitListingPayload;
  try {
    payload = (await request.json()) as SubmitListingPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const accountEmail = payload.account?.email?.trim() ?? '';
  if (!accountEmail) {
    return NextResponse.json({ ok: false, error: 'Account email is required' }, { status: 400 });
  }

  const normalizedAvatar = await normalizeImageValue(payload.account?.avatar?.trim() || '', 'agent-avatar');
  const normalizedListingPhotos = await normalizeImageArray(toArray(payload.listing?.photos), 'hostel-listing');
  const normalizedRooms = Array.isArray(payload.rooms)
    ? await Promise.all(
        payload.rooms.map(async (room) => ({
          ...room,
          period: room.period?.trim() || '',
          photos: await normalizeImageArray(toArray(room.photos), 'hostel-room'),
        }))
      )
    : [];

  const listingId = await submitAgentListing({
    externalRef: payload.clientReference?.trim() || undefined,
    account: {
      fullName: payload.account?.fullName?.trim() || 'Agent',
      email: accountEmail,
      avatar: normalizedAvatar,
    },
    agency: {
      agencyName: payload.agency?.agencyName?.trim() || payload.account?.fullName?.trim() || 'Agent',
      phone: payload.agency?.phone?.trim() || '',
      whatsapp: payload.agency?.whatsapp?.trim() || '',
      bio: payload.agency?.bio?.trim() || '',
      schools: toArray(payload.agency?.schools),
      city: payload.agency?.city?.trim() || '',
    },
    listing: {
      hostelName: payload.listing?.hostelName?.trim() || 'Untitled Hostel',
      school: payload.listing?.school?.trim() || '',
      address: payload.listing?.address?.trim() || '',
      description: payload.listing?.description?.trim() || '',
      nearestLandmark: payload.listing?.nearestLandmark?.trim() || '',
      distanceToCampus: payload.listing?.distanceToCampus?.trim() || '',
      period: payload.listing?.period?.trim() || '',
      rules: toArray(payload.listing?.rules),
      photos: normalizedListingPhotos,
    },
    rooms: normalizedRooms,
  });

  if (!listingId) {
    return NextResponse.json(
      { ok: false, error: 'Agent subscription is required to publish listings or capacity has been reached.' },
      { status: 403 }
    );
  }

  return NextResponse.json(
    { ok: true, data: { listingId } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
