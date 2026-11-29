import { AIUnavailable, generateFix, generateInsights, isAIConfigured, isMockMode, safeJson } from "@/lib/ai";
import { canEdit, getFeedback, getProposal, profileForProposal, saveInsights, updateProposal } from "@/lib/db";
import { describe, editTokenOf, ndjson } from "@/lib/ndjson";
import { checkAndRecord } from "@/lib/ratelimit";
import type { FixEvent } from "@/lib/types";
import { issueDetail, issueText, parseFix, parseFixRequest, parseInsights } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/**
 * "Fix it for me": rewrite the sections needed to resolve one weakness,
 * recommendation, objection, or a client's change request, save them, then re-score.
 * Owner only. Counts as one AI edit (the re-score is included).
 */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/fix">) {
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
  const request = parseFixRequest(body);
  const insights = proposal.insights;
  if (!request) return Response.json({ error: "Invalid request." }, { status: 400 });
  let issue: string | null;
  let detail: string | null;
  if (request.kind === "feedback") {
    // The client's own words, read from the database rather than trusted from the browser.
    const fb = getFeedback(id, request.index);
    issue = fb?.message ?? null;
    detail = fb ? `"${fb.message}"` : null;
  } else {
    if (!insights) return Response.json({ error: "Invalid request." }, { status: 400 });
    issue = issueText(insights, request.kind, request.index);
    detail = issueDetail(insights, request.kind, request.index);
  }
  if (!issue || !detail) {
    return Response.json({ error: "That point has changed since the last score. Refresh and try again." }, { status: 409 });
  }
  if (!isAIConfigured() && !isMockMode()) {
    return Response.json({ error: "AI fixes aren't available right now. You can still edit the proposal by hand." }, { status: 503 });
  }
  const limit = checkAndRecord(req, "fix");
  if (!limit.ok) return Response.json({ error: limit.error }, { status: limit.status });

  const profile = profileForProposal(id);
  return ndjson<FixEvent>(
    async (send) => {
      send({ type: "fixing" });
      let fix: ReturnType<typeof parseFix> = null;
      try {
        fix = parseFix(safeJson(await generateFix(proposal.intake, proposal.title, proposal.sections, request.kind, detail, profile)));
      } catch (err) {
        console.error("[maddux] fix failed:", describe(err));
        const message =
          err instanceof AIUnavailable
            ? "AI fixes aren't available right now. You can still edit the proposal by hand."
            : "Couldn't fix that one just now. Try again in a minute.";
        send({ type: "error", message });
        return;
      }
      if (!fix) {
        console.error("[maddux] fix output failed validation");
        send({ type: "error", message: "Couldn't fix that one just now. Try again in a minute." });
        return;
      }

      const updated = updateProposal(id, { sections: fix.sections });
      if (!updated) {
        send({ type: "error", message: "This proposal no longer exists." });
        return;
      }
      send({ type: "fixed", sections: fix.sections, summary: fix.summary });

      // Re-score the revised proposal so the change shows up in the number.
      send({ type: "scoring" });
      let next = null;
      try {
        next = parseInsights(
          safeJson(
            await generateInsights(updated.intake, updated.title, updated.sections, {
              profile,
              previousScore: insights?.score,
              revisedFor: request.kind === "feedback" ? `the client's request: ${issue}` : issue,
            }),
          ),
        );
        if (next) saveInsights(id, next);
      } catch (err) {
        console.error("[maddux] re-score after fix failed:", describe(err));
      }
      send({ type: "insights", insights: next, previousScore: insights?.score ?? null });
    },
    (message) => ({ type: "error", message }),
  );
}
