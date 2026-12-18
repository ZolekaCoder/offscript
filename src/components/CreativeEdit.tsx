"use client";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Clapperboard, Loader2, Undo2, X } from "lucide-react";
import { FORMAT_LABEL, type Concept, type Concepts } from "@/core/schemas";
import type { ItemView } from "./Inspector";

type Decision = "keep" | "pass";

/**
 * The Creative Edit: review generated concepts one at a time, keep or pass.
 * Decisions are held locally (survive a reload) until the founder saves them; saving records a
 * human revision of the concept selection through the existing selection API. Only kept concepts
 * reach the production optimiser, and the plan still needs the founder's approval.
 */
export function CreativeEdit(props: {
  data: Concepts;
  revision: number;
  items: Map<string, ItemView>;
  chapterTitle: Map<string, string>;
  saving: boolean;
  onSave: (keep: string[], passed: number) => void;
  onClose: () => void;
}) {
  const { data } = props;
  const queue = useMemo(
    () => [...data.concepts].sort((a, b) => (a.scores.rank ?? 99) - (b.scores.rank ?? 99) || b.scores.relevance - a.scores.relevance),
    [data],
  );
  const storeKey = `offscript:creative-edit:${props.revision}`;
  // Only rendered after a click (never on the server), so reading storage at first render is safe.
  const saved = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(storeKey) ?? "{}") as { decisions?: Record<string, Decision>; history?: string[] }; } catch { return {}; }
  }, [storeKey]);
  const [decisions, setDecisions] = useState<Record<string, Decision>>(saved.decisions ?? {});
  const [history, setHistory] = useState<string[]>(saved.history ?? []);
  const [leaving, setLeaving] = useState<Decision | null>(null);

  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify({ decisions, history })); } catch { /* storage full or blocked */ }
  }, [decisions, history, storeKey]);

  const current = queue.find((c) => !decisions[c.id]);
  const done = queue.length - queue.filter((c) => !decisions[c.id]).length;
  const kept = queue.filter((c) => decisions[c.id] === "keep");

  function decide(d: Decision) {
    if (!current || leaving) return;
    setLeaving(d);
    const id = current.id;
    setTimeout(() => {
      setDecisions((x) => ({ ...x, [id]: d }));
      setHistory((h) => [...h, id]);
      setLeaving(null);
    }, 220);
  }
  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setDecisions((x) => { const n = { ...x }; delete n[last]; return n; });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select")) return;
      if (e.key === "ArrowRight") decide("keep");
      else if (e.key === "ArrowLeft") decide("pass");
      else if (e.key === "Backspace" || e.key.toLowerCase() === "z") undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function save() {
    props.onSave(kept.map((c) => c.id), done - kept.length);
    try { localStorage.removeItem(storeKey); } catch { /* ignore */ }
  }

  return (
    <section className="cedit" aria-label="The Creative Edit">
      <div className="cedit-top">
        <div>
          <h2>The Creative Edit</h2>
          <p className="cap-note">One idea at a time. Keep it or pass. Only kept ideas go into your production plan.</p>
        </div>
        <button className="btn secondary small" onClick={props.onClose}>Back to all ideas</button>
      </div>
      <div className="cedit-progress" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={done} aria-label="Review progress">
        <span style={{ width: `${(done / queue.length) * 100}%` }} />
      </div>
      <p className="cap-note cedit-count">{done} of {queue.length} reviewed · {kept.length} kept · {done - kept.length} passed</p>

      {current ? (
        <>
          <EditCard key={current.id} c={current} data={data} items={props.items} chapter={props.chapterTitle.get(current.chapterId)} leaving={leaving} />
          <div className="cedit-actions">
            <button className="cedit-btn pass" onClick={() => decide("pass")} aria-label={`Pass on ${current.title}`} disabled={!!leaving}><X size={34} aria-hidden /></button>
            <button className="btn link" onClick={undo} disabled={!history.length}><Undo2 size={16} aria-hidden /> Undo</button>
            <button className="cedit-btn keep" onClick={() => decide("keep")} aria-label={`Keep ${current.title}`} disabled={!!leaving}><Check size={34} aria-hidden /></button>
          </div>
          <p className="cap-note cedit-keys"><span className="kbd"><b>←</b> pass · <b>→</b> keep · <b>Z</b> undo</span></p>
        </>
      ) : (
        <div className="card th-ideas cedit-done">
          <i className="pin" aria-hidden />
          <h3>All {queue.length} ideas reviewed</h3>
          <p>You kept {kept.length}{kept.length ? ":" : "."}</p>
          {kept.length > 0 && <ul className="cedit-kept">{kept.map((c) => <li key={c.id}>{c.title}</li>)}</ul>}
          {kept.length === 0 && <p className="flag">Keep at least one idea to build a production plan.</p>}
          <div className="cedit-done-actions">
            <button className="btn secondary" onClick={undo} disabled={!history.length}><Undo2 size={16} aria-hidden /> Undo last</button>
            <button className="btn" onClick={save} disabled={props.saving || kept.length === 0}>
              {props.saving ? <Loader2 size={16} className="spin" aria-hidden /> : <Check size={16} aria-hidden />} Save my picks
            </button>
          </div>
          <p className="cap-note">Saving replaces the shortlist with your picks. You approve the ideas, and later the production plan, as usual.</p>
        </div>
      )}
    </section>
  );
}

