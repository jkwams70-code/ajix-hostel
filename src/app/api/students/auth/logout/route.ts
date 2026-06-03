import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import { recordSessionActivity } from '@/server/adminStore';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const secret = getStudentSessionSecret();
  const email = token && secret ? await verifyStudentSessionToken(token, secret) : null;

  const response = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  response.cookies.set(STUDENT_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });

  if (email) {
    await recordSessionActivity('Student signed out', email);
  }
  return response;
}
