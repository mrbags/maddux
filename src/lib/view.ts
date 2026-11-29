import { EMPTY_TRACKING, type Proposal } from "./types";

/**
 * What a client sees: the proposal itself and the business's branding, without
 * the discovery notes, the budget the freelancer was told, the score and
 * predicted objections, or the tracking details. Only whether (and when) it was
 * accepted is kept, never the name that was typed.
 */
export function toClientView(p: Proposal): Proposal {
  const accepted = p.tracking.acceptedAt !== null;
  return {
    ...p,
    intake: { clientName: p.intake.clientName, companyName: p.intake.companyName, industry: "", budget: "", timeline: "", notes: "" },
    insights: null,
    tracking: { ...EMPTY_TRACKING, status: accepted ? "accepted" : "draft", acceptedAt: p.tracking.acceptedAt },
    inWorkspace: false,
  };
}
