import { z } from "zod";

/* ---------- Onboarding (founder input) ---------- */

const text = (max: number) => z.string().trim().max(max);

export const PLATFORMS = ["instagram", "tiktok", "youtube", "linkedin", "facebook", "pinterest", "x", "threads", "newsletter"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABEL: Record<Platform, string> = {
  instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", facebook: "Facebook",
  pinterest: "Pinterest", x: "X", threads: "Threads", newsletter: "Email newsletter",
};

/**
 * Founder input. Works for any business (a bakery, a clinic, a clothing label, software).
 * Required: business name, what it does, what it sells, who it is for, one objective, time budget.
 * Everything else may be skipped; skipped answers simply create no founder source.
 */
export const OnboardingSchema = z.object({
  company: z.object({
    name: text(120).min(1, "Business name is required"),
    industry: text(120).default(""),
    website: text(300).default(""),
    oneLiner: text(280).min(1, "Describe the business in one line"),
    product: text(2000).min(1, "Describe what you sell"),
    problems: text(2000).default(""),
    stage: z.enum(["idea", "prototype", "launched", "revenue"]).default("launched"),
  }),
  founder: z.object({
    name: text(120).default(""),
    background: text(2000).default(""),
    whyNow: text(2000).default(""),
  }),
  objectives: z.array(text(300).min(1)).min(1, "Add at least one objective").max(6),
  audience: z.object({
    description: text(2000).min(1, "Describe who your customers are"),
  }),
  platforms: z.array(z.enum(PLATFORMS)).max(9).default([]),
  timeBudget: z.object({
    filmingMinutesPerWeek: z.number().int().min(0).max(2400),
    editingMinutesPerWeek: z.number().int().min(0).max(2400),
    postsPerWeek: z.number().int().min(0).max(50),
  }),
  synthetic: z.boolean().default(false),
});
export type Onboarding = z.infer<typeof OnboardingSchema>;

/** Draft onboarding may be partial; it is validated strictly only on confirm. */
export const OnboardingDraftSchema = z.record(z.string(), z.unknown());

/* ---------- Claims and evidence ---------- */

export const BASES = ["research", "founder", "hypothesis"] as const;
export type Basis = (typeof BASES)[number];

export const ClaimSchema = z.object({
  id: z.string().min(1),
  text: text(600).min(1),
  basis: z.enum(BASES),
  evidence: z.array(z.string()).max(8).default([]),
});
export type Claim = z.infer<typeof ClaimSchema>;

/* ---------- Brand DNA ---------- */

export const BRAND_SECTIONS = [
  { key: "mission", label: "Mission" },
  { key: "positioning", label: "Positioning" },
  { key: "voice", label: "Voice" },
  { key: "features", label: "What you offer" },
  { key: "benefits", label: "What changes for customers" },
  { key: "founder_story", label: "Founder story" },
] as const;
export type BrandSectionKey = (typeof BRAND_SECTIONS)[number]["key"];

export const BrandSchema = z.object({
  sections: z.object(
    Object.fromEntries(BRAND_SECTIONS.map((s) => [s.key, z.array(ClaimSchema).max(8)])) as Record<
      BrandSectionKey,
      z.ZodArray<typeof ClaimSchema>
    >,
  ),
  unknowns: z.array(text(400).min(1)).max(10).default([]),
});
export type Brand = z.infer<typeof BrandSchema>;

/* ---------- Audience Lab ---------- */

export const SEGMENT_FIELDS = [
  { key: "jobs", label: "Jobs to be done" },
  { key: "problems", label: "Problems" },
  { key: "motivations", label: "Motivations" },
  { key: "objections", label: "Objections" },
  { key: "outcomes", label: "Desired outcomes" },
  { key: "connections", label: "Product connections" },
] as const;
export type SegmentFieldKey = (typeof SEGMENT_FIELDS)[number]["key"];

export const SegmentSchema = z.object({
  id: z.string().min(1),
  name: text(120).min(1),
  summary: text(600).default(""),
  fields: z.object(
    Object.fromEntries(SEGMENT_FIELDS.map((f) => [f.key, z.array(ClaimSchema).max(8)])) as Record<
      SegmentFieldKey,
      z.ZodArray<typeof ClaimSchema>
    >,
  ),
});
export type Segment = z.infer<typeof SegmentSchema>;

export const AudienceSchema = z.object({
  segments: z.array(SegmentSchema).max(6),
});
export type Audience = z.infer<typeof AudienceSchema>;

/* ---------- Model output shapes (no ids, no basis: the server decides those) ---------- */

export const AIClaimSchema = z.object({
  text: z.string().trim().min(1).max(600),
  evidence: z.array(z.string()).max(8),
});
export type AIClaim = z.infer<typeof AIClaimSchema>;

export const AIBrandSchema = z.object({
  mission: z.array(AIClaimSchema).min(1).max(3),
  positioning: z.array(AIClaimSchema).min(1).max(4),
  voice: z.array(AIClaimSchema).min(1).max(4),
  features: z.array(AIClaimSchema).min(1).max(6),
  benefits: z.array(AIClaimSchema).min(1).max(6),
  founder_story: z.array(AIClaimSchema).max(4),
  unknowns: z.array(z.string().trim().min(1).max(400)).max(8),
});
export type AIBrand = z.infer<typeof AIBrandSchema>;

export const AISegmentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(600),
  jobs: z.array(AIClaimSchema).min(1).max(5),
  problems: z.array(AIClaimSchema).min(1).max(5),
  motivations: z.array(AIClaimSchema).min(1).max(5),
  objections: z.array(AIClaimSchema).min(1).max(5),
  outcomes: z.array(AIClaimSchema).min(1).max(5),
  connections: z.array(AIClaimSchema).min(1).max(5),
});
export const AIAudienceSchema = z.object({
  segments: z.array(AISegmentSchema).min(1).max(3),
});
export type AIAudience = z.infer<typeof AIAudienceSchema>;

