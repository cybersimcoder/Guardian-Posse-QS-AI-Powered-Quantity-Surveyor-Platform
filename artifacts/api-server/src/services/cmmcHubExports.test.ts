import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { compileCmmcDocuments, documentationSources, renderCmmcDocument } from "./cmmcCollaborativeDocuments.js";

const tool = path.resolve("../../scripts/offline/verify-cmmc-hub-exports.mjs");
const hash = (bytes: string | Buffer) => crypto.createHash("sha256").update(bytes).digest("hex");
let dir = "";
let flags: string[];
let pins: { ssp: string; poam: string; index: string };
const run = (extra: string[] = [], args = flags) => spawnSync(process.execPath, [tool, ...args, ...extra], { encoding: "utf8" });
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "cmmc-export-fixture-"));
  const id = "109b1b7c-dab9-40e1-abed-000000000001", now = "2026-10-21T15:00:00.000Z";
  const input = { organization: "SYNTHETIC TEST ONLY", system: "Fixture", boundary: "Not a live Hub",
    classification: "Synthetic", evidenceArtifactIds: [id],
    implementations: [{ controlId: "AC.L1-3.1.1", narrative: "Fixture narrative, not operational evidence." }] };
  const source = documentationSources(input, [{ id, originalFilename: "fixture.txt", sha256: "a".repeat(64),
    sizeBytes: 4, sourceType: "manual", createdAt: new Date(now), updatedAt: new Date(now) }],
  [{ artifactId: id, controlId: "AC.L1-3.1.1", state: "accepted", reviewedBy: "fixture@example.test",
    reviewedAt: new Date(now), framework: "cmmc-l2" }], "operator@example.test");
  const docs = compileCmmcDocuments(input, source, now);
  const files = { ssp: renderCmmcDocument(docs[0].snapshot), poam: renderCmmcDocument(docs[1].snapshot),
    index: docs[0].snapshot.evidenceIndexJson };
  pins = { ssp: hash(files.ssp), poam: hash(files.poam), index: hash(files.index) };
  flags = [];
  for (const name of ["ssp", "poam", "index"] as const) {
    const filename = path.join(dir, name);
    fs.writeFileSync(filename, files[name]);
    flags.push(`--${name}`, filename, `--${name}-sha256`, pins[name]);
  }
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("Standalone offline CMMC Hub export check against actual compiler output", () => {
  it("checks the real renderer's exact bytes and compares a separately pinned earlier capture", () => {
    const before = path.join(dir, "before.json");
    const first = run(["--phase", "before-restart", "--output", before]);
    expect(first.status).toBe(0);
    const digest = JSON.parse(first.stdout).reportSha256;
    expect(digest).toBe(hash(fs.readFileSync(before)));
    const after = path.join(dir, "after.json");
    expect(run(["--phase", "after-restart", "--baseline", before, "--baseline-sha256", digest, "--output", after]).status).toBe(0);
    const report = JSON.parse(fs.readFileSync(after, "utf8"));
    expect(report.sameExportBytesAsBaseline).toBe(true);
    expect(report.physicalRestartVerified).toBe(false);
    expect(report.samePhysicalHubVerified).toBe(false);
    expect(report.productionReady).toBe(false);
    expect(report.sourceArtifactBytesVerified).toBe(false);
    expect(fs.statSync(after).mode & 0o077).toBe(0);
    expect(JSON.stringify(report)).not.toContain("fixture.txt");
    expect(JSON.stringify(report)).not.toContain("operator@example.test");
  });
  it.each(["ssp", "poam", "index"])("refuses altered %s bytes and creates no successful report", name => {
    fs.appendFileSync(path.join(dir, name), "\nTAMPER");
    const out = path.join(dir, "out.json");
    expect(run(["--phase", "before-restart", "--output", out]).status).not.toBe(0);
    expect(fs.existsSync(out)).toBe(false);
  });
  it("requires an independently pinned baseline for the after-restart phase", () => {
    expect(run(["--phase", "after-restart", "--output", path.join(dir, "out")]).status).not.toBe(0);
  });
  it("refuses an invalid baseline even when its current file digest is supplied", () => {
    const baseline = path.join(dir, "old.json");
    const bad = JSON.stringify({ schema: "gp.cmmc.hub-export-check.v1", phase: "before-restart",
      status: "EXPORTED_BYTES_MATCH_PINS", digests: { ...pins, ssp: "b".repeat(64) } });
    fs.writeFileSync(baseline, bad);
    expect(run(["--phase", "after-restart", "--baseline", baseline, "--baseline-sha256", hash(bad),
      "--output", path.join(dir, "out")]).status).not.toBe(0);
  });
  it("never overwrites an earlier report or follows an output symlink", () => {
    const out = path.join(dir, "out.json");
    fs.writeFileSync(out, "preserve");
    expect(run(["--phase", "before-restart", "--output", out]).status).not.toBe(0);
    expect(fs.readFileSync(out, "utf8")).toBe("preserve");
    const link = path.join(dir, "output-link");
    fs.symlinkSync(out, link);
    expect(run(["--phase", "before-restart", "--output", link]).status).not.toBe(0);
    expect(fs.readFileSync(out, "utf8")).toBe("preserve");
  });
  it("refuses an input symlink, absent pins, duplicate flags and unrelated documents", () => {
    const link = path.join(dir, "ssp-link");
    fs.symlinkSync(path.join(dir, "ssp"), link);
    const symlinkFlags = flags.map((value, i) => i === 1 ? link : value);
    const end = ["--phase", "before-restart", "--output", path.join(dir, "out")];
    expect(run(end, symlinkFlags).status).not.toBe(0);
    expect(run([...end, "--ssp", path.join(dir, "ssp")]).status).not.toBe(0);
    expect(run(end, flags.filter((_v, i) => i !== 2 && i !== 3)).status).not.toBe(0);
    fs.writeFileSync(path.join(dir, "ssp"), "<!doctype html><title>Unrelated</title>");
    const unrelated = [...flags]; unrelated[3] = hash(fs.readFileSync(path.join(dir, "ssp")));
    expect(run(end, unrelated).status).not.toBe(0);
  });
  it("offers non-mutating help without any input or application configuration", () => {
    expect(execFileSync(process.execPath, [tool, "--help"], { encoding: "utf8" })).toContain("no installation or readiness authority");
  });
});
