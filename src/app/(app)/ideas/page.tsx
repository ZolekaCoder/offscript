import { CreativeLab } from "@/components/CreativeLab";
import { getRevision, getStatus } from "@/core/repo";
import type { Concepts, Onboarding, Story } from "@/core/schemas";
import { docState, itemsState, providerStatus } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata = { title: "Creative Lab · Offscript" };

export default async function CreativePage() {
  const s = await docState<Concepts>("concepts");
  const ob = getRevision<Onboarding>(s.ws.id, "onboarding");
  const story = getRevision<Story>(s.ws.id, "story");
  const provider = await providerStatus();
  return (
    <CreativeLab
      status={s.status}
      revision={s.revision}
      history={s.history}
      approvals={s.approvals}
      provider={provider}
      onboardingConfirmed={!!ob}
      companyName={ob?.content.company.name ?? s.ws.name}
      synthetic={ob?.content.synthetic ?? s.ws.synthetic}
      items={itemsState(s.ws.id)}
      chapters={story?.content.chapters ?? []}
      ready={getStatus(s.ws.id, "story").state === "approved"}
    />
  );
}
