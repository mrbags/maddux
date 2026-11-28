import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <div>
        <h1 className="text-2xl font-bold">That pitch went wide.</h1>
        <p className="mt-2 text-slate-600">We couldn&apos;t find this proposal. Check the link, or make a new one.</p>
      </div>
      <Link href="/new" className="rounded-full bg-brand-600 px-5 py-2.5 font-semibold text-white hover:bg-brand-700">
        Create a proposal
      </Link>
    </div>
  );
}
