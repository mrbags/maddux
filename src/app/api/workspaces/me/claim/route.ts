import { canEdit, claimProposal, listProposals, workspaceByToken } from "@/lib/db";
import { workspaceTokenOf } from "@/lib/ndjson";
import { parseEditLink } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Add a proposal to this workspace. Holding the proposal's edit link proves
 * it's yours, so send { link } (the pasted edit link) or { id, editToken }.
 */
export async function POST(req: Request) {
  const ws = workspaceByToken(workspaceTokenOf(req));
  if (!ws) return Response.json({ error: "That workspace link doesn't work." }, { status: 404 });
  let body: Record<string, unknown>;
  try {
    body = ((await req.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const target =
    typeof body.id === "string" && typeof body.editToken === "string"
      ? { id: body.id, token: body.editToken }
      : parseEditLink(body.link);
  if (!target) {
    return Response.json({ error: "Paste the proposal's edit link: the one with /edit/ in it." }, { status: 400 });
  }
  if (!canEdit(target.id, target.token)) {
    return Response.json({ error: "That edit link doesn't open a proposal. Check you copied all of it." }, { status: 404 });
  }
  claimProposal(target.id, ws.id);
  return Response.json({ ok: true, proposals: listProposals(ws.id) });
}
