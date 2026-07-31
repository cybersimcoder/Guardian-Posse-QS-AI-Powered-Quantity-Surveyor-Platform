// ─── Drift guard: every BuyingTriggers receipt tag is backed by the process registry ──
//
// BuyingTriggers.tsx lists 26+ trigger scenarios, each citing a GP receipt tag
// (e.g. CRTA-CR, OICDB-CR) via a `receipt:` field. The process registry
// (evidenceProcessRegistry.ts) documents the "says / does / evidence" backing
// for each receipt.
//
// As new PRCs are added or receipts are renamed the two can drift silently —
// a trigger can claim a capability that no process record backs. This test
// catches that: it extracts every receipt value from TRIGGER_GROUPS and asserts
// that each one appears in at least one PROCESS_REGISTRY entry's `evidence` field.
//
// Runs in: pnpm --filter @workspace/api-server run test:ci

import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

// ── File paths (relative to workspace root, which is two levels above api-server) ──

const WORKSPACE_ROOT = resolve(__dirname, "../../../../");

const BUYING_TRIGGERS_PATH = resolve(
  WORKSPACE_ROOT,
  "artifacts/ai-governance-evidence/src/pages/BuyingTriggers.tsx",
);

const PROCESS_REGISTRY_PATH = resolve(
  WORKSPACE_ROOT,
  "artifacts/ai-governance-evidence/src/lib/evidenceProcessRegistry.ts",
);

// ── Extraction helpers ────────────────────────────────────────────────────────

/**
 * Extract all receipt tag values from TRIGGER_GROUPS in BuyingTriggers.tsx.
 * Matches lines like:  receipt: 'CRTA-CR',
 *                      receipt: "OICDB-CR",
 * Returns an array of { receipt, triggerGroupLine } objects so failures cite context.
 */
function extractReceiptsFromTriggers(): Array<{ receipt: string; lineNo: number }> {
  const src = readFileSync(BUYING_TRIGGERS_PATH, "utf8");
  const lines = src.split("\n");
  const results: Array<{ receipt: string; lineNo: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    // Matches:  receipt: 'SOME-TAG-CR',  or  receipt: "SOME-TAG-CR",
    const m = lines[i].match(/receipt\s*:\s*['"]([A-Z][A-Z0-9-]+-CR)['"]/);
    if (m) {
      results.push({ receipt: m[1], lineNo: i + 1 });
    }
  }

  return results;
}

/**
 * Extract all `evidence:` field values from PROCESS_REGISTRY entries.
 * Returns a single concatenated string — we only need to know whether a given
 * tag appears anywhere in the evidence corpus.
 */
function extractEvidenceCorpus(): string {
  const src = readFileSync(PROCESS_REGISTRY_PATH, "utf8");
  const evidenceValues: string[] = [];

  // Multiline-safe: collect everything between evidence: " ... " (may span lines)
  // The registry uses double-quoted string values for evidence.
  // We use a global regex that captures up to the closing quote (non-greedy).
  const evidenceRe = /evidence\s*:\s*"([\s\S]*?)(?<!\\)",/g;
  let m: RegExpExecArray | null;
  while ((m = evidenceRe.exec(src)) !== null) {
    evidenceValues.push(m[1]);
  }

  return evidenceValues.join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────

describe("BuyingTriggers drift — every receipt tag is backed by a process registry entry", () => {
  const triggerReceipts = extractReceiptsFromTriggers();
  const evidenceCorpus = extractEvidenceCorpus();

  it("BuyingTriggers.tsx contains at least one receipt tag", () => {
    expect(triggerReceipts.length).toBeGreaterThan(0);
  });

  it("evidenceProcessRegistry.ts contains at least one evidence field", () => {
    expect(evidenceCorpus.length).toBeGreaterThan(0);
  });

  it("every receipt tag in TRIGGER_GROUPS appears in at least one PROCESS_REGISTRY evidence field", () => {
    const missing: string[] = [];

    for (const { receipt, lineNo } of triggerReceipts) {
      if (!evidenceCorpus.includes(receipt)) {
        missing.push(`${receipt} (BuyingTriggers.tsx line ${lineNo})`);
      }
    }

    if (missing.length > 0) {
      throw new Error(
        `The following receipt tags are cited in BuyingTriggers.tsx but have no ` +
        `backing entry in evidenceProcessRegistry.ts (evidence field):\n` +
        missing.map(t => `  • ${t}`).join("\n") +
        `\n\nFix: add a PROCESS_REGISTRY entry whose evidence field references ` +
        `each missing tag, or update the receipt in BuyingTriggers.tsx to match ` +
        `an existing registry entry.`,
      );
    }
  });

  // Report coverage: log which receipts are backed (informational, never fails)
  it("reports receipt → registry coverage for all trigger groups", () => {
    const backed: string[] = [];
    const unbacked: string[] = [];

    for (const { receipt } of triggerReceipts) {
      if (evidenceCorpus.includes(receipt)) {
        backed.push(receipt);
      } else {
        unbacked.push(receipt);
      }
    }

    // Deduplicate (some receipts appear in multiple triggers)
    const uniqueBacked = [...new Set(backed)];
    const uniqueUnbacked = [...new Set(unbacked)];

    // This assertion matches the one above — both must stay green together
    expect(uniqueUnbacked).toEqual([]);
    expect(uniqueBacked.length).toBeGreaterThan(0);
  });
});
