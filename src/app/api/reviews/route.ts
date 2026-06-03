import { NextRequest, NextResponse } from 'next/server';
import {
  addReview,
  listReviewsForTarget,
  toggleReviewLike,
  type ReviewTargetType,
} from '@/server/reviewStore';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import {
  AGENT_SESSION_COOKIE,
  getAgentSessionSecret,
  verifyAgentSessionToken,
} from '@/lib/agentAuth';
import { getStudentAuthAccountByEmail } from '@/server/studentAuthStore';
import { getAgentAuthAccountByEmail } from '@/server/agentAuthStore';

function isTargetType(value: string): value is ReviewTargetType {
  return value === 'hostel' || value === 'agent';
}

async function resolveActor(request: NextRequest) {
  const studentToken = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const studentSecret = getStudentSessionSecret();
  if (studentToken && studentSecret) {
    const studentEmail = await verifyStudentSessionToken(studentToken, studentSecret);
    if (studentEmail) {
      const student = await getStudentAuthAccountByEmail(studentEmail);
      if (student) {
        return {
          role: 'student' as const,
          name: student.fullName,
          key: student.email,
        };
      }
    }
  }

  const agentToken = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const agentSecret = getAgentSessionSecret();
  if (agentToken && agentSecret) {
    const agentEmail = await verifyAgentSessionToken(agentToken, agentSecret);
    if (agentEmail) {
      const agent = await getAgentAuthAccountByEmail(agentEmail);
      if (agent) {
        return {
          role: 'agent' as const,
          name: agent.fullName,
          key: agent.email,
        };
      }
    }
  }

  return null;
}

export async function GET(request: NextRequest) {
  const targetTypeRaw = request.nextUrl.searchParams.get('targetType') || '';
  const targetId = request.nextUrl.searchParams.get('targetId') || '';
  const clientKey = request.nextUrl.searchParams.get('clientKey') || '';
  if (!isTargetType(targetTypeRaw) || !targetId.trim()) {
    return NextResponse.json({ ok: false, error: 'targetType and targetId are required' }, { status: 400 });
  }

  const actor = await resolveActor(request);
  const voterKey = actor?.key || clientKey.trim().toLowerCase();
  const reviews = await listReviewsForTarget(targetTypeRaw, targetId, voterKey);
  return NextResponse.json({ ok: true, data: { reviews } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  let payload: {
    targetType?: string;
    targetId?: string;
    rating?: number;
    comment?: string;
    guestName?: string;
    clientKey?: string;
  };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const targetTypeRaw = payload?.targetType || '';
  const targetIdRaw = payload?.targetId || '';
  if (!payload || !isTargetType(targetTypeRaw) || !targetIdRaw.trim()) {
    return NextResponse.json({ ok: false, error: 'targetType and targetId are required' }, { status: 400 });
  }
  const targetType: ReviewTargetType = targetTypeRaw;
  const targetId = targetIdRaw.trim();

  const actor = await resolveActor(request);
  const guestName = payload.guestName?.trim() || '';
  const clientKey = payload.clientKey?.trim().toLowerCase() || '';
  const authorName = actor?.name || guestName;
  const authorKey = actor?.key || clientKey;
  const authorRole = actor?.role || 'guest';
  if (!authorName || !authorKey) {
    return NextResponse.json(
      { ok: false, error: 'Guest reviews require guestName and clientKey' },
      { status: 400 }
    );
  }

  const created = await addReview({
    targetType,
    targetId,
    rating: Number(payload.rating || 0),
    comment: payload.comment || '',
    authorName,
    authorKey,
    authorRole,
  });
  if (!created.ok) {
    return NextResponse.json({ ok: false, error: 'Unable to submit review' }, { status: 400 });
  }

  const reviews = await listReviewsForTarget(targetType, targetId, authorKey);
  return NextResponse.json({ ok: true, data: { review: created.review, reviews } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: NextRequest) {
  let payload: { reviewId?: string; clientKey?: string };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const actor = await resolveActor(request);
  const voterKey = actor?.key || payload.clientKey?.trim().toLowerCase() || '';
  if (!payload.reviewId?.trim() || !voterKey) {
    return NextResponse.json({ ok: false, error: 'reviewId and voter identity are required' }, { status: 400 });
  }

  const result = await toggleReviewLike({
    reviewId: payload.reviewId,
    voterKey,
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: 'Review not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, data: { review: result.review } }, { headers: { 'Cache-Control': 'no-store' } });
}
