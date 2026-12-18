"""Generates the Offscript architecture views as draw.io + SVG from one layout, so both always match.
Run: python3 docs/architecture/generate.py   (no dependencies)
  docs/architecture.{drawio,svg}  container view (C4 level 2)
  docs/workflow.{drawio,svg}      workflow view: stages and human approval gates
Every box names something implemented in src/."""
from xml.sax.saxutils import escape
import os

NAVY, BLUE, INK, MUTED, LINE, ZONE, WHITE = "#1b2a4a", "#2f5d9e", "#1f2733", "#4a5563", "#a7b0bd", "#f3f5f8", "#ffffff"
KIND = {  # fill, stroke, stroke width, title colour
    "human": ("#ffffff", NAVY, 2, NAVY),
    "app": ("#ffffff", "#6b7685", 1.4, INK),
    "ai": ("#e6eefa", BLUE, 1.6, NAVY),
    "det": ("#ffffff", "#4a5563", 1.4, INK),
    "gov": ("#ffffff", NAVY, 2.2, NAVY),
    "store": ("#ffffff", NAVY, 1.8, NAVY),
    "gate": ("#ffffff", NAVY, 2, NAVY),
}
ECOL = {"flow": MUTED, "ai": BLUE, "human": NAVY, "store": MUTED, "loop": BLUE}
EDASH = {"flow": "", "ai": "6 4", "human": "", "store": "2 3", "loop": "6 4"}

def qa(t):
    return escape(t, {'"': "&quot;"})

# ---------------- view 1: containers ----------------
CONTAINER = {
    "size": (1480, 700),
    "title": "Offscript · container view",
    "subtitle": "Everything runs on one machine with free local models. Numbered arrows follow one request.",
    "zones": [(220, 76, 1240, 600, "Offscript (local, no paid services)")],
    "nodes": {
        "founder": (30, 250, 160, 100, "human", "Founder", "Gives input, reviews,\napproves"),
        "web": (250, 250, 220, 100, "app", "Web app", "Next.js 16 · React 19"),
        "cli": (250, 400, 220, 90, "app", "CLI", "Same core, same database"),
        "api": (540, 250, 220, 100, "app", "API", "Next.js route handlers"),
        "engine": (830, 230, 260, 140, "ai", "Workflow engine", "Six stages, schema-validated AI\ndrafts, retries, run logging"),
        "graph": (640, 450, 170, 80, "det", "GraphRAG", "BM25 + 2-hop graph"),
        "mmr": (830, 450, 170, 80, "det", "MMR shortlist", "Diverse ideas"),
        "opt": (1020, 450, 150, 80, "det", "Optimiser", "Fits filming time"),
        "ollama": (1190, 110, 240, 100, "ai", "Ollama", "qwen2.5:7b · nomic-embed-text"),
        "versions": (1190, 280, 240, 100, "gov", "Versions & approvals", "Human approves exact version"),
        "db": (1190, 450, 240, 160, "store", "SQLite", "Projects, versions, approvals,\nevidence, runs, final plans"),
    },
    "edges": [
        ("founder", "r", "web", "l", "1 use", "human"),
        ("founder", "b", "cli", "l", "", "human"),
        ("web", "r", "api", "l", "2 JSON", "flow"),
        ("api", "r", "engine", "l:0.5714", "3 run", "flow"),
        ("cli", "r", "engine", "l:0.9", "direct calls", "flow"),
        ("engine", "t:0.8", "ollama", "l", "4 prompts", "ai"),
        ("engine", "b:0.15", "graph", "t", "retrieve", "flow"),
        ("engine", "b:0.33", "mmr", "t", "rank", "flow"),
        ("engine", "b:0.97", "opt", "t", "optimise", "flow"),
        ("engine", "r:0.714", "versions", "l", "5 commit", "flow"),
        ("versions", "b", "db", "t", "persist", "store"),
    ],
    "legend": (30, 560),
}

# ---------------- view 2: workflow ----------------
STAGES = [
    ("Your answers", "Founder input", "human"),
    ("My business", "AI draft · cited claims", "ai"),
    ("My audience", "AI draft · segments", "ai"),
    ("Story Studio", "AI + GraphRAG", "ai"),
    ("Content ideas", "AI + MMR · Creative Edit", "ai"),
    ("Production plan", "Optimiser + AI scripts", "det"),
    ("Finalised plan", "Immutable snapshot", "gov"),
]
wf_nodes, wf_edges = {}, []
for i, (t, d, k) in enumerate(STAGES):
    x = 30 + i * 205
    wf_nodes[f"s{i}"] = (x, 100, 148, 90, k, t, d)
    if i < len(STAGES) - 1:
        wf_nodes[f"g{i}"] = (x + 165, 125, 22, 40, "gate", "", "")
        wf_edges.append((f"s{i}", "r", f"g{i}", "l", "", "human"))
        wf_edges.append((f"g{i}", "r", f"s{i + 1}", "l", "", "human"))
