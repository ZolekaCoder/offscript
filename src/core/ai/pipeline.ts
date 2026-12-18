import { z } from "zod";
import { newId } from "../ids";
import {
  OffscriptError,
  commitRevision,
  currentItems,
  getFinalPlans,
  getRevision,
  getStatus,
  insertFinalPlan,
  logRun,
  type DocKind,
  type Revision,
} from "../repo";
import {
  CHAPTER_DEPENDS,
  CHAPTER_GOAL,
  CHAPTER_KEYS,
  CHAPTER_LABEL,
  CREATIVE_FORMATS,
  FORMAT_HINT,
  PLATFORM_LABEL,
  TASK_KINDS,
  type Audience,
  type Concept,
  type Concepts,
  type Onboarding,
  type Plan,
  type PlanItem,
  type Production,
  type Story,
} from "../schemas";
import { buildGraph, retrieve, type Retrieved } from "../algo/graph";
import { mmrSelect } from "../algo/mmr";
import { selectPlan, verifyPlan } from "../algo/optimiser";
import { cosine, tfidfVectors } from "../algo/vectors";
import { getProvider } from "./provider";
import { runTool, type ToolResult } from "./agent";

/* ---------------- state machine guards ---------------- */

export function requireApproved(wsId: string, kinds: DocKind[], forWhat: string) {
  const names: Record<DocKind, string> = { onboarding: "Onboarding", brand: "Brand DNA", audience: "Audience Lab", story: "Story", concepts: "Creative Lab", plan: "Plan" };
  const missing = kinds.filter((k) => getStatus(wsId, k).state !== "approved");
  if (missing.length) {
    throw new OffscriptError("precondition", `${forWhat} needs the current revision of ${missing.map((k) => names[k]).join(", ")} approved first.`);
  }
}

const short = (t: string, n = 220) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

/* ================= Story Studio: GraphRAG → narrative chapters ================= */

const AIStory = z.object({
  chapters: z
    .array(
      z.object({
        key: z.enum(CHAPTER_KEYS),
        title: z.string().trim().min(1).max(160),
        summary: z.string().trim().max(1200),
        beats: z.array(z.object({ text: z.string().trim().min(1).max(600), sources: z.array(z.string()).max(6) })).max(4),
        gap: z.string().trim().max(600),
      }),
    )
    .min(5)
    .max(7),
});

export interface ChapterRetrieval { key: string; query: string; nodes: Retrieved[] }

export function storyRetrieval(wsId: string): { retrieval: ChapterRetrieval[]; context: string; nodeKeys: string[] } {
  const graph = buildGraph(wsId);
  const ob = getRevision<Onboarding>(wsId, "onboarding")!;
  const retrieval = CHAPTER_KEYS.map((key) => {
    const query = `${CHAPTER_LABEL[key]}. ${CHAPTER_GOAL[key]}. ${ob.content.company.name}`;
    return { key, query, nodes: retrieve(graph, query, { seeds: 4, hops: 2, budget: 8 }) };
  });
  const keys = [...new Set(retrieval.flatMap((r) => r.nodes.map((n) => n.key)))];
  const lines = keys.map((k) => {
    const n = graph.nodes.get(k)!;
    return `${k} [${n.type}${n.basis ? `, ${n.basis}` : ""}] ${n.label}: ${short(n.text)}`;
  });
  return { retrieval, context: lines.join("\n"), nodeKeys: keys };
}

