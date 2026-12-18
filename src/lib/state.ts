import "server-only";
import { redirect } from "next/navigation";
import {
  getDraft,
  getProvider,
  getRevision,
  getStatus,
  listApprovals,
  listEvidence,
  listRevisions,
  type DocKind,
} from "@/core";
import { currentItems, getFinalPlans, usageTotals, ALL_KINDS } from "@/core/repo";
import { buildGraph } from "@/core/algo/graph";
import { currentProject } from "./project";

/** The open project, or back to Home to pick or create one. */
export async function projectOrHome() {
  const ws = await currentProject();
  if (!ws) redirect("/");
  return ws;
}

export async function providerStatus() {
  try {
    const p = getProvider();
    const h = await p.health();
    return { provider: p.name, model: p.model, verified: !!p.verified, licence: p.verified?.licence ?? null, ok: h.ok && !!p.verified, detail: p.verified ? h.detail : `${p.model} is not in the verified free registry` };
  } catch (e) {
    return { provider: "unknown", model: "unknown", verified: false, licence: null, ok: false, detail: (e as Error).message };
  }
}

export async function shellState() {
  const ws = await projectOrHome();
  const statuses = Object.fromEntries(ALL_KINDS.map((k) => [k, getStatus(ws.id, k)])) as Record<DocKind, ReturnType<typeof getStatus>>;
  return { ws, statuses, usage: usageTotals() };
}

export async function docState<T>(kind: DocKind) {
  const ws = await projectOrHome();
  return {
    ws,
    status: getStatus(ws.id, kind),
    revision: getRevision<T>(ws.id, kind),
    history: listRevisions(ws.id, kind).map((r) => ({ number: r.number, author: r.author, note: r.note, created_at: r.created_at, basedOn: r.basedOn })),
    approvals: listApprovals(ws.id, kind),
    evidence: listEvidence(ws.id, true),
    draft: kind === "onboarding" ? getDraft(ws.id, "onboarding") : null,
  };
}

export type ItemView = { key: string; type: string; label: string; text: string; basis?: string };

/** Serializable knowledge-graph view for the client (nodes + typed edges). */
export function graphState(wsId: string) {
  const g = buildGraph(wsId);
  const nodes: ItemView[] = [...g.nodes.values()].map((n) => ({ key: n.key, type: n.type, label: n.label, text: n.text, basis: n.basis }));
  return { nodes, edges: g.edges };
}

export function itemsState(wsId: string): ItemView[] {
  return [...currentItems(wsId).values()].map((i) => ({ key: i.key, type: i.type, label: i.label, text: i.text, basis: i.basis }));
}

export function finalState(wsId: string) {
  return getFinalPlans(wsId).map((f) => ({ id: f.id, plan_revision: f.plan_revision, finalised_by: f.finalised_by, created_at: f.created_at }));
}