wf_edges.append(("s5", "b", "s1", "b", "A changed fact revokes only the approvals that depend on it", "loop"))
WORKFLOW = {
    "size": (1480, 320),
    "title": "Offscript · workflow and human approval gates",
    "subtitle": "Each stage starts only from approved stages. Diamond = the founder approves the exact version, or sends it back with a note.",
    "zones": [],
    "nodes": wf_nodes,
    "edges": wf_edges,
    "legend": None,
    "loop_y": 255,
}

# ---------------- geometry ----------------
def side(N, n, s):
    x, y, w, h = N[n][:4]
    s, _, f = s.partition(":")
    f = float(f) if f else 0.5
    return {"l": (x, y + h * f), "r": (x + w, y + h * f), "t": (x + w * f, y), "b": (x + w * f, y + h)}[s]

def route(view, a, sa, b, sb):
    N = view["nodes"]
    (x1, y1), (x2, y2) = side(N, a, sa), side(N, b, sb)
    sa, sb = sa[0], sb[0]
    if sa == "b" and sb == "b":  # feedback loop under the row
        ly = view.get("loop_y", max(y1, y2) + 40)
        return [(x1, y1), (x1, ly), (x2, ly), (x2, y2)]
    if sa in "lr" and sb in "lr":
        if abs(y1 - y2) < 2: return [(x1, y1), (x2, y2)]
        mx = (x1 + x2) / 2
        return [(x1, y1), (mx, y1), (mx, y2), (x2, y2)]
    if sa in "tb" and sb in "tb":
        if abs(x1 - x2) < 2: return [(x1, y1), (x2, y2)]
        my = y2 - 14 if y2 > y1 else (y1 + y2) / 2
        return [(x1, y1), (x1, my), (x2, my), (x2, y2)]
    if sa in "lr": return [(x1, y1), (x2, y1), (x2, y2)]
    return [(x1, y1), (x1, y2), (x2, y2)]

