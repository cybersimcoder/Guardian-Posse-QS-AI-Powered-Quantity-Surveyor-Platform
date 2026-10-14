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
import { Pcm4CodebookAcceptanceRegistry } from "./pcm4CodebookAcceptance.js";

const originalValues = {
  scope: process.env.PCM4_AUTHORITY_SCOPE,
  registry: process.env.PCM4_CODEBOOK_REGISTRY_PATH,
  acceptance: process.env.PCM4_CODEBOOK_ACCEPTANCE_PATH,
  codebookKey: process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH,
  acceptanceKey: process.env.NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH,
};
const temporaryDirectories: string[] = [];

beforeAll(async () => {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") throw new Error("PCM4 authority tests require the disposable PostgreSQL runner");
  await pool.query(PCM4_AUTHORITY_DDL);
});
async function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pcm4-acceptance-"));
  temporaryDirectories.push(directory);
  process.env.PCM4_AUTHORITY_SCOPE = path.basename(directory);
  const codebookKeys = crypto.generateKeyPairSync("ed25519");
  const acceptanceKeys = crypto.generateKeyPairSync("ed25519");
  const codebookKeyPath = path.join(directory, "codebook-public.pem");
  const acceptanceKeyPath = path.join(directory, "acceptance-public.pem");
  fs.writeFileSync(codebookKeyPath, codebookKeys.publicKey.export({ type: "spki", format: "pem" }));
  fs.writeFileSync(acceptanceKeyPath, acceptanceKeys.publicKey.export({ type: "spki", format: "pem" }));
  process.env.PCM4_CODEBOOK_REGISTRY_PATH = path.join(directory, "codebooks.json");
  process.env.PCM4_CODEBOOK_ACCEPTANCE_PATH = path.join(directory, "acceptance.json");
  process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH = codebookKeyPath;
  process.env.NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH = acceptanceKeyPath;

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
  const codebookSignature = crypto.sign(
    null,
    Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`),
    codebookKeys.privateKey,
  ).toString("base64");
  const registry = new Pcm4CodebookRegistry();
  await registry.registerCandidate({
    artifact,
    signature: codebookSignature,
    actor: "builder@gpcybersecurity.com",
  });
  await registry.approve(artifact.artifactDigest, "approver@gpcybersecurity.com");
  return { artifact, acceptancePrivateKey: acceptanceKeys.privateKey, codebookRegistry: registry };
}

afterEach(() => {
  const mappings = [
    ["PCM4_AUTHORITY_SCOPE", originalValues.scope],
    ["PCM4_CODEBOOK_REGISTRY_PATH", originalValues.registry],
    ["PCM4_CODEBOOK_ACCEPTANCE_PATH", originalValues.acceptance],
    ["NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH", originalValues.codebookKey],
    ["NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH", originalValues.acceptanceKey],
  ] as const;
  for (const [key, value] of mappings) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("PCM4 Codebook workload acceptance", () => {
  it("records no workload bytes and accepts an independently signed exact run", async () => {
    const { artifact, acceptancePrivateKey, codebookRegistry } = await fixture();
    const registry = new Pcm4CodebookAcceptanceRegistry();
    const centroid = artifact.entries[0]!.centroid;
    const exactBytes = Buffer.from(Array.from({ length: 32 }, () => centroid).flat());

    const run = await registry.run({
      artifactDigest: artifact.artifactDigest,
      workloadId: "approved-centroid-fixture",
      cases: [{ caseId: "centroid-stream", bytes: exactBytes }],
      actor: "runner@gpcybersecurity.com",
    });

    expect(run.passed).toBe(true);
    expect(run.cases[0]?.exact).toBe(true);
    expect(JSON.stringify(run)).not.toContain(exactBytes.toString("base64"));
    const exported = await registry.exportRecord(run.acceptanceDigest);
    expect(exported).toMatchObject({
      acceptanceDigest: run.acceptanceDigest,
      artifactDigest: artifact.artifactDigest,
      passed: true,
      codecContract: "nucleus-full-lossless-v2",
    });
    expect(exported).not.toHaveProperty("attestationSignature");
    expect(exported).not.toHaveProperty("revokedAt");
    const signature = crypto.sign(
      null,
      Buffer.from(`pcm4-codebook-acceptance-v1:${run.acceptanceDigest}`),
      acceptancePrivateKey,
    ).toString("base64");
    const attested = await registry.attest(
      run.acceptanceDigest,
      signature,
      "independent-reviewer@gpcybersecurity.com",
    );
    expect(attested.attestedBy).toBe("independent-reviewer@gpcybersecurity.com");
    expect((await registry.status(artifact.artifactDigest)).promotionEligible).toBe(true);
  });

  it("restores and independently attests representative telemetry byte-for-byte", async () => {
    const { artifact, acceptancePrivateKey, codebookRegistry } = await fixture();
    const registry = new Pcm4CodebookAcceptanceRegistry();
    const run = await registry.run({
      artifactDigest: artifact.artifactDigest,
      workloadId: "representative-telemetry-v1",
      cases: [{
        caseId: "sensor-json",
        bytes: Buffer.from('{"sensor":"RP-17","doseRate":0.0142,"unit":"mSv/h"}'),
      }],
      actor: "runner@gpcybersecurity.com",
    });
    const signature = crypto.sign(
      null,
      Buffer.from(`pcm4-codebook-acceptance-v1:${run.acceptanceDigest}`),
      acceptancePrivateKey,
    ).toString("base64");

    expect(run.passed).toBe(true);
    expect(run.cases[0]?.exact).toBe(true);
    const attested = await registry.attest(
      run.acceptanceDigest,
      signature,
      "independent-reviewer@gpcybersecurity.com",
    );
    expect(attested.codecContract).toBe("nucleus-full-lossless-v2");
    expect((await registry.status(artifact.artifactDigest)).promotionEligible).toBe(true);
    await codebookRegistry.activate(artifact.artifactDigest, "activation-authority@gpcybersecurity.com");
    const production = await codebookRegistry.promote(
      artifact.artifactDigest,
      "production-authority@gpcybersecurity.com",
    );
    expect(production.state).toBe("production");
    expect((await codebookRegistry.status()).readiness.productionPromotionAllowed).toBe(true);
  });

  it("rejects self-attestation even with a valid reviewer signature", async () => {
    const { artifact, acceptancePrivateKey } = await fixture();
    const registry = new Pcm4CodebookAcceptanceRegistry();
    const exactBytes = Buffer.from(artifact.entries[0]!.centroid);
    const run = await registry.run({
      artifactDigest: artifact.artifactDigest,
      workloadId: "self-review-check",
      cases: [{ caseId: "exact-centroid", bytes: exactBytes }],
      actor: "runner@gpcybersecurity.com",
    });
    const signature = crypto.sign(
      null,
      Buffer.from(`pcm4-codebook-acceptance-v1:${run.acceptanceDigest}`),
      acceptancePrivateKey,
    ).toString("base64");

    await expect(registry.attest(
      run.acceptanceDigest,
      signature,
      "runner@gpcybersecurity.com",
    )).rejects.toThrow(/independent reviewer/i);
  });
});