const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export const ADMIN_SESSION_COOKIE = 'ajix_admin_session';

function textToBytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let result = '';

  for (const byte of bytes) {
    result += byte.toString(16).padStart(2, '0');
  }

  return result;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return diff === 0;
}

async function signValue(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textToBytes(secret) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, textToBytes(message) as BufferSource);
  return toHex(signature);
}

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD ?? '';
}

export function getAdminSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET ?? getAdminPassword();
}

export function getAdminSessionMaxAge(): number {
  return ADMIN_SESSION_TTL_SECONDS;
}

export async function createAdminSessionToken(secret: string): Promise<string> {
  const expiry = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SECONDS;
  const signature = await signValue(`admin:${expiry}`, secret);
  return `${expiry}.${signature}`;
}

export async function verifyAdminSessionToken(token: string, secret: string): Promise<boolean> {
  if (!token || !secret) {
    return false;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }

  const expiryText = parts[0];
  const signature = parts[1];
  if (!expiryText || !signature) {
    return false;
  }

  const expiry = Number.parseInt(expiryText, 10);
  if (!Number.isFinite(expiry)) {
    return false;
  }

  const now = Math.floor(Date.now() / 1000);
  if (expiry <= now) {
    return false;
  }

  const expected = await signValue(`admin:${expiry}`, secret);
  return constantTimeEqual(signature, expected);
}
