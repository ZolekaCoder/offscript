"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Settings } from "lucide-react";
import type { DocKind, DocStatus, Workspace } from "@/core/repo";
import { PLAIN_LABEL, plainState } from "./StatusTag";

export const JOURNEY: { href: string; label: string; kind: DocKind; thread: string }[] = [
  { href: "/business", label: "My business", kind: "brand", thread: "th-strategy" },
  { href: "/audience", label: "My audience", kind: "audience", thread: "th-strategy" },
  { href: "/story", label: "Story Studio", kind: "story", thread: "th-story" },
  { href: "/ideas", label: "Content ideas", kind: "concepts", thread: "th-ideas" },
  { href: "/production", label: "Production", kind: "plan", thread: "th-film" },
];

export function Rail(props: { workspace: Workspace; statuses: Record<DocKind, DocStatus>; provider: { ok: boolean; detail: string } }) {
  const path = usePathname();
  const { workspace, statuses, provider } = props;
  const answersDone = statuses.onboarding.state === "approved";
  const item = (href: string, label: string, thread: string, state: string, cls: string) => (
    <Link key={href} href={href} className={thread} aria-current={path.startsWith(href) ? "page" : undefined}>
      <i className="dot" aria-hidden />
      <span>
        <span className="nav-label">{label}</span>
        <span className={`nav-state ${cls}`}>{state}</span>
      </span>
    </Link>
  );
  return (
    <header className="rail">
      <Link href="/" className="brand">Offscript</Link>
      <p className="project-name">
        <strong>{workspace.name}</strong>
        {workspace.synthetic && <span className="example-flag">Example · fictional data</span>}
      </p>
      <nav className="nav" aria-label="Your journey">
        <Link href="/" className="th-strategy"><Home size={12} aria-hidden style={{ marginTop: 4 }} /><span><span className="nav-label">Home</span><span className="nav-state">All projects</span></span></Link>
        <div className="nav-sep" />
        {item("/onboarding", "Your answers", "th-strategy", answersDone ? "Saved" : "Start here", answersDone ? "approved" : "review")}
        {JOURNEY.map((n) => {
          const p = plainState(statuses[n.kind]);
          const label = n.kind === "plan" && p === "approved" ? "Approved" : PLAIN_LABEL[p];
          return item(n.href, n.label, n.thread, label, p === "approved" ? "approved" : p === "empty" ? "" : p === "review" ? "review" : "outdated");
        })}
      </nav>
      <div className="rail-foot">
        <Link href="/settings" title={provider.detail}>
          <span className={`ai-dot ${provider.ok ? "ok" : "down"}`} aria-hidden /> {provider.ok ? "AI ready" : "AI unavailable"}
        </Link>
        <Link href="/settings" className="hide-sm"><Settings size={13} aria-hidden /> Settings and records</Link>
      </div>
    </header>
  );
}
