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
  clientKey?: string;
  durationDays?: number;
};

function sanitizeClientKey(value: string): string {
  return normalizeViewerKey(value).replace(/[^a-z0-9:_-]/g, '').slice(0, 80);
}

async function resolveViewerKey(
  request: NextRequest,
  payload?: UnlockPayload
): Promise<string> {
  const studentToken = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const studentSecret = getStudentSessionSecret();
  if (studentToken && studentSecret) {
    const studentEmail = await verifyStudentSessionToken(studentToken, studentSecret);
    if (studentEmail) {
      return `student:${normalizeViewerKey(studentEmail)}`;
    }
  }

  const rawClientKey =
    payload?.clientKey?.trim() ||
    request.headers.get('x-ajix-client-key') ||
    request.nextUrl.searchParams.get('clientKey') ||
    '';
  const clientKey = sanitizeClientKey(rawClientKey);
  if (clientKey) {
    return `guest:${clientKey}`;
  }
  return '';
}

export async function GET(request: NextRequest) {
  const viewerKey = await resolveViewerKey(request);
  if (!viewerKey) {
    return NextResponse.json(
      { ok: true, data: { unlocks: [], viewerKey: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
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
        error: 'Sign in as a student or continue as guest before unlocking contacts.',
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
    { ok: true, data: { unlock: granted.unlock } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
