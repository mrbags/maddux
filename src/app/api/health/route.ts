import { isAIConfigured, isMockMode } from "@/lib/ai";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Quick deploy check. Says whether the API key is set, never what it is. */
export async function GET() {
  let database = "ok";
  try {
    db().prepare("SELECT 1").get();
  } catch {
    database = "error";
  }
  return Response.json({
    ok: database === "ok",
    ai: isMockMode() ? "mock" : isAIConfigured() ? "configured" : "missing_key",
    model: process.env.MADDUX_MODEL || "claude-sonnet-5-5",
    database,
  });
}
