import { currentItems, getRevision, type ItemInfo } from "../repo";
import type { Onboarding } from "../schemas";

/* Typed knowledge graph assembled from the workspace's current revisions (relational adjacency, no graph server). */

export interface GraphNode { key: string; type: ItemInfo["type"]; label: string; text: string; basis?: ItemInfo["basis"] }
export interface GraphEdge { from: string; rel: string; to: string }
export interface Graph { nodes: Map<string, GraphNode>; edges: GraphEdge[]; adj: Map<string, string[]> }

const REL: Record<string, string> = {
  "claim>evidence": "SUPPORTED_BY",
  "segment>claim": "HAS",
  "chapter>claim": "USES",
  "chapter>evidence": "USES",
  "chapter>segment": "USES",
  "concept>chapter": "BELONGS_TO",
  "concept>task": "REQUIRES",
  "concept>claim": "USES",
  "concept>evidence": "USES",
};

export function buildGraph(wsId: string): Graph {
  const items = currentItems(wsId);
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const ob = getRevision<Onboarding>(wsId, "onboarding");
  if (ob) {
    const c = ob.content;
    nodes.set("company", { key: "company", type: "company", label: c.company.name, text: `${c.company.oneLiner} ${c.company.product}` });
    c.objectives.forEach((o, i) => {
      const k = `obj:${i + 1}`;
      nodes.set(k, { key: k, type: "objective", label: `Objective ${i + 1}`, text: o });
      edges.push({ from: "company", rel: "PURSUES", to: k });
    });
  }
  for (const it of items.values()) nodes.set(it.key, { key: it.key, type: it.type, label: it.label, text: it.text, basis: it.basis });
  for (const it of items.values()) {
    for (const r of it.rests) {
      const target = nodes.get(r);
      if (!target) continue;
      edges.push({ from: it.key, rel: REL[`${it.type}>${target.type}`] ?? "RELATES_TO", to: r });
    }
    if (it.type === "evidence" && it.key.startsWith("ev:ONB-") && nodes.has("company")) edges.push({ from: "company", rel: "DESCRIBED_BY", to: it.key });
  }
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    adj.set(e.from, [...(adj.get(e.from) ?? []), e.to]);
    adj.set(e.to, [...(adj.get(e.to) ?? []), e.from]);
  }
  return { nodes, edges, adj };
}

/* ---------------- lexical seed retrieval (BM25) ---------------- */

const STOP = new Set("a an the and or of to in for on with by is are was were be been it its this that as at from how what why who their they them we our you your not no".split(" "));
export function tokenize(s: string): string[] {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t));
}

export function bm25(query: string, docs: { key: string; text: string }[], k1 = 1.2, b = 0.75): Map<string, number> {
  const q = [...new Set(tokenize(query))];
  const toks = docs.map((d) => tokenize(d.text));
  const avg = toks.reduce((s, t) => s + t.length, 0) / Math.max(1, toks.length);
  const df = new Map<string, number>();
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  const N = docs.length;
  const out = new Map<string, number>();
  docs.forEach((d, i) => {
    const tf = new Map<string, number>();
    for (const w of toks[i]) tf.set(w, (tf.get(w) ?? 0) + 1);
    let score = 0;
    for (const w of q) {
      const f = tf.get(w);
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks[i].length) / avg)));
    }
    if (score > 0) out.set(d.key, score);
  });
  return out;
}

export interface Retrieved { key: string; score: number; hop: number; via: string | null }

/**
 * GraphRAG retrieval: BM25 seeds → bounded multi-hop expansion → rank → dedupe.
 * Scores decay by `decay` per hop; the result is capped at `budget` nodes.
 */
export function retrieve(graph: Graph, query: string, opts: { seeds?: number; hops?: number; budget?: number; decay?: number; types?: ItemInfo["type"][] } = {}): Retrieved[] {
  const { seeds = 4, hops = 2, budget = 12, decay = 0.55, types } = opts;
  // Downstream content (chapters, concepts, tasks) is never retrieved as story evidence.
  const pool = [...graph.nodes.values()].filter((n) => (!types || types.includes(n.type)) && n.type !== "concept" && n.type !== "task" && n.type !== "chapter");
  const scores = bm25(query, pool.map((n) => ({ key: n.key, text: `${n.label} ${n.text}` })));
  const max = Math.max(1e-9, ...scores.values());
  const seedList = [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, seeds);
  const best = new Map<string, Retrieved>();
  const frontier: Retrieved[] = seedList.map(([key, s]) => ({ key, score: s / max, hop: 0, via: null }));
  for (const r of frontier) best.set(r.key, r);
  for (let hop = 1; hop <= hops; hop++) {
    const next: Retrieved[] = [];
    for (const r of frontier) {
      for (const nb of graph.adj.get(r.key) ?? []) {
        const n = graph.nodes.get(nb);
        if (!n || n.type === "concept" || n.type === "task" || n.type === "chapter") continue;
        const own = (scores.get(nb) ?? 0) / max;
        const cand: Retrieved = { key: nb, score: Math.max(r.score * decay, own * 0.5 + r.score * decay * 0.5), hop, via: r.key };
        const prev = best.get(nb);
        if (!prev || cand.score > prev.score) { best.set(nb, cand); next.push(cand); }
      }
    }
    frontier.splice(0, frontier.length, ...next);
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.key.localeCompare(b.key)).slice(0, budget);
}
