import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const helper = path.join(scriptDir, "log-stream.mjs");

test("log stream rotates to a strict active-plus-one-backup bound and forwards bytes", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-log-stream-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, "service.log");
  const output = spawnSync(process.execPath, [
    helper, "--max-bytes=128", "--backups=1", log, "--",
    process.execPath, "-e",
    'for(let i=0;i<12;i++)process.stdout.write(String(i).padStart(2,"0")+"x".repeat(38)+"\\n")',
  ], { encoding: "utf8" });

  assert.equal(output.status, 0, output.stderr);
  assert.equal(output.stdout.length, 12 * 41);
  for (const file of [log, `${log}.1`]) {
    assert.ok(fs.statSync(file).size <= 128, `${file} exceeded the limit`);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  }
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
  assert.ok(fs.statSync(log).size + fs.statSync(`${log}.1`).size <= 256);
});

test("log stream preserves the child exit status for launchd supervision", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-log-stream-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = spawnSync(process.execPath, [
    helper, path.join(dir, "service.log"), "--",
    process.execPath, "-e", "process.exit(23)",
  ], { encoding: "utf8" });
  assert.equal(output.status, 23, output.stderr);
});

test("log stream refuses symlink active and rotated paths without touching their targets", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-log-stream-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, "keep.txt");
  const log = path.join(dir, "service.log");
  fs.writeFileSync(target, "preserve\n");
  fs.symlinkSync(target, log);
  let output = spawnSync(process.execPath, [
    helper, log, "--", process.execPath, "-e", 'process.stdout.write("must not write")',
  ], { encoding: "utf8" });
  assert.notEqual(output.status, 0);
  assert.equal(fs.readFileSync(target, "utf8"), "preserve\n");
  fs.unlinkSync(log);

  fs.writeFileSync(`${log}.1`, "preserve backup\n");
  fs.unlinkSync(`${log}.1`);
  fs.symlinkSync(target, `${log}.1`);
  output = spawnSync(process.execPath, [
    helper, "--max-bytes=128", log, "--", process.execPath, "-e", 'process.stdout.write("x".repeat(512))',
  ], { encoding: "utf8" });
  assert.notEqual(output.status, 0);
  assert.equal(fs.readFileSync(target, "utf8"), "preserve\n");

  fs.unlinkSync(log);
  fs.unlinkSync(`${log}.1`);
  fs.linkSync(target, log);
  output = spawnSync(process.execPath, [
    helper, log, "--", process.execPath, "-e", 'process.stdout.write("must not write")',
  ], { encoding: "utf8" });
  assert.notEqual(output.status, 0);
  assert.equal(fs.readFileSync(target, "utf8"), "preserve\n");
});

test("append mode uses the same bounded, no-follow log policy", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-log-stream-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, "update.log");
  const output = spawnSync(process.execPath, [
    helper, "--append", "--max-bytes=128", "--backups=1", log,
  ], { input: "update event\n".repeat(30), encoding: "utf8" });
  assert.equal(output.status, 0, output.stderr);
  assert.equal(output.stdout, "update event\n".repeat(30));
  assert.ok(fs.statSync(log).size <= 128);
  assert.ok(fs.statSync(`${log}.1`).size <= 128);
});

test("append mode safely recovers a stale lock left by an uncatchable exit", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-log-stream-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, "update.log");
  fs.writeFileSync(`${log}.lock`, "999999999\n", { mode: 0o600 });
  const output = spawnSync(process.execPath, [helper, "--append", log], {
    input: "recovered\n", encoding: "utf8",
  });
  assert.equal(output.status, 0, output.stderr);
  assert.equal(fs.readFileSync(log, "utf8"), "recovered\n");
  assert.equal(fs.existsSync(`${log}.lock`), false);
});

test("append mode refuses a second live writer", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-log-stream-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, "update.log");
  const first = spawn(process.execPath, [helper, "--append", log], {
    stdio: ["pipe", "ignore", "pipe"],
  });
  t.after(() => {
    if (first.exitCode === null) first.kill("SIGKILL");
  });
  for (let attempt = 0; attempt < 100 && !fs.existsSync(`${log}.lock`); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(fs.existsSync(`${log}.lock`), "first writer did not acquire its lock");

  const second = spawnSync(process.execPath, [helper, "--append", log], {
    input: "must not interleave\n", encoding: "utf8",
  });
  assert.notEqual(second.status, 0);
  assert.match(second.stderr, /already active/);

  first.stdin.end("single-writer\n");
  const code = await new Promise((resolve, reject) => {
    first.once("error", reject);
    first.once("close", resolve);
  });
  assert.equal(code, 0);
  assert.equal(fs.readFileSync(log, "utf8"), "single-writer\n");
});

test("launchd config delegates output without renaming launchd-owned stdout files", async () => {
  const installer = await readFile(path.join(scriptDir, "install-mac-hub.sh"), "utf8");
  const electronMain = await readFile(path.join(scriptDir, "macos-app/main.js"), "utf8");
  const reconnectPage = await readFile(path.join(scriptDir, "macos-app/reconnecting.html"), "utf8");
  const macGuide = await readFile(path.resolve(scriptDir, "../../docs/offline-edition/MACOS_APP.md"), "utf8");
  assert.equal((installer.match(/<string>\/dev\/null<\/string>/g) || []).length, 4);
  assert.match(installer, /log-stream\.mjs/);
  assert.match(installer, /launchd-hub\.log/);
  assert.match(installer, /launchd-tray\.log/);
  assert.doesNotMatch(installer, /Standard(?:Out|Error)Path[\s\S]{0,80}guardianposse-(?:hub|tray).*\.log/);
  assert.match(electronMain, /const GQS_PORT = 5173/);
  assert.match(reconnectPage, /localhost:5173/);
  assert.doesNotMatch(macGuide, /localhost:5000/);
  assert.match(macGuide, /scripts\/offline\/install\.sh/);
  assert.match(macGuide, /log-stream\.mjs/);
});

test("offline services, watchdog restarts, and update checks use bounded logs", async () => {
  const start = await readFile(path.join(scriptDir, "start.sh"), "utf8");
  const fullStart = await readFile(path.join(scriptDir, "start-hub-full.sh"), "utf8");
  const watchdog = await readFile(path.join(scriptDir, "hub-watchdog.sh"), "utf8");
  const updater = await readFile(path.join(scriptDir, "update-checker.sh"), "utf8");
  assert.match(start, /start_logged api-server env/);
  assert.match(start, /nucleus-encoder\.log/);
  assert.match(start, /nucleus-decoder\.log/);
  assert.match(start, /start_logged guardian-qs env/);
  assert.doesNotMatch(start, /\/tmp\/nucleus-(?:encoder|decoder)\.log/);
  assert.match(fullStart, /start_logged api-server env/);
  assert.match(fullStart, /start_logged guardian-qs env/);
  assert.match(watchdog, /log-stream\.mjs.*api-server\.log/);
  assert.match(watchdog, /log-stream\.mjs.*nucleus-encoder\.log/);
  assert.match(updater, /node "\$LOG_STREAM" --append "\$LOG_FILE"/);
});