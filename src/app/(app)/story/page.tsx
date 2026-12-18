import { StoryStudio, type Retrieval } from "@/components/StoryStudio";
import { getRevision, getStatus } from "@/core/repo";
import type { Onboarding, Story } from "@/core/schemas";
import { docState, graphState, itemsState, providerStatus } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata = { title: "Story Studio · Offscript" };

export default async function StoryPage() {
  const s = await docState<Story>("story");
  const ob = getRevision<Onboarding>(s.ws.id, "onboarding");
  const provider = await providerStatus();
  const ready = ["onboarding", "brand", "audience"].every((k) => getStatus(s.ws.id, k as "brand").state === "approved");
  return (
    <StoryStudio
      status={s.status}
      revision={s.revision}
      history={s.history}
      approvals={s.approvals}
      provider={provider}
      onboardingConfirmed={!!ob}
      companyName={ob?.content.company.name ?? s.ws.name}
      synthetic={ob?.content.synthetic ?? s.ws.synthetic}
      items={itemsState(s.ws.id)}
      graph={graphState(s.ws.id)}
      retrieval={((s.revision?.meta.retrieval as Retrieval[] | undefined) ?? [])}
      ready={ready}
    />
  );
}
