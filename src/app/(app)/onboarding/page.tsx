import { OnboardingStudio } from "@/components/OnboardingStudio";
import type { Onboarding } from "@/core/schemas";
import { docState } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata = { title: "Onboarding · Offscript" };

export default async function OnboardingPage() {
  const s = await docState<Onboarding>("onboarding");
  return (
    <OnboardingStudio
      status={s.status}
      current={s.revision?.content ?? null}
      draft={(s.draft?.draft as Partial<Onboarding> | undefined) ?? null}
      draftUpdatedAt={s.draft?.updatedAt ?? null}
      evidenceCount={s.evidence.filter((e) => !e.superseded).length}
    />
  );
}
