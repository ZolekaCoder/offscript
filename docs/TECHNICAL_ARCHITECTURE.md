# Proposed technical architecture

Next.js App Router, TypeScript, Tailwind, Zod, Lucide; SQLite locally or a deployment-compatible persistent database. Choose based on existing repository. Serverless local SQLite is not durable. Configurable eligible free LLM; verify terms and quotas. Shared core invoked by web routes and CLI.

## Data model
Workspace, Founder, Product, ProductFeature, BrandProfile, AudienceSegment, CustomerProblem, Evidence, Claim, Relationship, Narrative, Chapter, ContentConcept, Asset, CaptureTask, ProductionPlan, Decision, Performance, AgentRun. Add incrementally. Stable IDs, source references, revisions and timestamps. Use relational adjacency tables initially; no graph server required.

Example edges: founder EXPERIENCED problem; audience EXPERIENCES problem; product HAS feature; feature ADDRESSES problem; evidence SUPPORTS claim; chapter USES claim; concept BELONGS_TO chapter; concept REQUIRES asset. Record provenance and distinguish facts, founder assertions and hypotheses.

## Agent tools
inspect_product, analyse_audience, construct_narrative, explore_creative_space, check_similarity, verify_claims, optimise_production, request_approval, replan, analyse_performance. One orchestrator with bounded tools and persistent state. Validate model outputs; log model, duration, usage if available, errors and tool results. No self-approval.

## Algorithms
GraphRAG: seed retrieval via keyword/vector relevance; bounded multi-hop traversal; rank and deduplicate evidence; pass retrieved subgraph into LLM; record node IDs. A graph visualisation alone is not GraphRAG.
Narrative planning: directed chapter dependencies and goals; LLM realises stories grounded in real events. Do not invent founder history.
MMR: iteratively select argmax(lambda * relevance - (1-lambda) * maximum similarity to selected/history). Use embeddings if feasible; lexical fallback must be labelled. Scores are heuristics, not predicted virality.
Production: select concepts with value scores under time budget; shared tasks counted once. Maximise selected value subject to capture/edit costs and dependencies. Greedy marginal-value-per-incremental-cost acceptable; document non-optimality. Recheck constraints deterministically.
Truth maintenance: reverse dependency traversal from changed source; mark affected revisions stale; revoke approval; preserve unaffected records; preview targeted regeneration. Transactional updates and idempotent retries.

## CLI targets
`offscript demo`, `validate`, `impact --claim ID`, `plan --budget 90`, `history`, `benchmark`, `doctor`. Replay only if genuinely implemented. Offline fixture path must be labelled; no fake AI output.

## Safety and failure handling
Treat ingested text as untrusted data. Validate URL schemes, block private/link-local/loopback destinations including redirects and DNS resolution, limit response size/time. Do not expose keys. Preserve last valid state on failed calls. Human approval must precede external action. No publishing integration in current scope.

## v2 mandatory execution contract
One workflow state machine: draft knowledge → reviewed knowledge → draft narrative/concepts → draft feasible plan → human review → approved final plan. Any material revision invalidates corresponding approval; finalisation checks current revision and budget server-side. Draft optimisation may occur before approval; final plan must include only approved revisions. Evidence checks flag unsupported claims, not certify truth. Provider configuration must fail closed if free eligibility is not established; record verification and never silently switch to paid models. Keep model calls bounded and cache by input/model version where appropriate. Log usage without secrets or unnecessary personal data. Local SQLite and a local web server are acceptable engineering defaults pending confirmation of judge setup requirements.
