import { NextResponse } from 'next/server';
import { hasAnyStudentAuthAccount } from '@/server/studentAuthStore';

export async function GET() {
  const hasAccounts = await hasAnyStudentAuthAccount();
  return NextResponse.json(
    { ok: true, data: { hasAccounts } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
