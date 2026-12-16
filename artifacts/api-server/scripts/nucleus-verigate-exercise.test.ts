import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runExercise } from "./nucleus-verigate-exercise.js";

const roots: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});
function destination() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-verigate-cli-"));
  roots.push(root);
  return path.join(root, "NEW-evidence");
}
function allow() {
  vi.stubEnv("GP_NUCLEUS_VERIGATE_EXERCISE", "1");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("REPLIT_DEPLOYMENT", "");
}
describe("disposable Nucleus–VeriGate operator exercise", () => {
  it("requires explicit opt-in and rejects production/deployment before creating output", async () => {
    const output = destination();
    vi.stubEnv("GP_NUCLEUS_VERIGATE_EXERCISE", "");
    await expect(runExercise(output)).rejects.toThrow("nonproduction_explicit_opt_in_required");
    allow(); vi.stubEnv("NODE_ENV", "production");
    await expect(runExercise(output)).rejects.toThrow("nonproduction_explicit_opt_in_required");
    allow(); vi.stubEnv("REPLIT_DEPLOYMENT", "1");
    await expect(runExercise(output)).rejects.toThrow("nonproduction_explicit_opt_in_required");
    expect(fs.existsSync(output)).toBe(false);
  });
  it("retains a sanitized report, public keys and separate private stores, never private keys", async () => {
    allow();
    const output = destination(), report = await runExercise(output);
    expect(report).toMatchObject({
      status: "HOST_COMPONENT_ROUNDTRIP_COMPLETE",
      outageStatus: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING",
      humanApprovalWitnessed: false, independentProductionTrust: false,
      liveNetworkTransport: false, nativeRtosDispatch: false, productionReady: false,
    });
    expect(JSON.parse(fs.readFileSync(path.join(output, "report.json"), "utf8"))).toEqual(report);
    expect(fs.readFileSync(path.join(output, "public-trust.json"), "utf8")).not.toContain("PRIVATE KEY");
    expect(fs.statSync(output).mode & 0o077).toBe(0);
    for (const store of ["broker/pcm-roundtrip.sqlite", "source/verigate-nc2.sqlite", "receiver/verigate-nc2.sqlite"]) {
      expect(fs.statSync(path.join(output, store)).mode & 0o077).toBe(0);
    }
    await expect(runExercise(output)).rejects.toThrow("EEXIST");
  });
  it("rejects relative destinations without writing", async () => {
    allow();
    await expect(runExercise("relative-directory")).rejects.toThrow("absolute_new_output_directory_required");
  });
});
