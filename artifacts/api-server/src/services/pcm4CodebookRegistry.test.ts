import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { PCM4_AUTHORITY_DDL } from "./pcm4CodebookAuthority.js";
import {
  buildGcqCodebook,
  deterministicSyntheticBytes,
} from "@guardian-posse/nucleus-sdk";
import { Pcm4CodebookRegistry } from "./pcm4CodebookRegistry.js";

const originalRegistryPath = process.env.PCM4_CODEBOOK_REGISTRY_PATH;
const originalKeyPath = process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH;
const originalScope = process.env.PCM4_AUTHORITY_SCOPE;
beforeAll(async () => {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") throw new Error("PCM4 authority tests require the disposable PostgreSQL runner");
  await pool.query(PCM4_AUTHORITY_DDL);
});
const temporaryDirectories: string[] = [];

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pcm4-codebook-"));
  temporaryDirectories.push(directory);
  process.env.PCM4_AUTHORITY_SCOPE = path.basename(directory);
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
  if (originalScope === undefined) delete process.env.PCM4_AUTHORITY_SCOPE;
  else process.env.PCM4_AUTHORITY_SCOPE = originalScope;
  if (originalRegistryPath === undefined) delete process.env.PCM4_CODEBOOK_REGISTRY_PATH;
  else process.env.PCM4_CODEBOOK_REGISTRY_PATH = originalRegistryPath;
  if (originalKeyPath === undefined) delete process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH;
  else process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH = originalKeyPath;
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("PCM4 Codebook registry", () => {
  it("keeps Codebook mode blocked when no trusted signer is configured", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pcm4-codebook-empty-"));
    temporaryDirectories.push(directory);
    process.env.PCM4_AUTHORITY_SCOPE = path.basename(directory);
    process.env.PCM4_CODEBOOK_REGISTRY_PATH = path.join(directory, "registry.json");
    delete process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH;

    const status = await new Pcm4CodebookRegistry().status();

    expect(status.readiness.productionLossless).toBe("available");
    expect(status.readiness.codebookMode).toBe("not_configured");
    expect(status.readiness.productionPromotionAllowed).toBe(false);
    expect(status.trust.trustedPublicKeyConfigured).toBe(false);
    expect(status.policy.codebooksAreEncryptionKeys).toBe(false);
  });

  it("registers, approves, activates, blocks promotion without acceptance, and revokes a correctly signed artifact", async () => {
    const { artifact, signature } = fixture();
    const registry = new Pcm4CodebookRegistry();

    const candidate = await registry.registerCandidate({
      artifact,
      signature,
      actor: "operator@gpcybersecurity.com",
    });
    expect(candidate.state).toBe("candidate");

    const approved = await registry.approve(candidate.artifactDigest, "reviewer@gpcybersecurity.com");
    expect(approved.state).toBe("approved_evaluation");

    const active = await registry.activate(candidate.artifactDigest, "operator@gpcybersecurity.com");
    expect(active.state).toBe("active_evaluation");
    expect((await registry.activeEntries())?.artifactDigest).toBe(candidate.artifactDigest);
    expect((await registry.status()).readiness.productionPromotionAllowed).toBe(false);

    await expect(registry.promote(
      candidate.artifactDigest,
      "production-authority@gpcybersecurity.com",
    )).rejects.toThrow(/independently attested/);
    expect((await registry.status()).policy.codebookModeIsProductionCertified).toBe(false);

    const revoked = await registry.revoke(
      candidate.artifactDigest,
      "reviewer@gpcybersecurity.com",
      "Acceptance corpus changed.",
    );
    expect(revoked.state).toBe("revoked");
    expect(await registry.activeEntries()).toBeNull();
  });

  it("rejects a detached signature from an untrusted signer", async () => {
    const { artifact } = fixture();
    const { privateKey } = crypto.generateKeyPairSync("ed25519");
    const signature = crypto.sign(
      null,
      Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`),
      privateKey,
    ).toString("base64");

    await expect(new Pcm4CodebookRegistry().registerCandidate({
      artifact,
      signature,
      actor: "operator@gpcybersecurity.com",
    })).rejects.toThrow(/signature is invalid/i);
  });
});