"use client";

import { useState } from "react";
import { ScoreRing } from "./ScoreRing";
import type { FixKind, Insights } from "@/lib/types";

/** Which insight is being fixed, and whether it's rewriting or re-scoring. */
export type FixState = { kind: FixKind; index: number; stage: "fixing" | "scoring" } | null;

interface FixProps {
  onFix?: (kind: FixKind, index: number) => void;
  fixing?: FixState;
  busy?: boolean;
}

export function InsightsPanel({
  insights,
  previousScore,
  onRescore,
  rescoring,
  rescoreError,
  dirty,
  readOnly,
  onFix,
  fixing,
  fixError,
  busy,
}: {
  insights: Insights | null;
  previousScore?: number | null;
  onRescore?: () => void;
  rescoring?: boolean;
  rescoreError?: string | null;
  dirty?: boolean;
  readOnly?: boolean;
  fixError?: string | null;
} & FixProps) {
  const fixProps: FixProps = { onFix: readOnly ? undefined : onFix, fixing, busy };
  if (!insights) {
    return (
      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="font-semibold">Insights</h2>
        <p className="mt-2 text-sm text-slate-600">This proposal hasn&apos;t been scored yet.</p>
        {!readOnly && onRescore && (
          <button
            onClick={onRescore}
            disabled={rescoring || busy}
            className="mt-4 w-full rounded-full bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {rescoring ? "Scoring…" : "Score this proposal"}
          </button>
        )}
        {rescoreError && <p className="mt-3 text-sm text-red-600">{rescoreError}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <ScoreRing score={insights.score} previous={previousScore} />
        {!readOnly && onRescore && (
          <div className="mt-4">
            <button
              onClick={onRescore}
              disabled={rescoring || busy}
              className={`w-full rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
                dirty ? "bg-brand-600 text-white hover:bg-brand-700" : "border border-slate-200 text-slate-700 hover:border-brand-200 hover:text-brand-700"
              }`}
            >
              {rescoring ? "Re-scoring…" : dirty ? "Re-score after your edits" : "Re-score"}
            </button>
            {rescoreError && <p className="mt-2 text-sm text-red-600">{rescoreError}</p>}
          </div>
        )}
        {fixError && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {fixError}
          </p>
        )}
        {fixProps.onFix && !fixError && (
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Tap <span className="font-semibold text-brand-700">Fix it</span> on any weakness, recommendation or objection and Maddux
            rewrites the proposal to handle it, then re-scores.
          </p>
        )}
      </div>

      <List title="Strengths" items={insights.strengths} tone="good" />
      <List title="Weaknesses" items={insights.weaknesses} tone="warn" kind="weakness" {...fixProps} />
      <List title="Recommendations" items={insights.recommendations} tone="tip" kind="recommendation" {...fixProps} />

      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <h3 className="font-semibold">Likely objections</h3>
        <p className="mt-1 text-sm text-slate-500">What this client may push back on, and what to say.</p>
        <div className="mt-4 space-y-3">
          {insights.objections.map((o, i) => (
            <ObjectionCard key={`${i}-${o.objection}`} index={i} {...o} {...fixProps} />
          ))}
        </div>
      </div>
    </div>
  );
}

const TONES = {
  good: { dot: "bg-emerald-500", icon: "M5 10.5 8 13.5l7-7" },
  warn: { dot: "bg-amber-500", icon: "M10 6v5m0 3h.01" },
  tip: { dot: "bg-brand-600", icon: "M10 5v10M5 10h10" },
};

function List({
  title,
  items,
  tone,
  kind,
  onFix,
  fixing,
  busy,
}: { title: string; items: string[]; tone: keyof typeof TONES; kind?: FixKind } & FixProps) {
  if (!items.length) return null;
  const t = TONES[tone];
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-3 space-y-2.5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed text-slate-700">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white ${t.dot}`}>
              <svg viewBox="0 0 20 20" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d={t.icon} />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              {it}
              {kind && onFix && (
                <span className="mt-1.5 block">
                  <FixButton
                    onClick={() => onFix(kind, i)}
                    state={fixing && fixing.kind === kind && fixing.index === i ? fixing.stage : null}
                    disabled={busy}
                  />
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ObjectionCard({
  index,
  objection,
  explanation,
  response,
  onFix,
  fixing,
  busy,
}: { index: number; objection: string; explanation: string; response: string } & FixProps) {
  const [open, setOpen] = useState(index === 0);
  const fixState = fixing && fixing.kind === "objection" && fixing.index === index ? fixing.stage : null;
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-3 px-4 py-3 text-left" aria-expanded={open}>
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
          {index + 1}
        </span>
        <span className="flex-1 text-sm font-medium text-slate-900">&ldquo;{objection}&rdquo;</span>
        <svg viewBox="0 0 20 20" className={`mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="space-y-3 px-4 pb-4 pl-12 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Why they&apos;ll ask</p>
            <p className="mt-1 leading-relaxed text-slate-600">{explanation}</p>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Suggested response</p>
              <button
                onClick={async () => {
                  await copyText(response);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="mt-1 rounded-lg bg-white p-3 leading-relaxed text-slate-700 ring-1 ring-slate-100">{response}</p>
          </div>
          {onFix && (
            <div>
              <FixButton onClick={() => onFix("objection", index)} state={fixState} disabled={busy} label="Fix it in the proposal" />
              <p className="mt-1.5 text-xs text-slate-500">Rewrites the proposal so it answers this before they ask.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function FixButton({
  onClick,
  state,
  disabled,
  label = "Fix it",
}: {
  onClick: () => void;
  state: "fixing" | "scoring" | null;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed ${
        state ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100 disabled:opacity-50"
      }`}
    >
      {state ? (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 animate-spin" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m4 20 10-10m2-6 .9 2.1L19 7l-2.1.9L16 10l-.9-2.1L13 7l2.1-.9zM7 4l.5 1.5L9 6l-1.5.5L7 8l-.5-1.5L5 6l1.5-.5z" />
        </svg>
      )}
      {state === "fixing" ? "Rewriting…" : state === "scoring" ? "Re-scoring…" : label}
    </button>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}
