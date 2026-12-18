import { Rail } from "@/components/Rail";
import { providerStatus, shellState } from "@/lib/state";

export const dynamic = "force-dynamic";

/** The founder journey: one open project, its steps down the side. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { ws, statuses } = await shellState();
  const provider = await providerStatus();
  return (
    <div className="shell">
      <Rail workspace={ws} statuses={statuses} provider={{ ok: provider.ok, detail: provider.detail }} />
      {children}
    </div>
  );
}
