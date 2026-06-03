import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  createAgentSessionToken,
  getAgentSessionMaxAge,
  getAgentSessionSecret,
} from '@/lib/agentAuth';
import { authenticateAgentAuthAccount } from '@/server/agentAuthStore';
import { recordSessionActivity } from '@/server/adminStore';

type LoginPayload = {
  email?: string;
  password?: string;
};

export async function POST(request: NextRequest) {
  let payload: LoginPayload;
  try {
    payload = (await request.json()) as LoginPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const email = payload.email?.trim().toLowerCase() || '';
  const password = payload.password || '';
  if (!email || !password) {
    return NextResponse.json({ ok: false, error: 'email and password are required' }, { status: 400 });
  }

  const account = await authenticateAgentAuthAccount(email, password);
  if (!account) {
    return NextResponse.json({ ok: false, error: 'Invalid email or password' }, { status: 401 });
  }

  const secret = getAgentSessionSecret();
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'AGENT_SESSION_SECRET is not configured' }, { status: 500 });
  }

  const token = await createAgentSessionToken(account.email, secret);
  const response = NextResponse.json(
    { ok: true, data: { account } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  response.cookies.set(AGENT_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: getAgentSessionMaxAge(),
  });
  await recordSessionActivity(
    'Agent signed in',
    `${account.fullName} (${account.email})`
  );
  return response;
}
