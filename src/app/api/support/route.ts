import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  getAgentSessionSecret,
  verifyAgentSessionToken,
} from '@/lib/agentAuth';
import {
  STUDENT_SESSION_COOKIE,
  getStudentSessionSecret,
  verifyStudentSessionToken,
} from '@/lib/studentAuth';
import { getAgentAuthAccountByEmail } from '@/server/agentAuthStore';
import { getStudentAuthAccountByEmail } from '@/server/studentAuthStore';
import {
  addSupportReply,
  createSupportThread,
  listSupportThreadsForUser,
} from '@/server/supportStore';

type OwnerRoleHint = 'student' | 'agent';

function parseRoleHint(value: string | null | undefined): OwnerRoleHint | null {
  if (value === 'student' || value === 'agent') {
    return value;
  }
  return null;
}

async function resolveStudentOwner(request: NextRequest) {
  const studentToken = request.cookies.get(STUDENT_SESSION_COOKIE)?.value || '';
  const studentSecret = getStudentSessionSecret();
  if (studentToken && studentSecret) {
    const studentEmail = await verifyStudentSessionToken(studentToken, studentSecret);
    if (studentEmail) {
      const student = await getStudentAuthAccountByEmail(studentEmail);
      if (student) {
        return {
          role: 'student' as const,
          key: student.email,
          name: student.fullName,
        };
      }
    }
  }
  return null;
}

async function resolveAgentOwner(request: NextRequest) {
  const agentToken = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const agentSecret = getAgentSessionSecret();
  if (agentToken && agentSecret) {
    const agentEmail = await verifyAgentSessionToken(agentToken, agentSecret);
    if (agentEmail) {
      const agent = await getAgentAuthAccountByEmail(agentEmail);
      if (agent) {
        return {
          role: 'agent' as const,
          key: agent.email,
          name: agent.fullName,
        };
      }
    }
  }
  return null;
}

async function resolveOwner(request: NextRequest, roleHint: OwnerRoleHint | null) {
  if (roleHint === 'student') {
    return (await resolveStudentOwner(request)) || (await resolveAgentOwner(request));
  }
  if (roleHint === 'agent') {
    return (await resolveAgentOwner(request)) || (await resolveStudentOwner(request));
  }
  return (await resolveStudentOwner(request)) || (await resolveAgentOwner(request));
}

export async function GET(request: NextRequest) {
  const roleHint = parseRoleHint(request.nextUrl.searchParams.get('role'));
  const owner = await resolveOwner(request, roleHint);
  if (!owner) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const threads = await listSupportThreadsForUser({
    ownerRole: owner.role,
    ownerKey: owner.key,
  });
  return NextResponse.json({ ok: true, data: { threads } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  let payload: { subject?: string; message?: string; roleHint?: string };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const owner = await resolveOwner(request, parseRoleHint(payload.roleHint));
  if (!owner) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const created = await createSupportThread({
    ownerRole: owner.role,
    ownerKey: owner.key,
    ownerName: owner.name,
    subject: payload.subject || '',
    message: payload.message || '',
  });
  if (!created.ok) {
    return NextResponse.json({ ok: false, error: 'Subject and message are required' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, data: { thread: created.thread } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: NextRequest) {
  let payload: { threadId?: string; message?: string; roleHint?: string };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const owner = await resolveOwner(request, parseRoleHint(payload.roleHint));
  if (!owner) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const threads = await listSupportThreadsForUser({
    ownerRole: owner.role,
    ownerKey: owner.key,
  });
  const ownsThread = threads.some((thread) => thread.id === (payload.threadId || '').trim());
  if (!ownsThread) {
    return NextResponse.json({ ok: false, error: 'Thread not found' }, { status: 404 });
  }

  const replied = await addSupportReply({
    threadId: payload.threadId || '',
    senderRole: owner.role,
    senderName: owner.name,
    senderKey: owner.key,
    message: payload.message || '',
  });
  if (!replied.ok) {
    return NextResponse.json({ ok: false, error: 'Unable to send message' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, data: { thread: replied.thread } }, { headers: { 'Cache-Control': 'no-store' } });
}
