import { NextRequest, NextResponse } from 'next/server';
import { saveImageDataUrl } from '@/server/uploadStore';

type UploadPayload = {
  dataUrl?: string;
  category?: string;
};

export async function POST(request: NextRequest) {
  let payload: UploadPayload;
  try {
    payload = (await request.json()) as UploadPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const dataUrl = payload.dataUrl?.trim() || '';
  if (!dataUrl) {
    return NextResponse.json({ ok: false, error: 'dataUrl is required' }, { status: 400 });
  }

  const saved = await saveImageDataUrl({
    dataUrl,
    category: payload.category?.trim() || 'image',
  });
  if (!saved) {
    return NextResponse.json({ ok: false, error: 'Unsupported image format or size' }, { status: 400 });
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        url: saved.urlPath,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
