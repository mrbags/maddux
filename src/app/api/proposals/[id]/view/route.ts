import { getProposal, markViewed } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * The client view calls this once when it opens. It isn't called from the
 * owner's own browser, and link previews don't run scripts, so a view here
 * is (almost always) the client.
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/proposals/[id]/view">) {
  const { id } = await ctx.params;
  if (!getProposal(id)) return Response.json({ error: "Not found." }, { status: 404 });
  markViewed(id);
  return new Response(null, { status: 204 });
}
