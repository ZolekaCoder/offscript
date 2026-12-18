# Submission gates — all initially unverified

## Eligibility (founder must confirm)
- [ ] Team of 2–4 eligible students; each has current enrolment evidence and meets age/location rules. *(2026-12-18: founder states "confirmed eligible"; evidence not seen by the agent.)*
- [ ] Official rules and deadline checked; resolve discrepancy or use earlier deadline. *(Exact deadline not restated in the session; not re-verified by the agent.)*
- [ ] Original work during competition; reused components and licences declared.

## Runtime and workflow
- [x] Every runtime model ID, free tier/open-weight licence, verification date and quota recorded; no paid fallback. *(Ollama `qwen2.5:7b` (generation) and `nomic-embed-text` (embeddings), both Apache-2.0, licences read locally 2026-12-18, no quota; fail-closed registry per role; no reranker.)*
- [x] Real end-to-end run: company → evidence → graph retrieval → narrative → diverse concepts → feasible draft → human review → final plan. *(2026-12-18: live in the browser (phase1 30/30 + phase234 --fresh 29/29) and via `cli demo --yes` on a separate DB; 6 model calls; see DECISION_LOG.)*
- [x] Human can inspect sources, assumptions and rationale, edit/reject/approve; approval tied to revision; no self-approval. *(Source inspector, retrieval table, impact preview, MMR reasons, exclusion reasons, assumptions; reject-with-note; finalise only on the approved exact revision; stale revisions cannot be approved; approver_type CHECK='human' verified by `cli validate`. Story beats are not editable in place, so review there means reject and regenerate.)*
- [ ] Free judge testing instructions work on a clean setup; fixture mode explicitly labelled and separate from live AI. *(README setup written; not yet tested on a clean machine. Demo input is labelled synthetic. There is no AI fixture mode: tests use a labelled test double.)*
- [ ] No secrets or private customer data in repository, logs or video. *(Phase 1 needs no secrets; DB and .env are gitignored; demo data is synthetic. Recheck before publishing.)*
- [x] Actual tests, failure handling and browser checks recorded. *(32 unit tests; live browser 30/30 + 29/29; next build; `cli validate`; failure cases: malformed output retry, provider down/unverified, infeasible replan, stale approval, outdated finalise, duplicate finalise. Open: Phase 1 mobile first-viewport finding.)*

## Deliverables
- [ ] Public repository or accepted workflow export, setup instructions and architecture diagram. *(README with setup, CLI, tests and a text architecture diagram for the full workflow; not a git repository yet, not public; not tested on a clean machine.)*
- [ ] English Devpost project page and YouTube/Vimeo video <=3 minutes showing complete run and checkpoint.
- [ ] AI disclosure: development tools, runtime models, calls/tokens (estimated if unavailable), reused components. *(README covers dev tools, both runtime models and the usage log. Reused npm packages and licences still to list.)*
- [ ] Time-saved report: same task/input, manual time, agent time, human review time, quality and limitations. No invented numbers. *(Agent time measured: ~5.7 min for 6 calls on the dev machine. No manual baseline or human review time measured, so no time-saved claim yet.)*
- [ ] Human judgement section: decisions, evidence, uncertainty, approval and rejection.
- [ ] Responsible AI section: privacy, bias, provenance, model failures, limitations and no automatic publishing.
- [ ] Submit before confirmed deadline; verify submission receipt.

## Evidence log template
Date | command/run | model/provider | calls | tokens (actual/estimated/unavailable) | elapsed | human review | result | limitations

## Demo sequence
Problem (20s), input and graph-grounded narrative (40s), diverse concepts and draft plan (45s), evidence review and approval/replan (45s), measured results and architecture (30s). Adjust to actual recording length. Never present fixture metrics as measured results.

## Evidence log (actual)
| Date | Command/run | Model/provider | Calls | Tokens | Elapsed | Human review | Result | Limitations |
|---|---|---|---|---|---|---|---|---|
| 2026-12-18 | API smoke run: brand draft | ollama/qwen2.5:7b | 1 | 771+502 (actual) | 31.4 s | Inspected by agent | OK | Cited founder sources only |
| 2026-12-18 | API smoke run: audience draft | ollama/qwen2.5:7b | 1 | 1032+586 (actual) | 32.6 s | Inspected by agent | OK | |
| 2026-12-18 | e2e: brand draft | ollama/qwen2.5:7b | 1 | 787+580 (actual) | 30.8 s | Scripted edit + approval | OK | |
| 2026-12-18 | e2e: audience draft | ollama/qwen2.5:7b | 1 | 1129+584 (actual) | 34.8 s | Scripted approval | OK | 0 research citations in segment 1 |
| 2026-12-18 | first-viewport tool clicked Regenerate (2×) | ollama/qwen2.5:7b | 2 | 829+684, 829+530 (actual) | 37.0 s, 29.3 s | None (unintended) | OK, approval correctly revoked | |
| 2026-12-18 | live story (API) | ollama/qwen2.5:7b | 1 | 2883+2384 (actual) | 136.9 s | Inspected by agent | OK, 7 chapters | Several over-reaching beats; led to weak-link check |
| 2026-12-18 | live concepts + MMR (API) | qwen2.5:7b + nomic-embed-text | 1+1 | 1442+1058, 284 (actual) | 62.1 s + 14.3 s | Inspected by agent | OK | Pool 7 → k ≥ pool; fixed (k ≤ pool−3, ask for ≥10) |
| 2026-12-18 | live plan (API) | ollama/qwen2.5:7b | 1 | not shown in API reply; logged | 32 s | Inspected by agent | Greedy 135 vs exact 187; scripts lost to ref mismatch | Fixed: exact search + tolerant concept matching |
| 2026-12-18 | e2e phase1 (reset) | ollama/qwen2.5:7b | 2 | 787+446, 1057+669 (actual) | 24.6 s, 37.9 s | Scripted human steps | 30/30 | |
| 2026-12-18 | e2e phase234 --fresh | qwen2.5:7b + nomic-embed-text | 4 | 2443+2123, 1302+1718, 605, 743+937 (actual) | 121.3, 100.8, 1.0, 55.2 s | Scripted human steps incl. reject, edit, approve, finalise | 29/29 | Earlier runs found 2 real bugs (self-dependency, stale approval) |
| 2026-12-18 | `cli demo --yes` on scratch DB (fresh) | qwen2.5:7b + nomic-embed-text | 6 | 7095+6138 total (actual) | 398 s | Operator --yes at each checkpoint | Finalised plan r1 (4 posts, 85/180 filming min); validate 34/34 | --yes is the operator approving; without TTY or --yes nothing is approved |
