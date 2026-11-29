import { canEdit, claimProposal, createWorkspace } from "@/lib/db";
import { checkAndRecord } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Make a new workspace: a private link that works like a login, with no account.
 * Optionally pass { claim: { id, editToken } } to put a proposal in it straight away.
 */
export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = ((await req.json()) ?? {}) as Record<string, unknown>;
  } catch {
    /* no body is fine */
  }
  const limit = checkAndRecord(req, "workspace");
  if (!limit.ok) return Response.json({ error: limit.error }, { status: limit.status });

  const ws = createWorkspace();
  const claim = (body.claim ?? null) as { id?: unknown; editToken?: unknown } | null;
  if (claim && typeof claim.id === "string" && typeof claim.editToken === "string" && canEdit(claim.id, claim.editToken)) {
    claimProposal(claim.id, ws.id);
  }
  return Response.json({ token: ws.token });
}
