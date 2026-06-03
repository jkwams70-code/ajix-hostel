import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  getAdminPassword,
  getAdminSessionMaxAge,
  getAdminSessionSecret,
} from '@/lib/adminAuth';

type LoginRequestBody = {
  password?: string;
};

export async function POST(request: NextRequest) {
  const adminPassword = getAdminPassword();
  if (!adminPassword) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Admin password is not configured. Add ADMIN_PASSWORD in your .env file.',
      },
      { status: 500 }
    );
  }

  let body: LoginRequestBody = {};
  try {
    body = (await request.json()) as LoginRequestBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request payload.' }, { status: 400 });
  }

  if ((body.password ?? '') !== adminPassword) {
    return NextResponse.json({ ok: false, error: 'Incorrect admin password.' }, { status: 401 });
  }

  const sessionSecret = getAdminSessionSecret();
  if (!sessionSecret) {
    return NextResponse.json(
      { ok: false, error: 'Admin session secret is missing.' },
      { status: 500 }
    );
  }

  const token = await createAdminSessionToken(sessionSecret);
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: getAdminSessionMaxAge(),
  });

  return response;
}
