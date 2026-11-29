import "server-only";
import { countEmailsSince, editTokenFor, type EmailKind, recordEmail, visitorKey, workspaceOfProposal } from "./db";
import { changesAlertEmail, isEmailConfigured, proposalEmail, sendEmail } from "./email";
import { clientIp } from "./ratelimit";
import type { Feedback, Proposal } from "./types";

const DAY = 24 * 60 * 60 * 1000;

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Caps that keep a public site from being used to send spam. All per rolling 24 hours. */
const caps = () => ({
  site: num(process.env.MADDUX_EMAIL_DAILY_CAP, 90),
  workspace: num(process.env.MADDUX_EMAIL_WORKSPACE_DAILY, 20),
  proposalSends: num(process.env.MADDUX_EMAIL_PROPOSAL_DAILY, 5),
  proposalAlerts: 5,
  visitor: 30,
});

/** Links in emails use the public site address, or the address the request came in on. */
export function siteUrl(req: Request): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^/\s]+$/.test(configured)) return configured;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function capCheck(kind: EmailKind, proposalId: string, workspaceId: string | null, visitor: string): string | null {
  const c = caps();
  const since = Date.now() - DAY;
  if (countEmailsSince(since) >= c.site) return "Maddux has sent all the email it can for today. Copy the client link and send it yourself.";
  if (countEmailsSince(since, { visitor }) >= c.visitor) return "You've sent a lot of email today. Copy the client link and send it yourself.";
  if (workspaceId && countEmailsSince(since, { workspaceId }) >= c.workspace) {
    return `You've sent ${c.workspace} emails today, the daily limit. Copy the client link and send it yourself.`;
  }
  const perProposal = kind === "proposal" ? c.proposalSends : c.proposalAlerts;
  if (countEmailsSince(since, { proposalId, kind }) >= perProposal) {
    return kind === "proposal"
      ? `This proposal has been emailed ${perProposal} times today. Copy the client link and send it yourself.`
      : "Too many alerts for this proposal today.";
  }
  return null;
}

export type SendResult = { ok: true; to: string } | { ok: false; status: number; error: string; copyLink?: boolean };

/**
 * Approve and send: email the client the proposal link, from Maddux with the owner's
 * name, replying to the owner. The caller has checked the edit token.
 */
export async function emailProposalToClient(req: Request, p: Proposal, note: string): Promise<SendResult> {
  if (!isEmailConfigured()) {
    return { ok: false, status: 503, copyLink: true, error: "Email isn't set up on this server yet. Copy the client link and send it yourself." };
  }
  if (p.source === "sample") return { ok: false, status: 400, error: "This is a sample." };
  const ws = workspaceOfProposal(p.id);
  if (!ws) return { ok: false, status: 409, error: "Add this proposal to your dashboard first, so Maddux knows who it's from." };
  const ownerEmail = ws.profile.email;
  if (!ownerEmail) {
    return { ok: false, status: 409, error: "Add your email to your business profile first, so your client's replies reach you." };
  }
  const to = p.intake.clientEmail;
  if (!to) return { ok: false, status: 400, error: "Add your client's email address." };

  const visitor = visitorKey(clientIp(req));
  const capped = capCheck("proposal", p.id, ws.id, visitor);
  if (capped) return { ok: false, status: 429, copyLink: true, error: capped };

  const content = proposalEmail({
    businessName: ws.profile.businessName,
    logoUrl: ws.profile.logo,
    clientName: p.intake.clientName,
    title: p.title,
    url: `${siteUrl(req)}/p/${p.id}`,
    updated: p.tracking.emailCount > 0,
    note,
    canReply: true,
  });
  const result = await sendEmail({
    to,
    ...content,
    fromName: ws.profile.businessName ? `${ws.profile.businessName} via Maddux` : "Maddux",
    replyTo: ownerEmail,
  });
  recordEmail({ kind: "proposal", proposalId: p.id, workspaceId: ws.id, visitor, ok: result.ok });
  if (!result.ok) {
    return { ok: false, status: 502, copyLink: true, error: "The email didn't go out. Try again in a minute, or copy the client link and send it yourself." };
  }
  return { ok: true, to };
}

/**
 * Tell the owner their client asked for changes. Best effort: a failure here never
 * stops the request being saved, and the owner sees it in the editor and dashboard anyway.
 */
export async function alertOwner(req: Request, p: Proposal, feedback: Feedback): Promise<boolean> {
  if (!isEmailConfigured() || p.source === "sample") return false;
  const ws = workspaceOfProposal(p.id);
  const token = editTokenFor(p.id);
  if (!ws?.profile.email || !token) return false;
  const visitor = visitorKey(clientIp(req));
  if (capCheck("alert", p.id, ws.id, visitor)) return false;
  const content = changesAlertEmail({
    businessName: ws.profile.businessName,
    client: p.intake.clientName || p.intake.companyName,
    title: p.title,
    message: feedback.message,
    editUrl: `${siteUrl(req)}/p/${p.id}/edit/${token}`,
  });
  const result = await sendEmail({ to: ws.profile.email, ...content, fromName: "Maddux" });
  recordEmail({ kind: "alert", proposalId: p.id, workspaceId: ws.id, visitor, ok: result.ok });
  return result.ok;
}
