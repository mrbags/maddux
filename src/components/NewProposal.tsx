"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "./BrandBlock";
import { Markdown } from "./Markdown";
import { brandPreview } from "@/lib/brand";
import { rememberEditLink } from "@/lib/edit-links";
import { readPartialStrings } from "@/lib/partial";
import { DEMO_INTAKE } from "@/lib/sample";
import { type BusinessProfile, type GenerateEvent, type IntakeInput, LIMITS, SECTION_KEYS, SECTION_LABELS, type SectionKey } from "@/lib/types";
import { forgetWorkspace, savedWorkspace, startWorkspace } from "@/lib/workspace-link";

const EMPTY: IntakeInput = { clientName: "", clientEmail: "", companyName: "", industry: "", budget: "", timeline: "", notes: "" };

const STEPS = ["Analyzing requirements", "Building scope", "Estimating timeline", "Writing proposal", "Scoring"];

export function NewProposal() {
  const router = useRouter();
  const [form, setForm] = useState<IntakeInput>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"form" | "generating">("form");
  const [raw, setRaw] = useState("");
  const [scoring, setScoring] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  // The workspace this browser uses, if any: new proposals go into it and are priced from its profile.
  const [workspace, setWorkspace] = useState<{ token: string; profile: BusinessProfile } | null>(null);
  const [checkedWorkspace, setCheckedWorkspace] = useState(false);

  useEffect(() => {
    const token = savedWorkspace();
    let cancelled = false;
    (async () => {
      if (token) {
        try {
          const res = await fetch("/api/workspaces/me", { headers: { "x-workspace-token": token } });
          if (res.ok) {
            const data = await res.json();
            if (!cancelled) setWorkspace({ token, profile: data.profile });
          } else if (res.status === 404) {
            forgetWorkspace();
          }
        } catch {
          /* carry on without it */
        }
      }
      if (!cancelled) setCheckedWorkspace(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (k: keyof IntakeInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.clientName.trim() && !form.companyName.trim()) return setError("Add a client name or a company name.");
    if (!form.clientEmail.trim()) return setError("Add your client's email address. Approve and send emails the proposal there.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.clientEmail.trim())) return setError("That client email address doesn't look right.");
    if (form.notes.trim().length < LIMITS.notesMin)
      return setError("Add a few more details to the discovery notes so Maddux has something to work with.");

    setPhase("generating");
    setRaw("");
    setScoring(false);
    setStartedAt(Date.now());
    window.scrollTo({ top: 0 });

    let editUrl: string | null = null;
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(workspace ? { "x-workspace-token": workspace.token } : {}) },
        body: JSON.stringify(form),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Something went wrong. Please try again.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as GenerateEvent;
          switch (ev.type) {
            case "delta":
              setRaw((r) => r + ev.text);
              break;
            case "retry":
              setRaw("");
              break;
            case "saved":
              editUrl = `/p/${ev.id}/edit/${ev.editToken}`;
              rememberEditLink(ev.id, ev.editToken);
              break;
            case "scoring":
              setScoring(true);
              break;
            case "done":
              router.push(editUrl ?? `/p/${ev.id}`);
              return;
            case "fallback":
              router.push("/sample?fallback=1");
              return;
            case "error":
              if (editUrl) {
                router.push(editUrl);
                return;
              }
              throw new Error(ev.message);
          }
        }
      }
      if (editUrl) router.push(editUrl);
      else throw new Error("The connection dropped before the proposal finished. Please try again.");
    } catch (err) {
      setPhase("form");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (phase === "generating") return <Generating raw={raw} scoring={scoring} startedAt={startedAt} company={form.companyName || form.clientName} />;

  const notesLeft = LIMITS.notesMax - form.notes.length;

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">New proposal</h1>
          <p className="mt-1 text-slate-600">Tell Maddux about the client. Rough notes are fine.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            // Keep an email the owner already typed: the demo data leaves it blank on purpose.
            setForm((f) => ({ ...DEMO_INTAKE, clientEmail: f.clientEmail }));
            setError(null);
          }}
          className="shrink-0 text-sm font-medium text-brand-600 underline-offset-4 hover:underline"
        >
          Fill demo data
        </button>
      </div>

      {checkedWorkspace && <WorkspaceNote workspace={workspace} />}

      <div className="mt-6 space-y-5 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client name" placeholder="Lena Ortiz" value={form.clientName} onChange={set("clientName")} />
          <Field label="Company" placeholder="Orange Moon Spa" value={form.companyName} onChange={set("companyName")} />
          <div className="sm:col-span-2">
            <Field
              label="Client email"
              type="email"
              required
              placeholder="lena@example.com"
              value={form.clientEmail}
              onChange={set("clientEmail")}
              hint="Approve and send emails the proposal here. Nothing is sent until you approve it."
            />
          </div>
          <Field label="Industry" placeholder="Day spa" value={form.industry} onChange={set("industry")} />
          <Field label="Budget" placeholder="$5,000" value={form.budget} onChange={set("budget")} />
          <div className="sm:col-span-2">
            <Field label="Timeline" placeholder="30 days" value={form.timeline} onChange={set("timeline")} />
          </div>
        </div>

        <div>
          <label htmlFor="notes" className="block text-sm font-medium text-slate-700">
            Discovery notes
          </label>
          <textarea
            id="notes"
            value={form.notes}
            onChange={set("notes")}
            maxLength={LIMITS.notesMax}
            rows={12}
            placeholder="Paste your call notes: their problems, goals, what they use today, who decides, must-haves and nice-to-haves…"
            className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[15px] leading-relaxed outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          />
          <div className={`mt-1 text-right text-xs ${notesLeft < 500 ? "text-amber-600" : "text-slate-400"}`}>
            {form.notes.length.toLocaleString()} / {LIMITS.notesMax.toLocaleString()}
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="w-full rounded-full bg-brand-600 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700"
        >
          Generate proposal
        </button>
        <p className="text-center text-xs text-slate-500">Takes about 30 seconds. Your proposal is saved with its own link.</p>
      </div>
    </form>
  );
}

