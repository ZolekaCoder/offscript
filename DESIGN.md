---
name: Offscript
description: "Build the company. We'll help you tell its story."
colors:
  rail: "#1d2b6b"
  rail-active: "#2d3d86"
  rail-deep: "#14205a"
  rail-ink: "#d5daef"
  rail-muted: "#a3acd2"
  rail-line: "#34448c"
  ground: "#eef0f6"
  panel: "#ffffff"
  ink: "#14161c"
  ink-2: "#4b5266"
  ink-3: "#636a80"
  line: "#d3d7e3"
  line-strong: "#b9bfd0"
  hl-research: "#ffe34d"
  hl-founder: "#d9e0fb"
  hl-hypo: "#ffb3d6"
  hypo-ink: "#a3125a"
  go: "#17803d"
  go-deep: "#126632"
  go-ink: "#ffffff"
  revoked: "#c4262e"
  revoked-wash: "#fff1f1"
  warn-amber: "#9a6a00"
  edit-bar: "#8e9ad6"
  focus: "#1d2b6b"
typography:
  display:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 800
    letterSpacing: "-0.02em"
  wordmark:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 800
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  claim:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  ui:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
  small:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  label-caps:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "0.06em"
  label-micro:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.02em"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    letterSpacing: "0em"
rounded:
  tag: "3px"
  radius: "6px"
  pill: "50%"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
  s7: "48px"
components:
  button-primary:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.panel}"
    typography: "{typography.ui}"
    rounded: "{rounded.radius}"
    padding: "0 18px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.rail-deep}"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.radius}"
    padding: "0 18px"
    height: "40px"
  button-go:
    backgroundColor: "{colors.go}"
    textColor: "{colors.go-ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.radius}"
    padding: "0 18px"
    height: "40px"
  button-go-hover:
    backgroundColor: "{colors.go-deep}"
  button-danger:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.revoked}"
    rounded: "{rounded.radius}"
    padding: "0 18px"
    height: "40px"
  button-danger-hover:
    backgroundColor: "{colors.revoked-wash}"
  tag-draft:
    backgroundColor: "{colors.hl-research}"
    textColor: "{colors.ink}"
    typography: "{typography.label-micro}"
    rounded: "{rounded.tag}"
    padding: "4px 7px"
  tag-approved:
    backgroundColor: "{colors.go}"
    textColor: "{colors.go-ink}"
    typography: "{typography.label-micro}"
    rounded: "{rounded.tag}"
    padding: "4px 7px"
  tag-revoked:
    backgroundColor: "{colors.revoked}"
    textColor: "{colors.panel}"
    typography: "{typography.label-micro}"
    rounded: "{rounded.tag}"
    padding: "4px 7px"
  cleared-mark:
    textColor: "{colors.go}"
    rounded: "{rounded.tag}"
    padding: "3px 7px"
  input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.radius}"
    padding: "10px 12px"
  rail-nav-item-active:
    backgroundColor: "{colors.rail-active}"
    textColor: "{colors.panel}"
    rounded: "{rounded.radius}"
    padding: "10px"
  source-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.small}"
    rounded: "{rounded.radius}"
    padding: "12px"
  seg-tab-selected:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.panel}"
    rounded: "{rounded.radius}"
    padding: "8px 14px"
---

# Design System: Offscript

## Overview

**Creative North Star: "The Tape Log"**

Offscript's studio is a documentary producer's tape log. Every claim the AI drafts is a select laid out on a log sheet: a row label on the left, the highlighted line in the middle, its source code and basis on the right, like a timecode beside a transcript pull. Nothing goes to air uncleared, and clearance is stamped against one exact revision. The founder is the producer: they read the log, check the sources, mark what is unsupported, and sign off.

The world is cool and procedural. An ultramarine studio-blue rail holds the workspaces and their revision state; a pale blue-grey ground carries the log in near-black ink; white panels are reserved for source material. Colour is spent almost entirely on meaning: highlighter marks say where a claim comes from, broadcast green says cleared, red says revoked. It refuses the white-card SaaS settings page and the gradient AI dashboard: no hero cards, no glow, no decorative colour.

**Key Characteristics:**
- Log rows divided by hairlines, not cards.
- Highlighter marks on claim text encode provenance (research, founder, hypothesis).
- State is always written in words; colour repeats it, never replaces it.
- One family (Hanken Grotesk) for everything; JetBrains Mono only for source codes, timecodes, axis ticks and token counts.
- Flat surfaces; the only ambient shadow belongs to the transient toast.

## Colors

A cool ultramarine-and-paper palette where every saturated colour is a state or a provenance mark.

