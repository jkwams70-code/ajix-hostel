import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import {
  deleteStudentAuthAccountByEmail,
} from '@/server/studentAuthStore';
import {
  deleteStudentAccountData,
  recordSessionActivity,
} from '@/server/adminStore';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const secret = getStudentSessionSecret();
  if (!token || !secret) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const email = await verifyStudentSessionToken(token, secret);
  if (!email) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const deleted = await deleteStudentAuthAccountByEmail(email);
  if (!deleted.ok) {
    return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });
  }

  await deleteStudentAccountData(email);
  await recordSessionActivity(
    'Student account deleted',
    `${deleted.account?.fullName || 'Student'} (${email})`
  );

  const response = NextResponse.json(
    { ok: true, data: { deleted: true } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  response.cookies.set(STUDENT_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}

