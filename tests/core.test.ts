import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/core/db";
import { setProviderForTests, type Provider } from "@/core/ai/provider";
import { findVerified } from "@/core/ai/registry";
import { draftAudience, draftBrandDNA } from "@/core/ai/agent";
import {
  OffscriptError,
  addEvidence,
  approveRevision,
  commitRevision,
  ensureWorkspace,
  getRevision,
  getStatus,
  listEvidence,
  listRuns,
  relationshipsForRevision,
  verifyClaim,
} from "@/core/repo";
import { DEMO_EVIDENCE, DEMO_ONBOARDING } from "@/core/demo";
import type { Brand } from "@/core/schemas";

/** TEST DOUBLE — not a runtime provider. Returns scripted outputs so tests run offline. */
function fakeProvider(outputs: string[], opts: { verified?: boolean; fail?: boolean } = {}): Provider & { calls: number } {
  return {
    name: "test-double",
    model: "qwen2.5:7b",
    verified: opts.verified === false ? undefined : findVerified("ollama", "qwen2.5:7b"),
    calls: 0,
    async health() { return { ok: true, detail: "test double" }; },
    async chat() {
      this.calls++;
      if (opts.fail) throw new OffscriptError("provider_unavailable", "Ollama is not reachable (simulated)");
      const text = outputs[Math.min(this.calls - 1, outputs.length - 1)];
      return { text, promptTokens: 100, completionTokens: 50, tokenSource: "actual" as const };
    },
  };
}

const brandOut = (codes: { founder: string; research: string }) => JSON.stringify({
  mission: [{ text: "Help students plan the week before it plans them.", evidence: [codes.founder] }],
  positioning: [{ text: "Saves around five hours a week.", evidence: [] }],
  voice: [{ text: "Direct and a little dry.", evidence: ["NOPE-99"] }],
  features: [{ text: "Extracts deadlines from syllabi.", evidence: [codes.founder] }],
  benefits: [{ text: "Fewer missed deadlines.", evidence: [codes.research] }],
  founder_story: [{ text: "Started after three deadlines landed on one Friday.", evidence: [codes.founder] }],
  unknowns: ["How many active beta users are there?"],
});

let dir: string;
let wsId: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "offscript-test-"));
  process.env.OFFSCRIPT_DB = path.join(dir, "t.db");
  resetDbForTests();
  wsId = ensureWorkspace("Test", true).id;
});
afterEach(() => {
  setProviderForTests(null);
  resetDbForTests();
  fs.rmSync(dir, { recursive: true, force: true });
});

function confirmOnboarding() {
  const rev = commitRevision({ wsId, kind: "onboarding", content: DEMO_ONBOARDING, author: "human" });
  approveRevision(wsId, "onboarding", rev.number, { type: "human", name: "Founder" });
  return rev;
}

describe("persistence and onboarding", () => {
  it("rejects invalid onboarding and keeps state unchanged", () => {
    expect(() => commitRevision({ wsId, kind: "onboarding", content: { company: {} }, author: "human" })).toThrow(OffscriptError);
    expect(getStatus(wsId, "onboarding").current).toBe(0);
  });

  it("confirmed onboarding becomes versioned founder evidence and old evidence is superseded", () => {
    confirmOnboarding();
    expect(listEvidence(wsId).some((e) => e.code === "ONB1-PRODUCT")).toBe(true);
    const r2 = commitRevision({ wsId, kind: "onboarding", content: { ...DEMO_ONBOARDING, objectives: ["One goal"] }, author: "human" });
    const live = listEvidence(wsId);
    expect(live.some((e) => e.code.startsWith("ONB1-"))).toBe(false);
    expect(live.some((e) => e.code === `ONB${r2.number}-PRODUCT`)).toBe(true);
  });
});

