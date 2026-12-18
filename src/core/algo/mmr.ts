import { cosine } from "./vectors";

export interface MMRCandidate { id: string; vec: number[] }
export interface MMRResult {
  id: string;
  relevance: number;
  redundancy: number;
  mmr: number;
  rank: number | null;
  mostSimilarTo: string | null;
}

/**
 * Maximal Marginal Relevance (Carbonell & Goldstein, 1998), iterative:
 *   argmax_c  λ·sim(c, query) − (1−λ)·max_{s ∈ selected ∪ history} sim(c, s)
 * Redundancy is recomputed against the growing selected set after every pick.
 * Scores are selection heuristics, not predictions of performance.
 */
export function mmrSelect(query: number[], candidates: MMRCandidate[], k: number, lambda = 0.7, history: MMRCandidate[] = []): MMRResult[] {
  const rel = new Map(candidates.map((c) => [c.id, cosine(c.vec, query)]));
  const selected: MMRCandidate[] = [];
  const results = new Map<string, MMRResult>();
  const remaining = [...candidates];
  const redundancyOf = (c: MMRCandidate) => {
    let max = 0, who: string | null = null;
    for (const s of [...selected, ...history]) {
      const sim = cosine(c.vec, s.vec);
      if (sim > max) { max = sim; who = s.id; }
    }
    return { max, who };
  };
  while (selected.length < k && remaining.length) {
    let bestIdx = -1, bestScore = -Infinity;
    remaining.forEach((c, i) => {
      const r = redundancyOf(c);
      const score = lambda * rel.get(c.id)! - (1 - lambda) * r.max;
      if (score > bestScore || (score === bestScore && c.id < remaining[bestIdx].id)) { bestScore = score; bestIdx = i; }
    });
    const pick = remaining.splice(bestIdx, 1)[0];
    const r = redundancyOf(pick);
    results.set(pick.id, { id: pick.id, relevance: rel.get(pick.id)!, redundancy: r.max, mmr: bestScore, rank: selected.length + 1, mostSimilarTo: r.who });
    selected.push(pick);
  }
  for (const c of remaining) {
    const r = redundancyOf(c);
    results.set(c.id, { id: c.id, relevance: rel.get(c.id)!, redundancy: r.max, mmr: lambda * rel.get(c.id)! - (1 - lambda) * r.max, rank: null, mostSimilarTo: r.who });
  }
  return candidates.map((c) => results.get(c.id)!);
}
