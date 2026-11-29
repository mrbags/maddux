"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrandBlock, BrandLogo } from "./BrandBlock";
import { ClientRequests, SendPanel } from "./ClientRequests";
import { type FixState, InsightsPanel, copyText } from "./InsightsPanel";
import { Logo } from "./Logo";
import { Markdown, toPlainText } from "./Markdown";
import { AcceptCard, TrackingBar } from "./Tracking";
import { rememberEditLink, savedEditToken } from "@/lib/edit-links";
import { readNdjson } from "@/lib/read-ndjson";
import { savedWorkspace, startWorkspace } from "@/lib/workspace-link";
import {
  type Feedback,
  type FixEvent,
  type FixKind,
  type Insights,
  LIMITS,
  type Proposal,
  REWRITE_STYLES,
  type RewriteEvent,
  type RewriteStyle,
  SECTION_KEYS,
  SECTION_LABELS,
  type SectionKey,
  type Sections,
  type Tracking,
} from "@/lib/types";

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * edit: the owner's private editor (needs the edit token).
 * client: the view-only link a client gets. No insights, no editing.
 * sample: the bundled demo proposal, read-only but with insights.
 */
export type WorkspaceMode = "edit" | "client" | "sample";

/** What the editor needs to know to offer Approve and send. */
export interface EmailSetup {
  configured: boolean;
  ownerEmail: string | null;
}

const HINT_KEY = "maddux:edit-hint-dismissed";

