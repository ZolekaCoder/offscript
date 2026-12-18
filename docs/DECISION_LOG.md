# Decision log

## Initial decisions from planning discussion
- Product working name: Offscript.
- Storytelling rather than content volume; founder time is scarce.
- One agent with multiple tools; shared computational core.
- GraphRAG, narrative planning, MMR and production optimisation are preferred technical mechanisms.
- Temporal evidence and dependency invalidation are proposed reliability features.
- Web studio and CLI share logic; CLI should be useful rather than decorative.
- Editorial warm-white/olive UI; no generic AI dashboard.
- Incremental implementation, first three features only in Phase 1.
- Free runtime AI; labelled fixtures; no invented results.
- No automatic publishing or video editing.

## Open decisions
Runtime model, database/deployment host, actual repository state, team eligibility, official deadline, available time, competitor differentiation and benchmark results remain to be verified.

## Implementation entries
Append date, phase, decision, reason, alternatives, actual verification, limitations and next action. Do not mark features complete without evidence.

## v2 — pre-implementation compliance revision
Single task narrowed to human-approved production-ready content plan. Human review, usage logging and evidence attribution move into core batches rather than being deferred. Advanced analytics and hosting optional; local free test path preferred. One central agent remains a design choice, not an asserted rule restriction. Eligibility, exact deadline, runtime provider and actual implementation remain unverified. No code has been built by this context pack. Prior research and market differentiation remain hypotheses pending verification.

## 2026-12-18 — Phase 1: foundation (onboarding, Brand DNA, Audience Lab)

**Founder decisions (asked and answered this session):**
- Runtime AI: local Ollama `qwen2.5:7b`.
- Stack: Next.js + SQLite.
- Primary user: confirmed as written.
- Eligibility: founder reports "confirmed eligible". The exact deadline was not restated, so the earlier-deadline rule still applies.

**Decisions**
- **Runtime model:** Ollama `qwen2.5:7b`. It is open weights; the Apache-2.0 licence was read locally with `ollama show --license` (Ollama 0.40.23). It is free, needs no key and has no quota.
  - Fail-closed registry in `src/core/ai/registry.ts`. No paid fallback.
  - Alternatives considered: Gemini and Groq free tiers. Rejected: they need keys and their quota terms would need verifying.
- **Persistence:** SQLite via the built-in `node:sqlite`, so there is no native build step.
  - Tables: workspaces, documents, revisions, approvals, evidence, relationships (adjacency table), agent_runs.
  - Stable prefixed IDs; transactions roll back on error.
  - Limitation: local only, and not durable on serverless hosts.
- **State model:** each workspace document has immutable numbered revisions.
  - Approval belongs to an exact revision, and only a human can give it.
  - A new revision revokes the standing approval. The revocation stays visible.
  - `basedOn` records which upstream revisions a draft used, so stale dependants are flagged. This is basic dependency invalidation; targeted regeneration is Phase 4.
- **Evidence:** confirmed onboarding answers become versioned founder evidence (`ONB<rev>-*`); older versions are marked superseded. Pasted notes become research (`RS-nn`) or feedback (`FB-nn`).
  - A deterministic claim check strips citations to unknown codes and derives the basis (research / founder / hypothesis) from what each claim cites.
  - This flags unsupported claims. It does **not** verify that a cited source semantically supports a claim.
- **Agent:** one agent with two bounded tools, `draft_brand_dna` and `analyse_audience`.
  - Ollama structured output, driven by a JSON schema generated from Zod.
  - Zod validation with one retry. On failure the previous revision is preserved.
  - Every call is logged: provider, model, attempts, actual token counts from Ollama, duration, errors.
  - Ingested text is delimited as untrusted DATA.