### Primary
- **Studio Blue** (#1d2b6b): The rail background, primary buttons, the selected segment tab, the focus ring, the cited-source outline, the filming bar of the capacity track, and the step counters. The one structural colour.
- **Studio Blue Lit** (#2d3d86): The active rail item.
- **Studio Blue Deep** (#14205a): Primary button hover only.
- **Rail Ink / Rail Muted / Rail Line** (#d5daef / #a3acd2 / #34448c): Text, disabled phase entries and dividers inside the rail.

### Highlighters (provenance)
- **Research Yellow** (#ffe34d): Claims backed by a real research source; also the draft tag, text selection, and the focus ring inside the rail.
- **Founder Lavender** (#d9e0fb): Claims backed by the founder's own onboarding answers.
- **Hypothesis Pink** (#ffb3d6): Claims with no source yet.
- **Hypothesis Ink** (#a3125a): The "HYPOTHESIS" basis word and open-question icons; the readable partner of the pink mark.

### State
- **Broadcast Green** (#17803d): Approved tags, the Approve button, the CLEARED mark. Hover deepens to #126632.
- **Revoked Red** (#c4262e): Revoked tags, revoked notices, errors, invalid fields, the danger button (hover wash #fff1f1).
- **Warn Amber** (#9a6a00): Icon colour on stale-dependency notices only.

### Neutral
- **Ground** (#eef0f6): Page background and the empty capacity track.
- **Panel** (#ffffff): Source log aside, source cards, inputs, notices, secondary buttons.
- **Ink / Ink 2 / Ink 3** (#14161c / #4b5266 / #636a80): Body text; secondary text and labels; tertiary text, axis ticks and struck-through history.
- **Line / Line Strong** (#d3d7e3 / #b9bfd0): Row hairlines; input, chip and secondary-button borders.
- **Edit Bar** (#8e9ad6): The editing segment of the capacity track, paired with Studio Blue for filming.

### Named Rules
**The Colour Means State Rule.** Every saturated colour on the page answers "where did this come from?" or "is this cleared?". If a colour is doing neither, remove it.

**The Words First Rule.** A state is always written ("Draft r2", "r1 approval revoked", "CLEARED r2 · 18 Dec · Founder"); colour only repeats it.

## Typography

**Sans Font:** Hanken Grotesk (via next/font, weights 400 to 800), falling back to system-ui. A plain, slightly warm grotesque that goes heavy (800) for titles and stays quiet for running text.
**Mono Font:** JetBrains Mono 500, falling back to ui-monospace. Reserved for the log's machine-readable column: source codes (RS-01, ONB1-PRODUCT), revision numbers in tables, the CLEARED mark, axis ticks and token counts.

Body sets `font-variant-numeric: tabular-nums` globally so counts and times align.

### Hierarchy
- **Display** (800, 3.25rem / 52px, line-height 1, -0.03em; 2.25rem below 800px): The page title, once per page, balanced wrap.
- **Headline** (800, 1.75rem, -0.02em): Empty-state headings.
- **Wordmark** (800, 1.3125rem, -0.01em): "Offscript" in the rail only.
- **Body** (400, 1rem, 1.5): Default text. Claims use 1.6 line-height with a 68ch measure.
- **UI** (600, 0.875rem): Buttons, rail nav, field labels, step tabs.
- **Small** (400, 0.8125rem): Status line text, source cards, hints, legend, tables.
- **Label Caps** (600, 0.75rem, 0.06em, uppercase, Ink 2): Log row labels (MISSION, POSITIONING), aside section headings, table headers, review terms.
- **Label Micro** (700, 11px, 0.02em to 0.04em): Status tags, basis words, source kinds, step counters.
- **Code** (JetBrains Mono 500, 0.75rem): Source codes and counts.

**The Label Is The Heading Rule.** Label Caps is the heading or the row label itself; it never sits as a tag line above another heading.

## Layout

A three-column studio on desktop: a fixed 236px rail, a fluid work column (padding 24px top, 48px sides and bottom), and a 360px white source log aside, both rail and aside sticky at full viewport height. Pages without sources use a single work column.

The log itself is capped at 980px. Each row is a 132px label column plus the claim column; each claim is a two-column grid of text and a 150px right-aligned source column. Forms cap at 680px, notices and review lists at 820px, prose at 62 to 70ch.

Spacing runs on a 4px base (4, 8, 12, 16, 24, 32, 48). Rows breathe at 16px, sections at 32px, history sits 48px below the log.

Breakpoints:
- **1180px:** the aside drops below the work column (border-top instead of border-left) and each selected claim shows its sources inline.
- **800px:** the rail becomes a sticky top bar with horizontal nav (phase placeholders hidden), rows stack the label above the claim, the source column moves under the claim, and status-line actions take the full width.

## Elevation & Depth

Flat by default. Depth comes from tone (ground vs white panel) and hairlines, not shadows.

**Shadow Vocabulary:**
- **Toast** (`0 6px 24px rgba(20,22,28,0.25)`): The only ambient shadow, on the transient bottom-centre toast.
- **Cited ring** (`0 0 0 1px #1d2b6b`): Doubles the border of a source card cited by the selected claim. A ring, not elevation.
- **Input focus ring** (`0 0 0 3px rgba(29,43,107,0.18)`): Focus halo on inputs, textareas and selects.

**The Paper Desk Rule.** Panels, rows, cards and buttons sit flat on the desk; only something that floats over the work for a moment (the toast) may cast a shadow.

## Shapes

Gently squared: 6px on buttons, inputs, notices, source cards, nav items and claim hover fields; 3px on tags, chips, the CLEARED mark and the capacity track; full circles only for the provider dot and step counters. Borders are 1px hairlines; the CLEARED mark uses a 1.5px green rule; synthetic-data tags use a dashed 1px border; the active step tab is underlined with a 3px Studio Blue rule.

## Components

### Buttons
Plain, confident, one primary per status line.
- **Primary** (Studio Blue fill, white 600 text, 40px tall, 0 18px, 6px radius): hover Studio Blue Deep; active nudges down 1px; disabled 50% opacity.
- **Secondary** (white, Ink text, Line Strong border): hover darkens the border to Ink 2.
- **Go** (Broadcast Green): the Approve rN action, always naming the revision.
- **Danger** (white, red text and border): hover red wash.
- **Small** (32px tall, 0 12px, 0.8125rem) and **Link** (underlined Ink 2 text, no fill).
- Icons are 14 to 16px Lucide SVG strokes beside the label; a spinning loader replaces the icon while busy.

### Status tags and the clearance mark
Tags are 11px bold labels on a 3px radius: Draft (Research Yellow), Approved (Broadcast Green), Revoked (Revoked Red, names the revision), Not started (outlined). The **CLEARED mark** is the signature stamp: a green 1.5px outline, mono 11px uppercase, reading "CLEARED r2 · 18 Dec · Founder".

### The claim log (signature)
Rows divided by hairlines. Each claim is a pressable button: text wrapped in a highlighter `<mark>` whose colour states its basis, with the basis word (Label Micro uppercase) and mono source codes right-aligned. Hover tints the row with Studio Blue at 5%; selected at 9%. The legend above the log doubles as the count line.

### Source log
The white aside lists source cards (1px Line border, 12px padding, 6px radius): mono code and kind in the header, quote, then a small Ink 2 label. Cards cited by the selected claim take a doubled Studio Blue outline; superseded sources fade to 60%. Uncited sources collapse into a disclosure.

### Capacity track
A 14px track drawn to scale on a fixed weekly axis: Studio Blue for filming, Edit Bar for editing, mono axis ticks beneath, and a written total.

### Inputs
White, 1px Line Strong border, 10px 12px padding, 6px radius, Studio Blue caret. Hover: Ink 3 border. Focus: Studio Blue border plus the soft focus ring. Invalid: red border and a 600 red error line.

### Navigation
The rail lists workspaces with their revision tags right-aligned; the active item fills with Studio Blue Lit and goes 600 white. Future phases sit muted with a mono phase number. The rail foot carries workspace name, provider status dot and mono usage counts. In-page steps use underlined tabs; segments use bordered tabs that fill Studio Blue when selected.

### Notices and toast
Notices are white with a 1px border and an 18px leading icon; revoked notices take a red border and icon, stale notices an amber icon. The toast is Ink (red on error), white text, bottom-centre, rising in over 220ms.

## Do's and Don'ts

### Do:
- **Do** write every state in words and name the revision it belongs to ("Approve r3", "r1 approval revoked").
- **Do** use the three highlighters (#ffe34d, #d9e0fb, #ffb3d6) only to mark a claim's provenance, and keep the legend visible wherever they appear.
- **Do** set source codes, revision numbers, axis ticks and token counts in JetBrains Mono 500; everything else in Hanken Grotesk.
- **Do** separate log rows with 1px Line (#d3d7e3) hairlines rather than boxing them in cards.
- **Do** keep one filled primary action per status line, top-right.
- **Do** keep 6px radii for controls and panels and 3px for tags and marks.

### Don't:
- **Don't** use Research Yellow, Hypothesis Pink or Broadcast Green as decoration, backgrounds or brand accents.
- **Don't** rely on colour alone to show draft, approved, revoked or hypothesis.
- **Don't** add drop shadows to panels, rows, cards or buttons; the toast is the only element that casts one.
- **Don't** introduce decorative gradients, glows or a second sans family; the only gradient is the grey loading-skeleton shimmer (#e1e4ee to #eef0f6).
- **Don't** place a Label Caps line above a page title or heading as a tag line.
