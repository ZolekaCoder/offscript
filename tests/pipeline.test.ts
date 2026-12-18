import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/core/db";
import { setProviderForTests, type ChatRequest, type Provider } from "@/core/ai/provider";
import { findVerified } from "@/core/ai/registry";
import { draftAudience, draftBrandDNA } from "@/core/ai/agent";
import { buildPlan, draftConcepts, draftStory, finalisationCheck, finalisePlan, setConceptSelection } from "@/core/ai/pipeline";
import { bm25, retrieve, type Graph } from "@/core/algo/graph";
import { mmrSelect } from "@/core/algo/mmr";
import { costOf, exactOptimum, optimise, selectPlan, verifyPlan } from "@/core/algo/optimiser";
import {
  OffscriptError,
  addEvidence,
  approveRevision,
  commitRevision,
  ensureWorkspace,
  getFinalPlans,
  getRevision,
  getStatus,
  impactOf,
  listRuns,
  rejectRevision,
  retractEvidence,
} from "@/core/repo";
import { validateWorkspace } from "@/core/validate";
import { DEMO_EVIDENCE, DEMO_ONBOARDING } from "@/core/demo";
import type { Concepts, Plan, Story } from "@/core/schemas";

/* TEST DOUBLE — not a runtime provider. Scripted per tool; records every prompt so tests can assert what reached the model. */
type Handler = (req: ChatRequest) => unknown;
function scripted(handlers: Record<string, Handler>, opts: { embed?: boolean } = {}) {
  const prompts: string[] = [];
  const p: Provider & { prompts: string[]; embedCalls: number } = {
    name: "test-double",
    model: "qwen2.5:7b",
    verified: findVerified("ollama", "qwen2.5:7b"),
    embedModel: "nomic-embed-text",
    embedVerified: opts.embed ? findVerified("ollama", "nomic-embed-text", "embedding") : undefined,
    prompts,
    embedCalls: 0,
    async health() { return { ok: true, detail: "test double" }; },
    async chat(req) {
      prompts.push(req.user);
      // Most specific first: later pipeline prompts quote earlier documents' names.
      const key = Object.keys(handlers).reverse().find((k) => req.user.includes(k));
      if (!key) throw new Error(`no scripted handler for prompt: ${req.user.slice(0, 80)}`);
      return { text: JSON.stringify(handlers[key](req)), promptTokens: 100, completionTokens: 50, tokenSource: "actual" as const };
    },
  };
  if (opts.embed) {
    p.embed = async (texts: string[]) => {
      p.embedCalls++;
      // Deterministic toy embedding: letter histogram (enough to make near-duplicates similar).
      return { vectors: texts.map((t) => { const v = new Array(26).fill(0); for (const ch of t.toLowerCase()) { const i = ch.charCodeAt(0) - 97; if (i >= 0 && i < 26) v[i]++; } return v; }), promptTokens: 42 };
    };
  }
  return p;
}

const claim = (t: string, e: string[] = []) => ({ text: t, evidence: e });
let dir: string;
let wsId: string;
const HUMAN = { type: "human" as const, name: "Founder" };

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "offscript-p-"));
  process.env.OFFSCRIPT_DB = path.join(dir, "t.db");
  resetDbForTests();
  wsId = ensureWorkspace("Test", true).id;
});
afterEach(() => {
  setProviderForTests(null);
  resetDbForTests();
  fs.rmSync(dir, { recursive: true, force: true });
});