- **Not done:** website fetching (URL stored only), embeddings and rerankers.
- **UI:** this overrides the earlier ivory/olive direction in DESIGN_SYSTEM.md, at the founder's instruction to use Impeccable strictly.
  - Impeccable `concept-seed` roll (seed:df0cf13911494044). The founder re-rolled once, then chose "Tape log": an ultramarine rail, highlighter colours used only for state (yellow = research, blue wash = founder says, pink = hypothesis, green = approved, red = revoked), Hanken Grotesk plus JetBrains Mono for codes.
  - Contract in `.impeccable/surfaces/src-app-layout-tsx.md`.
  - The catalog worlds offered as alternatives (centre-rail edition, airport wayfinding, and others) were not chosen.
- **CLI:** `doctor`, `status`, `usage`, `models` on the shared core.

**Actual verification**
- `npx tsc --noEmit`: passes.
- `npx vitest run`: 13/13 pass. Covered: validation, versioned evidence, agent cannot approve, stale revision refused, edit revokes approval, idempotent approval, optimistic concurrency, claim-basis derivation, malformed-output retry and preservation, provider unavailable or unverified with no fallback, stale flag on onboarding change, audience hypothesis vs research. All agent tests use a labelled test double, not the live model.
- `next build`: passes (Next 16.5.3).
- Browser QA: `node tests/e2e/phase1.e2e.mjs` drives headless Chrome against the running app and the **live** model. 25/25 checks pass, including autosave across reload, validation return-to-step, live drafts, claim-to-source selection, approve, edit → revoke → re-approve, feedback ingestion, segment navigation, stale flag, usage log, no horizontal overflow at 390px on four pages, visible keyboard focus, and no hydration errors.
- Live model runs logged on this machine (Apple Silicon, `qwen2.5:7b`). Each was 1 call, 0 failures, token counts as reported by Ollama:

  | Tool | Prompt tokens | Completion tokens | Duration |
  |---|---:|---:|---:|
  | Brand DNA | 787 | 580 | 30.8 s |
  | Audience | 1129 | 584 | 34.8 s |
  | Brand DNA | 829 | 684 | 37.0 s |
  | Brand DNA | 829 | 530 | 29.3 s |
  | Brand DNA (earlier API smoke run) | 771 | 502 | 31.4 s |
  | Audience (earlier API smoke run) | 1032 | 586 | 32.6 s |

  The two runs at 829 prompt tokens were triggered unintentionally: Impeccable's first-viewport check clicks the primary-action button, which on that page was Regenerate. They show the log captures every call.
- Impeccable `detect`: no findings. The finish review ran; see the entry below.

**Observed limitations**
- The 7B model under-cites research. In one run the first audience segment cited no `RS`/`FB` codes, so all 7 statements showed as hypotheses. In another, one brand benefit overstated its source ("never miss a deadline"). The UI exposes this honestly, but it is not fixed.
- Generation takes about 30–37 s per draft on this machine.
- Single workspace. No authentication, which is acceptable for a local demo.
- No measured time-saved benchmark yet.

**Next action:** founder review of Phase 1. Then Phase 2: typed graph, bounded graph retrieval passed to the model, Story Studio.

### 2026-12-18 — Phase 1 finish review (Impeccable)
- **Finish review round 1: disposition `fix`.** Eight material fixes, all applied:
  - The rail named the wrong revision as revoked.
  - Mobile nav hid Audience Lab off-screen.
  - Mobile sources sat far below their claims; fixed with inline sources under the selected claim.
  - Capacity was below the fold, and the colour discipline broke.
  - A flat "CLEARED rN · date · founder" mark was added.
  - Legend spacing and settings date format.
  - The validation message did not name the field or step.
  - A "?" glyph was used as an icon.
- **Round 2: disposition `fix`.** Regressions found and fixed:
  - Mobile history overflow.
  - Two words for one state: "Approved" is now "Cleared" everywhere.
  - Rail label wrap.
  - Validation moved from a toast to an inline alert.
- **Round 3: disposition `fix`.**
  - Hypothesis claims that keep founder citations contradicted the legend. Fixed: the inline panel now says "Marked as a hypothesis by the founder…", and the legend reads "not proven yet".
  - **Still open:** the first-viewport thesis check on mobile. The claim log takes 24% of the 390×844 first viewport against a 50% target; desktop is 61% (passes). This is left for the founder to decide.
