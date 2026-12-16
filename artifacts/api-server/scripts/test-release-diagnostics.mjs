import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdtempSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import Reporter from "./release-progress-reporter.mjs";

const api = fileURLToPath(new URL("../", import.meta.url));
const reporterPath = fileURLToPath(new URL("./release-progress-reporter.mjs", import.meta.url));

test("every synchronous compression command has its own hard deadline", () => {
  const source = readFileSync(path.join(api, "src/services/compression/jobs.integration.test.ts"), "utf8");
  assert.match(source, /const commandDeadline = \{ timeout: 15_000, killSignal: "SIGKILL" as const \}/);
  const calls = [...source.matchAll(/execFileSync\(([\s\S]*?);/g)];
  assert.equal(calls.length, 5);
  for (const call of calls) assert.ok(call[1].includes("commandDeadline"), "unbounded synchronous command");
});

test("journal replay starts the CLI directly with kill and abort deadlines", () => {
  const source = readFileSync(path.join(api, "src/services/apiOperationJournal.postgres.test.ts"), "utf8");
  assert.match(source, /promisify\(execFile\)\(process\.execPath, \["--import", "tsx",/);
  assert.match(source, /timeout: 45_000, killSignal: "SIGKILL", signal: AbortSignal\.timeout\(45_000\)/);
});

test("a synchronous child that ignores termination is still deadline-bounded", () => {
  const started = Date.now();
  const result = spawnSync(process.execPath, ["-e", "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],
    { timeout: 200, killSignal: "SIGKILL", encoding: "utf8" });
  assert.equal(result.error?.code, "ETIMEDOUT");
  assert.equal(result.signal, "SIGKILL");
  assert.ok(Date.now() - started < 5000);
});

test("progress output escapes control characters and never serializes errors", t => {
  const lines = [];
  t.mock.method(console, "log", line => lines.push(line));
  const reporter = new Reporter();
  const module = { type: "module", relativeModuleId: "fixture.test.ts", state: () => "failed" };
  const task = { type: "test", module, fullName: "fixture\n\u001b[31m", result: () => ({ state: "failed" }) };
  reporter.onTestRunStart([{}]);
  reporter.onTestModuleQueued(module);
  reporter.onTestModuleCollected(module);
  reporter.onTestModuleStart(module);
  reporter.onHookStart({ entity: module, name: "beforeAll" });
  reporter.onHookEnd({ entity: module, name: "beforeAll" });
  reporter.onTestCaseReady(task);
  reporter.onTestCaseResult(task);
  reporter.onTestModuleEnd(module);
  reporter.onTestRunEnd([module], [new Error("private diagnostic")], "failed");
  const events = lines.map(line => JSON.parse(line.slice("[api-release] ".length)));
  assert.ok(lines.every(line => !line.includes("\n") && !line.includes("\u001b")));
  assert.equal(events.at(-1).completed, 1);
  assert.equal(events.at(-1).unhandledErrors, 1);
  assert.equal(lines.join("").includes("private diagnostic"), false);
});

for (const fails of [false, true]) {
  test(`real Vitest progress preserves a ${fails ? "failing" : "passing"} verdict`, () => {
    const root = mkdtempSync(path.join(tmpdir(), "release-progress-"));
    try {
      symlinkSync(path.join(api, "node_modules"), path.join(root, "node_modules"), "dir");
      writeFileSync(path.join(root, "vitest.config.mjs"), `export default { test: {
        include: ["fixture.test.mjs"], pool: "threads", maxWorkers: 1, fileParallelism: false,
        reporters: [${JSON.stringify(reporterPath)}]
      }};`);
      writeFileSync(path.join(root, "fixture.test.mjs"), `import {beforeAll,afterAll,test,expect} from "vitest";
        beforeAll(()=>{});afterAll(()=>{});test("fixture assertion",()=>expect(true).toBe(${!fails}));`);
      const result = spawnSync(process.execPath, [path.join(api, "node_modules/vitest/vitest.mjs"), "run", "--root", root],
        { cwd: api, encoding: "utf8", timeout: 20000, killSignal: "SIGKILL" });
      assert.equal(result.error, undefined);
      assert.equal(result.status, fails ? 1 : 0, result.stdout + result.stderr);
      const events = result.stdout.split("\n").filter(line => line.startsWith("[api-release] "))
        .map(line => JSON.parse(line.slice("[api-release] ".length)));
      const phases = events.map(event => event.phase);
      for (const phase of ["file-queued", "file-collected", "file-start", "hook-start", "hook-end", "test-start", "test-end", "file-end", "run-end"])
        assert.ok(phases.includes(phase), `missing ${phase}: ${result.stdout} ${result.stderr}`);
      assert.equal(events.at(-1).completed, 1);
      assert.equal(events.at(-1).reason, fails ? "failed" : "passed");
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}
