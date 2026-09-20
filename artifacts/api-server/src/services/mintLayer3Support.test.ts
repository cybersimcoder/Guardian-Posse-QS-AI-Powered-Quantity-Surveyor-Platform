import { describe, expect, it } from "vitest";
import {
  evaluateMintLayer3Support,
  getMintLayer3SupportManifest,
  evaluateMintLayer3Qualification,
} from "./mintLayer3Support.js";

const candidate = {
  hardware: "raspberry-pi-5",
  ramGb: 8,
  storageGb: 64,
  storageClass: "a2-microsd",
  powerProfile: "official-27w-usb-c",
  operatingSystem: "linux",
  architecture: "aarch64",
  networkMode: "ethernet-first",
};

describe("MINT Layer 3 support decision", () => {
  it("keeps the initial target a candidate without making it sellable", () => {
    const decision = evaluateMintLayer3Support(candidate);
    expect(decision.supportedCandidate).toBe(true);
    expect(decision.customerReady).toBe(false);
    expect(decision.sellable).toBe(false);
  });

  it.each([
    ["windows", "aarch64"],
    ["macos", "aarch64"],
    ["linux", "x86_64"],
  ])("rejects %s/%s", (operatingSystem, architecture) => {
    expect(evaluateMintLayer3Support({ ...candidate, operatingSystem, architecture }).supportedCandidate).toBe(false);
  });

  it.each(["raspberry-pi-4", "raspberry-pi-zero"])("rejects %s", (hardware) => {
    expect(evaluateMintLayer3Support({ ...candidate, hardware }).supportedCandidate).toBe(false);
  });

  it("rejects a Pi 5 that does not meet the complete pilot hardware profile", () => {
    expect(evaluateMintLayer3Support({ ...candidate, ramGb: 4 }).supportedCandidate).toBe(false);
    expect(evaluateMintLayer3Support({ ...candidate, storageGb: 32 }).supportedCandidate).toBe(false);
    expect(evaluateMintLayer3Support({ ...candidate, storageClass: "generic-microsd" }).supportedCandidate).toBe(false);
    expect(evaluateMintLayer3Support({ ...candidate, powerProfile: "generic-usb-c" }).supportedCandidate).toBe(false);
  });

  it("rejects Wi-Fi-only production and OT use", () => {
    expect(evaluateMintLayer3Support({ ...candidate, networkMode: "wifi-only-production" }).supportedCandidate).toBe(false);
    expect(evaluateMintLayer3Support({ ...candidate, use: "ot-industrial" }).supportedCandidate).toBe(false);
  });

  it("rejects unsigned or incomplete release evidence", () => {
    const base = { ...candidate, releaseState: "release", signatureStatus: "unsigned" };
    expect(evaluateMintLayer3Support(base).supportedCandidate).toBe(false);
    expect(evaluateMintLayer3Support({ ...candidate, releaseState: "release", signatureStatus: "verified" }).supportedCandidate).toBe(false);
    expect(evaluateMintLayer3Support({ ...candidate, releaseState: "source-preview", signatureStatus: "verified", digest: "a".repeat(64) }).supportedCandidate).toBe(false);
    expect(evaluateMintLayer3Support({ ...candidate, releaseState: "unsigned-developer-build", signatureStatus: "verified", digest: "a".repeat(64) }).supportedCandidate).toBe(false);
  });

  it("does not infer readiness from heartbeat or receipts", () => {
    const decision = evaluateMintLayer3Support({ ...candidate, heartbeat: true, receipt: true });
    expect(decision.customerReady).toBe(false);
    expect(decision.sellable).toBe(false);
  });

  it("keeps the manifest truthful and reconciled", () => {
    const manifest = getMintLayer3SupportManifest();
    expect(manifest.truth.lifecycle).toBe("pilot");
    expect(manifest.truth.sellable).toBe(false);
    expect(manifest.reconciliation.componentStatus).toBe("staged");
    expect(manifest.reconciliation.catalogueDelivery).toContain("unsigned");
  });

  it("fails closed with every required gate missing", () => {
    const result = evaluateMintLayer3Qualification();
    expect(result.status).toBe("BLOCKED");
    expect(result.missingGateIds).toHaveLength(17);
    expect(result.gates.every((gate) => gate.status === "blocked")).toBe(true);
  });

  it("does not promote on heartbeat, receipt, or self-asserted labels", () => {
    const result = evaluateMintLayer3Qualification({
      "signed-versioned-release": [
        { type: "heartbeat", valid: true, status: "verified", observedAt: "2025-01-01T00:00:00Z", sha256: "a".repeat(64), issuer: "device", reviewer: "device" },
        { type: "receipt", valid: true, status: "verified", observedAt: "2025-01-01T00:00:00Z", sha256: "b".repeat(64), issuer: "device", reviewer: "device" },
      ],
    });
    expect(result.status).toBe("BLOCKED");
    expect(result.missingGateIds).toContain("signed-versioned-release");
  });

  it("reports invalid and expired typed evidence", () => {
    const result = evaluateMintLayer3Qualification({
      "signed-versioned-release": [{ type: "signed_release", valid: false, status: "invalid", observedAt: "2025-01-01T00:00:00Z", sha256: "a".repeat(64), issuer: "release", reviewer: "reviewer" }],
      "supported-hardware-match": [{ type: "hardware_attestation", valid: true, status: "verified", observedAt: "2024-12-01T00:00:00Z", expiresAt: "2020-01-01T00:00:00Z", sha256: "b".repeat(64), issuer: "lab", reviewer: "reviewer" }],
    }, new Date("2025-01-01T00:00:00Z"));
    expect(result.invalidGateIds).toContain("signed-versioned-release");
    expect(result.expiredGateIds).toContain("supported-hardware-match");
  });

  it("rejects typed labels that are not verified and hash-bound", () => {
    const result = evaluateMintLayer3Qualification({
      "supported-hardware-match": [{
        type: "hardware_attestation",
        valid: true,
        status: "pending",
        observedAt: "2025-01-01T00:00:00Z",
        sha256: "not-a-digest",
        issuer: "self",
        reviewer: "self",
      }],
    }, new Date("2025-01-02T00:00:00Z"));
    expect(result.status).toBe("BLOCKED");
    expect(result.invalidGateIds).toContain("supported-hardware-match");
  });

  it("requires pilot duration and independent review", () => {
    const common = {
      valid: true as const,
      status: "verified" as const,
      observedAt: "2025-01-01T00:00:00Z",
      sha256: "c".repeat(64),
      issuer: "pilot-owner",
      reviewer: "pilot-owner",
    };
    const result = evaluateMintLayer3Qualification({
      "internal-30-day-pilot": [{ ...common, type: "pilot_report", durationDays: 29 }],
      "limited-customer-90-day-pilot": [{ ...common, type: "customer_pilot_report", durationDays: 90 }],
      "independent-final-approval": [{ ...common, type: "independent_approval" }],
    }, new Date("2025-01-02T00:00:00Z"));
    expect(result.invalidGateIds).toEqual(expect.arrayContaining([
      "internal-30-day-pilot",
      "limited-customer-90-day-pilot",
      "independent-final-approval",
    ]));
  });

  it("can qualify only when every gate has complete, fresh, verified evidence", () => {
    const manifest = getMintLayer3SupportManifest();
    const evidence = Object.fromEntries(manifest.qualificationGates.map((gate) => [
      gate.id,
      gate.requiredEvidenceTypes.map((type) => ({
        type,
        valid: true,
        status: "verified" as const,
        observedAt: "2025-01-01T00:00:00Z",
        expiresAt: "2025-04-01T00:00:00Z",
        sha256: "d".repeat(64),
        issuer: "qualification-lab",
        reviewer: "independent-reviewer",
        durationDays: gate.id === "internal-30-day-pilot"
          ? 30
          : gate.id === "limited-customer-90-day-pilot" ? 90 : undefined,
      })),
    ]));
    const result = evaluateMintLayer3Qualification(evidence, new Date("2025-01-02T00:00:00Z"));
    expect(result.status).toBe("QUALIFIED");
    expect(result.gates.every((gate) => gate.status === "satisfied")).toBe(true);
  });
});