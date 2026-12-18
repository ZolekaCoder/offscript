import { AudienceStudio } from "@/components/AudienceStudio";
import { getRevision } from "@/core/repo";
import type { Audience, Onboarding } from "@/core/schemas";
import { docState, providerStatus } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audience Lab · Offscript" };

export default async function AudiencePage() {
  const s = await docState<Audience>("audience");
  const ob = getRevision<Onboarding>(s.ws.id, "onboarding");
  const provider = await providerStatus();
  return (
    <AudienceStudio
      status={s.status}
      revision={s.revision}
      evidence={s.evidence}
      history={s.history}
      approvals={s.approvals}
      provider={provider}
      onboardingConfirmed={!!ob}
      companyName={ob?.content.company.name ?? s.ws.name}
      synthetic={ob?.content.synthetic ?? s.ws.synthetic}
      budget={null}
      brandExists={!!getRevision(s.ws.id, "brand")}
    />
  );
}
