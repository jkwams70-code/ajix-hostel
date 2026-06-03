'use client';

export type AgentAuthAccount = {
  email: string;
  fullName: string;
  avatar?: string;
  createdAt?: string;
  updatedAt?: string;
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

export async function registerAgentAccount(payload: {
  fullName: string;
  email: string;
  password: string;
  avatar?: string;
  allowOverwrite?: boolean;
}): Promise<ApiResult<{ account: AgentAuthAccount }>> {
  try {
    const response = await fetch('/api/agents/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{ account: AgentAuthAccount }>(response);
  } catch (error) {
    return { ok: false, error: normalizeErrorMessage(error, 'Unable to create account'), status: 0 };
  }
}

export async function loginAgentAccount(payload: {
  email: string;
  password: string;
}): Promise<ApiResult<{ account: AgentAuthAccount }>> {
  try {
    const response = await fetch('/api/agents/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{ account: AgentAuthAccount }>(response);
  } catch (error) {
    return { ok: false, error: normalizeErrorMessage(error, 'Unable to sign in'), status: 0 };
  }
}

export async function getAgentSessionAccount(): Promise<AgentAuthAccount | null> {
  try {
    const response = await fetch('/api/agents/auth/session', {
      method: 'GET',
      cache: 'no-store',
    });
    const parsed = await parseResponse<{ session: AgentAuthAccount | null }>(response);
    if (!parsed.ok) {
      return null;
    }
    return parsed.data.session;
  } catch {
    return null;
  }
}

export async function getAgentAuthStatus(): Promise<{ hasAccounts: boolean }> {
  try {
    const response = await fetch('/api/agents/auth/status', {
      method: 'GET',
      cache: 'no-store',
    });
    const parsed = await parseResponse<{ hasAccounts: boolean }>(response);
    if (!parsed.ok) {
      return { hasAccounts: false };
    }
    return { hasAccounts: Boolean(parsed.data.hasAccounts) };
  } catch {
    return { hasAccounts: false };
  }
}

export async function logoutAgentAccount(): Promise<void> {
  try {
    await fetch('/api/agents/auth/logout', {
      method: 'POST',
    });
  } catch {
    // Ignore logout network errors; local session will still clear.
  }
}

export async function deleteAgentAccount(): Promise<ApiResult<{ deleted: boolean }>> {
  try {
    const response = await fetch('/api/agents/auth/delete', {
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
