/**
 * Drift test: test-install-windows.ps1 must be updated when install-windows.ps1 changes (#275)
 *
 * There is no existing automatic sync-detection mechanism between the Windows
 * installer and its derivation test. This test adds one: it checks that
 * test-install-windows.ps1 is not significantly older than install-windows.ps1,
 * flagging when the installer was changed but the test was not updated.
 *
 * The PowerShell entry now delegates to the mocked Node flow suite; pure URL
 * derivation cases live separately and load the actual shared helper.
 */
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** Grep a file for a string — works regardless of file encoding (UTF-8 or UTF-16). */
function fileContains(filePath: string, search: string): boolean {
  try {
    execFileSync("grep", ["-q", search, filePath]);
    return true;
  } catch {
    return false;
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const WORKSPACE = resolve(__dirname, "../../../..");

const INSTALLER = resolve(WORKSPACE, "scripts/offline/install-windows.ps1");
const TEST_FILE = resolve(WORKSPACE, "scripts/offline/test-install-windows.ps1");
const FLOW_TEST_FILE = resolve(WORKSPACE, "scripts/offline/test-windows-installer-flow.mjs");
const PURE_TEST_FILE = resolve(WORKSPACE, "scripts/offline/test-install-windows-pure.ps1");

describe("Windows installer derivation test sync (#275)", () => {
  it("install-windows.ps1 exists", () => {
    expect(existsSync(INSTALLER), `Missing: ${INSTALLER}`).toBe(true);
  });

  it("test-install-windows.ps1 exists", () => {
    expect(existsSync(TEST_FILE), `Missing: ${TEST_FILE}`).toBe(true);
  });

  it("test entry delegates to the real DATABASE_URL flow suite", () => {
    expect(fileContains(TEST_FILE, "test-windows-installer-flow.mjs"),
      "The PowerShell entry must invoke the mocked installer flow suite").toBe(true);
    expect(existsSync(FLOW_TEST_FILE)).toBe(true);
    expect(fileContains(FLOW_TEST_FILE, "DATABASE_URL"),
      "The invoked flow suite must exercise DATABASE_URL").toBe(true);
  });

  it("installer defines Detect-DatabaseUrl function that the test exercises", () => {
    // grep handles UTF-16 encoded .ps1 files transparently
    const found = fileContains(INSTALLER, "Detect-DatabaseUrl");
    expect(
      found,
      "install-windows.ps1 must define Detect-DatabaseUrl — " +
      "if the function was renamed, update the derivation test to match"
    ).toBe(true);
  });

  it("pure derivation tests use the shared helper and cover TCP, rejection, role and database bounds", () => {
    expect(existsSync(PURE_TEST_FILE)).toBe(true);
    const source = readFileSync(PURE_TEST_FILE, "utf8");
    expect(source).toContain('. (Join-Path $ScriptDir "Get-DatabaseUrl.ps1")');
    // Named pipes and unavailable TCP now fail closed, rather than returning
    // the obsolete pipe/fallback URLs expected by the old monolithic tests.
    for (const assertion of [
      '(Get-DatabaseUrl "guardian_posse_local" $true) -eq "postgresql://postgres@localhost:5432/guardian_posse_local"',
      'Refuses { Get-DatabaseUrl "gp" $false $true }',
      'Refuses { Get-DatabaseUrl "gp" $false $false }',
      "-DbName \"gp\" -TcpReachable $true -DbUser 'user@name'",
      "Refuses { Get-DatabaseUrl 'gp;DROP DATABASE x' $true }",
      "Refuses { Get-DatabaseUrl 'gp/x' $true }",
    ]) {
      expect(source, `Missing actual derivation assertion: ${assertion}`).toContain(assertion);
    }
  });

  it("test file is not older than the installer by more than 90 days", () => {
    const installerMtime = statSync(INSTALLER).mtimeMs;
    const testMtime = statSync(TEST_FILE).mtimeMs;
    const diffDays = (installerMtime - testMtime) / (1000 * 60 * 60 * 24);
    expect(
      diffDays,
      `install-windows.ps1 was modified ${Math.round(diffDays)} days after ` +
      `test-install-windows.ps1. Update the derivation test to reflect recent ` +
      `installer changes. (#275)`
    ).toBeLessThan(90);
  });
});
