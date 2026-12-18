import { VERIFIED_MODELS, listRuns, providerConfig } from "@/core";
import { usageTotals } from "@/core/repo";
import { ResetWorkspace } from "@/components/ResetWorkspace";
import { Time } from "@/components/Time";
import { providerStatus } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI & data · Offscript" };

export default async function SettingsPage() {
  const provider = await providerStatus();
  const cfg = providerConfig();
  const t = usageTotals();
  const runs = listRuns(50);
  return (
    <main className="main single">
      <div className="work">
        <div className="statusline">
          <span className={`tag ${provider.ok ? "tag-approved" : "tag-revoked"}`}>{provider.ok ? "AI available" : "AI unavailable"}</span>
          <span>{provider.detail}</span>
        </div>
        <h1 className="page-title">AI &amp; data</h1>
        <p className="page-sub">Offscript only calls models in its verified free registry. If the configured model is not listed or not running, generation stops. There is no paid fallback.</p>

        <section className="history" style={{ marginTop: 0 }} aria-label="Runtime model">
          <h2 className="label-caps">Runtime model</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Provider</th><th>Model</th><th>Licence</th><th>Cost</th><th>Verified</th><th>In use</th></tr></thead>
              <tbody>
                {VERIFIED_MODELS.map((m) => (
                  <tr key={m.model}>
                    <td>{m.provider}</td>
                    <td className="mono">{m.model}</td>
                    <td>{m.licence}</td>
                    <td>{m.cost}</td>
                    <td>{m.verifiedOn}<br /><span className="cap-note">{m.verification}</span></td>
                    <td>{cfg.provider === m.provider && cfg.model === m.model ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cap-note" style={{ marginTop: 8 }}>Configured: <span className="mono">{cfg.provider} / {cfg.model}</span> at <span className="mono">{cfg.baseUrl}</span>. Embeddings and rerankers are not used in Phase 1.</p>
        </section>

        <section className="history" aria-label="Usage log">
          <h2 className="label-caps">Usage log</h2>
          <p className="stat-line">
            <span><strong>{t.calls}</strong> model calls in {t.runs} runs</span>
            <span><strong>{t.ok}</strong> succeeded · <strong>{t.failed}</strong> failed or blocked</span>
            <span><strong>{t.prompt_tokens.toLocaleString("en")}</strong> prompt + <strong>{t.completion_tokens.toLocaleString("en")}</strong> completion tokens</span>
            <span><strong>{(t.duration_ms / 1000).toFixed(1)}</strong> s model time</span>
          </p>
          {runs.length === 0 ? (
            <p className="empty-note">No model calls yet. Each draft you generate is logged here with its provider, model, token counts (as reported by Ollama, or labelled estimates), duration and any failure.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>When</th><th>Tool</th><th>Model</th><th>Result</th><th>Calls</th><th>Tokens</th><th>Duration</th><th>Error</th></tr></thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td><Time iso={r.created_at} /></td>
                      <td className="mono">{r.tool}</td>
                      <td className="mono">{r.provider}/{r.model}</td>
                      <td>{r.status === "ok" ? "OK" : r.status === "invalid_output" ? "Invalid output" : r.status === "blocked" ? "Blocked" : "Error"}</td>
                      <td>{r.attempts}</td>
                      <td>{r.prompt_tokens ?? "–"} + {r.completion_tokens ?? "–"} <span className="cap-note">({r.token_source})</span></td>
                      <td>{(r.duration_ms / 1000).toFixed(1)} s</td>
                      <td>{r.error ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="history" aria-label="Workspace data">
          <h2 className="label-caps">Workspace data</h2>
          <p className="page-sub" style={{ margin: "0 0 16px" }}>Stored locally in SQLite at <span className="mono">data/offscript.db</span>. Nothing leaves this machine except calls to your local Ollama.</p>
          <ResetWorkspace />
        </section>
      </div>
    </main>
  );
}
