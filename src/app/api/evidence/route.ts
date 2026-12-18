import {EvidenceInputSchema, OffscriptError, addEvidence } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle } from "@/lib/http";

export async function POST(req: Request) {
  return handle(async () => {
    const ws = (await requireProject());
    const parsed = EvidenceInputSchema.safeParse(await body(req));
    if (!parsed.success) throw new OffscriptError("validation", parsed.error.issues[0]?.message ?? "Invalid note");
    return addEvidence(ws.id, parsed.data);
  });
}
