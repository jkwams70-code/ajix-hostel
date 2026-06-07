import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  createStudentSessionToken,
  getStudentSessionMaxAge,
  getStudentSessionSecret,
} from '@/lib/studentAuth';
import { authenticateStudentAuthAccount } from '@/server/studentAuthStore';
import { recordSessionActivity } from '@/server/adminStore';

type LoginPayload = {
  identifier?: string;
  password?: string;
};

export async function POST(request: NextRequest) {
  let payload: LoginPayload;
  try {
    payload = (await request.json()) as LoginPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const identifier = payload.identifier?.trim() || '';
  const password = payload.password || '';
  if (!identifier || !password) {
    return NextResponse.json(
      { ok: false, error: 'Email or phone and password are required' },
      { status: 400 }
    );
  }

  const account = await authenticateStudentAuthAccount(identifier, password);
  if (!account) {
    return NextResponse.json(
      { ok: false, error: 'Account not found or wrong email/phone/password.' },
      { status: 401 }
    );
  }

  const secret = getStudentSessionSecret();
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'STUDENT_SESSION_SECRET is not configured' }, { status: 500 });
  }

  const token = await createStudentSessionToken(account.email, secret);
  const response = NextResponse.json(
    { ok: true, data: { account } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  response.cookies.set(STUDENT_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: getStudentSessionMaxAge(),
  });
  await recordSessionActivity(
    `Student signed in`,
    `${account.fullName} (${account.email})`
  );
  return response;
}
