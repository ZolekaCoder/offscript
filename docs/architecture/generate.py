"""Generates docs/architecture.drawio and docs/architecture.svg from one layout, so both always match.
Run: python3 docs/architecture/generate.py   (no dependencies)
Every box names code that exists in src/ (paths in labels)."""
from xml.sax.saxutils import escape

def qa(t):
    return escape(t, {'"': "&quot;"})
import os

W, H = 1900, 1120
NAVY, BLUE, MID, GREY, LINE, INK, WHITE = "#1b2a4a", "#2f5d9e", "#5b7fb8", "#eef1f5", "#9aa5b4", "#1f2733", "#ffffff"
STYLE = {  # kind -> (fill, stroke, font colour, dashed)
    "human": ("#ffffff", NAVY, NAVY, False),
    "ui": ("#ffffff", "#7d8794", INK, False),
    "api": ("#ffffff", "#7d8794", INK, False),
    "ai": ("#e7eefa", BLUE, NAVY, False),
    "det": ("#ffffff", "#4a5563", INK, False),
    "gov": ("#f4f5f7", NAVY, NAVY, False),
    "store": ("#ffffff", NAVY, NAVY, False),
    "infra": ("#e7eefa", BLUE, NAVY, False),
}

# boundaries: (x, y, w, h, title)
ZONES = [
    (20, 70, 330, 1000, "Clients"),
    (370, 70, 300, 1000, "API boundary · src/app/api"),
    (690, 70, 860, 1000, "Shared core · src/core (used by web and CLI)"),
    (1570, 70, 310, 1000, "Local infrastructure (no paid services)"),
]
SUBZONES = [
    (710, 110, 820, 300, "Agent orchestration · src/core/ai"),
    (710, 430, 820, 300, "Deterministic processing · src/core/algo, validate.ts"),
    (710, 750, 820, 300, "Provenance, versioning & approval · src/core/repo.ts"),
]