describe("approval invariants", () => {
  it("agent cannot approve; stale revision cannot be approved; edits revoke approval", () => {
    const rev = commitRevision({ wsId, kind: "onboarding", content: DEMO_ONBOARDING, author: "human" });
    expect(() => approveRevision(wsId, "onboarding", rev.number, { type: "agent", name: "offscript" })).toThrow(/Only a human/);
    approveRevision(wsId, "onboarding", rev.number, { type: "human", name: "Founder" });
    expect(getStatus(wsId, "onboarding").state).toBe("approved");

    commitRevision({ wsId, kind: "onboarding", content: { ...DEMO_ONBOARDING, objectives: ["Changed"] }, author: "human" });
    const s = getStatus(wsId, "onboarding");
    expect(s.state).toBe("draft");
    expect(s.revoked?.revision).toBe(1);
    expect(() => approveRevision(wsId, "onboarding", 1, { type: "human", name: "Founder" })).toThrow(/out of date/);
  });

  it("duplicate approval is idempotent", () => {
    const rev = confirmOnboarding();
    const again = approveRevision(wsId, "onboarding", rev.number, { type: "human", name: "Founder" });
    expect(again.idempotent).toBe(true);
  });

  it("optimistic concurrency rejects saves based on an old revision", () => {
    confirmOnboarding();
    expect(() => commitRevision({ wsId, kind: "onboarding", content: DEMO_ONBOARDING, author: "human", expectedCurrent: 0 })).toThrow(/now current/);
  });
});

describe("claim verification", () => {
  it("derives basis from real evidence and strips unknown codes", () => {
    confirmOnboarding();
    const rs = addEvidence(wsId, DEMO_EVIDENCE[0]);
    const ev = new Map(listEvidence(wsId).map((e) => [e.code, e]));
    expect(verifyClaim({ id: "c", text: "x", basis: "research", evidence: ["FAKE"] }, ev)).toMatchObject({ basis: "hypothesis", evidence: [] });
    expect(verifyClaim({ id: "c", text: "x", basis: "research", evidence: ["ONB1-PRODUCT"] }, ev).basis).toBe("founder");
    expect(verifyClaim({ id: "c", text: "x", basis: "research", evidence: [rs.code] }, ev).basis).toBe("research");
    // a human may downgrade but never upgrade
    expect(verifyClaim({ id: "c", text: "x", basis: "hypothesis", evidence: [rs.code] }, ev).basis).toBe("hypothesis");
  });
});

