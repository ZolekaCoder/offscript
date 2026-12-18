import { getDb } from "./db";
import { ALL_KINDS, getFinalPlans, getRevision, getStatus, listEvidence, listRevisions, type DocKind } from "./repo";
import { AudienceSchema, BrandSchema, ConceptsSchema, OnboardingSchema, PlanSchema, StorySchema, type Concepts, type Plan } from "./schemas";
import { verifyPlan } from "./algo/optimiser";

const SCHEMA = { onboarding: OnboardingSchema, brand: BrandSchema, audience: AudienceSchema, story: StorySchema, concepts: ConceptsSchema, plan: PlanSchema } as const;

export interface Check { name: string; ok: boolean; detail: string }

/** Workspace invariants, checked from stored data (shared by CLI `validate` and tests). */
export function validateWorkspace(wsId: string): { ok: boolean; checks: Check[] } {
  const db = getDb();
  const checks: Check[] = [];
  const add = (name: string, ok: boolean, detail = "") => checks.push({ name, ok, detail });
  const codes = new Set(listEvidence(wsId, true).map((e) => e.code));

  for (const kind of ALL_KINDS) {
    const revs = listRevisions(wsId, kind);
    if (!revs.length) continue;
    const bad = revs.filter((r) => !SCHEMA[kind].safeParse(r.content).success).map((r) => `r${r.number}`);
    add(`${kind}: every revision matches its schema`, bad.length === 0, bad.join(", "));
    const nums = revs.map((r) => r.number).sort((a, b) => a - b);
    add(`${kind}: revisions numbered 1..n without gaps`, nums.every((n, i) => n === i + 1));
    const doc = db.prepare("SELECT id FROM documents WHERE workspace_id = ? AND kind = ?").get(wsId, kind) as { id: string };
    const active = db.prepare("SELECT revision_number, approver_type FROM approvals WHERE document_id = ? AND revoked_at IS NULL").all(doc.id) as { revision_number: number; approver_type: string }[];
    add(`${kind}: at most one standing approval`, active.length <= 1, `${active.length}`);
    add(`${kind}: approvals are human`, active.every((a) => a.approver_type === "human"));
    add(`${kind}: standing approval is on the current revision`, active.every((a) => a.revision_number === getStatus(wsId, kind).current));
  }

  // Citations resolve (claims cite evidence codes that exist).
  const cites: string[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (Array.isArray(o.evidence) && typeof o.text === "string") cites.push(...(o.evidence as string[]));
      Object.values(o).forEach(walk);
    }
  };
  for (const k of ["brand", "audience"] as DocKind[]) walk(getRevision(wsId, k)?.content);
  const dangling = [...new Set(cites.filter((c) => !codes.has(c)))];
  add("claims cite only recorded sources", dangling.length === 0, dangling.join(", "));

  const plan = getRevision<Plan>(wsId, "plan");
  const concepts = getRevision<Concepts>(wsId, "concepts");
  if (plan && concepts) {
    const v = verifyPlan(plan.content.items.map((i) => i.conceptId), concepts.content.concepts.map((c) => ({ id: c.id, value: Math.round(Math.max(0, c.scores.relevance) * 100), taskIds: c.taskIds, editMinutes: c.editMinutes })), concepts.content.tasks, plan.content.budget);
    add("current plan fits its budget (recomputed)", v.ok, v.ok ? `${v.filming} filming, ${v.edit} editing min` : v.problems.join("; "));
    add("plan totals match recomputation", !v.ok || (v.filming === plan.content.totals.filmingMinutes && v.edit === plan.content.totals.editingMinutes));
  }
  for (const f of getFinalPlans(wsId)) {
    const snap = JSON.parse(f.snapshot_json) as { revisions: Record<string, number | null> };
    add(`final plan r${f.plan_revision}: snapshot records an approved revision for every step`, Object.values(snap.revisions).every((n) => typeof n === "number"));
  }
  return { ok: checks.every((c) => c.ok), checks };
}
