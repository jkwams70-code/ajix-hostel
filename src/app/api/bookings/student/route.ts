import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import { getStudentBookingsByEmail } from '@/server/adminStore';

async function getAuthenticatedStudentEmail(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const secret = getStudentSessionSecret();
  if (!token || !secret) {
    return null;
  }
  return verifyStudentSessionToken(token, secret);
}

export async function GET(request: NextRequest) {
  const email = await getAuthenticatedStudentEmail(request);
  if (!email) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const bookings = await getStudentBookingsByEmail(email);
  return NextResponse.json(
    { ok: true, data: { bookings } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
