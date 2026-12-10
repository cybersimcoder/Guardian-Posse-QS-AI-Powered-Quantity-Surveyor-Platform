import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assessWorkspace, fixtureEnvironment, CORE_TESTS, VIDEO_TESTS } from "./nucleus-file-workspace-qualification.mjs";

const report = (names = CORE_TESTS, overrides = {}) => JSON.stringify({
  success: true, numTotalTests: names.length, numPassedTests: names.length,
  numFailedTests: 0, numPendingTests: 0, numTodoTests: 0,
  testResults: [{ status: "passed", assertionResults: names.map(title => ({ title, status: "passed" })) }],
  ...overrides,
});

test("child environment allows no inherited DB, libpq, node or integration settings", () => {
  const env = fixtureEnvironment("/private/fixture", "/native/tools");
  assert.deepEqual(Object.keys(env).sort(), ["CI", "HOME", "LANG", "NODE_ENV", "NO_COLOR", "PATH", "TMPDIR"]);
  assert.equal(env.HOME, "/private/fixture");
  assert.equal(env.PATH, "/native/tools");
  for (const key of ["DATABASE_URL", "PGHOST", "PGPASSWORD", "PGSERVICE", "PGSERVICEFILE",
    "PGPASSFILE", "PGOPTIONS", "NODE_OPTIONS", "BASH_ENV", "SESSION_SECRET", "ADMIN_KEY"])
    assert.equal(env[key], undefined);
});

test("requires every NC2 persistence assertion and never accepts skipped cases", () => {
  assert.equal(assessWorkspace(report(), 0).passed, true);
  for (const data of ["", "{}", report(CORE_TESTS.slice(1)), report(["unrelated"]),
    report(CORE_TESTS, { numPendingTests: 1 }), report(CORE_TESTS, { numTodoTests: 1 }),
    report(CORE_TESTS, { numFailedTests: 1 }), report(CORE_TESTS, { testResults: [{
      status: "passed", assertionResults: CORE_TESTS.map(title => ({ title, status: "skipped" })),
    }] })]) assert.equal(assessWorkspace(data, 0).passed, false);
  for (const code of [1, null]) assert.equal(assessWorkspace(report(), code).passed, false);
});

test("video is a separate fail-closed qualification, never an NC2 pass", () => {
  assert.equal(assessWorkspace(report(VIDEO_TESTS), 0, true).passed, true);
  assert.equal(assessWorkspace(report(VIDEO_TESTS), 0).passed, false);
  assert.equal(assessWorkspace(report(), 0, true).passed, false);
  assert.equal(assessWorkspace(report(VIDEO_TESTS, { numPendingTests: 1 }), 0, true).passed, false);
  assert.deepEqual(assessWorkspace("Video qualification requires isolated FFmpeg/ffprobe", 1, true),
    { passed: false, reason: "UNSUPPORTED_ISOLATED_FFMPEG_TARGET" });
});

test("missing native tools fail with a retained report instead of a green skip", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const result = spawnSync(process.execPath, ["scripts/qualification/nucleus-file-workspace-qualification.mjs"], {
    cwd: root, encoding: "utf8", timeout: 10_000,
    env: { PATH: "/no-native-tools", DATABASE_URL: "postgresql://must-not-connect.invalid/canary",
      PGHOST: "must-not-connect.invalid", PGPASSWORD: "synthetic-canary",
      NODE_OPTIONS: "", BASH_ENV: "/must-not-source" },
  });
  assert.equal(result.status, 1);
  const summary = JSON.parse(result.stdout);
  try {
    assert.equal(summary.status, "QUALIFICATION_FAILED");
    assert.equal(summary.assessment.passed, false);
    assert.equal(summary.productionReady, false);
    assert.equal(summary.video, "NOT_RUN_SEPARATE_QUALIFICATION_REQUIRED");
    assert.ok(fs.existsSync(path.join(root, summary.report)));
    assert.doesNotMatch(fs.readFileSync(path.join(root, path.dirname(summary.report), "fixture.log"), "utf8"),
      /synthetic-canary|must-not-connect/);
  } finally {
    fs.rmSync(path.join(root, path.dirname(summary.report)), { recursive: true, force: true });
  }
});
