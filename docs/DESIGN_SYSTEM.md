# Design direction

Impeccable, editorial, mature creative software. Reference Linear's precision, Are.na's editorial restraint, Milanote's creative organisation and Readymag's typography. Do not clone them. Warm white/ivory, near-black, muted olive, fine borders, editorial serif display and readable sans-serif body. Restrained motion, consistent spacing, no generic AI gradients, glassmorphism, repetitive card grids, decorative sparkles or fake metrics.

## Foundational reading translated into requirements
- Don Norman, The Design of Everyday Things: visible affordances, feedback, recoverable errors.
- Steve Krug, Don't Make Me Think: obvious navigation and next actions.
- Alan Cooper et al., About Face: goal-directed workflows.
- Jenifer Tidwell et al., Designing Interfaces: familiar patterns appropriate to tasks.
- Jef Raskin, The Humane Interface: minimise cognitive and interaction overhead.
- Luke Wroblewski, Mobile First: prioritise essential actions on narrow screens.
- Robert Bringhurst, The Elements of Typographic Style: hierarchy, rhythm and legibility.
- Edward Tufte, Envisioning Information: evidence-rich, honest visualisations.

## Workspaces
Overview: next action, narrative progress, review queue. Onboarding: progressive disclosure, back/continue, saved drafts. Brand DNA: editable editorial document with evidence inspector. Audience Lab: segment navigation, research notes, problems and assumptions. Story Studio: chapters/timeline and graph. Creative Lab: concept comparison and rationale. Production: capture sheet, assets, schedule and budget. Intelligence: labelled metrics and uncertainty. Settings: provider and workspace configuration.

Desktop sidebar; responsive mobile navigation; visible current location. Primary actions distinct, destructive actions confirmed, keyboard focus visible, accessible contrast, meaningful loading/empty/error states. Graph should have accessible list alternative. Inspect real desktop and mobile layouts in browser; fix overflow, alignment and interaction issues. Never claim browser QA if unavailable.

## v2 priority and review interaction
Keep one clear primary action per workflow step. Review screen shows proposed story, source evidence, assumptions, alternatives and estimated production cost beside edit/reject/approve controls. Distinguish draft from approved state in text, not colour alone. On mobile stack evidence below concept and keep review actions reachable. Do not build decorative pages before the core works; clearly label unavailable features.
