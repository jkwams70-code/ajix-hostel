import { randomBytes } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

const UPLOAD_DIR = path.join(process.cwd(), '.ajix-data', 'uploads');
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

type ParsedDataUrl = {
  mimeType: string;
  bytes: Buffer;
};

function sanitizeSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

function parseImageDataUrl(dataUrl: string): ParsedDataUrl | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return null;
  }

  const mimeType = match[1].toLowerCase();
  if (!MIME_TO_EXT[mimeType]) {
    return null;
  }

  const base64Body = match[2];
  let bytes: Buffer;
  try {
    bytes = Buffer.from(base64Body, 'base64');
  } catch {
    return null;
  }
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
    return null;
  }

  return { mimeType, bytes };
}

export function isImageDataUrl(value: string): boolean {
  return /^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(value);
}

export async function saveImageDataUrl(input: {
  dataUrl: string;
  category?: string;
}): Promise<{ fileName: string; urlPath: string; mimeType: string } | null> {
  const parsed = parseImageDataUrl(input.dataUrl);
  if (!parsed) {
    return null;
  }

  const extension = MIME_TO_EXT[parsed.mimeType];
  const category = sanitizeSegment(input.category || 'image') || 'image';
  const fileName = `${category}-${Date.now()}-${randomBytes(5).toString('hex')}.${extension}`;
  const targetPath = path.join(UPLOAD_DIR, fileName);

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(targetPath, parsed.bytes);

  return {
    fileName,
    urlPath: `/api/uploads/${fileName}`,
    mimeType: parsed.mimeType,
  };
}

export async function readUploadedImage(fileName: string): Promise<{ mimeType: string; bytes: Buffer } | null> {
  const safeName = fileName.trim();
  if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(safeName)) {
    return null;
  }

  const extension = safeName.split('.').pop()?.toLowerCase() || '';
  const mimeType =
    extension === 'jpg' || extension === 'jpeg'
      ? 'image/jpeg'
      : extension === 'png'
        ? 'image/png'
        : extension === 'webp'
          ? 'image/webp'
          : extension === 'gif'
            ? 'image/gif'
            : extension === 'avif'
              ? 'image/avif'
              : '';
  if (!mimeType) {
    return null;
  }

  const targetPath = path.join(UPLOAD_DIR, safeName);
  try {
    const bytes = await fs.readFile(targetPath);
    return { mimeType, bytes };
  } catch {
    return null;
  }
}
