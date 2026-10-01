import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  INSTALLATION_RECEIPT_DOMAIN,
  INSTALLATION_RECEIPT_FORMAT,
  installationClaimStatus,
  installationReceiptFingerprint,
  installationReceiptReplayDecision,
  installationReceiptSigningPayload,
  verifyInstallationReceipt,
  type InstallationReceiptEnvelope,
  type InstallationTargetBinding,
} from "./whiteLabelInstallationReceipts.js";

const now = new Date("2025-03-01T12:00:00.000Z");
const allowedDigest = "a".repeat(64);
const binding: InstallationTargetBinding = {
  mappingId: "target-map-123",
  workspaceSlug: "northwind",
  nodeId: "pi-node-001",
  ownerId: "clerk:user-a",
  keyId: "pi-key-0001",
  keyFingerprint: "",
  role: "Field Node",
  platform: "linux",
  architecture: "aarch64",
  productId: "sovereign-pi",
  catalogueId: "gp.component-package-catalogue.v1",
  cataloguePackageId: "nucleus-sdk",
  catalogueVersion: "1.0.0",
  catalogueDigest: "b".repeat(64),
  releaseId: "release-0001",
  componentId: "spiderclaw",
  componentVersion: "1.0.0",
  artifactDigest: "c".repeat(64),
  manifestDigest: "d".repeat(64),
};

const keyPair = generateKeyPairSync("ed25519");
const publicKeyPem = keyPair.publicKey.export({ type: "spki", format: "pem" }).toString();
const privateKey = keyPair.privateKey;
const pinnedBinding = { ...binding, keyFingerprint: installationReceiptFingerprint(publicKeyPem) };

function signedReceipt(overrides: Record<string, unknown> = {}): InstallationReceiptEnvelope {
  const unsigned = {
    format: INSTALLATION_RECEIPT_FORMAT,
    receiptId: "receipt-0001",
    sequence: 1,
    algorithm: "Ed25519" as const,
    keyId: pinnedBinding.keyId,
    issuedAt: now.toISOString(),
    installedAt: "2025-03-01T11:50:00.000Z",
    target: {
      workspaceSlug: pinnedBinding.workspaceSlug,
      nodeId: pinnedBinding.nodeId,
      role: pinnedBinding.role,
      platform: pinnedBinding.platform,
      architecture: pinnedBinding.architecture,
      productId: pinnedBinding.productId,
      catalogueId: pinnedBinding.catalogueId,
      cataloguePackageId: pinnedBinding.cataloguePackageId,
      catalogueVersion: pinnedBinding.catalogueVersion,
      catalogueDigest: pinnedBinding.catalogueDigest,
      releaseId: pinnedBinding.releaseId,
      componentId: pinnedBinding.componentId,
      componentVersion: pinnedBinding.componentVersion,
      artifactDigest: pinnedBinding.artifactDigest,
      manifestDigest: pinnedBinding.manifestDigest,
    },
    installedArtifactDigests: [allowedDigest],
    sourceReferences: ["urn:customer-installer:job:receipt-0001"],
    ...overrides,
  };
  const canonicalPayload = installationReceiptSigningPayload(unsigned as Omit<InstallationReceiptEnvelope, "signature">);
  return {
    ...unsigned,
    signature: sign(null, Buffer.from(`${INSTALLATION_RECEIPT_DOMAIN}${canonicalPayload}`, "utf8"), privateKey).toString("base64"),
  } as InstallationReceiptEnvelope;
}

function verify(value: unknown, currentBinding = pinnedBinding) {
  return verifyInstallationReceipt({
    value,
    binding: currentBinding,
    enrolledPublicKeyPem: publicKeyPem,
    allowedArtifactDigests: [allowedDigest],
    now,
  });
}

