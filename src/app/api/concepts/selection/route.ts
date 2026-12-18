import {setConceptSelection } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle } from "@/lib/http";

export async function POST(req: Request) {
  return handle(async () => {
    const ws = (await requireProject());
    const b = await body<{ selected: string[]; expectedCurrent: number; note?: string }>(req);
    const r = setConceptSelection(ws.id, Array.isArray(b.selected) ? b.selected.map(String) : [], Number(b.expectedCurrent), typeof b.note === "string" ? b.note.slice(0, 200) : undefined);
    return { revision: r.number };
  });
}
