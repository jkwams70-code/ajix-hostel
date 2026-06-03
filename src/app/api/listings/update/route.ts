import { NextRequest, NextResponse } from 'next/server';
import { updateAgentListing } from '@/server/adminStore';
import { normalizeImageArray } from '@/server/imageNormalization';

type UpdateListingPayload = {
  accountEmail?: string;
  listingId?: string;
  clientReference?: string;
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
  let payload: UpdateListingPayload;
  try {
    payload = (await request.json()) as UpdateListingPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const accountEmail = payload.accountEmail?.trim() ?? '';
  const listingId = payload.listingId?.trim() ?? '';
  if (!accountEmail || !listingId) {
    return NextResponse.json(
      { ok: false, error: 'accountEmail and listingId are required' },
      { status: 400 }
    );
  }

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

  const updated = await updateAgentListing({
    accountEmail,
    listingId,
    externalRef: payload.clientReference?.trim() || '',
    listing: {
      hostelName: payload.listing?.hostelName?.trim() || '',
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

  if (!updated) {
    return NextResponse.json({ ok: false, error: 'Listing not found' }, { status: 404 });
  }

  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
