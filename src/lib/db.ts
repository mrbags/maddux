import "server-only";
import Database from "better-sqlite3";
import { createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { customAlphabet } from "nanoid";
import type { Insights, IntakeInput, Proposal, ProposalSource, Sections } from "./types";

const ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz";
const makeId = customAlphabet(ALPHABET, 10);
/** Secret part of the owner's edit link. 24 characters from a 32-letter alphabet is 120 bits. */
const makeEditToken = customAlphabet(ALPHABET, 24);

type DB = Database.Database;
const globalForDb = globalThis as unknown as { __madduxDb?: DB };

function open(): DB {
  const file = process.env.MADDUX_DB_PATH || path.join(process.cwd(), "data", "maddux.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      title TEXT NOT NULL,
      client_name TEXT NOT NULL DEFAULT '',
      company_name TEXT NOT NULL DEFAULT '',
      industry TEXT NOT NULL DEFAULT '',
      budget TEXT NOT NULL DEFAULT '',
      timeline TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      sections TEXT NOT NULL,
      score INTEGER,
      strengths TEXT,
      weaknesses TEXT,
      recommendations TEXT,
      objections TEXT,
      source TEXT NOT NULL DEFAULT 'ai'
    );
    CREATE TABLE IF NOT EXISTS generations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor TEXT NOT NULL,
      kind TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS generations_visitor_time ON generations (visitor, created_at);
    CREATE INDEX IF NOT EXISTS generations_time ON generations (created_at);
  `);
  migrate(db);
  return db;
}

/**
 * Bring an older database up to date. Safe to run on every start.
 * v2: each proposal gets a secret edit token. Proposals saved before this
 * get one too, so their old /p/<id> link becomes a view-only link.
 */
function migrate(db: DB): void {
  const cols = db.prepare("PRAGMA table_info(proposals)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "edit_token")) {
    db.exec("ALTER TABLE proposals ADD COLUMN edit_token TEXT");
  }
  const missing = db.prepare("SELECT id FROM proposals WHERE edit_token IS NULL").all() as { id: string }[];
  if (missing.length) {
    const set = db.prepare("UPDATE proposals SET edit_token = ? WHERE id = ? AND edit_token IS NULL");
    db.transaction(() => {
      for (const { id } of missing) set.run(makeEditToken(), id);
    })();
  }
}

export function db(): DB {
  if (!globalForDb.__madduxDb) globalForDb.__madduxDb = open();
  return globalForDb.__madduxDb;
}

interface Row {
  id: string;
  created_at: number;
  updated_at: number;
  title: string;
  client_name: string;
  company_name: string;
  industry: string;
  budget: string;
  timeline: string;
  notes: string;
  sections: string;
  score: number | null;
  strengths: string | null;
  weaknesses: string | null;
  recommendations: string | null;
  objections: string | null;
  source: ProposalSource;
}

function toProposal(r: Row): Proposal {
  const insights: Insights | null =
    r.score === null
      ? null
      : {
          score: r.score,
          strengths: JSON.parse(r.strengths || "[]"),
          weaknesses: JSON.parse(r.weaknesses || "[]"),
          recommendations: JSON.parse(r.recommendations || "[]"),
          objections: JSON.parse(r.objections || "[]"),
        };
  return {
    id: r.id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    title: r.title,
    intake: {
      clientName: r.client_name,
      companyName: r.company_name,
      industry: r.industry,
      budget: r.budget,
      timeline: r.timeline,
      notes: r.notes,
    },
    sections: JSON.parse(r.sections) as Sections,
    insights,
    source: r.source,
  };
}

export function createProposal(
  input: IntakeInput,
  title: string,
  sections: Sections,
  source: ProposalSource,
): { id: string; editToken: string } {
  const id = makeId();
  const editToken = makeEditToken();
  const now = Date.now();
  db()
    .prepare(
      `INSERT INTO proposals (id, created_at, updated_at, title, client_name, company_name, industry, budget, timeline, notes, sections, source, edit_token)
       VALUES (@id, @now, @now, @title, @clientName, @companyName, @industry, @budget, @timeline, @notes, @sections, @source, @editToken)`,
    )
    .run({ id, now, title, ...input, sections: JSON.stringify(sections), source, editToken });
  return { id, editToken };
}

/** True when the token is this proposal's edit token. */
export function canEdit(id: string, token: string | null | undefined): boolean {
  if (!token || !/^[a-z0-9]{6,20}$/.test(id)) return false;
  const row = db().prepare("SELECT edit_token FROM proposals WHERE id = ?").get(id) as { edit_token: string | null } | undefined;
  if (!row?.edit_token) return false;
  const a = Buffer.from(row.edit_token);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function getProposal(id: string): Proposal | null {
  if (!/^[a-z0-9]{6,20}$/.test(id)) return null;
  const row = db().prepare("SELECT * FROM proposals WHERE id = ?").get(id) as Row | undefined;
  return row ? toProposal(row) : null;
}

export function saveInsights(id: string, insights: Insights): void {
  db()
    .prepare(
      `UPDATE proposals SET score = ?, strengths = ?, weaknesses = ?, recommendations = ?, objections = ?, updated_at = ? WHERE id = ?`,
    )
    .run(
      insights.score,
      JSON.stringify(insights.strengths),
      JSON.stringify(insights.weaknesses),
      JSON.stringify(insights.recommendations),
      JSON.stringify(insights.objections),
      Date.now(),
      id,
    );
}

/** Merge edited sections (and optionally a new title) into a saved proposal. */
export function updateProposal(id: string, edits: { title?: string; sections: Partial<Sections> }): Proposal | null {
  const conn = db();
  const tx = conn.transaction(() => {
    const current = getProposal(id);
    if (!current) return null;
    const sections = { ...current.sections, ...edits.sections };
    const title = edits.title ?? current.title;
    conn
      .prepare("UPDATE proposals SET sections = ?, title = ?, updated_at = ? WHERE id = ?")
      .run(JSON.stringify(sections), title, Date.now(), id);
    return { ...current, sections, title };
  });
  return tx();
}

// ---------- rate limiting ----------

export function visitorKey(ip: string): string {
  const salt = process.env.MADDUX_SALT || "maddux";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export type GenerationKind = "proposal" | "score" | "fix" | "rewrite";

export function countForVisitorSince(visitor: string, sinceMs: number, kinds: readonly GenerationKind[]): number {
  const marks = kinds.map(() => "?").join(", ");
  const r = db()
    .prepare(`SELECT COUNT(*) AS n FROM generations WHERE visitor = ? AND created_at > ? AND kind IN (${marks})`)
    .get(visitor, sinceMs, ...kinds) as { n: number };
  return r.n;
}

export function countAllSince(sinceMs: number): number {
  const r = db().prepare("SELECT COUNT(*) AS n FROM generations WHERE created_at > ?").get(sinceMs) as { n: number };
  return r.n;
}

export function recordGeneration(visitor: string, kind: GenerationKind): void {
  db().prepare("INSERT INTO generations (visitor, kind, created_at) VALUES (?, ?, ?)").run(visitor, kind, Date.now());
}
