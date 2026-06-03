import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { getDatabase } from '@/server/database';

type StoredAgentAuthAccount = {
  email: string;
  fullName: string;
  avatar?: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
};

type AgentAuthAccount = {
  email: string;
  fullName: string;
  avatar?: string;
  createdAt: string;
  updatedAt: string;
};

type RegisterInput = {
  email: string;
  fullName: string;
  password: string;
  avatar?: string;
  allowOverwrite?: boolean;
};

type UpdateIdentityInput = {
  email: string;
  fullName?: string;
  avatar?: string;
};

type RegisterResult =
  | { ok: true; account: AgentAuthAccount }
  | { ok: false; reason: 'exists' | 'invalid' };

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString('hex');
}

function sanitizeAccount(account: StoredAgentAuthAccount): AgentAuthAccount {
  return {
    email: account.email,
    fullName: account.fullName,
    avatar: account.avatar,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

export async function registerAgentAuthAccount(input: RegisterInput): Promise<RegisterResult> {
  const email = normalizeEmail(input.email);
  const fullName = input.fullName.trim();
  const password = input.password;
  const avatar = input.avatar?.trim() || undefined;
  const allowOverwrite = Boolean(input.allowOverwrite);

  if (!email || !fullName || password.length < 8) {
    return { ok: false, reason: 'invalid' };
  }

  const db = getDatabase();
  const existing = db
    .prepare('SELECT email, createdAt FROM agents WHERE email = ?')
    .get(email) as { email: string; createdAt: string } | undefined;
  if (existing && !allowOverwrite) {
    return { ok: false, reason: 'exists' };
  }

  const now = nowIso();
  const passwordSalt = randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, passwordSalt);

  if (existing) {
    db.prepare(
      `UPDATE agents
       SET fullName = ?, avatar = ?, passwordSalt = ?, passwordHash = ?, updatedAt = ?
       WHERE email = ?`
    ).run(fullName, avatar, passwordSalt, passwordHash, now, email);
  } else {
    db.prepare(
      `INSERT INTO agents (
        email,
        fullName,
        avatar,
        passwordSalt,
        passwordHash,
        createdAt,
        updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(email, fullName, avatar, passwordSalt, passwordHash, now, now);
  }

  return {
    ok: true,
    account: {
      email,
      fullName,
      avatar,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    },
  };
}

export async function authenticateAgentAuthAccount(
  emailInput: string,
  password: string
): Promise<AgentAuthAccount | null> {
  const email = normalizeEmail(emailInput);
  if (!email || !password) {
    return null;
  }

  const db = getDatabase();
  const account = db
    .prepare(
      `SELECT email, fullName, avatar, passwordSalt, passwordHash, createdAt, updatedAt
       FROM agents
       WHERE email = ?`
    )
    .get(email) as StoredAgentAuthAccount | undefined;

  if (!account) {
    return null;
  }

  const expectedHash = hashPassword(password, account.passwordSalt);
  const storedBuffer = Buffer.from(account.passwordHash, 'hex');
  const expectedBuffer = Buffer.from(expectedHash, 'hex');
  if (storedBuffer.length !== expectedBuffer.length) {
    return null;
  }
  if (!timingSafeEqual(storedBuffer, expectedBuffer)) {
    return null;
  }

  return sanitizeAccount(account);
}

export async function getAgentAuthAccountByEmail(emailInput: string): Promise<AgentAuthAccount | null> {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return null;
  }

  const db = getDatabase();
  const account = db
    .prepare(
      `SELECT email, fullName, avatar, createdAt, updatedAt
       FROM agents
       WHERE email = ?`
    )
    .get(email) as StoredAgentAuthAccount | undefined;

  return account ? sanitizeAccount(account) : null;
}

export async function updateAgentAuthAccountIdentity(input: UpdateIdentityInput): Promise<boolean> {
  const email = normalizeEmail(input.email);
  if (!email) {
    return false;
  }

  const fullName = input.fullName?.trim();
  const avatar = input.avatar?.trim();
  const account = await getAgentAuthAccountByEmail(email);
  if (!account) {
    return false;
  }

  const nextName = fullName || account.fullName;
  const nextAvatar = typeof avatar === 'string' ? avatar || undefined : account.avatar;
  if (account.fullName === nextName && account.avatar === nextAvatar) {
    return false;
  }

  const now = nowIso();
  const db = getDatabase();
  db.prepare('UPDATE agents SET fullName = ?, avatar = ?, updatedAt = ? WHERE email = ?').run(
    nextName,
    nextAvatar,
    now,
    email
  );

  return true;
}

export async function hasAnyAgentAuthAccount(): Promise<boolean> {
  const db = getDatabase();
  const result = db.prepare('SELECT COUNT(*) AS count FROM agents').get();
  return Boolean(result && result.count > 0);
}

export async function deleteAgentAuthAccountByEmail(
  emailInput: string
): Promise<{ ok: boolean; account?: AgentAuthAccount }> {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return { ok: false };
  }

  const account = await getAgentAuthAccountByEmail(email);
  if (!account) {
    return { ok: false };
  }

  const db = getDatabase();
  db.prepare('DELETE FROM agents WHERE email = ?').run(email);

  return { ok: true, account };
}