describe("customer installation receipt verification", () => {
  it("never turns a fresh signed claim into READY; catalogue drift stays unsupported", () => {
    expect(installationClaimStatus({
      freshness: "fresh",
      mappingStatus: "active",
      catalogueBindingStatus: "current",
      catalogueTargetSupport: "supported",
    })).toBe("unqualified");
    expect(installationClaimStatus({
      freshness: "stale",
      mappingStatus: "active",
      catalogueBindingStatus: "current",
      catalogueTargetSupport: "supported",
    })).toBe("stale");
    expect(installationClaimStatus({
      freshness: "fresh",
      mappingStatus: "active",
      catalogueBindingStatus: "drifted",
      catalogueTargetSupport: "unsupported",
    })).toBe("unsupported");
  });

  it("makes exact retries idempotent but rejects receipt-id and sequence replays", () => {
    expect(installationReceiptReplayDecision({
      existingReceiptHash: "a".repeat(64), receiptHash: "a".repeat(64), sequence: 7, lastSequence: 7,
    })).toBe("idempotent");
    expect(installationReceiptReplayDecision({
      existingReceiptHash: "a".repeat(64), receiptHash: "b".repeat(64), sequence: 7, lastSequence: 7,
    })).toBe("receipt_id_conflict");
    expect(installationReceiptReplayDecision({
      existingReceiptHash: null, receiptHash: "b".repeat(64), sequence: 7, lastSequence: 7,
    })).toBe("sequence_replay");
    expect(installationReceiptReplayDecision({
      existingReceiptHash: null, receiptHash: "b".repeat(64), sequence: 8, lastSequence: 7,
    })).toBe("accept");
  });

  it("accepts an exact, fresh claim signed by the pinned enrolled key", () => {
    const result = verify(signedReceipt());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.freshness).toBe("fresh");
    expect(result.keyFingerprint).toBe(pinnedBinding.keyFingerprint);
    expect(result.receiptHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.canonicalPayload).toContain('"catalogueDigest"');
  });

  it("retains an authentic old claim as stale instead of turning age into readiness", () => {
    const receipt = signedReceipt({
      receiptId: "receipt-stale-01",
      sequence: 2,
      issuedAt: "2025-02-27T11:00:00.000Z",
      installedAt: "2025-02-27T10:50:00.000Z",
    });
    const result = verify(receipt);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.freshness).toBe("stale");
    expect(result.ageSeconds).toBeGreaterThan(24 * 60 * 60);
  });

  it("rejects a validly signed receipt bound to a different role or architecture", () => {
    const receipt = signedReceipt({ target: { ...signedReceipt().target, role: "Relay" } });
    const result = verify(receipt);
    expect(result).toEqual({ ok: false, error: "receipt_target_binding_mismatch" });
  });

  it("binds the signed target to one customer workspace", () => {
    const receipt = signedReceipt({
      target: { ...signedReceipt().target, workspaceSlug: "other-customer" },
    });
    expect(verify(receipt)).toEqual({ ok: false, error: "receipt_target_binding_mismatch" });
  });

  it("rejects unsigned metadata rather than treating a hash as proof", () => {
    const { signature: _signature, ...unsigned } = signedReceipt();
    expect(verify(unsigned)).toEqual({ ok: false, error: "installation_receipt_signature_required" });
  });

  it("rejects explicitly simulated claims and unsupported simulation fields", () => {
    expect(verify({ ...signedReceipt(), simulated: true })).toEqual({
      ok: false, error: "simulated_receipts_not_supported",
    });
  });

  it("rejects duplicate/unsupported payload fields even when signed", () => {
    expect(verify({ ...signedReceipt(), ownerId: "clerk:user-a" })).toEqual({
      ok: false, error: "unsupported_or_missing_receipt_fields",
    });
  });

  it("rejects receipt digests outside the mapped canonical release", () => {
    const result = verify(signedReceipt({ installedArtifactDigests: ["e".repeat(64)] }));
    expect(result).toEqual({ ok: false, error: "installed_artifact_digest_not_in_qualified_release" });
  });

  it("rejects a changed enrolled key even if it can sign the same claim", () => {
    const wrongKey = generateKeyPairSync("ed25519");
    const wrongPublic = wrongKey.publicKey.export({ type: "spki", format: "pem" }).toString();
    const result = verifyInstallationReceipt({
      value: signedReceipt(),
      binding: { ...pinnedBinding, keyFingerprint: installationReceiptFingerprint(wrongPublic) },
      enrolledPublicKeyPem: wrongPublic,
      allowedArtifactDigests: [allowedDigest],
      now,
    });
    expect(result).toEqual({ ok: false, error: "invalid_receipt_signature" });
  });
});