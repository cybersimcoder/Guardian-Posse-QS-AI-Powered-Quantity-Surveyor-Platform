import { describe, it, expect } from "vitest";
import { classifyNativeReceiptForAdmission, VERIGATE_ADMISSION_STAGES } from "./verigate-admission";
import type { NativeBridgeJob } from "@/hooks/use-native-bridge-results";
const job: NativeBridgeJob = { jobId: "job", action: "nc2.roundtrip", phase: "completed",
  timestamp: "2026-10-07T12:00:00Z", inputBytes: 50, encodedBytes: 20,
  inputSha256: "a".repeat(64), encodedSha256: "b".repeat(64), ticketHash: "c".repeat(64),
  receiptHash: "d".repeat(64), signatureVerified: true, processTerminationVerified: true, reason: null };
describe("VeriGate review preparation is never receiver acceptance", () => {
  it("complete signed execution is only a candidate", () => {
    expect(classifyNativeReceiptForAdmission(job, false)).toEqual({
      status: "candidate_for_review", accepted: false, productionReady: false });
    expect(VERIGATE_ADMISSION_STAGES.map(x => x.id)).toContain("receiver");
  });
  it.each([
    [{ phase: "accepted" }, "not_completed"], [{ signatureVerified: false }, "signature_gap"],
    [{ processTerminationVerified: false }, "termination_gap"], [{ receiptHash: null }, "receipt_binding_gap"],
    [{ inputBytes: 0 }, "receipt_binding_gap"], [{ timestamp: "invalid" }, "receipt_binding_gap"],
    [{ encodedSha256: null }, "receipt_binding_gap"], [{ encodedBytes: 2 }, "receipt_binding_gap"],
  ])("keeps source gaps explicit", (change, status) => {
    expect(classifyNativeReceiptForAdmission({ ...job, ...change } as NativeBridgeJob, false).status).toBe(status);
  });
  it("stale or failed fetches require revalidation", () => {
    expect(classifyNativeReceiptForAdmission(job, true).status).toBe("pending_revalidation");
  });
});
