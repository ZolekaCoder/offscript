import {commitRevision, getRevision } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle, kindParam } from "@/lib/http";

/** Human edit: saves a new revision (which revokes any standing approval). */
export async function POST(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  return handle(async () => {
    const kind = kindParam((await params).kind);
    const ws = (await requireProject());
    const b = await body<{ content: unknown; expectedCurrent: number; note?: string }>(req);
    const prev = getRevision(ws.id, kind);
    const rev = commitRevision({
      wsId: ws.id,
      kind,
      content: b.content,
      author: "human",
      note: (b.note ?? "Edited by founder").slice(0, 200),
      basedOn: prev?.basedOn ?? {},
      expectedCurrent: b.expectedCurrent,
    });
    return { revision: rev.number };
  });
}
