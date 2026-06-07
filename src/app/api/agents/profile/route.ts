import { NextRequest, NextResponse } from 'next/server';
import {
  getAgentListingStatusesByEmail,
  getAgentModerationByEmail,
  updateAgentProfile,
} from '@/server/adminStore';
import { updateAgentAuthAccountIdentity } from '@/server/agentAuthStore';
import { normalizeImageValue } from '@/server/imageNormalization';

type UpdateAgentProfilePayload = {
  accountEmail?: string;
  fullName?: string;
  avatar?: string;
  agency?: {
    agencyName?: string;
    phone?: string;
    whatsapp?: string;
    bio?: string;
    schools?: string[];
    city?: string;
  };
};

function toArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => String(item ?? '')).filter(Boolean);
}

export async function POST(request: NextRequest) {
  let payload: UpdateAgentProfilePayload;
  try {
    payload = (await request.json()) as UpdateAgentProfilePayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const accountEmail = payload.accountEmail?.trim() ?? '';
  if (!accountEmail) {
    return NextResponse.json({ ok: false, error: 'accountEmail is required' }, { status: 400 });
  }
  const normalizedAvatar = await normalizeImageValue(payload.avatar?.trim() || '', 'agent-avatar');

  const updated = await updateAgentProfile({
    accountEmail,
    fullName: payload.fullName?.trim() || '',
    avatar: normalizedAvatar,
    agency: {
      agencyName: payload.agency?.agencyName?.trim() || '',
      phone: payload.agency?.phone?.trim() || '',
      whatsapp: payload.agency?.whatsapp?.trim() || '',
      bio: payload.agency?.bio?.trim() || '',
      schools: toArray(payload.agency?.schools),
      city: payload.agency?.city?.trim() || '',
    },
  });

  await updateAgentAuthAccountIdentity({
    email: accountEmail,
    fullName: payload.fullName?.trim() || undefined,
    avatar: normalizedAvatar || undefined,
  });

  if (!updated) {
    return NextResponse.json({ ok: false, error: 'Agent profile not found' }, { status: 404 });
  }

  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

export async function GET(request: NextRequest) {
  const accountEmail = request.nextUrl.searchParams.get('accountEmail')?.trim() || '';
  if (!accountEmail) {
    return NextResponse.json({ ok: false, error: 'accountEmail is required' }, { status: 400 });
  }

  const [listings, moderation] = await Promise.all([
    getAgentListingStatusesByEmail(accountEmail),
    getAgentModerationByEmail(accountEmail),
  ]);
  return NextResponse.json(
    {
      ok: true,
      data: {
        listings,
        agentStatus: moderation?.status || 'active',
        agentSuspensionReason: moderation?.suspendReason || '',
        agentDeleteRequestedAt: moderation?.deleteRequestedAt || '',
        agentDeleteDueAt: moderation?.deleteDueAt || '',
        agentDeleteReason: moderation?.deleteReason || '',
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
