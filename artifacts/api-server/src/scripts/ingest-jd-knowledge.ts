/**
 * JD knowledge ingestion: parse the attached DOE-decommissioning JD rate-schedule
 * xlsx and insert one knowledge_bank row per unique job title with category
 * "Recruiter JDs", so the recruiter draft composer can pull JD-derived
 * context into outreach prompts (RAG-lite).
 *
 * Run standalone:
 *   pnpm --filter @workspace/api-server exec tsx src/scripts/ingest-jd-knowledge.ts
 *
 * Called automatically at boot from index.ts (only when the table is empty
 * AND the xlsx is bundled with the deploy) so production self-seeds.
 *
 * Idempotent: deletes prior rows with category "Recruiter JDs" before
 * inserting, so re-running gives a clean replacement.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";
import { db, knowledgeBankTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { loadSpreadsheet, worksheetToRows } from "../lib/spreadsheet.js";

// Resolve the xlsx relative to this module so it works regardless of cwd
// (api-server may be launched with cwd=repo-root in prod, cwd=package-dir
// in dev). We probe a few candidate locations because the file ships under
// `attached_assets/` at the repo root.
const XLSX_FILENAME = "LANL_Positions_1779296094371.xlsx";
const MODULE_DIR = path.dirname(url.fileURLToPath(import.meta.url));
const XLSX_CANDIDATES = [
  // src/scripts -> ../../../../attached_assets (api-server -> artifacts -> repo root)
  path.resolve(MODULE_DIR, "../../../../attached_assets", XLSX_FILENAME),
  // dist/scripts after build (same structure)
  path.resolve(MODULE_DIR, "../../../../../attached_assets", XLSX_FILENAME),
  // cwd-relative fallbacks
  path.resolve(process.cwd(), "attached_assets", XLSX_FILENAME),
  path.resolve(process.cwd(), "../../attached_assets", XLSX_FILENAME),
];

function findXlsx(): string | null {
  for (const p of XLSX_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

// Health gate: a successful ingest of the bundled LANL rate schedule
// currently yields ~706 unique titles (553 priced + 153 non-priced).
// Keep this threshold above the old broken-extractor result (553) so a
// future regression that re-introduces Zone-B mislabelling can't slip
// past this guard silently. If the table has fewer rows than this — e.g.
// a prior partial/interrupted ingest — we reingest rather than locking
// in incomplete data forever.
const EXPECTED_MIN_ROWS = 650;

// The LANL Positions xlsx has two layout zones we must handle:
//
//   Zone A — priced positions (rows ~3..N): col 1 is the role title
//     (e.g. "Access Control Escort 1"), col 2 is the full description,
//     col 5 is the SCA service type label, and cols 15..20 hold the
//     hourly rates by contract year.
//
//   Zone B — non-priced descriptive positions (later rows): col 0
//     holds the role title (e.g. "Accountant 4") and col 1 holds the
//     description (often beginning with "Summary\n…"). No rates.
//
// Col 0 in priced rows is sometimes overlaid with instruction text
// ("In the cell below, state, Yes or No…") or bare "Yes"/"No" answers,
// so we cannot blindly prefer col 0. The picker below promotes col 0
// only when it looks like a real short role title and col 1 looks
// like a long description block.
const TITLE_COL = 1;       // Zone A title column ("Title (LANL)")
const DESC_COL  = 2;       // Zone A description column
const ALT_TITLE_COL = 0;   // Zone B title column (data only)
const ALT_DESC_COL  = 1;   // Zone B description column

// Skip rate-schedule meta / header rows that aren't actual JDs.
const SKIP_TITLES = new Set([
  "Title (LANL)",
  "Title",
  "Description (LANL)",
]);
const SKIP_PATTERNS: RegExp[] = [
  /^title$/i,
  /^labor\s+(category|categories)/i,
  /^total$/i,
  /^subtotal$/i,
  /^enter/i,
  /^offerors\s+may/i,
  /^in\s+the\s+cell/i,
  /^instructions/i,
];

function isSkippable(title: string): boolean {
  if (SKIP_TITLES.has(title)) return true;
  for (const re of SKIP_PATTERNS) if (re.test(title)) return true;
  return false;
}

// A "real" role title is short, non-empty, not bare Yes/No, not a
// single sentinel character (the workbook's row-0 header literally
// has "T" in the title column), and not boilerplate. Anything longer
// than 120 chars is almost certainly a description block bleeding
// into the title column.
function looksLikeTitle(s: string): boolean {
  if (!s) return false;
  if (s.length < 3) return false;
  if (isSkippable(s)) return false;
  if (/^(yes|no)$/i.test(s)) return false;
  if (s.length > 120) return false;
  return true;
}

// Strip the "Summary\n" / "Summary\r\n" header artifact that LANL
// pasted into many descriptions, but leave legitimate role words like
// "Summary Analyst" alone (those never end with a newline).
function cleanDescription(s: string): string {
  return s.replace(/^summary\s*\r?\n+/i, "").trim();
}

/**
 * Pick (title, description) from a raw row, deciding which layout
 * zone it belongs to. Returns null when the row is a group header or
 * an instruction row that should be skipped entirely.
 */