/* ---------- Evidence input ---------- */

export const EvidenceInputSchema = z.object({
  kind: z.enum(["research", "feedback"]),
  label: text(160).min(1, "Give the note a source label, e.g. 'Interview, 12 Dec'"),
  text: text(4000).min(10, "Paste at least a sentence of the note"),
  synthetic: z.boolean().default(false),
});
export type EvidenceInput = z.infer<typeof EvidenceInputSchema>;

/* ======================= Phase 2–3 documents ======================= */

/** A sourced statement whose sources are graph node keys (claim:…, ev:…, seg:…). */
export const BeatSchema = z.object({
  id: z.string().min(1),
  text: text(600).min(1),
  basis: z.enum(BASES),
  sources: z.array(z.string()).max(10).default([]),
  /** Lexical support: share of the beat's content words found in its cited sources (0–1). A flag, not proof. */
  support: z.number().min(0).max(1).optional(),
});
export type Beat = z.infer<typeof BeatSchema>;
export const WEAK_SUPPORT = 0.45;

export const CHAPTER_KEYS = ["origin", "problem", "journey", "obstacles", "transformation", "community", "future"] as const;
export const CHAPTER_LABEL: Record<(typeof CHAPTER_KEYS)[number], string> = {
  origin: "Origin",
  problem: "The problem",
  journey: "The journey",
  obstacles: "Obstacles",
  transformation: "Transformation",
  community: "Community",
  future: "What comes next",
};
/** Narrative plan: directed dependencies between chapters (a chapter's goal assumes its predecessors). */
export const CHAPTER_DEPENDS: Record<(typeof CHAPTER_KEYS)[number], (typeof CHAPTER_KEYS)[number][]> = {
  origin: [],
  problem: ["origin"],
  journey: ["origin", "problem"],
  obstacles: ["journey"],
  transformation: ["problem", "obstacles"],
  community: ["transformation"],
  future: ["transformation"],
};
export const CHAPTER_GOAL: Record<(typeof CHAPTER_KEYS)[number], string> = {
  origin: "Why the founder started: the moment and the person behind it",
  problem: "The problem the audience lives with, in their own words",
  journey: "How the business was built and what was learned along the way",
  obstacles: "Real setbacks, trade-offs and doubts",
  transformation: "What changes for the customer once the problem is solved",
  community: "The customers and people around the business, and what they say",
  future: "Where the business is going next and why it matters",
};

export const ChapterSchema = z.object({
  id: z.string().min(1),
  key: z.enum(CHAPTER_KEYS),
  title: text(160).min(1),
  goal: text(400),
  summary: text(1200).default(""),
  beats: z.array(BeatSchema).max(8),
  dependsOn: z.array(z.string()).default([]),
  gap: text(600).default(""),
  /** Founder's choice: only focused chapters feed content ideas. */
  focus: z.boolean().default(true),
});
export type Chapter = z.infer<typeof ChapterSchema>;
export const StorySchema = z.object({ chapters: z.array(ChapterSchema).min(1).max(10) });
export type Story = z.infer<typeof StorySchema>;

