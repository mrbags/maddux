import { generateInsights, isAIConfigured, isMockMode, safeJson } from "@/lib/ai";
import { getProposal, saveInsights } from "@/lib/db";
import { checkAndRecord } from "@/lib/ratelimit";
import { parseInsights } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Re-score a proposal after edits. Counts toward the visitor's hourly limit. */
export async function POST(req: Request, ctx: RouteContext<"/api/proposals/[id]/score">) {
  const { id } = await ctx.params;
  const proposal = getProposal(id);
  if (!proposal) return Response.json({ error: "Not found." }, { status: 404 });
  if (!isAIConfigured() && !isMockMode()) {
    return Response.json({ error: "Scoring isn't available right now." }, { status: 503 });
  }
  const limit = checkAndRecord(req, "score");
  if (!limit.ok) return Response.json({ error: limit.error }, { status: limit.status });

  try {
    const insights = parseInsights(safeJson(await generateInsights(proposal.intake, proposal.title, proposal.sections)));
    if (!insights) return Response.json({ error: "Scoring didn't work this time. Try again." }, { status: 502 });
    saveInsights(id, insights);
    return Response.json({ insights });
  } catch (err) {
    console.error("[maddux] re-score failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Scoring isn't available right now. Try again in a minute." }, { status: 502 });
  }
}
