import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  getAdminSessionSecret,
  verifyAdminSessionToken,
} from '@/lib/adminAuth';
import { addSupportReply, listAllSupportThreads } from '@/server/supportStore';
import { recordSessionActivity } from '@/server/adminStore';

async function isAuthorized(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value ?? '';
  const secret = getAdminSessionSecret();
  if (!secret || !token) {
    return false;
  }
  return verifyAdminSessionToken(token, secret);
}

export async function GET(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const threads = await listAllSupportThreads();
  return NextResponse.json({ ok: true, data: { threads } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let payload: { threadId?: string; message?: string; markResolved?: boolean };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const replied = await addSupportReply({
    threadId: payload.threadId || '',
    senderRole: 'admin',
    senderName: 'AJIX Admin',
    senderKey: 'admin',
    message: payload.message || '',
    markResolved: Boolean(payload.markResolved),
  });
  if (!replied.ok) {
    return NextResponse.json({ ok: false, error: 'Unable to send reply' }, { status: 400 });
  }

  const repliedThreadId = (payload.threadId || '').trim() || 'unknown-thread';
  await recordSessionActivity('Admin replied to support thread', repliedThreadId);

  const threads = await listAllSupportThreads();
  return NextResponse.json({ ok: true, data: { thread: replied.thread, threads } }, { headers: { 'Cache-Control': 'no-store' } });
}