function pickTitleAndDesc(
  row: unknown[],
): { title: string; description: string } | null {
  const c0 = String(row[ALT_TITLE_COL] ?? "").trim();
  const c1 = String(row[TITLE_COL] ?? "").trim();
  const c2 = String(row[DESC_COL] ?? "").trim();
  const altDesc = String(row[ALT_DESC_COL] ?? "").trim();

  // Zone A: Title is in col 1 with a real description in col 2.
  // Prefer this whenever the col-2 description is present, because
  // priced rows always populate col 2 and their col 0 is junk.
  if (looksLikeTitle(c1) && c2.length > 0) {
    return { title: c1, description: cleanDescription(c2) };
  }

  // Zone B: title in col 0, description (often "Summary\n…") in col 1.
  // We require c0 to be a believable title and c1 to be substantive
  // (>20 chars) to avoid promoting noisy or header-only rows.
  if (looksLikeTitle(c0) && altDesc.length > 20 && !looksLikeTitle(altDesc)) {
    return { title: c0, description: cleanDescription(altDesc) };
  }

  // Zone A fallback: a priced row where col 2 is empty but col 1 has
  // a clean title (rare; keep the title even without a description).
  if (looksLikeTitle(c1) && !c2 && !altDesc) {
    return { title: c1, description: "" };
  }

  // Zone B fallback: title-only row in col 0 with no description.
  if (looksLikeTitle(c0) && !altDesc) {
    return { title: c0, description: "" };
  }

  return null;
}

export interface IngestResult {
  status: "ingested" | "skipped-already-populated" | "skipped-no-file";
  inserted: number;
  existing: number;
}

/**
 * Importable entry point. Safe to call repeatedly; by default returns early
 * when there are already Recruiter JD rows in the bank. Pass { force: true }
 * to wipe and reingest (used by the standalone script invocation below).
 */
export async function ingestJdKnowledge(opts: { force?: boolean } = {}): Promise<IngestResult> {
  const force = opts.force === true;

  const [{ count: existingCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(knowledgeBankTable)
    .where(eq(knowledgeBankTable.documentCategory, "Recruiter JDs"));

  // Skip only when the dataset already meets the expected minimum size —
  // protects against a prior partial ingest locking in incomplete data.
  if (!force && existingCount >= EXPECTED_MIN_ROWS) {
    return { status: "skipped-already-populated", inserted: 0, existing: existingCount };
  }

  const xlsxPath = findXlsx();
  if (!xlsxPath) {
    // In a deployed image the xlsx may not be bundled. Don't crash — just
    // skip; the recruiter composer falls back gracefully when no JD snippets
    // are available.
    return { status: "skipped-no-file", inserted: 0, existing: existingCount };
  }

  const wb = await loadSpreadsheet(fs.readFileSync(xlsxPath));
  const sheet = wb.worksheets[0];
  if (!sheet) {
    return { status: "skipped-no-file", inserted: 0, existing: existingCount };
  }
  // Read as positional arrays so we can address the two layout zones
  // by column index (the workbook's first-row headers are noisy and
  // do not uniquely identify the title vs description columns).
  const rows = worksheetToRows(sheet);

  const byTitle = new Map<string, string>();
  for (const r of rows) {
    const picked = pickTitleAndDesc(r);
    if (!picked) continue;
    const { title, description } = picked;
    // Keep the longest description we've seen for any given title so
    // re-runs converge on the most informative copy.
    const prev = byTitle.get(title);
    if (prev === undefined || description.length > prev.length) {
      byTitle.set(title, description);
    }
  }

  // Wipe prior recruiter JD rows so this is a clean replacement and we never
  // accumulate duplicates across reruns.
  await db
    .delete(knowledgeBankTable)
    .where(eq(knowledgeBankTable.documentCategory, "Recruiter JDs"));

  let inserted = 0;
  for (const [title, desc] of byTitle) {
    const id = `jd-${crypto.createHash("sha1").update(title).digest("hex").slice(0, 16)}`;
    const extractedText = desc.length > 0
      ? `${title}\n\n${desc}`
      : title;
    await db.insert(knowledgeBankTable).values({
      id,
      filename: `JD: ${title}`,
      fileType: "text/x-jd-entry",
      sizeBytes: extractedText.length,
      pages: 1,
      documentCategory: "Recruiter JDs",
      summary: title,
      extractedText,
      keyFindings: [],
      context: null,
      sovereign144Hash: null,
      uploadedBy: "ingest-jd-knowledge",
    });
    inserted++;
  }
  return { status: "ingested", inserted, existing: existingCount };
}

// Standalone CLI entry — only runs when this file is executed directly,
// not when imported.
const isDirectRun = (() => {
  try {
    const argv1 = process.argv[1] ?? "";
    return argv1.endsWith("ingest-jd-knowledge.ts") || argv1.endsWith("ingest-jd-knowledge.js");
  } catch { return false; }
})();

if (isDirectRun) {
  const resolved = findXlsx();
  console.log(`[ingest-jd] reading ${resolved ?? "(no xlsx found in candidates: " + XLSX_CANDIDATES.join(", ") + ")"}`);
  ingestJdKnowledge({ force: true })
    .then((r) => {
      console.log(`[ingest-jd] ${r.status} — inserted=${r.inserted} priorExisting=${r.existing}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error(`[ingest-jd] FATAL`, err);
      process.exit(1);
    });
}
