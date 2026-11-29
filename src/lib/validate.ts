import {
  type FixKind,
  type Insights,
  type IntakeInput,
  type Objection,
  type Sections,
  LIMITS,
  REWRITE_STYLES,
  type RewriteStyle,
  SECTION_KEYS,
  type SectionKey,
} from "./types";

function isSectionKey(v: unknown): v is SectionKey {
  return typeof v === "string" && (SECTION_KEYS as readonly string[]).includes(v);
}

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Clean up and check the intake form. Returns an error message or the cleaned input. */
export function parseIntake(body: unknown): { ok: true; input: IntakeInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const rawNotes = typeof b.notes === "string" ? b.notes.trim() : "";
  if (rawNotes.length > LIMITS.notesMax) {
    return { ok: false, error: `Discovery notes are limited to ${LIMITS.notesMax.toLocaleString()} characters.` };
  }
  const input: IntakeInput = {
    clientName: str(b.clientName, LIMITS.fieldMax),
    companyName: str(b.companyName, LIMITS.fieldMax),
    industry: str(b.industry, LIMITS.fieldMax),
    budget: str(b.budget, LIMITS.fieldMax),
    timeline: str(b.timeline, LIMITS.fieldMax),
    notes: rawNotes,
  };
  if (!input.clientName && !input.companyName) {
    return { ok: false, error: "Add a client name or a company name." };
  }
  if (input.notes.length < LIMITS.notesMin) {
    return { ok: false, error: "Add a few more details to the discovery notes so Maddux has something to work with." };
  }
  return { ok: true, input };
}

/** Check a parsed proposal from the model. Every section must be a non-empty string. */
export function parseSections(value: unknown): { title: string; sections: Sections } | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const sections = {} as Sections;
  for (const key of SECTION_KEYS) {
    const s = v[key];
    if (typeof s !== "string" || s.trim().length < 10) return null;
    sections[key] = s.trim();
  }
  const title = typeof v.title === "string" && v.title.trim() ? v.title.trim().slice(0, LIMITS.titleMax) : "Project Proposal";
  return { title, sections };
}

function strList(v: unknown, max = 6): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim()).slice(0, max);
}

/** Check parsed insights from the model. */
export function parseInsights(value: unknown): Insights | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const rawScore = typeof v.score === "number" ? v.score : Number(v.score);
  if (!Number.isFinite(rawScore)) return null;
  const objections: Objection[] = Array.isArray(v.objections)
    ? v.objections
        .map((o) => {
          const x = (o ?? {}) as Record<string, unknown>;
          return {
            objection: typeof x.objection === "string" ? x.objection.trim() : "",
            explanation: typeof x.explanation === "string" ? x.explanation.trim() : "",
            response: typeof x.response === "string" ? x.response.trim() : "",
          };
        })
        .filter((o) => o.objection && o.response)
        .slice(0, 3)
    : [];
  const insights: Insights = {
    score: Math.max(0, Math.min(100, Math.round(rawScore))),
    strengths: strList(v.strengths),
    weaknesses: strList(v.weaknesses),
    recommendations: strList(v.recommendations),
    objections,
  };
  if (!insights.strengths.length && !insights.weaknesses.length && !objections.length) return null;
  return insights;
}

/** Validate a PATCH body for saving edits. */
export function parseEdits(body: unknown): { title?: string; sections: Partial<Sections> } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const out: { title?: string; sections: Partial<Sections> } = { sections: {} };
  if (typeof b.title === "string") out.title = b.title.slice(0, LIMITS.titleMax);
  if (b.sections && typeof b.sections === "object") {
    for (const [k, val] of Object.entries(b.sections as Record<string, unknown>)) {
      if (!(SECTION_KEYS as readonly string[]).includes(k)) return null;
      if (typeof val !== "string" || val.length > LIMITS.sectionMax) return null;
      out.sections[k as keyof Sections] = val;
    }
  }
  if (out.title === undefined && Object.keys(out.sections).length === 0) return null;
  return out;
}

/** Validate a "Fix it" request: which list, and which item in it. */
export function parseFixRequest(body: unknown): { kind: FixKind; index: number } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const kind = b.kind;
  if (kind !== "weakness" && kind !== "recommendation" && kind !== "objection") return null;
  if (typeof b.index !== "number" || !Number.isInteger(b.index) || b.index < 0 || b.index > 10) return null;
  return { kind, index: b.index };
}

/** The text of the insight a fix points at, read from the saved insights rather than trusted from the browser. */
export function issueText(insights: Insights, kind: FixKind, index: number): string | null {
  if (kind === "objection") {
    const o = insights.objections[index];
    return o ? o.objection : null;
  }
  const list = kind === "weakness" ? insights.weaknesses : insights.recommendations;
  return list[index] ?? null;
}

/** For objections, give the model the reason too, so the fix targets the real worry. */
export function issueDetail(insights: Insights, kind: FixKind, index: number): string | null {
  const text = issueText(insights, kind, index);
  if (!text) return null;
  if (kind !== "objection") return text;
  const o = insights.objections[index];
  return o.explanation ? `"${text}" (why they'd raise it: ${o.explanation})` : `"${text}"`;
}

/** Check the model's fix: 1 to 3 known sections, each with real text. */
export function parseFix(value: unknown): { summary: string; sections: Partial<Sections> } | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.changes)) return null;
  const sections: Partial<Sections> = {};
  for (const c of v.changes) {
    const x = (c ?? {}) as Record<string, unknown>;
    if (!isSectionKey(x.section) || typeof x.content !== "string") continue;
    const content = x.content.trim();
    if (content.length < 10 || content.length > LIMITS.sectionMax) continue;
    sections[x.section] = content;
    if (Object.keys(sections).length === 3) break;
  }
  if (!Object.keys(sections).length) return null;
  const summary = typeof v.summary === "string" && v.summary.trim() ? v.summary.trim().slice(0, 300) : "Updated the proposal.";
  return { summary, sections };
}

/** Validate a rewrite request: a section, a style, and the owner's instruction for "custom". */
export function parseRewriteRequest(body: unknown): { section: SectionKey; style: RewriteStyle; instruction: string } | { error: string } {
  if (!body || typeof body !== "object") return { error: "Invalid request." };
  const b = body as Record<string, unknown>;
  if (!isSectionKey(b.section)) return { error: "Unknown section." };
  const style = b.style;
  if (style === "custom") {
    const instruction = typeof b.instruction === "string" ? b.instruction.trim() : "";
    if (instruction.length < 3) return { error: "Say how you'd like it rewritten." };
    if (instruction.length > LIMITS.instructionMax) {
      return { error: `Keep the instruction under ${LIMITS.instructionMax} characters.` };
    }
    return { section: b.section, style, instruction };
  }
  if (typeof style !== "string" || !(style in REWRITE_STYLES)) return { error: "Unknown rewrite style." };
  return { section: b.section, style: style as RewriteStyle, instruction: "" };
}

/** Check a rewritten section from the model. */
export function parseRewrite(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const c = (value as Record<string, unknown>).content;
  if (typeof c !== "string") return null;
  const content = c.trim();
  return content.length >= 10 && content.length <= LIMITS.sectionMax ? content : null;
}
