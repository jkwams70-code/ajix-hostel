import { NextRequest, NextResponse } from 'next/server';
import {
  getContactUnlocksForViewer,
  listStudentAccessRequestsForViewer,
  normalizeViewerKey,
  submitStudentAccessRequest,
  submitStudentAccessTransaction,
} from '@/server/monetizationStore';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';

type StudentAccessPayload =
  | {
      action: 'request';
      planId: 'guest_7day' | 'member_annual';
      planLabel: string;
      durationDays: number;
      amount: number;
      paymentReference?: string;
      guestName?: string;
      guestPhone?: string;
      guestEmail?: string;
      clientKey?: string;
    }
  | {
      action: 'submitTransaction';
      requestId: string;
      transactionId: string;
      proofImageUrl: string;
      clientKey?: string;
    };

function sanitizeClientKey(value: string): string {
  return normalizeViewerKey(value).replace(/[^a-z0-9:_-]/g, '').slice(0, 80);
}

async function resolveViewerContext(
  request: NextRequest,
  payload?: Partial<StudentAccessPayload>
): Promise<{ viewerKey: string; actorType: 'guest' | 'student'; studentEmail?: string }> {
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const secret = getStudentSessionSecret();
  if (token && secret) {
    const email = await verifyStudentSessionToken(token, secret);
    if (email) {
      return {
        viewerKey: `student:${normalizeViewerKey(email)}`,
        actorType: 'student',
        studentEmail: normalizeViewerKey(email),
      };
    }
  }

  const payloadClientKey = typeof payload?.clientKey === 'string' ? payload.clientKey : '';
  const rawClientKey =
    payloadClientKey ||
    request.headers.get('x-ajix-client-key') ||
    request.nextUrl.searchParams.get('clientKey') ||
    '';
  const clientKey = sanitizeClientKey(rawClientKey);
  if (!clientKey) {
    return { viewerKey: '', actorType: 'guest' };
  }
  const cleanClientKey = clientKey.startsWith('guest:') ? clientKey.slice('guest:'.length) : clientKey;
  return {
    viewerKey: `guest:${cleanClientKey}`,
    actorType: 'guest',
  };
}

export async function GET(request: NextRequest) {
  const { viewerKey } = await resolveViewerContext(request);
  if (!viewerKey) {
    return NextResponse.json(
      { ok: true, data: { viewerKey: null, requests: [], unlocks: [] } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const [requests, unlocks] = await Promise.all([
    listStudentAccessRequestsForViewer(viewerKey, 20),
    getContactUnlocksForViewer(viewerKey),
  ]);

  return NextResponse.json(
    { ok: true, data: { viewerKey, requests, unlocks } },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

export async function POST(request: NextRequest) {
  let payload: StudentAccessPayload;
  try {
    payload = (await request.json()) as StudentAccessPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const context = await resolveViewerContext(request, payload);
  if (!context.viewerKey) {
    return NextResponse.json(
      { ok: false, error: 'Continue as guest or sign in as student before making payment requests.' },
      { status: 401 }
    );
  }

  if (payload.action === 'request') {
    const planId = payload.planId;
    const isValidPlan = planId === 'guest_7day' || planId === 'member_annual';
    if (!isValidPlan) {
      return NextResponse.json({ ok: false, error: 'Invalid plan selected' }, { status: 400 });
    }

    const planDefaults =
      planId === 'guest_7day'
        ? { label: 'Guest Access (7 Days)', amount: 20, durationDays: 7 }
        : { label: 'Member Annual', amount: 100, durationDays: 365 };

    const paymentReference =
      (payload.paymentReference || '').trim() ||
      `STU-${planId.toUpperCase()}-${Date.now()}`;

    const submitted = await submitStudentAccessRequest({
      viewerKey: context.viewerKey,
      actorType: context.actorType,
      studentEmail: context.studentEmail,
      guestName: payload.guestName?.trim(),
      guestPhone: payload.guestPhone?.trim(),
      guestEmail: payload.guestEmail?.trim(),
      planId,
      planLabel: payload.planLabel?.trim() || planDefaults.label,
      durationDays: planDefaults.durationDays,
      amount: planDefaults.amount,
      paymentReference,
      note:
        context.actorType === 'guest'
          ? 'Guest unlock request'
          : 'Student member unlock request',
    });

    if (!submitted.ok) {
      return NextResponse.json(
        { ok: false, error: 'Unable to submit unlock request' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { ok: true, data: { request: submitted.record } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  if (payload.action === 'submitTransaction') {
    const requestId = payload.requestId?.trim() || '';
    const transactionId = payload.transactionId?.trim() || '';
    const proofImageUrl = payload.proofImageUrl?.trim() || '';
    if (!requestId || !transactionId || !proofImageUrl) {
      return NextResponse.json(
        { ok: false, error: 'requestId, transactionId and proofImageUrl are required' },
        { status: 400 }
      );
    }

    const submitted = await submitStudentAccessTransaction({
      requestId,
      transactionId,
      proofImageUrl,
    });
    if (!submitted.ok) {
      return NextResponse.json(
        { ok: false, error: 'Unable to submit transaction details' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { ok: true, data: { request: submitted.record } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
}
