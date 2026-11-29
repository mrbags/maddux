"use client";

import { useRef, useState } from "react";
import { BrandBlock } from "./BrandBlock";
import { brandPreview } from "@/lib/brand";
import { type BusinessProfile, LIMITS, type Service } from "@/lib/types";

const BLANK_SERVICE: Service = { name: "", rate: "", note: "" };

/** The business profile: saved once, used by every proposal in the workspace. */
export function ProfileForm({
  token,
  initial,
  onSaved,
}: {
  token: string;
  initial: BusinessProfile;
  onSaved: (p: BusinessProfile) => void;
}) {
  const [p, setP] = useState<BusinessProfile>(() => ({
    ...initial,
    services: initial.services.length ? initial.services : [{ ...BLANK_SERVICE }],
  }));
  const [logoMode, setLogoMode] = useState<"upload" | "url">(initial.logo && !initial.logo.startsWith("data:") ? "url" : "upload");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof BusinessProfile>(k: K, v: BusinessProfile[K]) => {
    setP((x) => ({ ...x, [k]: v }));
    setState("idle");
  };
  const setService = (i: number, patch: Partial<Service>) =>
    set(
      "services",
      p.services.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    );

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      set("logo", await shrinkImage(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that image.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setState("saving");
    try {
      const res = await fetch("/api/workspaces/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-workspace-token": token },
        body: JSON.stringify({ ...p, services: p.services.filter((s) => s.name.trim()) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't save just now.");
      const saved = data.profile as BusinessProfile;
      setP({ ...saved, services: saved.services.length ? saved.services : [{ ...BLANK_SERVICE }] });
      setState("saved");
      onSaved(saved);
    } catch (err) {
      setState("idle");
      setError(err instanceof Error ? err.message : "Couldn't save just now.");
    }
  }

  const preview = brandPreview(p);

  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        <Card title="Your business" hint="Shown at the top of every proposal and PDF you send.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" value={p.businessName} onChange={(v) => set("businessName", v)} placeholder="Byers Studio" />
            <Field label="Tagline" value={p.tagline} onChange={(v) => set("tagline", v)} placeholder="Websites for local businesses" />
            <Field
              label="Email"
              type="email"
              value={p.email}
              onChange={(v) => set("email", v)}
              placeholder="hello@example.com"
              hint="Client replies and change requests come here."
            />
            <Field label="Website" value={p.website} onChange={(v) => set("website", v)} placeholder="example.com" />
          </div>
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Logo</span>
              <div className="flex rounded-full bg-slate-100 p-0.5 text-xs font-medium">
                {(["upload", "url"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLogoMode(m)}
                    className={`rounded-full px-2.5 py-1 ${logoMode === m ? "bg-white shadow-sm" : "text-slate-500"}`}
                  >
                    {m === "upload" ? "Upload" : "Image link"}
                  </button>
                ))}
              </div>
            </div>
            {logoMode === "upload" ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  onChange={(e) => pickLogo(e.target.files?.[0])}
                  className="sr-only"
                  id="logo-file"
                />
                <label
                  htmlFor="logo-file"
                  className="cursor-pointer rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:border-brand-200 hover:text-brand-700"
                >
                  {p.logo ? "Replace image" : "Choose an image"}
                </label>
                {p.logo && (
                  <button type="button" onClick={() => set("logo", "")} className="text-sm font-medium text-slate-500 hover:text-red-600">
                    Remove
                  </button>
                )}
                <span className="text-xs text-slate-400">PNG, JPEG, WebP or SVG. We shrink it to fit.</span>
              </div>
            ) : (
              <input
                value={p.logo.startsWith("data:") ? "" : p.logo}
                onChange={(e) => set("logo", e.target.value)}
                maxLength={LIMITS.logoUrlMax}
                placeholder="https://example.com/logo.png"
                aria-label="Logo image link"
                className={INPUT}
              />
            )}
          </div>
        </Card>

        <Card
          title="Services and rates"
          hint="Maddux prices every proposal from these, so the tiers match how you really charge."
        >
          <div className="space-y-3">
            {p.services.map((s, i) => (
              <div key={i} className="grid gap-2 rounded-xl border border-slate-100 p-3 sm:grid-cols-[1fr_10rem_auto] sm:items-start">
                <input
                  value={s.name}
                  onChange={(e) => setService(i, { name: e.target.value })}
                  maxLength={LIMITS.profileFieldMax}
                  placeholder="Service, e.g. Website design"
                  aria-label={`Service ${i + 1} name`}
                  className={INPUT}
                />
                <input
                  value={s.rate}
                  onChange={(e) => setService(i, { rate: e.target.value })}
                  maxLength={LIMITS.profileFieldMax}
                  placeholder="$120/hour"
                  aria-label={`Service ${i + 1} rate`}
                  className={INPUT}
                />
                <button
                  type="button"
                  onClick={() => set("services", p.services.length > 1 ? p.services.filter((_, j) => j !== i) : [{ ...BLANK_SERVICE }])}
                  className="justify-self-end rounded-full px-2 py-2 text-sm text-slate-400 hover:bg-slate-100 hover:text-red-600"
                  aria-label={`Remove service ${i + 1}`}
                >
                  Remove
                </button>
                <input
                  value={s.note}
                  onChange={(e) => setService(i, { note: e.target.value })}
                  maxLength={LIMITS.serviceNoteMax}
                  placeholder="What's included (optional)"
                  aria-label={`Service ${i + 1} details`}
                  className={`${INPUT} sm:col-span-3`}
                />
              </div>
            ))}
          </div>
          {p.services.length < LIMITS.servicesMax && (
            <button
              type="button"
              onClick={() => set("services", [...p.services, { ...BLANK_SERVICE }])}
              className="mt-3 text-sm font-semibold text-brand-700 hover:underline"
            >
              + Add a service
            </button>
          )}
          <div className="mt-5">
            <label htmlFor="pricing-notes" className="block text-sm font-medium text-slate-700">
              Pricing notes
            </label>
            <textarea
              id="pricing-notes"
              value={p.pricingNotes}
              onChange={(e) => set("pricingNotes", e.target.value)}
              maxLength={LIMITS.pricingNotesMax}
              rows={3}
              placeholder="Deposits, minimums, payment terms. For example: 50% to start, 50% at launch. Minimum project $2,500."
              className={`${INPUT} mt-1.5 resize-y`}
            />
          </div>
        </Card>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">How clients see it</p>
          <div className="mt-4 [&>div]:mb-0 [&>div]:border-0 [&>div]:pb-0">
            {preview ? <BrandBlock brand={preview} /> : <p className="text-sm text-slate-500">Add a business name or logo to brand your proposals.</p>}
          </div>
        </div>
        {error && (
          <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={state === "saving"}
          className="w-full rounded-full bg-brand-600 px-6 py-3 font-semibold text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
        >
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save profile"}
        </button>
        <p className="text-center text-xs text-slate-500">New proposals, Fix it and Rewrite use your saved profile.</p>
      </aside>
    </form>
  );
}

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100";

function Card({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{hint}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  hint?: string;
}) {
  const id = `profile-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={type === "url" ? LIMITS.logoUrlMax : LIMITS.profileFieldMax}
        placeholder={placeholder}
        className={`${INPUT} mt-1.5`}
      />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

/** Draw the image onto a small canvas so what's saved is a small PNG, WebP or JPEG, whatever was picked. */
async function shrinkImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 8 * 1024 * 1024) throw new Error("That image is over 8 MB. Choose a smaller one.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Couldn't read that image."));
      el.src = url;
    });
    const w = img.naturalWidth || 320;
    const h = img.naturalHeight || 320;
    const scale = Math.min(1, 320 / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't read that image.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const [type, q] of [
      ["image/png", undefined],
      ["image/webp", 0.9],
      ["image/jpeg", 0.85],
    ] as const) {
      const data = canvas.toDataURL(type, q);
      if (data.startsWith(`data:${type}`) && data.length <= LIMITS.logoDataMax) return data;
    }
    throw new Error("That logo is too detailed to store. Try a simpler image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
