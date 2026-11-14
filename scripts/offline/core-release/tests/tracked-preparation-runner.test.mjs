import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { trackedPreparationRunner } from "../tracked-preparation-runner.mjs";
import { runReviewedPreparation } from "../run-compiled-cli-preparation.mjs";

function fixture(t, source) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-tracked-preparation-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const name of ["source", "home", "tmp", "config", "cache", "data", "state", "store"])
    fs.mkdirSync(path.join(root, name), { mode: 0o700 });
  const script = path.join(root, "fixture.cjs");
  fs.writeFileSync(script, source);
  return { root, script, log: path.join(root, "private.log") };
}
test("tracked runner uses the same stripped package-manager environment and bounded private log", async t => {
  const f = fixture(t, `console.log(JSON.stringify({
    home:process.env.HOME, preload:process.env.NODE_OPTIONS??null,
    scripts:process.env.npm_config_ignore_scripts, hooks:process.env.npm_config_ignore_pnpmfile}));`);
  const runner = trackedPreparationRunner();
  const text = await runner.run(f.script, [], f.root, f.log, 3000);
  const value = JSON.parse(text);
  assert.equal(value.home, path.join(f.root, "home"));
  assert.equal(value.preload, null);
  assert.equal(value.scripts, "true"); assert.equal(value.hooks, "true");
  assert.equal(fs.readFileSync(f.log, "utf8"), text);
  assert.equal(fs.statSync(f.log).mode & 0o777, 0o600);
});
test("tracked runner abort prevents all subsequent process starts", async t => {
  const f = fixture(t, "throw Error('MUST_NOT_START');");
  const runner = trackedPreparationRunner();
  runner.abort();
  await assert.rejects(runner.run(f.script, [], f.root, f.log), /PREPARATION_ABORTED/);
  assert.equal(fs.existsSync(f.log), false);
});
test("tracked runner abort terminates its active private child group and preserves the log", async t => {
  const f = fixture(t, `require('fs').writeFileSync('child.pid',String(process.pid));
    console.log('FIXTURE_STARTED');setInterval(()=>{},1000);`);
  const runner = trackedPreparationRunner();
  t.after(() => runner.abort());
  const outcome = assert.rejects(runner.run(f.script, [], f.root, f.log, 10000), /PREPARATION_ABORTED/);
  const pidFile = path.join(f.root, "source/child.pid"), deadline = Date.now() + 5000;
  while (!fs.existsSync(pidFile) && Date.now() < deadline)
    await new Promise(resolve => setTimeout(resolve, 20));
  assert.ok(fs.existsSync(pidFile));
  const pid = Number(fs.readFileSync(pidFile, "utf8"));
  runner.abort();
  await outcome;
  assert.throws(() => process.kill(-pid, 0), { code: "ESRCH" });
  assert.ok(fs.existsSync(f.log));
});
test("tracked runner preserves a bounded log on timeout or excessive output", async t => {
  for (const [source, reason] of [["setInterval(()=>{},1000);", /PNPM_TIMEOUT/],
    ["process.stdout.write('x'.repeat(2*1024*1024));setInterval(()=>{},1000);", /PNPM_OUTPUT_LIMIT/]]) {
    const f = fixture(t, source);
    const runner = trackedPreparationRunner();
    t.after(() => runner.abort());
    await assert.rejects(runner.run(f.script, [], f.root, f.log,
      reason.source === "PNPM_TIMEOUT" ? 100 : 3000), reason);
    assert.ok(fs.statSync(f.log).size <= 1024 * 1024);
  }
});
test("reviewed entry exposes no runtime bypass and removes temporary signal handlers after refusal", async () => {
  const before = ["SIGINT", "SIGTERM"].map(s => process.listenerCount(s));
  await assert.rejects(runReviewedPreparation(["--runtime-bypass"]), /INVALID_ARGUMENT/);
  assert.deepEqual(["SIGINT", "SIGTERM"].map(s => process.listenerCount(s)), before);
});
