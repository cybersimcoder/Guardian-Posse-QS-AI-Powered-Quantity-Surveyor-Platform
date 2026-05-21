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
import * as XLSX from "xlsx";
import { db, knowledgeBankTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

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

// Expected minimum row count for a successful ingest of the bundled
// rate-schedule (currently 553 unique titles). If the table has fewer than
// this — e.g. a prior partial/interrupted ingest — we reingest rather than
// locking in incomplete data forever.
const EXPECTED_MIN_ROWS = 500;

const TITLE_KEY = "T";
const DESC_KEY = "Exhibit A-1 Rate Schedule 3/9/21";

// Skip rate-schedule meta / header rows that aren't actual JDs.
const SKIP_TITLES = new Set([
  "Title (LANL)",
  "Title",
]);
const SKIP_PATTERNS: RegExp[] = [
  /^title$/i,
  /^labor\s+(category|categories)/i,
  /^total$/i,
  /^subtotal$/i,
  /^enter/i,
];

function isSkippable(title: string): boolean {
  if (SKIP_TITLES.has(title)) return true;
  for (const re of SKIP_PATTERNS) if (re.test(title)) return true;
  return false;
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

  const wb = XLSX.read(fs.readFileSync(xlsxPath), { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

  const byTitle = new Map<string, string>();
  for (const r of rows) {
    const title = String(r[TITLE_KEY] ?? "").trim();
    if (!title || isSkippable(title)) continue;
    const desc = String(r[DESC_KEY] ?? "").trim();
    if (!byTitle.has(title) || desc.length > (byTitle.get(title) ?? "").length) {
      byTitle.set(title, desc);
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
