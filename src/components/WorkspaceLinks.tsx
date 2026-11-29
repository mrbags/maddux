"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { savedWorkspace, startWorkspace } from "@/lib/workspace-link";

/** The workspace this browser remembers, read after hydration. */
function useSavedWorkspace(): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setToken(savedWorkspace()), 0);
    return () => clearTimeout(t);
  }, []);
  return token;
}

/** "My proposals" in the nav when this browser has a workspace; otherwise the sample. */
export function NavWorkspaceLink({ className }: { className: string }) {
  const token = useSavedWorkspace();
  return token ? (
    <Link href={`/w/${token}`} className={className}>
      My proposals
    </Link>
  ) : (
    <Link href="/sample" className={className}>
      Sample
    </Link>
  );
}

/** Opens this browser's workspace, or makes one and opens it on the profile step. */
export function WorkspaceButton({ className }: { className: string }) {
  const token = useSavedWorkspace();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (token) {
    return (
      <Link href={`/w/${token}`} className={className}>
        Open my workspace
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        disabled={busy}
        className={`${className} disabled:opacity-60`}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const t = await startWorkspace();
            router.push(`/w/${t}?welcome=1`);
          } catch (err) {
            setBusy(false);
            setError(err instanceof Error ? err.message : "Couldn't set that up just now.");
          }
        }}
      >
        {busy ? "Setting up…" : "Set up your workspace"}
      </button>
      {error && (
        <p className="w-full text-center text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
