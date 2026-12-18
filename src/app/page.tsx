import { getStatus, listWorkspaces } from "@/core/repo";
import { Home } from "@/components/Home";
import { currentProject } from "@/lib/project";

export const dynamic = "force-dynamic";

/** Home: what Offscript is, two real ways in, and the founder's projects. Never auto-opens a project. */
export default async function HomePage() {
  const cur = await currentProject();
  const projects = listWorkspaces().map((w) => {
    const s = (k: Parameters<typeof getStatus>[1]) => getStatus(w.id, k).state;
    const step =
      s("plan") === "approved" ? "Plan approved" :
      s("plan") !== "empty" ? "Production" :
      s("concepts") !== "empty" ? "Content ideas" :
      s("story") !== "empty" ? "Story Studio" :
      s("audience") !== "empty" ? "My audience" :
      s("brand") !== "empty" ? "My business" :
      s("onboarding") === "approved" ? "Answers saved" : "Answering questions";
    return { id: w.id, name: w.name, synthetic: w.synthetic, created_at: w.created_at, step, current: cur?.id === w.id };
  });
  return <Home projects={projects} />;
}
