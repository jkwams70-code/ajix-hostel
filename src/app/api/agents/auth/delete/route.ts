import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  getAgentSessionSecret,
  verifyAgentSessionToken,
} from '@/lib/agentAuth';
import {
  getAgentIdentityByEmail,
  scheduleAgentDeletion,
  recordSessionActivity,
} from '@/server/adminStore';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  if (!token || !secret) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const email = await verifyAgentSessionToken(token, secret);
  if (!email) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const identity = await getAgentIdentityByEmail(email);
  if (!identity) {
    return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });
  }

  const scheduled = await scheduleAgentDeletion(identity.agentId, 'Self-requested account deletion');
  if (!scheduled) {
    return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });
  }
  await recordSessionActivity(
    'Agent account deletion requested',
    `${identity.agentName || 'Agent'} (${email}) | 24-hour deletion window started`
  );

  const response = NextResponse.json(
    { ok: true, data: { deleted: true } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  response.cookies.set(AGENT_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
