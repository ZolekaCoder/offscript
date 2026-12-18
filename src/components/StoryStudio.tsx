"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Sparkles } from "lucide-react";
import { WEAK_SUPPORT, type Story } from "@/core/schemas";
import type { DocProps } from "./BrandStudio";
import { approvedAt } from "./BrandStudio";
import { Legend } from "./claims";
import { Generating, History, Notices, ProviderDown, StatusLine } from "./DocChrome";
import { GraphView } from "./GraphView";
import { Inspector, type ItemView } from "./Inspector";
import { Toast } from "./Toast";
import { useDoc } from "./useDoc";

const BASIS_WORD = { research: "Research", founder: "Founder says", hypothesis: "Hypothesis" } as const;

export interface Retrieval { key: string; query: string; nodes: { key: string; score: number; hop: number; via: string | null }[] }

export function StoryStudio(p: Omit<DocProps<Story>, "evidence" | "budget"> & {
  items: ItemView[];
  graph: { nodes: ItemView[]; edges: { from: string; rel: string; to: string }[] };
  retrieval: Retrieval[];
  ready: boolean;
}) {
  const doc = useDoc("story", p.status);
  const [selected, setSelected] = useState<string | null>(null);
  const story = p.revision?.content ?? null;
  const items = useMemo(() => new Map(p.items.map((i) => [i.key, i])), [p.items]);
  const beats = useMemo(() => story?.chapters.flatMap((c) => c.beats) ?? [], [story]);
  const counts = useMemo(() => ({
    research: beats.filter((b) => b.basis === "research").length,
    founder: beats.filter((b) => b.basis === "founder").length,
    hypothesis: beats.filter((b) => b.basis === "hypothesis").length,
  }), [beats]);
  const weak = beats.filter((b) => b.sources.length && (b.support ?? 1) < WEAK_SUPPORT).length;
  const selBeat = beats.find((b) => b.id === selected);
  const retrievalByKey = new Map(p.retrieval.map((r) => [r.key, r]));

  return (
    <main className="main">
      <div className="work">
        <StatusLine
          status={p.status}
          approvedAt={approvedAt(p)}
          author={p.revision?.author}
          editing={false}
          busy={doc.busy}
          canGenerate={p.provider.ok && p.ready}
          onCancel={() => {}}
          onSave={() => {}}
          onGenerate={doc.generate}
          onApprove={doc.approve}
          onReject={doc.reject}
        />
        <h1 className="page-title">Story Studio</h1>
        <p className="page-sub">{p.companyName} · your story as chapters, built only from what you and your customers have said</p>
        {!p.provider.ok && <ProviderDown detail={p.provider.detail} />}
        <Notices status={p.status} />
        {doc.busy === "generate" && <Generating what="the story" />}

        {!story && doc.busy !== "generate" && (
          <div className="empty">
            <h2>No story yet</h2>
            {p.ready ? (
              <>
                <p>Offscript retrieves the facts relevant to each chapter (origin, problem, journey, obstacles, transformation, community, future) from your approved Brand DNA, audience and research, by keyword match plus up to two hops through the graph. Only those facts go to the model. Thin chapters come back with a gap note instead of invented events.</p>
                <button className="btn" onClick={() => doc.generate()} disabled={!p.provider.ok}><Sparkles size={16} aria-hidden /> Draft the story with {p.provider.model}</button>
              </>
            ) : (
              <>
                <p>The story is built only from approved knowledge. Approve My business and My audience first.</p>
                <Link className="btn" href="/business">Go to My business</Link>
              </>
            )}
          </div>
        )}

        {story && doc.busy !== "generate" && (
          <div className="log">
            <Legend counts={counts} />
            {weak > 0 && (
              <p className="notice warn slim"><AlertTriangle size={16} aria-hidden /> {weak} beat{weak > 1 ? "s" : ""} share{weak > 1 ? "" : "s"} few words with the sources {weak > 1 ? "they cite" : "it cites"}. Marked <em>weak link</em> below: check before approving.</p>
            )}
            {story.chapters.map((c, i) => {
              const r = retrievalByKey.get(c.key);
              return (
                <section className="row chapter" key={c.id} aria-label={c.title}>
                  <div className="row-label">
                    <span className="ch-n mono">{String(i + 1).padStart(2, "0")}</span>
                    <span>{c.key}</span>
                  </div>
                  <div>
                    <h2 className="ch-title">{c.title}</h2>
                    <p className="ch-sum">{c.summary}</p>
                    <div className="claims">
                      {c.beats.map((b) => {
                        const isWeak = b.sources.length > 0 && (b.support ?? 1) < WEAK_SUPPORT;
                        return (
                          <button key={b.id} type="button" className={`claim basis-${b.basis}`} aria-pressed={selected === b.id} onClick={() => setSelected(selected === b.id ? null : b.id)}>
                            <span className="claim-text"><mark>{b.text}</mark></span>
                            <span className="claim-src">
                              <span className="basis-word">{BASIS_WORD[b.basis]}</span>
                              <span className="mono codes">{b.sources.length ? `${b.sources.length} source${b.sources.length > 1 ? "s" : ""}` : "no source"}</span>
                              {isWeak && <span className="weak mono">weak link {Math.round((b.support ?? 0) * 100)}%</span>}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {c.gap && <p className="gap"><strong>Material needed:</strong> {c.gap}</p>}
                    {r && (
                      <details className="retrieved">
                        <summary>Retrieved for this chapter: {r.nodes.length} facts</summary>
                        <table className="table">
                          <thead><tr><th>Fact</th><th>Score</th><th>Reached</th></tr></thead>
                          <tbody>
                            {r.nodes.map((n) => (
                              <tr key={n.key}>
                                <td>{items.get(n.key)?.label ?? n.key}</td>
                                <td className="mono">{n.score.toFixed(2)}</td>
                                <td className="mono">{n.hop === 0 ? "keyword match" : `${n.hop} hop${n.hop > 1 ? "s" : ""}`}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </details>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {p.graph.nodes.length > 0 && <GraphView graph={p.graph} highlight={selBeat?.sources ?? []} />}
        <History history={p.history} approvals={p.approvals} />
      </div>
      <aside className="aside">
        <Inspector keys={selBeat?.sources ?? []} items={items} title={selBeat ? "What this beat rests on" : "Sources"} />
      </aside>
      <Toast msg={doc.toast?.msg ?? null} kind={doc.toast?.kind} onDone={doc.clearToast} />
    </main>
  );
}