- **Real bug found by browser QA and fixed:** a pending onboarding autosave could fire after Confirm and resurrect a stale draft. Fixed on the client (pending timer cancelled on confirm) and on the server (a draft PUT carrying an older `baseRevision` is refused).
- DESIGN.md and `.impeccable/design.json` were written by the Impeccable documenter from the shipped build. The detector now reports only advisory drift: status-dot colours, the skeleton colour and a 2px swatch radius.
- **Final results:** typecheck passes; 13/13 unit tests; `next build` passes; live browser E2E 28/28.
- **Model use:** across the session, several workspace resets cleared the usage table. The figures in the Phase 1 entry above, plus `npm run cli -- usage` after the last run, are the record. Every run so far: 1 call, 0 failures, 27–40 s each.

## 2026-12-18 — Phases 2–4: graph retrieval, story, concepts, plan, review, invalidation, CLI

**Scope.** User request: "lets finish off rest of features". This covers roadmap Phases 2–4 and the README part of Phase 5. Video, Devpost page, time-saved report and submission are not done.

### Decisions
| Decision | Why | Alternatives rejected |
|---|---|---|
| Knowledge graph = typed nodes (evidence, claim, segment, chapter, concept, task, objective, company) derived from current revisions, plus typed edges (SUPPORTED_BY, HAS, USES, BELONGS_TO, REQUIRES, PURSUES, DESCRIBED_BY). Stored relationally and rebuilt on demand. | One source of truth with the revision store. No graph server to install for judges. | Neo4j, or a separate graph DB that could drift from revisions |
| GraphRAG = BM25 seeds (4) → bounded BFS (2 hops, decay 0.55) → rank → dedupe → budget of 8 nodes per chapter. Only those node keys and texts go into the prompt. Retrieval is stored in `revisions.meta_json`. | The retrieval is real and inspectable, and it demonstrably reaches the model: a unit test asserts every retrieved key appears in the prompt. | Dumping all evidence into the prompt; vector-only RAG |
| Downstream nodes (chapters, concepts, tasks) are never retrieval seeds. A document never depends on its own item prefix. | **Bug found in live e2e:** Story r2 had cited Story r1's chapters, then went stale against itself when concepts regenerated. Fixed, with a regression test. | — |
| Deterministic beat check: `support` = share of a beat's content words present in its cited sources (one hop). Below 0.45 → *weak link* flag in the UI. | On the first live story this marked the invented "spreadsheet" (0.00), the "explore new markets" (0.14) and the unsupported "community growing" (0.38) beats, while grounded beats scored ≥0.57. It is a lexical flag, not proof; paraphrases can be under-scored. | LLM-as-judge (an extra model call, and circular) |
| MMR: relevance = cosine(concept, objectives + audience problems), redundancy = max cosine to the shortlist and to concepts in finalised plans. λ 0.7, k = min(8, 2 × posts/week, pool − 3). Embeddings from local `nomic-embed-text` (Apache-2.0, licence read 2026-12-18). Labelled TF-IDF fallback if unavailable. | Real diversity computation. History makes later plans avoid repeating earlier ones. k ≤ pool − 3 always leaves real alternatives. | A single model call that "picks diverse ones" |
| Optimiser: exhaustive search over ≤16 selected concepts (max value, ties → fewer minutes), else greedy by value per incremental minute. A shared capture task counts once. `verifyPlan` re-checks every plan independently. | **Measured on the first live plan:** greedy alone scored 135 against an exact optimum of 187, so exact search ships for small pools and the greedy score is shown for transparency. | Greedy only (the 52-point gap was observed); ILP solver dependency |
| Scripts, captions and shot lists come from one bounded call for concepts without production notes. Replans reuse them, so a replan with the same concepts makes 0 model calls. | Bounded model use; deterministic replanning. | Regenerating everything on each replan |
| Targeted invalidation: every revision stores `deps_json` = hash of every item it rests on, transitively. A commit or retraction revokes only approvals whose snapshot no longer matches. `impactOf` runs the reverse traversal to preview this. | Replaces Phase 1's whole-document staleness. Unit and e2e tests show that a budget change keeps Brand approved, while a product-text change revokes exactly the documents citing ONB-PRODUCT. | Whole-document staleness (over-invalidates) |
| **A stale revision cannot be approved** (HTTP 412 in the API, Approve disabled in the UI). The founder regenerates, or edits and saves a new revision, which snapshots current facts. | **Bug found in live e2e:** approving a stale Brand r2 let the next commit re-revoke it. An approval of out-of-date facts cannot stand. | Re-snapshotting deps on approval (it would mutate an immutable revision) |
| Reject requires a note, is human-only, revokes the standing approval and is cleared by the next revision. Finalise is human-only, needs the exact current plan revision, checks all six steps are approved and not stale, re-verifies the budget, stores a frozen snapshot, and is idempotent per plan revision. | Meaningful review; the approval belongs to the exact revision. | — |
| Migration 3: `approvals.approver_type` with CHECK = 'human'. | "Approvals are human" can now be verified from stored data (`cli validate`), not just by code inspection. | — |
| CLI `demo` approves only with a TTY "y" or an explicit `--yes` from the operator. Without either, it stops and leaves the draft for review. | The human checkpoint stays real in the CLI. | Auto-approve in demo mode |

