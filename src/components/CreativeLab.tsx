"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Layers, Sparkles } from "lucide-react";
import { FORMAT_LABEL, type Concepts, type Story } from "@/core/schemas";
import { api } from "@/lib/client";
import type { DocProps } from "./BrandStudio";
import { approvedAt } from "./BrandStudio";
import { Generating, History, Notices, ProviderDown, StatusLine } from "./DocChrome";
import { Inspector, type ItemView } from "./Inspector";
import { Toast } from "./Toast";
import { CreativeEdit } from "./CreativeEdit";
import { useDoc } from "./useDoc";
import { useRouter } from "next/navigation";

export function CreativeLab(p: Omit<DocProps<Concepts>, "evidence" | "budget"> & { items: ItemView[]; chapters: Story["chapters"]; ready: boolean }) {
  const doc = useDoc("concepts", p.status);
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<Set<string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const data = p.revision?.content ?? null;
  const items = useMemo(() => new Map(p.items.map((i) => [i.key, i])), [p.items]);
  const chapterTitle = new Map(p.chapters.map((c) => [c.id, c.title]));
  const taskById = new Map((data?.tasks ?? []).map((t) => [t.id, t]));
  const ordered = data ? [...data.concepts].sort((a, b) => (a.scores.rank ?? 99) - (b.scores.rank ?? 99) || b.scores.relevance - a.scores.relevance) : [];
  // Cards stay where the saved revision put them while editing; only the checkboxes change.
  const picked = ordered.filter((c) => c.selected);
  const others = ordered.filter((c) => !c.selected);
  const sel = data?.concepts.find((c) => c.id === selected);

  async function saveEdit(keep: string[], passed: number) {
    setSaving(true); setErr(null);
    try {
      await api("/api/concepts/selection", "POST", { selected: keep, expectedCurrent: p.status.current, note: `The Creative Edit: kept ${keep.length}, passed ${passed}` });
      setReviewing(false); router.refresh();
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }

  async function saveSelection() {
    if (!edit) return;
    setSaving(true); setErr(null);
    try { await api("/api/concepts/selection", "POST", { selected: [...edit], expectedCurrent: p.status.current }); setEdit(null); router.refresh(); }
    catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }

  const card = (c: Concepts["concepts"][number]) => {
    const minutes = c.taskIds.reduce((s, t) => s + (taskById.get(t)?.minutes ?? 0), 0);
    return (
      <li key={c.id} className={`card concept${selected === c.id ? " on" : ""}${edit && !edit.has(c.id) ? " off" : ""}`}>
        <div className="concept-head">
          {edit ? (
            <label className="check">
              <input type="checkbox" checked={edit.has(c.id)} onChange={(e) => { const n = new Set(edit); if (e.target.checked) n.add(c.id); else n.delete(c.id); setEdit(n); }} />
              <span className="sr-only">Include {c.title}</span>
            </label>
          ) : (
            <span className="plat">{c.selected ? "Kept" : "Alternative"}</span>
          )}
          <button type="button" className="concept-title" aria-pressed={selected === c.id} onClick={() => setSelected(selected === c.id ? null : c.id)}>
            <strong>{c.title}</strong>
            <span className="concept-meta">{FORMAT_LABEL[c.format]} · {c.platform || "any platform"} · {chapterTitle.get(c.chapterId) ?? "chapter"}</span>
          </button>
        </div>
        <p className="concept-hook">{c.hook}</p>
        <p className="concept-angle">{c.angle}</p>
        <p className="cap-note">Filming {minutes} min · editing {c.editMinutes} min{c.objective ? ` · serves: ${c.objective}` : ""}</p>
        {c.flags?.map((f) => <p key={f} className="flag">{f}</p>)}
        <details className="why">
          <summary>Why this idea?</summary>
          <p>
            {c.selected && !c.scores.rank ? <><strong>Added by you.</strong> The automatic shortlist left it out: {c.note.replace(/^Not picked: /, "")}</>
              : !c.selected && c.scores.rank ? <><strong>Left out by you.</strong> The automatic shortlist had picked it #{c.scores.rank}.</>
              : c.note}
          </p>
          <dl className="scores mono">
            <div><dt>relevance</dt><dd>{c.scores.relevance.toFixed(2)}</dd></div>
            <div><dt>redundancy</dt><dd>{c.scores.redundancy.toFixed(2)}</dd></div>
            <div><dt>MMR</dt><dd>{c.scores.mmr.toFixed(2)}</dd></div>
          </dl>
        </details>
      </li>
    );
  };

  return (
    <main className="main">
      <div className="work">
        <StatusLine
          status={p.status}
          approvedAt={approvedAt(p)}
          author={p.revision?.author}
          editing={!!edit}
          busy={saving ? "save" : doc.busy}
          canGenerate={p.provider.ok && p.ready}
          onEdit={data ? () => setEdit(new Set(data.concepts.filter((c) => c.selected).map((c) => c.id))) : undefined}
          onCancel={() => setEdit(null)}
          onSave={saveSelection}
          onGenerate={doc.generate}
          onApprove={doc.approve}
          onReject={doc.reject}
        />
        <h1 className="page-title">Content ideas</h1>
        <p className="page-sub">{p.companyName} · a wide range of ideas, with a varied shortlist picked for you. Keep or drop any of them.</p>
        {!p.provider.ok && <ProviderDown detail={p.provider.detail} />}
        <Notices status={p.status} />
        {err && <p className="notice revoked" role="alert">{err}</p>}
        {doc.busy === "generate" && <Generating what="concepts" />}

        {!data && doc.busy !== "generate" && (
          <div className="empty">
            <h2>No concepts yet</h2>
            {p.ready ? (
              <>
                <p>The model proposes 10–12 concepts across your chapters plus a shared list of capture tasks. Offscript then embeds every concept locally and picks a shortlist one at a time: each pick balances relevance to your objectives against similarity to what is already picked, so you do not get five versions of the same post.</p>
                <button className="btn" onClick={() => doc.generate()} disabled={!p.provider.ok}><Sparkles size={16} aria-hidden /> Draft content ideas</button>
              </>
            ) : (
              <>
                <p>Concepts are built from the approved story. Approve your story in Story Studio first.</p>
                <Link className="btn" href="/story">Go to Story Studio</Link>
              </>
            )}
          </div>
        )}

        {data && doc.busy !== "generate" && reviewing && (
          <CreativeEdit data={data} revision={p.status.current} items={items} chapterTitle={chapterTitle} saving={saving} onSave={saveEdit} onClose={() => setReviewing(false)} />
        )}

        {data && doc.busy !== "generate" && !reviewing && !edit && (
          <div className="card th-ideas next" style={{ marginTop: 0, marginBottom: 24 }}>
            <p><strong>Review ideas one by one</strong>The Creative Edit shows one idea at a time. Keep or pass each one; only kept ideas go into production.</p>
            <button className="btn" onClick={() => setReviewing(true)}><Layers size={16} aria-hidden /> Open The Creative Edit</button>
          </div>
        )}

        {data && doc.busy !== "generate" && !reviewing && (
          <>
            <details className="why method">
              <summary>How the shortlist was picked</summary>
              <p className="mono">
                Maximal marginal relevance: each pick balances relevance to your objectives against similarity to ideas already picked.{" "}
                {data.selection.method === "embedding" ? `Embeddings: ${data.selection.model} (local)` : "Embeddings unavailable: LEXICAL FALLBACK (TF-IDF)"} · λ {data.selection.lambda} · shortlist {data.selection.k} of {data.concepts.length}
                {data.selection.history ? ` · compared with ${data.selection.history} already-planned concepts` : ""}
                {data.selection.diversity ? ` · formats ${data.selection.diversity.formats}, chapters ${data.selection.diversity.chapters}, mean similarity of picks ${data.selection.diversity.meanSimilarityPicked} vs ${data.selection.diversity.meanSimilarityTopRelevance} for the top-relevance set` : ""}
              </p>
            </details>
            <section aria-label="Shortlist" className="concepts-block">
              <h2 className="label-caps">Shortlist ({picked.length}){edit && <span className="edit-count"> · {edit.size} included after saving</span>}</h2>
              <ol className="concepts">{picked.map(card)}</ol>
            </section>
            <section aria-label="Alternatives" className="concepts-block">
              <h2 className="label-caps">Alternatives ({others.length})</h2>
              {others.length ? <ol className="concepts alt">{others.map(card)}</ol> : <p className="empty-note">None left out.</p>}
            </section>
            <section aria-label="Capture tasks" className="concepts-block">
              <h2 className="label-caps">Shared capture tasks</h2>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Task</th><th>Kind</th><th>Minutes</th><th>Used by</th></tr></thead>
                  <tbody>
                    {data.tasks.map((t) => (
                      <tr key={t.id}><td>{t.title}<div className="cap-note">{t.setup}</div></td><td>{t.kind.replace("_", " ")}</td><td className="mono">{t.minutes}</td><td className="mono">{data.concepts.filter((c) => c.taskIds.includes(t.id)).length} concepts</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
        <History history={p.history} approvals={p.approvals} />
      </div>
      <aside className="aside">
        <Inspector keys={sel ? [`ch:${sel.chapterId}`, ...sel.sources] : []} items={items} title={sel ? "What this concept rests on" : "Sources"} />
      </aside>
      <Toast msg={doc.toast?.msg ?? null} kind={doc.toast?.kind} onDone={doc.clearToast} />
    </main>
  );
}
