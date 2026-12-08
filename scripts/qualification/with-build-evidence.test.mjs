import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

test("configured build consumers prepare outside their approved execution budgets", () => {
  const config = fs.readFileSync(new URL("../../.replit", import.meta.url), "utf8");
  for (const name of ["test", "enclave-monitor", "pi-bundle-freshness"]) {
    const workflow = config.split("[[workflows.workflow]]")
      .find(section => section.includes(`name = "${name}"`));
    assert.ok(workflow, `missing workflow ${name}`);
    const budget = name === "test" ? "--exclusive --run-seconds 3600 " : "";
    assert.match(workflow, new RegExp(`args = "timeout --signal=TERM --kill-after=15s 6600s bash scripts/qualification/with-build-evidence\\.sh (?:--exclusive )?(?:--api-release )?bash scripts/qualification/with-validation-budget\\.sh ${budget}-- `));
    if (name === "test") assert.match(workflow, /--exclusive --api-release bash scripts\/qualification\/with-validation-budget.sh/);
  }
});

function fixture(t, fail = "", brokenState = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "validation-evidence-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "scripts/qualification"), { recursive: true });
  fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
  fs.writeFileSync(path.join(root, "scripts/offline/prepare-catalog-postgres-fixture.sh"), `#!/usr/bin/env bash
set -euo pipefail
sleep 1.2
echo prepared >> "$EVIDENCE_TEST_ROOT/catalog-prepared"
`);
  fs.mkdirSync(path.join(root, "bin"));
  fs.copyFileSync(new URL("./with-build-evidence.sh", import.meta.url),
    path.join(root, "scripts/qualification/with-build-evidence.sh"));
  fs.copyFileSync(new URL("./with-validation-budget.sh", import.meta.url),
    path.join(root, "scripts/qualification/with-validation-budget.sh"));
  fs.mkdirSync(path.join(root, "artifacts/api-server/node_modules/.bin"), { recursive: true });
  fs.writeFileSync(path.join(root, "artifacts/api-server/node_modules/.bin/tsx"), `#!/usr/bin/env bash
set -euo pipefail
if [[ "$EVIDENCE_TEST_BROKEN" == yes ]]; then exit 2; fi
if [[ -f "$EVIDENCE_TEST_ROOT/ready" ]]; then exit 0; fi
exit 10
`, { mode: 0o700 });
  fs.writeFileSync(path.join(root, "bin/pnpm"), `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "$EVIDENCE_TEST_ROOT/commands"
if [[ -n "$EVIDENCE_TEST_FAIL" && "$*" == *"$EVIDENCE_TEST_FAIL"* ]]; then exit 23; fi
if [[ "$*" == "run sovereign:integrity:check" ]]; then touch "$EVIDENCE_TEST_ROOT/ready"; fi
`, { mode: 0o700 });
  const run = (command = 'test -f ready && echo checked >> body; sleep 0.1', exclusive = false, apiRelease = false) => new Promise(resolve => {
    const child = spawn("bash", ["scripts/qualification/with-build-evidence.sh",
      ...(exclusive ? ["--exclusive"] : []), ...(apiRelease ? ["--api-release"] : []), "sh", "-c",
      command], {
      cwd: root, env: { PATH: `${root}/bin:${process.env.PATH}`, EVIDENCE_TEST_ROOT: root,
        EVIDENCE_TEST_FAIL: fail, EVIDENCE_TEST_BROKEN: brokenState ? "yes" : "no" },
      stdio: "ignore",
    });
    child.on("error", error => resolve({ error }));
    child.on("exit", code => resolve({ code }));
  });
  const commands = () => fs.existsSync(path.join(root, "commands"))
    ? fs.readFileSync(path.join(root, "commands"), "utf8").trim().split("\n") : [];
  return { root, run, commands };
}

async function awaitMarker(root, name) {
  for (let attempt = 0; attempt < 300; attempt++) {
    if (fs.existsSync(path.join(root, name))) return;
    await delay(10);
  }
  assert.fail(`Timed out waiting for ${name}`);
}

test("readers cannot observe temporary changes from an exclusive tamper suite", async t => {
  const h = fixture(t);
  fs.writeFileSync(path.join(h.root, "ready"), "");
  const writer = h.run("touch tampered writer-started; sleep 0.3; rm tampered", true);
  await awaitMarker(h.root, "writer-started");
  const reader = h.run("test ! -f tampered && echo checked >> body");
  assert.deepEqual(await Promise.all([writer, reader]), [{ code: 0 }, { code: 0 }]);
  assert.equal(fs.readFileSync(path.join(h.root, "body"), "utf8"), "checked\n");
  assert.deepEqual(h.commands(), []);
});

