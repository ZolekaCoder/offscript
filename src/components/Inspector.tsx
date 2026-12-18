"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, GitBranch, Loader2 } from "lucide-react";
import { api } from "@/lib/client";

export type ItemView = { key: string; type: string; label: string; text: string; basis?: string };

const TYPE_WORD: Record<string, string> = { evidence: "Source", claim: "Claim", segment: "Segment", chapter: "Chapter", concept: "Concept", task: "Capture task", objective: "Objective", company: "Company" };
const BASIS_WORD: Record<string, string> = { research: "Research", founder: "Founder says", hypothesis: "Hypothesis" };
const KIND_WORD: Record<string, string> = { onboarding: "Onboarding", brand: "My business", audience: "My audience", story: "Story Studio", concepts: "Content ideas", plan: "Production" };

interface Impact { item: ItemView | null; affectedItems: ItemView[]; docs: { kind: string; revision: number; via: string[] }[]; unaffected: string[] }

/** Source inspector: what a node says, what rests on it, and what changing or retracting it would invalidate. */
export function Inspector({ keys, items, title = "Sources" }: { keys: string[]; items: Map<string, ItemView>; title?: string }) {
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      {keys.length === 0 ? (
        <p className="empty-note">Select a beat or concept to inspect what it rests on.</p>
      ) : (
        keys.map((k) => <InspectNode key={k} k={k} item={items.get(k)} />)
      )}
    </section>
  );
}

function InspectNode({ k, item }: { k: string; item?: ItemView }) {
  const router = useRouter();
  const [impact, setImpact] = useState<Impact | null>(null);
  const [busy, setBusy] = useState<null | "impact" | "retract">(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const code = k.startsWith("ev:") ? k.slice(3) : null;
  const retractable = code && !code.startsWith("ONB-");

  async function preview() {
    setBusy("impact"); setErr(null);
    try { setImpact(await api<Impact>(`/api/impact?key=${encodeURIComponent(k)}`, "GET")); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  }
  async function retract() {
    setBusy("retract"); setErr(null);
    try { await api(`/api/evidence/${encodeURIComponent(code!)}`, "DELETE"); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); setConfirm(false); }
  }

  if (!item) return <div className="src"><div className="src-head"><span className="mono">{k}</span></div><p className="empty-note">No longer in the knowledge base (changed or retracted).</p></div>;
  return (
    <div className="src cited">
      <div className="src-head">
        <span>{TYPE_WORD[item.type] ?? item.type}{item.basis ? ` · ${BASIS_WORD[item.basis]}` : ""}</span>
        <span className="mono">{k.replace(/^(claim|seg|ch|concept|task):[a-z]+_/, "$1:…").slice(0, 22)}</span>
      </div>
      <p>{item.type === "evidence" && item.basis === "research" ? `“${item.text}”` : item.text}</p>
      <p className="src-label">{item.label}</p>
      <div className="src-actions">
        <button className="btn link" onClick={preview} disabled={!!busy}>
          {busy === "impact" ? <Loader2 size={14} className="spin" aria-hidden /> : <GitBranch size={14} aria-hidden />} What depends on this?
        </button>
        {retractable && !confirm && <button className="btn link danger" onClick={() => setConfirm(true)} disabled={!!busy}><Ban size={14} aria-hidden /> Retract source</button>}
      </div>
      {confirm && (
        <div className="confirm" role="alert">
          <p>Retracting {code} revokes approvals only on documents that rely on it. Run “What depends on this?” first to see which.</p>
          <button className="btn danger" onClick={retract} disabled={!!busy}>{busy === "retract" ? "Retracting…" : `Retract ${code}`}</button>
          <button className="btn secondary" onClick={() => setConfirm(false)}>Keep it</button>
        </div>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      {impact && (
        <div className="impact" aria-live="polite">
          <p><strong>{impact.affectedItems.length} item{impact.affectedItems.length === 1 ? "" : "s"} rest on this.</strong></p>
          {impact.docs.length ? (
            <ul>{impact.docs.map((d) => <li key={d.kind}><span className="mono">{KIND_WORD[d.kind]}</span> would need approving again</li>)}</ul>
          ) : <p className="empty-note">No document depends on it.</p>}
          {impact.unaffected.length > 0 && <p className="empty-note">Unaffected: {impact.unaffected.map((k) => KIND_WORD[k]).join(", ")}.</p>}
        </div>
      )}
    </div>
  );
}
