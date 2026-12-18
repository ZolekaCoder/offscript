"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, Lock, Sparkles } from "lucide-react";
import { FORMAT_LABEL, type Concepts, type Plan } from "@/core/schemas";
import { api } from "@/lib/client";
import type { DocProps } from "./BrandStudio";
import { approvedAt } from "./BrandStudio";
import { Generating, History, Notices, ProviderDown, StatusLine } from "./DocChrome";
import { Time } from "./Time";
import { Toast } from "./Toast";
import { useDoc } from "./useDoc";

type Final = { id: string; plan_revision: number; finalised_by: string; created_at: string };

function Meter({ label, used, budget }: { label: string; used: number; budget: number }) {
  const pct = budget ? Math.min(100, (used / budget) * 100) : 0;
  return (
    <div className="meter">
      <div className="meter-head"><span>{label}</span><span className="mono">{used} / {budget} min</span></div>
      <div className="track" role="img" aria-label={`${label}: ${used} of ${budget} minutes`}><span className="film" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function PlanStudio(p: Omit<DocProps<Plan>, "evidence" | "budget"> & { concepts: Concepts | null; ready: boolean; finals: Final[]; defaults: { filming: number; editing: number } }) {
  const doc = useDoc("plan", p.status);
  const router = useRouter();
  const plan = p.revision?.content ?? null;
  const [budget, setBudget] = useState({ weeks: plan?.budget.weeks ?? 2, filmingMinutes: plan?.budget.filmingMinutes ?? p.defaults.filming * 2, editingMinutes: plan?.budget.editingMinutes ?? p.defaults.editing * 2 });
  const [check, setCheck] = useState<{ ok: boolean; problems: string[] } | null>(null);
  const [finalising, setFinalising] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const concept = new Map((p.concepts?.concepts ?? []).map((c) => [c.id, c]));
  const task = new Map((p.concepts?.tasks ?? []).map((t) => [t.id, t]));
  const finalised = p.finals.find((f) => f.plan_revision === p.status.current);

  useEffect(() => {
    let live = true;
    api<{ ok: boolean; problems: string[] }>("/api/plan/finalise", "GET").then((r) => live && setCheck(r)).catch(() => {});
    return () => { live = false; };
  }, [p.status.current, p.status.state, p.status.stale.length]);

  async function finalise() {
    setFinalising(true); setMsg(null);
    try {
      const r = await api<{ idempotent: boolean }>("/api/plan/finalise", "POST", { revision: p.status.current });
      setMsg({ text: r.idempotent ? `Plan r${p.status.current} was already finalised.` : `Plan r${p.status.current} finalised. A frozen copy is stored with the exact revisions it was built from.` });
      router.refresh();
    } catch (e) { setMsg({ text: (e as Error).message, error: true }); } finally { setFinalising(false); }
  }

  return (
    <main className="main">
      <div className="work">
        <StatusLine
          status={p.status}
          approvedAt={approvedAt(p)}
          author={p.revision?.author}
          editing={false}
          busy={doc.busy}
          canGenerate={p.ready}
          generateLabel="Rebuild plan"
          onCancel={() => {}}
          onSave={() => {}}
          onGenerate={() => doc.generate(budget)}
          onApprove={doc.approve}
          onReject={doc.reject}
        />
        <h1 className="page-title">Production</h1>
        <p className="page-sub">{p.companyName} · your kept ideas fitted into the filming and editing time you really have. One filming session can feed several posts.</p>
        {!p.provider.ok && <ProviderDown detail={p.provider.detail} />}
        <Notices status={p.status} />
        {doc.busy === "generate" && <Generating what="the plan" />}

        <form className="budget-form" onSubmit={(e) => { e.preventDefault(); doc.generate(budget); }} aria-label="Planning budget">
          <label>Weeks<input className="input" type="number" min={1} max={8} value={budget.weeks} onChange={(e) => setBudget({ ...budget, weeks: Number(e.target.value) })} /></label>
          <label>Filming minutes<input className="input" type="number" min={0} max={5000} value={budget.filmingMinutes} onChange={(e) => setBudget({ ...budget, filmingMinutes: Number(e.target.value) })} /></label>
          <label>Editing minutes<input className="input" type="number" min={0} max={5000} value={budget.editingMinutes} onChange={(e) => setBudget({ ...budget, editingMinutes: Number(e.target.value) })} /></label>
          <button className={plan ? "btn secondary" : "btn"} type="submit" disabled={!p.ready || !!doc.busy}>
            {plan ? "Replan with this budget" : <><Sparkles size={16} aria-hidden /> Build plan</>}
          </button>
          <p className="cap-note">Replanning is deterministic. The model is called only to write scripts for concepts that do not have one yet.</p>
        </form>

        {!plan && doc.busy !== "generate" && (
          <div className="empty">
            <h2>No plan yet</h2>
            {p.ready ? (
              <p>Offscript picks the combination of shortlisted concepts with the most value that fits your budget. It counts a capture session once even when several posts use it, schedules the posts, and then writes scripts, captions and shot lists.</p>
            ) : (
              <>
                <p>The plan is built from the approved content ideas. Approve it first.</p>
                <Link className="btn" href="/ideas">Go to Content ideas</Link>
              </>
            )}
          </div>
        )}

        {plan && doc.busy !== "generate" && (
          <>
            <section className="plan-totals" aria-label="Budget use">
              <Meter label="Filming" used={plan.totals.filmingMinutes} budget={plan.budget.filmingMinutes} />
              <Meter label="Editing" used={plan.totals.editingMinutes} budget={plan.budget.editingMinutes} />
              <p className="cap-note">
                {plan.items.length} posts over {plan.budget.weeks} week{plan.budget.weeks > 1 ? "s" : ""}. Filming each session once instead of once per post saves about <strong>{plan.totals.sharedSavingMinutes} minutes</strong> of filming (an estimate from the planned session lengths, not a measurement).
              </p>
              <details className="why"><summary>How the plan was chosen</summary><p className="mono">{plan.optimiser.method}. {plan.optimiser.note} Model cost $0 (local {p.provider.model}).</p></details>
            </section>

            <section aria-label="Capture sessions" className="concepts-block">
              <h2>Filming sessions: film each once, use it in several posts</h2>
              <div className="callsheet">
                {plan.sessions.map((s) => {
                  const t = task.get(s.taskId);
                  return (
                    <article key={s.taskId} className="card session">
                      <div className="session-banner">
                        <span className="when">Week {s.week} · {s.day}</span>
                        <h3>{t?.title ?? s.taskId}</h3>
                        <span>{t?.minutes ?? "?"} min</span>
                        <span className="reuse">{s.usedBy.length > 1 ? `One session → ${s.usedBy.length} posts` : "1 post"}</span>
                      </div>
                      <div className="session-body">
                        <div>
                          <span className="label-caps">Setup</span>
                          <p className="cap-note">{t?.setup || "No special setup."}</p>
                          {t?.equipment?.length ? <div className="kit">{t.equipment.map((e) => <span key={e}>{e}</span>)}</div> : null}
                        </div>
                        <div>
                          <span className="label-caps">This footage is used in</span>
                          <ol className="feeds">
                            {s.usedBy.map((id, i) => <li key={id}><span className="n">{i + 1}</span><span>{concept.get(id)?.title ?? id}</span></li>)}
                          </ol>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section aria-label="Schedule" className="concepts-block">
              <h2>Posting schedule</h2>
              <ol className="schedule">
                {plan.items.map((it) => {
                  const c = concept.get(it.conceptId);
                  const pr = it.production;
                  const isOpen = open === it.conceptId;
                  return (
                    <li key={it.conceptId} className="post">
                      <button type="button" className="post-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : it.conceptId)}>
                        <span className="mono when">W{it.week} {it.day}</span>
                        <span className="post-title"><strong>{c?.title ?? it.conceptId}</strong><span className="concept-meta">{c ? `${FORMAT_LABEL[c.format]} · ${c.platform || "any platform"}` : ""}</span></span>
                        <span className="cap-note">{pr ? "Script ready" : "No script"}</span>
                      </button>
                      {isOpen && pr && (
                        <div className="production">
                          <p><span className="label-caps">Hook</span> {pr.hook}</p>
                          <div><span className="label-caps">Script</span><ol className="script">{pr.script.map((l, i) => <li key={i}>{l}</li>)}</ol></div>
                          <div><span className="label-caps">Shot list</span><ul className="shots">{pr.shots.map((s, i) => <li key={i}>{s.description} <span className="mono cap-note">in “{task.get(s.taskId)?.title ?? "?"}”</span></li>)}</ul></div>
                          <p><span className="label-caps">Caption</span> {pr.caption}</p>
                          <p><span className="label-caps">Call to action</span> {pr.cta}</p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>

            <section aria-label="Left out" className="concepts-block">
              <h2 className="label-caps">Left out, and why</h2>
              <ul className="excluded">
                {plan.excluded.map((x) => <li key={x.conceptId}><strong>{concept.get(x.conceptId)?.title ?? x.conceptId}</strong>: {x.reason}</li>)}
              </ul>
            </section>

            <section aria-label="Assumptions" className="concepts-block">
              <h2 className="label-caps">Assumptions</h2>
              <ul className="excluded">{plan.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
            </section>
          </>
        )}
        <History history={p.history} approvals={p.approvals} />
      </div>
      <aside className="aside">
        <section aria-label="Finalise">
          <h2>Finalise</h2>
          {finalised ? (
            <p className="final-ok"><Lock size={16} aria-hidden /> Plan finalised <Time iso={finalised.created_at} /> by {finalised.finalised_by}.</p>
          ) : (
            <>
              <p className="cap-note">Finalising freezes this exact plan revision and the approved revisions behind it. It is allowed only when every step is approved and nothing it relies on has changed.</p>
              {check && (
                <ul className="checks">
                  {check.ok ? <li className="ok"><CheckCircle2 size={16} aria-hidden /> All checks pass</li> : check.problems.map((x, i) => <li key={i}><CircleAlert size={16} aria-hidden /> {x}</li>)}
                </ul>
              )}
              <button className="btn go" onClick={finalise} disabled={!check?.ok || finalising || !plan}>
                <Lock size={16} aria-hidden /> {finalising ? "Finalising…" : plan ? `Finalise plan r${p.status.current}` : "Finalise plan"}
              </button>
            </>
          )}
          {msg && <p className={msg.error ? "err" : "cap-note"} role="status">{msg.text}</p>}
        </section>
        {p.finals.length > 0 && (
          <section aria-label="Finalised plans">
            <h2>Finalised plans</h2>
            <ul className="checks">{p.finals.map((f) => <li key={f.id}><Lock size={14} aria-hidden /> Finalised version · <Time iso={f.created_at} /></li>)}</ul>
          </section>
        )}
      </aside>
      <Toast msg={doc.toast?.msg ?? null} kind={doc.toast?.kind} onDone={doc.clearToast} />
    </main>
  );
}
