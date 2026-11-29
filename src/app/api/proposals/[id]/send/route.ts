import { canEdit, getProposal, markEmailed, setClientEmail } from "@/lib/db";
import { emailProposalToClient } from "@/lib/mailer";
import { editTokenOf } from "@/lib/ndjson";
import { parseSendRequest } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Approve and send: the owner approves this version and Maddux emails the client the link.
 * Body: { clientEmail?, message? }. The message is the owner's note (often the reply to the
 * client's change request). Sending answers any open change requests and sets the status to Sent.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/send">) {
  const { id } = await ctx.params;
  if (!canEdit(id, editTokenOf(req))) return Response.json({ error: "This link is view-only." }, { status: 403 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = parseSendRequest(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  if (parsed.clientEmail) setClientEmail(id, parsed.clientEmail);

  const proposal = getProposal(id);
  if (!proposal) return Response.json({ error: "Not found." }, { status: 404 });
  const result = await emailProposalToClient(req, proposal, parsed.message);
  if (!result.ok) return Response.json({ error: result.error, copyLink: Boolean(result.copyLink) }, { status: result.status });

  markEmailed(id);
  const updated = getProposal(id)!;
  return Response.json({ ok: true, to: result.to, tracking: updated.tracking, feedback: updated.feedback });
}
