import { createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(here, "../..");
const workspaceRoot = resolve(apiRoot, "../..");
const verifier = resolve(apiRoot, "scripts/verify-governance-offline.mjs");
const generator = resolve(apiRoot, "scripts/generate-governance-offline-fixture.mjs");
const fixturePath = resolve(apiRoot, "fixtures/governance-offline-fixed-v1.json");

function cleanFixture(): any {
  return JSON.parse(readFileSync(fixturePath, "utf8"));
}

function hash(value: unknown): string {
  const canonical = (item: unknown): string => {
    if (item === null || typeof item !== "object") return JSON.stringify(item);
    if (Array.isArray(item)) return `[${item.map(canonical).join(",")}]`;
    return `{${Object.keys(item as Record<string, unknown>)
      .sort()
      .map(key => `${JSON.stringify(key)}:${canonical((item as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  };
  return createHash("sha256").update(canonical(value)).digest("hex");
}

function run(fixture: unknown) {
  const directory = mkdtempSync(join(workspaceRoot, ".tmp-governance-verifier-"));
  const file = join(directory, "evidence.json");
  writeFileSync(file, JSON.stringify(fixture), "utf8");
  try {
    const proc = spawnSync(process.execPath, [verifier, "--json", file], {
      cwd: apiRoot,
      encoding: "utf8",
    });
    return {
      status: proc.status,
      stdout: proc.stdout,
      stderr: proc.stderr,
      report: proc.stdout ? JSON.parse(proc.stdout) : null,
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("independent governance offline verifier", () => {
  it("passes the fixed degraded-but-terminally-verified governance export", () => {
    const result = run(cleanFixture());
    expect(result.status).toBe(0);
    expect(result.report).toMatchObject({
      valid: true,
      status: "PASS",
      boundaries: {
        structuralOnly: true,
        provenanceAuthenticated: false,
        auditHmacVerifiedOffline: false,
      },
    });
  });

  it("rejects coordinated step-result tampering after the attacker recomputes local hashes", () => {
    const fixture = cleanFixture();
    const receipt = fixture.receipts[8];
    receipt.result.certificationClaim = true;
    receipt.output_payload = {
      runId: fixture.runId,
      receiptId: receipt.receipt_id,
      status: receipt.status,
      result: receipt.result,
      failureReason: receipt.failure_reason,
    };
    receipt.output_hash = hash(receipt.output_payload);
    fixture.receipts[9].predecessor_hash = receipt.output_hash;
    const unsigned = { ...fixture };
    delete unsigned.exportDigest;
    fixture.exportDigest = hash(unsigned);
    const result = run(fixture);
    expect(result.status).toBe(1);
    expect(result.report.failures).toContain("terminal.candidate");
  });

  it("rejects predecessor changes and forged completed status", () => {
    for (const mutate of [
      (fixture: any) => {
        fixture.receipts[4].predecessor_hash = "a".repeat(64);
      },
      (fixture: any) => {
        fixture.status = "completed";
      },
    ]) {
      const fixture = cleanFixture();
      mutate(fixture);
      const unsigned = { ...fixture };
      delete unsigned.exportDigest;
      fixture.exportDigest = hash(unsigned);
      const result = run(fixture);
      expect(result.status).toBe(1);
    }
  });

  it("rejects malformed nested structures without crashing", () => {
    const fixture = cleanFixture();
    fixture.receipts = {};
    const result = run(fixture);
    expect(result.status).toBe(1);
    expect(result.report.valid).toBe(false);
  });

  it("rejects replay identity substitution and duplicate receipt identities", () => {
    const replayFixture = cleanFixture();
    replayFixture.receipts[5].replay.runId =
      "02b1b061-02d4-47f9-af40-6ebcc9fa6af2";
    let result = run(replayFixture);
    expect(result.status).toBe(1);
    expect(result.report.failures).toContain("replay.identity");

    const duplicateFixture = cleanFixture();
    duplicateFixture.receipts[1].receipt_id =
      duplicateFixture.receipts[0].receipt_id;
    result = run(duplicateFixture);
    expect(result.status).toBe(1);
    expect(result.report.failures).toContain("receipts.unique");
  });

  it("uses exit code 2 for invalid CLI usage", () => {
    const proc = spawnSync(process.execPath, [verifier, "--json"], {
      cwd: apiRoot,
      encoding: "utf8",
    });
    expect(proc.status).toBe(2);
    expect(proc.stderr).toContain("Usage:");
  });

  it("regenerates the committed fixture byte-for-byte", () => {
    const directory = mkdtempSync(join(workspaceRoot, ".tmp-governance-drift-"));
    const generated = join(directory, "fixture.json");
    try {
      const proc = spawnSync(process.execPath, [generator, generated], {
        cwd: apiRoot,
        encoding: "utf8",
      });
      expect(proc.status, proc.stderr).toBe(0);
      expect(readFileSync(generated, "utf8")).toBe(
        readFileSync(fixturePath, "utf8"),
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});