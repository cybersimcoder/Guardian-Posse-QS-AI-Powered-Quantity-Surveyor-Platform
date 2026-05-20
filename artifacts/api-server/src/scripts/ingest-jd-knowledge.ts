/**
 * One-shot ingestion: parse the attached DOE-decommissioning JD rate-schedule
 * xlsx and insert one knowledge_bank row per unique job title with category
 * "Recruiter JDs", so the recruiter draft composer can pull JD-derived
 * context into outreach prompts (RAG-lite).
 *
 * Run:  pnpm --filter @workspace/api-server exec tsx src/scripts/ingest-jd-knowledge.ts
 *
 * Idempotent: deletes prior rows with category "Recruiter JDs" before
 * inserting, so re-running gives a clean replacement.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as XLSX from "xlsx";
import { db, knowledgeBankTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const XLSX_PATH = path.resolve(
  process.cwd(),
  "../../attached_assets/LANL_Positions_1779296094371.xlsx",
);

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

async function main() {
  console.log(`[ingest-jd] reading ${XLSX_PATH}`);
  if (!fs.existsSync(XLSX_PATH)) {
    console.error(`[ingest-jd] FATAL: file not found`);
    process.exit(1);
  }
  const wb = XLSX.read(fs.readFileSync(XLSX_PATH), { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  console.log(`[ingest-jd] raw rows: ${rows.length}`);

  // Group descriptions by title — most rows have a title but no description
  // (rate-schedule layout), a few rows have the actual JD text. We keep the
  // longest non-empty description per title.
  const byTitle = new Map<string, string>();
  for (const r of rows) {
    const title = String(r[TITLE_KEY] ?? "").trim();
    if (!title || isSkippable(title)) continue;
    const desc = String(r[DESC_KEY] ?? "").trim();
    // Keep the longest non-empty description per title. Always insert on
    // first sight (even with empty desc) so titles without any description
    // still land — the title itself is useful RAG signal.
    if (!byTitle.has(title) || desc.length > (byTitle.get(title) ?? "").length) {
      byTitle.set(title, desc);
    }
  }
  console.log(`[ingest-jd] unique JD titles: ${byTitle.size}`);

  // Wipe prior recruiter JD rows so this script is a clean replacement and
  // we never accumulate duplicates across reruns.
  const deleted = await db
    .delete(knowledgeBankTable)
    .where(eq(knowledgeBankTable.documentCategory, "Recruiter JDs"))
    .returning({ id: knowledgeBankTable.id });
  console.log(`[ingest-jd] cleared ${deleted.length} prior Recruiter JD rows`);

  let inserted = 0;
  for (const [title, desc] of byTitle) {
    const id = `jd-${crypto.createHash("sha1").update(title).digest("hex").slice(0, 16)}`;
    // extracted_text is what RAG retrieval reads. Title is the most useful
    // signal (it's the role grade) so we put it first; description follows
    // when present.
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
  console.log(`[ingest-jd] inserted ${inserted} JD rows`);
  console.log(`[ingest-jd] done`);
  process.exit(0);
}

main().catch((err) => {
  console.error(`[ingest-jd] FATAL`, err);
  process.exit(1);
});
