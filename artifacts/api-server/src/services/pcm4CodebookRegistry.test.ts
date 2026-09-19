import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildGcqCodebook,
  deterministicSyntheticBytes,
} from "@guardian-posse/nucleus-sdk";
import { Pcm4CodebookRegistry } from "./pcm4CodebookRegistry.js";

const originalRegistryPath = process.env.PCM4_CODEBOOK_REGISTRY_PATH;
const originalKeyPath = process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH;
const temporaryDirectories: string[] = [];

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pcm4-codebook-"));
  temporaryDirectories.push(directory);
  const registryPath = path.join(directory, "registry.json");
  const publicKeyPath = path.join(directory, "trusted-public.pem");
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  fs.writeFileSync(publicKeyPath, publicKey.export({ type: "spki", format: "pem" }));
  process.env.PCM4_CODEBOOK_REGISTRY_PATH = registryPath;
  process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH = publicKeyPath;

  const built = buildGcqCodebook(deterministicSyntheticBytes(), {
    mode: "synthetic-baseline",
    sourceManifestDigest: null,
    sourceFileCount: 0,
    approvalId: null,
  });
  const artifact = {
    version: "2" as const,
    codebookId: "nucleus-gcq-field-v2" as const,
    algorithm: "LBG-GCQ-bitwise-majority-deterministic-v2" as const,
    artifactDigest: built.artifactDigest,
    training: built.provenance,
    entries: built.entries,
  };
  const signature = crypto.sign(
    null,
    Buffer.from(`nucleus-codebook-v2:${built.artifactDigest}`),
    privateKey,
  ).toString("base64");
  return { artifact, signature };
}

afterEach(() => {
  if (originalRegistryPath === undefined) delete process.env.PCM4_CODEBOOK_REGISTRY_PATH;
  else process.env.PCM4_CODEBOOK_REGISTRY_PATH = originalRegistryPath;
  if (originalKeyPath === undefined) delete process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH;
  else process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH = originalKeyPath;
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("PCM4 Codebook registry", () => {
  it("keeps Codebook mode blocked when no trusted signer is configured", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pcm4-codebook-empty-"));
    temporaryDirectories.push(directory);
    process.env.PCM4_CODEBOOK_REGISTRY_PATH = path.join(directory, "registry.json");
    delete process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH;

    const status = new Pcm4CodebookRegistry().status();

    expect(status.readiness.productionLossless).toBe("available");
    expect(status.readiness.codebookMode).toBe("not_configured");
    expect(status.readiness.productionPromotionAllowed).toBe(false);
    expect(status.trust.trustedPublicKeyConfigured).toBe(false);
    expect(status.policy.codebooksAreEncryptionKeys).toBe(false);
  });

  it("registers, approves, activates, promotes, and revokes only a correctly signed artifact", () => {
    const { artifact, signature } = fixture();
    const registry = new Pcm4CodebookRegistry();

    const candidate = registry.registerCandidate({
      artifact,
      signature,
      actor: "operator@gpcybersecurity.com",
    });
    expect(candidate.state).toBe("candidate");

    const approved = registry.approve(candidate.artifactDigest, "reviewer@gpcybersecurity.com");
    expect(approved.state).toBe("approved_evaluation");

    const active = registry.activate(candidate.artifactDigest, "operator@gpcybersecurity.com");
    expect(active.state).toBe("active_evaluation");
    expect(registry.activeEntries()?.artifactDigest).toBe(candidate.artifactDigest);
    expect(registry.status().readiness.productionPromotionAllowed).toBe(false);

    const production = registry.promote(
      candidate.artifactDigest,
      "production-authority@gpcybersecurity.com",
    );
    expect(production.state).toBe("production");
    expect(registry.activeEntries()?.state).toBe("production");
    expect(registry.status().readiness.productionPromotionAllowed).toBe(true);
    expect(registry.status().policy.codebookModeIsProductionCertified).toBe(true);
    const suspended = registry.suspendProduction(
      candidate.artifactDigest,
      "evidence-revoker@gpcybersecurity.com",
    );
    expect(suspended.state).toBe("active_evaluation");
    expect(registry.status().readiness.productionPromotionAllowed).toBe(false);
    registry.promote(candidate.artifactDigest, "production-authority-2@gpcybersecurity.com");

    const revoked = registry.revoke(
      candidate.artifactDigest,
      "reviewer@gpcybersecurity.com",
      "Acceptance corpus changed.",
    );
    expect(revoked.state).toBe("revoked");
    expect(registry.activeEntries()).toBeNull();
  });

  it("rejects a detached signature from an untrusted signer", () => {
    const { artifact } = fixture();
    const { privateKey } = crypto.generateKeyPairSync("ed25519");
    const signature = crypto.sign(
      null,
      Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`),
      privateKey,
    ).toString("base64");

    expect(() => new Pcm4CodebookRegistry().registerCandidate({
      artifact,
      signature,
      actor: "operator@gpcybersecurity.com",
    })).toThrow(/signature is invalid/i);
  });
});