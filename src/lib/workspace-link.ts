/**
 * The workspace this browser uses, kept in localStorage so the landing page,
 * the new-proposal form and the editor can find the dashboard. Browser only.
 */
const KEY = "maddux:workspace";

export function rememberWorkspace(token: string): void {
  try {
    localStorage.setItem(KEY, token);
  } catch {
    /* storage unavailable */
  }
}

export function savedWorkspace(): string | null {
  try {
    const t = localStorage.getItem(KEY);
    return t && /^[a-z0-9]{20,32}$/.test(t) ? t : null;
  } catch {
    return null;
  }
}

export function forgetWorkspace(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Make a new workspace (optionally putting a proposal in it) and remember it here. */
export async function startWorkspace(claim?: { id: string; editToken: string }): Promise<string> {
  const res = await fetch("/api/workspaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(claim ? { claim } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.token !== "string") throw new Error(data.error || "Couldn't make your workspace just now.");
  rememberWorkspace(data.token);
  return data.token;
}
