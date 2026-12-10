import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("./with-prepared-release.sh", import.meta.url));
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "release-preparation-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, "scripts/qualification");
  fs.mkdirSync(dir, { recursive: true });
  const wrapper = path.join(dir, "with-prepared-release.sh");
  fs.copyFileSync(source, wrapper);
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(root, "inputs"), "synthetic-source-one");
  // No real builds, keys, databases or network; only the maintained shell
  // orchestration and real OS lock run against this owned temporary fixture.
  fs.writeFileSync(path.join(bin, "pnpm"), `#!${process.execPath}
const fs = require("node:fs");
if (process.argv.includes("build:sovereign-release")) {
  fs.appendFileSync("builds", "build\\n");
  if (fs.existsSync("fail-build")) process.exit(9);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30);
  fs.copyFileSync("inputs", "prepared");
} else {
  const matches = !fs.existsSync("fail-check") && fs.existsSync("prepared")
    && fs.readFileSync("prepared","utf8") === fs.readFileSync("inputs","utf8");
  process.exit(matches ? 0 : 1);
}
`, { mode: 0o700 });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const command = [process.execPath, "-e", 'require("node:fs").appendFileSync("commands","ran\\n")'];
  return {
    root, wrapper, env, command,
    run: (...args) => spawnSync("bash", [wrapper, ...args], { env, cwd: root, encoding: "utf8" }),
    read: file => fs.readFileSync(path.join(root, file), "utf8"),
    write: (file, text = "") => fs.writeFileSync(path.join(root, file), text),
    exists: file => fs.existsSync(path.join(root, file)),
  };
}

test("prepares stale inputs once and reuses verified outputs until source changes", t => {
  const f = fixture(t);
  assert.equal(f.run(...f.command).status, 0);
  assert.equal(f.run(...f.command).status, 0);
  assert.equal(f.read("builds"), "build\n");
  f.write("inputs", "synthetic-source-two");
  assert.equal(f.run(...f.command).status, 0);
  assert.equal(f.read("builds"), "build\nbuild\n");
  assert.equal(f.read("commands"), "ran\nran\nran\n");
});

test("concurrent checks share exactly one preparation build", async t => {
  const f = fixture(t);
  const results = await Promise.all(Array.from({ length: 5 }, () => new Promise((resolve, reject) => {
    const child = spawn("bash", [f.wrapper, ...f.command], { cwd: f.root, env: f.env, stdio: "ignore" });
    child.on("error", reject);
    child.on("exit", resolve);
  })));
  assert.deepEqual(results, [0, 0, 0, 0, 0]);
  assert.equal(f.read("builds"), "build\n");
  assert.equal(f.read("commands"), "ran\n".repeat(5));
});

test("failed build blocks the requested command and releases the lock for a retry", t => {
  const f = fixture(t);
  f.write("fail-build");
  assert.equal(f.run(...f.command).status, 9);
  assert.equal(f.exists("commands"), false);
  fs.unlinkSync(path.join(f.root, "fail-build"));
  assert.equal(f.run(...f.command).status, 0);
  assert.equal(f.read("builds"), "build\nbuild\n");
});

test("a nominally successful build cannot hide a failed output recheck", t => {
  const f = fixture(t);
  f.write("fail-check");
  assert.equal(f.run(...f.command).status, 1);
  assert.equal(f.exists("commands"), false);
});

test("preserves the requested command's failing exit code", t => {
  const f = fixture(t);
  assert.equal(f.run(process.execPath, "-e", "process.exit(17)").status, 17);
});

test("does not reinterpret command arguments as shell input", t => {
  const f = fixture(t);
  const literal = "; touch unexpected-file";
  assert.equal(f.run(process.execPath, "-e", 'require("node:fs").writeFileSync("argument",process.argv[1])', literal).status, 0);
  assert.equal(f.read("argument"), literal);
  assert.equal(f.exists("unexpected-file"), false);
});

test("requires an explicit command before any preparation", t => {
  const f = fixture(t);
  assert.equal(f.run().status, 64);
  assert.equal(f.exists("builds"), false);
});

test("lock acquisition failure blocks preparation and the requested check", t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, "bin/flock"), "#!/bin/sh\nexit 1\n", { mode: 0o700 });
  const result = f.run(...f.command);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Could not acquire release preparation lock/);
  assert.equal(f.exists("builds"), false);
  assert.equal(f.exists("commands"), false);
});
