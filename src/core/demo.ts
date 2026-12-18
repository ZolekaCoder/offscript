import type { EvidenceInput, Onboarding } from "./schemas";

/**
 * SYNTHETIC demo input. Cadence is a fictional company; every person, quote and
 * number below is invented for demonstration and labelled synthetic in the UI.
 * This is founder-style input data, not AI output.
 */
export const DEMO_ONBOARDING: Onboarding = {
  company: {
    name: "Cadence",
    industry: "Education software",
    website: "",
    oneLiner: "An AI study planner that turns every syllabus into one realistic week-by-week plan.",
    product:
      "Students upload their course syllabi (PDF or text). Cadence extracts every deadline and exam, estimates effort per task from past behaviour, and builds a weekly plan that warns when deadlines collide. It syncs to Google Calendar and re-plans when a task slips.",
    problems: "Students miss deadlines because syllabi list them in different places, and they underestimate how long assignments take.",
    stage: "prototype",
  },
  founder: {
    name: "Amara Okafor (synthetic)",
    background:
      "Second-year computer science student. Built the first version as a spreadsheet after three assignment deadlines landed on the same Friday and she missed one. Co-founder handles the calendar integration.",
    whyNow:
      "Course loads at her university moved to continuous assessment this year, so students now track 30 or more graded items per semester instead of a few exams.",
  },
  objectives: [
    "Get 200 students at two universities onto the beta before exam season",
    "Explain why a plan beats a to-do list without sounding like a productivity guru",
  ],
  audience: {
    description:
      "University students taking four or more courses, especially first- and second-years who have not yet built a planning habit, and students who work part-time.",
  },
  platforms: ["instagram", "tiktok", "linkedin"],
  timeBudget: { filmingMinutesPerWeek: 90, editingMinutesPerWeek: 60, postsPerWeek: 4 },
  synthetic: true,
};

export const DEMO_EVIDENCE: EvidenceInput[] = [
  {
    kind: "research",
    label: "Interview, student A, 9 Dec (synthetic)",
    text: "I miss things because three syllabi say three different things about when stuff is due. I only notice a clash the night before.",
    synthetic: true,
  },
  {
    kind: "research",
    label: "Interview, student B, 11 Dec (synthetic)",
    text: "I tried Notion templates but I spend more time maintaining the template than studying. I work 15 hours a week at a café so my evenings are already gone.",
    synthetic: true,
  },
  {
    kind: "feedback",
    label: "Beta feedback form, 14 Dec (synthetic)",
    text: "The collision warning is the only thing I actually look at. I don't trust the effort estimates yet, they said two hours for an essay that took me six.",
    synthetic: true,
  },
];
