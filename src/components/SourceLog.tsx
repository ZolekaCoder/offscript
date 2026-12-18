"use client";
import type { Evidence } from "@/core/repo";

const KIND: Record<Evidence["kind"], string> = { research: "Research", feedback: "Feedback", founder: "Founder record" };

export function SourceLog({ evidence, cited, selectedCodes, title = "Source log" }: { evidence: Evidence[]; cited: Set<string>; selectedCodes: string[]; title?: string }) {
  const live = evidence.filter((e) => !e.superseded);
  const used = live.filter((e) => cited.has(e.code));
  const unused = live.filter((e) => !cited.has(e.code));
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <p className="empty-note" style={{ marginBottom: 12 }}>
        {used.length} of {live.length} sources cited in this revision. Select a claim to see what backs it.
      </p>
      {live.length === 0 && <p className="empty-note">No sources yet.</p>}
      <div aria-live="polite">
        {used.map((e) => <Source key={e.id} e={e} selected={selectedCodes.includes(e.code)} cited />)}
      </div>
      {unused.length > 0 && (
        <details className="uncited">
          <summary>{unused.length} source{unused.length === 1 ? "" : "s"} not cited in this revision</summary>
          {unused.map((e) => <Source key={e.id} e={e} selected={false} cited={false} />)}
        </details>
      )}
    </section>
  );
}

function Source({ e, selected, cited }: { e: Evidence; selected: boolean; cited: boolean }) {
  return (
    <article className={`src${selected ? " cited" : ""}`}>
      <div className="src-head">
        <span className="mono">{e.code}</span>
        <span className="kind">{KIND[e.kind]}{e.synthetic ? " · synthetic" : ""}</span>
      </div>
      <blockquote>{e.kind === "founder" ? e.text : `“${e.text}”`}</blockquote>
      <p className="src-label">{e.label}{cited ? "" : " · not cited"}</p>
    </article>
  );
}
