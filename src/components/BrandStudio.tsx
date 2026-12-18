"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { CircleHelp, Sparkles } from "lucide-react";
import type { DocStatus, Evidence } from "@/core/repo";
import { BRAND_SECTIONS, type Brand, type Claim } from "@/core/schemas";
import { Capacity } from "./Capacity";
import { ClaimEditor, ClaimList, Legend, cleanClaims } from "./claims";
import { Generating, History, Notices, ProviderDown, StatusLine } from "./DocChrome";
import { SourceLog } from "./SourceLog";
import { Toast } from "./Toast";
import { useDoc } from "./useDoc";

export interface DocProps<T> {
  status: DocStatus;
  revision: { number: number; content: T; author: "human" | "ai"; note: string } | null;
  evidence: Evidence[];
  history: { number: number; author: "human" | "ai"; note: string; created_at: string }[];
  approvals: { revision_number: number; approved_at: string; revoked_at: string | null; revoked_reason: string | null; approver: string }[];
  provider: { ok: boolean; detail: string; model: string };
  onboardingConfirmed: boolean;
  companyName: string;
  synthetic: boolean;
  budget: { filming: number; editing: number } | null;
}

export function approvedAt(p: { status: DocProps<unknown>["status"]; approvals: DocProps<unknown>["approvals"] }) {
  const a = p.approvals.find((x) => x.revision_number === p.status.approved && !x.revoked_at);
  return a ? { at: a.approved_at, by: a.approver } : null;
}

function allClaims(b: Brand): Claim[] {
  return BRAND_SECTIONS.flatMap((s) => b.sections[s.key]);
}

export function BrandStudio(p: DocProps<Brand>) {
  const doc = useDoc("brand", p.status);
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<Brand | null>(null);
  const brand = p.revision?.content ?? null;

  const claims = useMemo(() => (brand ? allClaims(brand) : []), [brand]);
  const cited = useMemo(() => new Set(claims.flatMap((c) => c.evidence)), [claims]);
  const counts = useMemo(() => ({
    research: claims.filter((c) => c.basis === "research").length,
    founder: claims.filter((c) => c.basis === "founder").length,
    hypothesis: claims.filter((c) => c.basis === "hypothesis").length,
  }), [claims]);
  const selectedCodes = claims.find((c) => c.id === selected)?.evidence ?? [];

  async function save() {
    if (!edit) return;
    const content: Brand = {
      sections: Object.fromEntries(BRAND_SECTIONS.map((s) => [s.key, cleanClaims(edit.sections[s.key])])) as Brand["sections"],
      unknowns: edit.unknowns.map((u) => u.trim()).filter(Boolean),
    };
    if (await doc.save(content)) setEdit(null);
  }

  return (
    <main className="main">
      <div className="work">
        <StatusLine
          status={p.status}
          approvedAt={approvedAt(p)}
          author={p.revision?.author}
          editing={!!edit}
          busy={doc.busy}
          canGenerate={p.provider.ok && p.onboardingConfirmed}
          onEdit={() => brand && setEdit(structuredClone(brand))}
          onCancel={() => setEdit(null)}
          onSave={save}
          onGenerate={doc.generate}
          onApprove={doc.approve}
        />
        <h1 className="page-title">My business</h1>
        <p className="page-sub">
          {p.companyName}
        </p>
        {!p.provider.ok && <ProviderDown detail={p.provider.detail} />}
        <Notices status={p.status} />

        {doc.busy === "generate" && <Generating what="your business strategy" />}

        {!brand && doc.busy !== "generate" && (
          <div className="empty">
            <h2>No business strategy yet</h2>
            {p.onboardingConfirmed ? (
              <>
                <p>Offscript drafts your mission, positioning, voice, features, benefits and founder story from your confirmed answers and research notes. Each claim cites the sources behind it. You then edit it and approve the exact revision.</p>
                <button className="btn" onClick={doc.generate} disabled={!p.provider.ok}><Sparkles size={16} aria-hidden /> Draft my business strategy</button>
              </>
            ) : (
              <>
                <p>Your strategy is drafted only from your own answers. Answer the questions first.</p>
                <Link className="btn" href="/onboarding">Answer the questions</Link>
              </>
            )}
          </div>
        )}

        {brand && !edit && doc.busy !== "generate" && (
          <div className="log">
            <Legend counts={counts} />
            {BRAND_SECTIONS.map((s) => (
              <section className="row" key={s.key} aria-label={s.label}>
                <h2 className="row-label">{s.label}</h2>
                <ClaimList claims={brand.sections[s.key]} selected={selected} onSelect={setSelected} evidence={p.evidence} />
              </section>
            ))}
            <section className="row" aria-label="Open questions">
              <h2 className="row-label">Open questions</h2>
              {brand.unknowns.length ? (
                <ul className="unknowns">{brand.unknowns.map((u, i) => <li key={i}><CircleHelp size={16} aria-hidden />{u}</li>)}</ul>
              ) : (
                <p className="empty-note">None recorded.</p>
              )}
            </section>
          </div>
        )}

        {edit && (
          <div className="log">
            {BRAND_SECTIONS.map((s) => (
              <section className="row" key={s.key} aria-label={`Edit ${s.label}`}>
                <h2 className="row-label">{s.label}</h2>
                <ClaimEditor label={s.label} claims={edit.sections[s.key]} evidence={p.evidence} onChange={(c) => setEdit({ ...edit, sections: { ...edit.sections, [s.key]: c } })} />
              </section>
            ))}
            <section className="row" aria-label="Edit open questions">
              <h2 className="row-label">Open questions</h2>
              <div>
                <label className="sr-only" htmlFor="unknowns">Open questions, one per line</label>
                <textarea id="unknowns" className="textarea" rows={4} value={edit.unknowns.join("\n")} onChange={(e) => setEdit({ ...edit, unknowns: e.target.value.split("\n") })} />
                <p className="cap-note">One question per line.</p>
              </div>
            </section>
          </div>
        )}

        <History history={p.history} approvals={p.approvals} />
      </div>
      <aside className="aside">
        {p.budget && (
          <section aria-label="Weekly capacity" className="aside-cap">
            <h2>Weekly capacity</h2>
            <Capacity filming={p.budget.filming} editing={p.budget.editing} />
          </section>
        )}
        <SourceLog evidence={p.evidence} cited={cited} selectedCodes={selectedCodes} />
      </aside>
      <Toast msg={doc.toast?.msg ?? null} kind={doc.toast?.kind} onDone={doc.clearToast} />
    </main>
  );
}
