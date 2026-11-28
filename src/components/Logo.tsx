import Link from "next/link";

/** A baseball with stitches, drawn in brand blue. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#2563eb" />
      <path d="M8.5 6.5c3.2 2.6 4.6 5.9 4.6 9.5s-1.4 6.9-4.6 9.5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M23.5 6.5c-3.2 2.6-4.6 5.9-4.6 9.5s1.4 6.9 4.6 9.5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <g stroke="#fecaca" strokeWidth="1.2" strokeLinecap="round">
        <path d="M10.2 9.6l1.8-.9M11.6 13l1.9-.4M11.7 16.8l2 .1M11.2 20.6l1.9.6" />
        <path d="M21.8 9.6l-1.8-.9M20.4 13l-1.9-.4M20.3 16.8l-2 .1M20.8 20.6l-1.9.6" />
      </g>
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-semibold tracking-tight text-slate-900">
      <LogoMark size={30} />
      <span className="text-lg">Maddux</span>
    </Link>
  );
}
