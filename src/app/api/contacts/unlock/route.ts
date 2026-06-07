import { NextRequest, NextResponse } from 'next/server';
import {
  getContactUnlocksForViewer,
  grantContactUnlock,
  normalizeViewerKey,
} from '@/server/monetizationStore';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';

type UnlockPayload = {
  listingId?: string;
  durationDays?: number;
};

async function resolveViewerKey(
  request: NextRequest,
  payload?: UnlockPayload
): Promise<string | null> {
  const studentToken = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const studentSecret = getStudentSessionSecret();
  if (studentToken && studentSecret) {
    const studentEmail = await verifyStudentSessionToken(studentToken, studentSecret);
    if (studentEmail) {
      return `student:${normalizeViewerKey(studentEmail)}`;
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  const viewerKey = await resolveViewerKey(request);
  if (!viewerKey) {
    return NextResponse.json(
      { ok: false, error: 'Student login required to unlock contacts.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }
  const unlocks = await getContactUnlocksForViewer(viewerKey);
  return NextResponse.json(
    { ok: true, data: { unlocks, viewerKey } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

export async function POST(request: NextRequest) {
  let payload: UnlockPayload;
  try {
    payload = (await request.json()) as UnlockPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const listingId = payload.listingId?.trim() || '';
  if (!listingId) {
    return NextResponse.json({ ok: false, error: 'listingId is required' }, { status: 400 });
  }

  const viewerKey = await resolveViewerKey(request, payload);
  if (!viewerKey) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Student login required to unlock contacts.',
      },
      { status: 401 }
    );
  }

  const granted = await grantContactUnlock({
    viewerKey,
    scope: 'listing',
    listingId,
    durationDays: payload.durationDays,
    source: 'dev',
    note: 'Local unlock for Phase 1/2 monetization flow.',
  });

  if (!granted.ok) {
    return NextResponse.json({ ok: false, error: 'Unable to unlock contact access' }, { status: 400 });
  }

  return NextResponse.json(
    { ok: true, data: { unlock: (granted as any).unlock } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
