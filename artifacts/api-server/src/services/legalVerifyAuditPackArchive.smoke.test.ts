// ─── Smoke guard: the audit-pack .zip ships a WORKING offline verifier ────────
//
// The audit-pack download is a .zip that bundles the pack JSON alongside the two
// offline verifiers, so a regulator can verify with zero repo access and zero
// network calls. This suite proves the EXACT bytes an auditor receives actually
// work: it builds the archive via the shared builder (buildAuditPackArchive over
// a real server-emitted pack), reads the archive back with a minimal STORE-zip
// reader, asserts the expected files are present, and then writes the EMBEDDED
// verify-bundle.mjs + the embedded JSON to disk and runs `node verify-bundle.mjs
// compliance-audit-pack.json` as a real process — exactly the command the pack's
// howToVerify text tells the auditor to run. A clean PASS (exit 0) confirms the
// shipped verifier round-trips the shipped pack; a tampered leaf must REJECT so
// the pass can't be vacuously green.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildBundle,
  buildAuditPack,
  buildAuditPackArchive,
  AUDIT_PACK_JSON_FILENAME,
  type BundleSource,
  type AuditPackRow,
  type AuditPack,
} from "./legalVerifyBundle.js";

function source(overrides: Partial<BundleSource> = {}): BundleSource {
  return {
    inputHash: "a".repeat(64),
    outputHash: "b".repeat(64),
    groundingHash: "c".repeat(64),
    lcraChain: [{ tag: "d".repeat(64) }, { tag: "e".repeat(64) }],
    rawConfidence: 81,
    confidence: 74,
    calibrationApplied: "platt",
    verdict: "verified",
    regulatoryEvidence: [{ framework: "ABA", ruleId: "1.1" }],
    ...overrides,
  };
}

function serverEmittedPack(): AuditPack {
  const b0 = buildBundle(source(), null);
  const b1 = buildBundle(source({ inputHash: "1".repeat(64) }), b0.root);
  const b2 = buildBundle(source({ inputHash: "2".repeat(64) }), b1.root);
  const rows: AuditPackRow[] = [
    { runId: "1".repeat(32), source: "ai", question: "Q0", jurisdiction: "US", verdict: "verified", createdAt: new Date("2026-06-23T00:00:00.000Z"), bundle: b0 },
    { runId: "2".repeat(32), source: "curated", question: "Q1", jurisdiction: "US", verdict: "verified", createdAt: new Date("2026-06-23T00:01:00.000Z"), bundle: b1 },
    { runId: "3".repeat(32), source: "ai", question: "Q2", jurisdiction: "US", verdict: "verified", createdAt: new Date("2026-06-23T00:02:00.000Z"), bundle: b2 },
  ];
  return buildAuditPack(rows, { engineVersion: "test-engine" });
}

// Minimal reader for the STORE-method zips our writer emits: walk the local file
// headers from offset 0 and slice out each (name, data) pair. Sufficient to read
// back our own archive without pulling in an unzip dependency.
function readStoreZip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let off = 0;
  while (off + 4 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const method = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const nameStart = off + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = buf.subarray(nameStart, nameStart + nameLen).toString("utf8");
    if (method !== 0) throw new Error(`entry ${name} is not STORE-method`);
    out.set(name, buf.subarray(dataStart, dataStart + compSize));
    off = dataStart + compSize;
  }
  return out;
}

describe("audit-pack .zip archive — contents", () => {
  it("bundles the pack JSON plus both offline verifiers and a README", () => {
    const archive = buildAuditPackArchive(serverEmittedPack());
    // Valid zip: starts with a local file header, ends with an EOCD record.
    expect(archive.readUInt32LE(0)).toBe(0x04034b50);
    expect(archive.readUInt32LE(archive.length - 22)).toBe(0x06054b50);

    const entries = readStoreZip(archive);
    expect([...entries.keys()].sort()).toEqual(
      [AUDIT_PACK_JSON_FILENAME, "README.txt", "verify-bundle.html", "verify-bundle.mjs"].sort(),
    );

    // The embedded JSON parses back to the same pack the route would emit.
    const parsed = JSON.parse(entries.get(AUDIT_PACK_JSON_FILENAME)!.toString("utf8"));
    expect(parsed.format).toBe("verified-legal-ai/compliance-audit-pack");
    expect(parsed.runCount).toBe(3);

    // The verifiers are real files, not placeholders.
    expect(entries.get("verify-bundle.mjs")!.toString("utf8")).toContain("verifyAuditPack");
    expect(entries.get("verify-bundle.html")!.toString("utf8")).toContain("<html");

    // The README references the JSON by its in-archive name (no scripts/ prefix).
    const readme = entries.get("README.txt")!.toString("utf8");
    expect(readme).toContain(`node verify-bundle.mjs ${AUDIT_PACK_JSON_FILENAME}`);
  });
});

