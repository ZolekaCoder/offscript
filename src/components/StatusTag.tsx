import type { DocStatus } from "@/core/repo";

/** One plain-language workflow state per document. Revision numbers live in history, not here. */
export type Plain = "approved" | "review" | "outdated" | "sent-back" | "empty";

export function plainState(s: DocStatus): Plain {
  if (s.state === "approved") return "approved";
  if (s.state === "empty") return "empty";
  if (s.stale.length) return "outdated";
  if (s.rejected) return "sent-back";
  return "review";
}

export const PLAIN_LABEL: Record<Plain, string> = {
  approved: "Approved",
  review: "Needs your review",
  outdated: "Out of date",
  "sent-back": "Sent back",
  empty: "Not started",
};

export function StatusTag({ status }: { status: DocStatus }) {
  const p = plainState(status);
  return <span className={`state state-${p}`}>{PLAIN_LABEL[p]}</span>;
}

/** Who approved and when (history detail). */
export function Cleared({ at, by }: { revision?: number; at: string; by: string }) {
  const d = new Date(at);
  const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return <span className="cleared">Approved {day} by {by}</span>;
}
