import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  getAdminSessionSecret,
  verifyAdminSessionToken,
} from '@/lib/adminAuth';
import {
  addSchool,
  getDashboardSnapshot,
  setAgentFlag,
  scheduleAgentDeletion,
  setAgentStatus,
  setAgentVerified,
  setListingFlag,
  setListingStatus,
  type AdminAgentStatus,
  type AdminListingStatus,
} from '@/server/adminStore';

type DashboardActionPayload =
  | {
      action: 'listing.setStatus';
      listingId: string;
      status: AdminListingStatus;
      reason?: string;
    }
  | {
      action: 'listing.flag';
      listingId: string;
      flagged: boolean;
    }
  | {
      action: 'agent.verify';
      agentId: string;
      verified: boolean;
    }
  | {
      action: 'agent.setStatus';
      agentId: string;
      status: AdminAgentStatus;
      reason?: string;
    }
  | {
      action: 'agent.flag';
      agentId: string;
      flagged: boolean;
      reason?: string;
    }
  | {
      action: 'agent.delete';
      agentId: string;
      reason?: string;
    }
  | {
      action: 'school.add';
      name: string;
    };

const CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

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

  const data = await getDashboardSnapshot();
  return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
}

export async function POST(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let payload: DashboardActionPayload;
  try {
    payload = (await request.json()) as DashboardActionPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  switch (payload.action) {
    case 'listing.setStatus': {
      if (!payload.listingId) {
        return NextResponse.json({ ok: false, error: 'listingId is required' }, { status: 400 });
      }
      const found = await setListingStatus(
        payload.listingId,
        payload.status,
        payload.status === 'halted' ? payload.reason : undefined
      );
      if (!found) {
        return NextResponse.json({ ok: false, error: 'Listing not found' }, { status: 404 });
      }
      break;
    }
    case 'listing.flag': {
      if (!payload.listingId) {
        return NextResponse.json({ ok: false, error: 'listingId is required' }, { status: 400 });
      }
      const found = await setListingFlag(payload.listingId, payload.flagged);
      if (!found) {
        return NextResponse.json({ ok: false, error: 'Listing not found' }, { status: 404 });
      }
      break;
    }
    case 'agent.verify': {
      if (!payload.agentId) {
        return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
      }
      const found = await setAgentVerified(payload.agentId, payload.verified);
      if (!found) {
        return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
      }
      break;
    }
    case 'agent.setStatus': {
      if (!payload.agentId) {
        return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
      }
      const found = await setAgentStatus(payload.agentId, payload.status, payload.reason);
      if (!found) {
        return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
      }
      break;
    }
    case 'agent.flag': {
      if (!payload.agentId) {
        return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
      }
      const found = await setAgentFlag(payload.agentId, payload.flagged, payload.reason);
      if (!found) {
        return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
      }
      break;
    }
    case 'agent.delete': {
      if (!payload.agentId) {
        return NextResponse.json({ ok: false, error: 'agentId is required' }, { status: 400 });
      }
      const found = await scheduleAgentDeletion(payload.agentId, payload.reason);
      if (!found) {
        return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
      }
      break;
    }
    case 'school.add': {
      const created = await addSchool(payload.name);
      if (!created) {
        return NextResponse.json({ ok: false, error: 'School already exists or is invalid' }, { status: 409 });
      }
      break;
    }
    default:
      return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  }

  const data = await getDashboardSnapshot();
  return NextResponse.json({ ok: true, data }, { headers: CACHE_HEADERS });
}
