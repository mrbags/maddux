"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BrandLogo } from "./BrandBlock";
import { copyText } from "./InsightsPanel";
import { Logo } from "./Logo";
import { ProfileForm } from "./ProfileForm";
import { StatusPill, trackingDetail } from "./Tracking";
import { brandPreview } from "@/lib/brand";
import { rememberEditLink } from "@/lib/edit-links";
import { STATUSES, STATUS_LABELS, type BusinessProfile, type ProposalSummary } from "@/lib/types";
import { formatMoney } from "@/lib/value";
import { rememberWorkspace } from "@/lib/workspace-link";

const HINT_KEY = "maddux:workspace-hint-dismissed";

export function Dashboard({
  token,
  initialProfile,
  initialProposals,
  welcome,
}: {
  token: string;
  initialProfile: BusinessProfile;
  initialProposals: ProposalSummary[];
  welcome: boolean;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [proposals, setProposals] = useState(initialProposals);
  const hasProfile = Boolean(profile.businessName || profile.services.length);
  const [tab, setTab] = useState<"proposals" | "profile">(welcome && !hasProfile ? "profile" : "proposals");
  const [showHint, setShowHint] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  }, []);

  // This browser now uses this workspace: new proposals go into it.
  useEffect(() => {
    rememberWorkspace(token);
    let hint = welcome;
    try {
      hint = welcome || localStorage.getItem(HINT_KEY) !== "1";
    } catch {
      /* storage unavailable */
    }
    const t = setTimeout(() => setShowHint(hint), 0);
    return () => clearTimeout(t);
  }, [token, welcome]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/workspaces/me", { headers: { "x-workspace-token": token } });
      if (!res.ok) return;
      const data = await res.json();
      setProposals(data.proposals);
    } catch {
      /* try again next time */
    }
  }, [token]);

  // Keep statuses fresh while the dashboard is open, so a client's accept shows up.
  useEffect(() => {
    const iv = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  function dismissHint() {
    setShowHint(false);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      /* storage unavailable */
    }
  }

  async function copyWorkspaceLink() {
    flash((await copyText(`${window.location.origin}/w/${token}`)) ? "Workspace link copied" : "Couldn't copy link");
  }

  async function copyClientLink(p: ProposalSummary) {
    const ok = await copyText(`${window.location.origin}/p/${p.id}`);
    flash(ok ? "Client link copied" : "Couldn't copy link");
    if (ok && p.tracking.status === "draft" && p.editToken) {
      await fetch(`/api/proposals/${p.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-edit-token": p.editToken },
        body: JSON.stringify({ action: "sent" }),
      }).catch(() => {});
      void refresh();
    }
  }

  const brand = brandPreview(profile);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/60">
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 sm:inline-flex">Workspace</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={copyWorkspaceLink}
              className="hidden rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-brand-200 hover:text-brand-700 sm:inline-flex"
            >
              Copy workspace link
            </button>
            <Link href="/new" className="rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700">
              New proposal
            </Link>
          </div>
        </div>
      </header>

      {showHint && (
        <div className="border-b border-amber-100 bg-amber-50">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>
              <span className="font-semibold">This is your private workspace link, and it works like a login.</span> Bookmark it or copy
              it somewhere safe to get back to your proposals on any device. Anyone with it can see them.
            </p>
            <div className="flex shrink-0 gap-3">
              <button onClick={copyWorkspaceLink} className="font-semibold text-amber-800 hover:underline">
                Copy link
              </button>
              <button onClick={dismissHint} className="font-semibold text-amber-800 hover:underline">
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {brand && <BrandLogo brand={brand} size={44} />}
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">{profile.businessName || "Your proposals"}</h1>
              <p className="text-sm text-slate-500">{profile.businessName ? "Your proposals and how each one is doing" : "Every proposal and how each one is doing"}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-medium sm:w-72">
            <button onClick={() => setTab("proposals")} className={`rounded-full py-2 ${tab === "proposals" ? "bg-white shadow-sm" : "text-slate-500"}`}>
              Proposals
            </button>
            <button onClick={() => setTab("profile")} className={`rounded-full py-2 ${tab === "profile" ? "bg-white shadow-sm" : "text-slate-500"}`}>
              Business profile
            </button>
          </div>
        </div>

        <div className="mt-6">
          {tab === "profile" ? (
            <ProfileForm
              token={token}
              initial={profile}
              onSaved={(p) => {
                setProfile(p);
                flash("Profile saved");
              }}
            />
          ) : (
            <ProposalsTab
              proposals={proposals}
              hasProfile={hasProfile}
              token={token}
              onEditProfile={() => setTab("profile")}
              onCopyClientLink={copyClientLink}
              onClaimed={(list) => {
                setProposals(list);
                flash("Added to your dashboard");
              }}
            />
          )}
        </div>
      </main>

      {toast && (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4" role="status">
          <div className="max-w-md rounded-2xl bg-slate-900 px-4 py-2 text-center text-sm font-medium text-white shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  );
}

function ProposalsTab({
  proposals,
  hasProfile,
  token,
  onEditProfile,
  onCopyClientLink,
  onClaimed,
}: {
  proposals: ProposalSummary[];
  hasProfile: boolean;
  token: string;
  onEditProfile: () => void;
  onCopyClientLink: (p: ProposalSummary) => void;
  onClaimed: (list: ProposalSummary[]) => void;
}) {
  const stats = useMemo(() => {
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<(typeof STATUSES)[number], number>;
    let open = 0;
    let won = 0;
    for (const p of proposals) {
      counts[p.tracking.status]++;
      if (p.tracking.status === "accepted") won += p.value?.amount ?? 0;
      else open += p.value?.amount ?? 0;
    }
    const decided = proposals.filter((p) => p.tracking.status !== "draft").length;
    return { counts, open, won, winRate: decided ? Math.round((counts.accepted / decided) * 100) : null };
  }, [proposals]);

  return (
    <div className="space-y-6">
      {(!hasProfile || proposals.length === 0) && (
        <GettingStarted hasProfile={hasProfile} hasProposal={proposals.length > 0} onEditProfile={onEditProfile} />
      )}

      {proposals.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Open pipeline" value={formatMoney(stats.open)} note={`${proposals.length - stats.counts.accepted} not yet accepted`} />
          <Stat label="Won" value={formatMoney(stats.won)} note={`${stats.counts.accepted} accepted`} tone="good" />
          {stats.counts.changes > 0 ? (
            <Stat
              label="Waiting on you"
              value={String(stats.counts.changes)}
              note={`${stats.counts.changes === 1 ? "client asked" : "clients asked"} for changes · ${stats.counts.sent + stats.counts.viewed} with clients`}
              tone="warn"
            />
          ) : (
            <Stat label="Waiting on the client" value={String(stats.counts.sent + stats.counts.viewed)} note={`${stats.counts.viewed} opened, ${stats.counts.sent} not yet`} />
          )}
          <Stat label="Win rate" value={stats.winRate === null ? "–" : `${stats.winRate}%`} note="of proposals sent" />
        </div>
      )}

      {proposals.length > 0 && (
        <ul className="space-y-3">
          {proposals.map((p) => (
            <ProposalRow key={p.id} p={p} onCopyClientLink={() => onCopyClientLink(p)} />
          ))}
        </ul>
      )}

      <ClaimForm token={token} onClaimed={onClaimed} />
    </div>
  );
}

function GettingStarted({ hasProfile, hasProposal, onEditProfile }: { hasProfile: boolean; hasProposal: boolean; onEditProfile: () => void }) {
  const steps = [
    { done: hasProfile, title: "Add your business profile", body: "Your name, logo, services and rates. Every proposal is priced from them.", action: <button onClick={onEditProfile} className="font-semibold text-brand-700 hover:underline">Set it up →</button> },
    { done: hasProposal, title: "Create a proposal", body: "Paste your call notes. It lands here with its score and value.", action: <Link href="/new" className="font-semibold text-brand-700 hover:underline">New proposal →</Link> },
    { done: false, title: "Send the client link", body: "Watch it move from Sent to Viewed to Accepted when your client signs off.", action: null },
  ];
  return (
    <div className="rounded-2xl border border-brand-100 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="font-semibold">Get set up in three steps</h2>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className={`rounded-xl border p-4 ${s.done ? "border-emerald-100 bg-emerald-50/60" : "border-slate-100"}`}>
            <div className="flex items-center gap-2">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                  s.done ? "bg-emerald-600 text-white" : "bg-brand-600 text-white"
                }`}
              >
                {s.done ? "✓" : i + 1}
              </span>
              <h3 className="text-sm font-semibold">{s.title}</h3>
            </div>
            <p className="mt-2 text-sm text-slate-600">{s.body}</p>
            {!s.done && s.action && <div className="mt-2 text-sm">{s.action}</div>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "good" | "warn" }) {
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${tone === "warn" ? "border-amber-200 bg-amber-50" : "border-slate-100 bg-white"}`}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={`mt-1 text-2xl font-bold tracking-tight ${
          tone === "good" ? "text-emerald-700" : tone === "warn" ? "text-amber-700" : "text-slate-900"
        }`}
      >
        {value}
      </p>
      <p className="mt-0.5 text-xs text-slate-400">{note}</p>
    </div>
  );
}

function ProposalRow({ p, onCopyClientLink }: { p: ProposalSummary; onCopyClientLink: () => void }) {
  const editHref = p.editToken ? `/p/${p.id}/edit/${p.editToken}` : `/p/${p.id}`;
  const who = [p.companyName, p.clientName].filter(Boolean).join(" · ");
  return (
    <li className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={p.tracking.status} />
            {who && <span className="truncate text-sm text-slate-500">{who}</span>}
          </div>
          <Link
            href={editHref}
            onClick={() => p.editToken && rememberEditLink(p.id, p.editToken)}
            className="mt-1.5 block font-semibold text-slate-900 hover:text-brand-700"
          >
            {p.title}
          </Link>
          <p className="mt-1 text-sm text-slate-500">{trackingDetail(p.tracking)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-end sm:gap-1">
          {p.value && (
            <p className="text-right">
              <span className="text-lg font-bold">{formatMoney(p.value.amount)}</span>
              <span className="ml-1.5 text-xs text-slate-400 sm:ml-0 sm:block">{p.value.label}</span>
            </p>
          )}
          {p.score !== null && (
            <p className="text-sm text-slate-500">
              Score <span className="font-semibold text-slate-800">{p.score}</span>
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm">
        <Link
          href={editHref}
          onClick={() => p.editToken && rememberEditLink(p.id, p.editToken)}
          className={`rounded-full px-3 py-1.5 font-medium text-white ${
            p.tracking.status === "changes" ? "bg-amber-600 hover:bg-amber-700" : "bg-brand-600 hover:bg-brand-700"
          }`}
        >
          {p.tracking.status === "changes" ? "Answer their request" : "Open editor"}
        </Link>
        <button onClick={onCopyClientLink} className="rounded-full border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:border-brand-200 hover:text-brand-700">
          Copy client link
        </button>
        <span className="ml-auto text-xs text-slate-400">
          Created {new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {STATUS_LABELS[p.tracking.status]}
        </span>
      </div>
    </li>
  );
}

function ClaimForm({ token, onClaimed }: { token: string; onClaimed: (list: ProposalSummary[]) => void }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/workspaces/me/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-workspace-token": token },
        body: JSON.stringify({ link }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't add that one.");
      setLink("");
      setOpen(false);
      onClaimed(data.proposals);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that one.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <p className="text-center text-sm text-slate-500">
        Made a proposal before you had a workspace?{" "}
        <button onClick={() => setOpen(true)} className="font-semibold text-brand-700 hover:underline">
          Add it with its edit link
        </button>
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <label htmlFor="claim-link" className="font-semibold">
        Add an existing proposal
      </label>
      <p className="mt-1 text-sm text-slate-500">Paste its private edit link, the one with /edit/ in it. That proves it&apos;s yours.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          id="claim-link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://maddux.phineas.cloud/p/…/edit/…"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-[15px] outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        />
        <button type="submit" disabled={busy || !link.trim()} className="rounded-full bg-brand-600 px-5 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
          {busy ? "Adding…" : "Add"}
        </button>
      </div>
      {error && (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
