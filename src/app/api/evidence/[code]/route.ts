import {retractEvidence } from "@/core";
import { requireProject } from "@/lib/project";
import { handle } from "@/lib/http";

/** Retract a source (e.g. a quote turned out to be wrong). Dependent approvals are revoked; others are kept. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => retractEvidence((await requireProject()).id, decodeURIComponent((await params).code)));
}
