// Print the private edit link for a saved proposal: node scripts/edit-link.mjs <id>
// Reads MADDUX_DB_PATH and NEXT_PUBLIC_SITE_URL from the environment.
import Database from "better-sqlite3";
import { customAlphabet } from "nanoid";
import path from "node:path";

const id = process.argv[2] ?? "";
if (!/^[a-z0-9]{6,20}$/.test(id)) {
  console.error("Usage: node scripts/edit-link.mjs <proposal-id>");
  process.exit(1);
}

const file = process.env.MADDUX_DB_PATH || path.join(process.cwd(), "data", "maddux.db");
const db = new Database(file, { fileMustExist: true });
db.pragma("busy_timeout = 5000");

const cols = db.prepare("PRAGMA table_info(proposals)").all();
if (!cols.some((c) => c.name === "edit_token")) db.exec("ALTER TABLE proposals ADD COLUMN edit_token TEXT");

const row = db.prepare("SELECT title, edit_token FROM proposals WHERE id = ?").get(id);
if (!row) {
  console.error(`No proposal with id ${id}.`);
  process.exit(1);
}
let token = row.edit_token;
if (!token) {
  token = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 24)();
  db.prepare("UPDATE proposals SET edit_token = ? WHERE id = ? AND edit_token IS NULL").run(token, id);
  token = db.prepare("SELECT edit_token FROM proposals WHERE id = ?").get(id).edit_token;
}

const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
console.log("");
console.log(`  ${row.title}`);
console.log("");
console.log("  Open this link to edit (Fix it, Rewrite, Share). Keep it private:");
console.log(`  ${site}/p/${id}/edit/${token}`);
console.log("");
console.log("  View-only link for your client (no editing, no score or objections):");
console.log(`  ${site}/p/${id}`);
console.log("");

// If the proposal is in a workspace, print the workspace (dashboard) link too.
const hasWorkspaces = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspaces'").get();
if (hasWorkspaces && cols.some((c) => c.name === "workspace_id")) {
  const ws = db.prepare("SELECT w.token FROM proposals p JOIN workspaces w ON w.id = p.workspace_id WHERE p.id = ?").get(id);
  if (ws) {
    console.log("  Your workspace (dashboard) link. It works like a login, so keep it private:");
    console.log(`  ${site}/w/${ws.token}`);
    console.log("");
  }
}
