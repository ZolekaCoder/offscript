import {OffscriptError, buildPlan, draftAudience, draftBrandDNA, draftConcepts, draftStory } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle, kindParam } from "@/lib/http";

export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  return handle(async () => {
    const kind = kindParam((await params).kind);
    const ws = (await requireProject());
    if (kind === "brand") { const r = await draftBrandDNA(ws.id); return { revision: r.revision.number, run: r.run }; }
    if (kind === "audience") { const r = await draftAudience(ws.id); return { revision: r.revision.number, run: r.run }; }
    if (kind === "story") { const r = await draftStory(ws.id); return { revision: r.revision.number, run: r.run }; }
    if (kind === "concepts") {
      const b = req.headers.get("content-length") && req.headers.get("content-length") !== "0" ? await body<{ lambda?: number }>(req) : {};
      const lambda = typeof b.lambda === "number" ? Math.min(1, Math.max(0, b.lambda)) : undefined;
      const r = await draftConcepts(ws.id, { lambda });
      return { revision: r.revision.number, run: r.run };
    }
    if (kind === "plan") {
      const b = req.headers.get("content-length") && req.headers.get("content-length") !== "0" ? await body<{ filmingMinutes?: number; editingMinutes?: number; weeks?: number }>(req) : {};
      const r = await buildPlan(ws.id, sanitizeBudget(b));
      return { revision: r.revision.number, generated: r.generated, run: { prompt_tokens: 0, completion_tokens: 0, duration_ms: 0 } };
    }
    throw new OffscriptError("validation", "Onboarding is written by the founder, not generated");
  });
}

function sanitizeBudget(b: { filmingMinutes?: number; editingMinutes?: number; weeks?: number }) {
  const n = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : undefined);
  return { filmingMinutes: n(b.filmingMinutes, 5000), editingMinutes: n(b.editingMinutes, 5000), weeks: n(b.weeks, 8) || undefined };
}
