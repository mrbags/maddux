import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { NewProposal } from "@/components/NewProposal";

export const metadata: Metadata = { title: "New proposal" };

export default function NewPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50/60">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo />
      </header>
      <main className="flex-1">
        <NewProposal />
      </main>
    </div>
  );
}
