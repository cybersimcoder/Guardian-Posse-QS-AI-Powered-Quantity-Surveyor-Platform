import { describe, expect, it } from "vitest";
import {
  mkdirSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";

const here = resolve(import.meta.dirname);
const verifier = resolve(here, "../../scripts/verify-meza-offline.mjs");
const fixturePath = resolve(here, "../../fixtures/gp-meza-26-30-lossless-fixed-v1.json");
const workspaceRoot = resolve(here, "../../../..");

type Fixture = {
  meza2629: {
    resultDigest: string;
    result: Record<string, any>;
    bundles: Array<Record<string, any>>;
  };
  meza30: {
    resultDigest: string;
    result: Record<string, any>;
    bundle: Record<string, any>;
  };
  filingInputs: Record<string, Record<string, any>>;
};

function cleanFixture(): Fixture {
  return JSON.parse(readFileSync(fixturePath, "utf8")) as Fixture;
}

function run(
  fixture: unknown,
  root = workspaceRoot,
): { status: number; report: any; stdout: string; stderr: string } {
  const directory = mkdtempSync(join(tmpdir(), "meza-offline-verifier-"));
  const file = join(directory, "fixture.json");
  try {
    writeFileSync(file, JSON.stringify(fixture), "utf8");
    const proc = spawnSync(process.execPath, [verifier, "--json", "--root", root, file], {
      encoding: "utf8",
    });
    return {
      status: proc.status ?? -1,
      report: proc.stdout ? JSON.parse(proc.stdout) : null,
      stdout: proc.stdout ?? "",
      stderr: proc.stderr ?? "",
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("GP-MEZA-26 through GP-MEZA-30 independent offline verifier", () => {
  it("passes the committed fixed fixture without importing the proof pipeline", () => {
    const result = run(cleanFixture());
    expect(result.status).toBe(0);
    expect(result.report.valid).toBe(true);
    expect(result.report.summary.failed).toBe(0);
    expect(result.report.boundaries.authTagsCryptographicallyVerified).toBe(false);
    expect(result.report.warnings).toContain(
      "Evidence authTags are process-local and were not cryptographically authenticated offline.",
    );
  });

  it("rejects a tampered proof result with a specific result-digest failure", () => {
    const fixture = cleanFixture();
    fixture.meza2629.result.pipeline.sourceFrameDigests[0] = "f".repeat(64);
    const result = run(fixture);
    expect(result.status).toBe(1);
    expect(result.report.valid).toBe(false);
    expect(result.report.checks.find((check: any) => check.id === "meza2629.result-digest").valid).toBe(false);
  });

  it("rejects a tampered event, predecessor chain, bundle anchor, graph path, and filing binding", () => {
    const cases: Array<[string, (fixture: Fixture) => void, string]> = [
      ["event hash", (fixture) => { fixture.meza2629.bundles[0]!.events[0]!.decision = "DENIED"; }, "meza2629.GP-MEZA-26.bundle.event-1.commitment"],
      ["predecessor", (fixture) => { fixture.meza2629.bundles[1]!.events[0]!.predecessorHash = "1".repeat(64); }, "meza2629.GP-MEZA-27.bundle.event-1.commitment"],
      ["bundle anchor", (fixture) => { fixture.meza2629.bundles[2]!.anchors = undefined; fixture.meza2629.anchors[2]!.count = 99; }, "meza2629.GP-MEZA-28.bundle.anchor"],
      ["graph path", (fixture) => { fixture.meza30.result.detail.paths[0]!.pathDigest = "2".repeat(64); }, "meza30.path-digests"],
      ["filing binding", (fixture) => { fixture.filingInputs["GP-MEZA-30"]!.candidateBindingDigest = "3".repeat(64); }, "filing.GP-MEZA-30.candidate-binding"],
    ];
    for (const [, mutate, checkId] of cases) {
      const fixture = cleanFixture();
      mutate(fixture);
      const result = run(fixture);
      expect(result.status).toBe(1);
      expect(result.report.valid).toBe(false);
      expect(result.report.checks.find((check: any) => check.id === checkId).valid).toBe(false);
    }
  });

  it("rejects a self-consistent path digest when the path does not exist in the retained graph", () => {
    const fixture = cleanFixture();
    const path = fixture.meza30.result.detail.paths[0]!;
    path.nodeIds[2] = "mechanism:invented";
    path.nodeEvidenceDigests[2] = "4".repeat(64);
    const result = run(fixture);
    expect(result.status).toBe(1);
    expect(result.report.checks.find((check: any) => check.id === "meza30.path-digests").valid).toBe(false);
  });

  it("returns a structured failure for malformed nested graph values", () => {
    const fixture = cleanFixture();
    fixture.meza2629.result.stages["GP-MEZA-29"].detail.nodes = {};
    const result = run(fixture);
    expect(result.status).toBe(1);
    expect(result.report.valid).toBe(false);
    expect(result.report.checks.some((check: any) =>
      check.id === "meza30.graph-shape" || check.id === "fixture.malformed"
    )).toBe(true);
  });

  it("rejects a graph and path whose accepted evidence commitments are null", () => {
    const fixture = cleanFixture();
    fixture.meza2629.result.stages["GP-MEZA-29"].detail.nodes[0]!.evidenceDigest = null;
    fixture.meza30.result.detail.paths[0]!.nodeEvidenceDigests[0] = null;
    const result = run(fixture);
    expect(result.status).toBe(1);
    expect(result.report.checks.find((check: any) => check.id === "meza30.graph-evidence").valid).toBe(false);
    expect(result.report.checks.find((check: any) => check.id === "meza30.path-digests").valid).toBe(false);
  });

  it("rejects absolute, traversal, symlink-escape, and non-file filing paths before reading", () => {
    const directory = mkdtempSync(join(tmpdir(), "meza-offline-path-policy-"));
    const root = join(directory, "root");
    const outside = join(directory, "outside.txt");
    mkdirSync(root);
    writeFileSync(outside, "outside fixture target", "utf8");
    symlinkSync(outside, join(root, "escape.txt"));
    try {
      for (const maliciousPath of [
        outside,
        "../outside.txt",
        "escape.txt",
        ".",
      ]) {
        const fixture = cleanFixture();
        fixture.filingInputs["GP-MEZA-26"]!.applicationSourcePath = maliciousPath;
        const result = run(fixture, root);
        expect(result.status).toBe(1);
        const check = result.report.checks.find(
          (item: any) => item.id === "filing.GP-MEZA-26.bytes-readable",
        );
        expect(check.valid).toBe(false);
        expect(check.detail).toMatch(
          /relative path|escapes the selected workspace root|not a regular file/,
        );
        expect(result.stdout).not.toContain("outside fixture target");
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("regenerates the committed fixture byte-for-byte", () => {
    const directory = mkdtempSync(join(tmpdir(), "meza-offline-fixture-drift-"));
    const generated = join(directory, "fixture.json");
    try {
      const proc = spawnSync(
        "pnpm",
        ["exec", "tsx", "./scripts/generate-meza-offline-fixture.ts", generated],
        { cwd: resolve(here, "../.."), encoding: "utf8" },
      );
      expect(proc.status, proc.stderr).toBe(0);
      expect(readFileSync(generated, "utf8")).toBe(readFileSync(fixturePath, "utf8"));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("returns usage/parse failure for a missing fixture", () => {
    const proc = spawnSync(process.execPath, [verifier], { encoding: "utf8" });
    expect(proc.status).toBe(2);
    expect(proc.stderr).toContain("Usage:");
  });
});