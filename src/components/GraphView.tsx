"use client";
import { useMemo, useState } from "react";
import type { ItemView } from "./Inspector";

const LANES: { type: string; label: string }[] = [
  { type: "evidence", label: "Sources" },
  { type: "claim", label: "Claims" },
  { type: "segment", label: "Segments" },
  { type: "chapter", label: "Chapters" },
  { type: "concept", label: "Concepts" },
];
const FILL: Record<string, string> = { research: "var(--hl-research)", founder: "var(--hl-founder)", hypothesis: "var(--hl-hypo)" };

/** Knowledge graph drawn in typed lanes (left = evidence, right = content). Hover or focus a node to trace its edges. */
export function GraphView({ graph, highlight }: { graph: { nodes: ItemView[]; edges: { from: string; rel: string; to: string }[] }; highlight: string[] }) {
  const [focus, setFocus] = useState<string | null>(null);
  const lanes = LANES.map((l) => ({ ...l, nodes: graph.nodes.filter((n) => n.type === l.type) })).filter((l) => l.nodes.length);
  const W = 960, laneW = W / lanes.length, rowH = 18;
  const H = Math.max(...lanes.map((l) => l.nodes.length)) * rowH + 40;
  const pos = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    lanes.forEach((l, li) => l.nodes.forEach((n, i) => m.set(n.key, { x: li * laneW + laneW / 2, y: 34 + i * rowH + (H - 40 - l.nodes.length * rowH) / 2 })));
    return m;
  }, [lanes, laneW, H]);
  const lit = new Set(highlight);
  const active = focus ? new Set([focus, ...graph.edges.filter((e) => e.from === focus || e.to === focus).flatMap((e) => [e.from, e.to])]) : null;
  const edges = graph.edges.filter((e) => pos.has(e.from) && pos.has(e.to));
  const focused = focus ? graph.nodes.find((n) => n.key === focus) : null;

  return (
    <section className="graph" aria-label="Knowledge graph">
      <h2 className="label-caps">Knowledge graph · {graph.nodes.length} nodes · {graph.edges.length} typed edges</h2>
      <p className="cap-note">{focused ? <><strong>{focused.label}</strong>: {focused.text.slice(0, 160)}</> : "Hover or tab to a node to trace what it connects to. Highlighted nodes are the sources of the selected beat."}</p>
      <div className="graph-scroll">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Graph with ${graph.nodes.length} nodes in ${lanes.length} lanes. A text list follows.`}>
          {lanes.map((l, li) => (
            <text key={l.type} x={li * laneW + laneW / 2} y={14} textAnchor="middle" className="g-lane">{l.label} ({l.nodes.length})</text>
          ))}
          {edges.map((e, i) => {
            const a = pos.get(e.from)!, b = pos.get(e.to)!;
            const on = active ? active.has(e.from) && active.has(e.to) && (e.from === focus || e.to === focus) : lit.has(e.to) || lit.has(e.from);
            return <path key={i} d={`M${a.x},${a.y} C${(a.x + b.x) / 2},${a.y} ${(a.x + b.x) / 2},${b.y} ${b.x},${b.y}`} className={on ? "g-edge on" : "g-edge"} />;
          })}
          {lanes.flatMap((l) => l.nodes).map((n) => {
            const p = pos.get(n.key)!;
            const on = lit.has(n.key) || active?.has(n.key);
            return (
              <g key={n.key} tabIndex={0} onMouseEnter={() => setFocus(n.key)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(n.key)} onBlur={() => setFocus(null)} className="g-node">
                <title>{n.label}</title>
                <circle cx={p.x} cy={p.y} r={on ? 6.5 : 4.5} fill={FILL[n.basis ?? ""] ?? "var(--panel)"} stroke={on ? "var(--rail)" : "var(--line-strong)"} strokeWidth={on ? 2 : 1} />
              </g>
            );
          })}
        </svg>
      </div>
      <details className="retrieved">
        <summary>Graph as a list ({edges.length} edges)</summary>
        <ul className="edge-list">
          {edges.map((e, i) => {
            const a = graph.nodes.find((n) => n.key === e.from), b = graph.nodes.find((n) => n.key === e.to);
            return <li key={i}>{a?.label} <span className="mono">{e.rel}</span> {b?.label}</li>;
          })}
        </ul>
      </details>
    </section>
  );
}
