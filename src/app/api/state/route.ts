import { handle } from "@/lib/http";
import { providerStatus, shellState } from "@/lib/state";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => ({ ...(await shellState()), provider: await providerStatus() }));
}
