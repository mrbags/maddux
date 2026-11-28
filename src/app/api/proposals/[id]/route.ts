import { getProposal, updateProposal } from "@/lib/db";
import { parseEdits } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: RouteContext<"/api/proposals/[id]">) {
  const { id } = await ctx.params;
  const proposal = getProposal(id);
  if (!proposal) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json(proposal);
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/proposals/[id]">) {
  const { id } = await ctx.params;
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
