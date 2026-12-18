"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, History as HistoryIcon, Loader2, PencilLine, RotateCcw, ShieldAlert, XCircle } from "lucide-react";
import type { DocStatus } from "@/core/repo";
import { Cleared, StatusTag, plainState } from "./StatusTag";
import { Time } from "./Time";


export function StatusLine(props: {
  status: DocStatus;
  approvedAt?: { at: string; by: string } | null;
  author?: "human" | "ai";
  editing: boolean;
  busy: null | "generate" | "save" | "approve" | "reject";
  canGenerate: boolean;
  generateLabel?: string;
  /** What approving this lets the founder do next, in plain words. */
  unlocks?: string;
  onReject?: (note: string) => void;
  onEdit?: () => void;
  onCancel: () => void;
  onSave: () => void;
  onGenerate: (payload?: unknown) => void;
  onApprove: () => void;
}) {
  const { status, editing, busy } = props;
  if (editing) {
    return (
      <div className="statusline" role="region" aria-label="Editing">
        <span className="state state-review">Editing</span>
        <span className="say">Saving keeps the old version in history{status.approved ? " and asks you to approve the new one" : ""}.</span>
        <div className="actions">
          <button className="btn secondary" onClick={props.onCancel} disabled={!!busy}>Cancel</button>
          <button className="btn" onClick={props.onSave} disabled={!!busy}>
            {busy === "save" ? <Loader2 size={16} className="spin" aria-hidden /> : null} Save changes
          </button>
        </div>
      </div>
    );
  }
  if (status.state === "empty") return null;
  const p = plainState(status);
  const say =
    p === "approved"
      ? <><strong>You approved this version{props.approvedAt ? ` on ${new Date(props.approvedAt.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}.</strong> {props.unlocks ?? ""}</>
      : p === "outdated"
        ? <><strong>Something this relies on has changed.</strong> Redraft or edit it before approving.</>
        : p === "sent-back"
          ? <><strong>You sent this back.</strong> Redraft or edit it.</>
          : <><strong>{props.author === "ai" ? "AI draft, waiting for you." : "Your edit, waiting for approval."}</strong> Read it, change anything, then approve.</>;
  return (
    <div className="statusline" role="region" aria-label="Review">
      <StatusTag status={status} />
      <span className="say">{say}</span>
      <div className="actions">
        <button className="btn secondary" onClick={() => props.onGenerate()} disabled={!!busy || !props.canGenerate} title={props.canGenerate ? "Ask the AI for a fresh draft. The current version stays in history." : "AI is unavailable"}>
          {busy === "generate" ? <Loader2 size={16} className="spin" aria-hidden /> : <RotateCcw size={16} aria-hidden />} {props.generateLabel ?? "Redraft"}
        </button>
        {props.onEdit && (<button className="btn secondary" onClick={props.onEdit} disabled={!!busy}><PencilLine size={16} aria-hidden /> Edit</button>)}
        {status.state === "draft" && props.onReject && !status.rejected && (
          <RejectButton onReject={props.onReject} busy={!!busy} />
        )}
        {status.state === "draft" && (
          <button className="btn go" onClick={props.onApprove} disabled={!!busy || status.stale.length > 0} title={status.stale.length ? "Something this relies on has changed. Redraft or edit first." : "Approve exactly this version"}>
            {busy === "approve" ? <Loader2 size={16} className="spin" aria-hidden /> : <Check size={16} aria-hidden />} Approve
          </button>
        )}
      </div>
    </div>
  );
}

function RejectButton({ onReject, busy }: { onReject: (note: string) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (!open) return <button className="btn danger" onClick={() => setOpen(true)} disabled={busy}><XCircle size={16} aria-hidden /> Send back</button>;
  return (
    <form className="reject-form" onSubmit={(e) => { e.preventDefault(); if (note.trim()) { onReject(note.trim()); setOpen(false); setNote(""); } }}>
      <label htmlFor="reject-note" className="sr-only">What is wrong with this draft?</label>
      <input id="reject-note" className="input" placeholder="What's wrong? e.g. it mentions feedback we never got" value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
      <button className="btn danger" type="submit" disabled={!note.trim() || busy}>Send back</button>
      <button className="btn secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}

export function Notices({ status }: { status: DocStatus }) {
  return (
    <>
      {status.revoked && !status.stale.length && (
        <div className="notice warn" role="status">
          <ShieldAlert size={18} aria-hidden />
          <p><strong>Your earlier approval no longer applies.</strong> {status.revoked.reason}. Check this version and approve it when you are happy.</p>
        </div>
      )}
      {status.stale.length > 0 && (
        <div className="notice warn" role="status">
          <AlertTriangle size={18} aria-hidden />
          <div>
            <p><strong>{status.stale.length === 1 ? "One thing" : `${status.stale.length} things`} this relies on {status.stale.length > 1 ? "have" : "has"} changed.</strong> Only these are affected; everything else still holds.</p>
            <ul className="stale-list">
              {status.stale.slice(0, 5).map((s) => (
                <li key={s.key}><span className="change">{s.change === "removed" ? "Removed:" : "Changed:"}</span> {s.label}</li>
              ))}
              {status.stale.length > 5 && <li>…and {status.stale.length - 5} more</li>}
            </ul>
          </div>
        </div>
      )}
      {status.rejected && (
        <div className="notice revoked" role="status">
          <XCircle size={18} aria-hidden />
          <p><strong>You sent this back:</strong> “{status.rejected.note}” Redraft or edit to address it.</p>
        </div>
      )}
    </>
  );
}

export function Generating({ what }: { what: string }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="generating card" role="status" aria-live="polite">
      <p>
        <strong>Drafting {what} from your answers… {secs}s.</strong> The AI runs on this computer, so this usually takes one to two minutes. What you have now stays as it is until the new draft passes its checks.
      </p>
      {[92, 78, 85, 60, 88, 70].map((w, i) => (
        <div key={i} className="bar-skel" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

/** Full version history and approvals: kept for inspection, folded away by default. */
export function History(props: {
  history: { number: number; author: "human" | "ai"; note: string; created_at: string }[];
  approvals: { revision_number: number; approved_at: string; revoked_at: string | null; revoked_reason: string | null; approver: string }[];
}) {
  if (!props.history.length) return null;
  return (
    <details className="history">
      <summary><History16 /> Version history and approvals ({props.history.length})</summary>
      <div className="history-body table-wrap">
        <table className="table">
          <thead>
            <tr><th>Version</th><th>Made by</th><th>Note</th><th>Created</th><th>Approval</th></tr>
          </thead>
          <tbody>
            {props.history.map((h) => {
              const a = props.approvals.find((x) => x.revision_number === h.number);
              return (
                <tr key={h.number}>
                  <td className="mono">r{h.number}</td>
                  <td>{h.author === "ai" ? "AI draft" : "You"}</td>
                  <td>{h.note}</td>
                  <td><Time iso={h.created_at} /></td>
                  <td>{a ? (a.revoked_at ? <><s className="struck">Approved</s> then withdrawn: {a.revoked_reason}</> : <Cleared at={a.approved_at} by={a.approver} />) : "Not approved"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function History16() {
  return <HistoryIcon size={16} aria-hidden />;
}

export function ProviderDown({ detail }: { detail: string }) {
  return (
    <div className="notice revoked" role="alert">
      <ShieldAlert size={18} aria-hidden />
      <div>
        <p><strong>The AI isn't running, so nothing new can be drafted.</strong> {detail}</p>
        <p>Offscript never swaps in example content or a paid service. You can still edit and approve what you have. Details are in Settings.</p>
      </div>
    </div>
  );
}