# nodes: id -> (x, y, w, h, kind, title, lines)
N = {
    "founder": (45, 110, 280, 70, "human", "Founder (human)", ["Answers, reviews, approves, finalises"]),
    "web": (45, 245, 280, 330, "ui", "Web app · Next.js 16 / React 19", [
        "Home: projects, example project",
        "Your answers (onboarding form)",
        "My business · My audience",
        "  claims labelled by evidence basis",
        "Story Studio · knowledge graph view",
        "Content ideas + The Creative Edit",
        "  keep / pass review, undo",
        "Production: filming sessions,",
        "  schedule, scripts, finalise",
        "Settings: models, runs, tokens",
    ]),
    "cli": (45, 590, 280, 120, "ui", "CLI · src/cli/offscript.ts", [
        "doctor · demo · plan · impact", "history · validate · usage · models", "approval only on TTY 'y' or --yes"]),
    "decide": (45, 765, 280, 290, "human", "Human decision checkpoints", [
        "1  Confirm onboarding answers",
        "2  Approve / send back each draft",
        "   (exact revision only)",
        "3  Edit claims, story, selection",
        "4  Creative Edit: keep or pass",
        "5  Approve production plan",
        "6  Finalise plan (all 6 approved,",
        "   budget re-verified)",
    ]),
    "routes": (390, 110, 260, 600, "api", "JSON API (handle(): typed errors)", [
        "/api/projects  create · open · example",
        "/api/onboarding  autosave · confirm",
        "/api/docs/[kind]/generate",
        "/api/docs/[kind]/revisions",
        "/api/docs/[kind]/approve",
        "/api/docs/[kind]/reject",
        "/api/concepts/selection",
        "/api/plan/finalise  check · finalise",
        "/api/evidence  add · retract",
        "/api/impact  what depends on this",
        "/api/state · /api/workspace",
        "",
        "Current project: httpOnly cookie",
        "Errors → 409 stale · 412 precondition",
        "  422 validation · 502 invalid output",
        "  503 model unavailable",
    ]),
    "guard": (390, 830, 260, 160, "det", "State-machine guards", [
        "requireApproved(): a stage runs only", "on approved upstream documents", "Per-project, per-kind locks", "Valid state kept on any failure"]),
    "runtool": (730, 150, 300, 240, "ai", "runTool() agent loop", [
        "Bounded tool call per stage", "JSON schema from Zod (z.toJSONSchema)",
        "Validate → retry with error (max 2)", "Untrusted DATA block, cite-only rules",
        "Log provider, model, tokens,", "duration, failures (agent_runs)"]),
    "tools": (1050, 150, 460, 240, "ai", "Workflow stages (tools)", [
        "draft_brand_dna      → My business",
        "analyse_audience     → My audience",
        "construct_narrative  → story chapters (1 call)",
        "explore_creative_space → 10–12 ideas (1 call)",
        "embed_concepts       → vectors (1 call)",
        "write_production_notes → scripts, shots",
        "   (only for plan items without a script)",
    ]),
    "graph": (730, 470, 240, 240, "det", "Knowledge graph + GraphRAG", [
        "Typed nodes: evidence, claims,", "segments, objectives, company",
        "BM25 seeds (4) → 2-hop BFS", "decay 0.55, budget 8 / chapter",
        "Only retrieved facts reach", "the story prompt"]),
    "verify": (990, 600, 240, 110, "det", "Claim verification", [
        "Strip invented citations", "Basis from real sources", "Lexical support < 0.45 → weak"]),
    "mmr": (990, 470, 240, 110, "det", "Semantic similarity + MMR", [
        "Cosine on embeddings, λ 0.7", "TF-IDF fallback, labelled", "Diversity measured, not claimed"]),
    "opt": (1250, 470, 260, 140, "det", "Production optimiser", [
        "Exact search ≤ 16 ideas, else greedy", "Shared filming counted once",
        "verifyPlan() re-checks budget", "Deterministic replan: no model call"]),
    "valid": (1250, 630, 260, 80, "det", "validateWorkspace()", ["34 invariants: schemas, approvals,", "citations, budgets, snapshots"]),
    "revs": (730, 790, 250, 240, "gov", "Immutable revisions", [
        "Numbered per document kind", "Author: AI draft or human edit",
        "deps_json: hash snapshot of every", "item the revision relies on",
        "meta_json: retrieval, selection", "Full history kept"]),
    "approve": (1000, 790, 250, 240, "gov", "Approval & invalidation", [
        "Human-only, exact current revision", "approver_type = 'human' (CHECK)",
        "Stale revision cannot be approved", "Changed fact → only dependent",
        "approvals revoked (targeted)", "impactOf(): reverse dependencies"]),
    "final": (1270, 790, 240, 240, "gov", "Finalisation", [
        "Needs all 6 documents approved", "and current, budget re-verified",
        "Stores immutable snapshot", "(final_plans), idempotent",
        "Outdated plan → 409"]),
    "registry": (1590, 110, 270, 120, "det", "Verified model registry", [
        "Fail-closed per role", "Unlisted model → generation stops", "No paid fallback"]),
    "ollama": (1590, 270, 270, 200, "infra", "Ollama (local, localhost:11434)", [
        "qwen2.5:7b · Apache-2.0", "  generation via /api/chat",
        "nomic-embed-text · Apache-2.0", "  embeddings via /api/embed",
        "Runs on the founder's machine"]),
    "db": (1590, 560, 270, 380, "store", "SQLite · node:sqlite", [
        "data/offscript.db (WAL)", "",
        "workspaces (projects)", "documents", "revisions", "approvals", "reviews (send-back notes)",
        "evidence (+ retracted, superseded)", "relationships (citations)", "agent_runs (usage log)",
        "final_plans", "schema_version (migrations)"]),
}

