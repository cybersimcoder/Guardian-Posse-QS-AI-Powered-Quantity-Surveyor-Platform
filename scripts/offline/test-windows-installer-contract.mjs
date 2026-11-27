import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (file) => readFileSync(path.join(root, file), "utf8");

test("root preinstall is cross-platform and rejects the wrong manager without deleting files", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "gp-preinstall-"));
  try {
    for (const name of ["package-lock.json", "yarn.lock"]) writeFileSync(path.join(directory, name), "synthetic");
    const script = path.join(root, "scripts/workspace-preinstall.mjs");
    const rejected = spawnSync(process.execPath, [script], { cwd: directory,
      env: { npm_config_user_agent: "npm/fixture" }, encoding: "utf8" });
    assert.equal(rejected.status, 1);
    assert.ok(existsSync(path.join(directory, "yarn.lock")));
    const accepted = spawnSync(process.execPath, [script], { cwd: directory,
      env: { npm_config_user_agent: "pnpm/fixture" }, encoding: "utf8" });
    assert.equal(accepted.status, 0, accepted.stderr);
    assert.ok(!existsSync(path.join(directory, "yarn.lock")));
    assert.equal(JSON.parse(read("package.json")).scripts.preinstall, "node scripts/workspace-preinstall.mjs");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("PowerShell 5.1 BOM config writes and verifies an honest NOT_READY receipt", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "gp-bom-receipt-"));
  try {
    const config = path.join(directory, "config.json");
    const output = path.join(directory, "receipt.json");
    writeFileSync(config, "\uFEFF" + JSON.stringify({ installer: "synthetic-windows",
      releaseVersion: "fixture", targetArchitecture: "win32/x64", bundleDigest: "sha256:fixture",
      dependencies: [], readiness: { api: { required: true, ready: false } } }));
    const result = spawnSync(process.execPath,
      [path.join(root, "scripts/offline/installation-receipt.mjs"), "write", "--config", config, "--output", output],
      { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const verified = spawnSync(process.execPath,
      [path.join(root, "scripts/offline/verify-installation-receipt.mjs"), "verify", "--file", output,
        "--expected-architecture", "win32/x64"], { encoding: "utf8" });
    assert.equal(verified.status, 2, verified.stderr);
    assert.match(verified.stdout, /NOT_READY/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("installer policy forbids floating tools, unsafe downloads, forced schema and gate bypass", () => {
  const install = read("scripts/offline/install-windows.ps1");
  assert.match(install, /policy\.engines\.node/);
  assert.match(install, /policy\.engines\.pnpm/);
  assert.match(install, /--frozen-lockfile/);
  assert.doesNotMatch(install, /pnpm@latest|Invoke-Expression|DownloadString|OllamaSetup\.exe|--force\b/);
  assert.doesNotMatch(install, /Write-(?:Host|Info|Ok).*:\s*\$DbUrl|Write-(?:Host|Info|Ok).*\$DatabaseUrl/);
  assert.match(install, /Set-EnvVar "SESSION_SECRET"/);
  const controller = read("scripts/offline/windows-hub-control.mjs");
  assert.match(controller, /MANAGED_WINDOWS_EXECUTION_BLOCKED_APPLICATION_TEARDOWN_NOT_QUALIFIED/);
  const hub = read("scripts/offline/install-windows-hub.ps1");
  assert.doesNotMatch(hub, /-Profile\s+Any|Invoke-Expression|DownloadString/);
  assert.match(hub, /-RemoteAddress LocalSubnet/);
  assert.match(hub, /-Profile\s+Private,Domain/);
});

test("online guidance and operator manual describe the same explicit mutation gates", () => {
  const guidance = JSON.parse(read("config/hub-platform-guidance.json")).windows;
  const manual = read("docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md");
  const fresh = guidance.steps.find((step) => step.label.startsWith("Fresh base"));
  assert.match(fresh.command, /-ApplySchema -ConfirmDatabaseName guardian_posse_local/);
  assert.match(guidance.limitations, /LocalSubnet/);
  assert.doesNotMatch(guidance.prerequisites, /older base installer checks Node 20/);
  for (const text of ["-BackupVerified", "-UpdateUrl", "-EnableLanAccess", "NOT_READY", "BLOCKED", "QS-07"]) {
    assert.ok(manual.includes(text), text);
  }
});