### Verification (actual results)
- `npx tsc --noEmit`: clean. `npx vitest run`: **32/32** (13 core + 19 pipeline), offline with a labelled provider test double.
- Live browser e2e on qwen2.5:7b and nomic-embed-text:
  - `phase1.e2e.mjs`: **30/30**, after reset. Includes the new targeted-invalidation checks.
  - `phase234.e2e.mjs --fresh`: **29/29**. Covers: stale prerequisite (Approve disabled → Edit → Save → Approve), live story, retrieval table, inspector, impact preview, graph and keyboard focus, live concepts, MMR labels, selection edit, live plan within budget, scripts, finalise blocked before approval, reject with note, rebuild clears rejection, infeasible replan refused with the plan unchanged, approve then finalise, duplicate finalise idempotent, outdated finalise → 409, no overflow at 390 px, no console or hydration errors.
- `next build`: passes (all 21 routes).
- `cli validate` on the live database: 34/34 invariants hold.
- Impeccable `detect`: 0 anti-patterns in source. Parsed pages: /plan clean; /story and /creative each have one heuristic `monotonous-spacing` (4px) flag, recorded but not changed because section rhythm is 16/48 px. The four advisory DESIGN.md drift notes carry over from Phase 1.
- Live runs during the final e2e:

| Tool | Model | Calls | Tokens (actual) | Duration |
|---|---|---|---|---|
| draft_brand_dna | qwen2.5:7b | 1 | 787+446 | 24.6 s |
| analyse_audience | qwen2.5:7b | 1 | 1057+669 | 37.9 s |
| construct_narrative | qwen2.5:7b | 1 | 2443+2123 | 121.3 s |
| explore_creative_space | qwen2.5:7b | 1 | 1302+1718 | 100.8 s |
| embed_concepts | nomic-embed-text | 1 | 605 | 1.0 s |
| write_production_notes | qwen2.5:7b | 1 | 743+937 | 55.2 s |

The full pipeline took 6 model calls; agent time was about 5.7 min on this machine. Human review time was not measured.

### Limitations and open items
- 7B model quality: concept pools repeat themes (redundancy 0.7–0.85 between picks), some story beats over-reach (only partly caught by the weak-link flag), and capture minutes are rough estimates.
- Concept-pool size depends on the model: the schema asks for 8–14. One live run returned 9, which leaves a shortlist of 6 and 3 alternatives.
- Story beats cannot be edited in place; the founder rejects with a note and regenerates. Concepts are edited by selection; the plan by budget.
- The source-retraction UI path has unit-test coverage only (not e2e).
- Mobile first-viewport finding from the Phase 1 finish review (24% vs 50%) is still open; the user has not decided.
- Not done: clean-machine setup test, git repository, video, Devpost page, time-saved report (no manual baseline measured, so none is claimed).
- CLI: `demo --yes` on a fresh scratch DB ran the full pipeline live (6 model calls, 7095+6138 tokens, 398 s), finalised plan r1, and `validate` passed 34/34 afterwards.

