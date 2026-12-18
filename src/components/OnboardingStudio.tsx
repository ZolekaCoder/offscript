"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Loader2, Plus, Trash2 } from "lucide-react";
import type { DocStatus } from "@/core/repo";
import type { Onboarding } from "@/core/schemas";
import { api, ApiError } from "@/lib/client";
import { Capacity } from "./Capacity";
import { StatusTag } from "./StatusTag";
import { Toast } from "./Toast";
import { Time } from "./Time";

const STEPS = ["Company", "Founder", "Goals & audience", "Time budget", "Review"] as const;
const STEP_OF: Record<string, number> = { company: 0, founder: 1, objectives: 2, audience: 2, timeBudget: 3 };

const EMPTY: Onboarding = {
  company: { name: "", industry: "", website: "", problems: "", oneLiner: "", product: "", stage: "prototype" },
  founder: { name: "", background: "", whyNow: "" },
  objectives: [""],
  audience: { description: "" },
  platforms: [],
  timeBudget: { filmingMinutesPerWeek: 60, editingMinutesPerWeek: 60, postsPerWeek: 3 },
  synthetic: false,
};

function merge(d: Partial<Onboarding> | null): Onboarding {
  if (!d) return structuredClone(EMPTY);
  return {
    company: { ...EMPTY.company, ...d.company },
    founder: { ...EMPTY.founder, ...d.founder },
    objectives: d.objectives?.length ? d.objectives : [""],
    audience: { ...EMPTY.audience, ...d.audience },
    platforms: d.platforms ?? [],
    timeBudget: { ...EMPTY.timeBudget, ...d.timeBudget },
    synthetic: d.synthetic ?? false,
  };
}

type Errors = Record<string, string>;

