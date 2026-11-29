export const SECTION_KEYS = [
  "executive_summary",
  "client_objectives",
  "project_overview",
  "scope_of_work",
  "deliverables",
  "timeline",
  "pricing",
  "assumptions",
  "next_steps",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

export const SECTION_LABELS: Record<SectionKey, string> = {
  executive_summary: "Executive Summary",
  client_objectives: "Client Objectives",
  project_overview: "Project Overview",
  scope_of_work: "Scope of Work",
  deliverables: "Deliverables",
  timeline: "Timeline",
  pricing: "Pricing Recommendation",
  assumptions: "Assumptions",
  next_steps: "Next Steps",
};

export type Sections = Record<SectionKey, string>;

export interface Objection {
  objection: string;
  explanation: string;
  response: string;
}

export interface Insights {
  score: number;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  objections: Objection[];
}

export interface IntakeInput {
  clientName: string;
  companyName: string;
  industry: string;
  budget: string;
  timeline: string;
  notes: string;
}

export type ProposalSource = "ai" | "mock" | "sample";

export interface Proposal {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  intake: IntakeInput;
  sections: Sections;
  insights: Insights | null;
  source: ProposalSource;
}

export const LIMITS = {
  notesMax: 8000,
  notesMin: 30,
  fieldMax: 120,
  sectionMax: 20000,
  titleMax: 200,
  instructionMax: 300,
};

/** Quick rewrite styles offered on every section. "custom" takes the owner's own instruction. */
export const REWRITE_STYLES = {
  shorter: "Shorter",
  formal: "More formal",
  persuasive: "More persuasive",
} as const;
export type RewriteStyle = keyof typeof REWRITE_STYLES | "custom";

/** Which insight a "Fix it" request points at. */
export type FixKind = "weakness" | "recommendation" | "objection";

/** Events sent from /api/generate as newline-delimited JSON. */
export type GenerateEvent =
  | { type: "delta"; text: string }
  | { type: "retry" }
  | { type: "saved"; id: string; editToken: string }
  | { type: "scoring" }
  | { type: "insights"; insights: Insights | null }
  | { type: "done"; id: string }
  | { type: "fallback"; reason: string }
  | { type: "error"; message: string };

/** Events sent from /api/proposals/[id]/fix as newline-delimited JSON. */
export type FixEvent =
  | { type: "fixing" }
  | { type: "fixed"; sections: Partial<Sections>; summary: string }
  | { type: "scoring" }
  | { type: "insights"; insights: Insights | null; previousScore: number | null }
  | { type: "error"; message: string };

/** Events sent from /api/proposals/[id]/rewrite as newline-delimited JSON. */
export type RewriteEvent =
  | { type: "delta"; text: string }
  | { type: "done"; content: string }
  | { type: "error"; message: string };
