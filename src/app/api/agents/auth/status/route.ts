import { NextResponse } from 'next/server';
import { hasAnyAgentAuthAccount } from '@/server/agentAuthStore';

export async function GET() {
  const hasAccounts = await hasAnyAgentAuthAccount();
  return NextResponse.json(
    { ok: true, data: { hasAccounts } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