# edges: (src, src_side, dst, dst_side, label, kind)  kind: data | ai | human | store
E = [
    ("founder", "b", "web", "t", "uses", "human"),
    ("web", "r", "routes", "l", "fetch JSON", "data"),
    ("cli", "r", "routes", "l", "", "skip"),
    ("decide", "r", "guard", "l", "decide", "human"),
    ("routes", "r", "runtool", "l", "generate", "data"),
    ("runtool", "r", "tools", "l", "", "ai"),
    ("tools", "t", "registry", "t", "", "skip"),
    ("routes", "b", "guard", "t", "", "data"),
    ("guard", "r", "revs", "l", "commit", "data"),
    ("tools", "b:0.12", "graph", "t", "retrieve facts", "data"),
    ("tools", "b:0.13", "mmr", "t", "rank ideas", "data"),
    ("tools", "b:0.75", "opt", "t", "fit to budget", "data"),
    ("graph", "r", "verify", "l", "", "data"),
    ("verify", "b", "revs", "t", "verified draft", "data"),
    ("revs", "r", "approve", "l", "", "data"),
    ("approve", "r", "final", "l", "", "human"),
    ("registry", "b", "ollama", "t", "verified only", "ai"),
    ("tools", "r", "ollama", "l", "calls", "ai"),
    ("final", "r", "db", "l", "snapshot", "store"),
    ("revs", "b", "db", "b", "", "skip"),
    ("valid", "r", "db", "l", "audits", "store"),
]

def side(n, s):
    x, y, w, h = N[n][:4]
    s, _, f = s.partition(":")
    f = float(f) if f else 0.5
    return {"l": (x, y + h * f), "r": (x + w, y + h * f), "t": (x + w * f, y), "b": (x + w * f, y + h)}[s]

def route(a, sa, b, sb):
    (x1, y1), (x2, y2) = side(a, sa), side(b, sb)
    sa, sb = sa[0], sb[0]
    if sa in "lr" and sb in "lr":
        if abs(y1 - y2) < 2: return [(x1, y1), (x2, y2)]
        mx = (x1 + x2) / 2
        return [(x1, y1), (mx, y1), (mx, y2), (x2, y2)]
    if sa in "tb" and sb in "tb":
        if abs(x1 - x2) < 2: return [(x1, y1), (x2, y2)]
        my = y2 - 14 if y2 > y1 else (y1 + y2) / 2
        return [(x1, y1), (x1, my), (x2, my), (x2, y2)]
    if sa in "lr":  # horizontal then vertical
        return [(x1, y1), (x2, y1), (x2, y2)]
    return [(x1, y1), (x1, y2), (x2, y2)]

ECOL = {"data": "#4a5563", "ai": BLUE, "human": NAVY, "store": "#4a5563"}
EDASH = {"data": "", "ai": "6 4", "human": "", "store": "2 3"}