## 2026-12-18 — Product experience redesign (timeboxed, partial)
Founder cut the full redesign to a 15-minute timebox for submission. Done:
- Home page (`/`): value proposition, five-step visual workflow, "Start my content strategy" (creates a blank project) and "Explore an example project" (opens the fictional Cadence example, labelled "Example · fictional data"). Projects list for returning users. Never auto-opens a project.
- Multiple projects: `createWorkspace`, `listWorkspaces`, `deleteWorkspace`, `/api/projects`, current project via an httpOnly cookie. All API routes use the current project. The CLI uses the most recent project.
- Navigation renamed to the founder's journey: Your answers, My business, My audience, Story Studio, Content ideas, Production. Old URLs redirect.
- Plain workflow states (Approved / Needs your review / Out of date / Sent back / Not started) replace "Cleared rN" / "Draft rN". Revision history and approvals are kept in a collapsed "Version history and approvals" section. MMR scores, embedding model and optimiser method are in "Why this idea?" and "How … was chosen" expanders. Settings still lists models, calls and tokens.
- Evidence: highlighter marks removed. Claims show "Customer insight" / "You told us" / "Assumption" plus a source count; sources expand inline as before.
- Production: filming sessions shown as call-sheet cards: "One session → N posts", setup, equipment, and which posts use the footage. Filming time saved is labelled an estimate.
- Story-wall visual direction (chosen by the founder on the Impeccable decision, seed:16666481aa609314) applied through globals.css.
- Backend: onboarding gains optional industry, problems solved and preferred platforms; founder story is optional. Prompts no longer assume a tech startup. New idea formats (founder diary, POV, experiment, behind the scenes, demonstration, relatable, transformation, personal story, contrarian). Platform is validated against the founder's chosen platforms. A diversity measure (formats, chapters, mean similarity of picks vs top-relevance set) is stored with concepts. Chapter `focus` field. These changes are untested against the live model.
Not done (deferred): conversational one-question onboarding (the existing 5-step form is reused), storyboard Story Studio, a separate content-calendar page, a live non-software business run, updating Phase 1–4 e2e selectors, DESIGN.md / DESIGN_SYSTEM.md / UI_REFERENCES.md.
Verification: tsc clean; vitest 32/32 (test-double prompt keys updated); `next build` passes; `cli validate` on the live DB: 34/34 after removing two blank smoke-test projects; browser smoke test `tests/e2e/smoke.mjs` loads every page with no revision numbers in the main content, and the only console error is one 404 resource.

## 2026-12-18 — The Creative Edit (Content ideas review mode)
- One generated idea at a time: format, platform, hook, narrative direction, filming tasks (with setup and whether the shoot is shared), and estimated filming and editing minutes. A large cross passes, a large tick keeps. A short card transition plays between ideas. Progress bar and count, undo, and keyboard shortcuts (← pass, → keep, Z undo).
- Decisions are stored in the browser until "Save my picks". Saving commits a human revision of the concept selection through the existing `/api/concepts/selection` endpoint, noted "The Creative Edit: kept N, passed M". It needs the founder's approval as before. `setConceptSelection` now refuses an empty keep list and ignores unknown ids.
- The existing optimiser only reads `selected` concepts, so passed ideas cannot be planned. The production plan still needs human approval before it can be finalised. No new AI calls and no new dependencies.
- Evidence: the card lists each idea's sources and story chapter in an expander. Founder-facing flags are kept, plus a warning when an idea cites no source of its own. All 11 example ideas cite none; the warning is accurate.
- Tests: vitest 34/34. Two new tests: passed concepts never appear in plan items or filming sessions and the plan stays a draft; an empty or unknown keep list is refused. Browser test `tests/e2e/creative-edit.mjs`: 9/9 (tick, cross, undo, progress, reload persistence, finish screen, no page errors). It does not save, so the finalised example plan is untouched.
