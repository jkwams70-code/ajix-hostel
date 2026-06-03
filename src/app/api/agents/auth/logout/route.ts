import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  getAgentSessionSecret,
  verifyAgentSessionToken,
} from '@/lib/agentAuth';
import { recordSessionActivity } from '@/server/adminStore';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  const email = token && secret ? await verifyAgentSessionToken(token, secret) : null;

  const response = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  response.cookies.set(AGENT_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });

  if (email) {
    await recordSessionActivity('Agent signed out', email);
  }
  return response;
}
