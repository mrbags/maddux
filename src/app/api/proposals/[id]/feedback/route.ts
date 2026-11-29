import { addFeedback, countFeedbackSince, getProposal } from "@/lib/db";
import { alertOwner } from "@/lib/mailer";
import { checkAndRecord } from "@/lib/ratelimit";
import { parseFeedback } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * The client asks for changes from the view-only link. Their message is saved for the owner,
 * the status becomes Changes requested, and the owner gets an email if email is set up.
 * The message never appears on the client link; React escapes it on the owner's page
 * and the email template escapes it too.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/feedback">) {
  const { id } = await ctx.params;
  const proposal = getProposal(id);
  if (!proposal) return Response.json({ error: "Not found." }, { status: 404 });
  if (proposal.source === "sample") return Response.json({ error: "This is a sample." }, { status: 400 });
  if (proposal.tracking.acceptedAt) {
    return Response.json({ error: "This proposal has already been accepted. Reply to the email it came with instead." }, { status: 409 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = parseFeedback(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  if (countFeedbackSince(id, Date.now() - 24 * 60 * 60 * 1000) >= 10) {
    return Response.json({ error: "Lots of requests have been sent for this proposal today. Please reply by email instead." }, { status: 429 });
  }
  const limit = checkAndRecord(req, "feedback");
  if (!limit.ok) return Response.json({ error: limit.error }, { status: limit.status });

  const feedback = addFeedback(id, parsed.message);
  await alertOwner(req, proposal, feedback);
  return Response.json({ ok: true, changesAt: feedback.createdAt });
}
