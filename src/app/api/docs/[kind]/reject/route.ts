import {rejectRevision } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle, kindParam } from "@/lib/http";

export async function POST(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  return handle(async () => {
    const kind = kindParam((await params).kind);
    const ws = (await requireProject());
    const b = await body<{ revision: number; note: string }>(req);
    return rejectRevision(ws.id, kind, Number(b.revision), String(b.note ?? ""), { type: "human", name: "Founder" });
  });
}
