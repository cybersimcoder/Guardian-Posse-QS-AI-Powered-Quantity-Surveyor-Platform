import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { collectCombined, observeDependencies, observeSource, writePrivateReport } from "./mac-hub-combined-checks.mjs";
import { combineReports } from "./combine-mac-hub-reports.mjs";

const NOW = Date.parse("2026-10-15T12:00:00Z");
const pin = "a".repeat(40);
const gateNames = ["exactCleanSource", "nativeAppleSiliconHost", "nucleusKeychainCorrespondence",
  "configuredPortsAndLan", "installationReceiptAcceptance"];
const securityNames = ["fileVault", "applicationFirewall", "firewallStealth", "systemIntegrityProtection", "gatekeeper"];
const toolNames = ["node", "pnpm", "pdftotext", "pdfinfo", "pdftoppm", "tesseract", "englishOcr"];
function fixtures() {
  const live = {
    schema: "gp.mac-hub.live-preflight.v1",
    checks: {
      ...Object.fromEntries(["nativeHardware", "localApi", "apiRuntimeBinding", "anonymousJournalAccess"]
        .map(name => [name, { result: "pass", meaning: "Synthetic test fixture." }])),
      services: Object.fromEntries(["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"]
        .map(name => [name, { result: "pass" }])),
    },
  };
  const qualification = {
    schema: "gp.mac-hub.equipment-qualification-observation.v1",
    baseline: { gates: gateNames.map(name => ({ name, status: "VERIFIED" })) },
    nativeSecurity: { checks: Object.fromEntries(securityNames.map(name => [name, "PASS"])) },
    local: { status: "OBSERVED", profile: "OBSERVED", services: "REACHABLE", intelligenceMode: "CONFIGURATION_OBSERVED" },
  };
  return {
    live, qualification,
    options: {
      root: "/synthetic-fixture-only", hub: "macbook", expectedCommit: pin,
      receipt: "/synthetic-fixture-only/receipt", port: 18080,
      platform: "darwin", arch: "arm64", now: NOW, source: () => true,
      preflight: async () => live, qualification: async () => qualification,
      dependencies: () => toolNames.map(name => ({ id: `tools.${name}`, status: "PASS" })),
    },
  };
}
const status = (r, id) => r.checks.find(c => c.id === id)?.status;

