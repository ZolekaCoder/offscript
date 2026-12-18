import {impactOf } from "@/core";
import { requireProject } from "@/lib/project";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const key = new URL(req.url).searchParams.get("key") ?? "";
    return impactOf((await requireProject()).id, key);
  });
}
