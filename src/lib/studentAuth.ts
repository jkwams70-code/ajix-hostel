const STUDENT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const STUDENT_SESSION_COOKIE = 'ajix_student_session';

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

function fromHex(value: string): Uint8Array | null {
  if (!value || value.length % 2 !== 0) {
    return null;
  }

  const output = new Uint8Array(value.length / 2);
  for (let index = 0; index < value.length; index += 2) {
    const byte = Number.parseInt(value.slice(index, index + 2), 16);
    if (!Number.isFinite(byte)) {
      return null;
    }
    output[index / 2] = byte;
  }
  return output;
}

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(value: string): string | null {
  if (!value) {
    return null;
  }

  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  try {
    return Buffer.from(`${padded}${'='.repeat(padLength)}`, 'base64').toString('utf8');
  } catch {
    return null;
  }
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

function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = fromHex(a);
  const bBytes = fromHex(b);
  if (!aBytes || !bBytes || aBytes.length !== bBytes.length) {
    return false;
  }

  let diff = 0;
  for (let index = 0; index < aBytes.length; index += 1) {
    diff |= aBytes[index] ^ bBytes[index];
  }
  return diff === 0;
}

export function getStudentSessionSecret(): string {
  return (
    process.env.STUDENT_SESSION_SECRET ??
    process.env.AGENT_SESSION_SECRET ??
    process.env.ADMIN_SESSION_SECRET ??
    process.env.ADMIN_PASSWORD ??
    'ajix-student-dev-session-secret'
  );
}

export function getStudentSessionMaxAge(): number {
  return STUDENT_SESSION_TTL_SECONDS;
}

export async function createStudentSessionToken(email: string, secret: string): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const expiry = Math.floor(Date.now() / 1000) + STUDENT_SESSION_TTL_SECONDS;
  const payload = toBase64Url(normalizedEmail);
  const signature = await signValue(`student:${normalizedEmail}:${expiry}`, secret);
  return `${expiry}.${payload}.${signature}`;
}

export async function verifyStudentSessionToken(token: string, secret: string): Promise<string | null> {
  if (!token || !secret) {
    return null;
  }

  const [expiryText, payload, signature] = token.split('.');
  if (!expiryText || !payload || !signature) {
    return null;
  }

  const expiry = Number.parseInt(expiryText, 10);
  if (!Number.isFinite(expiry)) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (expiry <= now) {
    return null;
  }

  const decodedEmail = fromBase64Url(payload)?.trim().toLowerCase() || '';
  if (!decodedEmail) {
    return null;
  }

  const expected = await signValue(`student:${decodedEmail}:${expiry}`, secret);
  if (!constantTimeEqual(signature, expected)) {
    return null;
  }

  return decodedEmail;
}
