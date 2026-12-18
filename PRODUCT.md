# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Next.js (App Router) + TypeScript, SQLite through Node's built-in `node:sqlite`, Zod validation. A shared core in `src/core` is used by both the web routes and the future CLI. Runtime AI is local Ollama `qwen2.5:7b` (open weights, Apache-2.0). Confirmed by the founder on 2026-12-18.

## Users
Founders of any kind of business: food, fashion, beauty, services and software. They are time-poor, handle their own marketing, work mostly on a laptop, and have their story in their heads rather than in a plan. Never assume a tech startup. (Updated by the founder's redesign brief, 2026-12-18; the earlier "technical founders" focus is retired.)

## Product Purpose
Offscript helps founders turn their businesses, personal journeys and everyday work into compelling stories and realistic content production plans that a human has approved. The focus is storytelling, not content volume. Success means a founder spends less planning time, including review and correction, and ends up with a feasible plan grounded in evidence. Hackathon entry: AI Agents for Founders Challenge (HETIC 2026). The founder confirmed team eligibility on 2026-12-18.

## Positioning
Differentiation hypotheses, not verified market claims:
- A persistent company story instead of independent posts.
- Evidence linked to every claim.
- Hypotheses kept separate from research.
- Approval tied to an exact revision.
- Production plans that count shared capture tasks once.

## Operating Context
A single founder works through a local web studio, and later a CLI:
1. Onboarding: company, founder, objectives, audience, time budget.
2. Brand DNA: an editable, approvable brand document.
3. Audience Lab: segments, jobs, problems, objections and outcomes. Each item is marked as hypothesis or research.
4. Later phases: graph, story, concepts, production and review.

## Capabilities and Constraints
- Runtime models must be free. There is no paid fallback, and the app fails closed when the provider is unavailable.
- Every model call is logged with provider, model, tokens (actual or labelled estimates), duration and failures.
- A human approves exact revisions. The agent never approves its own output.
- Offline fixtures are labelled explicitly and never presented as live AI output.
- Demo data is synthetic.
- Out of scope: automatic publishing, video editing, virality prediction.

## Brand Commitments
The name is Offscript, with the line "Build the company. We'll help you tell its story." The voice is plain, honest, and editorially serious. No hype and no fake metrics.

## Evidence on Hand
There are no real customers, testimonials or benchmarks. All demo company data is synthetic and must be labelled as such.

## Product Principles
- Story over volume.
- Evidence before assertion: label hypotheses as hypotheses.
- A human decides. Approval belongs to a specific revision.
- Be frugal: use small free models with bounded calls, and log every one.
- Preserve the last valid state when anything fails.

## Accessibility & Inclusion
Meet WCAG 2.2 AA: visible focus, keyboard operation, and state shown in text rather than colour alone.
