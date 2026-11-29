import { canEdit, getProposal, markSent, resetTracking } from "@/lib/db";
import { editTokenOf } from "@/lib/ndjson";

export const dynamic = "force-dynamic";

/** The owner's view of where the proposal stands with the client. */
export async function GET(req: Request, ctx: RouteContext<"/api/proposals/[id]/status">) {
  const { id } = await ctx.params;
  if (!canEdit(id, editTokenOf(req))) return Response.json({ error: "Not found." }, { status: 404 });
  const p = getProposal(id);
  if (!p) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ tracking: p.tracking, inWorkspace: p.inWorkspace, feedback: p.feedback });
}

/** { action: "sent" } marks it sent (copying the client link does this); "reset" sets it back to a draft. */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/status">) {
  const { id } = await ctx.params;
  if (!canEdit(id, editTokenOf(req))) return Response.json({ error: "This link is view-only." }, { status: 403 });
  let action: unknown;
  try {
    action = ((await req.json()) as Record<string, unknown>)?.action;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (action === "sent") markSent(id);
  else if (action === "reset") resetTracking(id);
  else return Response.json({ error: "Unknown action." }, { status: 400 });
  return Response.json({ tracking: getProposal(id)!.tracking });
}