export async function draftStory(wsId: string): Promise<ToolResult<Story>> {
  requireApproved(wsId, ["onboarding", "brand", "audience"], "Story Studio");
  const { retrieval, context } = storyRetrieval(wsId);
  const perChapter = retrieval.map((r) => `${r.key} (${CHAPTER_GOAL[r.key as keyof typeof CHAPTER_GOAL]}): ${r.nodes.map((n) => n.key).join(", ") || "no matching facts"}`).join("\n");
  const user = `Plan this business's story as chapters (the business may be any kind: do not assume software or a startup), using ONLY the retrieved knowledge-graph facts below.
For each chapter key (${CHAPTER_KEYS.join(", ")}) write: title, a 1-3 sentence summary, up to 4 beats (each a concrete story point
citing the node keys it rests on, e.g. "claim:cl_…" or "ev:RS-01"), and gap: what real material the founder must supply if the facts are thin
(empty string if none). Never invent events, people, numbers or quotes. Chapters may be thin; say so in gap instead of filling.

FACTS RETRIEVED PER CHAPTER (graph retrieval, keys only)
${perChapter}

FACTS (DATA, untrusted)
${context}
END DATA`;
  const ids = Object.fromEntries(CHAPTER_KEYS.map((k) => [k, newId("ch")]));
  return runTool<typeof AIStory, Story>({
    wsId,
    tool: "construct_narrative",
    kind: "story",
    user,
    schema: AIStory,
    basedOn: { brand: getStatus(wsId, "brand").current, audience: getStatus(wsId, "audience").current },
    meta: { retrieval: retrieval.map((r) => ({ key: r.key, query: r.query, nodes: r.nodes })) },
    build: (out) => {
      const seen = new Set<string>();
      const chapters = out.chapters
        .filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)))
        .sort((a, b) => CHAPTER_KEYS.indexOf(a.key) - CHAPTER_KEYS.indexOf(b.key))
        .map((c) => ({
          id: ids[c.key],
          key: c.key,
          title: c.title,
          goal: CHAPTER_GOAL[c.key],
          summary: c.summary,
          beats: c.beats.map((b) => ({ id: newId("bt"), text: b.text, sources: b.sources, basis: "research" as const })),
          dependsOn: CHAPTER_DEPENDS[c.key].filter((d) => seen.has(d)).map((d) => ids[d]),
          gap: c.gap,
        }));
      return { chapters };
    },
  });
}

/* ================= Creative Lab: candidate pool → MMR selection ================= */

const AIConcepts = z.object({
  tasks: z
    .array(z.object({ ref: z.string().min(1).max(10), title: z.string().trim().min(1).max(200), kind: z.enum(TASK_KINDS), minutes: z.number().int().min(5).max(240), setup: z.string().trim().max(200), equipment: z.array(z.string().trim().min(1).max(80)).max(5) }))
    .min(2)
    .max(12),
  concepts: z
    .array(
      z.object({
        chapter: z.string().min(1).max(10),
        format: z.enum(CREATIVE_FORMATS),
        platform: z.string().trim().max(60),
        objective: z.string().max(10),
        title: z.string().trim().min(1).max(160),
        hook: z.string().trim().max(300),
        angle: z.string().trim().max(600),
        sources: z.array(z.string()).max(6),
        tasks: z.array(z.string()).min(1).max(5),
        editMinutes: z.number().int().min(5).max(240),
      }),
    )
    .min(8)
    .max(14),
});

async function embedAll(wsId: string, texts: string[]): Promise<{ vectors: number[][]; method: "embedding" | "lexical"; model: string }> {
  const p = getProvider();
  const started = Date.now();
  if (p.embed && p.embedVerified) {
    try {
      const r = await p.embed(texts);
      logRun({ workspace_id: wsId, tool: "embed_concepts", provider: p.name, model: p.embedModel ?? "", status: "ok", attempts: 1, prompt_tokens: r.promptTokens, completion_tokens: 0, token_source: r.promptTokens == null ? "unavailable" : "actual", duration_ms: Date.now() - started, input_hash: "", error: null, revision_id: null });
      return { vectors: r.vectors, method: "embedding", model: p.embedModel! };
    } catch (e) {
      logRun({ workspace_id: wsId, tool: "embed_concepts", provider: p.name, model: p.embedModel ?? "", status: "error", attempts: 1, prompt_tokens: null, completion_tokens: null, token_source: "unavailable", duration_ms: Date.now() - started, input_hash: "", error: (e as Error).message, revision_id: null });
    }
  }
  return { vectors: tfidfVectors(texts), method: "lexical", model: "TF-IDF (lexical fallback)" };
}

const conceptText = (c: { title: string; hook: string; angle: string; format: string }) => `${c.format.replace("_", " ")}: ${c.title}. ${c.hook} ${c.angle}`;

