import "server-only";
import fs from "node:fs";

/**
 * Sending email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 * No SDK: one fetch call. For local tests, MADDUX_EMAIL_OUTBOX=<file> writes each email to that
 * file as a line of JSON instead of sending it.
 */

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Shown as the sender's name, with the address from MADDUX_EMAIL_FROM. */
  fromName: string;
  replyTo?: string;
}

export function isEmailConfigured(): boolean {
  if (process.env.MADDUX_EMAIL_OUTBOX) return true;
  return Boolean(process.env.RESEND_API_KEY && fromAddress());
}

/** The bare address from MADDUX_EMAIL_FROM, which may be "Name <a@b.com>" or "a@b.com". */
function fromAddress(): string | null {
  const raw = (process.env.MADDUX_EMAIL_FROM || "").trim();
  const m = raw.match(/<([^<>\s]+@[^<>\s]+)>\s*$/) ?? raw.match(/^([^<>\s]+@[^<>\s]+)$/);
  return m ? m[1] : null;
}

/** A display name that can't break the From header. */
function safeName(name: string): string {
  return name.replace(/[\r\n"<>\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Maddux";
}

const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

export async function sendEmail(email: OutgoingEmail): Promise<{ ok: true } | { ok: false; error: string }> {
  const from = `"${safeName(email.fromName)}" <${fromAddress() ?? "maddux@localhost"}>`;
  const payload = {
    from,
    to: [email.to],
    subject: oneLine(email.subject).slice(0, 200),
    html: email.html,
    text: email.text,
    ...(email.replyTo ? { reply_to: email.replyTo } : {}),
  };

  const outbox = process.env.MADDUX_EMAIL_OUTBOX;
  if (outbox) {
    fs.appendFileSync(outbox, JSON.stringify({ at: new Date().toISOString(), ...payload }) + "\n");
    return { ok: true };
  }
  const key = process.env.RESEND_API_KEY;
  if (!key || !fromAddress()) return { ok: false, error: "not_configured" };

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      // Log Resend's reason (it never includes the key), but don't show it to visitors.
      const detail = await res.text().catch(() => "");
      console.error(`[maddux] Resend refused an email: ${res.status} ${detail.slice(0, 300)}`);
      return { ok: false, error: `resend_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("[maddux] email send failed:", err instanceof Error ? err.message : String(err));
    return { ok: false, error: "network" };
  }
}

// ---------- templates ----------

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Escape, then keep the writer's line breaks. */
function paragraphs(s: string): string {
  return escapeHtml(s).replace(/\n/g, "<br>");
}

interface Layout {
  brandName: string;
  /** Only an https logo: mail apps block images stored inside the page. */
  logoUrl: string;
  heading: string;
  intro: string;
  /** A note from a person, shown in a quote box. Plain text; escaped here. */
  note?: { label: string; text: string };
  button: { label: string; href: string };
  after: string;
  footer: string;
}

function layout(l: Layout): string {
  const logo = /^https:\/\//.test(l.logoUrl)
    ? `<img src="${escapeHtml(l.logoUrl)}" alt="" width="40" height="40" style="display:block;border-radius:8px;object-fit:contain;margin-bottom:12px">`
    : "";
  const note = l.note
    ? `<p style="margin:20px 0 6px;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#64748b">${escapeHtml(l.note.label)}</p>
<div style="border-left:3px solid #6366f1;background:#f8fafc;padding:12px 16px;border-radius:6px;color:#334155;font-size:15px;line-height:1.6">${paragraphs(l.note.text)}</div>`
    : "";
  return `<!doctype html>
<html><body style="margin:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:28px">
<tr><td>
${logo}<p style="margin:0 0 4px;font-size:14px;font-weight:600;color:#475569">${escapeHtml(l.brandName)}</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0f172a">${escapeHtml(l.heading)}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#334155">${paragraphs(l.intro)}</p>
${note}
<p style="margin:24px 0"><a href="${escapeHtml(l.button.href)}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px;font-size:15px">${escapeHtml(l.button.label)}</a></p>
<p style="margin:0;font-size:14px;line-height:1.6;color:#64748b">${paragraphs(l.after)}</p>
</td></tr></table>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;color:#94a3b8">${escapeHtml(l.footer)}</p>
</td></tr></table>
</body></html>`;
}

function plain(l: Layout): string {
  return [
    l.brandName,
    "",
    l.heading,
    "",
    l.intro,
    ...(l.note ? ["", `${l.note.label}:`, l.note.text] : []),
    "",
    `${l.button.label}: ${l.button.href}`,
    "",
    l.after,
    "",
    "--",
    l.footer,
  ].join("\n");
}

/** The email that sends the proposal (or an updated version) to the client. */
export function proposalEmail(p: {
  businessName: string;
  logoUrl: string;
  clientName: string;
  title: string;
  url: string;
  updated: boolean;
  note: string;
  canReply: boolean;
}): { subject: string; html: string; text: string } {
  const business = p.businessName.trim() || "Your contact";
  const greeting = p.clientName.trim() ? `Hi ${p.clientName.trim()},` : "Hi,";
  const l: Layout = {
    brandName: p.businessName.trim() || "Proposal",
    logoUrl: p.logoUrl,
    heading: p.title,
    intro: p.updated
      ? `${greeting}\n\n${business} has updated your proposal. The link below always shows the latest version.`
      : `${greeting}\n\n${business} sent you a proposal to review.`,
    note: p.note ? { label: `A note from ${business}`, text: p.note } : undefined,
    button: { label: p.updated ? "Review the updated proposal" : "Review the proposal", href: p.url },
    after: `From that page you can save a PDF, accept the proposal, or ask for changes.${
      p.canReply ? ` To reach ${business} directly, just reply to this email.` : ""
    }`,
    footer: `Sent with Maddux on behalf of ${business}.`,
  };
  const subject = `${p.updated ? "Updated proposal" : "Proposal"}${p.businessName.trim() ? ` from ${p.businessName.trim()}` : ""}: ${p.title}`;
  return { subject, html: layout(l), text: plain(l) };
}

/** The owner's alert: the client asked for changes. */
export function changesAlertEmail(p: {
  businessName: string;
  client: string;
  title: string;
  message: string;
  editUrl: string;
}): { subject: string; html: string; text: string } {
  const who = p.client.trim() || "Your client";
  const l: Layout = {
    brandName: p.businessName.trim() || "Maddux",
    logoUrl: "",
    heading: `${who} asked for changes`,
    intro: `${who} read "${p.title}" and sent you this:`,
    note: { label: "Their message", text: p.message },
    button: { label: "Open your proposal", href: p.editUrl },
    after:
      "Maddux can rewrite the proposal to answer it and draft a reply for you. Nothing reaches your client until you press Approve and send.\n\nThis link opens your private editor, so don't forward this email.",
    footer: "Sent by Maddux.",
  };
  return { subject: `${who} asked for changes: ${p.title}`, html: layout(l), text: plain(l) };
}
