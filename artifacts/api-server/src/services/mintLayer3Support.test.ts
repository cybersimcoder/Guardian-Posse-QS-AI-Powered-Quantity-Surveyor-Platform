import { describe, expect, it } from "vitest";
import {
  evaluateMintLayer3Support,
  getMintLayer3SupportManifest,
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
});