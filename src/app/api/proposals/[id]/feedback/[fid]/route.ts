import { canEdit, getFeedback, saveFeedbackReply } from "@/lib/db";
import { editTokenOf } from "@/lib/ndjson";
import { parseReply } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** The owner saves their reply to a change request (typed, or edited after Maddux drafted it). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/proposals/[id]/feedback/[fid]">) {
  const { id, fid } = await ctx.params;
  if (!canEdit(id, editTokenOf(req))) return Response.json({ error: "This link is view-only." }, { status: 403 });
  const feedbackId = Number(fid);
  if (!Number.isSafeInteger(feedbackId) || !getFeedback(id, feedbackId)) return Response.json({ error: "Not found." }, { status: 404 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const reply = parseReply(body);
  if (reply === null) return Response.json({ error: "Keep the reply a bit shorter." }, { status: 400 });
  saveFeedbackReply(id, feedbackId, reply);
  return Response.json({ ok: true });
}
