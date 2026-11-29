"use client";

import { useState } from "react";
import { FixButton, copyText } from "./InsightsPanel";
import { formatWhen } from "./Tracking";
import { type Feedback, LIMITS } from "@/lib/types";

/**
 * The owner's sidebar card for a client's change requests: what they wrote, Fix it in the
 * proposal, and a reply Maddux drafts that goes out with the next Approve and send.
 */
export function ClientRequests({
  feedback,
  replies,
  onReplyChange,
  onDraftReply,
  drafting,
  draftError,
  onFix,
  fixingId,
  fixStage,
  busy,
  onApproveAndSend,
}: {
  feedback: Feedback[];
  replies: Record<number, string>;
  onReplyChange: (id: number, text: string) => void;
  onDraftReply: (id: number) => void;
  drafting: number | null;
  draftError: { id: number; message: string } | null;
  onFix: (id: number) => void;
  fixingId: number | null;
  fixStage: "fixing" | "scoring" | null;
  busy: boolean;
  onApproveAndSend: () => void;
}) {
  const open = feedback.filter((f) => f.resolvedAt === null);
  const answered = feedback.filter((f) => f.resolvedAt !== null);
  const [showAnswered, setShowAnswered] = useState(false);
  if (!feedback.length) return null;

  return (
    <div className="space-y-3">
      {open.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-amber-950">Client requests</h2>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{open.length} open</span>
          </div>
          <p className="mt-1 text-sm text-amber-900/80">
            Your client asked for changes. Fix the proposal, draft a reply, then Approve and send. Nothing reaches them until you do.
          </p>
          <div className="mt-4 space-y-4">
            {open.map((f) => (
              <RequestCard
                key={f.id}
                f={f}
                reply={replies[f.id] ?? f.reply}
                onReplyChange={(t) => onReplyChange(f.id, t)}
                onDraftReply={() => onDraftReply(f.id)}
                drafting={drafting === f.id}
                draftError={draftError?.id === f.id ? draftError.message : null}
                onFix={() => onFix(f.id)}
                fixState={fixingId === f.id ? fixStage : null}
                busy={busy || drafting !== null}
              />
            ))}
          </div>
          <button
            onClick={onApproveAndSend}
            disabled={busy}
            className="mt-4 w-full rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            Approve and send update
          </button>
        </div>
      )}
      {answered.length > 0 && (
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <button
            onClick={() => setShowAnswered((v) => !v)}
            className="flex w-full items-center justify-between text-left text-sm font-medium text-slate-700"
            aria-expanded={showAnswered}
          >
            {answered.length === 1 ? "1 earlier request, answered" : `${answered.length} earlier requests, answered`}
            <svg viewBox="0 0 20 20" className={`h-4 w-4 text-slate-400 transition ${showAnswered ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {showAnswered && (
            <ul className="mt-3 space-y-3 text-sm">
              {answered.map((f) => (
                <li key={f.id} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">
                    Asked {formatWhen(f.createdAt)} · answered {formatWhen(f.resolvedAt!)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">&ldquo;{f.message}&rdquo;</p>
                  {f.reply && <p className="mt-2 whitespace-pre-wrap border-l-2 border-brand-200 pl-3 text-slate-600">{f.reply}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function RequestCard({
  f,
  reply,
  onReplyChange,
  onDraftReply,
  drafting,
  draftError,
  onFix,
  fixState,
  busy,
}: {
  f: Feedback;
  reply: string;
  onReplyChange: (t: string) => void;
  onDraftReply: () => void;
  drafting: boolean;
  draftError: string | null;
  onFix: () => void;
  fixState: "fixing" | "scoring" | null;
  busy: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-amber-100 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{formatWhen(f.createdAt)}</p>
      {/* Client-typed text: rendered as text by React, never as HTML. */}
      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">&ldquo;{f.message}&rdquo;</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <FixButton onClick={onFix} state={fixState} disabled={busy} label="Fix it in the proposal" />
        <button
          type="button"
          onClick={onDraftReply}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {drafting ? "Drafting…" : reply ? "Redraft reply" : "Draft a reply email"}
        </button>
      </div>
      {draftError && (
        <p className="mt-2 text-xs text-red-600" role="alert">
          {draftError}
        </p>
      )}
      {(reply || drafting) && (
        <div className="mt-3">
          <div className="flex items-center justify-between">
            <label htmlFor={`reply-${f.id}`} className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Your reply
            </label>
            <button
              type="button"
              onClick={async () => {
                await copyText(reply);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="text-xs font-medium text-brand-600 hover:underline"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <textarea
            id={`reply-${f.id}`}
            value={reply}
            onChange={(e) => onReplyChange(e.target.value)}
            maxLength={LIMITS.replyMax}
            rows={7}
            disabled={drafting}
            className="mt-1 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm leading-relaxed outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50"
          />
          <p className="mt-1 text-xs text-slate-500">Goes in the email with the updated proposal when you Approve and send. Edit it freely.</p>
        </div>
      )}
    </div>
  );
}

/** Approve and send: who it goes to, the note that goes with it, and the button. */
export function SendPanel({
  clientEmail,
  ownerEmail,
  emailConfigured,
  inWorkspace,
  updated,
  defaultNote,
  sending,
  error,
  showCopy,
  onSend,
  onCopyLink,
  onClose,
}: {
  clientEmail: string;
  ownerEmail: string | null;
  emailConfigured: boolean;
  inWorkspace: boolean;
  updated: boolean;
  defaultNote: string;
  sending: boolean;
  error: string | null;
  showCopy: boolean;
  onSend: (to: string, note: string) => void;
  onCopyLink: () => void;
  onClose: () => void;
}) {
  const [to, setTo] = useState(clientEmail);
  const [note, setNote] = useState(defaultNote);
  const blocker = !emailConfigured
    ? "Email isn't set up on this server yet, so copy the client link and send it yourself."
    : !inWorkspace
      ? "Add this proposal to your dashboard first (Track in my dashboard), so Maddux knows who it's from."
      : !ownerEmail
        ? "Add your email to your business profile on the dashboard first, so your client's replies reach you."
        : null;

  return (
    <div className="no-print fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-lg sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="send-title" className="text-lg font-semibold">
            {updated ? "Approve and send the update" : "Approve and send"}
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Maddux emails your client a link to this version of the proposal{ownerEmail ? `. Their replies go to ${ownerEmail}` : ""}.
        </p>

        {blocker ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{blocker}</p>
        ) : (
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!sending) onSend(to.trim(), note.trim());
            }}
          >
            <div>
              <label htmlFor="send-to" className="block text-sm font-medium text-slate-700">
                Client email
              </label>
              <input
                id="send-to"
                type="email"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                maxLength={LIMITS.emailMax}
                placeholder="client@example.com"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[15px] outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
              />
            </div>
            <div>
              <label htmlFor="send-note" className="block text-sm font-medium text-slate-700">
                Note to your client <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="send-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={LIMITS.replyMax}
                rows={6}
                placeholder="A line or two that goes in the email above the link."
                className="mt-1 w-full resize-y rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
              />
            </div>
            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-full bg-emerald-600 px-5 py-3 font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {sending ? "Sending…" : updated ? "Approve and send update" : "Approve and send"}
            </button>
          </form>
        )}

        {error && (
          <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <div className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-600">
          {(blocker || showCopy) && (
            <button
              onClick={onCopyLink}
              className="mb-2 w-full rounded-full border border-slate-200 px-4 py-2.5 font-semibold text-slate-800 hover:border-brand-200 hover:text-brand-700"
            >
              Copy client link instead
            </button>
          )}
          <p className="text-xs text-slate-500">You can always copy the client link from Share and email it yourself.</p>
        </div>
      </div>
    </div>
  );
}