export function Workspace({
  proposal,
  mode,
  editToken,
  notice,
  emailSetup,
}: {
  proposal: Proposal;
  mode: WorkspaceMode;
  editToken?: string;
  notice?: "fallback" | null;
  emailSetup?: EmailSetup;
}) {
  const editable = mode === "edit" && Boolean(editToken);
  const [sections, setSections] = useState<Sections>(proposal.sections);
  const [title, setTitle] = useState(proposal.title);
  const [insights, setInsights] = useState<Insights | null>(proposal.insights);
  const [previousScore, setPreviousScore] = useState<number | null>(null);
  const [tab, setTab] = useState<"proposal" | "insights">("proposal");
  const [save, setSave] = useState<SaveState>("idle");
  const [dirty, setDirty] = useState(false);
  const [rescoring, setRescoring] = useState(false);
  const [rescoreError, setRescoreError] = useState<string | null>(null);
  const [fixing, setFixing] = useState<FixState>(null);
  const [fixError, setFixError] = useState<string | null>(null);
  const [rewriting, setRewriting] = useState<SectionKey | null>(null);
  const [rewriteError, setRewriteError] = useState<{ key: SectionKey; message: string } | null>(null);
  const [undo, setUndo] = useState<{ key: SectionKey; content: string } | null>(null);
  const [highlight, setHighlight] = useState<SectionKey[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [tracking, setTracking] = useState<Tracking>(proposal.tracking);
  const [inWorkspace, setInWorkspace] = useState(proposal.inWorkspace);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [addingToDashboard, setAddingToDashboard] = useState(false);
  const [feedback, setFeedback] = useState<Feedback[]>(proposal.feedback);
  const [replies, setReplies] = useState<Record<number, string>>(() =>
    Object.fromEntries(proposal.feedback.map((f) => [f.id, f.reply])),
  );
  const [drafting, setDrafting] = useState<number | null>(null);
  const [draftError, setDraftError] = useState<{ id: number; message: string } | null>(null);
  const [clientEmail, setClientEmail] = useState(proposal.intake.clientEmail);
  const [sendOpen, setSendOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<{ message: string; copyLink: boolean } | null>(null);
  const replyTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const busy = rescoring || fixing !== null || rewriting !== null || drafting !== null || sending;
  const openRequests = feedback.filter((f) => f.resolvedAt === null);
  const authHeaders: Record<string, string> = editToken ? { "x-edit-token": editToken } : {};

  const pending = useRef<{ title?: string; sections: Partial<Sections> }>({ sections: {} });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Remember the edit link in this browser, and offer the editor from the client link if we have it.
  useEffect(() => {
    let token: string | null = null;
    let hint = false;
    let ws: string | null = null;
    if (mode === "edit" && editToken) {
      ws = savedWorkspace();
      rememberEditLink(proposal.id, editToken);
      try {
        hint = localStorage.getItem(HINT_KEY) !== "1";
      } catch {
        hint = true;
      }
    } else if (mode === "client") {
      token = savedEditToken(proposal.id);
      // Count the client's first open of the link in this browser session. The owner's own
      // browser (which knows the edit link) doesn't count, and link previews don't run scripts.
      if (!token) countView(proposal.id);
    }
    // Reading localStorage has to wait until after hydration.
    const t = setTimeout(() => {
      setOwnerToken(token);
      setShowHint(hint);
      setWorkspaceToken(ws);
    }, 0);
    return () => clearTimeout(t);
  }, [mode, editToken, proposal.id]);

  // While the owner has the editor open, keep the client status fresh (for example, when the client accepts).
  useEffect(() => {
    if (mode !== "edit" || !editToken) return;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/proposals/${proposal.id}/status`, { headers: { "x-edit-token": editToken } });
        if (!res.ok) return;
        const data = await res.json();
        if (data.tracking) setTracking(data.tracking);
        if (typeof data.inWorkspace === "boolean") setInWorkspace(data.inWorkspace);
        if (Array.isArray(data.feedback)) {
          const list = data.feedback as Feedback[];
          setFeedback(list);
          // New requests get the saved reply; ones already open here keep what the owner is typing.
          setReplies((r) => ({ ...Object.fromEntries(list.map((f) => [f.id, f.reply])), ...r }));
        }
      } catch {
        /* try again next time */
      }
    };
    const iv = setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [mode, editToken, proposal.id]);

  const flush = useCallback(async () => {
    if (!editable) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const body = pending.current;
    if (body.title === undefined && Object.keys(body.sections).length === 0) return;
    pending.current = { sections: {} };
    setSave("saving");
    try {
      const res = await fetch(`/api/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(editToken ? { "x-edit-token": editToken } : {}) },
        body: JSON.stringify(body),
        keepalive: true,
      });
      if (!res.ok) throw new Error();
      setSave("saved");
    } catch {
      // Put the edits back so the next save retries them.
      pending.current = {
        title: pending.current.title ?? body.title,
        sections: { ...body.sections, ...pending.current.sections },
      };
      setSave("error");
    }
  }, [proposal.id, editable, editToken]);

  const schedule = useCallback(() => {
    setDirty(true);
    setSave("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  }, [flush]);

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [flush]);

  function editSection(key: SectionKey, value: string) {
    setSections((s) => ({ ...s, [key]: value }));
    pending.current.sections[key] = value;
    if (undo?.key === key) setUndo(null);
    schedule();
  }

  function editTitle(value: string) {
    setTitle(value);
    pending.current.title = value;
    schedule();
  }

  function flash(msg: string, ms = 1800) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }

  function markChanged(keys: SectionKey[]) {
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    setHighlight(keys);
    highlightTimer.current = setTimeout(() => setHighlight([]), 6000);
  }

  const preparedFor = [proposal.intake.clientName, proposal.intake.companyName].filter(Boolean).join(", ");
  const dateLabel = new Date(proposal.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  function links() {
    const origin = window.location.origin;
    return {
      client: mode === "sample" ? `${origin}/sample` : `${origin}/p/${proposal.id}`,
      edit: editToken ? `${origin}/p/${proposal.id}/edit/${editToken}` : null,
    };
  }

  async function copyAll() {
    const text = [
      title,
      preparedFor ? `Prepared for ${preparedFor} · ${dateLabel}` : dateLabel,
      "",
      ...SECTION_KEYS.flatMap((k) => [SECTION_LABELS[k].toUpperCase(), toPlainText(sections[k]), ""]),
    ].join("\n");
    flash((await copyText(text)) ? "Proposal copied" : "Couldn't copy");
  }

  async function share() {
    if (editable) {
      setShareOpen((v) => !v);
      return;
    }
    const url = links().client;
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    flash((await copyText(url)) ? "Link copied" : "Couldn't copy link");
  }

  async function downloadPdf() {
    await flush();
    const prev = document.title;
    document.title = title;
    setTab("proposal");
    setTimeout(() => {
      window.print();
      document.title = prev;
    }, 50);
  }

  async function rescore() {
    if (busy) return;
    setRescoring(true);
    setRescoreError(null);
    setFixError(null);
    await flush();
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/score`, { method: "POST", headers: authHeaders });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Scoring didn't work this time.");
      setPreviousScore(typeof data.previousScore === "number" ? data.previousScore : null);
      setInsights(data.insights);
      setDirty(false);
    } catch (err) {
      setRescoreError(err instanceof Error ? err.message : "Scoring didn't work this time.");
    } finally {
      setRescoring(false);
    }
  }

  async function fix(kind: FixKind, index: number) {
    if (busy) return;
    setFixError(null);
    setRescoreError(null);
    setUndo(null);
    setFixing({ kind, index, stage: "fixing" });
    await flush();
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/fix`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ kind, index }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Couldn't fix that one just now.");
      }
      let gotInsights = false;
      await readNdjson<FixEvent>(res, (ev) => {
        switch (ev.type) {
          case "fixed": {
            const keys = Object.keys(ev.sections) as SectionKey[];
            setSections((s) => ({ ...s, ...ev.sections }));
            markChanged(keys);
            setSave("saved");
            setFixing({ kind, index, stage: "scoring" });
            flash(ev.summary, 4500);
            if (window.matchMedia("(min-width: 1024px)").matches && keys[0]) {
              document.getElementById(`section-${keys[0]}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
            break;
          }
          case "insights":
            gotInsights = true;
            if (ev.insights) {
              setPreviousScore(ev.previousScore);
              setInsights(ev.insights);
              setDirty(false);
            } else {
              setDirty(true);
              setFixError("The proposal was updated, but re-scoring didn't work. Tap Re-score to try again.");
            }
            break;
          case "error":
            throw new Error(ev.message);
        }
      });
      if (!gotInsights) throw new Error("The connection dropped. Refresh to see the latest version.");
    } catch (err) {
      setFixError(err instanceof Error ? err.message : "Couldn't fix that one just now.");
    } finally {
      setFixing(null);
    }
  }

  async function rewrite(key: SectionKey, style: RewriteStyle, instruction = "") {
    if (busy) return;
    const before = sections[key];
    setRewriteError(null);
    setUndo(null);
    setRewriting(key);
    await flush();
    let text = "";
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/rewrite`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ section: key, style, instruction }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Couldn't rewrite that section just now.");
      }
      let done = false;
      await readNdjson<RewriteEvent>(res, (ev) => {
        switch (ev.type) {
          case "delta":
            text += ev.text;
            setSections((s) => ({ ...s, [key]: text }));
            break;
          case "done":
            done = true;
            setSections((s) => ({ ...s, [key]: ev.content }));
            break;
          case "error":
            throw new Error(ev.message);
        }
      });
      if (!done) throw new Error("The connection dropped before the rewrite finished.");
      setUndo({ key, content: before });
      markChanged([key]);
      setSave("saved");
      if (insights) setDirty(true);
    } catch (err) {
      setSections((s) => ({ ...s, [key]: before }));
      setRewriteError({ key, message: err instanceof Error ? err.message : "Couldn't rewrite that section just now." });
    } finally {
      setRewriting(null);
    }
  }

  function undoRewrite() {
    if (!undo) return;
    editSection(undo.key, undo.content);
    setUndo(null);
    flash("Rewrite undone");
  }

  async function setStatus(action: "sent" | "reset") {
    if (!editToken) return;
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-edit-token": editToken },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.tracking) setTracking(data.tracking);
    } catch {
      /* status is a nice-to-have; ignore failures */
    }
  }

  function changeReply(id: number, text: string) {
    setReplies((r) => ({ ...r, [id]: text }));
    clearTimeout(replyTimers.current[id]);
    replyTimers.current[id] = setTimeout(() => {
      void fetch(`/api/proposals/${proposal.id}/feedback/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ reply: text }),
        keepalive: true,
      }).catch(() => {});
    }, 700);
  }

  async function draftReply(id: number) {
    if (busy) return;
    setDraftError(null);
    setDrafting(id);
    await flush();
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/feedback/${id}/reply`, { method: "POST", headers: authHeaders });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.reply !== "string") throw new Error(data.error || "Couldn't draft a reply just now.");
      clearTimeout(replyTimers.current[id]);
      setReplies((r) => ({ ...r, [id]: data.reply }));
    } catch (err) {
      setDraftError({ id, message: err instanceof Error ? err.message : "Couldn't draft a reply just now." });
    } finally {
      setDrafting(null);
    }
  }

  /** The note that goes with Approve and send: the owner's replies to any open requests. */
  function defaultNote(): string {
    return openRequests
      .map((f) => (replies[f.id] ?? f.reply).trim())
      .filter(Boolean)
      .join("\n\n");
  }

  function openSend() {
    setSendError(null);
    setSendOpen(true);
    setShareOpen(false);
  }

  async function approveAndSend(to: string, note: string) {
    if (!editToken || sending) return;
    setSending(true);
    setSendError(null);
    await flush();
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ clientEmail: to, message: note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSendError({ message: data.error || "The email didn't go out. Try again in a minute.", copyLink: Boolean(data.copyLink) });
        return;
      }
      if (data.tracking) setTracking(data.tracking);
      if (Array.isArray(data.feedback)) setFeedback(data.feedback);
      setClientEmail(to);
      setSendOpen(false);
      flash(`Emailed to ${data.to || to}`, 3500);
    } catch {
      setSendError({ message: "The email didn't go out. Check your connection and try again.", copyLink: true });
    } finally {
      setSending(false);
    }
  }

  async function copyClientLinkInstead() {
    const ok = await copyText(links().client);
    flash(ok ? "Client link copied. Paste it into an email to your client." : "Couldn't copy link", 3500);
    if (ok && tracking.status === "draft") void setStatus("sent");
    setSendOpen(false);
  }

  async function addToDashboard() {
    if (!editToken || addingToDashboard) return;
    setAddingToDashboard(true);
    try {
      let ws = workspaceToken;
      if (ws) {
        const res = await fetch("/api/workspaces/me/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-workspace-token": ws },
          body: JSON.stringify({ id: proposal.id, editToken }),
        });
        if (!res.ok) ws = null; // The saved workspace is gone; make a new one below.
      }
      if (!ws) ws = await startWorkspace({ id: proposal.id, editToken });
      setWorkspaceToken(ws);
      setInWorkspace(true);
      flash("Added to your dashboard");
    } catch (err) {
      flash(err instanceof Error ? err.message : "Couldn't add it just now", 3000);
    } finally {
      setAddingToDashboard(false);
    }
  }

  function dismissHint() {
    setShowHint(false);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      /* storage unavailable */
    }
  }

  const showInsights = mode !== "client";
  const readOnly = !editable;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/60 print:bg-white">
      <header className="no-print sticky top-0 z-20 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {mode === "client" && proposal.brand ? (
              <span className="flex min-w-0 items-center gap-2">
                <BrandLogo brand={proposal.brand} size={30} />
                {proposal.brand.businessName && (
                  <span className="hidden truncate font-semibold text-slate-900 sm:inline">{proposal.brand.businessName}</span>
                )}
              </span>
            ) : (
              <Logo />
            )}
            {mode === "client" && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                View only
              </span>
            )}
            {editable && (
              <span className="hidden shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 sm:inline-flex">
                Editing
              </span>
            )}
          </div>
          <div className="relative flex items-center gap-1.5 sm:gap-2">
            {editable && <SaveBadge state={save} />}
            {editable && inWorkspace && workspaceToken && (
              <Link
                href={`/w/${workspaceToken}`}
                className="hidden rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-700 md:inline-flex"
              >
                Dashboard
              </Link>
            )}
            {mode === "client" && ownerToken && (
              <Link
                href={`/p/${proposal.id}/edit/${ownerToken}`}
                className="rounded-full px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                Open editor
              </Link>
            )}
            <ActionButton onClick={copyAll} label="Copy" icon="M8 8h11v11H8zM5 16H4V5h11v1" />
            <ActionButton onClick={downloadPdf} label="PDF" icon="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
            <ActionButton
              onClick={share}
              label="Share"
              icon="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"
              primary
              expanded={editable ? shareOpen : undefined}
            />
            {editable && shareOpen && (
              <SharePanel
                clientUrl={links().client}
                editUrl={links().edit}
                onClose={() => setShareOpen(false)}
                onCopied={(what, copiedClientLink) => {
                  flash(what);
                  // Copying the client link is how it gets sent, so a draft becomes Sent.
                  if (copiedClientLink && tracking.status === "draft") void setStatus("sent");
                }}
              />
            )}
          </div>
        </div>
      </header>

      {(mode === "sample" || notice) && (
        <div className="no-print border-b border-brand-100 bg-brand-50">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 text-sm text-brand-900 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>
              {notice === "fallback"
                ? "We couldn't reach the AI just now, so here's a sample proposal to show what Maddux makes. Try again in a minute."
                : "This is a sample proposal for the Orange Moon Spa demo client."}
            </p>
            <Link href="/new" className="font-semibold text-brand-700 hover:underline">
              {notice === "fallback" ? "Try again →" : "Create your own →"}
            </Link>
          </div>
        </div>
      )}

      {editable && showHint && (
        <div className="no-print border-b border-amber-100 bg-amber-50">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-3 text-sm text-amber-900 sm:items-center sm:px-6">
            <p>
              <span className="font-semibold">This is your private editing link.</span> Bookmark it to come back. When the proposal is
              ready, press Approve and send to email it to your client, or copy the view-only client link from Share.
            </p>
            <button onClick={dismissHint} className="shrink-0 font-semibold text-amber-800 hover:underline">
              Got it
            </button>
          </div>
        </div>
      )}

      {editable && (
        <TrackingBar
          tracking={tracking}
          inWorkspace={inWorkspace}
          dashboardHref={inWorkspace && workspaceToken ? `/w/${workspaceToken}` : null}
          adding={addingToDashboard}
          onAddToDashboard={addToDashboard}
          onApproveAndSend={openSend}
          onMarkSent={() => setStatus("sent")}
          onReset={() => setStatus("reset")}
        />
      )}

      {showInsights && (
        <div className="no-print mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6 lg:hidden">
          <div className="grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-medium">
            <button onClick={() => setTab("proposal")} className={`rounded-full py-2 ${tab === "proposal" ? "bg-white shadow-sm" : "text-slate-500"}`}>
              Proposal
            </button>
            <button onClick={() => setTab("insights")} className={`rounded-full py-2 ${tab === "insights" ? "bg-white shadow-sm" : "text-slate-500"}`}>
              Insights{insights ? ` · ${insights.score}` : ""}
              {openRequests.length > 0 && (
                <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-500 align-middle" aria-label={`${openRequests.length} client request`} />
              )}
            </button>
          </div>
        </div>
      )}

      <main
        className={`mx-auto grid w-full flex-1 gap-6 px-4 py-6 sm:px-6 ${
          showInsights ? "max-w-6xl lg:grid-cols-[minmax(0,1fr)_22rem]" : "max-w-3xl"
        }`}
      >
        <article className={`${!showInsights || tab === "proposal" ? "block" : "hidden"} print-plain min-w-0 lg:block print:block`}>
          <div className="print-plain rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-10">
            {proposal.brand && <BrandBlock brand={proposal.brand} />}
            <div className="print-only mb-6 text-xs uppercase tracking-widest text-slate-400">Proposal</div>
            {readOnly ? (
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
            ) : (
              <>
                <EditableTitle value={title} onChange={editTitle} disabled={busy} />
                <h1 className="print-only text-3xl font-bold tracking-tight">{title}</h1>
              </>
            )}
            <p className="mt-2 text-sm text-slate-500">
              {preparedFor && <>Prepared for {preparedFor} · </>}
              {dateLabel}
            </p>

            <div className="mt-8 space-y-2">
              {SECTION_KEYS.map((k, i) => (
                <SectionBlock
                  key={k}
                  sectionKey={k}
                  index={i}
                  label={SECTION_LABELS[k]}
                  value={sections[k]}
                  readOnly={readOnly}
                  locked={busy}
                  streaming={rewriting === k}
                  highlighted={highlight.includes(k)}
                  error={rewriteError?.key === k ? rewriteError.message : null}
                  canUndo={undo?.key === k && rewriting === null}
                  onUndo={undoRewrite}
                  onChange={(v) => editSection(k, v)}
                  onRewrite={(style, instruction) => rewrite(k, style, instruction)}
                />
              ))}
            </div>
          </div>
          {editable && (
            <p className="no-print mt-3 text-center text-xs text-slate-400">
              Click any section to edit, or use Rewrite for a quick AI pass. Changes save automatically.
            </p>
          )}
          {mode === "client" && proposal.source !== "sample" && (
            <AcceptCard
              proposalId={proposal.id}
              acceptedAt={tracking.acceptedAt}
              changesAt={tracking.changesAt}
              businessName={proposal.brand?.businessName || ""}
              onAccepted={(acceptedAt) => setTracking((t) => ({ ...t, status: "accepted", acceptedAt }))}
              onChangesRequested={(changesAt) => setTracking((t) => ({ ...t, status: "changes", changesAt }))}
            />
          )}
          {mode === "client" && (
            <p className="no-print mt-4 text-center text-xs text-slate-400">
              Made with{" "}
              <Link href="/" className="font-medium text-slate-500 hover:text-brand-700">
                Maddux
              </Link>
            </p>
          )}
        </article>

        {showInsights && (
          <aside className={`${tab === "insights" ? "block" : "hidden"} no-print lg:block`}>
            <div className="space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
              {editable && (
                <ClientRequests
                  feedback={feedback}
                  replies={replies}
                  onReplyChange={changeReply}
                  onDraftReply={draftReply}
                  drafting={drafting}
                  draftError={draftError}
                  onFix={(id) => fix("feedback", id)}
                  fixingId={fixing?.kind === "feedback" ? fixing.index : null}
                  fixStage={fixing?.kind === "feedback" ? fixing.stage : null}
                  busy={busy}
                  onApproveAndSend={openSend}
                />
              )}
              <InsightsPanel
                insights={insights}
                previousScore={previousScore}
                onRescore={editable ? rescore : undefined}
                rescoring={rescoring}
                rescoreError={rescoreError}
                dirty={dirty}
                readOnly={readOnly}
                onFix={editable ? fix : undefined}
                fixing={fixing}
                fixError={fixError}
                busy={busy}
              />
            </div>
          </aside>
        )}
      </main>

      {editable && sendOpen && (
        <SendPanel
          clientEmail={clientEmail}
          ownerEmail={emailSetup?.ownerEmail ?? null}
          emailConfigured={emailSetup?.configured ?? false}
          inWorkspace={inWorkspace}
          updated={tracking.emailCount > 0}
          defaultNote={defaultNote()}
          sending={sending}
          error={sendError?.message ?? null}
          showCopy={sendError?.copyLink ?? false}
          onSend={approveAndSend}
          onCopyLink={copyClientLinkInstead}
          onClose={() => !sending && setSendOpen(false)}
        />
      )}

      {toast && (
        <div className="no-print fixed inset-x-0 bottom-6 z-30 flex justify-center px-4" role="status">
          <div className="max-w-md rounded-2xl bg-slate-900 px-4 py-2 text-center text-sm font-medium text-white shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  if (state === "idle") return null;
  const text = state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Not saved";
  const color = state === "error" ? "text-red-600" : "text-slate-400";
  return <span className={`hidden text-xs sm:inline ${color}`}>{text}</span>;
}

function ActionButton({
  onClick,
  label,
  icon,
  primary,
  expanded,
}: {
  onClick: () => void;
  label: string;
  icon: string;
  primary?: boolean;
  expanded?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition ${
        primary ? "bg-brand-600 text-white hover:bg-brand-700" : "border border-slate-200 bg-white text-slate-700 hover:border-brand-200 hover:text-brand-700"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={icon} />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

/**
 * Close a popover when the user clicks outside it or presses Escape.
 * Clicks inside the popover's parent (where its trigger button lives) are left to the trigger.
 */
function useDismiss(ref: React.RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      const scope = ref.current?.parentElement ?? ref.current;
      if (scope && !scope.contains(e.target as Node)) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref]);
}

function SharePanel({
  clientUrl,
  editUrl,
  onClose,
  onCopied,
}: {
  clientUrl: string;
  editUrl: string | null;
  onClose: () => void;
  onCopied: (msg: string, copiedClientLink: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, onClose);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Share this proposal"
      className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] space-y-3 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-xl"
    >
      <LinkRow
        title="Client link"
        badge="View only"
        description="Send this to your client. They can read it, save a PDF and accept it, but can't edit it or see your score and objections. Copying it marks the proposal as sent."
        url={clientUrl}
        onCopy={async () => {
          const ok = await copyText(clientUrl);
          onCopied(ok ? "Client link copied" : "Couldn't copy link", ok);
        }}
        primary
      />
      {editUrl && (
        <LinkRow
          title="Your edit link"
          badge="Keep private"
          description="Anyone with this link can edit. Bookmark it to come back to your proposal."
          url={editUrl}
          onCopy={async () => onCopied((await copyText(editUrl)) ? "Edit link copied" : "Couldn't copy link", false)}
        />
      )}
    </div>
  );
}

function LinkRow({
  title,
  badge,
  description,
  url,
  onCopy,
  primary,
}: {
  title: string;
  badge: string;
  description: string;
  url: string;
  onCopy: () => void;
  primary?: boolean;
}) {
  return (
    <div className={primary ? "" : "border-t border-slate-100 pt-3"}>
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${primary ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
          {badge}
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>
      <div className="mt-2 flex items-center gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={`${title} URL`}
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 outline-none"
        />
        <button
          onClick={onCopy}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
            primary ? "bg-brand-600 text-white hover:bg-brand-700" : "border border-slate-200 text-slate-700 hover:border-brand-200 hover:text-brand-700"
          }`}
        >
          Copy
        </button>
      </div>
    </div>
  );
}

function EditableTitle({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      rows={1}
      readOnly={disabled}
      aria-label="Proposal title"
      className="field-sizing-content no-print w-full resize-none rounded-lg bg-transparent text-2xl font-bold tracking-tight outline-none transition hover:bg-slate-50 focus:bg-slate-50 focus:ring-2 focus:ring-brand-100 sm:text-3xl"
    />
  );
}

const HEADER_BUTTON_IDLE =
  "text-slate-400 opacity-100 hover:bg-slate-100 hover:text-slate-700 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100";

function SectionBlock({
  sectionKey,
  index,
  label,
  value,
  readOnly,
  locked,
  streaming,
  highlighted,
  error,
  canUndo,
  onUndo,
  onChange,
  onRewrite,
}: {
  sectionKey: SectionKey;
  index: number;
  label: string;
  value: string;
  readOnly: boolean;
  locked: boolean;
  streaming: boolean;
  highlighted: boolean;
  error: string | null;
  canUndo: boolean;
  onUndo: () => void;
  onChange: (v: string) => void;
  onRewrite: (style: RewriteStyle, instruction?: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const isEditing = editing && !locked;

  useEffect(() => {
    if (isEditing && ref.current) {
      ref.current.focus();
      autosize(ref.current);
    }
  }, [isEditing]);

  const startEdit = () => {
    if (!readOnly && !locked) setEditing(true);
  };

  return (
    <section
      id={`section-${sectionKey}`}
      className={`print-section group scroll-mt-24 rounded-xl px-0 py-4 transition-colors duration-700 sm:-mx-4 sm:px-4 ${
        highlighted || streaming ? "bg-brand-50/70 ring-1 ring-brand-100 print:bg-transparent print:ring-0" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-700">
          <span className="text-slate-300 print:hidden">{String(index + 1).padStart(2, "0")}</span>
          {label}
          {highlighted && !streaming && (
            <span className="no-print rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-white">Updated</span>
          )}
        </h2>
        {!readOnly && (
          <div className="no-print relative flex items-center gap-1">
            {streaming ? (
              <span className="px-2.5 py-1 text-xs font-medium text-brand-700">Rewriting…</span>
            ) : (
              <>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  disabled={locked}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition disabled:opacity-40 ${
                    menuOpen ? "bg-brand-50 text-brand-700" : HEADER_BUTTON_IDLE
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
                  </svg>
                  Rewrite
                </button>
                <button
                  onClick={() => (isEditing ? setEditing(false) : startEdit())}
                  disabled={locked}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition disabled:opacity-40 ${
                    isEditing ? "bg-brand-600 text-white" : HEADER_BUTTON_IDLE
                  }`}
                >
                  {isEditing ? "Done" : "Edit"}
                </button>
              </>
            )}
            {menuOpen && (
              <RewriteMenu
                id={sectionKey}
                label={label}
                onClose={() => setMenuOpen(false)}
                onPick={(style, instruction) => {
                  setMenuOpen(false);
                  setEditing(false);
                  onRewrite(style, instruction);
                }}
              />
            )}
          </div>
        )}
      </div>
      {isEditing ? (
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            autosize(e.target);
          }}
          onBlur={() => setEditing(false)}
          className="no-print mt-2 w-full resize-none rounded-xl border border-brand-200 bg-brand-50/30 p-3 font-sans text-[15px] leading-relaxed text-slate-800 outline-none focus:ring-4 focus:ring-brand-100"
        />
      ) : (
        <div
          className={`mt-2 ${readOnly || locked ? "" : "-m-2 cursor-text rounded-lg p-2 transition hover:bg-slate-50 print:m-0 print:p-0"}`}
          onClick={startEdit}
          role={readOnly ? undefined : "button"}
          tabIndex={readOnly ? undefined : 0}
          aria-busy={streaming || undefined}
          onKeyDown={(e) => {
            if (!readOnly && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              startEdit();
            }
          }}
        >
          <Markdown text={value} className={streaming ? "caret" : ""} />
        </div>
      )}
      {isEditing && (
        <div className="print-only">
          <Markdown text={value} />
        </div>
      )}
      {(error || canUndo) && (
        <div className="no-print mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {error && (
            <span className="text-red-600" role="alert">
              {error}
            </span>
          )}
          {canUndo && (
            <>
              <span className="text-slate-500">Rewritten and saved.</span>
              <button onClick={onUndo} className="font-semibold text-brand-700 hover:underline">
                Undo
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function RewriteMenu({
  id,
  label,
  onClose,
  onPick,
}: {
  id: string;
  label: string;
  onClose: () => void;
  onPick: (style: RewriteStyle, instruction?: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [custom, setCustom] = useState("");
  useDismiss(ref, onClose);
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Rewrite ${label}`}
      className="absolute right-0 top-full z-20 mt-1.5 w-64 rounded-2xl border border-slate-100 bg-white p-2 text-left shadow-xl"
    >
      <p className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Rewrite this section</p>
      {(Object.keys(REWRITE_STYLES) as (keyof typeof REWRITE_STYLES)[]).map((s) => (
        <button
          key={s}
          role="menuitem"
          onClick={() => onPick(s)}
          className="block w-full rounded-lg px-2 py-2 text-left text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-700"
        >
          {REWRITE_STYLES[s]}
        </button>
      ))}
      <form
        className="mt-1 border-t border-slate-100 px-1 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom.trim().length >= 3) onPick("custom", custom.trim());
        }}
      >
        <label htmlFor={`rewrite-${id}`} className="px-1 text-xs font-medium text-slate-500">
          Or say how
        </label>
        <div className="mt-1 flex gap-1.5">
          <input
            id={`rewrite-${id}`}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={LIMITS.instructionMax}
            placeholder="e.g. mention weekend support"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
          <button
            type="submit"
            disabled={custom.trim().length < 3}
            className="shrink-0 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
          >
            Go
          </button>
        </div>
      </form>
    </div>
  );
}

function autosize(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight + 2}px`;
}

/** Tell the server the client opened the link, once per browser session. */
function countView(id: string) {
  const key = `maddux:viewed:${id}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    /* storage unavailable: count it anyway */
  }
  void fetch(`/api/proposals/${id}/view`, { method: "POST", keepalive: true }).catch(() => {});
}
