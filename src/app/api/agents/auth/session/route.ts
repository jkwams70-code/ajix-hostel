import { NextRequest, NextResponse } from 'next/server';
import { AGENT_SESSION_COOKIE, getAgentSessionSecret, verifyAgentSessionToken } from '@/lib/agentAuth';
import { getAgentAuthAccountByEmail } from '@/server/agentAuthStore';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  if (!token || !secret) {
    return NextResponse.json(
      { ok: true, data: { session: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const email = await verifyAgentSessionToken(token, secret);
  if (!email) {
    return NextResponse.json(
      { ok: true, data: { session: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const account = await getAgentAuthAccountByEmail(email);
  if (!account) {
    return NextResponse.json(
      { ok: true, data: { session: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        session: {
          email: account.email,
          fullName: account.fullName,
          avatar: account.avatar || '',
        },
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