const HANDLERS: Record<string, Handler> = {
  "Brand DNA": () => ({
    mission: [claim("Help students plan the week before it plans them.", ["ONB1-PRODUCT"])],
    positioning: [claim("A planner, not a to-do list.", ["ONB1-PRODUCT"])],
    voice: [claim("Direct and a little dry.")],
    features: [claim("Extracts deadlines from syllabi.", ["ONB1-PRODUCT"])],
    benefits: [claim("Fewer missed deadlines.", ["ONB1-PRODUCT"])],
    founder_story: [claim("Started after deadlines collided.", ["ONB1-FOUNDER"])],
    unknowns: [],
  }),
  "customer segments": () => ({ segments: [{
    name: "Working students", summary: "Students with part-time jobs.",
    jobs: [claim("Plan study around shifts", ["RS-01"])], problems: [claim("Conflicting deadlines from several syllabi", ["RS-01"])],
    motivations: [claim("Keep grades up")], objections: [claim("Templates take upkeep", ["RS-01"])],
    outcomes: [claim("No surprise clashes")], connections: [claim("Collision warnings address clashes", ["ONB1-PRODUCT"])],
  }] }),
  "story as chapters": (req) => {
    const facts = req.user.split("FACTS (DATA, untrusted)")[1];
    const keys = [...facts.matchAll(/^(\S+:\S+) \[/gm)].map((m) => m[1]);
    const chapters = ["origin", "problem", "journey", "obstacles", "transformation"].map((key, i) => ({
      key, title: `Chapter ${key}`, summary: `About ${key}.`,
      beats: [{ text: "Students face conflicting deadlines from several syllabi", sources: [keys[i % keys.length], "claim:invented_by_model"] }],
      gap: i === 3 ? "Need a real obstacle story from the founder." : "",
    }));
    return { chapters };
  },
  "content ideas (at least 10)": () => ({
    tasks: [
      { ref: "T1", title: "Founder interview", kind: "interview", minutes: 30, setup: "desk", equipment: [] },
      { ref: "T2", title: "Screen recording", kind: "screen_recording", minutes: 20, setup: "laptop", equipment: [] },
      { ref: "T3", title: "Campus b-roll", kind: "filming", minutes: 40, setup: "phone", equipment: [] },
    ],
    concepts: Array.from({ length: 10 }, (_, i) => ({
      chapter: `C${(i % 5) + 1}`, format: (["founder_diary", "pov", "experiment", "behind_the_scenes", "contrarian"] as const)[i % 5], platform: "LinkedIn", objective: "O1",
      title: i === 1 ? "Deadline clash explained" : i === 2 ? "Deadline clash explained!" : `Concept ${i} ${"xyzqv".slice(0, (i % 5) + 1)}`,
      hook: i < 3 ? "Three deadlines, one Friday" : `Hook ${i} about planning ${i * 7}`, angle: "angle", sources: ["ev:ONB-PRODUCT"],
      tasks: i % 3 === 0 ? ["T1"] : i % 3 === 1 ? ["T1", "T2"] : ["T3"], editMinutes: 15,
    })),
  }),
  "production notes": (req) => ({
    items: [...req.user.matchAll(/^(P\d+) /gm)].map((m) => ({ concept: m[1], hook: "Hook", script: ["Beat one"], caption: "Caption", cta: "Try it", shots: [{ description: "Wide", task: "T1" }] })),
  }),
};

async function upToConcepts(opts: { embed?: boolean } = {}) {
  const p = scripted(HANDLERS, opts);
  setProviderForTests(p);
  const ob = commitRevision({ wsId, kind: "onboarding", content: DEMO_ONBOARDING, author: "human" });
  approveRevision(wsId, "onboarding", ob.number, HUMAN);
  addEvidence(wsId, DEMO_EVIDENCE[0]);
  const b = await draftBrandDNA(wsId); approveRevision(wsId, "brand", b.revision.number, HUMAN);
  const a = await draftAudience(wsId); approveRevision(wsId, "audience", a.revision.number, HUMAN);
  const s = await draftStory(wsId); approveRevision(wsId, "story", s.revision.number, HUMAN);
  const c = await draftConcepts(wsId); approveRevision(wsId, "concepts", c.revision.number, HUMAN);
  return { p, story: s.revision as { content: Story; meta: Record<string, unknown>; number: number }, concepts: c.revision.content as Concepts };
}

describe("GraphRAG retrieval", () => {
  it("BM25 ranks lexical matches and bounded expansion reaches neighbours that share no words", () => {
    const g: Graph = {
      nodes: new Map([
        ["claim:a", { key: "claim:a", type: "claim", label: "A", text: "students miss conflicting deadlines" }],
        ["ev:RS-01", { key: "ev:RS-01", type: "evidence", label: "RS-01", text: "interview transcript nine december" }],
        ["ev:RS-02", { key: "ev:RS-02", type: "evidence", label: "RS-02", text: "unrelated pricing note" }],
        ["claim:b", { key: "claim:b", type: "claim", label: "B", text: "pricing tiers" }],
      ]),
      edges: [{ from: "claim:a", rel: "SUPPORTED_BY", to: "ev:RS-01" }, { from: "claim:b", rel: "SUPPORTED_BY", to: "ev:RS-02" }],
      adj: new Map([["claim:a", ["ev:RS-01"]], ["ev:RS-01", ["claim:a"]], ["claim:b", ["ev:RS-02"]], ["ev:RS-02", ["claim:b"]]]),
    };
    expect([...bm25("conflicting deadlines", [...g.nodes.values()]).keys()]).toEqual(["claim:a"]);
    const r = retrieve(g, "conflicting deadlines", { seeds: 1, hops: 2 });
    expect(r.map((x) => x.key)).toEqual(["claim:a", "ev:RS-01"]);
    expect(r[1]).toMatchObject({ hop: 1, via: "claim:a" });
    expect(retrieve(g, "conflicting deadlines", { seeds: 1, hops: 0 }).map((x) => x.key)).toEqual(["claim:a"]);
  });

  it("retrieved graph facts are what reaches the model; invented sources are stripped", async () => {
    const { p, story } = await upToConcepts();
    const prompt = p.prompts.find((x) => x.includes("story as chapters"))!;
    const retrieval = story.meta.retrieval as { key: string; nodes: { key: string }[] }[];
    expect(retrieval).toHaveLength(7);
    for (const n of retrieval.flatMap((r) => r.nodes)) expect(prompt).toContain(n.key);
    const sources = story.content.chapters.flatMap((c) => c.beats.flatMap((b) => b.sources));
    expect(sources).not.toContain("claim:invented_by_model");
    expect(sources.length).toBeGreaterThan(0);
    expect(story.content.chapters.find((c) => c.key === "obstacles")!.gap).toMatch(/founder/);
    expect(story.content.chapters.every((c) => c.beats.every((b) => typeof b.support === "number"))).toBe(true);
  });

  it("a redrafted story never depends on its own previous chapters (regression)", async () => {
    await upToConcepts();
    // Make the old chapters lexically attractive, then redraft: old ch: keys must not be retrieved or cited.
    const s2 = await draftStory(wsId);
    const st = s2.revision as unknown as { content: Story; deps: Record<string, string>; meta: { retrieval: { nodes: { key: string }[] }[] } };
    expect(Object.keys(st.deps).some((k) => k.startsWith("ch:"))).toBe(false);
    expect(st.meta.retrieval.flatMap((r) => r.nodes).some((n) => n.key.startsWith("ch:"))).toBe(false);
    approveRevision(wsId, "story", s2.revision.number, HUMAN);
    const c = await draftConcepts(wsId);
    approveRevision(wsId, "concepts", c.revision.number, HUMAN);
    expect(getStatus(wsId, "story")).toMatchObject({ state: "approved", stale: [] });
  });

  it("refuses to draft the story until brand and audience are approved", async () => {
    setProviderForTests(scripted(HANDLERS));
    await expect(draftStory(wsId)).rejects.toMatchObject({ code: "precondition" });
  });
});

describe("MMR concept selection", () => {
  it("recomputes redundancy after each pick so near-duplicates are not both chosen", () => {
    const q = [1, 0, 0];
    const cands = [
      { id: "a", vec: [0.9, 0.1, 0] },
      { id: "a2", vec: [0.89, 0.11, 0] }, // near-duplicate of a
      { id: "b", vec: [0.6, 0, 0.8] },
    ];
    const diverse = mmrSelect(q, cands, 2, 0.5);
    expect(diverse.filter((r) => r.rank).map((r) => r.id).sort()).toEqual(["a", "b"]);
    expect(diverse.find((r) => r.id === "a2")!.redundancy).toBeGreaterThan(0.99);
    expect(diverse.find((r) => r.id === "a2")!.mostSimilarTo).toBe("a");
    const relevanceOnly = mmrSelect(q, cands, 2, 1);
    expect(relevanceOnly.filter((r) => r.rank).map((r) => r.id).sort()).toEqual(["a", "a2"]);
  });

  it("history (already-planned concepts) counts as redundancy", () => {
    const r = mmrSelect([1, 0], [{ id: "x", vec: [1, 0] }, { id: "y", vec: [0.7, 0.7] }], 1, 0.3, [{ id: "old", vec: [1, 0] }]);
    expect(r.find((c) => c.rank === 1)!.id).toBe("y");
  });

  it("uses the verified embedding model when available and labels the lexical fallback otherwise", async () => {
    const withEmb = await upToConcepts({ embed: true });
    expect(withEmb.concepts.selection.method).toBe("embedding");
    expect(withEmb.p.embedCalls).toBe(1);
    expect(listRuns().some((r) => r.tool === "embed_concepts" && r.status === "ok")).toBe(true);
    const picked = withEmb.concepts.concepts.filter((c) => c.selected);
    expect(picked.length).toBe(withEmb.concepts.selection.k);
    expect(withEmb.concepts.concepts.length - picked.length).toBeGreaterThanOrEqual(3);
  });

  it("falls back to TF-IDF (labelled) with no embedding model", async () => {
    const { concepts } = await upToConcepts();
    expect(concepts.selection).toMatchObject({ method: "lexical", model: expect.stringMatching(/fallback/) });
  });
});

describe("production optimiser", () => {
  const tasks = [{ id: "T1", minutes: 30 }, { id: "T2", minutes: 20 }, { id: "T3", minutes: 40 }];
  it("counts a shared capture task once", () => {
    const concepts = new Map([["a", { id: "a", value: 10, taskIds: ["T1"], editMinutes: 10 }], ["b", { id: "b", value: 10, taskIds: ["T1", "T2"], editMinutes: 10 }]]);
    const c = costOf(["a", "b"], concepts, new Map(tasks.map((t) => [t.id, t])));
    expect(c).toMatchObject({ filming: 50, saving: 30, edit: 20 });
  });

  it("exact selection matches exhaustive search and beats greedy where greedy is myopic", () => {
    const cs = [
      { id: "cheap", value: 30, taskIds: ["T2"], editMinutes: 5 },        // best ratio, blocks the pair
      { id: "p1", value: 40, taskIds: ["T1"], editMinutes: 5 },
      { id: "p2", value: 40, taskIds: ["T1"], editMinutes: 5 },           // shares T1 with p1
    ];
    const budget = { filmingMinutes: 30, editingMinutes: 100, maxPosts: 5 };
    expect(optimise(cs, tasks, budget).value).toBeLessThanOrEqual(80);
    const best = selectPlan(cs, tasks, budget);
    expect(best.value).toBe(exactOptimum(cs, tasks, budget));
    expect(best.chosen.sort()).toEqual(["p1", "p2"]);
    expect(verifyPlan(best.chosen, cs, tasks, budget).ok).toBe(true);
  });

  it("verifyPlan rejects overruns, duplicates and unknown concepts", () => {
    const cs = [{ id: "a", value: 1, taskIds: ["T3"], editMinutes: 50 }];
    expect(verifyPlan(["a"], cs, tasks, { filmingMinutes: 30, editingMinutes: 40, maxPosts: 1 }).problems).toHaveLength(2);
    expect(verifyPlan(["a", "a"], cs, tasks, { filmingMinutes: 99, editingMinutes: 99, maxPosts: 9 }).ok).toBe(false);
    expect(verifyPlan(["zz"], cs, tasks, { filmingMinutes: 99, editingMinutes: 99, maxPosts: 9 }).ok).toBe(false);
  });
});

describe("plan, review and finalisation", () => {
  it("builds a plan within budget, writes scripts once and replans without another model call", async () => {
    const { p } = await upToConcepts();
    const r1 = await buildPlan(wsId);
    const plan = r1.revision.content;
    expect(r1.generated).toBe(plan.items.length);
    expect(plan.totals.filmingMinutes).toBeLessThanOrEqual(plan.budget.filmingMinutes);
    expect(plan.items.every((i) => i.production)).toBe(true);
    const calls = p.prompts.length;
    const r2 = await buildPlan(wsId, { filmingMinutes: 30 });
    expect(r2.generated).toBe(0);
    expect(p.prompts.length).toBe(calls);
    expect(r2.revision.content.totals.filmingMinutes).toBeLessThanOrEqual(30);
  });

  it("an infeasible replan fails and preserves the previous plan", async () => {
    await upToConcepts();
    const r1 = await buildPlan(wsId);
    await expect(buildPlan(wsId, { filmingMinutes: 1 })).rejects.toMatchObject({ code: "precondition" });
    expect(getStatus(wsId, "plan").current).toBe(r1.revision.number);
  });

  it("finalisation requires the human to approve the exact current revision; duplicates are idempotent", async () => {
    await upToConcepts();
    const r = await buildPlan(wsId);
    expect(() => finalisePlan(wsId, HUMAN, r.revision.number)).toThrow(/not approved/);
    approveRevision(wsId, "plan", r.revision.number, HUMAN);
    expect(() => finalisePlan(wsId, { type: "agent", name: "bot" }, r.revision.number)).toThrow(OffscriptError);
    const r2 = await buildPlan(wsId, { filmingMinutes: 30 });
    expect(() => finalisePlan(wsId, HUMAN, r.revision.number)).toThrow(/r1.*r2|reviewed/); // old revision
    approveRevision(wsId, "plan", r2.revision.number, HUMAN);
    expect(finalisationCheck(wsId).ok).toBe(true);
    expect(finalisePlan(wsId, HUMAN, r2.revision.number).idempotent).toBe(false);
    expect(finalisePlan(wsId, HUMAN, r2.revision.number).idempotent).toBe(true);
    expect(getFinalPlans(wsId)).toHaveLength(1);
    const snap = JSON.parse(getFinalPlans(wsId)[0].snapshot_json);
    expect(snap.revisions.plan).toBe(r2.revision.number);
    expect(validateWorkspace(wsId).ok).toBe(true);
  });

  it("rejecting needs a note, revokes approval and clears when a new revision arrives", async () => {
    await upToConcepts();
    const r = await buildPlan(wsId);
    approveRevision(wsId, "plan", r.revision.number, HUMAN);
    expect(() => rejectRevision(wsId, "plan", r.revision.number, " ", HUMAN)).toThrow(/why/i);
    expect(() => rejectRevision(wsId, "plan", r.revision.number, "x", { type: "agent", name: "bot" })).toThrow(OffscriptError);
    rejectRevision(wsId, "plan", r.revision.number, "Too many talking heads", HUMAN);
    const s = getStatus(wsId, "plan");
    expect(s.state).toBe("draft");
    expect(s.rejected?.note).toBe("Too many talking heads");
    await buildPlan(wsId, { filmingMinutes: 40 });
    expect(getStatus(wsId, "plan").rejected).toBeNull();
  });

  it("editing the concept selection revokes concepts approval and blocks finalising the old plan", async () => {
    const { concepts } = await upToConcepts();
    const r = await buildPlan(wsId);
    approveRevision(wsId, "plan", r.revision.number, HUMAN);
    const keep = concepts.concepts.filter((c) => c.selected).slice(1).map((c) => c.id);
    setConceptSelection(wsId, keep, getStatus(wsId, "concepts").current);
    expect(getStatus(wsId, "concepts").state).toBe("draft");
    expect(finalisationCheck(wsId).ok).toBe(false);
  });
});

describe("The Creative Edit", () => {
  it("passed concepts can never enter the production plan; the plan still needs human approval", async () => {
    const { concepts } = await upToConcepts();
    const all = concepts.concepts.map((c) => c.id);
    const keep = all.filter((_, i) => i % 2 === 0); // founder keeps every other idea, passes the rest
    const passed = new Set(all.filter((id) => !keep.includes(id)));
    setConceptSelection(wsId, keep, getStatus(wsId, "concepts").current, "The Creative Edit: kept 5, passed 5");
    const rev = getRevision<Concepts>(wsId, "concepts")!;
    expect(rev.author).toBe("human");
    expect(rev.note).toMatch(/Creative Edit/);
    expect(rev.content.concepts.filter((c) => c.selected).map((c) => c.id).sort()).toEqual([...keep].sort());
    approveRevision(wsId, "concepts", rev.number, HUMAN);
    const r = await buildPlan(wsId, { filmingMinutes: 1000, editingMinutes: 1000, maxPosts: 50 });
    const planned = r.revision.content.items.map((i) => i.conceptId);
    expect(planned.length).toBeGreaterThan(0);
    for (const id of planned) expect(passed.has(id)).toBe(false);
    for (const s of r.revision.content.sessions) for (const id of s.usedBy) expect(passed.has(id)).toBe(false);
    expect(getStatus(wsId, "plan").state).toBe("draft"); // not approved until the founder approves it
    expect(finalisationCheck(wsId).ok).toBe(false);
  });

  it("refuses an empty keep list and ignores unknown ids", async () => {
    await upToConcepts();
    expect(() => setConceptSelection(wsId, [], getStatus(wsId, "concepts").current)).toThrow(/at least one/);
    expect(() => setConceptSelection(wsId, ["cpt_not_real"], getStatus(wsId, "concepts").current)).toThrow(/at least one/);
  });
});

describe("targeted invalidation and impact", () => {
  it("retracting a research source revokes only documents that rely on it", async () => {
    await upToConcepts();
    const r = await buildPlan(wsId);
    approveRevision(wsId, "plan", r.revision.number, HUMAN);
    const im = impactOf(wsId, "ev:RS-01");
    expect(im.docs.map((d) => d.kind)).toContain("audience");
    expect(im.unaffected).toContain("brand");
    retractEvidence(wsId, "RS-01");
    expect(getStatus(wsId, "brand").state).toBe("approved"); // brand never cited RS-01
    expect(getStatus(wsId, "audience").state).toBe("draft");
    expect(getStatus(wsId, "audience").stale.some((s) => s.key === "ev:RS-01" && s.change === "removed")).toBe(true);
    expect(getStatus(wsId, "audience").revoked?.reason).toMatch(/RS-01/);
    expect(finalisationCheck(wsId).ok).toBe(false);
  });

  it("a stale revision cannot be approved; a new revision snapshots current facts and can", async () => {
    await upToConcepts();
    const ob = commitRevision({ wsId, kind: "onboarding", content: { ...DEMO_ONBOARDING, company: { ...DEMO_ONBOARDING.company, product: "Now mobile only." } }, author: "human" });
    approveRevision(wsId, "onboarding", ob.number, HUMAN);
    const brand = getStatus(wsId, "brand");
    expect(brand.state).toBe("draft");
    expect(() => approveRevision(wsId, "brand", brand.current, HUMAN)).toThrow(/changed after it was made/);
    const again = commitRevision({ wsId, kind: "brand", content: getRevision(wsId, "brand")!.content, author: "human", note: "Reviewed against new product text" });
    expect(getStatus(wsId, "brand").stale).toEqual([]);
    expect(approveRevision(wsId, "brand", again.number, HUMAN).idempotent).toBe(false);
  });

  it("an onboarding change to an uncited field keeps every downstream approval", async () => {
    await upToConcepts();
    const before = ["brand", "audience", "story", "concepts"].map((k) => getStatus(wsId, k as "brand").state);
    const ob = commitRevision({ wsId, kind: "onboarding", content: { ...DEMO_ONBOARDING, constraints: ["No faces on camera"] }, author: "human" });
    approveRevision(wsId, "onboarding", ob.number, HUMAN);
    expect(["brand", "audience", "story", "concepts"].map((k) => getStatus(wsId, k as "brand").state)).toEqual(before);
    expect(getRevision<Plan>(wsId, "plan")).toBeNull();
  });
});