describe("agent tools (with labelled test double)", () => {
  it("refuses to draft before onboarding is confirmed", async () => {
    setProviderForTests(fakeProvider(["{}"]));
    await expect(draftBrandDNA(wsId)).rejects.toThrow(/Confirm onboarding/);
  });

  it("drafts Brand DNA, verifies citations, records relationships and logs usage", async () => {
    confirmOnboarding();
    const rs = addEvidence(wsId, DEMO_EVIDENCE[0]);
    const p = fakeProvider([brandOut({ founder: "ONB1-PRODUCT", research: rs.code })]);
    setProviderForTests(p);
    const r = await draftBrandDNA(wsId);
    const b = r.revision.content as Brand;
    expect(b.sections.mission[0].basis).toBe("founder");
    expect(b.sections.benefits[0].basis).toBe("research");
    expect(b.sections.positioning[0].basis).toBe("hypothesis");
    expect(b.sections.voice[0]).toMatchObject({ basis: "hypothesis", evidence: [] });
    expect(r.revision.basedOn).toEqual({ onboarding: 1 });
    const rels = relationshipsForRevision(r.revision.id);
    expect(rels.some((x) => x.rel === "SUPPORTS" && x.from_id === rs.code)).toBe(true);
    const run = listRuns(1)[0];
    expect(run).toMatchObject({ status: "ok", attempts: 1, prompt_tokens: 100, completion_tokens: 50, token_source: "actual", model: "qwen2.5:7b" });
    expect(getStatus(wsId, "brand").state).toBe("draft");
  });

  it("retries once on malformed output, then preserves the previous revision", async () => {
    confirmOnboarding();
    setProviderForTests(fakeProvider([brandOut({ founder: "ONB1-PRODUCT", research: "ONB1-PRODUCT" })]));
    await draftBrandDNA(wsId);
    const bad = fakeProvider(["not json", '{"mission": []}']);
    setProviderForTests(bad);
    await expect(draftBrandDNA(wsId)).rejects.toThrow(/invalid output twice/);
    expect(bad.calls).toBe(2);
    expect(getStatus(wsId, "brand").current).toBe(1);
    expect(listRuns(1)[0]).toMatchObject({ status: "invalid_output", attempts: 2 });
  });

  it("recovers when the second attempt is valid", async () => {
    confirmOnboarding();
    setProviderForTests(fakeProvider(["{oops", brandOut({ founder: "ONB1-PRODUCT", research: "ONB1-PRODUCT" })]));
    const r = await draftBrandDNA(wsId);
    expect(r.run.attempts).toBe(2);
  });

  it("fails closed when the provider is unavailable or unverified, with no fallback", async () => {
    confirmOnboarding();
    setProviderForTests(fakeProvider([], { fail: true }));
    await expect(draftBrandDNA(wsId)).rejects.toThrow(/not reachable/);
    expect(listRuns(1)[0].status).toBe("error");
    const unverified = fakeProvider(["{}"], { verified: false });
    setProviderForTests(unverified);
    await expect(draftBrandDNA(wsId)).rejects.toThrow(/verified free/);
    expect(unverified.calls).toBe(0);
    expect(listRuns(1)[0].status).toBe("blocked");
    expect(getRevision(wsId, "brand")).toBeNull();
  });

  it("targeted invalidation: only changes to cited items make a draft stale", async () => {
    confirmOnboarding();
    setProviderForTests(fakeProvider([brandOut({ founder: "ONB1-PRODUCT", research: "ONB1-PRODUCT" })]));
    await draftBrandDNA(wsId);
    approveRevision(wsId, "brand", 1, { type: "human", name: "Founder" });
    // Objectives are not cited by the draft → unaffected, approval kept.
    commitRevision({ wsId, kind: "onboarding", content: { ...DEMO_ONBOARDING, objectives: ["New"] }, author: "human" });
    expect(getStatus(wsId, "brand").stale).toEqual([]);
    expect(getStatus(wsId, "brand").state).toBe("approved");
    // The product description is cited → stale, and the approval is revoked.
    commitRevision({ wsId, kind: "onboarding", content: { ...DEMO_ONBOARDING, objectives: ["New"], company: { ...DEMO_ONBOARDING.company, product: "Now a mobile app only." } }, author: "human" });
    const s = getStatus(wsId, "brand");
    expect(s.stale.map((x) => x.key)).toContain("ev:ONB-PRODUCT");
    expect(s.state).toBe("draft");
    expect(s.revoked?.reason).toMatch(/Onboarding r3 changed/);
  });

  it("drafts audience segments with hypotheses distinguished from research", async () => {
    confirmOnboarding();
    const rs = addEvidence(wsId, DEMO_EVIDENCE[1]);
    const claim = (t: string, e: string[] = []) => ({ text: t, evidence: e });
    setProviderForTests(fakeProvider([JSON.stringify({ segments: [{
      name: "Working students", summary: "Students with jobs.",
      jobs: [claim("Plan around shifts", [rs.code])], problems: [claim("Evenings are gone", [rs.code])],
      motivations: [claim("Keep grades up")], objections: [claim("Templates take upkeep", [rs.code])],
      outcomes: [claim("No surprise clashes")], connections: [claim("Collision warning addresses clashes", ["ONB1-PRODUCT"])],
    }] })]));
    const r = await draftAudience(wsId);
    const seg = (r.revision.content as { segments: { fields: Record<string, { basis: string }[]> }[] }).segments[0];
    expect(seg.fields.problems[0].basis).toBe("research");
    expect(seg.fields.motivations[0].basis).toBe("hypothesis");
    expect(seg.fields.connections[0].basis).toBe("founder");
    expect(relationshipsForRevision(r.revision.id).some((x) => x.rel === "EXPERIENCES")).toBe(true);
  });
});
