/**
 * Edit links this browser has created or opened, kept in localStorage so the
 * owner can get back to the editor from a view-only link. Browser only.
 */
const KEY = "maddux:edit-links";

function read(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function rememberEditLink(id: string, token: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: token }));
  } catch {
    /* storage unavailable */
  }
}

export function savedEditToken(id: string): string | null {
  const t = read()[id];
  return typeof t === "string" ? t : null;
}
