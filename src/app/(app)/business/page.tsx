import { BrandStudio } from "@/components/BrandStudio";
import { getRevision } from "@/core/repo";
import type { Brand, Onboarding } from "@/core/schemas";
import { docState, providerStatus } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata = { title: "Brand DNA · Offscript" };

export default async function BrandPage() {
  const s = await docState<Brand>("brand");
  const ob = getRevision<Onboarding>(s.ws.id, "onboarding");
  const provider = await providerStatus();
  return (
    <BrandStudio
      status={s.status}
      revision={s.revision}
      evidence={s.evidence}
      history={s.history}
      approvals={s.approvals}
      provider={provider}
      onboardingConfirmed={!!ob}
      companyName={ob?.content.company.name ?? s.ws.name}
      synthetic={ob?.content.synthetic ?? s.ws.synthetic}
      budget={ob ? { filming: ob.content.timeBudget.filmingMinutesPerWeek, editing: ob.content.timeBudget.editingMinutesPerWeek } : null}
    />
  );
}
