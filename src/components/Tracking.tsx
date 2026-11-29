"use client";

import Link from "next/link";
import { useState } from "react";
import { LIMITS, STATUS_LABELS, STEPPER, type Tracking } from "@/lib/types";

export function formatWhen(ms: number): string {
  return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function formatDay(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

export const STATUS_STYLES: Record<Tracking["status"], string> = {
  draft: "bg-slate-100 text-slate-600",
  sent: "bg-sky-50 text-sky-700",
  viewed: "bg-violet-50 text-violet-700",
  changes: "bg-amber-50 text-amber-800",
  accepted: "bg-emerald-50 text-emerald-700",
};

export function StatusPill({ status }: { status: Tracking["status"] }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

/** One line on what the client has done, for the editor and the dashboard. */
export function trackingDetail(t: Tracking): string {
  if (t.acceptedAt) return `Accepted${t.acceptedName ? ` by ${t.acceptedName}` : ""} on ${formatWhen(t.acceptedAt)}`;
  if (t.status === "changes" && t.changesAt) return `Your client asked for changes on ${formatWhen(t.changesAt)}.`;
  const emailed = t.emailedAt ? `Emailed${t.emailCount > 1 ? ` (${t.emailCount} times)` : ""}, last on ${formatWhen(t.emailedAt)}.` : "";
  if (t.status === "sent" && t.emailedAt) return `${emailed} Waiting for your client to open it.`;
  if (t.viewedAt) return `Opened ${t.viewCount === 1 ? "once" : `${t.viewCount} times`}, first on ${formatWhen(t.viewedAt)}.${emailed ? ` ${emailed}` : ""}`;
  if (t.sentAt) return `Client link copied on ${formatWhen(t.sentAt)}. Not opened yet.`;
  return "Not sent yet. Approve and send emails it to your client.";
}

/** The owner's strip above the proposal: Draft, Sent, Viewed, Accepted, with what happened when. */
export function TrackingBar({
  tracking,
  inWorkspace,
  dashboardHref,
  adding,
  onAddToDashboard,
  onApproveAndSend,
  onMarkSent,
  onReset,
}: {
  tracking: Tracking;
  inWorkspace: boolean;
  dashboardHref: string | null;
  adding: boolean;
  onAddToDashboard: () => void;
  onApproveAndSend: () => void;
  onMarkSent: () => void;
  onReset: () => void;
}) {
  // "Changes requested" sits after Viewed on the stepper, only while it's the status.
  const changes = tracking.status === "changes";
  const reached = changes ? STEPPER.indexOf("viewed") : STEPPER.indexOf(tracking.status as (typeof STEPPER)[number]);
  const [confirmReset, setConfirmReset] = useState(false);
  const resent = tracking.emailCount > 0;
  return (
    <div className="no-print border-b border-slate-100 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs font-semibold" aria-label="Proposal status">
            {STEPPER.map((s, i) => (
              <li key={s} className="flex items-center gap-1.5">
                {i > 0 && <span className={`h-px w-4 ${i <= reached ? "bg-brand-500" : "bg-slate-200"}`} aria-hidden />}
                <span
                  className={`rounded-full px-2.5 py-1 ${
                    i === reached && !changes ? STATUS_STYLES[s] : i <= reached ? "text-brand-700" : "text-slate-400"
                  }`}
                  aria-current={i === reached && !changes ? "step" : undefined}
                >
                  {STATUS_LABELS[s]}
                </span>
                {changes && s === "viewed" && (
                  <>
                    <span className="h-px w-4 bg-amber-400" aria-hidden />
                    <span className={`rounded-full px-2.5 py-1 ${STATUS_STYLES.changes}`} aria-current="step">
                      {STATUS_LABELS.changes}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-1.5 text-sm text-slate-600" aria-live="polite">
            {trackingDetail(tracking)}
          </p>
          {tracking.acceptedAt && (
            <p className="mt-1 text-xs text-amber-700">Your client accepted this version. Edits now change what they see.</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button
            onClick={onApproveAndSend}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m22 2-7 20-4-9-9-4zM22 2 11 13" />
            </svg>
            {changes || resent ? "Approve and send update" : "Approve and send"}
          </button>
          {tracking.status === "draft" && (
            <button onClick={onMarkSent} className="rounded-full border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:border-brand-200 hover:text-brand-700">
              Mark as sent
            </button>
          )}
          {tracking.status !== "draft" &&
            (confirmReset ? (
              <span className="flex items-center gap-2 text-xs text-slate-600">
                Clear the status{tracking.acceptedAt ? " and the acceptance" : ""}?
                <button
                  onClick={() => {
                    setConfirmReset(false);
                    onReset();
                  }}
                  className="font-semibold text-red-600 hover:underline"
                >
                  Reset
                </button>
                <button onClick={() => setConfirmReset(false)} className="font-semibold text-slate-600 hover:underline">
                  Cancel
                </button>
              </span>
            ) : (
              <button onClick={() => setConfirmReset(true)} className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100">
                Reset to draft
              </button>
            ))}
          {inWorkspace ? (
            dashboardHref && (
              <Link href={dashboardHref} className="rounded-full bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-700">
                Open dashboard
              </Link>
            )
          ) : (
            <button
              onClick={onAddToDashboard}
              disabled={adding}
              className="rounded-full bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-700 disabled:opacity-60"
            >
              {adding ? "Adding…" : "Track in my dashboard"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The client's Accept box at the end of the proposal, with Ask for changes, or the confirmation once it's accepted. */
export function AcceptCard({
  proposalId,
  acceptedAt,
  changesAt,
  businessName,
  onAccepted,
  onChangesRequested,
}: {
  proposalId: string;
  acceptedAt: number | null;
  changesAt: number | null;
  businessName: string;
  onAccepted: (acceptedAt: number) => void;
  onChangesRequested: (changesAt: number) => void;
}) {
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const who = businessName || "the sender";
  const Who = businessName || "The sender";

  if (acceptedAt) {
    return (
      <div className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-emerald-900 sm:p-6">
        <p className="flex items-center gap-2 font-semibold">
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <path d="m5 10.5 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Accepted on {formatDay(acceptedAt)}
        </p>
        <p className="no-print mt-1 text-sm text-emerald-800">Thank you. {Who} can see that you&apos;ve accepted.</p>
      </div>
    );
  }

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setError(null);
    if (name.trim().length < 2) return setError("Type your full name to accept.");
    setSending(true);
    try {
      const res = await fetch(`/api/proposals/${proposalId}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't record that just now. Please try again.");
      onAccepted(typeof data.acceptedAt === "number" ? data.acceptedAt : Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't record that just now. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="no-print mt-6 space-y-4">
      {changesAt && !asking && (
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5 text-amber-900 sm:p-6" role="status">
          <p className="font-semibold">Your request was sent on {formatDay(changesAt)}</p>
          <p className="mt-1 text-sm text-amber-800">
            {Who} has your message and will get back to you, usually with an updated proposal by email. You can still accept this
            version below.
          </p>
        </div>
      )}
      <form onSubmit={accept} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold">Ready to go ahead?</h2>
        <p className="mt-1 text-sm text-slate-600">
          Type your full name and accept to let {who} know. It records today&apos;s date with your acceptance.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="accept-name" className="sr-only">
            Your full name
          </label>
          <input
            id="accept-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.acceptNameMax}
            autoComplete="name"
            placeholder="Your full name"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-[15px] outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          />
          <button
            type="submit"
            disabled={sending}
            className="rounded-full bg-emerald-600 px-5 py-2.5 font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {sending ? "Accepting…" : "Accept proposal"}
          </button>
        </div>
        {error && (
          <p className="mt-2 text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        {!asking && (
          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 pt-4 text-sm text-slate-600">
            <span>Not quite right?</span>
            <button
              type="button"
              onClick={() => setAsking(true)}
              className="rounded-full border border-slate-200 px-3.5 py-1.5 font-semibold text-slate-700 hover:border-brand-200 hover:text-brand-700"
            >
              Ask for changes
            </button>
          </div>
        )}
      </form>
      {asking && (
        <ChangesForm
          proposalId={proposalId}
          who={who}
          onCancel={() => setAsking(false)}
          onSent={(at) => {
            setAsking(false);
            onChangesRequested(at);
          }}
        />
      )}
    </div>
  );
}

/** The client writes what they'd like changed, or what worries them, and it goes to the owner. */
function ChangesForm({
  proposalId,
  who,
  onCancel,
  onSent,
}: {
  proposalId: string;
  who: string;
  onCancel: () => void;
  onSent: (changesAt: number) => void;
}) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setError(null);
    if (message.trim().length < LIMITS.feedbackMin) return setError("Say a little about what you'd like changed.");
    setSending(true);
    try {
      const res = await fetch(`/api/proposals/${proposalId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't send that just now. Please try again.");
      onSent(typeof data.changesAt === "number" ? data.changesAt : Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send that just now. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={send} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold">Ask for changes</h2>
      <p className="mt-1 text-sm text-slate-600">
        Tell {who} what you&apos;d like changed, or anything that gives you pause: price, scope, timing, terms. They&apos;ll get your
        message and come back to you.
      </p>
      <label htmlFor="changes-message" className="sr-only">
        What you&apos;d like changed
      </label>
      <textarea
        id="changes-message"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={LIMITS.feedbackMax}
        rows={5}
        autoFocus
        placeholder="For example: the total is more than we planned. Could we start with the booking and mobile fixes and leave SEO for later?"
        className="mt-4 w-full resize-y rounded-xl border border-slate-200 px-3.5 py-3 text-[15px] leading-relaxed outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
      />
      {error && (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className="rounded-full px-4 py-2.5 font-medium text-slate-600 hover:bg-slate-100">
          Cancel
        </button>
        <button
          type="submit"
          disabled={sending}
          className="rounded-full bg-brand-600 px-5 py-2.5 font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
        >
          {sending ? "Sending…" : `Send to ${who === "the sender" ? "the sender" : who}`}
        </button>
      </div>
    </form>
  );
}
