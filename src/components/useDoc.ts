"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DocStatus } from "@/core/repo";
import { api } from "@/lib/client";

export function useDoc(kind: "brand" | "audience" | "story" | "concepts" | "plan", status: DocStatus) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "generate" | "save" | "approve" | "reject">(null);
  const [toast, setToast] = useState<{ msg: string; kind?: "error" } | null>(null);

  async function run<T>(what: "generate" | "save" | "approve" | "reject", fn: () => Promise<T>, ok: (r: T) => string) {
    setBusy(what);
    try {
      const r = await fn();
      setToast({ msg: ok(r) });
      router.refresh();
      return true;
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
      router.refresh();
      return false;
    } finally {
      setBusy(null);
    }
  }

  return {
    busy,
    toast,
    clearToast: () => setToast(null),
    generate: (raw?: unknown) => {
      // Ignore click events passed straight from onClick handlers.
      const payload = raw && typeof raw === "object" && "nativeEvent" in raw ? undefined : raw;
      return run("generate", () => api<{ revision: number; generated?: number; run: { prompt_tokens: number; completion_tokens: number; duration_ms: number } }>(`/api/docs/${kind}/generate`, "POST", payload), (r) =>
        kind === "plan"
          ? `Plan r${r.revision} ready${r.generated ? ` · scripts written for ${r.generated} new item${r.generated > 1 ? "s" : ""}` : " · no model call needed"}`
          : `Draft r${r.revision} ready · ${r.run.prompt_tokens + r.run.completion_tokens} tokens · ${(r.run.duration_ms / 1000).toFixed(0)}s`);
    },
    reject: (note: string) => run("reject", () => api(`/api/docs/${kind}/reject`, "POST", { revision: status.current, note }), () => `Rejected r${status.current}. Your note is kept with it.`),
    save: (content: unknown) =>
      run("save", () => api<{ revision: number }>(`/api/docs/${kind}/revisions`, "POST", { content, expectedCurrent: status.current }), (r) => `Saved as r${r.revision}. It needs your approval.`),
    approve: () => run("approve", () => api(`/api/docs/${kind}/approve`, "POST", { revision: status.current }), () => `Approved r${status.current}.`),
  };
}
