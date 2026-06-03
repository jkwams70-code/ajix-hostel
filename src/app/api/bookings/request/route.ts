import { NextRequest, NextResponse } from 'next/server';
import { submitBookingRequest } from '@/server/adminStore';

type BookingRequestPayload = {
  listingId?: string;
  roomType?: string;
  studentEmail?: string;
  roomSelections?: Array<{
    roomId?: string;
    roomType?: string;
    quantity?: number;
    unitPrice?: number | null;
    period?: string;
    subtotal?: number | null;
  }>;
  studentName?: string;
  studentPhone?: string;
  note?: string;
};

export async function POST(request: NextRequest) {
  let payload: BookingRequestPayload;
  try {
    payload = (await request.json()) as BookingRequestPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const result = await submitBookingRequest({
    listingId: payload.listingId?.trim() || '',
    roomType: payload.roomType?.trim() || 'Any room',
    studentEmail: payload.studentEmail?.trim().toLowerCase() || '',
    roomSelections: Array.isArray(payload.roomSelections)
      ? payload.roomSelections.map((selection) => ({
          roomId: selection.roomId?.trim() || '',
          roomType: selection.roomType?.trim() || '',
          quantity: Number(selection.quantity || 0),
          unitPrice:
            typeof selection.unitPrice === 'number' && Number.isFinite(selection.unitPrice)
              ? selection.unitPrice
              : null,
          period: selection.period?.trim() || '',
          subtotal:
            typeof selection.subtotal === 'number' && Number.isFinite(selection.subtotal)
              ? selection.subtotal
              : null,
        }))
      : [],
    studentName: payload.studentName?.trim() || '',
    studentPhone: payload.studentPhone?.trim() || '',
    note: payload.note?.trim() || '',
  });

  if (!result.ok) {
    if (result.reason === 'listing_not_found') {
      return NextResponse.json({ ok: false, error: 'Listing not found' }, { status: 404 });
    }
    if (result.reason === 'listing_unavailable') {
      return NextResponse.json({ ok: false, error: 'This listing is not available for booking now' }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: 'Please complete required fields' }, { status: 400 });
  }

  return NextResponse.json(
    { ok: true, data: { bookingId: 'bookingId' in result ? result.bookingId : '' } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
