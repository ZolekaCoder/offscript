import type { DatabaseSync } from "node:sqlite";
import { getDb, tx } from "./db";
import { newId, nowIso } from "./ids";
import { createHash } from "node:crypto";
import {
  AudienceSchema,
  BrandSchema,
  ConceptsSchema,
  OnboardingSchema,
  PlanSchema,
  StorySchema,
  type Beat,
  type Concepts,
  type Plan,
  type Story,
  type Audience,
  type Basis,
  type Brand,
  type Claim,
  type EvidenceInput,
  type Onboarding,
} from "./schemas";

/** node:sqlite rows have a null prototype; React and JSON consumers need plain objects. */
function plain<T extends object>(row: T): T {
  return { ...row };
}

export type DocKind = "onboarding" | "brand" | "audience" | "story" | "concepts" | "plan";
export const ALL_KINDS: DocKind[] = ["onboarding", "brand", "audience", "story", "concepts", "plan"];
export const KIND_LABEL: Record<DocKind, string> = { onboarding: "Onboarding", brand: "Brand DNA", audience: "Audience Lab", story: "Story Studio", concepts: "Creative Lab", plan: "Production plan" };
export type Actor = { type: "human"; name: string } | { type: "agent"; name: string };

export class OffscriptError extends Error {
  constructor(
    public code:
      | "not_found"
      | "validation"
      | "stale_revision"
      | "forbidden"
      | "precondition"
      | "provider_unavailable"
      | "provider_not_verified"
      | "invalid_output"
      | "busy",
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/* ---------------- workspace ---------------- */

export interface Workspace {
  id: string;
  name: string;
  synthetic: boolean;
  created_at: string;
}

/* ---------------- projects (workspaces) ---------------- */

type WsRow = { id: string; name: string; synthetic: number; created_at: string };
const toWs = (row: WsRow): Workspace => ({ ...plain(row), synthetic: row.synthetic === 1 });

export function listWorkspaces(): Workspace[] {
  return (getDb().prepare("SELECT * FROM workspaces ORDER BY created_at DESC, rowid DESC").all() as WsRow[]).map(toWs);
}

export function getWorkspaceById(id: string): Workspace | null {
  const row = getDb().prepare("SELECT * FROM workspaces WHERE id = ?").get(id) as WsRow | undefined;
  if (!row) return null;
  ensureDocs(getDb(), row.id);
  return toWs(row);
}

/** A new, empty project. Real projects start blank; only the example project carries synthetic data. */
export function createWorkspace(name: string, synthetic = false): Workspace {
  const ws = { id: newId("ws"), name: name.trim().slice(0, 120) || "Untitled business", synthetic, created_at: nowIso() };
  tx((db) => {
    db.prepare("INSERT INTO workspaces (id,name,synthetic,created_at) VALUES (?,?,?,?)").run(ws.id, ws.name, synthetic ? 1 : 0, ws.created_at);
    ensureDocs(db, ws.id);
  });
  return ws;
}

/** Destructive, one project only. The UI asks for typed confirmation first. */
export function deleteWorkspace(id: string) {
  tx((db) => {
    const docs = (db.prepare("SELECT id FROM documents WHERE workspace_id = ?").all(id) as { id: string }[]).map((d) => d.id);
    for (const d of docs) {
      db.prepare("DELETE FROM relationships WHERE revision_id IN (SELECT id FROM revisions WHERE document_id = ?)").run(d);
      for (const t of ["approvals", "reviews", "revisions"]) db.prepare(`DELETE FROM ${t} WHERE document_id = ?`).run(d);
    }
    for (const t of ["documents", "evidence", "final_plans", "relationships"]) db.prepare(`DELETE FROM ${t} WHERE workspace_id = ?`).run(id);
    db.prepare("UPDATE agent_runs SET workspace_id = NULL WHERE workspace_id = ?").run(id);
    const r = db.prepare("DELETE FROM workspaces WHERE id = ?").run(id);
    if (!r.changes) throw new OffscriptError("not_found", "No such project");
  });
}

/** Legacy single-project accessor (CLI default): the most recently created project. */
export function getWorkspace(): Workspace | null {
  const row = getDb().prepare("SELECT * FROM workspaces ORDER BY created_at DESC, rowid DESC LIMIT 1").get() as
    | { id: string; name: string; synthetic: number; created_at: string }
    | undefined;
  return row ? { ...row, synthetic: row.synthetic === 1 } : null;
}

function ensureDocs(db: DatabaseSync, wsId: string) {
  const ins = db.prepare("INSERT OR IGNORE INTO documents (id,workspace_id,kind) VALUES (?,?,?)");
  for (const kind of ALL_KINDS) ins.run(newId("doc"), wsId, kind);
}

export function ensureWorkspace(name = "My company", synthetic = false): Workspace {
  const existing = getWorkspace();
  if (existing) {
    ensureDocs(getDb(), existing.id);
    return existing;
  }
  const ws = { id: newId("ws"), name, synthetic, created_at: nowIso() };
  tx((db) => {
    db.prepare("INSERT INTO workspaces (id,name,synthetic,created_at) VALUES (?,?,?,?)").run(
      ws.id,
      ws.name,
      synthetic ? 1 : 0,
      ws.created_at,
    );
    ensureDocs(db, ws.id);
  });
  return ws;
}

/* ---------------- documents & revisions ---------------- */

interface DocRow {
  id: string;
  workspace_id: string;
  kind: DocKind;
  current_revision: number;
  draft_json: string | null;
  draft_updated_at: string | null;
}

export interface Revision<T = unknown> {
  id: string;
  number: number;
  content: T;
  author: "human" | "ai";
  note: string;
  basedOn: Partial<Record<DocKind, number>>;
  runId: string | null;
  deps: Record<string, string>;
  meta: Record<string, unknown>;
  created_at: string;
}

function docRow(db: DatabaseSync, wsId: string, kind: DocKind): DocRow {
  const row = db.prepare("SELECT * FROM documents WHERE workspace_id = ? AND kind = ?").get(wsId, kind) as
    | DocRow
    | undefined;
  if (!row) throw new OffscriptError("not_found", `No ${kind} document for workspace`);
  return row;
}

function toRevision<T>(r: Record<string, unknown>): Revision<T> {
  return {
    id: r.id as string,
    number: r.number as number,
    content: JSON.parse(r.content_json as string) as T,
    author: r.author as "human" | "ai",
    note: r.note as string,
    basedOn: JSON.parse(r.based_on_json as string),
    runId: (r.run_id as string) ?? null,
    deps: JSON.parse((r.deps_json as string) ?? "{}"),
    meta: JSON.parse((r.meta_json as string) ?? "{}"),
    created_at: r.created_at as string,
  };
}

export function getRevision<T>(wsId: string, kind: DocKind, number?: number): Revision<T> | null {
  const db = getDb();
  const doc = docRow(db, wsId, kind);
  const n = number ?? doc.current_revision;
  if (!n) return null;
  const r = db.prepare("SELECT * FROM revisions WHERE document_id = ? AND number = ?").get(doc.id, n);
  return r ? toRevision<T>(r as Record<string, unknown>) : null;
}

export function listRevisions(wsId: string, kind: DocKind): Revision[] {
  const db = getDb();
  const doc = docRow(db, wsId, kind);
  return (db.prepare("SELECT * FROM revisions WHERE document_id = ? ORDER BY number DESC").all(doc.id) as Record<
    string,
    unknown
  >[]).map((r) => toRevision(r));
}

export interface DocStatus {
  kind: DocKind;
  current: number;
  approved: number | null;
  state: "empty" | "draft" | "approved";
  revoked: { revision: number; reason: string; at: string } | null;
  /** Items this revision depended on that have changed or disappeared since (targeted, not whole-document). */
  stale: StaleItem[];
  rejected: { note: string; at: string } | null;
  hasUnsavedDraft: boolean;
}

export interface StaleItem {
  key: string;
  label: string;
  change: "changed" | "removed";
}

export function getStatus(wsId: string, kind: DocKind): DocStatus {
  const db = getDb();
  const doc = docRow(db, wsId, kind);
  const active = db
    .prepare("SELECT revision_number FROM approvals WHERE document_id = ? AND revoked_at IS NULL ORDER BY approved_at DESC, rowid DESC LIMIT 1")
    .get(doc.id) as { revision_number: number } | undefined;
  const lastRevoked = db
    .prepare("SELECT revision_number, revoked_reason, revoked_at FROM approvals WHERE document_id = ? AND revoked_at IS NOT NULL ORDER BY revoked_at DESC, rowid DESC LIMIT 1")
    .get(doc.id) as { revision_number: number; revoked_reason: string; revoked_at: string } | undefined;
  const approved = active && active.revision_number === doc.current_revision ? active.revision_number : null;
  const state = doc.current_revision === 0 ? "empty" : approved ? "approved" : "draft";
  const rev = getRevision(wsId, kind);
  const stale = rev ? staleItems(rev.deps, currentItems(wsId)) : [];
  const rej = db
    .prepare("SELECT note, created_at FROM reviews WHERE document_id = ? AND revision_number = ? ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .get(doc.id, doc.current_revision) as { note: string; created_at: string } | undefined;
  return {
    kind,
    current: doc.current_revision,
    approved,
    state,
    revoked:
      !approved && lastRevoked
        ? { revision: lastRevoked.revision_number, reason: lastRevoked.revoked_reason, at: lastRevoked.revoked_at }
        : null,
    stale,
    rejected: rej && !approved ? { note: rej.note, at: rej.created_at } : null,
    hasUnsavedDraft: !!doc.draft_json,
  };
}

/* ---------------- evidence ---------------- */

export interface Evidence {
  id: string;
  code: string;
  kind: "founder" | "research" | "feedback";
  label: string;
  text: string;
  synthetic: boolean;
  superseded: boolean;
  retracted?: boolean;
  created_at: string;
}

export function listEvidence(wsId: string, includeSuperseded = false): Evidence[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM evidence WHERE workspace_id = ? ${includeSuperseded ? "" : "AND superseded = 0"} ORDER BY created_at, code`,
    )
    .all(wsId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: r.id as string,
    code: r.code as string,
    kind: r.kind as Evidence["kind"],
    label: r.label as string,
    text: r.text as string,
    synthetic: r.synthetic === 1,
    superseded: r.superseded === 1,
    retracted: r.retracted === 1,
    created_at: r.created_at as string,
  }));
}

export function addEvidence(wsId: string, input: EvidenceInput): Evidence {
  return tx((db) => {
    const prefix = input.kind === "feedback" ? "FB" : "RS";
    const count = (db.prepare("SELECT COUNT(*) AS n FROM evidence WHERE workspace_id = ? AND code LIKE ?").get(
      wsId,
      `${prefix}-%`,
    ) as { n: number }).n;
    const ev: Evidence = {
      id: newId("ev"),
      code: `${prefix}-${String(count + 1).padStart(2, "0")}`,
      kind: input.kind,
      label: input.label,
      text: input.text,
      synthetic: input.synthetic,
      superseded: false,
      created_at: nowIso(),
    };
    db.prepare(
      "INSERT INTO evidence (id,workspace_id,code,kind,label,text,synthetic,created_at) VALUES (?,?,?,?,?,?,?,?)",
    ).run(ev.id, wsId, ev.code, ev.kind, ev.label, ev.text, ev.synthetic ? 1 : 0, ev.created_at);
    return ev;
  });
}

/** Founder answers become founder-assertion evidence, versioned by onboarding revision. */
function writeFounderEvidence(db: DatabaseSync, wsId: string, rev: number, ob: Onboarding) {
  db.prepare("UPDATE evidence SET superseded = 1 WHERE workspace_id = ? AND kind = 'founder'").run(wsId);
  const items: [string, string, string][] = [
    ["COMPANY", "Business", `${ob.company.name}${ob.company.industry ? ` (${ob.company.industry})` : ""}: ${ob.company.oneLiner}`],
    ["PRODUCT", "What they sell", ob.company.product],
    ["AUDIENCE", "Customers", ob.audience.description],
    [
      "BUDGET",
      "Time budget",
      `${ob.timeBudget.filmingMinutesPerWeek} min filming, ${ob.timeBudget.editingMinutesPerWeek} min editing, ${ob.timeBudget.postsPerWeek} posts per week`,
    ],
  ];
  if (ob.founder.background) items.push(["FOUNDER", "Founder story", ob.founder.name ? `${ob.founder.name}: ${ob.founder.background}` : ob.founder.background]);
  if (ob.company.problems) items.push(["PROBLEMS", "Problems they solve", ob.company.problems]);
  if (ob.platforms.length) items.push(["PLATFORMS", "Preferred platforms", ob.platforms.join(", ")]);
  if (ob.founder.whyNow) items.push(["WHY", "Why now", ob.founder.whyNow]);
  ob.objectives.forEach((o, i) => items.push([`OBJ${i + 1}`, `Objective ${i + 1}`, o]));
  const ins = db.prepare(
    "INSERT INTO evidence (id,workspace_id,code,kind,label,text,synthetic,created_at) VALUES (?,?,?,?,?,?,?,?)",
  );
  for (const [code, label, text] of items) {
    ins.run(newId("ev"), wsId, `ONB${rev}-${code}`, "founder", `Onboarding r${rev} · ${label}`, text, ob.synthetic ? 1 : 0, nowIso());
  }
}

/* ---------------- claims verification (deterministic) ---------------- */

const RANK: Record<Basis, number> = { hypothesis: 0, founder: 1, research: 2 };

/**
 * Strip citations to evidence that does not exist (or is superseded) and derive each
 * claim's basis from what it actually cites. A claim can be downgraded by a human
 * (marked hypothesis) but never upgraded beyond its evidence. This flags unsupported
 * claims; it does not certify that a claim is true.
 */
export function verifyClaim(claim: Claim, evidence: Map<string, Evidence>): Claim {
  const cited = [...new Set(claim.evidence)].filter((c) => evidence.has(c));
  let derived: Basis = "hypothesis";
  for (const c of cited) {
    const k = evidence.get(c)!.kind;
    const b: Basis = k === "founder" ? "founder" : "research";
    if (RANK[b] > RANK[derived]) derived = b;
  }
  const basis = RANK[claim.basis] < RANK[derived] ? claim.basis : derived;
  return { ...claim, evidence: cited, basis };
}

/** Old onboarding citations (ONB1-PRODUCT) follow the same field into the current onboarding revision. */
function remapFounderCodes(codes: string[], evidence: Map<string, Evidence>): string[] {
  return codes.map((c) => {
    if (evidence.has(c)) return c;
    const m = /^ONB\d+-(.+)$/.exec(c);
    if (!m) return c;
    for (const code of evidence.keys()) if (code.endsWith(`-${m[1]}`) && code.startsWith("ONB")) return code;
    return c;
  });
}

const STOPWORDS = new Set("a an the and or of to in for on with by is are was were be been it its this that as at from how what why who their they them we our you your not no has have had into more most can will would could than then also which while when".split(" "));
function words(t: string): string[] {
  return t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOPWORDS.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ""));
}
/** Deterministic support check: share of the beat's content words that appear in the cited sources (and their evidence). */
export function lexicalSupport(text: string, sources: string[], items: Map<string, ItemInfo>): number {
  const w = [...new Set(words(text))];
  if (!w.length) return 0;
  const pool = new Set<string>();
  const add = (k: string, depth: number) => {
    const it = items.get(k);
    if (!it) return;
    for (const x of words(`${it.label} ${it.text}`)) pool.add(x);
    if (depth < 1) for (const r of it.rests) add(r, depth + 1);
  };
  for (const k of sources) add(k, 0);
  return Math.round((w.filter((x) => pool.has(x)).length / w.length) * 100) / 100;
}

function verifyBeats(beats: Beat[], allItems: Map<string, ItemInfo>): Beat[] {
  // A story may not cite chapters (its own items, possibly from an older revision).
  const items = new Map([...allItems].filter(([k]) => !k.startsWith("ch:")));
  return beats.map((b) => {
    const sources = [...new Set(b.sources)].filter((k) => items.has(k));
    let derived: Basis = "hypothesis";
    for (const k of sources) {
      const info = items.get(k)!;
      const nb = info.basis ?? "hypothesis";
      if (RANK[nb] > RANK[derived]) derived = nb;
    }
    const basis = RANK[b.basis] < RANK[derived] ? b.basis : derived;
    return { ...b, sources, basis, support: lexicalSupport(b.text, sources, items) };
  });
}

function verifyContent(kind: DocKind, content: unknown, evidence: Map<string, Evidence>, wsId: string): unknown {
  if (kind === "story") {
    const st = StorySchema.parse(content);
    const items = currentItems(wsId);
    for (const ch of st.chapters) ch.beats = verifyBeats(ch.beats, items);
    return st;
  }
  if (kind === "concepts") {
    const c = ConceptsSchema.parse(content);
    const items = currentItems(wsId);
    const taskIds = new Set(c.tasks.map((t) => t.id));
    for (const cp of c.concepts) {
      cp.sources = [...new Set(cp.sources)].filter((k) => items.has(k));
      cp.taskIds = [...new Set(cp.taskIds)].filter((t) => taskIds.has(t));
    }
    return c;
  }
  if (kind === "plan") return PlanSchema.parse(content);
  if (kind === "brand") {
    const b = BrandSchema.parse(content);
    for (const k of Object.keys(b.sections) as (keyof Brand["sections"])[]) {
      b.sections[k] = b.sections[k].map((c) => verifyClaim({ ...c, evidence: remapFounderCodes(c.evidence, evidence) }, evidence));
    }
    return b;
  }
  if (kind === "audience") {
    const a = AudienceSchema.parse(content);
    for (const s of a.segments) {
      for (const k of Object.keys(s.fields) as (keyof typeof s.fields)[]) {
        s.fields[k] = s.fields[k].map((c) => verifyClaim({ ...c, evidence: remapFounderCodes(c.evidence, evidence) }, evidence));
      }
    }
    return a;
  }
  return OnboardingSchema.parse(content);
}

function relationshipsFor(kind: DocKind, content: unknown): [string, string, string, string, string][] {
  const out: [string, string, string, string, string][] = [];
  const claimEdges = (c: Claim) => c.evidence.forEach((e) => out.push(["evidence", e, "SUPPORTS", "claim", c.id]));
  if (kind === "brand") {
    const b = content as Brand;
    for (const [section, claims] of Object.entries(b.sections)) {
      for (const c of claims) {
        out.push(["brand_section", section, "CONTAINS", "claim", c.id]);
        claimEdges(c);
      }
    }
  } else if (kind === "story") {
    for (const ch of (content as Story).chapters) {
      for (const d of ch.dependsOn) out.push(["chapter", ch.id, "DEPENDS_ON", "chapter", d]);
      for (const b of ch.beats) for (const src of b.sources) out.push(["chapter", ch.id, "USES", "node", src]);
    }
  } else if (kind === "concepts") {
    for (const c of (content as Concepts).concepts) {
      out.push(["concept", c.id, "BELONGS_TO", "chapter", c.chapterId]);
      for (const t of c.taskIds) out.push(["concept", c.id, "REQUIRES", "task", t]);
      for (const src of c.sources) out.push(["concept", c.id, "USES", "node", src]);
    }
  } else if (kind === "plan") {
    for (const it of (content as Plan).items) out.push(["plan", "plan", "INCLUDES", "concept", it.conceptId]);
  } else if (kind === "audience") {
    const a = content as Audience;
    for (const s of a.segments) {
      for (const [field, claims] of Object.entries(s.fields)) {
        const rel =
          field === "problems" ? "EXPERIENCES" : field === "connections" ? "CONNECTS_TO_PRODUCT" : field.toUpperCase();
        for (const c of claims) {
          out.push(["segment", s.id, rel, "claim", c.id]);
          claimEdges(c);
        }
      }
    }
  }
  return out;
}

/* ---------------- commit & approve ---------------- */

export interface CommitInput {
  wsId: string;
  kind: DocKind;
  content: unknown;
  author: "human" | "ai";
  note?: string;
  basedOn?: Partial<Record<DocKind, number>>;
  runId?: string | null;
  meta?: Record<string, unknown>;
  /** Optimistic concurrency: the revision the editor started from. */
  expectedCurrent?: number;
}

export function commitRevision<T>(input: CommitInput): Revision<T> {
  return tx((db) => {
    const doc = docRow(db, input.wsId, input.kind);
    if (input.expectedCurrent !== undefined && input.expectedCurrent !== doc.current_revision) {
      throw new OffscriptError(
        "stale_revision",
        `You edited r${input.expectedCurrent}, but r${doc.current_revision} is now current. Reload before saving.`,
      );
    }
    const evidence = new Map(listEvidence(input.wsId).map((e) => [e.code, e]));
    let content: unknown;
    try {
      content = verifyContent(input.kind, input.content, evidence, input.wsId);
    } catch (e) {
      throw new OffscriptError("validation", "Content failed validation", (e as Error).message);
    }
    const number = doc.current_revision + 1;
    const deps = snapshotDeps(input.wsId, input.kind, content);
    const rev: Revision<T> = {
      id: newId("rev"),
      number,
      content: content as T,
      author: input.author,
      note: input.note ?? "",
      basedOn: input.basedOn ?? {},
      runId: input.runId ?? null,
      deps,
      meta: input.meta ?? {},
      created_at: nowIso(),
    };
    db.prepare(
      "INSERT INTO revisions (id,document_id,number,content_json,author,note,based_on_json,run_id,created_at,deps_json,meta_json) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    ).run(rev.id, doc.id, number, JSON.stringify(content), rev.author, rev.note, JSON.stringify(rev.basedOn), rev.runId, rev.created_at, JSON.stringify(deps), JSON.stringify(rev.meta));
    db.prepare("UPDATE documents SET current_revision = ? WHERE id = ?").run(number, doc.id);
    // Any material revision invalidates the standing approval.
    db.prepare(
      "UPDATE approvals SET revoked_at = ?, revoked_reason = ? WHERE document_id = ? AND revoked_at IS NULL",
    ).run(rev.created_at, `Superseded by r${number} (${rev.author === "ai" ? "AI draft" : "your edit"})`, doc.id);
    const ins = db.prepare(
      "INSERT INTO relationships (id,workspace_id,revision_id,from_type,from_id,rel,to_type,to_id) VALUES (?,?,?,?,?,?,?,?)",
    );
    for (const [ft, fi, rel, tt, ti] of relationshipsFor(input.kind, content)) {
      ins.run(newId("rel"), input.wsId, rev.id, ft, fi, rel, tt, ti);
    }
    if (input.kind === "onboarding") {
      writeFounderEvidence(db, input.wsId, number, content as Onboarding);
      db.prepare("UPDATE documents SET draft_json = NULL, draft_updated_at = NULL WHERE id = ?").run(doc.id);
    }
    propagateInvalidation(db, input.wsId, input.kind, `${KIND_LABEL[input.kind]} r${number}`);
    return rev;
  });
}

export function approveRevision(wsId: string, kind: DocKind, revision: number, actor: Actor) {
  if (actor.type !== "human") {
    throw new OffscriptError("forbidden", "Only a human can approve. The agent cannot approve its own output.");
  }
  return tx((db) => {
    const doc = docRow(db, wsId, kind);
    if (doc.current_revision === 0) throw new OffscriptError("precondition", "Nothing to approve yet");
    if (revision !== doc.current_revision) {
      throw new OffscriptError(
        "stale_revision",
        `r${revision} is out of date; r${doc.current_revision} is current. Review the current revision before approving.`,
      );
    }
    const existing = db
      .prepare("SELECT id FROM approvals WHERE document_id = ? AND revision_number = ? AND revoked_at IS NULL")
      .get(doc.id, revision) as { id: string } | undefined;
    if (existing) return { id: existing.id, revision, idempotent: true };
    const rev = getRevision(wsId, kind, revision)!;
    const stale = staleItems(rev.deps, currentItems(wsId));
    if (stale.length) {
      throw new OffscriptError(
        "precondition",
        `r${revision} relies on ${stale.length} item${stale.length > 1 ? "s" : ""} that changed after it was made (${stale.slice(0, 3).map((x) => x.label).join("; ")}). Regenerate it, or edit and save a new revision, then approve that.`,
        stale,
      );
    }
    const id = newId("apr");
    db.prepare("INSERT INTO approvals (id,document_id,revision_number,approver,approver_type,approved_at) VALUES (?,?,?,?,?,?)").run(
      id,
      doc.id,
      revision,
      actor.name,
      actor.type,
      nowIso(),
    );
    return { id, revision, idempotent: false };
  });
}

export function listApprovals(wsId: string, kind: DocKind) {
  const db = getDb();
  const doc = docRow(db, wsId, kind);
  return (db.prepare("SELECT * FROM approvals WHERE document_id = ? ORDER BY approved_at DESC, rowid DESC").all(doc.id) as object[]).map(plain) as {
    id: string;
    revision_number: number;
    approver: string;
    approved_at: string;
    revoked_at: string | null;
    revoked_reason: string | null;
  }[];
}

/* ---------------- onboarding draft autosave ---------------- */

export function saveDraft(wsId: string, kind: DocKind, draft: unknown) {
  const json = JSON.stringify(draft);
  if (json.length > 100_000) throw new OffscriptError("validation", "Draft too large");
  getDb()
    .prepare("UPDATE documents SET draft_json = ?, draft_updated_at = ? WHERE workspace_id = ? AND kind = ?")
    .run(json, nowIso(), wsId, kind);
}

export function getDraft(wsId: string, kind: DocKind): { draft: unknown; updatedAt: string } | null {
  const doc = docRow(getDb(), wsId, kind);
  return doc.draft_json ? { draft: JSON.parse(doc.draft_json), updatedAt: doc.draft_updated_at! } : null;
}

/* ---------------- relationships ---------------- */

export function relationshipsForRevision(revisionId: string) {
  return (getDb().prepare("SELECT from_type, from_id, rel, to_type, to_id FROM relationships WHERE revision_id = ?").all(
    revisionId,
  ) as object[]).map(plain) as { from_type: string; from_id: string; rel: string; to_type: string; to_id: string }[];
}

/* ---------------- agent run log ---------------- */

export interface AgentRun {
  id: string;
  workspace_id: string | null;
  tool: string;
  provider: string;
  model: string;
  status: "ok" | "error" | "invalid_output" | "blocked";
  attempts: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  token_source: "actual" | "estimated" | "unavailable";
  duration_ms: number;
  input_hash: string;
  error: string | null;
  revision_id: string | null;
  created_at: string;
}

export function logRun(run: Omit<AgentRun, "id" | "created_at">): AgentRun {
  const full: AgentRun = { ...run, id: newId("run"), created_at: nowIso() };
  getDb()
    .prepare(
      `INSERT INTO agent_runs (id,workspace_id,tool,provider,model,status,attempts,prompt_tokens,completion_tokens,token_source,duration_ms,input_hash,error,revision_id,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      full.id,
      full.workspace_id,
      full.tool,
      full.provider,
      full.model,
      full.status,
      full.attempts,
      full.prompt_tokens,
      full.completion_tokens,
      full.token_source,
      full.duration_ms,
      full.input_hash,
      full.error,
      full.revision_id,
      full.created_at,
    );
  return full;
}

export function attachRunRevision(runId: string, revisionId: string) {
  getDb().prepare("UPDATE agent_runs SET revision_id = ? WHERE id = ?").run(revisionId, runId);
}

export function listRuns(limit = 100): AgentRun[] {
  return (getDb().prepare("SELECT * FROM agent_runs ORDER BY created_at DESC, rowid DESC LIMIT ?").all(limit) as object[]).map(plain) as unknown as AgentRun[];
}

export function usageTotals() {
  return plain(getDb()
    .prepare(
      `SELECT COUNT(*) AS runs, COALESCE(SUM(attempts),0) AS calls,
              COALESCE(SUM(CASE WHEN status='ok' THEN 1 ELSE 0 END),0) AS ok,
              COALESCE(SUM(CASE WHEN status!='ok' THEN 1 ELSE 0 END),0) AS failed,
              COALESCE(SUM(prompt_tokens),0) AS prompt_tokens,
              COALESCE(SUM(completion_tokens),0) AS completion_tokens,
              COALESCE(SUM(duration_ms),0) AS duration_ms
       FROM agent_runs`,
    )
    .get() as object) as { runs: number; calls: number; ok: number; failed: number; prompt_tokens: number; completion_tokens: number; duration_ms: number };
}

/* ---------------- workspace admin ---------------- */

export function renameWorkspace(wsId: string, name: string) {
  getDb().prepare("UPDATE workspaces SET name = ? WHERE id = ?").run(name.slice(0, 120), wsId);
}

/** Destructive: removes every record. The UI asks for typed confirmation first. */
export function resetEverything() {
  tx((db) => {
    for (const t of ["relationships", "approvals", "reviews", "final_plans", "revisions", "evidence", "documents", "agent_runs", "workspaces"]) {
      db.exec(`DELETE FROM ${t}`);
    }
  });
}


/* ============== item registry, dependency snapshots, targeted invalidation ============== */

export interface ItemInfo {
  key: string;
  type: "evidence" | "claim" | "segment" | "chapter" | "concept" | "task" | "objective" | "company";
  label: string;
  text: string;
  hash: string;
  basis?: Basis;
  /** Keys this item itself rests on (claim → evidence, chapter → beats' sources, concept → chapter + sources + tasks). */
  rests: string[];
}

const h = (v: unknown) => createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 12);
const short = (t: string, n = 60) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

/** Founder evidence is keyed by field so it stays comparable across onboarding revisions. */
export function evKey(code: string): string {
  const m = /^ONB\d+-(.+)$/.exec(code);
  return m ? `ev:ONB-${m[1]}` : `ev:${code}`;
}

/** Every citable item in the workspace's current revisions, with a content hash. */
export function currentItems(wsId: string): Map<string, ItemInfo> {
  const items = new Map<string, ItemInfo>();
  const add = (i: Omit<ItemInfo, "hash">, hashOf: unknown) => items.set(i.key, { ...i, hash: h(hashOf) });
  for (const e of listEvidence(wsId)) {
    if (e.retracted) continue;
    add({ key: evKey(e.code), type: "evidence", label: `${e.code} · ${e.label}`, text: e.text, basis: e.kind === "founder" ? "founder" : "research", rests: [] }, [e.kind, e.text]);
  }
  const claimInfo = (c: Claim, where: string) =>
    add({ key: `claim:${c.id}`, type: "claim", label: `${where}: “${short(c.text)}”`, text: c.text, basis: c.basis, rests: c.evidence.map(evKey) }, [c.text, c.basis, c.evidence.map(evKey).sort()]);
  const brand = getRevision<Brand>(wsId, "brand");
  if (brand) for (const [sec, claims] of Object.entries(brand.content.sections)) for (const c of claims) claimInfo(c, `Brand DNA ${sec.replace("_", " ")}`);
  const aud = getRevision<Audience>(wsId, "audience");
  if (aud) {
    for (const sg of aud.content.segments) {
      const fieldKeys: string[] = [];
      for (const [f, claims] of Object.entries(sg.fields)) for (const c of claims) { claimInfo(c, `${sg.name} · ${f}`); fieldKeys.push(`claim:${c.id}`); }
      add({ key: `seg:${sg.id}`, type: "segment", label: `Segment: ${sg.name}`, text: sg.summary, rests: fieldKeys }, [sg.name, sg.summary]);
    }
  }
  const story = getRevision<Story>(wsId, "story");
  if (story) {
    for (const ch of story.content.chapters) {
      const rests = [...new Set(ch.beats.flatMap((b) => b.sources))];
      const basis: Basis = ch.beats.some((b) => b.basis === "research") ? "research" : ch.beats.some((b) => b.basis === "founder") ? "founder" : "hypothesis";
      add({ key: `ch:${ch.id}`, type: "chapter", label: `Chapter: ${ch.title}`, text: ch.summary, basis, rests }, [ch.title, ch.summary, ch.beats.map((b) => [b.text, b.sources])]);
    }
  }
  const concepts = getRevision<Concepts>(wsId, "concepts");
  if (concepts) {
    for (const t of concepts.content.tasks) add({ key: `task:${t.id}`, type: "task", label: `Capture: ${t.title}`, text: t.setup, rests: [] }, [t.title, t.kind, t.minutes]);
    for (const c of concepts.content.concepts) {
      add({ key: `concept:${c.id}`, type: "concept", label: `Concept: ${c.title}`, text: `${c.hook} ${c.angle}`, rests: [`ch:${c.chapterId}`, ...c.sources, ...c.taskIds.map((t) => `task:${t}`)] },
        [c.title, c.hook, c.angle, c.format, c.sources, c.taskIds, c.editMinutes, c.selected]);
    }
  }
  return items;
}

/** Direct citations of a document's content, as item keys. */
function directDeps(kind: DocKind, content: unknown): string[] {
  if (kind === "brand") return Object.values((content as Brand).sections).flat().flatMap((c) => c.evidence.map(evKey));
  if (kind === "audience") return (content as Audience).segments.flatMap((s) => Object.values(s.fields).flat().flatMap((c) => c.evidence.map(evKey)));
  if (kind === "story") return (content as Story).chapters.flatMap((c) => c.beats.flatMap((b) => b.sources));
  if (kind === "concepts") return (content as Concepts).concepts.flatMap((c) => [`ch:${c.chapterId}`, ...c.sources, ...c.taskIds.map((t) => `task:${t}`)]);
  if (kind === "plan") return (content as Plan).items.map((i) => `concept:${i.conceptId}`);
  return [];
}

/** Item prefixes a document produces itself; it must never depend on (an older version of) its own items. */
const OWN_PREFIXES: Partial<Record<DocKind, string[]>> = { story: ["ch:"], concepts: ["concept:"], plan: [] };
export function isOwnItem(kind: DocKind, key: string) {
  return (OWN_PREFIXES[kind] ?? []).some((p) => key.startsWith(p));
}

/** Snapshot the hash of every item the content rests on, transitively. */
function snapshotDeps(wsId: string, kind: DocKind, content: unknown): Record<string, string> {
  const items = currentItems(wsId);
  const out: Record<string, string> = {};
  const queue = [...new Set(directDeps(kind, content).filter((k) => !isOwnItem(kind, k)))];
  while (queue.length) {
    const k = queue.shift()!;
    if (k in out) continue;
    const info = items.get(k);
    if (!info) continue;
    out[k] = info.hash;
    queue.push(...info.rests);
  }
  return out;
}

export function staleItems(deps: Record<string, string>, items: Map<string, ItemInfo>): StaleItem[] {
  const out: StaleItem[] = [];
  for (const [k, hash] of Object.entries(deps)) {
    const cur = items.get(k);
    if (!cur) out.push({ key: k, label: k, change: "removed" });
    else if (cur.hash !== hash) out.push({ key: k, label: cur.label, change: "changed" });
  }
  return out;
}

/**
 * Truth maintenance: after a change, revoke approvals only of documents whose current
 * revision rests on an item that changed. Unaffected documents keep their approvals.
 */
function propagateInvalidation(db: DatabaseSync, wsId: string, changedKind: DocKind | "evidence", cause: string) {
  const items = currentItems(wsId);
  for (const kind of ALL_KINDS) {
    if (kind === changedKind) continue;
    const doc = docRow(db, wsId, kind);
    if (!doc.current_revision) continue;
    const r = db.prepare("SELECT deps_json FROM revisions WHERE document_id = ? AND number = ?").get(doc.id, doc.current_revision) as { deps_json: string };
    const stale = staleItems(JSON.parse(r.deps_json), items);
    if (!stale.length) continue;
    const first = stale[0];
    const reason = `${cause} changed ${stale.length} item${stale.length > 1 ? "s" : ""} it relies on (${first.change}: ${first.label}${stale.length > 1 ? ", …" : ""})`;
    db.prepare("UPDATE approvals SET revoked_at = ?, revoked_reason = ? WHERE document_id = ? AND revoked_at IS NULL").run(nowIso(), reason, doc.id);
  }
}

/** Preview: which current documents and items would be affected if `key` changed. */
export function impactOf(wsId: string, key: string) {
  const items = currentItems(wsId);
  const reverse = new Map<string, string[]>();
  for (const it of items.values()) for (const r of it.rests) reverse.set(r, [...(reverse.get(r) ?? []), it.key]);
  const affected = new Set<string>();
  const queue = [key];
  while (queue.length) {
    const k = queue.shift()!;
    for (const d of reverse.get(k) ?? []) if (!affected.has(d)) { affected.add(d); queue.push(d); }
  }
  const docs: { kind: DocKind; revision: number; via: string[] }[] = [];
  for (const kind of ALL_KINDS) {
    const rev = getRevision(wsId, kind);
    if (!rev) continue;
    const via = Object.keys(rev.deps).filter((k) => k === key || affected.has(k));
    if (via.length) docs.push({ kind, revision: rev.number, via });
  }
  const unaffected = ALL_KINDS.filter((k) => getRevision(wsId, k) && !docs.some((d) => d.kind === k));
  return { key, item: items.get(key) ?? null, affectedItems: [...affected].map((k) => items.get(k)!).filter(Boolean), docs, unaffected };
}

/* ---------------- evidence retraction ---------------- */

export function retractEvidence(wsId: string, code: string) {
  return tx((db) => {
    const r = db.prepare("UPDATE evidence SET retracted = 1 WHERE workspace_id = ? AND code = ? AND retracted = 0").run(wsId, code);
    if (!r.changes) throw new OffscriptError("not_found", `No active source ${code}`);
    propagateInvalidation(db, wsId, "evidence", `Retracting ${code}`);
    return { code, retracted: true };
  });
}

/* ---------------- review: reject ---------------- */

export function rejectRevision(wsId: string, kind: DocKind, revision: number, note: string, actor: Actor) {
  if (actor.type !== "human") throw new OffscriptError("forbidden", "Only a human can review.");
  if (!note.trim()) throw new OffscriptError("validation", "Say why you are rejecting it, so the next draft can address it");
  return tx((db) => {
    const doc = docRow(db, wsId, kind);
    if (revision !== doc.current_revision) throw new OffscriptError("stale_revision", `r${revision} is not current (r${doc.current_revision} is).`);
    db.prepare("UPDATE approvals SET revoked_at = ?, revoked_reason = ? WHERE document_id = ? AND revoked_at IS NULL").run(nowIso(), `Rejected r${revision}: ${note.slice(0, 200)}`, doc.id);
    db.prepare("INSERT INTO reviews (id,document_id,revision_number,decision,note,reviewer,created_at) VALUES (?,?,?,?,?,?,?)").run(newId("rvw"), doc.id, revision, "rejected", note.slice(0, 1000), actor.name, nowIso());
    return { rejected: revision };
  });
}

export function latestRejection(wsId: string, kind: DocKind) {
  const doc = docRow(getDb(), wsId, kind);
  const r = getDb().prepare("SELECT revision_number, note, created_at FROM reviews WHERE document_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1").get(doc.id) as
    | { revision_number: number; note: string; created_at: string }
    | undefined;
  return r ? { ...r } : null;
}

/* ---------------- final plans ---------------- */

export function getFinalPlans(wsId: string) {
  return (getDb().prepare("SELECT * FROM final_plans WHERE workspace_id = ? ORDER BY created_at DESC, rowid DESC").all(wsId) as object[]).map(plain) as {
    id: string; plan_revision: number; snapshot_json: string; finalised_by: string; created_at: string;
  }[];
}

export function insertFinalPlan(wsId: string, planRevision: number, snapshot: unknown, by: string) {
  return tx((db) => {
    const existing = db.prepare("SELECT id FROM final_plans WHERE workspace_id = ? AND plan_revision = ?").get(wsId, planRevision) as { id: string } | undefined;
    if (existing) return { id: existing.id, idempotent: true };
    const id = newId("fin");
    db.prepare("INSERT INTO final_plans (id,workspace_id,plan_revision,snapshot_json,finalised_by,created_at) VALUES (?,?,?,?,?,?)").run(id, wsId, planRevision, JSON.stringify(snapshot), by, nowIso());
    return { id, idempotent: false };
  });
}
