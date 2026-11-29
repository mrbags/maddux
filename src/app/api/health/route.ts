import { isAIConfigured, isMockMode } from "@/lib/ai";
import { db } from "@/lib/db";
import { isEmailConfigured } from "@/lib/email";

export const dynamic = "force-dynamic";

/** Quick deploy check. Says whether the API and email keys are set, never what they are. */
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
    email: process.env.MADDUX_EMAIL_OUTBOX ? "outbox" : isEmailConfigured() ? "configured" : "off",
  });
}
