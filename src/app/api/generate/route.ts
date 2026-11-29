import { AIUnavailable, generateInsights, generateProposalOnce, isAIConfigured, isMockMode, safeJson, streamProposal } from "@/lib/ai";
import { createProposal, saveInsights, workspaceByToken } from "@/lib/db";
import { checkAndRecord } from "@/lib/ratelimit";
import { describe, ndjson as ndjsonStream, workspaceTokenOf } from "@/lib/ndjson";
import type { GenerateEvent } from "@/lib/types";
import { parseInsights, parseIntake, parseSections } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = parseIntake(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const input = parsed.input;
  // A proposal made from a browser that has a workspace goes into it, and uses its business profile.
  const workspace = workspaceByToken(workspaceTokenOf(req));
  const profile = workspace?.profile ?? null;

  // With no key and no mock mode, skip straight to the sample so the demo never dead-ends.
  if (!isAIConfigured() && !isMockMode()) {
    return ndjson(async (send) => send({ type: "fallback", reason: "not_configured" }));
  }

  const limit = checkAndRecord(req, "proposal");
  if (!limit.ok) return Response.json({ error: limit.error }, { status: limit.status });

  return ndjson(async (send) => {
    let result: ReturnType<typeof parseSections> = null;
    try {
      const gen = streamProposal(input, profile);
      let step = await gen.next();
      while (!step.done) {
        send({ type: "delta", text: step.value });
        step = await gen.next();
      }
      result = parseSections(safeJson(step.value));
      if (!result) {
        // One automatic retry on bad output.
        send({ type: "retry" });
        const text = await generateProposalOnce(input, profile);
        send({ type: "delta", text });
        result = parseSections(safeJson(text));
      }
    } catch (err) {
      console.error("[maddux] proposal generation failed:", describe(err));
      send({ type: "fallback", reason: err instanceof AIUnavailable ? "unavailable" : "error" });
      return;
    }
    if (!result) {
      console.error("[maddux] proposal output failed validation twice");
      send({ type: "fallback", reason: "invalid_output" });
      return;
    }

    const { id, editToken } = createProposal(
      input,
      result.title,
      result.sections,
      isMockMode() ? "mock" : "ai",
      workspace?.id ?? null,
    );
    send({ type: "saved", id, editToken });

    // Second call: score and objections, judged on the finished text.
    send({ type: "scoring" });
    let insights = null;
    try {
      insights = parseInsights(safeJson(await generateInsights(input, result.title, result.sections, { profile })));
      if (insights) saveInsights(id, insights);
    } catch (err) {
      console.error("[maddux] insights failed:", describe(err));
    }
    send({ type: "insights", insights });
    send({ type: "done", id });
  });
}

function ndjson(run: (send: (e: GenerateEvent) => void) => Promise<void>): Response {
  return ndjsonStream<GenerateEvent>(run, (message) => ({ type: "error", message }));
}
