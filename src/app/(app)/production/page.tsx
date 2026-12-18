import { PlanStudio } from "@/components/PlanStudio";
import { getRevision, getStatus } from "@/core/repo";
import type { Concepts, Onboarding, Plan } from "@/core/schemas";
import { docState, finalState, providerStatus } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata = { title: "Production plan · Offscript" };

export default async function PlanPage() {
  const s = await docState<Plan>("plan");
  const ob = getRevision<Onboarding>(s.ws.id, "onboarding");
  const provider = await providerStatus();
  return (
    <PlanStudio
      status={s.status}
      revision={s.revision}
      history={s.history}
      approvals={s.approvals}
      provider={provider}
      onboardingConfirmed={!!ob}
      companyName={ob?.content.company.name ?? s.ws.name}
      synthetic={ob?.content.synthetic ?? s.ws.synthetic}
      concepts={getRevision<Concepts>(s.ws.id, "concepts")?.content ?? null}
      ready={getStatus(s.ws.id, "concepts").state === "approved"}
      finals={finalState(s.ws.id)}
      defaults={{ filming: ob?.content.timeBudget.filmingMinutesPerWeek ?? 60, editing: ob?.content.timeBudget.editingMinutesPerWeek ?? 60 }}
    />
  );
}
