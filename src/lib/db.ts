import "server-only";
import Database from "better-sqlite3";
import { createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { customAlphabet } from "nanoid";
import { brandPreview } from "./brand";
import {
  type BusinessProfile,
  EMPTY_TRACKING,
  type Feedback,
  type Insights,
  type IntakeInput,
  type Proposal,
  type ProposalSource,
  type ProposalStatus,
  type ProposalSummary,
  type Sections,
  STATUSES,
} from "./types";
import { proposalValue } from "./value";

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
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      token TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      profile TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      proposal_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      message TEXT NOT NULL,
      reply TEXT NOT NULL DEFAULT '',
      resolved_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS feedback_proposal ON feedback (proposal_id);
    CREATE TABLE IF NOT EXISTS emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at INTEGER NOT NULL,
      kind TEXT NOT NULL,
      proposal_id TEXT NOT NULL,
      workspace_id TEXT,
      visitor TEXT NOT NULL,
      ok INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS emails_time ON emails (created_at);
  `);
  migrate(db);
  return db;
}

/** Columns added after v1, in order. Each is added once if it's missing. */
const ADDED_COLUMNS: [name: string, definition: string][] = [
  // v2: the owner's secret edit link.
  ["edit_token", "TEXT"],
  // v3: workspaces and client tracking.
  ["workspace_id", "TEXT"],
  ["status", "TEXT NOT NULL DEFAULT 'draft'"],
  ["sent_at", "INTEGER"],
  ["viewed_at", "INTEGER"],
  ["view_count", "INTEGER NOT NULL DEFAULT 0"],
  ["accepted_at", "INTEGER"],
  ["accepted_name", "TEXT"],
  // v4: emailing the client, and client change requests.
  ["client_email", "TEXT NOT NULL DEFAULT ''"],
  ["changes_at", "INTEGER"],
  ["emailed_at", "INTEGER"],
  ["email_count", "INTEGER NOT NULL DEFAULT 0"],
];

/**
 * Bring an older database up to date. Safe to run on every start.
 * v2: each proposal gets a secret edit token. Proposals saved before this
 * get one too, so their old /p/<id> link becomes a view-only link.
 * v3: proposals can belong to a workspace, and track sent, viewed and accepted.
 * v4: a client email per proposal, client change requests (feedback table) and an email log for caps.
 */
function migrate(db: DB): void {
  const cols = db.prepare("PRAGMA table_info(proposals)").all() as { name: string }[];
  for (const [name, definition] of ADDED_COLUMNS) {
    if (!cols.some((c) => c.name === name)) db.exec(`ALTER TABLE proposals ADD COLUMN ${name} ${definition}`);
  }
  db.exec("CREATE INDEX IF NOT EXISTS proposals_workspace ON proposals (workspace_id)");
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
  edit_token: string | null;
  workspace_id: string | null;
  status: string;
  sent_at: number | null;
  viewed_at: number | null;
  view_count: number;
  accepted_at: number | null;
  accepted_name: string | null;
  client_email: string | null;
  changes_at: number | null;
  emailed_at: number | null;
  email_count: number | null;
  /** The owning workspace's profile JSON, joined in. */
  ws_profile?: string | null;
}

const SELECT_PROPOSAL = `SELECT p.*, w.profile AS ws_profile FROM proposals p LEFT JOIN workspaces w ON w.id = p.workspace_id`;

export function parseProfile(json: string | null | undefined): BusinessProfile {
  let v: Partial<BusinessProfile> = {};
  try {
    v = JSON.parse(json || "{}") ?? {};
  } catch {
    /* keep the empty profile */
  }
  return {
    businessName: v.businessName ?? "",
    tagline: v.tagline ?? "",
    email: v.email ?? "",
    website: v.website ?? "",
    logo: v.logo ?? "",
    services: Array.isArray(v.services) ? v.services : [],
    pricingNotes: v.pricingNotes ?? "",
  };
}


function trackingOf(r: Row) {
  const status = (STATUSES as readonly string[]).includes(r.status) ? (r.status as ProposalStatus) : "draft";
  return {
    ...EMPTY_TRACKING,
    status,
    sentAt: r.sent_at ?? null,
    viewedAt: r.viewed_at ?? null,
    viewCount: r.view_count ?? 0,
    acceptedAt: r.accepted_at ?? null,
    acceptedName: r.accepted_name ?? null,
    changesAt: r.changes_at ?? null,
    emailedAt: r.emailed_at ?? null,
    emailCount: r.email_count ?? 0,
  };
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
      clientEmail: r.client_email ?? "",
      companyName: r.company_name,
      industry: r.industry,
      budget: r.budget,
      timeline: r.timeline,
      notes: r.notes,
    },
    sections: JSON.parse(r.sections) as Sections,
    insights,
    source: r.source,
    tracking: trackingOf(r),
    brand: r.workspace_id ? brandPreview(parseProfile(r.ws_profile)) : null,
    inWorkspace: Boolean(r.workspace_id),
    feedback: listFeedback(r.id),
  };
}

export function createProposal(
  input: IntakeInput,
  title: string,
  sections: Sections,
  source: ProposalSource,
  workspaceId: string | null = null,
): { id: string; editToken: string } {
  const id = makeId();
  const editToken = makeEditToken();
  const now = Date.now();
  db()
    .prepare(
      `INSERT INTO proposals (id, created_at, updated_at, title, client_name, client_email, company_name, industry, budget, timeline, notes, sections, source, edit_token, workspace_id)
       VALUES (@id, @now, @now, @title, @clientName, @clientEmail, @companyName, @industry, @budget, @timeline, @notes, @sections, @source, @editToken, @workspaceId)`,
    )
    .run({ id, now, title, ...input, sections: JSON.stringify(sections), source, editToken, workspaceId });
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
  const row = db().prepare(`${SELECT_PROPOSAL} WHERE p.id = ?`).get(id) as Row | undefined;
  return row ? toProposal(row) : null;
}

/** The profile of the workspace a proposal belongs to, for the AI prompts. */
export function profileForProposal(id: string): BusinessProfile | null {
  const row = db()
    .prepare("SELECT w.profile FROM proposals p JOIN workspaces w ON w.id = p.workspace_id WHERE p.id = ?")
    .get(id) as { profile: string } | undefined;
  return row ? parseProfile(row.profile) : null;
}

/** The workspace a proposal belongs to (its id and profile), or null. */
export function workspaceOfProposal(id: string): { id: string; profile: BusinessProfile } | null {
  const row = db()
    .prepare("SELECT w.id, w.profile FROM proposals p JOIN workspaces w ON w.id = p.workspace_id WHERE p.id = ?")
    .get(id) as { id: string; profile: string } | undefined;
  return row ? { id: row.id, profile: parseProfile(row.profile) } : null;
}

/** The owner's edit token, for the link in the owner's own alert email. Server only. */
export function editTokenFor(id: string): string | null {
  const row = db().prepare("SELECT edit_token FROM proposals WHERE id = ?").get(id) as { edit_token: string | null } | undefined;
  return row?.edit_token ?? null;
}

// ---------- client tracking ----------

/** The owner copied the client link: Draft becomes Sent. */
export function markSent(id: string): void {
  db()
    .prepare("UPDATE proposals SET status = 'sent', sent_at = COALESCE(sent_at, ?) WHERE id = ? AND status = 'draft'")
    .run(Date.now(), id);
}

/** Someone other than the owner opened the client link. */
export function markViewed(id: string): void {
  db()
    .prepare(
      `UPDATE proposals SET viewed_at = COALESCE(viewed_at, ?), view_count = view_count + 1,
         status = CASE WHEN status IN ('draft', 'sent') THEN 'viewed' ELSE status END
       WHERE id = ?`,
    )
    .run(Date.now(), id);
}

/** The client asked for changes: save what they wrote, and the proposal waits on the owner. */
export function addFeedback(id: string, message: string): Feedback {
  const now = Date.now();
  const conn = db();
  const r = conn.transaction(() => {
    const ins = conn.prepare("INSERT INTO feedback (proposal_id, created_at, message) VALUES (?, ?, ?)").run(id, now, message);
    conn
      .prepare(
        `UPDATE proposals SET status = CASE WHEN status = 'accepted' THEN status ELSE 'changes' END, changes_at = ?,
           viewed_at = COALESCE(viewed_at, ?) WHERE id = ?`,
      )
      .run(now, now, id);
    return ins;
  })();
  return { id: Number(r.lastInsertRowid), createdAt: now, message, reply: "", resolvedAt: null };
}

interface FeedbackRow {
  id: number;
  created_at: number;
  message: string;
  reply: string;
  resolved_at: number | null;
}

const toFeedback = (f: FeedbackRow): Feedback => ({
  id: f.id,
  createdAt: f.created_at,
  message: f.message,
  reply: f.reply,
  resolvedAt: f.resolved_at,
});

/** A proposal's change requests, newest first. */
export function listFeedback(id: string): Feedback[] {
  const rows = db()
    .prepare("SELECT id, created_at, message, reply, resolved_at FROM feedback WHERE proposal_id = ? ORDER BY id DESC LIMIT 20")
    .all(id) as FeedbackRow[];
  return rows.map(toFeedback);
}

/** One change request, only if it belongs to this proposal. */
export function getFeedback(id: string, feedbackId: number): Feedback | null {
  const row = db()
    .prepare("SELECT id, created_at, message, reply, resolved_at FROM feedback WHERE id = ? AND proposal_id = ?")
    .get(feedbackId, id) as FeedbackRow | undefined;
  return row ? toFeedback(row) : null;
}

/** Save the owner's reply draft to a change request. */
export function saveFeedbackReply(id: string, feedbackId: number, reply: string): boolean {
  return db().prepare("UPDATE feedback SET reply = ? WHERE id = ? AND proposal_id = ?").run(reply, feedbackId, id).changes > 0;
}

/** Change requests sent for one proposal since a time (to stop a client link being used to flood the owner). */
export function countFeedbackSince(id: string, sinceMs: number): number {
  return (db().prepare("SELECT COUNT(*) AS n FROM feedback WHERE proposal_id = ? AND created_at > ?").get(id, sinceMs) as { n: number }).n;
}

/** The owner can correct the client's email before sending. */
export function setClientEmail(id: string, email: string): void {
  db().prepare("UPDATE proposals SET client_email = ? WHERE id = ?").run(email, id);
}

/**
 * The proposal was emailed to the client: it's Sent and waiting on them again, and any open
 * change requests are answered. An accepted proposal stays accepted.
 */
export function markEmailed(id: string): void {
  const now = Date.now();
  const conn = db();
  conn.transaction(() => {
    conn
      .prepare(
        `UPDATE proposals SET status = CASE WHEN status = 'accepted' THEN status ELSE 'sent' END,
           sent_at = COALESCE(sent_at, ?), emailed_at = ?, email_count = email_count + 1 WHERE id = ?`,
      )
      .run(now, now, id);
    conn.prepare("UPDATE feedback SET resolved_at = ? WHERE proposal_id = ? AND resolved_at IS NULL").run(now, id);
  })();
}

// ---------- email log (for caps) ----------

export type EmailKind = "proposal" | "alert";

export function recordEmail(e: { kind: EmailKind; proposalId: string; workspaceId: string | null; visitor: string; ok: boolean }): void {
  db()
    .prepare("INSERT INTO emails (created_at, kind, proposal_id, workspace_id, visitor, ok) VALUES (?, ?, ?, ?, ?, ?)")
    .run(Date.now(), e.kind, e.proposalId, e.workspaceId, e.visitor, e.ok ? 1 : 0);
}

/** Emails tried since a time, by one of: the whole site, a workspace, a proposal (of a kind), or a visitor. */
export function countEmailsSince(
  sinceMs: number,
  by: { workspaceId?: string; proposalId?: string; kind?: EmailKind; visitor?: string } = {},
): number {
  const where = ["created_at > ?"];
  const args: (string | number)[] = [sinceMs];
  const filters: [column: string, value: string | undefined][] = [
    ["workspace_id", by.workspaceId],
    ["proposal_id", by.proposalId],
    ["kind", by.kind],
    ["visitor", by.visitor],
  ];
  for (const [column, value] of filters) {
    if (!value) continue;
    where.push(`${column} = ?`);
    args.push(value);
  }
  return (db().prepare(`SELECT COUNT(*) AS n FROM emails WHERE ${where.join(" AND ")}`).get(...args) as { n: number }).n;
}

/** The client accepted. Only the first acceptance counts. Returns false if it was already accepted. */
export function acceptProposal(id: string, name: string): boolean {
  const now = Date.now();
  const r = db()
    .prepare(
      `UPDATE proposals SET status = 'accepted', accepted_at = ?, accepted_name = ?, viewed_at = COALESCE(viewed_at, ?)
       WHERE id = ? AND accepted_at IS NULL`,
    )
    .run(now, name, now, id);
  return r.changes > 0;
}

/** The owner set the proposal back to a draft (for example after a test run). */
export function resetTracking(id: string): void {
  db()
    .prepare(
      `UPDATE proposals SET status = 'draft', sent_at = NULL, viewed_at = NULL, view_count = 0, accepted_at = NULL, accepted_name = NULL,
         changes_at = NULL WHERE id = ?`,
    )
    .run(id);
}

// ---------- workspaces ----------

export interface WorkspaceRecord {
  id: string;
  token: string;
  createdAt: number;
  profile: BusinessProfile;
}

export function createWorkspace(): WorkspaceRecord {
  const now = Date.now();
  const ws = { id: makeId(), token: makeEditToken(), createdAt: now, profile: parseProfile("{}") };
  db()
    .prepare("INSERT INTO workspaces (id, token, created_at, updated_at, profile) VALUES (?, ?, ?, ?, '{}')")
    .run(ws.id, ws.token, now, now);
  return ws;
}

/** The workspace a secret link token opens, or null. */
export function workspaceByToken(token: string | null | undefined): WorkspaceRecord | null {
  if (!token || !/^[a-z0-9]{20,32}$/.test(token)) return null;
  const row = db().prepare("SELECT id, token, created_at, profile FROM workspaces WHERE token = ?").get(token) as
    | { id: string; token: string; created_at: number; profile: string }
    | undefined;
  if (!row) return null;
  // The lookup is by a unique index; compare again in constant time for good measure.
  const a = Buffer.from(row.token);
  const b = Buffer.from(token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { id: row.id, token: row.token, createdAt: row.created_at, profile: parseProfile(row.profile) };
}

export function saveProfile(workspaceId: string, profile: BusinessProfile): void {
  db().prepare("UPDATE workspaces SET profile = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(profile), Date.now(), workspaceId);
}

/** Put a proposal in a workspace. The caller has already checked the proposal's edit token. */
export function claimProposal(id: string, workspaceId: string): void {
  db().prepare("UPDATE proposals SET workspace_id = ? WHERE id = ?").run(workspaceId, id);
}

/** Every proposal in a workspace, most recent activity first. */
export function listProposals(workspaceId: string): ProposalSummary[] {
  const rows = db()
    .prepare(
      `SELECT * FROM proposals WHERE workspace_id = ?
       ORDER BY MAX(updated_at, COALESCE(sent_at, 0), COALESCE(viewed_at, 0), COALESCE(accepted_at, 0)) DESC LIMIT 500`,
    )
    .all(workspaceId) as Row[];
  return rows.map((r) => {
    const sections = JSON.parse(r.sections) as Sections;
    return {
      id: r.id,
      editToken: r.edit_token ?? "",
      title: r.title,
      clientName: r.client_name,
      clientEmail: r.client_email ?? "",
      companyName: r.company_name,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      score: r.score,
      value: proposalValue(sections.pricing ?? "", r.budget),
      tracking: trackingOf(r),
    };
  });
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

/** AI calls, plus "workspace" (making a workspace), which has its own limit and doesn't use the AI. */
export type GenerationKind = "proposal" | "score" | "fix" | "rewrite" | "reply" | "workspace" | "feedback";

export function countForVisitorSince(visitor: string, sinceMs: number, kinds: readonly GenerationKind[]): number {
  const marks = kinds.map(() => "?").join(", ");
  const r = db()
    .prepare(`SELECT COUNT(*) AS n FROM generations WHERE visitor = ? AND created_at > ? AND kind IN (${marks})`)
    .get(visitor, sinceMs, ...kinds) as { n: number };
  return r.n;
}

/** AI calls across the whole site since a time. Other actions (like making a workspace) don't count. */
export function countAllSince(sinceMs: number): number {
  const r = db()
    .prepare(`SELECT COUNT(*) AS n FROM generations WHERE created_at > ? AND kind IN ('proposal', 'score', 'fix', 'rewrite', 'reply')`)
    .get(sinceMs) as { n: number };
  return r.n;
}

export function recordGeneration(visitor: string, kind: GenerationKind): void {
  db().prepare("INSERT INTO generations (visitor, kind, created_at) VALUES (?, ?, ?)").run(visitor, kind, Date.now());
}
