/** Open a SQLite save file and wrap it with Drizzle. See CLAUDE.md (persistence). */

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export type Db = ReturnType<typeof drizzle<typeof schema>>;

export interface SaveHandle {
  db: Db;
  sqlite: Database.Database;
  close(): void;
}

/** Open (creating if needed) a save file, ensuring the schema exists. */
export function openSave(path: string): SaveHandle {
  const sqlite = new Database(path);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.exec(schema.CREATE_TABLES_SQL);
  // Mini-migrazioni additive (MODULE_MARKET §8.1-ter): i salvataggi vecchi non
  // hanno le colonne nuove — l'ALTER è idempotente via catch (duplicate column).
  try {
    sqlite.exec('ALTER TABLE players ADD COLUMN loan TEXT');
  } catch {
    // colonna già presente: salvataggio nuovo o già migrato
  }
  const db = drizzle(sqlite, { schema });
  return { db, sqlite, close: () => sqlite.close() };
}
