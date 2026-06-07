import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { getDatabase } from '@/server/database';
import { setAgentSubscription } from '@/server/monetizationStore';

type StoredAgentAuthAccount = {
  email: string;
  fullName: string;
  avatar?: string;
  passwordSalt: string;
  passwordHash: string;
  accountState: 'active' | 'pending_delete' | 'deleted';
  deleteRequestedAt?: string | null;
  deleteDueAt?: string | null;
  deleteReason?: string | null;
  deletedAt?: string | null;
  purgeAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

type AgentAuthAccount = {
  email: string;
  fullName: string;
  avatar?: string;
  accountState: 'active' | 'pending_delete' | 'deleted';
  deleteRequestedAt?: string | null;
  deleteDueAt?: string | null;
  deleteReason?: string | null;
  deletedAt?: string | null;
  purgeAt?: string | null;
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

function parseDateTime(value: string | null | undefined): number {
  if (!value) {
    return NaN;
  }
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : NaN;
}

function sanitizeAccount(account: StoredAgentAuthAccount): AgentAuthAccount {
  return {
    email: account.email,
    fullName: account.fullName,
    avatar: account.avatar,
    accountState: account.accountState || 'active',
    deleteRequestedAt: account.deleteRequestedAt || null,
    deleteDueAt: account.deleteDueAt || null,
    deleteReason: account.deleteReason || null,
    deletedAt: account.deletedAt || null,
    purgeAt: account.purgeAt || null,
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
        accountState,
        deleteRequestedAt,
        deleteDueAt,
        deleteReason,
        deletedAt,
        purgeAt,
        createdAt,
        updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` 
    ).run(
      email,
      fullName,
      avatar,
      passwordSalt,
      passwordHash,
      'active',
      null,
      null,
      null,
      null,
      null,
      now,
      now
    );

    // Auto-activate free subscription for new agents
    const agentId = `agent-${normalizeEmail(email).replace(/[^\w]/g, '-')}`;
    await setAgentSubscription({
      agentId,
      status: 'active',
      source: 'default',
      planLabel: 'Free',
      startsAt: now,
      note: 'Auto-activated free tier on registration',
    });
  }

  return {
    ok: true,
    account: {
      email,
      fullName,
      avatar,
      accountState: 'active',
      deleteRequestedAt: null,
      deleteDueAt: null,
      deleteReason: null,
      deletedAt: null,
      purgeAt: null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    },
  };
}

export async function authenticateAgentAuthAccount(
  emailInput: string,
  password: string
): Promise<AgentAuthAccount | null> {
  await purgeExpiredAgentAuthAccounts();
  const email = normalizeEmail(emailInput);
  if (!email || !password) {
    return null;
  }

  const db = getDatabase();
  const account = db
    .prepare(
      `SELECT
        email,
        fullName,
        avatar,
        passwordSalt,
        passwordHash,
        accountState,
        deleteRequestedAt,
        deleteDueAt,
        deleteReason,
        deletedAt,
        purgeAt,
        createdAt,
        updatedAt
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

  const pendingDeleteDueAt = parseDateTime(account.deleteDueAt);
  if (
    account.accountState === 'deleted' ||
    (account.accountState === 'pending_delete' && Number.isFinite(pendingDeleteDueAt) && pendingDeleteDueAt <= Date.now())
  ) {
    return null;
  }

  return sanitizeAccount(account);
}

export async function getAgentAuthAccountByEmail(emailInput: string): Promise<AgentAuthAccount | null> {
  await purgeExpiredAgentAuthAccounts();
  const email = normalizeEmail(emailInput);
  if (!email) {
    return null;
  }

  const db = getDatabase();
  const account = db
    .prepare(
      `SELECT
        email,
        fullName,
        avatar,
        accountState,
        deleteRequestedAt,
        deleteDueAt,
        deleteReason,
        deletedAt,
        purgeAt,
        createdAt,
        updatedAt
       FROM agents
       WHERE email = ?`
    )
    .get(email) as StoredAgentAuthAccount | undefined;

  const pendingDeleteDueAt = parseDateTime(account?.deleteDueAt);
  if (
    !account ||
    account.accountState === 'deleted' ||
    (account.accountState === 'pending_delete' && Number.isFinite(pendingDeleteDueAt) && pendingDeleteDueAt <= Date.now())
  ) {
    return null;
  }

  return sanitizeAccount(account);
}

export async function listAgentAuthAccounts(): Promise<AgentAuthAccount[]> {
  await purgeExpiredAgentAuthAccounts();
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT
        email,
        fullName,
        avatar,
        accountState,
        deleteRequestedAt,
        deleteDueAt,
        deleteReason,
        deletedAt,
        purgeAt,
        createdAt,
        updatedAt
       FROM agents
       ORDER BY updatedAt DESC, createdAt DESC`
    )
    .all() as StoredAgentAuthAccount[];

  return rows.map((account) => sanitizeAccount(account));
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

export async function scheduleAgentAuthAccountDeletion(
  emailInput: string,
  reason: string
): Promise<boolean> {
  const email = normalizeEmail(emailInput);
  const normalizedReason = reason.trim();
  if (!email || !normalizedReason) {
    return false;
  }

  const account = await getAgentAuthAccountByEmail(email);
  if (!account) {
    return false;
  }

  const now = nowIso();
  const dueAt = new Date(now);
  dueAt.setHours(dueAt.getHours() + 24);

  const db = getDatabase();
  db.prepare(
    `UPDATE agents
     SET accountState = ?, deleteRequestedAt = ?, deleteDueAt = ?, deleteReason = ?, deletedAt = NULL, purgeAt = NULL, updatedAt = ?
     WHERE email = ?`
  ).run('pending_delete', now, dueAt.toISOString(), normalizedReason, now, email);

  return true;
}

export async function clearAgentAuthAccountDeletion(emailInput: string): Promise<boolean> {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return false;
  }

  const account = await getAgentAuthAccountByEmail(email);
  if (!account) {
    return false;
  }

  const db = getDatabase();
  db.prepare(
    `UPDATE agents
     SET accountState = ?, deleteRequestedAt = NULL, deleteDueAt = NULL, deleteReason = NULL, deletedAt = NULL, purgeAt = NULL, updatedAt = ?
     WHERE email = ?`
  ).run('active', nowIso(), email);
  return true;
}

export async function markAgentAuthAccountDeleted(emailInput: string): Promise<boolean> {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return false;
  }

  const account = await getAgentAuthAccountByEmail(email);
  if (!account) {
    return false;
  }

  const now = nowIso();
  const db = getDatabase();
  db.prepare(
    `UPDATE agents
     SET accountState = ?, deletedAt = ?, purgeAt = NULL, updatedAt = ?
     WHERE email = ?`
  ).run('deleted', now, now, email);
  return true;
}

export async function purgeExpiredAgentAuthAccounts(): Promise<number> {
  return 0;
}

export async function hasAnyAgentAuthAccount(): Promise<boolean> {
  await purgeExpiredAgentAuthAccounts();
  const db = getDatabase();
  const result = db
    .prepare("SELECT COUNT(*) AS count FROM agents WHERE accountState IS NULL OR accountState != 'deleted'")
    .get() as { count: number } | undefined;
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
