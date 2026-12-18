/* Production optimiser: choose concepts under filming/editing budgets where shared capture tasks are counted once. */

export interface OptConcept { id: string; value: number; taskIds: string[]; editMinutes: number }
export interface OptTask { id: string; minutes: number }
export interface OptBudget { filmingMinutes: number; editingMinutes: number; maxPosts: number }
export interface OptResult {
  chosen: string[];
  filmingMinutes: number;
  editingMinutes: number;
  value: number;
  /** Filming minutes saved because tasks were shared between chosen concepts. */
  sharedSavingMinutes: number;
  rejected: { id: string; reason: string }[];
}

export function costOf(chosen: string[], concepts: Map<string, OptConcept>, tasks: Map<string, OptTask>) {
  const unique = new Set<string>();
  let naive = 0, edit = 0, value = 0;
  for (const id of chosen) {
    const c = concepts.get(id)!;
    for (const t of c.taskIds) { unique.add(t); naive += tasks.get(t)?.minutes ?? 0; }
    edit += c.editMinutes;
    value += c.value;
  }
  const filming = [...unique].reduce((s, t) => s + (tasks.get(t)?.minutes ?? 0), 0);
  return { filming, edit, value, saving: naive - filming };
}

/** Deterministic constraint check, independent of how the selection was made. */
export function verifyPlan(chosen: string[], conceptList: OptConcept[], taskList: OptTask[], budget: OptBudget) {
  const concepts = new Map(conceptList.map((c) => [c.id, c]));
  const tasks = new Map(taskList.map((t) => [t.id, t]));
  const problems: string[] = [];
  if (new Set(chosen).size !== chosen.length) problems.push("A concept appears twice");
  for (const id of chosen) if (!concepts.has(id)) problems.push(`Unknown concept ${id}`);
  if (problems.length) return { ok: false, problems, filming: 0, edit: 0, value: 0, saving: 0 };
  const c = costOf(chosen, concepts, tasks);
  if (c.filming > budget.filmingMinutes) problems.push(`Filming ${c.filming} min exceeds the ${budget.filmingMinutes} min budget`);
  if (c.edit > budget.editingMinutes) problems.push(`Editing ${c.edit} min exceeds the ${budget.editingMinutes} min budget`);
  if (chosen.length > budget.maxPosts) problems.push(`${chosen.length} posts exceeds the limit of ${budget.maxPosts}`);
  return { ok: problems.length === 0, problems, ...c };
}

/**
 * Greedy by marginal value per incremental minute (filming for tasks not yet scheduled + editing).
 * Not guaranteed optimal; `exactOptimum` measures the gap on small instances.
 */
export function optimise(conceptList: OptConcept[], taskList: OptTask[], budget: OptBudget): OptResult {
  const concepts = new Map(conceptList.map((c) => [c.id, c]));
  const tasks = new Map(taskList.map((t) => [t.id, t]));
  const chosen: string[] = [];
  const scheduled = new Set<string>();
  let filming = 0, edit = 0;
  const rejected = new Map<string, string>();
  const pool = [...conceptList];
  while (pool.length && chosen.length < budget.maxPosts) {
    let best = -1, bestRatio = -Infinity;
    pool.forEach((c, i) => {
      const incFilm = c.taskIds.filter((t) => !scheduled.has(t)).reduce((s, t) => s + (tasks.get(t)?.minutes ?? 0), 0);
      if (filming + incFilm > budget.filmingMinutes) { rejected.set(c.id, `Needs ${incFilm} more filming minutes; ${budget.filmingMinutes - filming} left`); return; }
      if (edit + c.editMinutes > budget.editingMinutes) { rejected.set(c.id, `Needs ${c.editMinutes} editing minutes; ${budget.editingMinutes - edit} left`); return; }
      const ratio = c.value / Math.max(1, incFilm + c.editMinutes);
      if (ratio > bestRatio || (ratio === bestRatio && c.id < pool[best].id)) { bestRatio = ratio; best = i; }
    });
    if (best < 0) break;
    const pick = pool.splice(best, 1)[0];
    for (const t of pick.taskIds) if (!scheduled.has(t)) { scheduled.add(t); filming += tasks.get(t)?.minutes ?? 0; }
    edit += pick.editMinutes;
    chosen.push(pick.id);
    rejected.delete(pick.id);
  }
  for (const c of pool) if (!rejected.has(c.id)) rejected.set(c.id, chosen.length >= budget.maxPosts ? `Post limit of ${budget.maxPosts} reached` : "Lower value per minute than the chosen concepts");
  const cost = costOf(chosen, concepts, tasks);
  return { chosen, filmingMinutes: cost.filming, editingMinutes: cost.edit, value: cost.value, sharedSavingMinutes: cost.saving, rejected: [...rejected].map(([id, reason]) => ({ id, reason })) };
}

/** Exhaustive search for small instances (≤ 16 concepts): maximum value, ties broken by fewer total minutes. */
export function exactBest(conceptList: OptConcept[], taskList: OptTask[], budget: OptBudget): { ids: string[]; value: number } | null {
  if (conceptList.length > 16) return null;
  let best: { ids: string[]; value: number; minutes: number } = { ids: [], value: 0, minutes: 0 };
  const n = conceptList.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const ids = conceptList.filter((_, i) => mask & (1 << i)).map((c) => c.id);
    const v = verifyPlan(ids, conceptList, taskList, budget);
    if (!v.ok) continue;
    const minutes = v.filming + v.edit;
    if (v.value > best.value || (v.value === best.value && minutes < best.minutes)) best = { ids, value: v.value, minutes };
  }
  return { ids: best.ids, value: best.value };
}

export function exactOptimum(conceptList: OptConcept[], taskList: OptTask[], budget: OptBudget): number | null {
  return exactBest(conceptList, taskList, budget)?.value ?? null;
}

/**
 * Plan selection: exact (exhaustive) for ≤ 16 candidates, otherwise the greedy heuristic.
 * Returns which method was used and what greedy alone would have scored, for transparency.
 */
export function selectPlan(conceptList: OptConcept[], taskList: OptTask[], budget: OptBudget): OptResult & { method: "exact" | "greedy"; greedyValue: number } {
  const greedy = optimise(conceptList, taskList, budget);
  const exact = exactBest(conceptList, taskList, budget);
  if (!exact || exact.value <= greedy.value) return { ...greedy, method: exact ? "exact" : "greedy", greedyValue: greedy.value };
  const concepts = new Map(conceptList.map((c) => [c.id, c]));
  const tasks = new Map(taskList.map((t) => [t.id, t]));
  const cost = costOf(exact.ids, concepts, tasks);
  const chosen = new Set(exact.ids);
  const rejected = conceptList.filter((c) => !chosen.has(c.id)).map((c) => {
    const withIt = verifyPlan([...exact.ids, c.id], conceptList, taskList, budget);
    return { id: c.id, reason: withIt.ok ? "Fits, but a higher-value combination uses the time better" : `Adding it would break the budget: ${withIt.problems[0]}` };
  });
  return { chosen: exact.ids, filmingMinutes: cost.filming, editingMinutes: cost.edit, value: cost.value, sharedSavingMinutes: cost.saving, rejected, method: "exact", greedyValue: greedy.value };
}
