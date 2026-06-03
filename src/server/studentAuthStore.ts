import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { getDatabase } from '@/server/database';

type StoredStudentAuthAccount = {
  email: string;
  fullName: string;
  phone: string;
  passwordSalt: string;
  passwordHash: string;
  favoriteHostelIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type StudentAuthAccount = {
  email: string;
  fullName: string;
  phone: string;
  favoriteHostelIds: string[];
  createdAt: string;
  updatedAt: string;
};

type RegisterInput = {
  email: string;
  fullName: string;
  phone: string;
  password: string;
};

type RegisterResult =
  | { ok: true; account: StudentAuthAccount }
  | { ok: false; reason: 'exists' | 'invalid' };

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function normalizePhone(value: string): string {
  return value.trim();
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString('hex');
}

function sanitizeAccount(account: StoredStudentAuthAccount): StudentAuthAccount {
  return {
    email: account.email,
    fullName: account.fullName,
    phone: account.phone,
    favoriteHostelIds: Array.isArray(account.favoriteHostelIds)
      ? [...account.favoriteHostelIds]
      : [],
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

function parseFavoriteHostelIds(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export async function registerStudentAuthAccount(input: RegisterInput): Promise<RegisterResult> {
  const email = normalizeEmail(input.email);
  const fullName = input.fullName.trim();
  const phone = normalizePhone(input.phone);
  const password = input.password;

  if (!email || !fullName || !phone || password.length < 6) {
    return { ok: false, reason: 'invalid' };
  }

  const db = getDatabase();
  const existing = db.prepare('SELECT email FROM students WHERE email = ?').get(email);
  if (existing) {
    return { ok: false, reason: 'exists' };
  }

  const now = nowIso();
  const passwordSalt = randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, passwordSalt);

  db.prepare(
    `INSERT INTO students (
      email,
      fullName,
      phone,
      passwordSalt,
      passwordHash,
      favoriteHostelIds,
      createdAt,
      updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(email, fullName, phone, passwordSalt, passwordHash, JSON.stringify([]), now, now);

  return {
    ok: true,
    account: {
      email,
      fullName,
      phone,
      favoriteHostelIds: [],
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function authenticateStudentAuthAccount(
  emailInput: string,
  password: string
): Promise<StudentAuthAccount | null> {
  const email = normalizeEmail(emailInput);
  if (!email || !password) {
    return null;
  }

  const db = getDatabase();
  const account = db
    .prepare(
      `SELECT email, fullName, phone, passwordSalt, passwordHash, favoriteHostelIds, createdAt, updatedAt
       FROM students
       WHERE email = ?`
    )
    .get(email) as StoredStudentAuthAccount | undefined;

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

  return sanitizeAccount({
    ...account,
    favoriteHostelIds: parseFavoriteHostelIds(account.favoriteHostelIds as unknown as string),
  });
}

export async function getStudentAuthAccountByEmail(
  emailInput: string
): Promise<StudentAuthAccount | null> {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return null;
  }

  const db = getDatabase();
  const account = db
    .prepare(
      `SELECT email, fullName, phone, passwordSalt, passwordHash, favoriteHostelIds, createdAt, updatedAt
       FROM students
       WHERE email = ?`
    )
    .get(email) as StoredStudentAuthAccount | undefined;

  if (!account) {
    return null;
  }

  return sanitizeAccount({
    ...account,
    favoriteHostelIds: parseFavoriteHostelIds(account.favoriteHostelIds as unknown as string),
  });
}

export async function hasAnyStudentAuthAccount(): Promise<boolean> {
  const db = getDatabase();
  const result = db.prepare('SELECT COUNT(*) AS count FROM students').get();
  return Boolean(result && result.count > 0);
}

export async function deleteStudentAuthAccountByEmail(
  emailInput: string
): Promise<{ ok: boolean; account?: StudentAuthAccount }> {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return { ok: false };
  }

  const account = await getStudentAuthAccountByEmail(email);
  if (!account) {
    return { ok: false };
  }

  const db = getDatabase();
  db.prepare('DELETE FROM students WHERE email = ?').run(email);

  return { ok: true, account };
}

export async function toggleStudentFavoriteHostel(
  emailInput: string,
  hostelIdInput: string
): Promise<{ ok: boolean; favorites: string[] }> {
  const email = normalizeEmail(emailInput);
  const hostelId = hostelIdInput.trim();
  if (!email || !hostelId) {
    return { ok: false, favorites: [] };
  }

  const account = await getStudentAuthAccountByEmail(email);
  if (!account) {
    return { ok: false, favorites: [] };
  }

  const nextFavorites = [...account.favoriteHostelIds];
  const existingIndex = nextFavorites.findIndex((id) => id === hostelId);
  if (existingIndex >= 0) {
    nextFavorites.splice(existingIndex, 1);
  } else {
    nextFavorites.push(hostelId);
  }

  const now = nowIso();
  const db = getDatabase();
  db.prepare('UPDATE students SET favoriteHostelIds = ?, updatedAt = ? WHERE email = ?').run(
    JSON.stringify(nextFavorites),
    now,
    email
  );

  return { ok: true, favorites: nextFavorites };
}

export async function getStudentAdminSnapshot(): Promise<StudentAdminSnapshot> {
  const db = getDatabase();

  const totalAccountsResult = db.prepare('SELECT COUNT(*) AS count FROM students').get();
  const totalAccounts = totalAccountsResult?.count ?? 0;

  const totalSavedHostels = db
    .prepare('SELECT favoriteHostelIds FROM students')
    .all()
    .reduce((sum: number, row: { favoriteHostelIds: string }) => {
      const favorites = parseFavoriteHostelIds(row.favoriteHostelIds);
      return sum + favorites.filter(Boolean).length;
    }, 0);

  const thirtyDaysAgo = new Date(Date.now() - 1000 * 60 * 60 * 24 * 30).toISOString();
  const activeStudentsResult = db
    .prepare('SELECT COUNT(*) AS count FROM students WHERE updatedAt >= ?')
    .get(thirtyDaysAgo);
  const activeStudents = activeStudentsResult?.count ?? 0;

  const recentAccounts = db
    .prepare(
      `SELECT email, fullName, phone, favoriteHostelIds, createdAt, updatedAt
       FROM students
       ORDER BY updatedAt DESC
       LIMIT 12`
    )
    .all()
    .map((account: StoredStudentAuthAccount) => ({
      email: account.email,
      fullName: account.fullName,
      phone: account.phone,
      savedHostels: parseFavoriteHostelIds(account.favoriteHostelIds as unknown as string).filter(Boolean)
        .length,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    }));

  return {
    totalAccounts,
    totalSavedHostels,
    activeStudents,
    recentAccounts,
  };
}
