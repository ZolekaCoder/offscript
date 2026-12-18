import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS workspaces (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     synthetic INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS documents (
     id TEXT PRIMARY KEY,
     workspace_id TEXT NOT NULL REFERENCES workspaces(id),
     kind TEXT NOT NULL CHECK (kind IN ('onboarding','brand','audience')),
     current_revision INTEGER NOT NULL DEFAULT 0,
     draft_json TEXT,
     draft_updated_at TEXT,
     UNIQUE (workspace_id, kind)
   );
   CREATE TABLE IF NOT EXISTS revisions (
     id TEXT PRIMARY KEY,
     document_id TEXT NOT NULL REFERENCES documents(id),
     number INTEGER NOT NULL,
     content_json TEXT NOT NULL,
     author TEXT NOT NULL CHECK (author IN ('human','ai')),
     note TEXT NOT NULL DEFAULT '',
     based_on_json TEXT NOT NULL DEFAULT '{}',
     run_id TEXT,
     created_at TEXT NOT NULL,
     UNIQUE (document_id, number)
   );
   CREATE TABLE IF NOT EXISTS approvals (
     id TEXT PRIMARY KEY,
     document_id TEXT NOT NULL REFERENCES documents(id),
     revision_number INTEGER NOT NULL,
     approver TEXT NOT NULL,
     approved_at TEXT NOT NULL,
     revoked_at TEXT,
     revoked_reason TEXT
   );
   CREATE TABLE IF NOT EXISTS evidence (
     id TEXT PRIMARY KEY,
     workspace_id TEXT NOT NULL REFERENCES workspaces(id),
     code TEXT NOT NULL,
     kind TEXT NOT NULL CHECK (kind IN ('founder','research','feedback')),
     label TEXT NOT NULL,
     text TEXT NOT NULL,
     synthetic INTEGER NOT NULL DEFAULT 0,
     superseded INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     UNIQUE (workspace_id, code)
   );
   CREATE TABLE IF NOT EXISTS relationships (
     id TEXT PRIMARY KEY,
     workspace_id TEXT NOT NULL,
     revision_id TEXT NOT NULL REFERENCES revisions(id),
     from_type TEXT NOT NULL, from_id TEXT NOT NULL,
     rel TEXT NOT NULL,
     to_type TEXT NOT NULL, to_id TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS rel_from ON relationships(from_id);
   CREATE INDEX IF NOT EXISTS rel_to ON relationships(to_id);
   CREATE TABLE IF NOT EXISTS agent_runs (
     id TEXT PRIMARY KEY,
     workspace_id TEXT,
     tool TEXT NOT NULL,
     provider TEXT NOT NULL,
     model TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('ok','error','invalid_output','blocked')),
     attempts INTEGER NOT NULL DEFAULT 0,
     prompt_tokens INTEGER,
     completion_tokens INTEGER,
     token_source TEXT NOT NULL CHECK (token_source IN ('actual','estimated','unavailable')),
     duration_ms INTEGER NOT NULL DEFAULT 0,
     input_hash TEXT NOT NULL DEFAULT '',
     error TEXT,
     revision_id TEXT,
     created_at TEXT NOT NULL
   );`,
  // v2: story / concepts / plan documents, dependency snapshots, reviews, final plans.
  `PRAGMA foreign_keys = OFF;
   CREATE TABLE documents_v2 (
     id TEXT PRIMARY KEY,
     workspace_id TEXT NOT NULL REFERENCES workspaces(id),
     kind TEXT NOT NULL CHECK (kind IN ('onboarding','brand','audience','story','concepts','plan')),
     current_revision INTEGER NOT NULL DEFAULT 0,
     draft_json TEXT,
     draft_updated_at TEXT,
     UNIQUE (workspace_id, kind)
   );
   INSERT INTO documents_v2 SELECT * FROM documents;
   DROP TABLE documents;
   ALTER TABLE documents_v2 RENAME TO documents;
   ALTER TABLE revisions ADD COLUMN deps_json TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE revisions ADD COLUMN meta_json TEXT NOT NULL DEFAULT '{}';
   CREATE TABLE IF NOT EXISTS reviews (
     id TEXT PRIMARY KEY,
     document_id TEXT NOT NULL REFERENCES documents(id),
     revision_number INTEGER NOT NULL,
     decision TEXT NOT NULL CHECK (decision IN ('rejected')),
     note TEXT NOT NULL,
     reviewer TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS final_plans (
     id TEXT PRIMARY KEY,
     workspace_id TEXT NOT NULL,
     plan_revision INTEGER NOT NULL,
     snapshot_json TEXT NOT NULL,
     finalised_by TEXT NOT NULL,
     created_at TEXT NOT NULL,
     UNIQUE (workspace_id, plan_revision)
   );
   ALTER TABLE evidence ADD COLUMN retracted INTEGER NOT NULL DEFAULT 0;
   PRAGMA foreign_keys = ON;`,
  // v3: record the approver type so "approvals are human" is checkable from stored data.
  `ALTER TABLE approvals ADD COLUMN approver_type TEXT NOT NULL DEFAULT 'human' CHECK (approver_type IN ('human'));`,
];

let cached: DatabaseSync | null = null;
let cachedPath: string | null = null;

export function dbPath(): string {
  return process.env.OFFSCRIPT_DB ?? path.join(process.cwd(), "data", "offscript.db");
}

export function getDb(): DatabaseSync {
  const p = dbPath();
  if (cached && cachedPath === p) return cached;
  if (p !== ":memory:") fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new DatabaseSync(p);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  db.exec("CREATE TABLE IF NOT EXISTS schema_version (v INTEGER NOT NULL)");
  const row = db.prepare("SELECT v FROM schema_version").get() as { v: number } | undefined;
  const current = row?.v ?? 0;
  for (let i = current; i < MIGRATIONS.length; i++) db.exec(MIGRATIONS[i]);
  if (!row) db.prepare("INSERT INTO schema_version (v) VALUES (?)").run(MIGRATIONS.length);
  else db.prepare("UPDATE schema_version SET v = ?").run(MIGRATIONS.length);
  cached = db;
  cachedPath = p;
  return db;
}

/** For tests: drop the cached handle so a fresh OFFSCRIPT_DB is opened. */
export function resetDbForTests(): void {
  cached?.close();
  cached = null;
  cachedPath = null;
}

/** Run fn in a transaction; roll back on any error so the last valid state survives. */
export function tx<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn(db);
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
