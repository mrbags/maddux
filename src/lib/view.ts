import { EMPTY_TRACKING, type Proposal } from "./types";

/**
 * What a client sees: the proposal itself and the business's branding, without
 * the discovery notes, the budget the freelancer was told, the score and
 * predicted objections, or the tracking details. Only whether (and when) it was
 * accepted is kept, never the name that was typed.
 */
export function toClientView(p: Proposal): Proposal {
  const accepted = p.tracking.acceptedAt !== null;
  // The client may see that their own change request was sent, but not what was written or answered.
  const changes = !accepted && p.tracking.status === "changes";
  return {
    ...p,
    intake: {
      clientName: p.intake.clientName,
      clientEmail: "",
      companyName: p.intake.companyName,
      industry: "",
      budget: "",
      timeline: "",
      notes: "",
    },
    insights: null,
    tracking: {
      ...EMPTY_TRACKING,
      status: accepted ? "accepted" : changes ? "changes" : "draft",
      acceptedAt: p.tracking.acceptedAt,
      changesAt: changes ? p.tracking.changesAt : null,
    },
    inWorkspace: false,
    feedback: [],
  };
}
