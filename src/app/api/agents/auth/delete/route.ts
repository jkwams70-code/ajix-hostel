import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  getAgentSessionSecret,
  verifyAgentSessionToken,
} from '@/lib/agentAuth';
import { deleteAgentAuthAccountByEmail } from '@/server/agentAuthStore';
import {
  deleteAgentAccountData,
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

  const deleted = await deleteAgentAuthAccountByEmail(email);
  if (!deleted.ok) {
    return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });
  }

  const cleanup = await deleteAgentAccountData(email);
  await recordSessionActivity(
    'Agent account deleted',
    `${deleted.account?.fullName || 'Agent'} (${email}) | ${cleanup.deletedListings} listing(s) removed`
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

