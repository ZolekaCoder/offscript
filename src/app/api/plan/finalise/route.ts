import {finalisationCheck, finalisePlan } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => finalisationCheck((await requireProject()).id));
}

/** The founder finalises exactly the plan revision they reviewed. */
export async function POST(req: Request) {
  return handle(async () => {
    const ws = (await requireProject());
    const b = await body<{ revision: number }>(req);
    return finalisePlan(ws.id, { type: "human", name: "Founder" }, Number(b.revision));
  });
}
