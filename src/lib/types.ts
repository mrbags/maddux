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
  /** Where Approve and send emails the proposal. Required for new proposals; older ones may not have it. */
  clientEmail: string;
  companyName: string;
  industry: string;
  budget: string;
  timeline: string;
  notes: string;
}

export type ProposalSource = "ai" | "mock" | "sample";

/** Where a proposal stands with the client. "changes" is a side step: the client asked for changes. */
export const STATUSES = ["draft", "sent", "viewed", "changes", "accepted"] as const;
export type ProposalStatus = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<ProposalStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  viewed: "Viewed",
  changes: "Changes requested",
  accepted: "Accepted",
};
/** The main path shown on the status stepper. */
export const STEPPER = ["draft", "sent", "viewed", "accepted"] as const;

export interface Tracking {
  status: ProposalStatus;
  sentAt: number | null;
  viewedAt: number | null;
  viewCount: number;
  acceptedAt: number | null;
  /** The name the client typed when accepting. Owner only, never sent to the client view. */
  acceptedName: string | null;
  /** When the client last asked for changes. */
  changesAt: number | null;
  /** When the proposal was last emailed to the client, and how many times. */
  emailedAt: number | null;
  emailCount: number;
}

/** A client's request for changes, and the owner's answer. Owner only. */
export interface Feedback {
  id: number;
  createdAt: number;
  message: string;
  /** The owner's reply, drafted with Maddux or typed. Sent with the next Approve and send. */
  reply: string;
  /** When it was answered by an Approve and send; null while open. */
  resolvedAt: number | null;
}

/** One service the business offers, with how it charges for it. */
export interface Service {
  name: string;
  rate: string;
  note: string;
}

/** The business behind the proposals: saved once in a workspace, used for every proposal. */
export interface BusinessProfile {
  businessName: string;
  tagline: string;
  email: string;
  website: string;
  /** A small image as a data URL (uploaded and resized in the browser) or an https URL. */
  logo: string;
  services: Service[];
  pricingNotes: string;
}

/** The public part of a profile: what a client sees on the proposal and the PDF. */
export type Brand = Pick<BusinessProfile, "businessName" | "tagline" | "email" | "website" | "logo">;

export interface Proposal {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  intake: IntakeInput;
  sections: Sections;
  insights: Insights | null;
  source: ProposalSource;
  tracking: Tracking;
  /** The business's branding, when the proposal belongs to a workspace with a profile. */
  brand: Brand | null;
  /** Whether the proposal is in a workspace (owner view only; always false for the client). */
  inWorkspace: boolean;
  /** The client's change requests, newest first. Owner only; always empty for the client. */
  feedback: Feedback[];
}

/** A row on the dashboard. */
export interface ProposalSummary {
  id: string;
  editToken: string;
  title: string;
  clientName: string;
  companyName: string;
  createdAt: number;
  updatedAt: number;
  score: number | null;
  value: { amount: number; label: string } | null;
  tracking: Tracking;
}

export const EMPTY_TRACKING: Tracking = {
  status: "draft",
  sentAt: null,
  viewedAt: null,
  viewCount: 0,
  acceptedAt: null,
  acceptedName: null,
  changesAt: null,
  emailedAt: null,
  emailCount: 0,
};

export const LIMITS = {
  notesMax: 8000,
  notesMin: 30,
  fieldMax: 120,
  sectionMax: 20000,
  titleMax: 200,
  instructionMax: 300,
  acceptNameMax: 80,
  emailMax: 200,
  feedbackMin: 5,
  feedbackMax: 2000,
  replyMax: 4000,
  profileFieldMax: 120,
  servicesMax: 12,
  serviceNoteMax: 200,
  pricingNotesMax: 1500,
  /** Logo as a data URL, after resizing in the browser. */
  logoDataMax: 200_000,
  logoUrlMax: 500,
};

/** Quick rewrite styles offered on every section. "custom" takes the owner's own instruction. */
export const REWRITE_STYLES = {
  shorter: "Shorter",
  formal: "More formal",
  persuasive: "More persuasive",
} as const;
export type RewriteStyle = keyof typeof REWRITE_STYLES | "custom";

/** Which insight a "Fix it" request points at. "feedback" is a client's change request (index is its id). */
export type FixKind = "weakness" | "recommendation" | "objection" | "feedback";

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