export function OnboardingStudio(props: {
  status: DocStatus;
  current: Onboarding | null;
  draft: Partial<Onboarding> | null;
  draftUpdatedAt: string | null;
  evidenceCount: number;
}) {
  const router = useRouter();
  const { status } = props;
  const [editing, setEditing] = useState(status.state !== "approved" || !!props.draft);
  const [form, setForm] = useState<Onboarding>(() => merge(props.draft ?? props.current));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(props.draftUpdatedAt);
  const [saving, setSaving] = useState<"idle" | "saving" | "error">("idle");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind?: "error" } | null>(null);
  const dirty = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Autosave the draft (no revision is created until the founder confirms).
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(async () => {
      if (!dirty.current) return; // confirmed in the meantime: never resurrect a draft
      setSaving("saving");
      try {
        const r = await api<{ savedAt: string }>("/api/onboarding", "PUT", { draft: form, baseRevision: status.current });
        setSavedAt(r.savedAt);
        setSaving("idle");
      } catch {
        setSaving("error");
      }
    }, 700);
    saveTimer.current = t;
    return () => clearTimeout(t);
  }, [form]);

  const update = useCallback((fn: (f: Onboarding) => void) => {
    dirty.current = true;
    setForm((f) => {
      const next = structuredClone(f);
      fn(next);
      return next;
    });
  }, []);

  const go = (n: number) => {
    setStep(n);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  async function loadDemo() {
    setBusy(true);
    try {
      await api("/api/workspace", "POST", { action: "demo" });
      router.refresh();
      window.location.reload();
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setErrors({});
    setSummary(null);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const content = { ...form, objectives: form.objectives.map((o) => o.trim()).filter(Boolean) };
    try {
      const r = await api<{ revision: number }>("/api/onboarding", "POST", { content, expectedCurrent: status.current });
      dirty.current = false;
      setEditing(false);
      setToast({ msg: `Onboarding r${r.revision} confirmed. Founder answers are now evidence.` });
      router.refresh();
    } catch (e) {
      const err = e as ApiError;
      if (err.code === "validation" && Array.isArray(err.details)) {
        const map: Errors = {};
        for (const d of err.details as { path: string; message: string }[]) map[d.path] = d.message;
        setErrors(map);
        const first = Object.keys(map)[0]?.split(".")[0];
        go(STEP_OF[first] ?? 0);
        const firstPath = Object.keys(map)[0] ?? "";
        const n = Object.keys(map).length;
        setSummary(`${n === 1 ? "One answer needs" : `${n} answers need`} attention. Step ${(STEP_OF[first] ?? 0) + 1}, ${STEPS[STEP_OF[first] ?? 0]}: ${map[firstPath]}.`);
      } else setToast({ msg: err.message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  const showDemo = status.current === 0 && !props.draft && !form.company.name;

  /* ---------- confirmed view ---------- */
  if (!editing && props.current) {
    const c = props.current;
    return (
      <main className="main single">
        <div className="work">
          <div className="statusline">
            <StatusTag status={status} />
            <span>Confirmed by you. Your answers are stored as founder evidence ({props.evidenceCount} sources).</span>
            <div className="actions">
              <button className="btn secondary" onClick={() => { setForm(merge(c)); setEditing(true); setStep(0); }}>Edit answers</button>
              <Link className="btn" href="/business?draft=1">Continue to My business <ArrowRight size={16} aria-hidden /></Link>
            </div>
          </div>
          <h1 className="page-title">Onboarding</h1>
          <p className="page-sub">{c.company.name}{c.synthetic ? " · synthetic demo data" : ""}. If you change an answer, only the drafts that used it are marked out of date.</p>
          <Summary c={c} />
        </div>
      </main>
    );
  }

  /* ---------- form ---------- */
  const fieldErr = (p: string) => errors[p];
  return (
    <main className="main single">
      <div className="work">
        <div className="statusline">
          <StatusTag status={status} />
          <span>{status.current ? `Editing answers. Confirming creates r${status.current + 1}.` : "Tell Offscript about the company. Nothing is generated until you confirm."}</span>
          <div className="actions">
            {status.current > 0 && <button className="btn secondary" onClick={() => setEditing(false)}>Cancel editing</button>}
          </div>
        </div>
        <h1 className="page-title" ref={headingRef} tabIndex={-1}>Onboarding</h1>
        <p className="page-sub">Five short steps. Answers save as you type, so you can leave and come back.</p>

        {showDemo && (
          <div className="notice">
            <div>
              <p><strong>No company to hand?</strong> Load Cadence, a fictional student startup. Every name, quote and number in it is synthetic and labelled that way.</p>
              <p style={{ marginTop: 8 }}>
                <button className="btn secondary small" onClick={loadDemo} disabled={busy}>Fill with the fictional example</button>
              </p>
            </div>
          </div>
        )}

        {summary && (
          <div className="notice revoked" role="alert">
            <p><strong>Not confirmed yet.</strong> {summary} Fix it, then confirm again from step 5.</p>
          </div>
        )}

        <nav className="steps-nav" aria-label="Onboarding steps">
          {STEPS.map((s, i) => (
            <button key={s} aria-current={i === step ? "step" : undefined} onClick={() => go(i)}>
              {i + 1}. {s}
            </button>
          ))}
        </nav>

        {step === 0 && (
          <section aria-label="Company">
            <Field id="company.name" label="Company name" error={fieldErr("company.name")}>
              <input id="company.name" className="input" value={form.company.name} aria-invalid={!!fieldErr("company.name")} onChange={(e) => update((f) => { f.company.name = e.target.value; })} />
            </Field>
            <Field id="company.oneLiner" label="What it does, in one line" hint="Plain words. What would you tell a friend?" error={fieldErr("company.oneLiner")}>
              <input id="company.oneLiner" className="input" value={form.company.oneLiner} aria-invalid={!!fieldErr("company.oneLiner")} onChange={(e) => update((f) => { f.company.oneLiner = e.target.value; })} />
            </Field>
            <Field id="company.product" label="The product" hint="How it works and what it does today. Facts only, no aspirations." error={fieldErr("company.product")}>
              <textarea id="company.product" className="textarea" rows={5} value={form.company.product} aria-invalid={!!fieldErr("company.product")} onChange={(e) => update((f) => { f.company.product = e.target.value; })} />
            </Field>
            <Field id="company.stage" label="Stage">
              <select id="company.stage" className="select" value={form.company.stage} onChange={(e) => update((f) => { f.company.stage = e.target.value as Onboarding["company"]["stage"]; })}>
                <option value="idea">Idea</option>
                <option value="prototype">Prototype</option>
                <option value="launched">Launched</option>
                <option value="revenue">Earning revenue</option>
              </select>
            </Field>
            <Field id="company.website" label="Website (optional)" hint="Stored for reference only. Offscript does not fetch websites in this version.">
              <input id="company.website" className="input" type="url" inputMode="url" value={form.company.website} onChange={(e) => update((f) => { f.company.website = e.target.value; })} />
            </Field>
          </section>
        )}

        {step === 1 && (
          <section aria-label="Founder">
            <Field id="founder.name" label="Founder name" error={fieldErr("founder.name")}>
              <input id="founder.name" className="input" value={form.founder.name} aria-invalid={!!fieldErr("founder.name")} onChange={(e) => update((f) => { f.founder.name = e.target.value; })} />
            </Field>
            <Field id="founder.background" label="Background and how this started" hint="Real events only. Offscript never invents founder history." error={fieldErr("founder.background")}>
              <textarea id="founder.background" className="textarea" rows={5} value={form.founder.background} aria-invalid={!!fieldErr("founder.background")} onChange={(e) => update((f) => { f.founder.background = e.target.value; })} />
            </Field>
            <Field id="founder.whyNow" label="Why now? (optional)">
              <textarea id="founder.whyNow" className="textarea" rows={3} value={form.founder.whyNow} onChange={(e) => update((f) => { f.founder.whyNow = e.target.value; })} />
            </Field>
          </section>
        )}

        {step === 2 && (
          <section aria-label="Goals and audience">
            <fieldset className="field" style={{ border: 0, padding: 0, margin: "0 0 24px" }}>
              <legend>Objectives for your content</legend>
              <p className="hint" style={{ marginBottom: 8 }}>Up to six. What should content achieve for the business?</p>
              <div className="list-input">
                {form.objectives.map((o, i) => (
                  <div className="li" key={i}>
                    <label className="sr-only" htmlFor={`obj-${i}`}>Objective {i + 1}</label>
                    <input id={`obj-${i}`} className="input" value={o} onChange={(e) => update((f) => { f.objectives[i] = e.target.value; })} />
                    {form.objectives.length > 1 && (
                      <button className="btn secondary small" aria-label={`Remove objective ${i + 1}`} onClick={() => update((f) => { f.objectives.splice(i, 1); })}><Trash2 size={14} aria-hidden /></button>
                    )}
                  </div>
                ))}
              </div>
              {form.objectives.length < 6 && (
                <p style={{ marginTop: 8 }}><button className="btn secondary small" onClick={() => update((f) => { f.objectives.push(""); })}><Plus size={14} aria-hidden /> Add objective</button></p>
              )}
              {fieldErr("objectives") && <p className="err">{fieldErr("objectives")}</p>}
            </fieldset>
            <Field id="audience.description" label="Who you serve" hint="Your current view. My audience will keep this separate from what customers actually said." error={fieldErr("audience.description")}>
              <textarea id="audience.description" className="textarea" rows={4} value={form.audience.description} aria-invalid={!!fieldErr("audience.description")} onChange={(e) => update((f) => { f.audience.description = e.target.value; })} />
            </Field>
          </section>
        )}

        {step === 3 && (
          <section aria-label="Time budget">
            <p className="page-sub" style={{ marginTop: 0 }}>Be honest about the time you really have. Every later plan has to fit inside it.</p>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
              <NumField id="film" label="Filming, minutes per week" value={form.timeBudget.filmingMinutesPerWeek} onChange={(v) => update((f) => { f.timeBudget.filmingMinutesPerWeek = v; })} />
              <NumField id="edit" label="Editing, minutes per week" value={form.timeBudget.editingMinutesPerWeek} onChange={(v) => update((f) => { f.timeBudget.editingMinutesPerWeek = v; })} />
              <NumField id="posts" label="Posts per week" value={form.timeBudget.postsPerWeek} onChange={(v) => update((f) => { f.timeBudget.postsPerWeek = v; })} />
            </div>
            <div style={{ maxWidth: 680 }}>
              <Capacity filming={form.timeBudget.filmingMinutesPerWeek} editing={form.timeBudget.editingMinutesPerWeek} />
            </div>
          </section>
        )}

        {step === 4 && (
          <section aria-label="Review" className="review">
            <p className="page-sub" style={{ marginTop: 0 }}>Check these answers. Confirming saves them as revision {status.current + 1} and makes each one a citable founder source.</p>
            {form.synthetic && <p className="notice"><span className="tag tag-synthetic">Synthetic</span> This is fictional demo data.</p>}
            <Summary c={form} errors={errors} />
          </section>
        )}

        <div className="form-foot">
          <span className="saved" aria-live="polite">
            {saving === "saving" ? "Saving draft…" : saving === "error" ? "Draft not saved. Check the server." : savedAt ? <>Draft saved <Time iso={savedAt} style="time" /></> : "Not saved yet"}
          </span>
          {step > 0 && <button className="btn secondary" onClick={() => go(step - 1)}><ArrowLeft size={16} aria-hidden /> Back</button>}
          {step < 4 ? (
            <button className="btn" onClick={() => go(step + 1)}>Continue <ArrowRight size={16} aria-hidden /></button>
          ) : (
            <button className="btn go" onClick={confirm} disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <Check size={16} aria-hidden />} Save my answers
            </button>
          )}
        </div>
      </div>
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </main>
  );
}

function Field(p: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={p.id}>{p.label}</label>
      {p.hint && <p className="hint" id={`${p.id}-hint`}>{p.hint}</p>}
      {p.children}
      {p.error && <p className="err" role="alert">{p.error}</p>}
    </div>
  );
}

function NumField(p: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="field">
      <label htmlFor={p.id}>{p.label}</label>
      <input id={p.id} className="input input-num" type="number" min={0} max={2400} inputMode="numeric" value={Number.isFinite(p.value) ? p.value : 0} onChange={(e) => p.onChange(Math.max(0, Math.min(2400, Math.round(Number(e.target.value) || 0))))} />
    </div>
  );
}

function Summary({ c, errors = {} }: { c: Onboarding; errors?: Errors }) {
  const objectives = c.objectives.filter((o) => o.trim());
  const bad = (prefix: string) => Object.keys(errors).some((k) => k.startsWith(prefix));
  const dt = (prefix: string, label: string) => <dt className={bad(prefix) ? "bad" : undefined}>{label}{bad(prefix) && <span className="sr-only"> (needs attention)</span>}</dt>;
  return (
    <div className="review">
      <dl>
        {dt("company", "Company")}<dd>{c.company.name || <em>Missing</em>}: {c.company.oneLiner || <em>no one-liner</em>} · {c.company.stage}</dd>
        {dt("company.product", "Product")}<dd>{c.company.product || <em>Missing</em>}</dd>
        {dt("founder", "Founder")}<dd>{c.founder.name || <em>Missing</em>}: {c.founder.background || <em>no background</em>}</dd>
        {c.founder.whyNow && (<><dt>Why now</dt><dd>{c.founder.whyNow}</dd></>)}
        {dt("objectives", "Objectives")}<dd>{objectives.length ? <ul>{objectives.map((o, i) => <li key={i}>{o}</li>)}</ul> : <em>Missing</em>}</dd>
        {dt("audience", "Audience")}<dd>{c.audience.description || <em>Missing</em>}</dd>
        <dt>Time budget</dt><dd><Capacity filming={c.timeBudget.filmingMinutesPerWeek} editing={c.timeBudget.editingMinutesPerWeek} /><span className="cap-note">{c.timeBudget.postsPerWeek} posts per week</span></dd>
      </dl>
    </div>
  );
}
