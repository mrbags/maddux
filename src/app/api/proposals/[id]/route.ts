import { canEdit, getProposal, updateProposal } from "@/lib/db";
import { editTokenOf } from "@/lib/ndjson";
import { parseEdits } from "@/lib/validate";
import { toClientView } from "@/lib/view";

export const dynamic = "force-dynamic";

/** The owner (with the edit token) gets everything; anyone else gets the client view. */
export async function GET(req: Request, ctx: RouteContext<"/api/proposals/[id]">) {
  const { id } = await ctx.params;
  const proposal = getProposal(id);
  if (!proposal) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json(canEdit(id, editTokenOf(req)) ? proposal : toClientView(proposal));
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/proposals/[id]">) {
  const { id } = await ctx.params;
  if (!getProposal(id)) return Response.json({ error: "Not found." }, { status: 404 });
  if (!canEdit(id, editTokenOf(req))) return Response.json({ error: "This link is view-only." }, { status: 403 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const edits = parseEdits(body);
  if (!edits) return Response.json({ error: "Invalid edit." }, { status: 400 });
  const updated = updateProposal(id, edits);
  if (!updated) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ ok: true, updatedAt: Date.now() });
}
