import {OnboardingSchema, OffscriptError, approveRevision, commitRevision, getStatus, renameWorkspace, saveDraft } from "@/core";
import { requireProject } from "@/lib/project";
import { body, handle } from "@/lib/http";

/** Autosave a partial draft (no revision, no approval). */
export async function PUT(req: Request) {
  return handle(async () => {
    const ws = (await requireProject());
    const b = await body<{ draft: unknown; baseRevision?: number }>(req);
    // A late autosave from before a confirm must not resurrect a draft over the new revision.
    if (typeof b.baseRevision === "number" && getStatus(ws.id, "onboarding").current > b.baseRevision) {
      throw new OffscriptError("stale_revision", "This draft was started from an older revision; it was not saved.");
    }
    saveDraft(ws.id, "onboarding", b.draft ?? {});
    return { savedAt: new Date().toISOString() };
  });
}

/** Confirm: validate strictly, commit a human revision, and record the founder's approval of exactly it. */
export async function POST(req: Request) {
  return handle(async () => {
    const ws = (await requireProject());
    const b = await body<{ content: unknown; expectedCurrent: number }>(req);
    const parsed = OnboardingSchema.safeParse(b.content);
    if (!parsed.success) {
      throw new OffscriptError("validation", "Some answers need attention", parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
    }
    const rev = commitRevision({ wsId: ws.id, kind: "onboarding", content: parsed.data, author: "human", note: "Founder input", expectedCurrent: b.expectedCurrent });
    approveRevision(ws.id, "onboarding", rev.number, { type: "human", name: "Founder" });
    renameWorkspace(ws.id, parsed.data.company.name + (parsed.data.synthetic ? " (synthetic demo)" : ""));
    return { revision: rev.number };
  });
}
