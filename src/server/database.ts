import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

let database: Database | null = null;

function ensureColumn(tableName: string, columnName: string, columnDefinition: string) {
  if (!database) {
    return;
  }

  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (columns.some((column) => column.name === columnName)) {
    return;
  }

  database.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${columnDefinition}`).run();
}

export function getDatabase(): Database {
  if (database) {
    return database;
  }

  const storeDir = path.join(process.cwd(), '.ajix-data');
  fs.mkdirSync(storeDir, { recursive: true });

  const dbPath = path.join(storeDir, 'ajix.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  database = db;

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS students (
        email TEXT PRIMARY KEY,
        fullName TEXT NOT NULL,
        phone TEXT NOT NULL,
        passwordSalt TEXT NOT NULL,
        passwordHash TEXT NOT NULL,
        favoriteHostelIds TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )`
    )
    .run();

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS agents (
        email TEXT PRIMARY KEY,
        fullName TEXT NOT NULL,
        avatar TEXT,
        passwordSalt TEXT NOT NULL,
        passwordHash TEXT NOT NULL,
        accountState TEXT NOT NULL DEFAULT 'active',
        deleteRequestedAt TEXT,
        deleteDueAt TEXT,
        deleteReason TEXT,
        deletedAt TEXT,
        purgeAt TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )`
    )
    .run();

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS agent_subscriptions (
        agentId TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        source TEXT NOT NULL,
        planLabel TEXT NOT NULL,
        startsAt TEXT NOT NULL,
        endsAt TEXT,
        updatedAt TEXT NOT NULL,
        note TEXT
      )`
    )
    .run();

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS agent_renewal_requests (
        id TEXT PRIMARY KEY,
        agentId TEXT NOT NULL,
        planLabel TEXT NOT NULL,
        durationDays INTEGER NOT NULL,
        amount INTEGER NOT NULL,
        status TEXT NOT NULL,
        paymentMethod TEXT NOT NULL,
        paymentReference TEXT NOT NULL,
        proofImageUrl TEXT,
        note TEXT,
        adminPaymentPhone TEXT,
        adminPaymentInstructions TEXT,
        agentTransactionId TEXT,
        agentTransactionProofImageUrl TEXT,
        submittedAt TEXT NOT NULL,
        reviewedAt TEXT,
        reviewedBy TEXT,
        reviewNote TEXT,
        transactionSubmittedAt TEXT,
        activatedAt TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )`
    )
    .run();

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS student_subscriptions (
        viewerKey TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        source TEXT NOT NULL,
        planLabel TEXT NOT NULL,
        startsAt TEXT NOT NULL,
        endsAt TEXT,
        updatedAt TEXT NOT NULL
      )`
    )
    .run();

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS student_subscription_requests (
        id TEXT PRIMARY KEY,
        studentEmail TEXT NOT NULL,
        planLabel TEXT NOT NULL,
        durationDays INTEGER NOT NULL,
        amount INTEGER NOT NULL,
        status TEXT NOT NULL,
        paymentMethod TEXT NOT NULL,
        paymentReference TEXT NOT NULL,
        proofImageUrl TEXT,
        note TEXT,
        adminPaymentPhone TEXT,
        adminPaymentInstructions TEXT,
        transactionId TEXT,
        transactionProofImageUrl TEXT,
        submittedAt TEXT NOT NULL,
        reviewedAt TEXT,
        reviewedBy TEXT,
        reviewNote TEXT,
        transactionSubmittedAt TEXT,
        activatedAt TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )`
    )
    .run();

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS contact_unlocks (
        id TEXT PRIMARY KEY,
        viewerKey TEXT NOT NULL,
        scope TEXT NOT NULL,
        listingId TEXT,
        source TEXT NOT NULL,
        note TEXT,
        startsAt TEXT NOT NULL,
        endsAt TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )`
    )
    .run();

  ensureColumn('agent_subscriptions', 'note', 'note TEXT');
  ensureColumn('agents', 'accountState', "accountState TEXT NOT NULL DEFAULT 'active'");
  ensureColumn('agents', 'deleteRequestedAt', 'deleteRequestedAt TEXT');
  ensureColumn('agents', 'deleteDueAt', 'deleteDueAt TEXT');
  ensureColumn('agents', 'deleteReason', 'deleteReason TEXT');
  ensureColumn('agents', 'deletedAt', 'deletedAt TEXT');
  ensureColumn('agents', 'purgeAt', 'purgeAt TEXT');

  return db;
}