test("an exclusive tamper suite waits for an existing reader to finish", async t => {
  const h = fixture(t);
  fs.writeFileSync(path.join(h.root, "ready"), "");
  const reader = h.run("touch reader-active reader-started; sleep 0.3; test ! -f tampered && rm reader-active");
  await awaitMarker(h.root, "reader-started");
  const writer = h.run("test ! -f reader-active && touch tampered; sleep 0.1; rm tampered", true);
  assert.deepEqual(await Promise.all([reader, writer]), [{ code: 0 }, { code: 0 }]);
  assert.deepEqual(h.commands(), []);
});

test("build-lock waiting does not consume the original check execution deadline", async t => {
  const h = fixture(t);
  fs.writeFileSync(path.join(h.root, "ready"), "");
  const writer = h.run("touch writer-started; sleep 1.4", true);
  await awaitMarker(h.root, "writer-started");
  const reader = h.run("bash scripts/qualification/with-validation-budget.sh --run-seconds 1 -- sh -c 'echo checked >> body'");
  assert.deepEqual(await Promise.all([writer, reader]), [{ code: 0 }, { code: 0 }]);
  assert.equal(fs.readFileSync(path.join(h.root, "body"), "utf8"), "checked\n");
});

test("API fixture compilation completes before the unchanged execution deadline starts", async t => {
  const h = fixture(t);
  fs.writeFileSync(path.join(h.root, "ready"), "");
  assert.deepEqual(await h.run(
    "bash scripts/qualification/with-validation-budget.sh --run-seconds 1 -- sh -c 'test -f catalog-prepared && echo checked >> body'",
    true, true), { code: 0 });
  assert.equal(fs.readFileSync(path.join(h.root, "body"), "utf8"), "checked\n");
});

test("background descendants cannot retain the parent's evidence lock", async t => {
  const h = fixture(t);
  fs.writeFileSync(path.join(h.root, "ready"), "");
  assert.deepEqual(await h.run("sleep 5 & echo $! > daemon", true), { code: 0 });
  const pid = Number(fs.readFileSync(path.join(h.root, "daemon"), "utf8"));
  try {
    const result = await Promise.race([
      h.run(),
      delay(1500).then(() => ({ code: "lock retained by descendant" })),
    ]);
    assert.deepEqual(result, { code: 0 });
  } finally {
    try { process.kill(pid, "SIGTERM"); } catch { /* already stopped */ }
  }
});

test("missing evidence is prepared in producer order before the original check", async t => {
  const h = fixture(t);
  assert.deepEqual(await h.run(), { code: 0 });
  assert.deepEqual(h.commands(), [
    "--filter @guardian-posse/nucleus-sdk run build",
    "--filter @workspace/guardianposse-grid run build",
    "--filter @workspace/ai-governance-evidence run build",
    "--filter @workspace/guardian-qs run build",
    "--filter @workspace/api-server run enclave:sbom",
    "--filter @workspace/api-server run build",
    "run sovereign:integrity", "run sovereign:integrity:check",
  ]);
  assert.equal(fs.readFileSync(path.join(h.root, "body"), "utf8"), "checked\n");
});

test("fresh evidence is shared by concurrent validations without rebuilding", async t => {
  const h = fixture(t);
  assert.deepEqual(await Promise.all([h.run(), h.run(), h.run()]), [{ code: 0 }, { code: 0 }, { code: 0 }]);
  assert.equal(h.commands().filter(c => c.includes("nucleus-sdk")).length, 1);
  assert.equal(fs.readFileSync(path.join(h.root, "body"), "utf8").trim().split("\n").length, 3);
  assert.deepEqual(await h.run(), { code: 0 });
  assert.equal(h.commands().length, 8);
});

test("build and final inventory failures propagate and never run the check", async t => {
  for (const fail of ["@workspace/api-server run build", "sovereign:integrity:check"]) {
    const h = fixture(t, fail);
    assert.deepEqual(await h.run(), { code: 23 });
    assert.equal(fs.existsSync(path.join(h.root, "body")), false);
    assert.equal(fs.existsSync(path.join(h.root, "ready")), false);
  }
});

test("original check failures and evidence changes during checks are not hidden", async t => {
  const h = fixture(t);
  assert.deepEqual(await h.run("exit 17"), { code: 17 });
  assert.deepEqual(await h.run("rm ready"), { code: 10 });
  assert.equal(h.commands().filter(c => c.includes("nucleus-sdk")).length, 1);
});

test("a broken readiness tool is not interpreted as permission to rebuild", async t => {
  const h = fixture(t, "", true);
  assert.deepEqual(await h.run(), { code: 2 });
  assert.deepEqual(h.commands(), []);
  assert.equal(fs.existsSync(path.join(h.root, "body")), false);
});

test("an unavailable declared runner fails before builds or validation", async t => {
  const h = fixture(t);
  fs.rmSync(path.join(h.root, "artifacts/api-server/node_modules/.bin/tsx"));
  assert.deepEqual(await h.run(), { code: 127 });
  assert.deepEqual(h.commands(), []);
});
