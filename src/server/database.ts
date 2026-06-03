import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

let database: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (database) {
    return database;
  }

  const storeDir = path.join(process.cwd(), '.ajix-data');
  fs.mkdirSync(storeDir, { recursive: true });

  const dbPath = path.join(storeDir, 'ajix.db');
  database = new Database(dbPath);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');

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
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )`
    )
    .run();

  return database;
}
