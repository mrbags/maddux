import { AIUnavailable, isAIConfigured, isMockMode, rewriteInstruction, safeJson, streamRewrite } from "@/lib/ai";
import { canEdit, getProposal, profileForProposal, updateProposal } from "@/lib/db";
import { describe, editTokenOf, ndjson } from "@/lib/ndjson";
import { readPartialStrings } from "@/lib/partial";
import { checkAndRecord } from "@/lib/ratelimit";
import type { RewriteEvent } from "@/lib/types";
import { parseRewrite, parseRewriteRequest } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Rewrite one section (shorter, more formal, more persuasive, or a custom
 * instruction), streaming the new text, then save it.
 * Owner only. Counts as one AI edit.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/rewrite">) {
  const { id } = await ctx.params;
  const proposal = getProposal(id);
  if (!proposal) return Response.json({ error: "Not found." }, { status: 404 });
  if (!canEdit(id, editTokenOf(req))) return Response.json({ error: "This link is view-only." }, { status: 403 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const request = parseRewriteRequest(body);
  if ("error" in request) return Response.json({ error: request.error }, { status: 400 });
  if (!isAIConfigured() && !isMockMode()) {
    return Response.json({ error: "AI rewrites aren't available right now. You can still edit the section by hand." }, { status: 503 });
  }
  const limit = checkAndRecord(req, "rewrite");
  if (!limit.ok) return Response.json({ error: limit.error }, { status: limit.status });

  const { section, style } = request;
  const instruction = rewriteInstruction(style, request.instruction);

  return ndjson<RewriteEvent>(
    async (send) => {
      let content: string | null = null;
      try {
        const gen = streamRewrite(proposal.intake, proposal.title, proposal.sections, section, instruction, style, profileForProposal(id));
        let raw = "";
        let shown = 0;
        let step = await gen.next();
        while (!step.done) {
          raw += step.value;
          // Send only the new characters of the "content" string, not raw JSON.
          const value = readPartialStrings(raw, ["content"] as const).content?.value ?? "";
          if (value.length > shown) {
            send({ type: "delta", text: value.slice(shown) });
            shown = value.length;
          }
          step = await gen.next();
        }
        content = parseRewrite(safeJson(step.value));
      } catch (err) {
        console.error("[maddux] rewrite failed:", describe(err));
        const message =
          err instanceof AIUnavailable
            ? "AI rewrites aren't available right now. You can still edit the section by hand."
            : "Couldn't rewrite that section just now. Try again in a minute.";
        send({ type: "error", message });
        return;
      }
      if (!content) {
        console.error("[maddux] rewrite output failed validation");
        send({ type: "error", message: "Couldn't rewrite that section just now. Try again in a minute." });
        return;
      }
      if (!updateProposal(id, { sections: { [section]: content } })) {
        send({ type: "error", message: "This proposal no longer exists." });
        return;
      }
      send({ type: "done", content });
    },
    (message) => ({ type: "error", message }),
  );
}
