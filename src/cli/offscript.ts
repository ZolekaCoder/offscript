#!/usr/bin/env node
/* Offscript CLI. Uses the same core as the web studio (same database, same guards, same approval rules). */
import { createInterface } from "node:readline/promises";
import {
  DEMO_EVIDENCE,
  DEMO_ONBOARDING,
  VERIFIED_MODELS,
  addEvidence,
  approveRevision,
  buildPlan,
  commitRevision,
  draftAudience,
  draftBrandDNA,
  draftConcepts,
  draftStory,
  ensureWorkspace,
  finalisationCheck,
  finalisePlan,
  getProvider,
  getRevision,
  getStatus,
  getWorkspace,
  impactOf,
  listApprovals,
  listRevisions,
  listRuns,
  providerConfig,
  renameWorkspace,
  resetEverything,
  validateWorkspace,
  type DocKind,
} from "../core";
import { ALL_KINDS, currentItems, usageTotals } from "../core/repo";
import type { Plan } from "../core/schemas";

const [cmd = "help", ...rest] = process.argv.slice(2);
const flag = (name: string) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? (rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[i + 1] : "true") : undefined;
};
const HUMAN = { type: "human" as const, name: "Founder (CLI)" };

async function confirm(question: string): Promise<boolean> {
  if (flag("yes")) {
    console.log(`${question} yes (--yes given by the operator)`);
    return true;
  }
  if (!process.stdin.isTTY) {
    console.log(`${question} no (not a terminal; pass --yes to approve as the human operator)`);
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = (await rl.question(`${question} [y/N] `)).trim().toLowerCase();
  rl.close();
  return a === "y" || a === "yes";
}

function statusLines(wsId: string) {
  for (const k of ALL_KINDS) {
    const s = getStatus(wsId, k);
    console.log(`${k.padEnd(11)} ${s.state.padEnd(8)} r${s.current}${s.approved ? ` approved r${s.approved}` : ""}${s.stale.length ? `  STALE: ${s.stale.map((x) => x.label).slice(0, 2).join("; ")}${s.stale.length > 2 ? ` +${s.stale.length - 2}` : ""}` : ""}${s.revoked && s.state !== "approved" ? `  (revoked: ${s.revoked.reason})` : ""}`);
  }
}

async function step(wsId: string, kind: DocKind, label: string, run: () => Promise<{ revision: { number: number }; run?: { prompt_tokens: number | null; completion_tokens: number | null; duration_ms: number } }>) {
  if (getStatus(wsId, kind).state === "approved" && !flag("fresh")) {
    console.log(`• ${label}: r${getStatus(wsId, kind).current} already approved, skipping (use --fresh to redraft)`);
    return true;
  }
  const t = Date.now();
  process.stdout.write(`• ${label}: drafting… `);
  const r = await run();
  console.log(`r${r.revision.number} in ${((Date.now() - t) / 1000).toFixed(0)} s${r.run ? ` · ${r.run.prompt_tokens ?? "?"}+${r.run.completion_tokens ?? "?"} tokens` : ""}`);
  if (!(await confirm(`  Approve ${label} r${r.revision.number}?`))) {
    console.log(`  Stopped: ${label} r${r.revision.number} is waiting for your review in the web studio.`);
    return false;
  }
  approveRevision(wsId, kind, r.revision.number, HUMAN);
  return true;
}

async function main() {
  switch (cmd) {
    case "doctor": {
      const cfg = providerConfig();
      console.log(`provider  ${cfg.provider}\nmodel     ${cfg.model}\nembedding ${cfg.embedModel}`);
      let p;
      try {
        p = getProvider();
      } catch (e) {
        console.log(`verified  NO: ${(e as Error).message}`);
        process.exitCode = 1;
        return;
      }
      console.log(`verified  ${p.verified ? `yes (${p.verified.licence}; checked ${p.verified.verifiedOn})` : "NO: not in registry, generation is refused"}`);
      console.log(`embedder  ${p.embedVerified ? `yes (${p.embedVerified.licence})` : "NO: concept selection will use the labelled lexical fallback"}`);
      const h = await p.health();
      console.log(`health    ${h.ok ? "ok" : "unavailable"}: ${h.detail}`);
      if (!h.ok || !p.verified) process.exitCode = 1;
      return;
    }
    case "status": {
      const ws = getWorkspace() ?? ensureWorkspace();
      console.log(`workspace ${ws.name}${ws.synthetic ? " (synthetic demo)" : ""}`);
      statusLines(ws.id);
      return;
    }
    case "demo": {
      if (flag("reset")) {
        if (!(await confirm("Reset ALL local Offscript data first?"))) return;
        resetEverything();
      }
      const ws = ensureWorkspace("Cadence (synthetic demo)", true);
      console.log(`Offscript demo on synthetic data (Cadence). Model: ${providerConfig().model}. Every approval below is yours.`);
      if (getStatus(ws.id, "onboarding").current === 0) {
        for (const ev of DEMO_EVIDENCE) addEvidence(ws.id, ev);
        const rev = commitRevision({ wsId: ws.id, kind: "onboarding", content: DEMO_ONBOARDING, author: "human", note: "Synthetic demo input (CLI)" });
        renameWorkspace(ws.id, "Cadence (synthetic demo)");
        if (!(await confirm(`Confirm the synthetic onboarding answers as r${rev.number}?`))) return;
        approveRevision(ws.id, "onboarding", rev.number, HUMAN);
      }
      const steps: [DocKind, string, () => Promise<never>][] = [
        ["brand", "Brand DNA", () => draftBrandDNA(ws.id) as Promise<never>],
        ["audience", "Audience Lab", () => draftAudience(ws.id) as Promise<never>],
        ["story", "Story", () => draftStory(ws.id) as Promise<never>],
        ["concepts", "Creative Lab", () => draftConcepts(ws.id) as Promise<never>],
        ["plan", "Production plan", () => buildPlan(ws.id) as Promise<never>],
      ];
      for (const [k, label, run] of steps) if (!(await step(ws.id, k, label, run))) return;
      const check = finalisationCheck(ws.id);
      if (!check.ok) { console.log(`Not finalisable: ${check.problems.join("; ")}`); process.exitCode = 1; return; }
      const plan = getRevision<Plan>(ws.id, "plan")!;
      if (await confirm(`Finalise plan r${plan.number} (${plan.content.items.length} posts, ${plan.content.totals.filmingMinutes}/${plan.content.budget.filmingMinutes} filming min)?`)) {
        const f = finalisePlan(ws.id, HUMAN, plan.number);
        console.log(`Finalised plan r${plan.number}${f.idempotent ? " (already finalised)" : ""}.`);
      }
      const t = usageTotals();
      console.log(`Usage: ${t.calls} model calls · ${t.prompt_tokens}+${t.completion_tokens} tokens · ${(t.duration_ms / 1000).toFixed(0)} s total (all runs in this database)`);
      return;
    }
    case "plan": {
      const ws = getWorkspace() ?? ensureWorkspace();
      const n = (v?: string) => (v && v !== "true" ? Number(v) : undefined);
      const before = getRevision<Plan>(ws.id, "plan");
      try {
        const r = await buildPlan(ws.id, { filmingMinutes: n(flag("budget") ?? flag("filming")), editingMinutes: n(flag("editing")), weeks: n(flag("weeks")) }, "Replanned from CLI");
        const p = r.revision.content;
        console.log(`Plan r${r.revision.number}: ${p.items.length} posts · filming ${p.totals.filmingMinutes}/${p.budget.filmingMinutes} · editing ${p.totals.editingMinutes}/${p.budget.editingMinutes} · shared saving ${p.totals.sharedSavingMinutes} min · model calls ${r.generated ? 1 : 0}`);
        for (const x of p.excluded.slice(0, 6)) console.log(`  left out ${x.conceptId}: ${x.reason}`);
        console.log("  Needs your approval before it can be finalised.");
      } catch (e) {
        console.log(`Replan failed: ${(e as Error).message}`);
        console.log(before ? `Plan r${before.number} is unchanged.` : "No plan exists yet.");
        process.exitCode = 1;
      }
      return;
    }
    case "impact": {
      const ws = getWorkspace() ?? ensureWorkspace();
      const raw = flag("key") ?? (flag("claim") ? `claim:${flag("claim")}` : flag("source") ? `ev:${flag("source")}` : undefined);
      if (!raw) {
        console.log("offscript impact --claim <id> | --source <RS-01> | --key <node key>\nSome keys:");
        for (const it of [...currentItems(ws.id).values()].slice(0, 12)) console.log(`  ${it.key}  ${it.label}`);
        return;
      }
      const im = impactOf(ws.id, raw);
      if (!im.item) { console.log(`Unknown key ${raw}`); process.exitCode = 1; return; }
      console.log(`${im.item.label}\n${im.affectedItems.length} items rest on it.`);
      for (const d of im.docs) console.log(`  would revoke approval of ${d.kind} r${d.revision} (via ${d.via.length} dependency path${d.via.length > 1 ? "s" : ""})`);
      if (im.unaffected.length) console.log(`  unaffected: ${im.unaffected.join(", ")}`);
      return;
    }
    case "history": {
      const ws = getWorkspace() ?? ensureWorkspace();
      for (const k of (rest[0] && !rest[0].startsWith("--") ? [rest[0] as DocKind] : ALL_KINDS)) {
        const ap = listApprovals(ws.id, k);
        for (const r of listRevisions(ws.id, k)) {
          const a = ap.find((x) => x.revision_number === r.number);
          console.log(`${k.padEnd(10)} r${String(r.number).padEnd(3)} ${r.author.padEnd(5)} ${r.created_at}  ${a ? (a.revoked_at ? `approval revoked: ${a.revoked_reason}` : `approved by ${a.approver}`) : "not approved"}  ${r.note}`);
        }
      }
      return;
    }
    case "validate": {
      const ws = getWorkspace() ?? ensureWorkspace();
      const v = validateWorkspace(ws.id);
      for (const c of v.checks) console.log(`${c.ok ? "ok  " : "FAIL"} ${c.name}${c.detail ? `  (${c.detail})` : ""}`);
      console.log(v.ok ? `All ${v.checks.length} invariants hold.` : "Invariant violations found.");
      if (!v.ok) process.exitCode = 1;
      return;
    }
    case "usage": {
      const t = usageTotals();
      console.log(`runs ${t.runs} · model calls ${t.calls} · ok ${t.ok} · failed ${t.failed} · tokens ${t.prompt_tokens}+${t.completion_tokens} · ${(t.duration_ms / 1000).toFixed(1)} s`);
      for (const r of listRuns(30)) {
        console.log(`${r.created_at}  ${r.tool.padEnd(24)} ${r.model.padEnd(16)} ${r.status.padEnd(14)} calls ${r.attempts}  tokens ${r.prompt_tokens ?? "-"}+${r.completion_tokens ?? "-"} (${r.token_source})  ${r.duration_ms} ms${r.error ? "  " + r.error : ""}`);
      }
      return;
    }
    case "models":
      console.table(VERIFIED_MODELS.map(({ verification: _v, ...m }) => m));
      return;
    default:
      console.log(`offscript <command>
  demo [--yes] [--reset] [--fresh]   run the full pipeline on synthetic data; you approve each step
  status                             state of every step, with targeted staleness
  plan [--budget MIN] [--editing MIN] [--weeks N]   replan deterministically (scripts reused)
  impact --claim ID | --source RS-01 | --key KEY    what a change would invalidate
  history [kind]                     revisions and approvals
  validate                           check stored invariants
  usage | models | doctor`);
  }
}
main().catch((e) => {
  console.error(`error: ${(e as Error).message}`);
  process.exitCode = 1;
});
