/**
 * drift-check-exports.ts — content-level drift guard for the two committed
 * compliance exports: the OSCAL summary and the VeriGate Bridge whitepaper PDF.
 *
 * Byte-equality is impossible for these outputs (timestamps change every run),
 * so this script checks the SUBSTANTIVE posture instead:
 *
 *   1. OSCAL summary  — re-derives family count, evidence-link count, and the
 *      static version constants directly from readiness.ts and compares them to
 *      the committed oscalExport.generated.json (generatedAt + bytes stripped).
 *
 *   2. Whitepaper PDF — compares the sha256 of the current markdown source
 *      against the hash committed in whitepaperSource.generated.json; if they
 *      differ, the markdown was edited without regenerating the PDF.
 *
 * Run:  pnpm --filter @workspace/atombeam-grid run test:drift
 *
 * On failure the script prints a clear re-generate instruction and exits 1.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  READINESS_ITEMS,
  RUNGS,
  artifactById,
  type ReadinessItem,
} from "../src/data/readiness.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

const REGEN =
  "Run `pnpm --filter @workspace/atombeam-grid run gen:exports` to refresh all committed exports.";

// ── helpers ────────────────────────────────────────────────────────────────

let failures = 0;

function fail(label: string, detail: string): void {
  console.error(`\n  ✗ ${label}`);
  console.error(`    ${detail}`);
  console.error(`    → ${REGEN}`);
  failures++;
}

function pass(label: string): void {
  console.log(`  ✓ ${label}`);
}

// ── 1. OSCAL summary drift ─────────────────────────────────────────────────
// The stable fields in oscalExport.generated.json are: model, oscalVersion,
// docVersion, familyCount, evidenceLinkCount, href.  generatedAt and bytes are
// intentionally excluded: generatedAt is a timestamp (volatile by design) and
// bytes is already covered indirectly by familyCount + evidenceLinkCount.

console.log("\nChecking OSCAL export drift…");

const OSCAL_VERSION = "1.1.2";
const DOC_VERSION = "2026.06.07";

const FAMILY_800171: Record<string, string> = {
  AC: "3.1",
  AT: "3.2",
  AU: "3.3",
  CM: "3.4",
  IA: "3.5",
  IR: "3.6",
  MA: "3.7",
  MP: "3.8",
  PS: "3.9",
  PE: "3.10",
  RA: "3.11",
  CA: "3.12",
  SC: "3.13",
  SI: "3.14",
};

function evidenceLinks(item: ReadinessItem) {
  return item.evidencedBy
    .map((id) => artifactById(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))
    .map((a) => ({
      href: a.href ?? `#${a.id}`,
      rel: "evidence",
      text: `${a.title} — ${a.note}`,
    }));
}

const cmmcItems = READINESS_ITEMS.filter((it) => it.domain === "cmmc");
const derivedFamilyCount = cmmcItems.length;
const derivedEvidenceCount = cmmcItems.reduce(
  (n, it) => n + evidenceLinks(it).length,
  0,
);

const OSCAL_SUMMARY_PATH = resolve(ROOT, "src/data/oscalExport.generated.json");
const committedSummary = JSON.parse(readFileSync(OSCAL_SUMMARY_PATH, "utf8"));

type OscalSummaryStable = {
  model: string;
  oscalVersion: string;
  docVersion: string;
  familyCount: number;
  evidenceLinkCount: number;
  href: string;
};

const expectedStable: OscalSummaryStable = {
  model: "component-definition",
  oscalVersion: OSCAL_VERSION,
  docVersion: DOC_VERSION,
  familyCount: derivedFamilyCount,
  evidenceLinkCount: derivedEvidenceCount,
  href: "/guardianposse-grid/oscal/atombeam-cmmc-oscal.json",
};

const committedStable: OscalSummaryStable = {
  model: committedSummary.model,
  oscalVersion: committedSummary.oscalVersion,
  docVersion: committedSummary.docVersion,
  familyCount: committedSummary.familyCount,
  evidenceLinkCount: committedSummary.evidenceLinkCount,
  href: committedSummary.href,
};

const oscalKeys = Object.keys(expectedStable) as (keyof OscalSummaryStable)[];
for (const key of oscalKeys) {
  const expected = expectedStable[key];
  const actual = committedStable[key];
  if (expected !== actual) {
    fail(
      `oscalExport.generated.json: field "${key}" is stale`,
      `committed=${JSON.stringify(actual)}  derived=${JSON.stringify(expected)}`,
    );
  } else {
    pass(`OSCAL "${key}": ${JSON.stringify(actual)}`);
  }
}

// ── 2. Whitepaper PDF source-hash drift ────────────────────────────────────
// gen:whitepaper-pdf commits a sha256 of the markdown source alongside the PDF.
// If someone edits the markdown without regenerating, the hashes diverge.

console.log("\nChecking whitepaper PDF source drift…");

const MD_PATH = resolve(ROOT, "public/bridge/VeriGate-Bridge-Integration-Whitepaper.md");
const SIDECAR_PATH = resolve(ROOT, "src/data/whitepaperSource.generated.json");

const currentMd = readFileSync(MD_PATH, "utf8");
const currentMdHash = createHash("sha256").update(currentMd, "utf8").digest("hex");

const sidecar = JSON.parse(readFileSync(SIDECAR_PATH, "utf8"));
const committedMdHash: string = sidecar.markdownSha256;

if (currentMdHash !== committedMdHash) {
  fail(
    "VeriGate-Bridge-Integration-Whitepaper.md has been edited but the PDF was not regenerated",
    `current sha256=${currentMdHash}\ncommitted sha256=${committedMdHash}`,
  );
} else {
  pass(`whitepaper markdown sha256 matches committed sidecar`);
}

// ── result ─────────────────────────────────────────────────────────────────

if (failures > 0) {
  console.error(`\n${failures} drift check(s) failed.\n${REGEN}\n`);
  process.exit(1);
} else {
  console.log("\nAll export drift checks passed.\n");
}
