import {
  DEMO_EVIDENCE, DEMO_ONBOARDING, OffscriptError, addEvidence, createWorkspace, deleteWorkspace, getStatus, getWorkspaceById, listEvidence, listWorkspaces, saveDraft,
} from "@/core";
import { body, handle } from "@/lib/http";
import { clearProject, currentProject, selectProject } from "@/lib/project";

/** Projects for the Home page: newest first, with how far each has got. */
export async function GET() {
  return handle(async () => {
    const cur = await currentProject();
    return {
      current: cur?.id ?? null,
      projects: listWorkspaces().map((w) => ({ ...w, onboarding: getStatus(w.id, "onboarding").state, plan: getStatus(w.id, "plan").state })),
    };
  });
}

/**
 * Create a blank project, or open the fictional example project.
 * A blank project has no data at all; the example is only ever created or opened on explicit request.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body<{ action: "create" | "example" | "open"; name?: string; id?: string }>(req);
    if (b.action === "create") {
      const ws = createWorkspace(b.name ?? "Untitled business");
      await selectProject(ws.id);
      return { id: ws.id };
    }
    if (b.action === "open") {
      const ws = b.id ? getWorkspaceById(b.id) : null;
      if (!ws) throw new OffscriptError("not_found", "That project no longer exists.");
      await selectProject(ws.id);
      return { id: ws.id };
    }
    if (b.action === "example") {
      const existing = listWorkspaces().find((w) => w.synthetic);
      const ws = existing ?? createWorkspace("Cadence (example)", true);
      if (!existing) {
        saveDraft(ws.id, "onboarding", DEMO_ONBOARDING);
        for (const ev of DEMO_EVIDENCE) addEvidence(ws.id, ev);
      } else if (getStatus(ws.id, "onboarding").current === 0 && listEvidence(ws.id).length === 0) {
        for (const ev of DEMO_EVIDENCE) addEvidence(ws.id, ev);
      }
      await selectProject(ws.id);
      return { id: ws.id, fresh: !existing };
    }
    throw new OffscriptError("validation", "Unknown action");
  });
}

/** Delete one project (typed confirmation: the project's name). */
export async function DELETE(req: Request) {
  return handle(async () => {
    const b = await body<{ id: string; confirm: string }>(req);
    const ws = getWorkspaceById(b.id);
    if (!ws) throw new OffscriptError("not_found", "That project no longer exists.");
    if (b.confirm.trim() !== ws.name) throw new OffscriptError("validation", `Type the project name (${ws.name}) to delete it.`);
    deleteWorkspace(ws.id);
    if ((await currentProject())?.id === ws.id) await clearProject();
    return { deleted: true };
  });
}
