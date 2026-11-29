import "server-only";
import { type GenerationKind, countAllSince, countForVisitorSince, recordGeneration, visitorKey } from "./db";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** The client IP. nginx sets X-Real-IP to the connecting address, so prefer it. */
export function clientIp(req: Request): string {
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "local";
}

export type LimitResult = { ok: true; visitor: string } | { ok: false; status: number; error: string };

/** New proposals have their own hourly limit; edits on a saved proposal (re-score, fix, rewrite) share a bigger one. */
const EDIT_KINDS: readonly GenerationKind[] = ["score", "fix", "rewrite", "reply"];

/**
 * Check the per-visitor hourly limit and the site-wide daily cap,
 * and record the generation if it is allowed.
 */
export function checkAndRecord(req: Request, kind: GenerationKind): LimitResult {
  if (kind === "workspace") return checkWorkspace(req);
  if (kind === "feedback") return checkFeedback(req);
  const isEdit = EDIT_KINDS.includes(kind);
  const perHour = isEdit ? num(process.env.MADDUX_EDIT_RATE_PER_HOUR, 20) : num(process.env.MADDUX_RATE_PER_HOUR, 5);
  const dailyCap = num(process.env.MADDUX_DAILY_CAP, 200);
  const visitor = visitorKey(clientIp(req));
  const now = Date.now();

  if (countAllSince(now - DAY) >= dailyCap) {
    return {
      ok: false,
      status: 503,
      error: "Maddux has hit its daily AI limit. Try the sample proposal, or come back tomorrow.",
    };
  }
  if (countForVisitorSince(visitor, now - HOUR, isEdit ? EDIT_KINDS : ["proposal"]) >= perHour) {
    return {
      ok: false,
      status: 429,
      error: isEdit
        ? `You've used your ${perHour} AI edits for this hour. You can still edit by hand, and try again a little later.`
        : `You've used your ${perHour} generations for this hour. Try again a little later.`,
    };
  }
  recordGeneration(visitor, kind);
  return { ok: true, visitor };
}

/** Making a workspace doesn't use the AI, but keep it to a sensible number per visitor. */
function checkWorkspace(req: Request): LimitResult {
  const visitor = visitorKey(clientIp(req));
  if (countForVisitorSince(visitor, Date.now() - HOUR, ["workspace"]) >= 10) {
    return { ok: false, status: 429, error: "You've made a lot of workspaces this hour. Try again a little later." };
  }
  recordGeneration(visitor, "workspace");
  return { ok: true, visitor };
}

/** Change requests from client links don't use the AI; a few an hour per visitor is plenty. */
function checkFeedback(req: Request): LimitResult {
  const visitor = visitorKey(clientIp(req));
  if (countForVisitorSince(visitor, Date.now() - HOUR, ["feedback"]) >= 5) {
    return { ok: false, status: 429, error: "You've sent several requests this hour. Please reply by email instead, or try again later." };
  }
  recordGeneration(visitor, "feedback");
  return { ok: true, visitor };
}
