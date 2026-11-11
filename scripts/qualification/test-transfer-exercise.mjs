import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const build = path.join(root, "scripts/qualification/build-transfer-exercise.mjs");
const relative = "scripts/qualification/verigate-fixtures";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
function launch(kit, args = []) {
  return spawnSync("/bin/sh", [path.join(kit, "run.sh"), ...args], {
    encoding: "utf8", timeout: 30000,
    env: { PATH: process.env.PATH, NODE_OPTIONS: "--this-preload-must-be-cleared",
      FIXTURE_NONSECRET_SENTINEL: "must-be-cleared" },
  });
}
function reports(kit) {
  const dir = path.join(kit, relative);
  return fs.readdirSync(dir).filter(n => n.startsWith("results-"))
    .map(n => path.join(dir, n, "report.json")).filter(n => fs.existsSync(n));
}
function tamperReport(kit, original, name, mutate) {
  const report = JSON.parse(original); mutate(report); delete report.reportSha256;
  report.reportSha256 = sha(JSON.stringify(report));
  const file = path.join(kit, relative, name);
  fs.writeFileSync(file, JSON.stringify(report), { flag: "wx", mode: 0o600 });
  return file;
}

test("transfer packet regressions — no providers, network or physical targets", async t => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "gp-transfer-regressions-"));
  let kit = path.join(scratch, "new-kit");
  let originalReport, reportFile;
  await t.test("build snapshots exact maintained sources and does not change guard", () => {
    const p = spawnSync(process.execPath, [build, kit], { encoding: "utf8" });
    assert.equal(p.status, 0);
    assert.deepEqual(fs.readFileSync(path.join(kit, relative, "guard.mjs")),
      fs.readFileSync(path.join(root, relative, "guard.mjs")));
    assert.deepEqual(fs.readFileSync(path.join(kit, relative, "transfer-vendor/nc2Binary.ts")),
      fs.readFileSync(path.join(root, "lib/nucleus-sdk/src/nc2Binary.ts")));
    assert.deepEqual(fs.readFileSync(path.join(kit, relative, "transfer-vendor/bridge-contract.mjs")),
      fs.readFileSync(path.join(root, "scripts/offline/gp-rtos-bridge-contract.mjs")));
  });
  await t.test("builder refuses existing output without replacing evidence", () => {
    const before = fs.readFileSync(path.join(kit, "SOURCE_IDENTITY.json"));
    const p = spawnSync(process.execPath, [build, kit], { encoding: "utf8" });
    assert.notEqual(p.status, 0);
    assert.deepEqual(fs.readFileSync(path.join(kit, "SOURCE_IDENTITY.json")), before);
  });
  await t.test("builder tolerates simulated detached/shallow metadata without fetching", () => {
    const tools = path.join(scratch, "metadata-tools"); fs.mkdirSync(tools);
    const realGit = spawnSync("/bin/sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
    assert.ok(path.isAbsolute(realGit));
    const shim = `#!${process.execPath}
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
if (args[0] === "branch" || args[0] === "status") process.exit(0);
if (args[0] === "rev-parse" && args[1] === "--verify") process.exit(1);
const result = spawnSync(${JSON.stringify(realGit)}, args, { stdio: "inherit" });
process.exit(result.status ?? 1);
`;
    fs.writeFileSync(path.join(tools, "git"), shim, { flag: "wx", mode: 0o700 });
    const isolated = path.join(scratch, "metadata-kit");
    const p = spawnSync(process.execPath, [build, isolated], {
      encoding: "utf8", env: { PATH: `${tools}${path.delimiter}${process.env.PATH}` },
    });
    assert.equal(p.status, 0);
    const identity = JSON.parse(fs.readFileSync(path.join(isolated, "SOURCE_IDENTITY.json")));
    assert.equal(identity.branch, null);
    assert.equal(identity.cachedMaster, null);
    assert.equal(identity.exerciseOverlay, "COMMITTED_SOURCE_FILES_EXACT_HASHES_LISTED");
    assert.equal(identity.remoteContactedByBuilder, false);
  });
  await t.test("relocated packet runs with cleared preload/environment and truthful BLOCKED result", () => {
    const moved = path.join(scratch, "moved-kit"); fs.renameSync(kit, moved); kit = moved;
    const p = launch(kit);
    assert.equal(p.status, 2);
    [reportFile] = reports(kit); originalReport = fs.readFileSync(reportFile, "utf8");
    const r = JSON.parse(originalReport);
    assert.equal(r.overall, "BLOCKED"); assert.equal(r.endToEndComplete, false);
    assert.equal(r.productionReady, false);
    assert.ok(r.controlTests.length >= 30);
    assert.ok(r.controlTests.every(c => c.status === "PASS"));
    assert.equal(r.safetyControls.length, 41);
    assert.ok(r.safetyControls.every(c => c.status === "PASS"));
    assert.equal(r.boundary.violated, false);
    assert.equal(r.measurements.nativeRtosDispatch, false);
    assert.equal(r.measurements.workerExitStatus, null);
    assert.ok(r.acceptance.some(c => c.id === "NATIVE_UNAUTHORIZED_DIRECT_ENTRY" && c.status === "BLOCKED"));
    assert.ok(r.evidence.deliveryQueue.bytes <= r.evidence.deliveryQueue.maximumBytes);
    assert.equal(r.evidence.deliveryQueue.executionRetryAllowed, false);
  });
  await t.test("checker verifies exact retained evidence without rewriting it", () => {
    const p = launch(kit, ["--verify-report", reportFile]);
    assert.equal(p.status, 0);
    assert.equal(JSON.parse(p.stdout).independentProductionTrust, false);
    assert.equal(fs.readFileSync(reportFile, "utf8"), originalReport);
  });
  await t.test("altered receipt fails even with recomputed outer checksum", () => {
    const file = tamperReport(kit, originalReport, "altered-signature-report.json",
      r => { r.evidence.result.body.inputBytes = 1; });
    assert.equal(launch(kit, ["--verify-report", file]).status, 1);
  });
  await t.test("missing admission cannot satisfy the retained chain", () => {
    const file = tamperReport(kit, originalReport, "missing-admission-report.json",
      r => { r.evidence.admissionReceipt = null; });
    assert.equal(launch(kit, ["--verify-report", file]).status, 1);
  });
  await t.test("required Isabelle stays blocked with no evaluated proof session", () => {
    const before = new Set(reports(kit));
    assert.equal(launch(kit, ["--require-isabelle"]).status, 2);
    const [file] = reports(kit).filter(f => !before.has(f)), r = JSON.parse(fs.readFileSync(file));
    assert.equal(r.optionalIsabelle.selectedRequired, true);
    assert.equal(r.optionalIsabelle.status, "BLOCKED");
    assert.deepEqual(r.optionalIsabelle.evaluatedSessions, []);
    assert.equal(r.optionalIsabelle.installationAttempted, false);
  });
  await t.test("unsupported arguments fail before creating result directories", () => {
    const before = reports(kit);
    assert.equal(launch(kit, ["--install"]).status, 64);
    assert.deepEqual(reports(kit), before);
  });
  await t.test("source pin substitution fails before component execution", () => {
    const changed = path.join(scratch, "changed-kit"); fs.cpSync(kit, changed, { recursive: true });
    fs.appendFileSync(path.join(changed, relative, "transfer-vendor/nc2Binary.ts"), "\n// altered fixture source\n");
    const before = new Set(reports(changed));
    assert.equal(launch(changed).status, 1);
    const [file] = reports(changed).filter(f => !before.has(f));
    assert.equal(JSON.parse(fs.readFileSync(file)).reason, "TRANSFER_VALIDATION_FAILED");
  });
});