function EditCard({ c, data, items, chapter, leaving }: { c: Concept; data: Concepts; items: Map<string, ItemView>; chapter?: string; leaving: Decision | null }) {
  const tasks = data.tasks.filter((t) => c.taskIds.includes(t.id));
  const filming = tasks.reduce((s, t) => s + t.minutes, 0);
  const sources = c.sources.map((k) => items.get(k)).filter((x): x is ItemView => !!x);
  const chapterItem = items.get(`ch:${c.chapterId}`);
  const unsupported = sources.length === 0;
  return (
    <article className={`card th-ideas cedit-card${leaving ? ` leave-${leaving}` : ""}`} aria-live="polite">
      <i className="pin" aria-hidden />
      <div className="concept-head">
        <span className="fmt">{FORMAT_LABEL[c.format]}</span>
        <span className="plat">{c.platform || "Any platform"}</span>
      </div>
      <h3 className="cedit-title">{c.title}</h3>
      <p className="cedit-hook">“{c.hook}”</p>
      <p className="concept-angle">{c.angle}</p>
      <dl className="concept-facts">
        <div><dt>Production</dt><dd>{filming} min filming · {c.editMinutes} min editing</dd></div>
        {chapter && <div><dt>Story chapter</dt><dd>{chapter}</dd></div>}
        {c.objective && <div><dt>Serves</dt><dd>{c.objective}</dd></div>}
      </dl>
      <div>
        <span className="label-caps"><Clapperboard size={12} aria-hidden /> Filming</span>
        <ul className="cedit-tasks">
          {tasks.map((t) => <li key={t.id}><strong>{t.title}</strong> · {t.minutes} min{t.setup ? ` · ${t.setup}` : ""}{data.concepts.filter((x) => x.taskIds.includes(t.id)).length > 1 ? " · shared with other ideas" : ""}</li>)}
          {!tasks.length && <li>No filming listed.</li>}
        </ul>
      </div>
      {c.flags?.map((f) => <p key={f} className="flag"><AlertTriangle size={12} aria-hidden /> {f}</p>)}
      {unsupported && <p className="flag"><AlertTriangle size={12} aria-hidden /> This idea cites no source of its own{chapterItem ? "; it rests only on its story chapter" : ""}. Treat any fact it states as an assumption until you check it.</p>}
      {(sources.length > 0 || chapterItem) && (
        <details className="why">
          <summary>What this idea rests on ({sources.length + (chapterItem ? 1 : 0)})</summary>
          <ul className="cedit-sources">
            {chapterItem && <li><span className="kind">Story chapter · {chapterItem.label}</span> {chapterItem.text}</li>}
            {sources.map((s) => <li key={s.key}><span className="kind">{s.label}</span> {s.text}</li>)}
          </ul>
        </details>
      )}
    </article>
  );
}
