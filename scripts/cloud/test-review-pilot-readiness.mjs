import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { analyzeJavascript, summarize } from "./review-pilot-readiness.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const cli = path.join(root, "scripts/cloud/review-pilot-readiness.mjs");
const release = path.join(root, "generated-artifacts/gp-cloud-signing-candidate-20261114");

test("syntax inventory locates ordered startup callbacks, SQL and routes without evaluating code", () => {
  const source = `const marker = "CREATE TABLE IF NOT EXISTS sandbox_records (id INT)";
    const key = process.env.GP_AUTH_MODE;
    function start() {
      step("telemetry", async () => { await import("./telemetry.mjs"); });
      step("schema", async () => { await import("./schema.mjs"); });
      setInterval(() => {}, 30000);
    }
    router.post("/platform/setup", guard, async () => {});
    throw new Error("MUST_NOT_EVALUATE");`;
  const result = analyzeJavascript("dist/index.mjs", source);
  assert.deepEqual(result.startupSteps.map(step => step.name), ["telemetry", "schema"]);
  assert.deepEqual(result.startupSteps.map(step => step.imports),
    [["./telemetry.mjs"], ["./schema.mjs"]]);
  assert.equal(result.environmentReads[0].name, "GP_AUTH_MODE");
  assert.deepEqual(result.tableNamesObserved, ["sandbox_records"]);
  assert.equal(result.routeDeclarations[0].path, "/platform/setup");
  assert.equal(result.routeDeclarations[0].handlerArguments, 2);
  assert.equal(result.timers[0].call, "setInterval");
  assert.equal(result.metadataOnly, true);
});

test("invalid or oversized source is rejected and never evaluated", () => {
  assert.throws(() => analyzeJavascript("bad.mjs", "const = ;"), /Cannot parse/);
  assert.throws(() => analyzeJavascript("large.mjs", "x".repeat(16 * 1024 * 1024 + 1)),
    /oversized/);
});

test("summary does not claim route authorization, schema completeness or startup readiness", () => {
  const result = summarize([analyzeJavascript("dist/index.mjs", 'step("x",()=>{});')],
    { publisherSignatureVerified: true, payloadSha256: "fixture" });
  assert.equal(result.status, "REVIEW_COMPLETE_NOT_READY_TO_ACTIVATE");
  assert.equal(result.applicationStarted, false);
  assert.equal(result.databaseChanged, false);
  assert.equal(result.releaseCodeExecuted, false);
  assert(result.limitations.some(note => note.includes("not a resolved authorization matrix")));
});

test("exact signed release yields expected static inventory without app execution", () => {
  const directory = fs.mkdtempSync(path.join(root, "generated-artifacts/review-fixture-"));
  try {
    const output = path.join(directory, "inventory.json");
    const run = spawnSync("node", [cli, release, output], {
      cwd: root, encoding: "utf8", timeout: 120000, maxBuffer: 1024 * 1024,
    });
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.equal(report.publisherSignatureVerified, true);
    assert.equal(report.manifestSha256,
      "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c");
    const entry = report.files.find(file => file.file === "dist/index.mjs");
    assert(entry);
    assert.equal(entry.sha256, "0302e6c867ac92250be4a01d468499b3aa62195d9e74780eaa5e923b2ca614f1");
    assert.equal(entry.startupSteps[0].name, "piTelemetryIncidentScheduler");
    assert(entry.startupSteps.some(step => step.name === "migrateLapSchema"));
    assert(entry.startupSteps.some(step => step.name === "startRelay"));
    assert.equal(report.applicationStarted, false);
    assert.equal(report.databaseChanged, false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("review output outside the ignored directory is rejected before writing", () => {
  const output = path.join(os.tmpdir(), "review-should-not-exist-" + process.pid + ".json");
  const run = spawnSync("node", [cli, release, output], {
    cwd: root, encoding: "utf8", timeout: 120000, maxBuffer: 1024 * 1024,
  });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /Review output must stay in ignored generated-artifacts/);
  assert.equal(fs.existsSync(output), false);
});
