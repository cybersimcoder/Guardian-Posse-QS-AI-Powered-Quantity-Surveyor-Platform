/**
 * Drift test: patent-filing/STATUS.md must stay in sync with patent.ts (#745)
 *
 * scripts/check-status-md-drift.sh already detects the drift but was not
 * wired into any CI workflow. This test runs the script as a subprocess so
 * it executes on every `pnpm --filter @workspace/api-server run test:ci`
 * and fails the build if STATUS.md is stale.
 */
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WORKSPACE = resolve(__dirname, "../../../..");
const SCRIPT = resolve(WORKSPACE, "scripts/check-status-md-drift.sh");
const STATUS_MD = resolve(WORKSPACE, "patent-filing/STATUS.md");

describe("patent-filing/STATUS.md — drift (#745)", () => {
  it("check-status-md-drift.sh script exists", () => {
    expect(existsSync(SCRIPT), `Missing: ${SCRIPT}`).toBe(true);
  });

  it("patent-filing/STATUS.md exists", () => {
    expect(existsSync(STATUS_MD), `Missing: ${STATUS_MD}`).toBe(true);
  });

  it("STATUS.md is in sync with patent.ts (drift script exits 0)", () => {
    let stdout = "";
    let stderr = "";
    try {
      const result = execFileSync("bash", [SCRIPT], {
        cwd: WORKSPACE,
        encoding: "utf8",
        timeout: 30_000,
      });
      stdout = result;
    } catch (err: unknown) {
      const e = err as { stdout?: string; stderr?: string; status?: number };
      stdout = e.stdout ?? "";
      stderr = e.stderr ?? "";
      // If the script fails, the drift message will be in stdout/stderr
      expect.fail(
        `STATUS.md drift detected (exit code ${e.status ?? "?"}). ` +
        `Run: bash scripts/check-status-md-drift.sh\n\n` +
        `stdout:\n${stdout}\nstderr:\n${stderr}`
      );
    }
    // Script should emit the ✅ lines on success
    expect(stdout + stderr).toMatch(/✅|in sync|passed|consistent/i);
  });
});
