import type { Proposal } from "./types";

/**
 * What a client sees: the proposal itself, without the discovery notes,
 * the budget the freelancer was told, or the score and predicted objections.
 */
export function toClientView(p: Proposal): Proposal {
  return {
    ...p,
    intake: { clientName: p.intake.clientName, companyName: p.intake.companyName, industry: "", budget: "", timeline: "", notes: "" },
    insights: null,
  };
}
