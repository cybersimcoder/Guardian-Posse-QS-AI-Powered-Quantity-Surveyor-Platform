import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { hubInstallCommands, hubSourceRepository } from "./hubInstallationCopy";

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
