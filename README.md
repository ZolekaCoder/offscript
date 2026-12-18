# Offscript

*Build the company. We'll help you tell its story.*

Offscript turns company knowledge into a production-ready content plan that a human has approved. It works in this order: company input and research notes become a typed knowledge graph. Graph retrieval grounds a narrative. The narrative feeds a diverse set of content concepts, and a budget-aware production plan is built from those. Every step needs human review, and the final plan can only be finalised after the founder approves its exact revision. The web studio and the CLI share one core.

## Free local setup (no API keys)

Requirements: Node 22.5+ (tested on Node 24.23) and [Ollama](https://ollama.com).

```bash
ollama pull qwen2.5:7b         # generation · open weights, Apache-2.0, ~4.7 GB
ollama pull nomic-embed-text   # embeddings for concept diversity · Apache-2.0, ~270 MB (optional: a labelled lexical fallback is used without it)
ollama serve                   # if not already running
npm install
npm run cli -- doctor          # checks both models are verified and reachable
npm run dev                    # http://localhost:3000
```

In the studio, choose **Load synthetic demo** on the Onboarding page to fill in Cadence, a fictional company. Every person, quote and number in it is synthetic and labelled that way. To run the whole pipeline from the terminal instead, use `npm run cli -- demo`, which asks you to approve each step.

## The workflow

| Step | What happens | Mechanism |
|---|---|---|
| Onboarding | Five steps that autosave as a draft. Confirm saves revision rN and records your approval of it. Each answer becomes a versioned founder source (`ONB<rev>-PRODUCT`, …). | Zod validation, optimistic concurrency |
| Brand DNA | The model drafts mission, positioning, voice, features, benefits and founder story. Each claim cites source codes. | Deterministic citation check: unknown codes are stripped, and each claim's basis (research / founder says / hypothesis) is derived from what it actually cites |
| Audience Lab | Interview and feedback notes become citable research (`RS-01`, `FB-01`). The model drafts 2–3 segments. Anything without a research citation stays a visible hypothesis. | Same citation check |
| **Story Studio** | Seven narrative chapters (origin → future). The model only sees facts retrieved from the approved knowledge graph. Thin chapters return a "material needed" gap instead of invented events. Beats that share few words with their sources are flagged as a *weak link*. | **GraphRAG:** BM25 seed retrieval, bounded 2-hop expansion over typed edges (SUPPORTED_BY, HAS, USES, …), hop decay, ranking and deduplication. Retrieved node keys are stored per chapter and shown in the UI |
| **Creative Lab** | The model proposes 10–12 concepts plus a shared list of capture tasks. Offscript then picks a diverse shortlist and shows relevance, redundancy and the reason for every pick and non-pick. The founder can include or exclude concepts. | **Iterative MMR** over local `nomic-embed-text` embeddings (λ 0.7). Redundancy is recomputed against the growing shortlist and against concepts already in finalised plans. A TF-IDF fallback is labelled as such |
| **Production plan** | The selection with the most value that fits your filming and editing minutes. A capture session counts once even when several posts use it. The plan includes a schedule, scripts, shot lists, captions and CTAs. Excluded concepts come with reasons, and assumptions are listed. | **Exact optimiser:** exhaustive search for 16 or fewer candidates, otherwise greedy by value per incremental minute. The greedy score is reported for comparison. The result is re-checked deterministically against the budget. Replanning is deterministic, and scripts are reused, so the model is called only for new concepts |
| **Review & finalise** | Edit, reject (with a note), approve, then finalise. The server refuses to finalise unless every step's current revision is approved and nothing it relies on has changed. Finalising stores a frozen snapshot and is idempotent. | Server-side state machine |
| **Impact & retraction** | "What depends on this?" on any source, claim or chapter. Retracting a source revokes approvals only on documents that rely on it. | **Targeted invalidation:** each revision stores a hash snapshot of everything it rests on, transitively. A change revokes only the approvals whose snapshot no longer matches |

**Invariants enforced in the core (`src/core`)**, and checked from stored data by `npm run cli -- validate`:
- Only a human can approve, reject or finalise. Agent tools have no path to any of them. Approvals record their approver type.
- Approval is tied to the exact current revision. A new revision revokes the standing approval. A revision whose dependencies have changed cannot be approved: regenerate it, or edit and save a new revision first.
- A change invalidates only the documents that rely on the changed item. Unrelated approvals survive.
- Model output is validated with Zod and retried once. On failure the previous revision is kept, and every call is logged.
- The provider fails closed. Only models listed in `src/core/ai/registry.ts` are ever called, and there is no paid fallback.
- An infeasible replan is refused and the previous plan stays unchanged.

## CLI (same core, same database)

```bash
npm run cli -- demo [--yes] [--reset] [--fresh]          # full pipeline on synthetic data; you approve each step (or pass --yes as the operator)
npm run cli -- status                                    # every step with targeted staleness
npm run cli -- plan --budget 45 [--editing 90] [--weeks 2]   # deterministic replan; scripts reused
npm run cli -- impact --source RS-01 | --claim <id> | --key <node>   # what a change would invalidate
npm run cli -- history [kind]                            # revisions, approvals, revocations
npm run cli -- validate                                  # stored invariants
npm run cli -- usage | models | doctor
```

Set `OFFSCRIPT_DB=/path/to/other.db` to run against a separate database.

## Tests

```bash
npm run typecheck
npm test                                    # 32 offline tests with a labelled provider test double (no live model)
node tests/e2e/phase1.e2e.mjs               # live browser QA, Phase 1 (RESETS the workspace)
node tests/e2e/phase234.e2e.mjs --fresh     # live browser QA, story → concepts → plan → reject → replan → finalise
```

## Architecture

![Offscript container view](docs/architecture.svg)

![Offscript workflow and approval gates](docs/workflow.svg)

Editable sources: [architecture.drawio](docs/architecture.drawio), [workflow.drawio](docs/workflow.drawio) (diagrams.net / draw.io). PNG previews: [architecture.png](docs/architecture.png), [workflow.png](docs/workflow.png). Generated from one layout by [docs/architecture/generate.py](docs/architecture/generate.py).

| Part | What it does | Where |
|---|---|---|
| Workflow engine | One bounded AI call per stage; output validated against a Zod JSON schema, retried once with the error; every call logged with model, tokens, duration, failures | `src/core/ai/agent.ts`, `pipeline.ts` |
| GraphRAG | Typed graph of evidence, claims, segments and objectives; BM25 seeds (4) then 2-hop expansion (decay 0.55, 8 facts per chapter); only retrieved facts reach the story prompt | `src/core/algo/graph.ts` |
| MMR shortlist | Cosine similarity on `nomic-embed-text` vectors, λ 0.7; labelled TF-IDF fallback; diversity of the pick is measured | `src/core/algo/mmr.ts`, `vectors.ts` |
| Optimiser | Exact search up to 16 ideas, else greedy; a shared filming session is counted once; `verifyPlan` re-checks the budget | `src/core/algo/optimiser.ts` |
| Versions & approvals | Immutable revisions with a dependency snapshot; human-only approval of the exact current revision; a changed fact revokes only dependent approvals; finalising needs all six approved | `src/core/repo.ts` |
| Model registry | Fail-closed list of verified free models; no paid fallback | `src/core/ai/registry.ts` |
| Storage | SQLite via `node:sqlite`: workspaces, documents, revisions, approvals, reviews, evidence, relationships, agent_runs, final_plans | `src/core/db.ts` |
| Validation | `offscript validate` checks 34 invariants (schemas, approvals, citations, budgets, snapshots) | `src/core/validate.ts` |



Data is stored locally in `data/offscript.db`, which is gitignored.

## AI disclosure

- **Development:** built with Claude Code (Anthropic Claude Opus) as an AI coding assistant. The Impeccable design skill was used for UI direction and review.
- **Runtime:** only local Ollama models with Apache-2.0 open weights: `qwen2.5:7b` for generation and `nomic-embed-text` for embeddings. No reranker is used. Retrieval ranking is BM25 plus graph hops.
- **Usage:** every runtime model call is logged with provider, model, attempts, tokens as reported by Ollama, duration and failures. See **AI & data** in the studio or `npm run cli -- usage`.

## Limitations

- `qwen2.5:7b` is small. It sometimes cites a source that does not support a beat (the *weak link* flag catches some cases, not all), produces repetitive concepts, and estimates capture minutes roughly. Every output is a draft for human review.
- Value scores are MMR relevance to your objectives and audience problems. They are a heuristic, not predicted performance.
- No website fetching: the company URL is stored for reference only. Nothing is ever published automatically.
