import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { describe, expect, it } from "vitest";
import { hubInstallCommands, hubSourceRepository, hubPlatformGuidance } from "./hubInstallationCopy";

describe("Hub installation command copy", () => {
  it("uses only the canonical protected branch for the read-only source query", () => {
    expect(hubInstallCommands.liveBranch).toContain(`${hubSourceRepository}.git refs/heads/master`);
    expect(hubInstallCommands.liveBranch).not.toContain("clone");
  });
  it.each(["freshOnline", "freshOffline", "migrateOnline"] as const)("binds %s to explicit source approval", key => {
    const command = hubInstallCommands[key];
    expect(command).toContain("GP_SOURCE_ROOT:?");
    expect(command).toContain("--production-baseline --expected-source-commit");
    expect(command).toContain("GP_APPROVED_COMMIT:?");
  });
  it("keeps migration and commissioned port parameters explicit", () => {
    expect(hubInstallCommands.migrateOnline).toContain("--migrate-from");
    expect(hubInstallCommands.migrateOnline).toContain("GP_OLD_ROOT:?");
    expect(hubInstallCommands.migrateOnline).toContain("--backup-restore-confirmed");
    expect(hubInstallCommands.checkLinks).toContain("GP_API_PORT:?");
    expect(hubInstallCommands.checkLinks).toContain("GP_GUARDIAN_PORT:?");
  });
  it.each(Object.entries(hubInstallCommands).filter(([key]) => key !== "liveBranch"))(
    "%s refuses missing source coordinates before any host action",
    (_key, command) => {
      const result = spawnSync("bash", ["-c", command], {
        env: { PATH: process.env.PATH, HOME: process.env.HOME }, encoding: "utf8",
      });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("GP_SOURCE_ROOT");
      expect(spawnSync("bash", ["-n"], { input: command }).status).toBe(0);
    },
  );
});

describe("cross-platform command contract", () => {
  const root = path.resolve(process.cwd(), "../..");
  const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
  it("maps every Windows command to a real entrypoint and preserves literal path separators", () => {
    for (const step of hubPlatformGuidance.windows.steps) {
      expect(step.command).toContain("IsNullOrWhiteSpace($env:GP_SOURCE_ROOT)");
      expect(step.command).not.toMatch(/ExecutionPolicy Bypass|\$\{/);
      for (const [, relative] of step.command.matchAll(/'([^']+\.(?:ps1|mjs))'/g)) {
        expect(relative).toMatch(/^scripts\\offline\\/);
        expect(fs.existsSync(path.join(root, relative.replaceAll("\\", "/")))).toBe(true);
      }
    }
    expect(hubPlatformGuidance.windows.steps[1].command).toContain("-NoProfile -File (Join-Path");
    expect(hubPlatformGuidance.windows.steps[2].command).toContain("scripts\\offline\\prepare-windows-frontend.ps1");
  });
  it("keeps prep build order and the actual managed execution gate visible", () => {
    const preparation = read("scripts/offline/prepare-windows-frontend.ps1");
    expect(preparation.indexOf('nucleus-sdk" run build')).toBeLessThan(preparation.indexOf('guardian-qs" run build'));
    for (const marker of ['$env:BASE_PATH = "/"', '$env:VITE_GP_AUTH_MODE = "local"',
      '$env:VITE_GP_LOCAL_OPERATOR_ACCESS = "disabled"', "finally", "managed-frontend.mjs"])
      expect(preparation).toContain(marker);
    const controller = read("scripts/offline/windows-hub-control.mjs");
    const code = "MANAGED_WINDOWS_EXECUTION_BLOCKED_APPLICATION_TEARDOWN_NOT_QUALIFIED";
    expect(controller).toContain(code);
    expect(hubPlatformGuidance.windows.steps[3].note).toContain(code);
    expect(hubPlatformGuidance.windows.steps.map(s => s.command).join("\n")).not.toMatch(/--apply| -Managed|\.mjs'\) start/);
  });
  it("keeps Linux commands quoted, missing-root guarded, and separate from Mac flags", () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "hub-copy-"));
    const stage = path.join(temp, "approved source with spaces");
    const bin = path.join(temp, "bin");
    fs.mkdirSync(stage); fs.mkdirSync(bin);
    // Intercept Bash: no installer or host service is executed.
    fs.writeFileSync(path.join(bin, "bash"), '#!/bin/sh\nprintf "%s\\n" "$PWD" "$@"\n', { mode: 0o700 });
    try {
      for (const step of hubPlatformGuidance.linux.steps) {
        const missing = spawnSync("/bin/bash", ["-c", step.command], { env: { PATH: bin }, encoding: "utf8" });
        expect(missing.status).not.toBe(0);
        expect(missing.stderr).toContain("GP_SOURCE_ROOT");
        expect(spawnSync("/bin/bash", ["-n"], { input: step.command }).status).toBe(0);
        const run = spawnSync("/bin/bash", ["-c", step.command], {
          env: { PATH: bin, GP_SOURCE_ROOT: stage }, encoding: "utf8",
        });
        expect(run.status).toBe(0);
        expect(run.stdout.split("\n")[0]).toBe(stage);
        expect(run.stdout).toMatch(/scripts\/offline\/(install|start)\.sh/);
        expect(step.command).not.toMatch(/--full-hub|--full-platforms|--migrate-from|--production-baseline/);
      }
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  });
});
