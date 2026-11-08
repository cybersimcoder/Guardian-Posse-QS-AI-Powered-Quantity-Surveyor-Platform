import { afterEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { buildRadiologicalDemo, radiologicalTrust } from "../../../../api-server/src/services/radiologicalDemo";
import { verifyRadiologicalRun, downloadRadiologicalEvidence } from "../radiological-workflow";

const makeRun = () => buildRadiologicalDemo(async () => ({
  provider: "test-only", model: "stub-not-real-ai", responseId: "test-response",
  createdAt: "2026-11-08T00:00:00.000Z", summary: "Reference review",
  findings: [2, 3].map(i => ({ sourceRecordIds: [`survey-row-${i}`], observation: "Reference",
    reviewAction: "Review assay and sampling context" })),
}));
afterEach(() => vi.unstubAllGlobals());
describe("browser and independent offline radiological verification", () => {
  it("verifies signature, source/AI bindings and arithmetic without trusting an embedded key", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const run = await makeRun();
    const result = await verifyRadiologicalRun(run, radiologicalTrust);
    expect(result.ok, result.error).toBe(true);
    expect(result.checks.every(c => c.ok)).toBe(true);
    expect(result.payload?.review.releaseAuthorized).toBe(false);
  });
  it("rejects changed inputs, missing WebCrypto and substituted trust", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const run = await makeRun();
    const changed = { ...run, payloadJson: run.payloadJson.replace('"PENDING_HUMAN_REVIEW"', '"APPROVED"') };
    expect((await verifyRadiologicalRun(changed, radiologicalTrust)).ok).toBe(false);
    expect((await verifyRadiologicalRun(run, { ...radiologicalTrust, keyFingerprint: "0".repeat(64) })).ok).toBe(false);
    await expect(downloadRadiologicalEvidence(changed, radiologicalTrust)).rejects.toThrow("export refused");
    vi.stubGlobal("crypto", {});
    expect((await verifyRadiologicalRun(run, radiologicalTrust)).ok).toBe(false);
  });
  it("standalone Node verifier rejects tampering, absent pin and wrong pin", async () => {
    const run = await makeRun(), root = mkdtempSync(join(tmpdir(), "gp-radio-verifier-"));
    try {
      const file = join(root, "evidence.json");
      writeFileSync(file, JSON.stringify({ run, trust: radiologicalTrust }));
      const script = resolve("src/lib/radiological-offline-verifier.mjs");
      const exec = (pin?: string) => spawnSync(process.execPath, [script, file, ...(pin ? [pin] : [])], { encoding: "utf8" });
      const actual = exec(radiologicalTrust.keyFingerprint);
      expect(actual.status, actual.stderr).toBe(0);
      expect(actual.stdout).toContain("DEMO_SIGNATURE_AND_ARITHMETIC_VERIFIED");
      expect(exec().status).toBe(1);
      expect(exec("0".repeat(64)).status).toBe(1);
      const tampered = JSON.parse(readFileSync(file, "utf8"));
      tampered.run.payloadJson += " ";
      writeFileSync(file, JSON.stringify(tampered));
      expect(exec(radiologicalTrust.keyFingerprint).status).toBe(1);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});
