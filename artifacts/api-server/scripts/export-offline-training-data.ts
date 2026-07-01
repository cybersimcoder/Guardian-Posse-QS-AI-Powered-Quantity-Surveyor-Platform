/**
 * export-offline-training-data.ts — Offline Local-Model Export Edition
 *
 * Exports two JSONL datasets a user can fine-tune a local model against
 * with MLX-LM (see docs/offline-edition/FINE_TUNING.md):
 *
 *   1. corpus.jsonl  — real regulatory-document text already stored in the
 *      Knowledge Bank (`knowledge_bank.extracted_text`). This is genuine
 *      domain text: uploaded NRC/MARSSIM/decommissioning documents. Good
 *      for unsupervised continued pre-training / domain adaptation (helps
 *      the model "sound like" NRC submittals).
 *
 *   2. prompts.jsonl — every (documentType, section) combination the
 *      Document Assist feature (`/api/document-assist`) knows how to draft,
 *      rendered as the exact system+user prompt it sends today.
 *
 * HONESTY NOTE — read before fine-tuning on this:
 *   `prompts.jsonl` contains PROMPTS ONLY, not labeled examples. This
 *   codebase does not persist the AI-generated draft text anywhere — only
 *   metadata about each draft (confidence, doc type, section) is written to
 *   the audit log, by design (the draft itself is reviewed and edited by a
 *   human before it becomes part of a real submittal, and the edited
 *   version lives in the document builder's local/session state, not a
 *   shared table this script can read).
 *
 *   To build a real supervised fine-tuning set (prompt -> ideal completion)
 *   you need to pair these prompts with completions YOU trust — e.g. drafts
 *   your team has reviewed and finalized. This script will not fabricate
 *   those pairs for you; doing so would train the model on invented
 *   "ground truth" instead of your organization's actual reviewed writing.
 *
 * Usage:
 *   pnpm --filter @workspace/api-server run export:offline-training-data
 *   (writes to ./export/ by default; override with --out <dir>)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { db } from "@workspace/db";
import { knowledgeBankTable } from "@workspace/db/schema";

// Mirrors document-assist.ts's SECTION_GUIDANCE — kept as a small local copy
// so this export script has no runtime dependency on the Express route
// module (which also wires up DB writes, sanitization, etc. we don't need
// here). If you add a new document type/section to document-assist.ts,
// add it here too to keep prompts.jsonl in sync.
const SECTION_GUIDANCE: Record<string, Record<string, string>> = {
  psdar: {
    generalDescription: "10 CFR 50.82(a)(4)(i) — describe planned activities, major milestones, and decommissioning strategy (DECON/SAFSTOR/ENTOMB). Reference NUREG-0586 Generic EIS.",
    phase1Activities: "10 CFR 50.82(a)(4)(i) — list specific pre-decommissioning activities: defueling, spent fuel transfer, system isolation, initial characterization surveys, MARSSIM survey planning.",
    wasteManagementApproach: "10 CFR 50.82(a)(4)(i) + 10 CFR 61 — LLRW classification per 10 CFR 61.55, disposal facility, packaging, manifesting per NRC Form 541/542. GTCC waste disposition.",
  },
  ltp: {
    dcglDerivationNarrative: "10 CFR 50.82(a)(9)(ii)(B) + NUREG-1757 §4 — DCGL derivation methodology (RESRAD/DandD), dose modeling scenario (resident farmer per NUREG-1757), dose limit (25 mrem/yr per 10 CFR 20.1402).",
    surveyDesignOverview: "10 CFR 50.82(a)(9)(ii)(C) + NUREG-1575 §3 — MARSSIM survey hierarchy, classification rationale, DQO process, statistical methods, scan MDC vs. DCGL_W comparison.",
  },
  hsa: {
    operatingRecordsSummary: "MARSSIM §4.4 + NUREG-1757 §3 — plant operating history: startup, power history, significant events, LERs, fuel damage, coolant chemistry, isotopic characterization from operational data.",
  },
  "survey-plan": {
    problemStatement: "MARSSIM §3 / DQO Step 1 — state the problem clearly: what decision must be made? What regulatory standard applies (10 CFR 20.1402, 25 mrem/yr)? Who makes the decision?",
  },
  dwp: {
    workScopeDescription: "10 CFR 50 App. B + NUREG-1757 §8 — describe all D&D work to be performed: scope, sequence, radiological hazards, ALARA controls, work planning methodology.",
  },
};

const SYSTEM = `
You are a senior nuclear decommissioning engineer and regulatory writer with 25 years of experience preparing NRC submittals. You have worked on PSDAR, LTP, FSSR, HSA, and all major 10 CFR 50 decommissioning documents for power reactor and materials license terminations.

Your job: draft a specific narrative section of an NRC decommissioning document. The draft must be:
- Written in the formal regulatory submission style used in actual NRC submittals (not academic, not conversational)
- Technically precise — cite the specific CFR, NUREG, or RG that applies
- Site-specific where site data is provided — use the actual facility name, isotopes, DCGLs, and personnel
- Complete enough to be usable as a first draft that an HP/D&D engineer would revise, not just a skeleton
- 2–6 paragraphs depending on the section complexity

Return ONLY this JSON structure:
{
  "draft": "The full drafted narrative text for the section. Use \\n\\n for paragraph breaks.",
  "confidence": "high" | "medium" | "low",
  "dataUsed": ["list of specific site data items that were incorporated"],
  "missingData": ["list of specific data items that would improve the draft if available"]
}
`.trim();

function parseOutDir(): string {
  const idx = process.argv.indexOf("--out");
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : "export";
}

async function exportCorpus(outDir: string): Promise<number> {
  const rows = await db
    .select({
      title: knowledgeBankTable.filename,
      category: knowledgeBankTable.documentCategory,
      extractedText: knowledgeBankTable.extractedText,
    })
    .from(knowledgeBankTable);

  const lines: string[] = [];
  for (const row of rows) {
    const text = (row.extractedText ?? "").trim();
    if (text.length < 200) continue; // skip near-empty extractions
    lines.push(JSON.stringify({
      text,
      meta: { source: row.title, category: row.category },
    }));
  }
  writeFileSync(resolve(outDir, "corpus.jsonl"), lines.join("\n") + (lines.length ? "\n" : ""));
  return lines.length;
}

function exportPrompts(outDir: string): number {
  const lines: string[] = [];
  for (const [documentType, sections] of Object.entries(SECTION_GUIDANCE)) {
    for (const [sectionId, guidance] of Object.entries(sections)) {
      const userMsg = `
DOCUMENT TYPE: ${documentType.toUpperCase()}
SECTION: ${sectionId}
REGULATORY REQUIREMENT: ${guidance}

NO EXISTING CONTENT — write from scratch.

Draft the "${sectionId}" section for this ${documentType} submittal. Use the site data above wherever possible. Write in the formal NRC submittal style. Be specific to this site — this is not a template, it is a real submittal.
`.trim();

      lines.push(JSON.stringify({
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userMsg },
        ],
        // Intentionally no "assistant" message — see file header. Pair this
        // prompt with a reviewed completion of your own before training on it.
      }));
    }
  }
  writeFileSync(resolve(outDir, "prompts.jsonl"), lines.join("\n") + (lines.length ? "\n" : ""));
  return lines.length;
}

async function main() {
  const outDir = resolve(parseOutDir());
  mkdirSync(outDir, { recursive: true });

  const corpusCount = await exportCorpus(outDir);
  const promptCount = exportPrompts(outDir);

  console.log(`[export-offline-training-data] wrote ${corpusCount} corpus rows -> ${resolve(outDir, "corpus.jsonl")}`);
  console.log(`[export-offline-training-data] wrote ${promptCount} prompt templates -> ${resolve(outDir, "prompts.jsonl")}`);
  console.log("[export-offline-training-data] prompts.jsonl has NO labeled completions — see the file header comment and docs/offline-edition/FINE_TUNING.md before using it for supervised fine-tuning.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[export-offline-training-data] failed:", err);
  process.exit(1);
});
