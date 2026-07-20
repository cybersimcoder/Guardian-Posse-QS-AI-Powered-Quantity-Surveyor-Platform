// Kojie Talent Scout — Recruiting Domain Ontology
//
// Single source of truth for the typed domain model that the recruiting
// workspace, the public job board, and the AI scout share. Every
// discipline, role family, skill, pipeline stage, and board source
// referenced by more than one page lives here. Pages import from this
// module via "@/ontology"; they do NOT redeclare these constants
// locally.
//
// Conventions
// -----------
// - `id` is the canonical kebab/snake string used as a bridge key in
//   URLs, querystring filters, and database rows. NEVER rename an id
//   once it has shipped — pipeline rows, sourced contacts, and the
//   /jobs?discipline=… sitemap URLs all depend on the string being
//   stable. Add a new id and migrate; don't rename.
// - Pipeline `Stage.id` MUST match the string literals in
//   `pages/app/Pipeline.tsx` (`STAGES = [...]`). Source `BoardSource.id`
//   MUST match the union in `pages/Jobs.tsx` (`type Source = …`). The
//   ontology is the *declaration*; those pages remain the runtime
//   consumers. Adding a stage/source here without wiring the page is
//   harmless; renaming one would corrupt every saved pipeline row.
// - Every field that isn't part of the bridge key is optional or
//   purely descriptive. Helper lookups return `undefined` when the id
//   is unknown — callers handle that explicitly (no silent fallbacks).

/** Engineering / professional domain a recruiter is hiring inside. */
export type DisciplineId =
  | "nuclear-dd"
  | "reactor-engineering"
  | "instrumentation-controls"
  | "radiation-protection"
  | "ics-cybersecurity"
  | "project-controls"
  | "embedded-rtos"
  | "satellite-leo";

/** Coarse role family within a discipline (Engineer, Technician, Scientist, …). */
export type RoleClass = "engineer" | "technician" | "scientist" | "manager" | "specialist" | "executive";

/** Pipeline stage id — MUST match `STAGES` in pages/app/Pipeline.tsx. */
export type StageId =
  | "new"
  | "contacted"
  | "replied"
  | "qualified"
  | "interview"
  | "offer"
  | "hired"
  | "rejected";

/** Public board provider id — MUST match `type Source` in pages/Jobs.tsx. */
export type BoardSourceId =
  | "greenhouse"
  | "lever"
  | "workable"
  | "smartrecruiters"
  | "ashby"
  | "workday"
  | "bamboohr"
  | "usajobs"
  | "google_jobs"
  | "jooble"
  | "adzuna";

// ────────────────────────────────────────────────────────────────────
//  Records
// ────────────────────────────────────────────────────────────────────

export interface Discipline {
  id: DisciplineId;
  /** Short label for chips, filters, sitemap titles. */
  label: string;
  /** One-sentence positioning copy — used in JSON-LD `description`. */
  blurb: string;
  /** ONet/BLS occupation category alignment, when one exists. Used as
   *  the `occupationalCategory` on JobPosting schema. May be a CIP/SOC
   *  code or a human label per Google's job posting guidance. */
  occupationalCategory?: string;
  /** Representative keywords for SEO meta + llms.txt — small, hand-curated. */
  keywords: string[];
}

export interface RoleFamily {
  id: string;
  label: string;
  disciplineId: DisciplineId;
  class: RoleClass;
  /** Skill ids that are typical (NOT mandatory) for this role family. */
  typicalSkillIds: string[];
  /** Common job title aliases that map to this family. */
  aliases?: string[];
}

export interface Skill {
  id: string;
  label: string;
  /** Disciplines where this skill is relevant. Many skills span more
   *  than one (e.g. "10 CFR 20" → both nuclear-dd and radiation-protection). */
  disciplineIds: DisciplineId[];
  /** Free-text. Cite the standard / regulation / vendor doc when applicable. */
  reference?: string;
}

export interface Stage {
  id: StageId;
  label: string;
  /** Stable display order — Pipeline.tsx renders left-to-right by this. */
  order: number;
  /** "active" stages count in pipeline conversion math; "terminal" don't. */
  kind: "active" | "terminal";
  /** Tailwind color token for chip backgrounds — purely cosmetic. */
  accent: "slate" | "sky" | "violet" | "amber" | "indigo" | "emerald" | "lime" | "rose";
}

export interface BoardSource {
  id: BoardSourceId;
  label: string;
  /** Public hostname for the board. Used for crawl-friendly external links. */
  host?: string;
  /** Whether public read access is implemented in the api-server. The Jobs
   *  page hides unimplemented sources from the dropdown; keeping the flag
   *  in the ontology makes it discoverable from the marketing copy too. */
  publicReadImplemented: boolean;
  /** Government-operated sources get a different SEO treatment — declared
   *  here so JSON-LD / llms.txt can mention "USAJOBS federal listings"
   *  without hardcoding the string in three pages. */
  governmental?: boolean;
}
