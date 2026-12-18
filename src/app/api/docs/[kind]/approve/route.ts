import {approveRevision } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle, kindParam } from "@/lib/http";

/** The founder approves one exact revision. Agent tools never reach this path. */
export async function POST(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  return handle(async () => {
    const kind = kindParam((await params).kind);
    const ws = (await requireProject());
    const b = await body<{ revision: number }>(req);
    return approveRevision(ws.id, kind, Number(b.revision), { type: "human", name: "Founder" });
  });
}