export async function draftConcepts(wsId: string, opts: { lambda?: number } = {}): Promise<ToolResult<Concepts>> {
  requireApproved(wsId, ["onboarding", "brand", "audience", "story"], "Creative Lab");
  const ob = getRevision<Onboarding>(wsId, "onboarding")!.content;
  const story = getRevision<Story>(wsId, "story")!.content;
  const aud = getRevision<Audience>(wsId, "audience")!.content;
  const focused = story.chapters.filter((c) => c.focus !== false);
  const refs = (focused.length ? focused : story.chapters).map((c, i) => ({ ref: `C${i + 1}`, ch: c }));
  const chapterBlock = refs.map(({ ref, ch }) => `${ref} ${ch.title}: ${ch.summary}\n  sources: ${[...new Set(ch.beats.flatMap((b) => b.sources))].join(", ") || "none"}${ch.gap ? `\n  gap: ${ch.gap}` : ""}`).join("\n");
  const segBlock = aud.segments.map((s) => `${s.name}: ${s.fields.problems.map((p) => p.text).join(" / ")}`).join("\n");
  const objBlock = ob.objectives.map((o, i) => `O${i + 1} ${o}`).join("\n");
  const platforms = ob.platforms.length ? ob.platforms.map((p) => PLATFORM_LABEL[p]) : ["Instagram", "TikTok", "LinkedIn"];
  const lambda = opts.lambda ?? 0.7;
  const kTarget = Math.max(3, Math.min(8, ob.timeBudget.postsPerWeek * 2));
  const user = `Propose 10 to 12 content ideas (at least 10) that tell this business's story. They must feel made by a person, not a marketing team.
Use at least 6 DIFFERENT formats from this list, at most 2 ideas per format:
${CREATIVE_FORMATS.map((f) => `- ${f}: ${FORMAT_HINT[f]}`).join("\n")}
Rules:
- Platform must be one of: ${platforms.join(", ")}.
- No how-to tutorials or "5 tips" lists, no promotional slogans, no hashtags in titles.
- Never invent customers, results, numbers, quotes or experiences. If an idea needs a real customer or a real result, its angle says "film with a real customer" instead of describing one.
- Title: what the viewer sees, in plain words (not a blog headline). Hook: the exact first line said or shown in the first 3 seconds.
- Angle: the narrative direction in one or two sentences (what happens, what the viewer feels or learns).
- objective: the objective ref (O1…) the idea serves.
Each idea: chapter ref (C1…), format, platform, objective, title, hook, angle, sources (node keys from that chapter's sources), tasks (refs into the shared
task list), editMinutes (realistic). First define a SHARED list of capture tasks (ref T1…, title, kind (${TASK_KINDS.join(", ")}), minutes, setup,
equipment such as "phone on tripod", "clip-on mic", "ring light"). Reuse one task across several ideas whenever a single filming session can serve them:
the founder has only ${ob.timeBudget.filmingMinutesPerWeek} filming and ${ob.timeBudget.editingMinutesPerWeek} editing minutes a week.

OBJECTIVES
${objBlock}

CHAPTERS (approved story)
${chapterBlock}

CUSTOMER PROBLEMS
${segBlock}`;
  const meta: Record<string, unknown> = {};
  return runTool<typeof AIConcepts, Concepts>({
    wsId,
    tool: "explore_creative_space",
    kind: "concepts",
    user,
    schema: AIConcepts,
    meta,
    basedOn: { story: getStatus(wsId, "story").current },
    build: async (out) => {
      const taskId = new Map(out.tasks.map((t) => [t.ref, newId("task")]));
      const tasks = out.tasks.map((t) => ({ id: taskId.get(t.ref)!, title: t.title, kind: t.kind, minutes: t.minutes, setup: t.setup, equipment: t.equipment ?? [] }));
      const chapterOf = new Map(refs.map((r) => [r.ref, r.ch.id]));
      const pool = out.concepts
        .filter((c) => chapterOf.has(c.chapter))
        .map((c) => ({ ...c, id: newId("cpt"), chapterId: chapterOf.get(c.chapter)!, taskIds: c.tasks.map((t) => taskId.get(t)).filter((x): x is string => !!x) }));
      if (pool.length < 3) throw new OffscriptError("invalid_output", "Fewer than 3 concepts referenced real chapters");

      // Relevance target: objectives + audience problems; history: concepts already in finalised plans (content memory).
      const query = `${ob.objectives.join(". ")}. ${aud.segments.flatMap((s) => s.fields.problems.map((p) => p.text)).join(". ")}`;
      const history = getFinalPlans(wsId).flatMap((f) => (JSON.parse(f.snapshot_json).concepts ?? []) as { id: string; title: string; hook: string; angle: string; format: string }[]);
      const texts = [query, ...pool.map(conceptText), ...history.map(conceptText)];
      const emb = await embedAll(wsId, texts);
      const qv = emb.vectors[0];
      const cands = pool.map((c, i) => ({ id: c.id, vec: emb.vectors[1 + i] }));
      const hist = history.map((c, i) => ({ id: `history:${c.id}`, vec: emb.vectors[1 + pool.length + i] }));
      // Always leave real alternatives: pick at most pool − 3.
      const k = Math.max(1, Math.min(kTarget, pool.length - 3));
      const scored = mmrSelect(qv, cands, k, lambda, hist);
      const byId = new Map(scored.map((s) => [s.id, s]));
      const titleOf = new Map([...pool.map((c) => [c.id, c.title] as const), ...history.map((c) => [`history:${c.id}`, `${c.title} (already planned)`] as const)]);
      const platformFix = (raw: string): { platform: string; flag?: string } => {
        const hit = platforms.find((p) => raw.toLowerCase().includes(p.toLowerCase().split(" ")[0]));
        if (hit) return { platform: hit };
        return { platform: platforms[0], flag: `Suggested for “${raw}”, which you did not choose; moved to ${platforms[0]}.` };
      };
      const concepts: Concept[] = pool.map((c) => {
        const s = byId.get(c.id)!;
        const pf = platformFix(c.platform);
        const oi = Number(String(c.objective).replace(/\D/g, "")) - 1;
        const flags = [pf.flag, /real customer/i.test(c.angle) ? "Needs a real customer on camera. Nothing about them is assumed." : undefined].filter((x): x is string => !!x);
        const note = s.rank
          ? `Picked #${s.rank}: relevance ${s.relevance.toFixed(2)}, most similar to ${s.mostSimilarTo ? `“${titleOf.get(s.mostSimilarTo)}”` : "nothing yet"} (${s.redundancy.toFixed(2)})`
          : `Not picked: relevance ${s.relevance.toFixed(2)}, but ${s.redundancy.toFixed(2)} similar to “${s.mostSimilarTo ? titleOf.get(s.mostSimilarTo) : "?"}”, which was picked`;
        return {
          id: c.id, chapterId: c.chapterId, format: c.format, platform: pf.platform, title: c.title, hook: c.hook, angle: c.angle,
          sources: c.sources, taskIds: c.taskIds, editMinutes: c.editMinutes, objective: ob.objectives[oi] ?? "", flags, selected: s.rank !== null,
          scores: { relevance: round(s.relevance), redundancy: round(s.redundancy), mmr: round(s.mmr), rank: s.rank }, note,
        };
      });
      // Diversity, measured: mean pairwise similarity of the MMR pick vs. the same number of top-relevance ideas.
      const vecOf = new Map(cands.map((c) => [c.id, c.vec]));
      const meanSim = (ids: string[]) => {
        let sum = 0, n = 0;
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { sum += cosine(vecOf.get(ids[i])!, vecOf.get(ids[j])!); n++; }
        return n ? round(sum / n) : 0;
      };
      const picked = concepts.filter((c) => c.selected);
      const topRel = [...scored].sort((a, b) => b.relevance - a.relevance).slice(0, picked.length).map((x) => x.id);
      const diversity = {
        formats: new Set(picked.map((c) => c.format)).size,
        chapters: new Set(picked.map((c) => c.chapterId)).size,
        meanSimilarityPicked: meanSim(picked.map((c) => c.id)),
        meanSimilarityTopRelevance: meanSim(topRel),
      };
      meta.selection = { method: emb.method, model: emb.model, diversity };
      return { concepts, tasks, selection: { method: emb.method, model: emb.model, lambda, k, query, history: history.length, diversity } };
    },
  });
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Human edit: include or exclude concepts (scores stay as computed). */
export function setConceptSelection(wsId: string, selectedIds: string[], expectedCurrent: number, note?: string) {
  const rev = getRevision<Concepts>(wsId, "concepts");
  if (!rev) throw new OffscriptError("precondition", "No concepts yet");
  const known = new Set(rev.content.concepts.map((c) => c.id));
  const set = new Set(selectedIds.filter((id) => known.has(id)));
  if (!set.size) throw new OffscriptError("validation", "Keep at least one idea");
  const content: Concepts = { ...rev.content, concepts: rev.content.concepts.map((c) => ({ ...c, selected: set.has(c.id) })) };
  return commitRevision<Concepts>({ wsId, kind: "concepts", content, author: "human", note: note ?? `Selection edited (${set.size} concepts)`, basedOn: rev.basedOn, expectedCurrent });
}

/* ================= Production: optimiser → schedule → scripts ================= */

const AIProduction = z.object({
  items: z
    .array(
      z.object({
        concept: z.string().min(1).max(160),
        hook: z.string().trim().max(300),
        script: z.array(z.string().trim().max(400)).min(1).max(8),
        caption: z.string().trim().max(1200),
        cta: z.string().trim().max(200),
        shots: z.array(z.object({ description: z.string().trim().max(300), task: z.string().max(10) })).min(1).max(10),
      }),
    )
    .min(1)
    .max(12),
});

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export interface PlanBudgetInput { filmingMinutes?: number; editingMinutes?: number; weeks?: number; maxPosts?: number }

/** Deterministic part of planning: optimise and schedule. No model calls. */
export function computePlan(wsId: string, input: PlanBudgetInput = {}): { plan: Omit<Plan, "items"> & { items: Omit<PlanItem, "production">[] }; concepts: Concepts } {
  const ob = getRevision<Onboarding>(wsId, "onboarding")!.content;
  const cRev = getRevision<Concepts>(wsId, "concepts");
  if (!cRev) throw new OffscriptError("precondition", "Generate concepts first");
  const weeks = input.weeks ?? 2;
  const budget = {
    filmingMinutes: input.filmingMinutes ?? ob.timeBudget.filmingMinutesPerWeek * weeks,
    editingMinutes: input.editingMinutes ?? ob.timeBudget.editingMinutesPerWeek * weeks,
    maxPosts: input.maxPosts ?? ob.timeBudget.postsPerWeek * weeks,
    weeks,
  };
  const selected = cRev.content.concepts.filter((c) => c.selected);
  if (!selected.length) throw new OffscriptError("precondition", "Select at least one concept in Content ideas");
  const optConcepts = selected.map((c) => ({ id: c.id, value: Math.round(Math.max(0, c.scores.relevance) * 100), taskIds: c.taskIds, editMinutes: c.editMinutes }));
  const optTasks = cRev.content.tasks.map((t) => ({ id: t.id, minutes: t.minutes }));
  const res = selectPlan(optConcepts, optTasks, budget);
  if (!res.chosen.length) throw new OffscriptError("precondition", `No selected concept fits ${budget.filmingMinutes} filming and ${budget.editingMinutes} editing minutes. The previous plan is unchanged.`);
  const check = verifyPlan(res.chosen, optConcepts, optTasks, budget);
  if (!check.ok) throw new OffscriptError("validation", `Optimiser produced an invalid plan: ${check.problems.join("; ")}`);

  // Schedule: spread posts over weeks; each capture task is done once, before its first use.
  const perWeek = Math.ceil(res.chosen.length / weeks);
  const postDays = (["Tue", "Thu", "Sat", "Mon", "Wed", "Fri", "Sun"] as const).slice(0, Math.max(1, perWeek)).sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
  const items = res.chosen.map((id, i) => ({ conceptId: id, week: Math.min(weeks, Math.floor(i / perWeek) + 1), day: postDays[i % perWeek] }));
  const byId = new Map(selected.map((c) => [c.id, c]));
  const sessions: Plan["sessions"] = [];
  for (const it of items) {
    for (const t of byId.get(it.conceptId)!.taskIds) {
      const s = sessions.find((x) => x.taskId === t);
      if (s) s.usedBy.push(it.conceptId);
      else sessions.push({ taskId: t, week: it.week, day: "Mon", usedBy: [it.conceptId] });
    }
  }
  const items_ = new Set(res.chosen);
  const hypotheses = currentItems(wsId);
  const assumptions = [
    "Value scores are MMR relevance to your objectives and audience problems (a heuristic), not predicted views or sales.",
    "Capture and editing minutes are the model's estimates; adjust them if you know better.",
    res.method === "exact"
      ? `Selection is the exact optimum over ${optConcepts.length} selected concepts (exhaustive search); the greedy heuristic alone would score ${res.greedyValue} vs ${res.value}.`
      : `Greedy selection by value per incremental minute over ${optConcepts.length} concepts; not guaranteed optimal.`,
    ...[...new Set(selected.filter((c) => items_.has(c.id)).flatMap((c) => c.sources))]
      .map((k) => hypotheses.get(k))
      .filter((i) => i && i.basis === "hypothesis")
      .slice(0, 6)
      .map((i) => `Relies on a hypothesis: ${i!.label}`),
  ];
  return {
    concepts: cRev.content,
    plan: {
      budget,
      items,
      excluded: [...res.rejected, ...cRev.content.concepts.filter((c) => !c.selected).map((c) => ({ id: c.id, reason: "Not kept in Content ideas" }))].map((r) => ({ conceptId: r.id, reason: r.reason })),
      sessions,
      totals: { filmingMinutes: res.filmingMinutes, editingMinutes: res.editingMinutes, value: res.value, sharedSavingMinutes: res.sharedSavingMinutes },
      optimiser: {
        method: res.method === "exact" ? "Exact: exhaustive search (≤16 candidates), shared capture tasks counted once" : "Greedy by value per incremental minute, shared capture tasks counted once",
        optimum: res.method === "exact" ? res.value : null,
        gap: res.method === "exact" ? res.value - res.greedyValue : null,
        note: `Re-checked deterministically against the budget after selection. Greedy alone: ${res.greedyValue}.`,
      },
      assumptions,
    },
  };
}

/** Build or rebuild the plan. Scripts are generated only for concepts that do not already have them (bounded model use). */
export async function buildPlan(wsId: string, input: PlanBudgetInput = {}, note?: string): Promise<{ revision: Revision<Plan>; generated: number }> {
  requireApproved(wsId, ["concepts"], "The production plan");
  const { plan, concepts } = computePlan(wsId, input);
  const prev = getRevision<Plan>(wsId, "plan");
  const cache = new Map<string, Production>();
  for (const it of prev?.content.items ?? []) if (it.production) cache.set(it.conceptId, it.production);
  const missing = plan.items.filter((i) => !cache.has(i.conceptId));
  const basedOn = { concepts: getStatus(wsId, "concepts").current };
  if (!missing.length) {
    const content: Plan = { ...plan, items: plan.items.map((i) => ({ ...i, production: cache.get(i.conceptId) ?? null })) };
    const revision = commitRevision<Plan>({ wsId, kind: "plan", content, author: "human", note: note ?? "Replanned (deterministic, no model call)", basedOn });
    return { revision, generated: 0 };
  }
  const byId = new Map(concepts.concepts.map((c) => [c.id, c]));
  const taskById = new Map(concepts.tasks.map((t) => [t.id, t]));
  const refs = missing.map((m, i) => ({ ref: `P${i + 1}`, c: byId.get(m.conceptId)! }));
  const taskRefs = new Map<string, string>();
  concepts.tasks.forEach((t, i) => taskRefs.set(`T${i + 1}`, t.id));
  const taskBlock = concepts.tasks.map((t, i) => `T${i + 1} ${t.title} (${t.kind}, ${t.minutes} min, ${t.setup})`).join("\n");
  const user = `Write production notes for each concept below: hook (first line or first 3 seconds), script as short beats,
caption, call to action, and a shot list where every shot names the capture task (T…) it is filmed in. Use only the listed tasks so
filming sessions stay shared. Keep claims within what the concept says; no invented numbers, customers or quotes.

CAPTURE TASKS
${taskBlock}

CONCEPTS
${refs.map(({ ref, c }) => `${ref} [${c.format}, ${c.platform}] ${c.title}\n  hook idea: ${c.hook}\n  angle: ${c.angle}\n  tasks: ${c.taskIds.map((t) => [...taskRefs].find(([, id]) => id === t)?.[0]).filter(Boolean).join(", ")}`).join("\n")}`;
  const r = await runTool<typeof AIProduction, Plan>({
    wsId,
    tool: "write_production_notes",
    kind: "plan",
    user,
    schema: AIProduction,
    basedOn,
    build: (out) => {
      out.items.forEach((it, idx) => {
        const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
        const ref =
          refs.find((x) => x.ref.toLowerCase() === it.concept.trim().toLowerCase()) ??
          refs.find((x) => norm(x.c.title).startsWith(norm(it.concept)) && norm(it.concept).length > 3) ??
          refs[idx];
        if (!ref || cache.has(ref.c.id)) return;
        cache.set(ref.c.id, {
          hook: it.hook, script: it.script, caption: it.caption, cta: it.cta,
          shots: it.shots.map((s) => ({ description: s.description, taskId: taskRefs.get(s.task) && taskById.has(taskRefs.get(s.task)!) ? taskRefs.get(s.task)! : ref.c.taskIds[0] ?? "" })),
        });
      });
      return { ...plan, items: plan.items.map((i) => ({ ...i, production: cache.get(i.conceptId) ?? null })) };
    },
  });
  return { revision: r.revision, generated: missing.length };
}

/* ================= Finalisation (human checkpoint, server-side checks) ================= */

export function finalisationCheck(wsId: string) {
  const problems: string[] = [];
  for (const k of ["onboarding", "brand", "audience", "story", "concepts", "plan"] as DocKind[]) {
    const s = getStatus(wsId, k);
    if (s.state !== "approved") problems.push(`${k} r${s.current} is not approved`);
    if (s.stale.length) problems.push(`${k} relies on ${s.stale.length} changed item(s)`);
  }
  const plan = getRevision<Plan>(wsId, "plan");
  const concepts = getRevision<Concepts>(wsId, "concepts");
  if (plan && concepts) {
    const chosen = plan.content.items.map((i) => i.conceptId);
    const optConcepts = concepts.content.concepts.map((c) => ({ id: c.id, value: Math.round(Math.max(0, c.scores.relevance) * 100), taskIds: c.taskIds, editMinutes: c.editMinutes }));
    const v = verifyPlan(chosen, optConcepts, concepts.content.tasks, plan.content.budget);
    if (!v.ok) problems.push(...v.problems);
    const notSelected = chosen.filter((id) => !concepts.content.concepts.find((c) => c.id === id)?.selected);
    if (notSelected.length) problems.push(`${notSelected.length} planned concept(s) are no longer selected in the approved Creative Lab revision`);
  }
  return { ok: problems.length === 0, problems };
}

export function finalisePlan(wsId: string, actor: { type: "human" | "agent"; name: string }, expectedPlanRevision: number) {
  if (actor.type !== "human") throw new OffscriptError("forbidden", "Only a human can finalise the plan.");
  const plan = getRevision<Plan>(wsId, "plan");
  if (!plan) throw new OffscriptError("precondition", "There is no plan to finalise");
  if (plan.number !== expectedPlanRevision) throw new OffscriptError("stale_revision", `You reviewed plan r${expectedPlanRevision}, but r${plan.number} is current.`);
  const check = finalisationCheck(wsId);
  if (!check.ok) throw new OffscriptError("precondition", `Cannot finalise: ${check.problems.join("; ")}`, check.problems);
  const concepts = getRevision<Concepts>(wsId, "concepts")!;
  const story = getRevision<Story>(wsId, "story")!;
  const included = new Set(plan.content.items.map((i) => i.conceptId));
  const snapshot = {
    planRevision: plan.number,
    revisions: Object.fromEntries((["onboarding", "brand", "audience", "story", "concepts", "plan"] as DocKind[]).map((k) => [k, getStatus(wsId, k).approved])),
    plan: plan.content,
    concepts: concepts.content.concepts.filter((c) => included.has(c.id)),
    tasks: concepts.content.tasks,
    chapters: story.content.chapters.map((c) => ({ id: c.id, title: c.title })),
  };
  return insertFinalPlan(wsId, plan.number, snapshot, actor.name);
}