/** Creative formats used for new ideas. Older formats stay valid so earlier revisions still load. */
export const CREATIVE_FORMATS = ["founder_diary", "pov", "experiment", "behind_the_scenes", "demonstration", "relatable", "transformation", "personal_story", "contrarian"] as const;
const LEGACY_FORMATS = ["short_video", "carousel", "thread", "tutorial", "demo", "interview", "newsletter"] as const;
export const FORMATS = [...CREATIVE_FORMATS, ...LEGACY_FORMATS] as const;
export const FORMAT_LABEL: Record<(typeof FORMATS)[number], string> = {
  founder_diary: "Founder diary",
  pov: "POV video",
  experiment: "Experiment",
  behind_the_scenes: "Behind the scenes",
  demonstration: "Demonstration",
  relatable: "Relatable moment",
  transformation: "Customer transformation",
  personal_story: "Personal story",
  contrarian: "Contrarian take",
  short_video: "Short video",
  carousel: "Carousel",
  thread: "Text thread",
  tutorial: "Tutorial",
  demo: "Demonstration",
  interview: "Interview",
  newsletter: "Newsletter",
};
export const FORMAT_HINT: Record<(typeof CREATIVE_FORMATS)[number], string> = {
  founder_diary: "the founder talking to camera about a real day or decision",
  pov: "'POV:' first-person video of a real situation from the customer's or founder's side",
  experiment: "trying something on camera and showing the honest result",
  behind_the_scenes: "how the work really gets made or done",
  demonstration: "showing the product or service working, start to finish",
  relatable: "a funny or familiar situation customers recognise (no mockery of customers)",
  transformation: "before and after for a real customer; only if the DATA contains a real customer story, otherwise plan to film one",
  personal_story: "a moment from the founder's own journey that the DATA states",
  contrarian: "a respectful take that disagrees with common advice in the industry",
};
export const TASK_KINDS = ["filming", "screen_recording", "photo", "interview", "writing"] as const;

export const CaptureTaskSchema = z.object({
  id: z.string().min(1),
  title: text(200).min(1),
  kind: z.enum(TASK_KINDS),
  minutes: z.number().int().min(0).max(600),
  setup: text(200).default(""),
  equipment: z.array(text(80)).max(6).default([]),
});
export type CaptureTask = z.infer<typeof CaptureTaskSchema>;

export const ProductionSchema = z.object({
  hook: text(300),
  script: z.array(text(400)).max(10),
  caption: text(1200),
  cta: text(200),
  shots: z.array(z.object({ description: text(300), taskId: z.string() })).max(12),
});
export type Production = z.infer<typeof ProductionSchema>;

export const ConceptSchema = z.object({
  id: z.string().min(1),
  chapterId: z.string().min(1),
  format: z.enum(FORMATS),
  platform: text(60),
  title: text(160).min(1),
  hook: text(300),
  angle: text(600),
  sources: z.array(z.string()).max(10).default([]),
  taskIds: z.array(z.string()).max(8).default([]),
  editMinutes: z.number().int().min(0).max(600),
  /** The business objective this idea serves (founder's words). */
  objective: text(300).default(""),
  /** Deterministic checks the founder should see (platform swapped, needs a real customer, …). */
  flags: z.array(text(200)).max(6).default([]),
  selected: z.boolean(),
  scores: z.object({ relevance: z.number(), redundancy: z.number(), mmr: z.number(), rank: z.number().nullable() }),
  note: text(400).default(""),
});
export type Concept = z.infer<typeof ConceptSchema>;

export const ConceptsSchema = z.object({
  concepts: z.array(ConceptSchema).min(1).max(20),
  tasks: z.array(CaptureTaskSchema).max(30),
  selection: z.object({
    method: z.enum(["embedding", "lexical"]),
    model: z.string(),
    lambda: z.number().min(0).max(1),
    k: z.number().int().min(1),
    query: z.string(),
    history: z.number().int().min(0),
    /** Measured, not claimed: how different the picked ideas are from each other. */
    diversity: z
      .object({
        formats: z.number().int(),
        chapters: z.number().int(),
        meanSimilarityPicked: z.number(),
        meanSimilarityTopRelevance: z.number(),
      })
      .optional(),
  }),
});
export type Concepts = z.infer<typeof ConceptsSchema>;

export const PlanItemSchema = z.object({
  conceptId: z.string(),
  week: z.number().int().min(1),
  day: z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]),
  production: ProductionSchema.nullable(),
});
export const PlanSchema = z.object({
  budget: z.object({ filmingMinutes: z.number().int().min(0), editingMinutes: z.number().int().min(0), maxPosts: z.number().int().min(0), weeks: z.number().int().min(1).max(8) }),
  items: z.array(PlanItemSchema).max(40),
  excluded: z.array(z.object({ conceptId: z.string(), reason: text(300) })),
  sessions: z.array(z.object({ taskId: z.string(), week: z.number().int().min(1), day: z.string(), usedBy: z.array(z.string()) })),
  totals: z.object({ filmingMinutes: z.number(), editingMinutes: z.number(), value: z.number(), sharedSavingMinutes: z.number() }),
  optimiser: z.object({ method: z.string(), optimum: z.number().nullable(), gap: z.number().nullable(), note: z.string() }),
  assumptions: z.array(text(400)).max(20),
});
export type Plan = z.infer<typeof PlanSchema>;
export type PlanItem = z.infer<typeof PlanItemSchema>;
