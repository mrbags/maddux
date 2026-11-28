"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { InsightsPanel, copyText } from "./InsightsPanel";
import { Logo } from "./Logo";
import { Markdown, toPlainText } from "./Markdown";
import { type Insights, type Proposal, SECTION_KEYS, SECTION_LABELS, type SectionKey, type Sections } from "@/lib/types";

type SaveState = "idle" | "saving" | "saved" | "error";

export function Workspace({ proposal, readOnly = false, notice }: { proposal: Proposal; readOnly?: boolean; notice?: "fallback" | null }) {
  const [sections, setSections] = useState<Sections>(proposal.sections);
  const [title, setTitle] = useState(proposal.title);
  const [insights, setInsights] = useState<Insights | null>(proposal.insights);
  const [tab, setTab] = useState<"proposal" | "insights">("proposal");
  const [save, setSave] = useState<SaveState>("idle");
  const [dirty, setDirty] = useState(false);
  const [rescoring, setRescoring] = useState(false);
  const [rescoreError, setRescoreError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const pending = useRef<{ title?: string; sections: Partial<Sections> }>({ sections: {} });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (readOnly) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const body = pending.current;
    if (body.title === undefined && Object.keys(body.sections).length === 0) return;
    pending.current = { sections: {} };
    setSave("saving");
    try {
      const res = await fetch(`/api/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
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
  }, [proposal.id, readOnly]);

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
    schedule();
  }

  function editTitle(value: string) {
    setTitle(value);
    pending.current.title = value;
    schedule();
  }

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  }

  const preparedFor = [proposal.intake.clientName, proposal.intake.companyName].filter(Boolean).join(", ");
  const dateLabel = new Date(proposal.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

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
    const url = readOnly ? `${window.location.origin}/sample` : `${window.location.origin}/p/${proposal.id}`;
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
    setRescoring(true);
    setRescoreError(null);
    await flush();
    try {
      const res = await fetch(`/api/proposals/${proposal.id}/score`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Scoring didn't work this time.");
      setInsights(data.insights);
      setDirty(false);
    } catch (err) {
      setRescoreError(err instanceof Error ? err.message : "Scoring didn't work this time.");
    } finally {
      setRescoring(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/60 print:bg-white">
      <header className="no-print sticky top-0 z-20 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo />
          <div className="flex items-center gap-1.5 sm:gap-2">
            {!readOnly && <SaveBadge state={save} />}
            <ActionButton onClick={copyAll} label="Copy" icon="M8 8h11v11H8zM5 16H4V5h11v1" />
            <ActionButton onClick={downloadPdf} label="PDF" icon="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
            <ActionButton onClick={share} label="Share" icon="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" primary />
          </div>
        </div>
      </header>

      {(readOnly || notice) && (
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

      <div className="no-print mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6 lg:hidden">
        <div className="grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-medium">
          <button onClick={() => setTab("proposal")} className={`rounded-full py-2 ${tab === "proposal" ? "bg-white shadow-sm" : "text-slate-500"}`}>
            Proposal
          </button>
          <button onClick={() => setTab("insights")} className={`rounded-full py-2 ${tab === "insights" ? "bg-white shadow-sm" : "text-slate-500"}`}>
            Insights{insights ? ` · ${insights.score}` : ""}
          </button>
        </div>
      </div>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <article className={`${tab === "proposal" ? "block" : "hidden"} print-plain min-w-0 lg:block print:block`}>
          <div className="print-plain rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-10">
            <div className="print-only mb-6 text-xs uppercase tracking-widest text-slate-400">Proposal</div>
            {readOnly ? (
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
            ) : (
              <>
                <EditableTitle value={title} onChange={editTitle} />
                <h1 className="print-only text-3xl font-bold tracking-tight">{title}</h1>
              </>
            )}
            <p className="mt-2 text-sm text-slate-500">
              {preparedFor && <>Prepared for {preparedFor} · </>}
              {dateLabel}
            </p>

            <div className="mt-8 space-y-2">
              {SECTION_KEYS.map((k, i) => (
                <SectionBlock key={k} index={i} label={SECTION_LABELS[k]} value={sections[k]} readOnly={readOnly} onChange={(v) => editSection(k, v)} />
              ))}
            </div>
          </div>
          {!readOnly && <p className="no-print mt-3 text-center text-xs text-slate-400">Click any section to edit. Changes save automatically.</p>}
        </article>

        <aside className={`${tab === "insights" ? "block" : "hidden"} no-print lg:block`}>
          <div className="lg:sticky lg:top-20">
            <InsightsPanel insights={insights} onRescore={readOnly ? undefined : rescore} rescoring={rescoring} rescoreError={rescoreError} dirty={dirty} readOnly={readOnly} />
          </div>
        </aside>
      </main>

      {toast && (
        <div className="no-print fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
          <div className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg">{toast}</div>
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

function ActionButton({ onClick, label, icon, primary }: { onClick: () => void; label: string; icon: string; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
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

function EditableTitle({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      rows={1}
      aria-label="Proposal title"
      className="field-sizing-content no-print w-full resize-none rounded-lg bg-transparent text-2xl font-bold tracking-tight outline-none transition hover:bg-slate-50 focus:bg-slate-50 focus:ring-2 focus:ring-brand-100 sm:text-3xl"
    />
  );
}

function SectionBlock({
  index,
  label,
  value,
  readOnly,
  onChange,
}: {
  index: number;
  label: string;
  value: string;
  readOnly: boolean;
  onChange: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus();
      autosize(ref.current);
    }
  }, [editing]);

  return (
    <section className="print-section group rounded-xl px-0 py-4 sm:-mx-4 sm:px-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-700">
          <span className="text-slate-300 print:hidden">{String(index + 1).padStart(2, "0")}</span>
          {label}
        </h2>
        {!readOnly && (
          <button
            onClick={() => setEditing((v) => !v)}
            className={`no-print rounded-full px-2.5 py-1 text-xs font-medium transition ${
              editing ? "bg-brand-600 text-white" : "text-slate-400 opacity-100 hover:bg-slate-100 hover:text-slate-700 sm:opacity-0 sm:group-hover:opacity-100"
            }`}
          >
            {editing ? "Done" : "Edit"}
          </button>
        )}
      </div>
      {editing ? (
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
          className={`mt-2 ${readOnly ? "" : "-m-2 cursor-text rounded-lg p-2 transition hover:bg-slate-50 print:m-0 print:p-0"}`}
          onClick={() => !readOnly && setEditing(true)}
          role={readOnly ? undefined : "button"}
          tabIndex={readOnly ? undefined : 0}
          onKeyDown={(e) => {
            if (!readOnly && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              setEditing(true);
            }
          }}
        >
          <Markdown text={value} />
        </div>
      )}
      {editing && (
        <div className="print-only">
          <Markdown text={value} />
        </div>
      )}
    </section>
  );
}

function autosize(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight + 2}px`;
}
