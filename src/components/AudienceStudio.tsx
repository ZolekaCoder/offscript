"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { SEGMENT_FIELDS, type Audience, type Claim, type Segment } from "@/core/schemas";
import { api } from "@/lib/client";
import { newClientId } from "@/lib/ids-client";
import { approvedAt, type DocProps } from "./BrandStudio";
import { ClaimEditor, ClaimList, Legend, cleanClaims } from "./claims";
import { Generating, History, Notices, ProviderDown, StatusLine } from "./DocChrome";
import { SourceLog } from "./SourceLog";
import { Toast } from "./Toast";
import { useDoc } from "./useDoc";

const segClaims = (s: Segment): Claim[] => SEGMENT_FIELDS.flatMap((f) => s.fields[f.key]);

export function AudienceStudio(p: DocProps<Audience> & { brandExists: boolean }) {
  const doc = useDoc("audience", p.status);
  const aud = p.revision?.content ?? null;
  const [segIdx, setSegIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<Audience | null>(null);

  const all = useMemo(() => (aud ? aud.segments.flatMap(segClaims) : []), [aud]);
  const cited = useMemo(() => new Set(all.flatMap((c) => c.evidence)), [all]);
  const selectedCodes = all.find((c) => c.id === selected)?.evidence ?? [];
  const segs = (edit ?? aud)?.segments ?? [];
  const idx = Math.min(segIdx, Math.max(0, segs.length - 1));
  const seg = segs[idx];

  const hypoShare = all.length ? Math.round((all.filter((c) => c.basis === "hypothesis").length / all.length) * 100) : 0;

  function patchSeg(fn: (s: Segment) => Segment) {
    if (!edit) return;
    setEdit({ segments: edit.segments.map((s, i) => (i === idx ? fn(s) : s)) });
  }

  async function save() {
    if (!edit) return;
    const content: Audience = {
      segments: edit.segments
        .map((s) => ({ ...s, name: s.name.trim(), summary: s.summary.trim(), fields: Object.fromEntries(SEGMENT_FIELDS.map((f) => [f.key, cleanClaims(s.fields[f.key])])) as Segment["fields"] }))
        .filter((s) => s.name),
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
          onEdit={() => aud && setEdit(structuredClone(aud))}
          onCancel={() => setEdit(null)}
          onSave={save}
          onGenerate={doc.generate}
          onApprove={doc.approve}
        />
        <h1 className="page-title">My audience</h1>
        <p className="page-sub">
          {p.companyName}
          {aud && ` · ${aud.segments.length} segments · ${all.length} statements, ${hypoShare}% still hypotheses`}
        </p>
        {!p.provider.ok && <ProviderDown detail={p.provider.detail} />}
        <Notices status={p.status} />
        {doc.busy === "generate" && <Generating what="audience segments" />}

        {!aud && doc.busy !== "generate" && (
          <div className="empty">
            <h2>No audience segments yet</h2>
            {p.onboardingConfirmed ? (
              <>
                <p>Offscript proposes two or three segments with their jobs, problems, motivations, objections, desired outcomes and product connections. Anything a real person did not say stays marked as a hypothesis.</p>
                <ol className="steps">
                  <li>Add interview notes or feedback in the panel on the right. This is optional, but it turns hypotheses into research.</li>
                  <li>Draft segments with the local model.</li>
                  <li>Edit, then approve the exact revision.</li>
                </ol>
                {!p.brandExists && <p className="cap-note" style={{ marginBottom: 12 }}>Tip: drafting your business strategy first gives the model more context. It is not required.</p>}
                <button className="btn" onClick={doc.generate} disabled={!p.provider.ok}><Sparkles size={16} aria-hidden /> Draft segments with {p.provider.model}</button>
              </>
            ) : (
              <>
                <p>Segments are drafted only from confirmed company input. Finish onboarding first.</p>
                <Link className="btn" href="/onboarding">Answer the questions</Link>
              </>
            )}
          </div>
        )}

        {seg && doc.busy !== "generate" && (
          <div className="log">
            <div className="seg-tabs" role="tablist" aria-label="Segments">
              {segs.map((s, i) => {
                const c = segClaims(s);
                const r = c.filter((x) => x.basis === "research").length;
                return (
                  <button key={s.id} role="tab" aria-selected={i === idx} className="seg-tab" onClick={() => { setSegIdx(i); setSelected(null); }}>
                    {s.name || "Untitled segment"}
                    <small>{r} research · {c.length - r} other</small>
                  </button>
                );
              })}
              {edit && edit.segments.length < 6 && (
                <button className="seg-tab" onClick={() => { setEdit({ segments: [...edit.segments, { id: newClientId("seg"), name: "New segment", summary: "", fields: Object.fromEntries(SEGMENT_FIELDS.map((f) => [f.key, []])) as unknown as Segment["fields"] }] }); setSegIdx(edit.segments.length); }}>
                  <Plus size={14} aria-hidden /> Add segment
                </button>
              )}
            </div>

            <div role="tabpanel" aria-label={seg.name}>
              {!edit ? (
                <>
                  <p className="seg-summary">{seg.summary}</p>
                  <Legend counts={{ research: segClaims(seg).filter((c) => c.basis === "research").length, founder: segClaims(seg).filter((c) => c.basis === "founder").length, hypothesis: segClaims(seg).filter((c) => c.basis === "hypothesis").length }} />
                  {SEGMENT_FIELDS.map((f) => (
                    <section className="row" key={f.key} aria-label={f.label}>
                      <h2 className="row-label">{f.label}</h2>
                      <ClaimList claims={seg.fields[f.key]} selected={selected} onSelect={setSelected} evidence={p.evidence} />
                    </section>
                  ))}
                </>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="seg-name">Segment name</label>
                    <input id="seg-name" className="input" value={seg.name} onChange={(e) => patchSeg((s) => ({ ...s, name: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label htmlFor="seg-sum">Summary</label>
                    <textarea id="seg-sum" className="textarea" rows={2} value={seg.summary} onChange={(e) => patchSeg((s) => ({ ...s, summary: e.target.value }))} />
                  </div>
                  {SEGMENT_FIELDS.map((f) => (
                    <section className="row" key={f.key} aria-label={`Edit ${f.label}`}>
                      <h2 className="row-label">{f.label}</h2>
                      <ClaimEditor label={f.label} claims={seg.fields[f.key]} evidence={p.evidence} onChange={(c) => patchSeg((s) => ({ ...s, fields: { ...s.fields, [f.key]: c } }))} />
                    </section>
                  ))}
                  <p style={{ marginTop: 16 }}>
                    <button className="btn danger small" onClick={() => {
                      if (window.confirm(`Remove the segment "${seg.name}" from this revision? Earlier revisions keep it.`)) {
                        setEdit({ segments: edit.segments.filter((_, i) => i !== idx) });
                        setSegIdx(0);
                      }
                    }}><Trash2 size={14} aria-hidden /> Remove segment</button>
                  </p>
                </>
              )}
            </div>
          </div>
        )}
        <History history={p.history} approvals={p.approvals} />
      </div>
      <aside className="aside">
        <ResearchForm />
        <SourceLog evidence={p.evidence} cited={cited} selectedCodes={selectedCodes} title="Research notes & sources" />
      </aside>
      <Toast msg={doc.toast?.msg ?? null} kind={doc.toast?.kind} onDone={doc.clearToast} />
    </main>
  );
}

function ResearchForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"research" | "feedback">("research");
  const [label, setLabel] = useState("");
  const [text, setText] = useState("");
  const [synthetic, setSynthetic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/evidence", "POST", { kind, label, text, synthetic });
      setLabel("");
      setText("");
      setOpen(false);
      router.refresh();
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <section aria-label="Add research">
        <h2>Ingest feedback</h2>
        <p className="empty-note" style={{ marginBottom: 12 }}>Paste what a real person said, from interviews, support emails or survey answers. Notes become citable research. Regenerate afterwards to use them.</p>
        <button className="btn secondary small" onClick={() => setOpen(true)}><Plus size={14} aria-hidden /> Add research note</button>
      </section>
    );
  }
  return (
    <section aria-label="Add research">
      <h2>Ingest feedback</h2>
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="ev-kind">Type</label>
          <select id="ev-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value as "research" | "feedback")}>
            <option value="research">Interview or research note</option>
            <option value="feedback">Customer feedback</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="ev-label">Source</label>
          <input id="ev-label" className="input" placeholder="Interview, student C, 16 Dec" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="ev-text">What they said</label>
          <textarea id="ev-text" className="textarea" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, marginBottom: 16 }}>
          <input type="checkbox" checked={synthetic} onChange={(e) => setSynthetic(e.target.checked)} /> This is synthetic or demo data
        </label>
        {err && <p className="err" role="alert" style={{ marginBottom: 12 }}>{err}</p>}
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn small" type="submit" disabled={busy}>{busy && <Loader2 size={14} className="spin" aria-hidden />} Add note</button>
          <button className="btn secondary small" type="button" onClick={() => setOpen(false)}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
