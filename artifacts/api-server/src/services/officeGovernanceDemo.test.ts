import { describe, expect, it } from "vitest";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { RunOfficeGovernanceDemoResponse } from "@workspace/api-zod";
import { canonicalOfficeDemo, OFFICE_DEMO_DOMAIN, officeDemoHash, runOfficeDemo, runNuclearGovernance } from "./officeGovernanceDemo.js";

describe("actual isolated office file-access demonstration", () => {
  it("executes nuclear record checks and binds the actual chronological logs into the signed receipt chain", async () => {
    const run = await runNuclearGovernance();
    expect(RunOfficeGovernanceDemoResponse.safeParse(run).success).toBe(true);
    expect(run.receipts.map(r => r.resourceId)).toEqual(["radiological-survey-summary", "restricted-release-package", "radiological-survey-summary"]);
    for (const receipt of run.receipts) {
      const p = JSON.parse(receipt.payloadJson);
      expect(p.policy.mode).toBe("generated-nuclear-records");
      expect(p.nuclearContext.facilityConnected).toBe(false);
      expect(p.nuclearContext.surveySummary.activityDpm).toBe(800);
      expect(p.actor).toBe("radiological-review-agent");
      expect(p.executionLog[0].eventType).toBe("request_received");
      expect(p.executionLog.at(-1).eventType).toBe("receipt_prepared");
      expect(p.executionLog.map((e: { sequence: number }) => e.sequence)).toEqual(p.executionLog.map((_: unknown, i: number) => i + 1));
      if (receipt.decision !== "allowed")
        expect(p.executionLog.some((e: { eventType: string }) => ["resource_read", "resource_opened"].includes(e.eventType))).toBe(false);
    }
    const verifier = fileURLToPath(new URL("../../../guardian-qs/public/office-demo-verifier.mjs", import.meta.url));
    const check = (bundle: unknown) => spawnSync(process.execPath, [verifier, "-", run.keyFingerprint], { input: JSON.stringify(bundle), encoding: "utf8", timeout: 10000 });
    expect(check(run).status).toBe(0);
    const altered = structuredClone(run);
    const payload = JSON.parse(altered.receipts[0].payloadJson);
    payload.executionLog[0].message = "changed";
    altered.receipts[0].payloadJson = canonicalOfficeDemo(payload);
    expect(check(altered).status).toBe(1);
  });
  it("reads the approved fixture, refuses out-of-scope and expired reads, and signs all outcomes", async () => {
    const run = await runOfficeDemo();
    expect(RunOfficeGovernanceDemoResponse.safeParse(run).success).toBe(true);
    const key = createPublicKey({ key: Buffer.from(run.publicKeySpkiBase64, "base64"), format: "der", type: "spki" });
    expect(officeDemoHash(Buffer.from(run.publicKeySpkiBase64, "base64"))).toBe(run.keyFingerprint);
    let predecessor = "0".repeat(64);
    expect(run.receipts.map(receipt => receipt.decision)).toEqual(["allowed", "denied", "expired"]);
    for (const [index, receipt] of run.receipts.entries()) {
      const payload = JSON.parse(receipt.payloadJson);
      expect(canonicalOfficeDemo(payload)).toBe(receipt.payloadJson);
      expect(payload.runId).toBe(run.runId);
      expect(payload.sequence).toBe(index + 1);
      expect(receipt.predecessorHash).toBe(predecessor);
      expect(payload.predecessorHash).toBe(predecessor);
      expect(officeDemoHash(receipt.payloadJson)).toBe(receipt.receiptHash);
      expect(verify(null, Buffer.from(OFFICE_DEMO_DOMAIN + receipt.payloadJson), key, Buffer.from(receipt.signatureBase64, "base64"))).toBe(true);
      expect(payload.policyDigest).toBe(officeDemoHash(canonicalOfficeDemo(payload.policy)));
      expect(payload.requestDigest).toBe(officeDemoHash(canonicalOfficeDemo(payload.request)));
      for (const field of ["caseId", "decision", "reason", "resourceId", "bytesRead", "gateOpenCalls"])
        expect(payload[field]).toBe(receipt[field as keyof typeof receipt]);
      if (receipt.decision === "allowed") {
        expect(receipt.bytesRead).toBeGreaterThan(0);
        expect(receipt.gateOpenCalls).toBe(1);
        expect(payload.sourceSha256).toBe(payload.request.resourceSha256);
        expect(payload.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
      } else {
        expect(receipt.bytesRead).toBe(0);
        expect(receipt.gateOpenCalls).toBe(0);
        expect(payload.sourceSha256).toBeNull();
      }
      predecessor = receipt.receiptHash;
    }
    expect(run.receipts[1].reason).toBe("resource_not_allowed");
    expect(run.receipts[2].reason).toBe("approval_expired");
    expect(JSON.stringify(run)).not.toMatch(/PRIVATE KEY|gp-office-demo-|\/home\/|\/tmp\//);
    expect(run.signingTrust).toContain("not an enrolled");
  });
  it("does not verify altered receipts or a different signing key, and never reuses run identity", async () => {
    const run = await runOfficeDemo();
    const other = generateKeyPairSync("ed25519");
    const key = createPublicKey({ key: Buffer.from(run.publicKeySpkiBase64, "base64"), format: "der", type: "spki" });
    const receipt = run.receipts[0];
    expect(verify(null, Buffer.from(OFFICE_DEMO_DOMAIN + receipt.payloadJson + " "), key, Buffer.from(receipt.signatureBase64, "base64"))).toBe(false);
    expect(verify(null, Buffer.from(OFFICE_DEMO_DOMAIN + receipt.payloadJson), other.publicKey, Buffer.from(receipt.signatureBase64, "base64"))).toBe(false);
    const again = await runOfficeDemo();
    expect(again.runId).not.toBe(run.runId);
    expect(again.keyFingerprint).not.toBe(run.keyFingerprint);
  });
  it("independently verifies exported JSON offline and rejects changed summaries, missing cases and wrong pins", async () => {
    const run = await runOfficeDemo();
    const verifier = fileURLToPath(new URL("../../../guardian-qs/public/office-demo-verifier.mjs", import.meta.url));
    const check = (bundle: unknown, pin = run.keyFingerprint) => spawnSync(process.execPath,
      [verifier, "-", pin], { input: JSON.stringify(bundle), encoding: "utf8", timeout: 10000 });
    const valid = check(run);
    expect(valid.status, valid.stderr).toBe(0);
    expect(JSON.parse(valid.stdout).signatureVerification).toBe("PASS_FOR_PINNED_DEMO_KEY");
    const changed = structuredClone(run); changed.receipts[1].bytesRead = 1;
    expect(check(changed).status).toBe(1);
    expect(check({ ...run, receipts: run.receipts.slice(0, 2) }).status).toBe(1);
    expect(check(run, "0".repeat(64)).status).toBe(1);
    const tampered = structuredClone(run);
    tampered.receipts[0].payloadJson += " ";
    expect(check(tampered).status).toBe(1);
    const reordered = structuredClone(run); reordered.receipts.reverse();
    expect(check(reordered).status).toBe(1);
  });
});
