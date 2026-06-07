'use client';

export type StudentAuthAccount = {
  email: string;
  fullName: string;
  phone: string;
  favoriteHostelIds?: string[];
};

type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number };

function normalizeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

async function parseResponse<T>(response: Response): Promise<ApiResult<T>> {
  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.ok) {
    return {
      ok: false,
      error: payload?.error || 'Request failed',
      status: response.status,
    };
  }
  return { ok: true, data: payload.data as T };
}

export async function registerStudentAccount(payload: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}): Promise<ApiResult<{ account: StudentAuthAccount }>> {
  try {
    const response = await fetch('/api/students/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{ account: StudentAuthAccount }>(response);
  } catch (error) {
    return { ok: false, error: normalizeErrorMessage(error, 'Unable to create account'), status: 0 };
  }
}

export async function loginStudentAccount(payload: {
  identifier: string;
  password: string;
}): Promise<ApiResult<{ account: StudentAuthAccount }>> {
  try {
    const response = await fetch('/api/students/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{ account: StudentAuthAccount }>(response);
  } catch (error) {
    return { ok: false, error: normalizeErrorMessage(error, 'Unable to sign in'), status: 0 };
  }
}

export async function getStudentSessionAccount(): Promise<StudentAuthAccount | null> {
  try {
    const response = await fetch('/api/students/auth/session', {
      method: 'GET',
      cache: 'no-store',
    });
    const parsed = await parseResponse<{ session: StudentAuthAccount | null }>(response);
    if (!parsed.ok) {
      return null;
    }
    return parsed.data.session;
  } catch {
    return null;
  }
}

export async function logoutStudentAccount(): Promise<void> {
  try {
    await fetch('/api/students/auth/logout', { method: 'POST' });
  } catch {
    // ignore network errors
  }
}

export async function deleteStudentAccount(): Promise<ApiResult<{ deleted: boolean }>> {
  try {
    const response = await fetch('/api/students/auth/delete', {
      method: 'POST',
    });
    return parseResponse<{ deleted: boolean }>(response);
  } catch (error) {
    return {
      ok: false,
      error: normalizeErrorMessage(error, 'Unable to delete account'),
      status: 0,
    };
  }
}