test("all passing synthetic observations never grant installation or production acceptance", async () => {
  const r = await collectCombined(fixtures().options);
  assert.equal(r.automatedObservations, "PASSED");
  assert.equal(r.checks.length, 31);
  assert.equal(r.status, "NOT_READY");
  assert.equal(r.productionReady, false);
  assert.equal(r.pi1Required, false);
  assert.ok(r.acceptance.every(c => c.status === "NOT_TESTED"));
});
test("non-Mac, Intel, wrong and dirty sources never invoke native collectors", async () => {
  for (const changes of [{ platform: "linux" }, { arch: "x64" }, { source: () => false }]) {
    let calls = 0;
    const unexpected = () => { calls++; throw new Error("Never execute"); };
    const r = await collectCombined({ ...fixtures().options, ...changes,
      preflight: unexpected, qualification: unexpected, dependencies: unexpected });
    assert.equal(calls, 0);
    assert.equal(r.automatedObservations, "BLOCKED");
    assert.equal(status(r, "live.collector"), "NOT_TESTED");
  }
});
test("source exceptions are blocked and never expose raw error content", async () => {
  const r = await collectCombined({ ...fixtures().options, source: () => { throw new Error("PRIVATE"); } });
  assert.equal(status(r, "source.exactClean"), "BLOCKED");
  assert.ok(!JSON.stringify(r).includes("PRIVATE"));
});
test("one failed collector does not hide independent dependency or qualification evidence", async () => {
  const r = await collectCombined({ ...fixtures().options, preflight: async () => { throw new Error("PRIVATE"); } });
  assert.equal(status(r, "live.collector"), "FAIL");
  assert.equal(status(r, "tools.englishOcr"), "PASS");
  assert.equal(status(r, "baseline.installationReceiptAcceptance"), "PASS");
  assert.equal(r.automatedObservations, "FAILED");
  assert.ok(!JSON.stringify(r).includes("PRIVATE"));
});
test("service, anonymous denial, security and receipt failures remain individual results", async () => {
  const f = fixtures();
  f.live.checks.services.nucleus_decoder.result = "fail";
  f.live.checks.anonymousJournalAccess.result = "fail";
  f.qualification.nativeSecurity.checks.fileVault = "FAIL";
  f.qualification.baseline.gates[4].status = "UNVERIFIED";
  const r = await collectCombined(f.options);
  assert.equal(status(r, "services.nucleus_decoder"), "FAIL");
  assert.equal(status(r, "live.anonymousJournalAccess"), "FAIL");
  assert.equal(status(r, "security.fileVault"), "FAIL");
  assert.equal(status(r, "baseline.installationReceiptAcceptance"), "BLOCKED");
});
test("missing receipt never creates a replacement or prevents safe live observations", async () => {
  let called = false;
  const r = await collectCombined({ ...fixtures().options, receipt: undefined,
    qualification: () => { called = true; } });
  assert.equal(called, false);
  assert.equal(status(r, "live.localApi"), "PASS");
  assert.equal(status(r, "qualification.receipt"), "NOT_TESTED");
  assert.equal(r.automatedObservations, "BLOCKED");
});
test("selected port and phase reach both maintained collectors without inference POSTs", async () => {
  const f = fixtures();
  const calls = [];
  await collectCombined({ ...f.options, phase: "offline",
    preflight: async o => { calls.push(o); return f.live; },
    qualification: async o => { calls.push(o); return f.qualification; } });
  assert.deepEqual(calls[0], { port: 18080 });
  assert.equal(calls[1].healthUrl, "http://127.0.0.1:18080/api/hub/health");
  assert.equal(calls[1].phase, "offline");
  assert.equal(calls[1].exerciseModel, undefined);
});
test("unknown, missing and duplicate child gates cannot become passing observations", async () => {
  const f = fixtures();
  delete f.live.checks.localApi;
  f.qualification.baseline.gates.push({ name: gateNames[0], status: "VERIFIED" });
  f.qualification.nativeSecurity.checks.gatekeeper = "UNKNOWN";
  f.options.dependencies = () => [];
  const r = await collectCombined(f.options);
  for (const id of ["live.localApi", "baseline.exactCleanSource", "security.gatekeeper", "tools.pnpm"])
    assert.equal(status(r, id), "BLOCKED");
});
test("reject unsupported role, pin, phase and port rather than silently defaulting", async () => {
  for (const changes of [{ hub: "pi1" }, { expectedCommit: "HEAD" }, { root: "" },
    { phase: "anything" }, { port: 0 }, { port: "8080/other" }]) {
    await assert.rejects(collectCombined({ ...fixtures().options, ...changes }));
  }
});
test("source verification uses the maintained script with bounded execution and exact marker", () => {
  let call;
  assert.equal(observeSource({ root: "/fixture", expectedCommit: pin, run: (...args) => {
    call = args; return { status: 0, stdout: `SOURCE_PIN_VERIFIED ${pin}\n` };
  } }), true);
  assert.equal(call[0], "/bin/bash");
  assert.ok(call[1][0].endsWith("verify-mac-hub-source-pin.sh"));
  assert.equal(call[2].timeout, 45000);
  for (const result of [{ status: 0, stdout: "wrong" }, { status: 1 }, { status: 0, signal: "SIGTERM" }]) {
    assert.equal(observeSource({ root: "/fixture", expectedCommit: pin, run: () => result }), false);
  }
});
test("PDF versions on stderr work; failed or misleading tools and missing English data block", () => {
  const outputs = { pnpm: "10.26.1", pdftotext: "pdftotext version 25.0",
    pdfinfo: "pdfinfo version 25.0", pdftoppm: "pdftoppm version 25.0" };
  const run = (tool, args, opts) => {
    assert.equal(opts.env.COREPACK_ENABLE_NETWORK, "0");
    assert.ok(opts.timeout <= 8000);
    return { status: 0, stderr: outputs[tool] ?? (args[0] === "--version" ? "tesseract 5.5" : "eng\nosd\n") };
  };
  assert.ok(observeDependencies({ run, nodeVersion: "22.1.0" }).every(c => c.status === "PASS"));
  const failed = observeDependencies({ run: () => ({ status: 1, stdout: "eng\n" }), nodeVersion: "20.0.0" });
  assert.ok(failed.every(c => c.status === "BLOCKED"));
  const misleading = observeDependencies({ run: () => ({ status: 0, stdout: "some unrelated tool" }) });
  assert.equal(misleading.find(c => c.id === "tools.pdftotext").status, "BLOCKED");
});
test("two-Hub comparison preserves each failure, refuses duplicate roles and blocks source/phase mismatch", async () => {
  const a = await collectCombined(fixtures().options);
  const b = await collectCombined({ ...fixtures().options, hub: "mini", expectedCommit: "b".repeat(40), phase: "offline" });
  b.checks[0].status = "FAIL";
  b.automatedObservations = "PASSED"; // Summary must recompute, not trust this.
  const r = combineReports([a, b], { now: NOW });
  assert.equal(r.hubs.mini.automatedObservations, "FAILED");
  assert.equal(status(r, "sameReviewedSource"), "BLOCKED");
  assert.equal(status(r, "samePhase"), "BLOCKED");
  assert.equal(r.productionReady, false);
  assert.throws(() => combineReports([a, a], { now: NOW }));
});
test("old, future or malformed capture times never pass freshness", async () => {
  const a = await collectCombined(fixtures().options);
  for (const capturedAt of [new Date(NOW - 300001).toISOString(), new Date(NOW + 1).toISOString(), "bad"]) {
    const b = { ...a, hub: "mini", capturedAt };
    assert.equal(status(combineReports([a, b], { now: NOW }), "mini.freshReport"), "BLOCKED");
  }
});
test("comparison rejects readiness promotion, unknown statuses and ambiguous check IDs", async () => {
  const a = await collectCombined(fixtures().options);
  for (const changes of [{ status: "READY" }, { productionReady: true }, { pi1Required: true },
    { checks: [{ id: "one", status: "VERIFIED" }] }, { checks: [a.checks[0], a.checks[0]] },
    { acceptance: [{ id: "gate", status: "PASS" }] }]) {
    assert.throws(() => combineReports([a, { ...a, hub: "mini", ...changes }], { now: NOW }));
  }
});
test("omitted checks cannot make the two-Hub observation summary pass", async () => {
  const a = await collectCombined(fixtures().options);
  const b = { ...a, hub: "mini", checks: [a.checks[0]] };
  const r = combineReports([a, b], { now: NOW });
  assert.equal(r.hubs.mini.automatedObservations, "BLOCKED");
  assert.ok(r.hubs.mini.missingCheckIds.includes("services.postgres"));
  assert.equal(status(r, "mini.completeObservations"), "BLOCKED");
});
test("private output cannot replace evidence or follow an existing symlink", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hub-combined-"));
  try {
    const file = path.join(tmp, "report.json");
    const report = await collectCombined(fixtures().options);
    writePrivateReport(file, report);
    const bytes = fs.readFileSync(file, "utf8");
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.throws(() => writePrivateReport(file, {}));
    fs.symlinkSync(file, path.join(tmp, "alias"));
    assert.throws(() => writePrivateReport(path.join(tmp, "alias"), {}));
    assert.equal(fs.readFileSync(file, "utf8"), bytes);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test("real Linux CLI reports NOT_READY, skips native work, refuses invalid arguments and prior output", () => {
  if (process.platform !== "linux") return;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hub-combined-cli-"));
  const script = path.join(import.meta.dirname, "mac-hub-combined-checks.mjs");
  const output = path.join(tmp, "report.json");
  const args = [script, "--root", tmp, "--hub", "mini", "--expected-source-commit", pin, "--output", output];
  try {
    const r = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 15000 });
    assert.equal(r.status, 20, r.stderr);
    assert.equal(JSON.parse(r.stdout).status, "NOT_READY");
    assert.equal(status(JSON.parse(r.stdout), "host.native"), "BLOCKED");
    assert.equal(spawnSync(process.execPath, args).status, 1);
    assert.equal(spawnSync(process.execPath, [script, "--install", "yes"]).status, 1);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test("comparison CLI accepts bounded regular reports, rejects symlinks/oversize, and preserves prior output", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "two-hubs-cli-"));
  const script = path.join(import.meta.dirname, "combine-mac-hub-reports.mjs");
  const a = path.join(tmp, "macbook.json"), b = path.join(tmp, "mini.json"), out = path.join(tmp, "summary.json");
  const run = (left = a, right = b) => spawnSync(process.execPath,
    [script, left, right, "--output", out], { encoding: "utf8", timeout: 15000 });
  try {
    writePrivateReport(a, await collectCombined(fixtures().options));
    writePrivateReport(b, await collectCombined({ ...fixtures().options, hub: "mini" }));
    const result = run();
    assert.equal(result.status, 20, result.stderr);
    const bytes = fs.readFileSync(out, "utf8");
    assert.equal(JSON.parse(bytes).status, "NOT_READY");
    assert.equal(fs.statSync(out).mode & 0o777, 0o600);
    assert.equal(run().status, 1);
    assert.equal(fs.readFileSync(out, "utf8"), bytes);
    fs.symlinkSync(a, path.join(tmp, "alias"));
    assert.equal(run(path.join(tmp, "alias")).status, 1);
    fs.writeFileSync(path.join(tmp, "large"), " ".repeat(1048577));
    assert.equal(run(path.join(tmp, "large")).status, 1);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