describe("audit-pack .zip archive — the SHIPPED verifier round-trips the SHIPPED pack", () => {
  function extractToDir(archive: Buffer): { dir: string; jsonPath: string; mjsPath: string } {
    const entries = readStoreZip(archive);
    const dir = mkdtempSync(join(tmpdir(), "audit-pack-zip-"));
    const jsonPath = join(dir, AUDIT_PACK_JSON_FILENAME);
    const mjsPath = join(dir, "verify-bundle.mjs");
    writeFileSync(jsonPath, entries.get(AUDIT_PACK_JSON_FILENAME)!);
    writeFileSync(mjsPath, entries.get("verify-bundle.mjs")!);
    return { dir, jsonPath, mjsPath };
  }

  it("PASSES (exit 0) running the documented `node verify-bundle.mjs <json>` command", () => {
    const archive = buildAuditPackArchive(serverEmittedPack());
    const { dir, jsonPath, mjsPath } = extractToDir(archive);
    try {
      const proc = spawnSync(process.execPath, [mjsPath, jsonPath], { encoding: "utf8" });
      expect(proc.status).toBe(0);
      expect(proc.stdout).toContain("Audit pack verified offline");
      expect(proc.stdout).toContain("Chain walk (contiguous)");
      expect(proc.stdout).not.toContain("✗");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("REJECTS (exit 1) when a nested leaf in the shipped JSON is tampered", () => {
    const pack = serverEmittedPack();
    const archive = buildAuditPackArchive(pack);
    const { dir, jsonPath, mjsPath } = extractToDir(archive);
    try {
      // Corrupt one leaf value in the already-extracted JSON on disk.
      const onDisk = JSON.parse(readFileSync(jsonPath, "utf8"));
      onDisk.runs[1].bundle.leaves.find((l: any) => l.label === "output").value = "f".repeat(64);
      writeFileSync(jsonPath, JSON.stringify(onDisk));
      const proc = spawnSync(process.execPath, [mjsPath, jsonPath], { encoding: "utf8" });
      expect(proc.status).toBe(1);
      expect(proc.stdout).toContain("Audit pack verification FAILED");
      expect(proc.stdout).not.toContain("Audit pack verified offline");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("REJECTS (non-zero) when the shipped pack is structurally broken with an EMPTY runs list", () => {
    const archive = buildAuditPackArchive(serverEmittedPack());
    const { dir, jsonPath, mjsPath } = extractToDir(archive);
    try {
      // Empty the runs list: this must hit the pack contract gate, not pass
      // vacuously ("every run verified" over zero runs proves nothing).
      const onDisk = JSON.parse(readFileSync(jsonPath, "utf8"));
      onDisk.runs = [];
      writeFileSync(jsonPath, JSON.stringify(onDisk));
      const proc = spawnSync(process.execPath, [mjsPath, jsonPath], { encoding: "utf8" });
      expect(proc.status).not.toBe(0);
      expect(proc.stderr).toContain("this audit pack contains no runs");
      expect(proc.stdout).not.toContain("Audit pack verified offline");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("REJECTS (non-zero) when the shipped pack is structurally broken with a MISSING scheme block", () => {
    const archive = buildAuditPackArchive(serverEmittedPack());
    const { dir, jsonPath, mjsPath } = extractToDir(archive);
    try {
      // Strip the commitment scheme: without it the verifier could only guess the
      // chain prefix/genesis from hardcoded fallbacks, so the gate must refuse.
      const onDisk = JSON.parse(readFileSync(jsonPath, "utf8"));
      delete onDisk.scheme;
      writeFileSync(jsonPath, JSON.stringify(onDisk));
      const proc = spawnSync(process.execPath, [mjsPath, jsonPath], { encoding: "utf8" });
      expect(proc.status).not.toBe(0);
      expect(proc.stderr).toContain("missing its commitment `scheme` block");
      expect(proc.stdout).not.toContain("Audit pack verified offline");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
