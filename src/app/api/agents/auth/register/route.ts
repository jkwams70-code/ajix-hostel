import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  createAgentSessionToken,
  getAgentSessionMaxAge,
  getAgentSessionSecret,
} from '@/lib/agentAuth';
import { registerAgentAuthAccount } from '@/server/agentAuthStore';
import { normalizeImageValue } from '@/server/imageNormalization';
import { recordSessionActivity, upsertPendingAgentVerification } from '@/server/adminStore';

type RegisterPayload = {
  fullName?: string;
  email?: string;
  password?: string;
  avatar?: string;
  allowOverwrite?: boolean;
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
  const password = payload.password || '';
  const avatar = await normalizeImageValue(payload.avatar?.trim() || '', 'agent-avatar');
  const allowOverwrite = Boolean(payload.allowOverwrite);

  if (!fullName || !email || !password) {
    return NextResponse.json({ ok: false, error: 'fullName, email and password are required' }, { status: 400 });
  }

  const registered = await registerAgentAuthAccount({
    fullName,
    email,
    password,
    avatar,
    allowOverwrite,
  });
  if (!registered.ok) {
    if (registered.reason === 'exists') {
      return NextResponse.json({ ok: false, error: 'An account with this email already exists' }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: 'Invalid account details' }, { status: 400 });
  }

  await upsertPendingAgentVerification({
    accountEmail: registered.account.email,
    fullName: registered.account.fullName,
    avatar: registered.account.avatar,
    agency: {
      agencyName: registered.account.fullName,
      phone: '',
      whatsapp: '',
      bio: '',
      schools: [],
      city: '',
    },
  });

  const secret = getAgentSessionSecret();
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'AGENT_SESSION_SECRET is not configured' }, { status: 500 });
  }

  const token = await createAgentSessionToken(registered.account.email, secret);
  const response = NextResponse.json(
    { ok: true, data: { account: registered.account } },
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
    `${registered.account.fullName} (${registered.account.email})`
  );
  return response;
}
