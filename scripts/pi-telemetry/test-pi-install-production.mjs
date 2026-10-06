import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";

const installer = new URL("./install-pi-fleet-agent.sh", import.meta.url).pathname;
const agent = await import("./pi-fleet-agent.mjs");
function bash(code, args = [], env = process.env) {
  return spawnSync("/bin/bash", ["-c", `source "$1"; ${code}`, "bash", installer, ...args],
    { env, encoding: "utf8", timeout: 15000 });
}

test("installer and agent enforce the same upstream URL contract", () => {
  for (const value of [
    "https://hub.example", "https://hub.example/api-server",
    "https://hub.example/api-server/", "http://192.168.1.2:8080",
    "http://127.0.0.1:8080",
  ]) {
    assert.equal(bash('validate_api_url "$2"', [value]).status, 0, value);
    assert.equal(agent.assertApiUrl(value), value);
  }
  for (const value of [
    "https://user:TOP_SECRET@hub.example", "https://hub.example?ticket=TOP_SECRET",
    "https://hub.example/#TOP_SECRET", "https://hub.example/api",
    "https://hub.example/api-server/api/", "https://hub.example/%61pi",
    "https://hub.example/a%2fb", "https://hub.example/a//b",
    " https://hub.example", "https://hub.example\\a", "http://example.com",
    "file:///etc/passwd",
  ]) {
    const result = bash('validate_api_url "$2"', [value]);
    assert.notEqual(result.status, 0, value);
    assert.ok(!result.stderr.includes("TOP_SECRET"));
    assert.throws(() => agent.assertApiUrl(value));
  }
});

test("disabling TLS verification is rejected", () => {
  const result = bash('validate_api_url "$2"', ["https://hub.example"],
    { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED: "0" });
  assert.notEqual(result.status, 0);
  const previous = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  try {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    assert.throws(() => agent.assertApiUrl("https://hub.example"), /TLS verification/);
  } finally {
    if (previous === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previous;
  }
});

test("native entry gate rejects the x64 test host before installation", () => {
  if (process.platform === "linux" && process.arch === "arm64" &&
      Number(process.versions.node.split(".")[0]) >= 20) return;
  const result = bash('require_native_pi_runtime');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /requires Linux ARM64/);
});

test("directory preparation never reapplies private modes to shared parents", () => {
  const result = bash(`install() { printf '%s\\n' "$*"; };
    prepare_install_directories /fixture/config /fixture/state /usr/local/sbin /etc`);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /-m 700 \/fixture\/config \/fixture\/state/);
  assert.ok(!result.stdout.includes("/usr/local/sbin"));
  assert.ok(!result.stdout.includes(" /etc"));
});

test("symlinked installation parents are refused", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-install-parent-"));
  try {
    fs.symlinkSync("/tmp", path.join(dir, "link"));
    const result = bash('prepare_install_directories "$2/config" "$2/state" "$2/link" /etc', [dir]);
    assert.notEqual(result.status, 0);
    assert.ok(!fs.existsSync(path.join(dir, "config")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("help is non-mutating and never requires enrollment", () => {
  const result = spawnSync("/bin/bash", [installer, "--help"], { encoding: "utf8" });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /not production readiness/);
});

test("shared private roots and ancestor symlinks are rejected before chmod", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-parent-ancestor-"));
  try {
    fs.symlinkSync("/tmp", path.join(dir, "link"));
    for (const root of ["/etc", "/usr/local/sbin", path.join(dir, "link", "nested")]) {
      const result = bash('prepare_install_directories "$2" "$3/state" /usr/local/sbin /etc',
        [root, dir]);
      assert.notEqual(result.status, 0);
      assert.ok(!fs.existsSync(path.join(dir, "state")));
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("concurrent installer entry attempts cannot both hold the host lock", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-install-lock-"));
  fs.chmodSync(dir, 0o700);
  const child = spawn("/bin/bash", ["-c",
    'source "$1"; umask 077; acquire_install_lock "$2" || exit 1; echo LOCKED; sleep 2',
    "bash", installer, dir], { stdio: ["ignore", "pipe", "pipe"] });
  const ended = new Promise(resolve => child.once("close", resolve));
  try {
    await new Promise((resolve, reject) => {
      child.stdout.once("data", data => data.toString().includes("LOCKED") ? resolve() : reject(new Error("lock failed")));
      child.once("error", reject);
      child.once("exit", code => { if (code !== 0) reject(new Error("lock holder failed")); });
    });
    const contender = bash('umask 077; acquire_install_lock "$2"', [dir]);
    assert.notEqual(contender.status, 0);
    assert.match(contender.stderr, /in progress/);
    await ended;
    assert.equal(bash('umask 077; acquire_install_lock "$2"', [dir]).status, 0);
  } finally {
    child.kill();
    await ended;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Pi 2 refuses unknown flags and inline keys without reflecting them", () => {
  const pi2 = new URL("../spiderclaw-pi/install-pentest-pi.sh", import.meta.url).pathname;
  for (const option of ["--unexpected=TOP_SECRET", "--api-key=TOP_SECRET"]) {
    const result = spawnSync("/bin/bash", [pi2, option], { encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.ok(!(result.stdout + result.stderr).includes("TOP_SECRET"));
  }
  assert.equal(spawnSync("/bin/bash", [pi2, "--help"]).status, 0);
});