/** Says whose profile this proposal will use, or offers to set one up first. */
function WorkspaceNote({ workspace }: { workspace: { token: string; profile: BusinessProfile } | null }) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!workspace) {
    return (
      <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-900 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold">Want pricing that matches your rates?</span> Save your business profile once and every proposal
          uses it, with your logo on the client view.
        </p>
        <button
          type="button"
          disabled={starting}
          onClick={async () => {
            setStarting(true);
            setError(null);
            try {
              const token = await startWorkspace();
              router.push(`/w/${token}?welcome=1`);
            } catch (err) {
              setStarting(false);
              setError(err instanceof Error ? err.message : "Couldn't set that up just now.");
            }
          }}
          className="shrink-0 font-semibold text-brand-700 hover:underline disabled:opacity-60"
        >
          {starting ? "Setting up…" : "Set up my profile →"}
        </button>
        {error && <p className="text-red-600">{error}</p>}
      </div>
    );
  }

  const { profile } = workspace;
  const brand = brandPreview(profile);
  const priced = profile.services.length;
  return (
    <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm shadow-sm">
      <div className="flex min-w-0 items-center gap-3">
        {brand && <BrandLogo brand={brand} size={32} />}
        <p className="min-w-0 text-slate-600">
          <span className="font-semibold text-slate-900">{profile.businessName || "Your workspace"}</span>
          {priced
            ? ` · priced from your ${priced} service${priced === 1 ? "" : "s"}`
            : " · add your services and rates so pricing matches how you charge"}
        </p>
      </div>
      <Link href={`/w/${workspace.token}`} className="shrink-0 font-semibold text-brand-700 hover:underline">
        {priced ? "Dashboard" : "Add rates"}
      </Link>
    </div>
  );
}

function Field({
  label,
  hint,
  ...props
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {props.required && <span className="text-red-500"> *</span>}
      </label>
      <input
        id={id}
        maxLength={LIMITS.fieldMax}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}

function Generating({ raw, scoring, startedAt, company }: { raw: string; scoring: boolean; startedAt: number; company: string }) {
  const parts = useMemo(() => readPartialStrings(raw, [...SECTION_KEYS, "title"] as const), [raw]);
  const started = (k: SectionKey) => Boolean(parts[k]?.value);

  let step = 0;
  if (scoring) step = 4;
  else if (started("pricing")) step = 3;
  else if (started("timeline")) step = 2;
  else if (SECTION_KEYS.some(started)) step = 1;

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));

  const bottomRef = useRef<HTMLDivElement>(null);
  const visible = SECTION_KEYS.filter(started);
  const current = visible.find((k) => !parts[k]?.complete);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 pb-16 pt-6 sm:px-6 lg:grid-cols-[18rem_1fr]">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Pitching for</p>
          <p className="truncate text-lg font-semibold">{company || "your client"}</p>
          <ol className="mt-5 space-y-3">
            {STEPS.map((label, i) => (
              <li key={label} className="flex items-center gap-3 text-sm">
                <StepIcon state={i < step ? "done" : i === step ? "active" : "pending"} />
                <span className={i <= step ? "font-medium text-slate-900" : "text-slate-400"}>{label}</span>
              </li>
            ))}
          </ol>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-brand-600 transition-all duration-500"
              style={{ width: `${Math.min(100, ((step + (visible.length / SECTION_KEYS.length) * 0.9) / STEPS.length) * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-400">{seconds}s</p>
        </div>
      </aside>

      <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-8">
        {parts.title?.value ? (
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{parts.title.value}</h1>
        ) : (
          <div className="h-7 w-2/3 animate-pulse rounded-lg bg-slate-100" />
        )}
        <div className="mt-6 space-y-6">
          {visible.map((k) => (
            <div key={k}>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-brand-700">{SECTION_LABELS[k]}</h2>
              <div className={`mt-2 ${k === current ? "caret" : ""}`}>
                <Markdown text={parts[k]!.value} />
              </div>
            </div>
          ))}
          {visible.length === 0 && (
            <div className="space-y-3">
              {[90, 75, 82, 60].map((w, i) => (
                <div key={i} className="h-4 animate-pulse rounded bg-slate-100" style={{ width: `${w}%` }} />
              ))}
              <p className="pt-2 text-sm text-slate-500">Reading your notes and working out what the client really needs…</p>
            </div>
          )}
          {scoring && (
            <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800">
              <Spinner /> Scoring the draft and predicting objections…
            </p>
          )}
          <div ref={bottomRef} />
        </div>
      </section>
    </div>
  );
}

function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />;
}

function StepIcon({ state }: { state: "done" | "active" | "pending" }) {
  if (state === "done")
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white">
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="m5 10.5 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  if (state === "active")
    return (
      <span className="flex h-6 w-6 items-center justify-center">
        <Spinner />
      </span>
    );
  return <span className="h-6 w-6 rounded-full border-2 border-slate-200" />;
}
