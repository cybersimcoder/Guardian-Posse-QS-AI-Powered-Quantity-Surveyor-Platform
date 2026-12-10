import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assessTests, executeQualification, qualificationSteps } from "./nucleus-pcm-qualification.mjs";

const tap = (overrides = {}) => Object.entries({
  tests: 2, pass: 2, fail: 0, skipped: 0, todo: 0, cancelled: 0, ...overrides,
}).map(([key, value]) => `# ${key} ${value}`).join("\n");
const json = overrides => JSON.stringify({ success: true, numTotalTests: 2, numPassedTests: 2,
  numFailedTests: 0, numPendingTests: 0, numTodoTests: 0,
  testResults: [{ status: "passed", assertionResults: [{ status: "passed" }, { status: "passed" }] }],
  ...overrides });
test("never treats skipped, empty, failed, cancelled or malformed TAP as a pass", () => {
  assert.equal(assessTests("tap", tap(), 0).passed, true);
  for (const output of [tap({ tests: 0, pass: 0 }), tap({ skipped: 1 }), tap({ todo: 1 }),
    tap({ cancelled: 1 }), tap({ fail: 1 }), tap({ pass: 1 }), tap() + "\n# tests 2", ""]) {
    assert.equal(assessTests("tap", output, 0).passed, false);
  }
  assert.equal(assessTests("tap", tap(), 1).passed, false);
  assert.equal(assessTests("exit", "", null).passed, false);
});
test("requires actual passing assertions, not just a successful Vitest command", () => {
  assert.equal(assessTests("json", json({}), 0).passed, true);
  for (const output of [json({ numTotalTests: 0, numPassedTests: 0 }), json({ numPendingTests: 1 }),
    json({ numTodoTests: 1 }), json({ testResults: [] }), json({ success: false }),
    json({ testResults: [{ status: "passed", assertionResults: [{ status: "skipped" }] }] }),
    json({ numTotalTests: 3, numPassedTests: 3 }), "{}"]) {
    assert.equal(assessTests("json", output, 0).passed, false);
  }
});
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-qualification-gate-"));
  return { dir, clean: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
test("a complete fixture pass still cannot claim native, release or production acceptance", () => {
  const f = fixture();
  try {
    const result = executeQualification({ root: f.dir, output: f.dir, steps: [{ id: "test", format: "tap" }],
      snapshot: () => ({ sha256: "a", files: [] }), run: () => ({ status: 0, stdout: tap() }) });
    assert.equal(result.status, "WORKSPACE_CHECKS_PASSED_NATIVE_NOT_VERIFIED");
    assert.equal(result.productionReady, false);
    assert.equal(result.activationAuthorized, false);
    assert.equal(result.stagedReleaseContent, "NOT_VERIFIED");
    assert.equal(result.nativeMac, "NOT_VERIFIED");
    assert.equal(result.fileWorkspacePersistence, "NOT_VERIFIED");
    assert.equal(result.separateFileWorkspaceQualification, "pnpm run qualify:nucleus-file-workspace-db");
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.dir, "qualification.json"))).status, result.status);
    assert.throws(() => executeQualification({ root: f.dir, output: f.dir, steps: [{id:"test",format:"tap"}],
      snapshot: () => ({ sha256: "a" }), run: () => ({ status: 0, stdout: tap() }) }), /EEXIST/);
    assert.throws(() => executeQualification({ root: f.dir, output: f.dir, steps: [],
      snapshot() {}, run() {} }), /NO_CHECKS/);
  } finally { f.clean(); }
});
test("stops after the first failure and reports later checks unrun", () => {
  const f = fixture(); let calls = 0;
  try {
    const result = executeQualification({ root: f.dir, output: f.dir,
      steps: [{ id: "first", format: "tap" }, { id: "later", format: "exit" }],
      snapshot: () => ({ sha256: "a" }), run: () => { calls++; return { status: 0, stdout: "" }; } });
    assert.equal(calls, 1); assert.equal(result.status, "QUALIFICATION_FAILED");
    assert.deepEqual(result.checksNotRun, ["later"]);
  } finally { f.clean(); }
});
test("refuses a pass when selected source changes during qualification", () => {
  const f = fixture(); let snapshots = 0;
  try {
    const result = executeQualification({ root: f.dir, output: f.dir, steps: [{ id: "build", format: "exit" }],
      snapshot: () => ({ sha256: String(snapshots++) }), run: () => ({ status: 0 }) });
    assert.equal(result.status, "QUALIFICATION_FAILED");
    assert.equal(result.source.sourceUnchanged, false);
  } finally { f.clean(); }
});
test("required peer, recovery and credential tests cannot silently disappear", () => {
  const f = fixture();
  try {
    const src = path.join(f.dir, "lib/nucleus-sdk/src");
    fs.mkdirSync(src, { recursive: true });
    fs.writeFileSync(path.join(src, "unrelated.test.ts"), "");
    assert.throws(() => qualificationSteps(f.dir, f.dir), /MISSING_REQUIRED_SDK_TEST/);
  } finally { f.clean(); }
});
