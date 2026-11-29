import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import { NavWorkspaceLink, WorkspaceButton } from "@/components/WorkspaceLinks";

const features = [
  {
    title: "Proposal in under a minute",
    body: "Paste your discovery notes. Maddux infers the client's real goals and writes scope, deliverables, timeline and pricing tiers anchored to their budget.",
    icon: (
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" strokeLinejoin="round" />
    ),
  },
  {
    title: "A score before you send",
    body: "A second pass critiques the finished draft: a 0 to 100 score with strengths and weak spots. Tap Fix it on any of them and watch the score climb.",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      </>
    ),
  },
  {
    title: "Objections, answered",
    body: "See the three pushbacks this client is most likely to raise, why they'll raise them, and what to say back.",
    icon: (
      <path d="M4 5h16v10H9l-5 4V5Z" strokeLinejoin="round" />
    ),
  },
  {
    title: "Your rates, your brand",
    body: "Save your services, rates and logo once. Every proposal is priced the way you really charge and carries your branding, on screen and in the PDF.",
    icon: (
      <>
        <path d="M3 7h18v12H3z" strokeLinejoin="round" />
        <path d="M8 7V5h8v2M3 12h18" strokeLinejoin="round" />
      </>
    ),
  },
  {
    title: "Client accepts in one step",
    body: "Your client reads a clean, branded page and accepts by typing their name. You see it move from Sent to Viewed to Accepted.",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12.5 2.5 2.5L16 9.5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  {
    title: "Your pipeline at a glance",
    body: "One private dashboard lists every proposal with its status, score and value, plus what's open and what you've won. No sign-up: the link is your login.",
    icon: (
      <path d="M4 19V9m6 10V5m6 14v-7m4 7H3" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
];

const steps = [
  ["Paste your notes", "Client, budget, timeline and the messy notes from your discovery call."],
  ["Watch it pitch", "Nine sections stream in as Maddux writes, then it scores its own work."],
  ["Polish and send", "Fix weak spots in one tap, rewrite any section, then send your client a view-only link or a PDF."],
  ["Track and win", "See when your client opens it, and get their acceptance with a typed name and date, all on your dashboard."],
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <NavWorkspaceLink className="rounded-full px-3 py-2 text-slate-600 hover:text-brand-600" />
          <Link href="/new" className="rounded-full bg-brand-600 px-4 py-2 font-medium text-white shadow-sm hover:bg-brand-700">
            Create a proposal
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center">
            <div className="h-[28rem] w-[56rem] rounded-full bg-gradient-to-br from-brand-100 via-sky-50 to-white blur-3xl" />
          </div>
          <div className="mx-auto max-w-3xl px-4 pb-16 pt-12 text-center sm:px-6 sm:pt-20">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/70 px-3 py-1 text-xs font-medium text-brand-700">
              Proposals with pinpoint control
            </span>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">
              Turn messy client notes into <span className="text-brand-600">winning proposals.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              Maddux reads your discovery-call notes and pitches a polished, nine-section proposal in under a minute. Then it
              scores the draft and predicts the client&apos;s objections, so you send it with confidence.
            </p>
            <div className="mt-8 flex flex-col flex-wrap items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/new"
                className="w-full rounded-full bg-brand-600 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-brand-600/20 hover:bg-brand-700 sm:w-auto"
              >
                Create a Proposal
              </Link>
              <WorkspaceButton className="w-full rounded-full border border-slate-200 bg-white px-6 py-3 text-base font-semibold text-slate-700 hover:border-brand-200 hover:text-brand-700 sm:w-auto" />
            </div>
            <p className="mt-4 text-sm text-slate-500">
              No sign-up: your private workspace link is your login.{" "}
              <Link href="/sample" className="font-medium text-brand-700 hover:underline">
                View a sample proposal
              </Link>
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="grid gap-4 md:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    {f.icon}
                  </svg>
                </div>
                <h3 className="font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-slate-100 bg-slate-50/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight">How it works</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {steps.map(([title, body], i) => (
                <li key={title} className="rounded-2xl border border-slate-100 bg-white p-6">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">
                    {i + 1}
                  </div>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10 text-center">
              <Link href="/new" className="inline-block rounded-full bg-brand-600 px-6 py-3 font-semibold text-white hover:bg-brand-700">
                Try it with the demo client
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
