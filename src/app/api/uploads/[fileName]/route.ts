import { NextRequest, NextResponse } from 'next/server';
import { readUploadedImage } from '@/server/uploadStore';

type RouteContext = {
  params: Promise<{
    fileName: string;
  }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const { fileName } = await context.params;
  const image = await readUploadedImage(fileName);
  if (!image) {
    return NextResponse.json({ ok: false, error: 'Image not found' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(image.bytes), {
    status: 200,
    headers: {
      'Content-Type': image.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
