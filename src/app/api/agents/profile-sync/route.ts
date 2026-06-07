import { NextRequest, NextResponse } from 'next/server';
import {
  AGENT_SESSION_COOKIE,
  verifyAgentSessionToken,
  getAgentSessionSecret,
} from '@/lib/agentAuth';
import { saveAgentProfile, getAgentProfileByEmail } from '@/server/agentProfileStore';
import { syncAgentProfileListings, upsertPendingAgentVerification } from '@/server/adminStore';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  
  if (!token || !secret) {
    return NextResponse.json(
      { ok: false, error: 'Not authenticated' },
      { status: 401 }
    );
  }

  const email = await verifyAgentSessionToken(token, secret);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: 'Invalid session' },
      { status: 401 }
    );
  }

  let payload: any;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const profileEmail = payload.email?.trim().toLowerCase() || '';
  if (profileEmail !== email) {
    return NextResponse.json(
      { ok: false, error: 'Email mismatch' },
      { status: 403 }
    );
  }

  try {
    await saveAgentProfile({
      email: profileEmail,
      fullName: payload.fullName || 'Agent',
      avatar: payload.avatar || undefined,
      agency: payload.agency || null,
      listings: payload.listings || [],
      updatedAt: new Date().toISOString(),
    });
    await syncAgentProfileListings({
      accountEmail: profileEmail,
      fullName: payload.fullName || 'Agent',
      avatar: payload.avatar || undefined,
      agency: {
        agencyName: payload.agency?.agencyName || '',
        phone: payload.agency?.phone || '',
        whatsapp: payload.agency?.whatsapp || '',
        bio: payload.agency?.bio || '',
        schools: Array.isArray(payload.agency?.schools) ? payload.agency?.schools : [],
        city: payload.agency?.city || '',
      },
      listings: Array.isArray(payload.listings) ? payload.listings : [],
    });
    await upsertPendingAgentVerification({
      accountEmail: profileEmail,
      fullName: payload.fullName || 'Agent',
      avatar: payload.avatar || undefined,
      agency: {
        agencyName: payload.agency?.agencyName || '',
        phone: payload.agency?.phone || '',
        whatsapp: payload.agency?.whatsapp || '',
        bio: payload.agency?.bio || '',
        schools: Array.isArray(payload.agency?.schools) ? payload.agency?.schools : [],
        city: payload.agency?.city || '',
      },
    });

    return NextResponse.json(
      { ok: true, data: { message: 'Profile synced' } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error) {
    console.error('Profile sync error:', error);
    return NextResponse.json(
      { ok: false, error: 'Failed to sync profile' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value || '';
  const secret = getAgentSessionSecret();
  
  if (!token || !secret) {
    return NextResponse.json(
      { ok: true, data: { profile: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  const email = await verifyAgentSessionToken(token, secret);
  if (!email) {
    return NextResponse.json(
      { ok: true, data: { profile: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }

  try {
    const profile = await getAgentProfileByEmail(email);
    return NextResponse.json(
      { ok: true, data: { profile } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error) {
    console.error('Profile fetch error:', error);
    return NextResponse.json(
      { ok: true, data: { profile: null } },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }
}
