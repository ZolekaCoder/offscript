import "server-only";
import { cookies } from "next/headers";
import { OffscriptError, getWorkspaceById, type Workspace } from "@/core/repo";

export const PROJECT_COOKIE = "offscript_project";

/** The project the browser is working in (a cookie holding its id; no accounts in this local app). */
export async function currentProject(): Promise<Workspace | null> {
  const id = (await cookies()).get(PROJECT_COOKIE)?.value;
  return id ? getWorkspaceById(id) : null;
}

export async function requireProject(): Promise<Workspace> {
  const ws = await currentProject();
  if (!ws) throw new OffscriptError("precondition", "Open or create a project first.");
  return ws;
}

export async function selectProject(id: string) {
  (await cookies()).set(PROJECT_COOKIE, id, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
}

export async function clearProject() {
  (await cookies()).delete(PROJECT_COOKIE);
}