# ---------------- SVG ----------------
def svg():
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Helvetica, Arial, sans-serif">',
         '<defs>' + "".join(f'<marker id="a-{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="{c}"/></marker>' for k, c in ECOL.items()) + '</defs>',
         f'<rect width="{W}" height="{H}" fill="{WHITE}"/>',
         f'<text x="20" y="38" font-size="24" font-weight="700" fill="{NAVY}">Offscript · system architecture</text>',
         f'<text x="20" y="58" font-size="13" fill="#4a5563">Company knowledge → human-approved content production plan. Every box is implemented code; paths refer to src/.</text>']
    for x, y, w, h, t in ZONES:
        o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{GREY}" stroke="{LINE}" stroke-width="1"/>')
        o.append(f'<text x="{x + 12}" y="{y + 22}" font-size="13" font-weight="700" fill="{NAVY}">{escape(t)}</text>')
    for x, y, w, h, t in SUBZONES:
        o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#f8f9fb" stroke="{LINE}" stroke-dasharray="4 3"/>')
        o.append(f'<text x="{x + 10}" y="{y + h - 7}" font-size="11.5" font-weight="700" fill="#4a5563">{escape(t)}</text>')
    for k, (x, y, w, h, kind, title, lines) in N.items():
        fill, stroke, fc, _ = STYLE[kind]
        if kind == "store":
            ry = 14
            o.append(f'<path d="M{x} {y + ry} A{w / 2} {ry} 0 0 1 {x + w} {y + ry} L{x + w} {y + h - ry} A{w / 2} {ry} 0 0 1 {x} {y + h - ry} Z" fill="{fill}" stroke="{stroke}" stroke-width="1.6"/>')
            o.append(f'<path d="M{x} {y + ry} A{w / 2} {ry} 0 0 0 {x + w} {y + ry}" fill="none" stroke="{stroke}" stroke-width="1.6"/>')
            ty = y + 2 * ry + 18
        else:
            rx = 10 if kind == "human" else 3
            sw = 2 if kind in ("human", "gov") else 1.3
            o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
            ty = y + 22
        o.append(f'<text x="{x + 12}" y="{ty}" font-size="13.5" font-weight="700" fill="{fc}">{escape(title)}</text>')
        for i, ln in enumerate(lines):
            o.append(f'<text x="{x + 12}" y="{ty + 20 + i * 17}" font-size="12" fill="{INK}" xml:space="preserve">{escape(ln)}</text>')
    for a, sa, b, sb, label, kind in E:
        if kind == "skip": continue
        pts = route(a, sa, b, sb)
        d = "M" + " L".join(f"{px:.0f} {py:.0f}" for px, py in pts)
        dash = f' stroke-dasharray="{EDASH[kind]}"' if EDASH[kind] else ""
        o.append(f'<path d="{d}" fill="none" stroke="{ECOL[kind]}" stroke-width="1.6"{dash} marker-end="url(#a-{kind})"/>')
        if label:
            # label on the longest segment
            segs = list(zip(pts, pts[1:]))
            (p1, p2) = max(segs, key=lambda s: abs(s[0][0] - s[1][0]) + abs(s[0][1] - s[1][1]))
            lx, ly = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
            tw = len(label) * 6.4 + 10
            o.append(f'<rect x="{lx - tw / 2:.0f}" y="{ly - 9:.0f}" width="{tw:.0f}" height="17" fill="{WHITE}" stroke="none"/>')
            o.append(f'<text x="{lx:.0f}" y="{ly + 4:.0f}" font-size="11" text-anchor="middle" fill="{ECOL[kind]}">{escape(label)}</text>')
    # legend
    lx, ly = 1590, 960
    o.append(f'<rect x="{lx}" y="{ly}" width="270" height="100" fill="{WHITE}" stroke="{LINE}"/>')
    o.append(f'<text x="{lx + 10}" y="{ly + 18}" font-size="12" font-weight="700" fill="{NAVY}">Legend</text>')
    items = [("ai", "AI-driven (local model)"), ("det", "Deterministic code"), ("gov", "Governance gate"), ("human", "Human decision")]
    for i, (k, t) in enumerate(items):
        fill, stroke, _, _ = STYLE[k]
        cx, cy = lx + 10 + (i % 2) * 150, ly + 30 + (i // 2) * 22
        o.append(f'<rect x="{cx}" y="{cy}" width="16" height="12" rx="{5 if k == "human" else 2}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
        o.append(f'<text x="{cx + 22}" y="{cy + 10}" font-size="10.5" fill="{INK}">{t}</text>')
    o.append(f'<path d="M{lx + 10} {ly + 86} L{lx + 40} {ly + 86}" stroke="{BLUE}" stroke-dasharray="6 4" stroke-width="1.6"/><text x="{lx + 46}" y="{ly + 90}" font-size="10.5" fill="{INK}">model call</text>')
    o.append(f'<path d="M{lx + 120} {ly + 86} L{lx + 150} {ly + 86}" stroke="#4a5563" stroke-dasharray="2 3" stroke-width="1.6"/><text x="{lx + 156}" y="{ly + 90}" font-size="10.5" fill="{INK}">persistence</text>')
    o.append("</svg>")
    return "\n".join(o)

# ---------------- draw.io ----------------
def drawio():
    cells, n = [], [2]
    def nid():
        n[0] += 1; return f"c{n[0]}"
    def label_html(title, lines):
        body = "<br>".join(escape(l).replace(" ", "&nbsp;") if l.startswith(" ") else escape(l) for l in lines)
        return qa(f"<b>{escape(title)}</b><br><font style=\"font-size:11px\">{body}</font>")
    cells.append(f'<mxCell id="title" value="{escape("<b>Offscript · system architecture</b>")}" style="text;html=1;fontSize=22;fontColor={NAVY};align=left;verticalAlign=middle;" vertex="1" parent="1"><mxGeometry x="20" y="16" width="800" height="30" as="geometry"/></mxCell>')
    for x, y, w, h, t in ZONES + SUBZONES:
        dashed = "dashed=1;" if (x, y, w, h, t) in SUBZONES else ""
        fill = "#f8f9fb" if dashed else GREY
        valign = "bottom" if dashed else "top"
        cells.append(f'<mxCell id="{nid()}" value="{escape(t)}" style="rounded=0;whiteSpace=wrap;html=1;fillColor={fill};strokeColor={LINE};{dashed}verticalAlign={valign};align=left;spacingLeft=10;fontStyle=1;fontSize=12;fontColor={NAVY};" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    for k, (x, y, w, h, kind, title, lines) in N.items():
        fill, stroke, fc, _ = STYLE[kind]
        shape = "shape=cylinder3;boundedLbl=1;size=14;" if kind == "store" else ("rounded=1;arcSize=8;" if kind == "human" else "rounded=0;")
        sw = 2 if kind in ("human", "gov", "store") else 1
        cells.append(f'<mxCell id="{k}" value="{label_html(title, lines)}" style="{shape}whiteSpace=wrap;html=1;fillColor={fill};strokeColor={stroke};strokeWidth={sw};fontColor={fc};align=left;verticalAlign=top;spacingLeft=10;spacingTop=4;fontSize=13;" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    pos = {"l": (0, 0.5), "r": (1, 0.5), "t": (0.5, 0), "b": (0.5, 1)}
    for a, sa, b, sb, label, kind in E:
        if kind == "skip": continue
        ex, ey = pos[sa[0]]; nx, ny = pos[sb[0]]
        if ":" in sa:
            f = float(sa.split(":")[1]); ex, ey = (f, ey) if sa[0] in "tb" else (ex, f)
        dash = "dashed=1;dashPattern=6 4;" if kind == "ai" else ("dashed=1;dashPattern=2 3;" if kind == "store" else "")
        cells.append(f'<mxCell id="{nid()}" value="{escape(label)}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor={ECOL[kind]};strokeWidth=1.5;fontColor={ECOL[kind]};fontSize=11;labelBackgroundColor=#ffffff;exitX={ex};exitY={ey};entryX={nx};entryY={ny};{dash}" edge="1" parent="1" source="{a}" target="{b}"><mxGeometry relative="1" as="geometry"/></mxCell>')
    body = "".join(cells)
    return (f'<mxfile host="offscript-generator" type="device"><diagram id="arch" name="Architecture">'
            f'<mxGraphModel dx="{W}" dy="{H}" grid="1" gridSize="10" guides="1" page="1" pageScale="1" pageWidth="{W}" pageHeight="{H}" math="0" shadow="0">'
            f'<root><mxCell id="0"/><mxCell id="1" parent="0"/>{body}</root></mxGraphModel></diagram></mxfile>')

if __name__ == "__main__":
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    open(os.path.join(here, "architecture.svg"), "w").write(svg())
    open(os.path.join(here, "architecture.drawio"), "w").write(drawio())
    print("wrote docs/architecture.svg and docs/architecture.drawio")
