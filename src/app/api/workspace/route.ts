import { OffscriptError, resetEverything } from "@/core";
import { body, handle } from "@/lib/http";
import { clearProject } from "@/lib/project";

/** Technical settings: wipe every project and record (typed confirmation). Projects are created via /api/projects. */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body<{ action: string; confirm?: string }>(req);
    if (b.action === "reset") {
      if (b.confirm !== "RESET") throw new OffscriptError("validation", "Type RESET to confirm");
      resetEverything();
      await clearProject();
      return { reset: true };
    }
    throw new OffscriptError("validation", "Unknown action");
  });
}
