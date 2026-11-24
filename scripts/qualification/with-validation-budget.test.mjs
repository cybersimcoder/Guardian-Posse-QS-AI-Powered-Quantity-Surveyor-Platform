import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "validation budget "));
  const script = path.join(root, "scripts/qualification/with-validation-budget.sh");
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.copyFileSync(new URL("./with-validation-budget.sh", import.meta.url), script);
  const children = [];
  t.after(async () => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    }
    await Promise.all(children.map(child => child.done));
    fs.rmSync(root, { recursive: true, force: true });
  });
  function run(args) {
    const child = spawn("bash", [script, ...args], { cwd: root });
    children.push(child);
    child.output = "";
    child.stdout.on("data", data => { child.output += data; });
    child.stderr.on("data", data => { child.output += data; });
    child.done = new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("close", (code, signal) => resolve({ code, signal }));
    });
    return child;
  }
  const hold = name => run(["--", process.execPath, "-e", `
    const fs = require("node:fs");
    fs.writeFileSync(${JSON.stringify(path.join(root, name))}, String(process.pid));
    const timer = setInterval(() => {
      if (fs.existsSync(${JSON.stringify(path.join(root, "release"))})) clearInterval(timer);
    }, 20);
  `]);
  return { root, run, hold };
}

async function until(check) {
  const end = Date.now() + 10_000;
  while (!check()) {
    assert.ok(Date.now() < end, "fixture did not become ready within ten seconds");
    await delay(20);
  }
}

test("preserves arguments, output, working directory, and failing status", async t => {
  const h = fixture(t);
  const child = h.run(["--", process.execPath, "-e",
    'console.log(process.cwd(), JSON.stringify(process.argv.slice(1))); process.exit(23)',
    "argument with spaces", "; exit 0"]);
  assert.equal((await child.done).code, 23);
  assert.ok(child.output.includes(h.root));
  assert.ok(child.output.includes('["argument with spaces","; exit 0"]'));
});

test("runs at most two commands and releases a slot for queued checks", async t => {
  const h = fixture(t);
  const first = h.hold("first"), second = h.hold("second");
  await until(() => fs.existsSync(path.join(h.root, "first")) && fs.existsSync(path.join(h.root, "second")));
  const third = h.run(["--", process.execPath, "-e", 'console.log("third ran")']);
  await until(() => third.output.includes("Waiting"));
  await delay(100);
  assert.ok(!third.output.includes("third ran"));
  fs.writeFileSync(path.join(h.root, "release"), "");
  for (const child of [first, second, third]) assert.equal((await child.done).code, 0);
  assert.ok(third.output.includes("third ran"));
});

test("queue timeout fails without executing the requested command", async t => {
  const h = fixture(t);
  h.hold("first"); h.hold("second");
  await until(() => fs.existsSync(path.join(h.root, "first")) && fs.existsSync(path.join(h.root, "second")));
  const child = h.run(["--wait-seconds", "1", "--", "sh", "-c", "echo must-not-run"]);
  assert.equal((await child.done).code, 75);
  assert.match(child.output, /Queue deadline exceeded/);
  assert.ok(!child.output.includes("must-not-run"));
});

test("execution timeout fails and terminates descendants", async t => {
  const h = fixture(t);
  const marker = path.join(h.root, "escaped");
  const child = h.run(["--run-seconds", "1", "--", "sh", "-c",
    `sleep 2; echo escaped > '${marker}'`]);
  assert.equal((await child.done).code, 124);
  assert.match(child.output, /Execution deadline exceeded/);
  await delay(1200);
  assert.equal(fs.existsSync(marker), false);
});

test("cancellation terminates the running check and releases its slot", async t => {
  const h = fixture(t);
  const first = h.hold("first"), second = h.hold("second");
  await until(() => fs.existsSync(path.join(h.root, "first")) && fs.existsSync(path.join(h.root, "second")));
  first.kill("SIGTERM");
  assert.equal((await first.done).code, 143);
  const pid = Number(fs.readFileSync(path.join(h.root, "first"), "utf8"));
  assert.throws(() => process.kill(pid, 0), /ESRCH/);
  const next = h.run(["--wait-seconds", "1", "--", "true"]);
  assert.equal((await next.done).code, 0);
  second.kill("SIGTERM");
  assert.equal((await second.done).code, 143);
});

test("rejects missing commands and invalid deadlines", async t => {
  const h = fixture(t);
  for (const args of [[], ["--run-seconds", "0", "--", "true"], ["--wait-seconds", "invalid", "--", "true"]]) {
    assert.equal((await h.run(args).done).code, 64);
  }
});
