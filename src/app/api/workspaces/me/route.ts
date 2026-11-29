import { listProposals, saveProfile, workspaceByToken } from "@/lib/db";
import { workspaceTokenOf } from "@/lib/ndjson";
import { parseProfileInput } from "@/lib/validate";

export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "That workspace link doesn't work. Check you copied all of it." };

/** The workspace's profile and proposals. The token travels in a header, never the URL. */
export async function GET(req: Request) {
  const ws = workspaceByToken(workspaceTokenOf(req));
  if (!ws) return Response.json(NOT_FOUND, { status: 404 });
  return Response.json({ profile: ws.profile, proposals: listProposals(ws.id) });
}

/** Save the business profile. */
export async function PUT(req: Request) {
  const ws = workspaceByToken(workspaceTokenOf(req));
  if (!ws) return Response.json(NOT_FOUND, { status: 404 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = parseProfileInput(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  saveProfile(ws.id, parsed.profile);
  return Response.json({ profile: parsed.profile });
}
