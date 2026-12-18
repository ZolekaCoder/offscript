"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export function ResetWorkspace() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <button className="btn danger" onClick={() => setOpen(true)}>Reset workspace…</button>;
  return (
    <div className="notice revoked" style={{ display: "block" }}>
      <p><strong>This deletes every revision, approval, source and usage log.</strong> It cannot be undone.</p>
      <div className="field" style={{ marginTop: 12 }}>
        <label htmlFor="reset">Type RESET to confirm</label>
        <input id="reset" className="input" style={{ maxWidth: 220 }} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </div>
      {err && <p className="err">{err}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn danger" disabled={typed !== "RESET"} onClick={async () => {
          try { await api("/api/workspace", "POST", { action: "reset", confirm: typed }); window.location.href = "/onboarding"; }
          catch (e) { setErr((e as Error).message); }
        }}>Delete everything</button>
        <button className="btn secondary" onClick={() => { setOpen(false); setTyped(""); }}>Keep my data</button>
      </div>
    </div>
  );
}
