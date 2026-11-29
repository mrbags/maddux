import { acceptProposal, getProposal } from "@/lib/db";
import { parseAcceptName } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** The client accepts the proposal by typing their name. Only the first acceptance counts. */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/accept">) {
  const { id } = await ctx.params;
  const proposal = getProposal(id);
  if (!proposal) return Response.json({ error: "Not found." }, { status: 404 });
  if (proposal.source === "sample") return Response.json({ error: "This is a sample." }, { status: 400 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const name = parseAcceptName(body);
  if (!name) return Response.json({ error: "Type your full name to accept." }, { status: 400 });
  if (!acceptProposal(id, name)) {
    return Response.json({ error: "This proposal has already been accepted." }, { status: 409 });
  }
  const acceptedAt = getProposal(id)?.tracking.acceptedAt ?? Date.now();
  // The name is not sent back: the client page shows only that it was accepted, and when.
  return Response.json({ ok: true, acceptedAt });
}
