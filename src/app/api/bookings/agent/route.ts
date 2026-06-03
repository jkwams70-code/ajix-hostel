import { NextRequest, NextResponse } from 'next/server';
import { AGENT_SESSION_COOKIE, getAgentSessionSecret, verifyAgentSessionToken } from '@/lib/agentAuth';
import { getAgentBookingsByEmail, respondToBookingRequest } from '@/server/adminStore';

type AgentBookingActionPayload = {
  bookingId?: string;
  action?: 'accept' | 'release' | 'reject' | 'cancel';
  accountEmail?: string;
};

async function getAuthenticatedAgentEmail(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  if (!token || !secret) {
    return null;
  }
  return verifyAgentSessionToken(token, secret);
}

export async function GET(request: NextRequest) {
  const email =
    (await getAuthenticatedAgentEmail(request)) ||
    request.nextUrl.searchParams.get('accountEmail')?.trim().toLowerCase() ||
    '';
  if (!email) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const bookings = await getAgentBookingsByEmail(email);
  return NextResponse.json(
    { ok: true, data: { bookings } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

export async function POST(request: NextRequest) {
  let payload: AgentBookingActionPayload;
  try {
    payload = (await request.json()) as AgentBookingActionPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const email =
    (await getAuthenticatedAgentEmail(request)) ||
    payload.accountEmail?.trim().toLowerCase() ||
    '';
  if (!email) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const bookingId = payload.bookingId?.trim() || '';
  const action = payload.action;
  if (
    !bookingId ||
    (action !== 'accept' &&
      action !== 'release' &&
      action !== 'reject' &&
      action !== 'cancel')
  ) {
    return NextResponse.json({ ok: false, error: 'bookingId and valid action are required' }, { status: 400 });
  }

  const result = await respondToBookingRequest({
    bookingId,
    agentEmail: email,
    action,
  });

  if (!result.ok) {
    if (result.reason === 'booking_not_found') {
      return NextResponse.json({ ok: false, error: 'Booking not found' }, { status: 404 });
    }
    if (result.reason === 'unauthorized') {
      return NextResponse.json({ ok: false, error: 'Unauthorized booking action' }, { status: 403 });
    }
    if (result.reason === 'listing_unavailable') {
      return NextResponse.json({ ok: false, error: 'Listing is unavailable for this action' }, { status: 409 });
    }
    if (result.reason === 'invalid_state') {
      return NextResponse.json({ ok: false, error: 'This booking cannot be updated from its current state' }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: 'Unable to update booking' }, { status: 400 });
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        bookingId: 'bookingId' in result ? result.bookingId : '',
        status: 'status' in result ? result.status : 'pending',
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
