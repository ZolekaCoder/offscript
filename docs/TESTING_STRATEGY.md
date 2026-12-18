# Testing and benchmarks

## Invariants
- Approved content references valid narrative and exact revision.
- Factual claims have evidence or are flagged; evidence references do not prove truth by themselves.
- Production estimates stay within approved budget; count shared tasks once.
- Edited or stale content requires renewed approval.
- Duplicate requests do not create duplicate committed plans.
- Failed replanning preserves previous valid plan.
- Agent cannot approve its own recommendations.
- History is inspectable; unaffected content is unchanged during targeted rebuilding.

## Failure cases
Invalid/inaccessible URL, private network URL, malformed model output, provider unavailable, empty input, duplicate submission, interrupted onboarding, database error, changed claim, reduced budget, cancelled capture task, changed audience, edited approved script.

## Benchmark
Compare manual planning, generic LLM and Offscript on same inputs and deliverables. Record actual elapsed planning time, feasible concepts, estimated unique filming/editing time, repetitions, unsupported claims, budget violations, replan changes, calls/tokens. Distinguish estimates from measured savings. Use repeatable fixtures, explicit scoring criteria and disclose sample size and limitations. No invented results.

## Acceptance per batch
Run typecheck/build and relevant automated tests. Verify persistence, error recovery and browser interactions. Report commands, actual outputs and failures. Offline fixture demo is not proof of live AI functionality.

## v2 submission-critical tests
Test finalisation without approval, approval of outdated revision, rejection/edit flow, missing evidence, provider not configured, quota exhaustion without paid fallback, graph context actually reaching model, MMR selection recalculating redundancy, shared capture/edit costs and clean installation. Record actual commands/results; mark unrun tests unrun. Compare equivalent manual and agent deliverables, include human review and correction time; report wall-clock and active time separately if measured. A small single-founder benchmark is preliminary, not generalisable.
