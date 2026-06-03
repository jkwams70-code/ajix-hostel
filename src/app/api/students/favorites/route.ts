import { NextRequest, NextResponse } from 'next/server';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import {
  getStudentAuthAccountByEmail,
  toggleStudentFavoriteHostel,
} from '@/server/studentAuthStore';

type ToggleFavoritePayload = {
  hostelId?: string;
};

async function getAuthenticatedStudentEmail(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const secret = getStudentSessionSecret();
  if (!token || !secret) {
    return null;
  }
  return verifyStudentSessionToken(token, secret);
}

export async function GET(request: NextRequest) {
  const email = await getAuthenticatedStudentEmail(request);
  if (!email) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const account = await getStudentAuthAccountByEmail(email);
  return NextResponse.json(
    { ok: true, data: { favorites: account?.favoriteHostelIds || [] } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

export async function POST(request: NextRequest) {
  const email = await getAuthenticatedStudentEmail(request);
  if (!email) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let payload: ToggleFavoritePayload;
  try {
    payload = (await request.json()) as ToggleFavoritePayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const hostelId = payload.hostelId?.trim() || '';
  if (!hostelId) {
    return NextResponse.json({ ok: false, error: 'hostelId is required' }, { status: 400 });
  }

  const result = await toggleStudentFavoriteHostel(email, hostelId);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: 'Unable to update favorite' }, { status: 400 });
  }
  return NextResponse.json(
    { ok: true, data: { favorites: result.favorites } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
