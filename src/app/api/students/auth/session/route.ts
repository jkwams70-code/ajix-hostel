import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import { getStudentAuthAccountByEmail } from '@/server/studentAuthStore';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const secret = getStudentSessionSecret();
  if (!token || !secret) {
    return NextResponse.json(
      { ok: true, data: { session: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const email = await verifyStudentSessionToken(token, secret);
  if (!email) {
    return NextResponse.json(
      { ok: true, data: { session: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const account = await getStudentAuthAccountByEmail(email);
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
          phone: account.phone,
          favoriteHostelIds: account.favoriteHostelIds,
        },
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
