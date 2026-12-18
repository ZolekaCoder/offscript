"use client";
import { Plus, Trash2, X } from "lucide-react";
import type { Evidence } from "@/core/repo";
import type { Claim } from "@/core/schemas";
import { newClientId } from "@/lib/ids-client";

const BASIS_WORD: Record<Claim["basis"], string> = { research: "Customer insight", founder: "You told us", hypothesis: "Assumption" };

/** Legend doubles as the count line: colour key and tally in one run. */
export function Legend({ counts }: { counts?: Record<Claim["basis"], number> }) {
  const n = (k: Claim["basis"]) => (counts ? `${counts[k]} ` : "");
  return (
    <p className="legend" aria-label="Legend">
      <span className="basis basis-research">{n("research")}Customer insight: a customer note or research says it</span>
      <span className="basis basis-founder">{n("founder")}You told us: from your answers</span>
      <span className="basis basis-hypothesis">{n("hypothesis")}Assumption: not confirmed yet</span>
    </p>
  );
}

export function ClaimList({ claims, selected, onSelect, evidence }: { claims: Claim[]; selected: string | null; onSelect: (id: string | null) => void; evidence?: Evidence[] }) {
  if (!claims.length) return <p className="empty-note">Nothing here yet.</p>;
  return (
    <div className="claims">
      {claims.map((c) => (
        <div key={c.id}>
        <button
          type="button"
          className={`claim basis-${c.basis}`}
          aria-pressed={selected === c.id}
          onClick={() => onSelect(selected === c.id ? null : c.id)}
        >
          <span className="claim-text">{c.text}</span>
          <span className="claim-src">
            <span className={`basis basis-${c.basis}`}>{BASIS_WORD[c.basis]}</span>
            <span className="src-btn">{c.evidence.length ? `${c.evidence.length} source${c.evidence.length > 1 ? "s" : ""}` : "no source"}</span>
          </span>
        </button>
        {selected === c.id && evidence && (
          <div className="inline-src" role="note" aria-label="Sources for this claim">
            {c.evidence.length === 0 ? (
              <p>No source backs this claim. Treat it as an assumption until someone confirms it.</p>
            ) : c.basis === "hypothesis" ? (
              <>
                <p><strong>Marked as a hypothesis by the founder.</strong> These sources are cited but not treated as proof.</p>
                {c.evidence.map((code) => {
                  const e = evidence.find((x) => x.code === code);
                  return e ? <p key={code}><span className="mono">{code}</span> {e.kind === "founder" ? e.text : `“${e.text}”`} <span className="src-label">{e.label}</span></p> : null;
                })}
              </>
            ) : (
              c.evidence.map((code) => {
                const e = evidence.find((x) => x.code === code);
                return e ? <p key={code}><span className="mono">{code}</span> {e.kind === "founder" ? e.text : `“${e.text}”`} <span className="src-label">{e.label}</span></p> : null;
              })
            )}
          </div>
        )}
        </div>
      ))}
    </div>
  );
}

export function ClaimEditor({ claims, evidence, onChange, label }: { claims: Claim[]; evidence: Evidence[]; onChange: (c: Claim[]) => void; label: string }) {
  const live = evidence.filter((e) => !e.superseded);
  const set = (i: number, patch: Partial<Claim>) => onChange(claims.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div>
      {claims.map((c, i) => (
        <div className="edit-claim" key={c.id}>
          <label className="sr-only" htmlFor={`t-${c.id}`}>{label} claim {i + 1}</label>
          <textarea id={`t-${c.id}`} className="textarea" rows={2} value={c.text} onChange={(e) => set(i, { text: e.target.value })} />
          <div className="edit-row">
            <span className="label-caps">Sources</span>
            {c.evidence.map((code) => (
              <span className="chip" key={code}>
                {code}
                <button type="button" aria-label={`Remove source ${code}`} onClick={() => set(i, { evidence: c.evidence.filter((x) => x !== code), basis: "research" })}><X size={12} aria-hidden /></button>
              </span>
            ))}
            <label className="sr-only" htmlFor={`add-${c.id}`}>Add source</label>
            <select
              id={`add-${c.id}`}
              className="select small"
              value=""
              onChange={(e) => e.target.value && set(i, { evidence: [...c.evidence, e.target.value], basis: "research" })}
            >
              <option value="">Add source…</option>
              {live.filter((e) => !c.evidence.includes(e.code)).map((e) => (
                <option key={e.code} value={e.code}>{e.code} · {e.label}</option>
              ))}
            </select>
            <label style={{ display: "inline-flex", gap: 6, alignItems: "center", marginLeft: "auto" }}>
              <input type="checkbox" checked={c.basis === "hypothesis"} onChange={(e) => set(i, { basis: e.target.checked ? "hypothesis" : "research" })} />
              Mark as hypothesis
            </label>
            <button type="button" className="btn link" onClick={() => onChange(claims.filter((_, j) => j !== i))} aria-label={`Delete ${label} claim ${i + 1}`}>
              <Trash2 size={14} aria-hidden /> Delete
            </button>
          </div>
        </div>
      ))}
      <p style={{ marginTop: 8 }}>
        <button type="button" className="btn secondary small" onClick={() => onChange([...claims, { id: newClientId("cl"), text: "", evidence: [], basis: "hypothesis" }])}>
          <Plus size={14} aria-hidden /> Add claim
        </button>
      </p>
    </div>
  );
}

/** Drop empty claims before saving. Basis is re-derived on the server from real sources. */
export function cleanClaims(claims: Claim[]): Claim[] {
  return claims.map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text.length > 0);
}
