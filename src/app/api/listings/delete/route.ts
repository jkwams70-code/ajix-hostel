import { NextRequest, NextResponse } from 'next/server';
import { deleteAgentListing } from '@/server/adminStore';

type DeleteListingPayload = {
  accountEmail?: string;
  listingId?: string;
  clientReference?: string;
};

export async function POST(request: NextRequest) {
  let payload: DeleteListingPayload;
  try {
    payload = (await request.json()) as DeleteListingPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const accountEmail = payload.accountEmail?.trim() ?? '';
  const listingId = payload.listingId?.trim() ?? '';
  if (!accountEmail || !listingId) {
    return NextResponse.json(
      { ok: false, error: 'accountEmail and listingId are required' },
      { status: 400 }
    );
  }

  const deleted = await deleteAgentListing({
    accountEmail,
    listingId,
    externalRef: payload.clientReference?.trim() || '',
  });

  if (!deleted) {
    return NextResponse.json({ ok: false, error: 'Listing not found' }, { status: 404 });
  }

  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

