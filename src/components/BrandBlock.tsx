import type { Brand } from "@/lib/types";

/** A business's logo, or its initials when there's no logo. */
export function BrandLogo({ brand, size = 40 }: { brand: Brand; size?: number }) {
  if (brand.logo) {
    return (
      // A data URL or a user-supplied https URL, so next/image doesn't apply.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={brand.logo}
        alt={brand.businessName ? `${brand.businessName} logo` : "Logo"}
        referrerPolicy="no-referrer"
        style={{ height: size, maxWidth: size * 4 }}
        className="w-auto shrink-0 object-contain"
      />
    );
  }
  const initials = brand.businessName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      style={{ height: size, width: size, fontSize: size * 0.38 }}
      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-slate-900 font-semibold text-white print:border print:border-slate-300 print:bg-white print:text-slate-900"
      aria-hidden
    >
      {initials || "•"}
    </span>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The business's letterhead at the top of a proposal. Shows on screen and in the PDF. */
export function BrandBlock({ brand }: { brand: Brand }) {
  return (
    <div className="mb-8 flex flex-col gap-3 border-b border-slate-100 pb-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <BrandLogo brand={brand} />
        {(brand.businessName || brand.tagline) && (
          <div className="min-w-0">
            {brand.businessName && <p className="truncate font-semibold text-slate-900">{brand.businessName}</p>}
            {brand.tagline && <p className="truncate text-sm text-slate-500">{brand.tagline}</p>}
          </div>
        )}
      </div>
      {(brand.email || brand.website) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500 sm:flex-col sm:items-end sm:gap-0.5">
          {brand.email && (
            <a href={`mailto:${brand.email}`} className="hover:text-brand-700">
              {brand.email}
            </a>
          )}
          {brand.website && (
            <a href={brand.website} target="_blank" rel="noopener noreferrer" className="hover:text-brand-700">
              {hostOf(brand.website)}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
