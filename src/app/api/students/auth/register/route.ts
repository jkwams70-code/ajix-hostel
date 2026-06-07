import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  createStudentSessionToken,
  getStudentSessionMaxAge,
  getStudentSessionSecret,
} from '@/lib/studentAuth';
import { registerStudentAuthAccount } from '@/server/studentAuthStore';
import { recordSessionActivity } from '@/server/adminStore';

type RegisterPayload = {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
};

export async function POST(request: NextRequest) {
  let payload: RegisterPayload;
  try {
    payload = (await request.json()) as RegisterPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const fullName = payload.fullName?.trim() || '';
  const email = payload.email?.trim().toLowerCase() || '';
  const phone = payload.phone?.trim() || '';
  const password = payload.password || '';
  const contact = email || phone;
  if (!fullName || !contact || !password) {
    return NextResponse.json(
      { ok: false, error: 'Full name, email or phone, and password are required' },
      { status: 400 }
    );
  }

  const registered = await registerStudentAuthAccount({
    fullName,
    email,
    phone,
    password,
  });
  if (!registered.ok) {
    if (registered.reason === 'exists') {
      return NextResponse.json(
        { ok: false, error: 'An account with this email already exists' },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: false, error: 'Invalid account details' }, { status: 400 });
  }

  const secret = getStudentSessionSecret();
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'STUDENT_SESSION_SECRET is not configured' }, { status: 500 });
  }

  const token = await createStudentSessionToken(registered.account.email, secret);
  const response = NextResponse.json(
    { ok: true, data: { account: registered.account } },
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
    `${registered.account.fullName} (${registered.account.email})`
  );
  return response;
}