# ---------------- SVG ----------------
def svg(view):
    W, H = view["size"]
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Helvetica, Arial, sans-serif">',
         "<defs>" + "".join(f'<marker id="m-{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="{c}"/></marker>' for k, c in ECOL.items()) + "</defs>",
         f'<rect width="{W}" height="{H}" fill="{WHITE}"/>',
         f'<text x="30" y="38" font-size="22" font-weight="700" fill="{NAVY}">{escape(view["title"])}</text>',
         f'<text x="30" y="60" font-size="13" fill="{MUTED}">{escape(view["subtitle"])}</text>']
    for x, y, w, h, t in view["zones"]:
        o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{ZONE}" stroke="{LINE}" stroke-dasharray="5 4"/>')
        o.append(f'<text x="{x + 14}" y="{y + 24}" font-size="13" font-weight="700" fill="{NAVY}">{escape(t)}</text>')
    for k, (x, y, w, h, kind, title, desc) in view["nodes"].items():
        fill, stroke, sw, tc = KIND[kind]
        cx = x + w / 2
        if kind == "gate":
            o.append(f'<path d="M{cx} {y} L{x + w} {y + h / 2} L{cx} {y + h} L{x} {y + h / 2} Z" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
            continue
        if kind == "store":
            r = 12
            o.append(f'<path d="M{x} {y + r} A{w / 2} {r} 0 0 1 {x + w} {y + r} L{x + w} {y + h - r} A{w / 2} {r} 0 0 1 {x} {y + h - r} Z" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
            o.append(f'<path d="M{x} {y + r} A{w / 2} {r} 0 0 0 {x + w} {y + r}" fill="none" stroke="{stroke}" stroke-width="{sw}"/>')
        else:
            o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{12 if kind == "human" else 4}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
        lines = desc.split("\n")
        top = y + h / 2 - (len(lines) * 16) / 2 + (6 if kind == "store" else 0)
        o.append(f'<text x="{cx}" y="{top:.0f}" font-size="15" font-weight="700" fill="{tc}" text-anchor="middle">{escape(title)}</text>')
        for i, ln in enumerate(lines):
            o.append(f'<text x="{cx}" y="{top + 20 + i * 16:.0f}" font-size="12" fill="{MUTED}" text-anchor="middle">{escape(ln)}</text>')
    for a, sa, b, sb, label, kind in view["edges"]:
        pts = route(view, a, sa, b, sb)
        d = "M" + " L".join(f"{px:.0f} {py:.0f}" for px, py in pts)
        dash = f' stroke-dasharray="{EDASH[kind]}"' if EDASH[kind] else ""
        o.append(f'<path d="{d}" fill="none" stroke="{ECOL[kind]}" stroke-width="1.6"{dash} marker-end="url(#m-{kind})"/>')
        if label:
            segs = list(zip(pts, pts[1:]))
            p1, p2 = max(segs, key=lambda s: abs(s[0][0] - s[1][0]) + abs(s[0][1] - s[1][1]))
            lx, ly = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
            tw = len(label) * 6.6 + 12
            o.append(f'<rect x="{lx - tw / 2:.0f}" y="{ly - 10:.0f}" width="{tw:.0f}" height="19" fill="{WHITE}"/>')
            o.append(f'<text x="{lx:.0f}" y="{ly + 4:.0f}" font-size="12" text-anchor="middle" fill="{ECOL[kind]}">{escape(label)}</text>')
    if view["legend"]:
        lx, ly = view["legend"]
        o.append(f'<text x="{lx}" y="{ly}" font-size="12" font-weight="700" fill="{NAVY}">Legend</text>')
        items = [("human", "Person"), ("app", "Application"), ("ai", "AI-driven"), ("det", "Deterministic"), ("gov", "Approval gate")]
        for i, (k, t) in enumerate(items):
            fill, stroke, sw, _ = KIND[k]
            yy = ly + 14 + i * 20
            o.append(f'<rect x="{lx}" y="{yy}" width="18" height="12" rx="{5 if k == "human" else 2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
            o.append(f'<text x="{lx + 26}" y="{yy + 10}" font-size="11.5" fill="{INK}">{t}</text>')
    o.append("</svg>")
    return "\n".join(o)

# ---------------- draw.io ----------------
def drawio(view):
    W, H = view["size"]
    cells, n = [], [0]
    def nid():
        n[0] += 1
        return f"e{n[0]}"
    title_html = f"<b>{escape(view['title'])}</b><br><font style=\"font-size:12px\" color=\"#4a5563\">{escape(view['subtitle'])}</font>"
    cells.append(f'<mxCell id="title" value="{qa(title_html)}" style="text;html=1;fontSize=20;fontColor={NAVY};align=left;verticalAlign=top;" vertex="1" parent="1"><mxGeometry x="30" y="14" width="1200" height="50" as="geometry"/></mxCell>')
    for x, y, w, h, t in view["zones"]:
        cells.append(f'<mxCell id="{nid()}" value="{qa(t)}" style="rounded=0;html=1;fillColor={ZONE};strokeColor={LINE};dashed=1;verticalAlign=top;align=left;spacingLeft=12;spacingTop=4;fontStyle=1;fontSize=13;fontColor={NAVY};" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    for k, (x, y, w, h, kind, title, desc) in view["nodes"].items():
        fill, stroke, sw, tc = KIND[kind]
        shape = {"store": "shape=cylinder3;boundedLbl=1;size=12;", "gate": "rhombus;", "human": "rounded=1;arcSize=12;"}.get(kind, "rounded=1;arcSize=4;")
        val = "" if kind == "gate" else qa(f"<b>{escape(title)}</b><br><font style=\"font-size:12px\" color=\"#4a5563\">{escape(desc).replace(chr(10), '<br>')}</font>")
        cells.append(f'<mxCell id="{k}" value="{val}" style="{shape}whiteSpace=wrap;html=1;fillColor={fill};strokeColor={stroke};strokeWidth={sw};fontColor={tc};fontSize=15;" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    pos = {"l": (0, 0.5), "r": (1, 0.5), "t": (0.5, 0), "b": (0.5, 1)}
    def anchor(s):
        px, py = pos[s[0]]
        if ":" in s:
            f = float(s.split(":")[1])
            px, py = (f, py) if s[0] in "tb" else (px, f)
        return px, py
    for a, sa, b, sb, label, kind in view["edges"]:
        ex, ey = anchor(sa)
        nx, ny = anchor(sb)
        dash = f"dashed=1;dashPattern={EDASH[kind]};" if EDASH[kind] else ""
        pts = route(view, a, sa, b, sb)
        way = "".join(f'<mxPoint x="{px:.0f}" y="{py:.0f}"/>' for px, py in pts[1:-1])
        geo = f'<mxGeometry relative="1" as="geometry"><Array as="points">{way}</Array></mxGeometry>' if way else '<mxGeometry relative="1" as="geometry"/>'
        cells.append(f'<mxCell id="{nid()}" value="{qa(label)}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor={ECOL[kind]};strokeWidth=1.5;fontColor={ECOL[kind]};fontSize=12;labelBackgroundColor=#ffffff;exitX={ex};exitY={ey};entryX={nx};entryY={ny};{dash}" edge="1" parent="1" source="{a}" target="{b}">{geo}</mxCell>')
    return (f'<mxfile host="offscript-generator" type="device"><diagram id="v" name="{qa(view["title"])}">'
            f'<mxGraphModel dx="{W}" dy="{H}" grid="1" gridSize="10" guides="1" page="1" pageScale="1" pageWidth="{W}" pageHeight="{H}" math="0" shadow="0">'
            f'<root><mxCell id="0"/><mxCell id="1" parent="0"/>{"".join(cells)}</root></mxGraphModel></diagram></mxfile>')

if __name__ == "__main__":
    docs = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for name, view in (("architecture", CONTAINER), ("workflow", WORKFLOW)):
        open(os.path.join(docs, f"{name}.svg"), "w").write(svg(view))
        open(os.path.join(docs, f"{name}.drawio"), "w").write(drawio(view))
    print("wrote docs/architecture.{svg,drawio} and docs/workflow.{svg,drawio}")
