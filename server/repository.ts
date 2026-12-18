import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { State } from "../shared/types.js";
import { DomainError } from "./engine.js";
export function openDatabase(path = process.env.DATA_DIR || "./data") {
  mkdirSync(resolve(path), { recursive: true });
  const db = new DatabaseSync(resolve(path, "folio.sqlite"));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS portfolios (uid TEXT PRIMARY KEY, state TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL, recovery TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, uid TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  return db;
}
export class SqliteRepository {
  constructor(public db: DatabaseSync) {}
  async read(uid: string) {
    const row = this.db
      .prepare("SELECT state FROM portfolios WHERE uid = ?")
      .get(uid);
    return row ? (JSON.parse(row.state as string) as State) : null;
  }
  async save(uid: string, state: State, expected: number) {
    const next = { ...state, revision: expected + 1 };
    if (expected === -1) {
      try {
        this.db
          .prepare("INSERT INTO portfolios (uid,state,revision) VALUES (?,?,?)")
          .run(uid, JSON.stringify(next), next.revision);
      } catch {
        throw new DomainError(
          "CONFLICT",
          "Data changed in another window. Please try again.",
          409,
        );
      }
    } else {
      const result = this.db
        .prepare(
          "UPDATE portfolios SET state=?, revision=? WHERE uid=? AND revision=?",
        )
        .run(JSON.stringify(next), next.revision, uid, expected);
      if (!result.changes)
        throw new DomainError(
          "CONFLICT",
          "Data changed in another window. Please try again.",
          409,
        );
    }
  }
}
