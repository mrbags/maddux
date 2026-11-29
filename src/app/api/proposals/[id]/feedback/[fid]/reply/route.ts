import { AIUnavailable, generateReply, isAIConfigured, isMockMode, safeJson } from "@/lib/ai";
import { canEdit, getFeedback, getProposal, profileForProposal, saveFeedbackReply } from "@/lib/db";
import { describe, editTokenOf } from "@/lib/ndjson";
import { checkAndRecord } from "@/lib/ratelimit";
import { LIMITS } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Maddux drafts the owner's reply to a change request. Saved as a draft; nothing is sent. */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/feedback/[fid]/reply">) {
  const { id, fid } = await ctx.params;
  if (!canEdit(id, editTokenOf(req))) return Response.json({ error: "This link is view-only." }, { status: 403 });
  const proposal = getProposal(id);
  const feedbackId = Number(fid);
  const fb = proposal && Number.isSafeInteger(feedbackId) ? getFeedback(id, feedbackId) : null;
  if (!proposal || !fb) return Response.json({ error: "Not found." }, { status: 404 });
  if (!isAIConfigured() && !isMockMode()) {
    return Response.json({ error: "AI drafting isn't available right now. You can still write the reply yourself." }, { status: 503 });
  }
  const limit = checkAndRecord(req, "reply");
  if (!limit.ok) return Response.json({ error: limit.error }, { status: limit.status });

  try {
    const raw = safeJson(await generateReply(proposal.intake, proposal.title, proposal.sections, fb.message, profileForProposal(id)));
    const reply = raw && typeof raw === "object" ? (raw as Record<string, unknown>).reply : null;
    if (typeof reply !== "string" || reply.trim().length < 10) throw new Error("reply failed validation");
    const text = reply.trim().slice(0, LIMITS.replyMax);
    saveFeedbackReply(id, feedbackId, text);
    return Response.json({ reply: text });
  } catch (err) {
    console.error("[maddux] reply draft failed:", describe(err));
    const error =
      err instanceof AIUnavailable
        ? "AI drafting isn't available right now. You can still write the reply yourself."
        : "Couldn't draft a reply just now. Try again in a minute.";
    return Response.json({ error }, { status: 502 });
  }
}
