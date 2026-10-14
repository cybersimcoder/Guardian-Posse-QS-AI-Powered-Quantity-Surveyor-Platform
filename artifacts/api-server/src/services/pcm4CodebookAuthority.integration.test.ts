import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { buildGcqCodebook, deterministicSyntheticBytes } from "@guardian-posse/nucleus-sdk";
import { Pcm4CodebookRegistry } from "./pcm4CodebookRegistry.js";
import { Pcm4CodebookAcceptanceRegistry } from "./pcm4CodebookAcceptance.js";
import { PCM4_AUTHORITY_DDL, pcm4AuthorityScope, withPcm4Authority } from "./pcm4CodebookAuthority.js";
import { importPcm4LegacyHistory } from "./pcm4CodebookImport.js";

const directories: string[] = [];
beforeAll(async () => {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") throw new Error("Use the disposable PostgreSQL runner; never the application database");
  await pool.query(PCM4_AUTHORITY_DDL);
});
afterEach(() => {
  vi.unstubAllEnvs();
  directories.splice(0).forEach(directory => fs.rmSync(directory, { recursive: true, force: true }));
});

async function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pcm4-shared-"));
  directories.push(dir);
  const signer = crypto.generateKeyPairSync("ed25519"), reviewer = crypto.generateKeyPairSync("ed25519");
  const signerPath = path.join(dir, "signer.pem"), reviewerPath = path.join(dir, "reviewer.pem");
  fs.writeFileSync(signerPath, signer.publicKey.export({ type: "spki", format: "pem" }));
  fs.writeFileSync(reviewerPath, reviewer.publicKey.export({ type: "spki", format: "pem" }));
  vi.stubEnv("PCM4_AUTHORITY_SCOPE", path.basename(dir));
  vi.stubEnv("PCM4_CODEBOOK_REGISTRY_PATH", path.join(dir, "registry.json"));
  vi.stubEnv("PCM4_CODEBOOK_ACCEPTANCE_PATH", path.join(dir, "acceptance.json"));
  vi.stubEnv("NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH", signerPath);
  vi.stubEnv("NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH", reviewerPath);
  const built = buildGcqCodebook(deterministicSyntheticBytes(), {
    mode: "synthetic-baseline", sourceManifestDigest: null, sourceFileCount: 0, approvalId: null,
  });
  const artifact = { version: "2", codebookId: "nucleus-gcq-field-v2", algorithm: "LBG-GCQ-bitwise-majority-deterministic-v2",
    artifactDigest: built.artifactDigest, training: built.provenance, entries: built.entries };
  const registry = new Pcm4CodebookRegistry(), acceptance = new Pcm4CodebookAcceptanceRegistry();
  await registry.registerCandidate({ artifact,
    signature: crypto.sign(null, Buffer.from(`nucleus-codebook-v2:${built.artifactDigest}`), signer.privateKey).toString("base64"),
    actor: "builder@example.test" });
  await registry.approve(built.artifactDigest, "approver@example.test");
  await registry.activate(built.artifactDigest, "activator@example.test");
  const run = await acceptance.run({ artifactDigest: built.artifactDigest, workloadId: "test-telemetry",
    cases: [{ caseId: "telemetry", bytes: Buffer.from('{"sensor":"test","reading":1}') }], actor: "runner@example.test" });
  await acceptance.attest(run.acceptanceDigest,
    crypto.sign(null, Buffer.from(`pcm4-codebook-acceptance-v1:${run.acceptanceDigest}`), reviewer.privateKey).toString("base64"),
    "reviewer@example.test");
  return { dir, registry, acceptance, digest: built.artifactDigest, run, reviewerPath, scope: pcm4AuthorityScope() };
}

describe("shared PostgreSQL Codebook authority", () => {
  it("allows only one concurrent promotion and separates production from certification", async () => {
    const f = await fixture();
    const results = await Promise.allSettled([
      f.registry.promote(f.digest, "promoter-one@example.test"),
      new Pcm4CodebookRegistry().promote(f.digest, "promoter-two@example.test"),
    ]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect((await f.registry.status()).policy.codebookModeIsProductionCertified).toBe(false);
  });

  it("serializes a queued revocation behind promotion on a separate connection", async () => {
    const f = await fixture();
    let entered!: () => void, release!: () => void;
    const begun = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const promoting = withPcm4Authority("held-promotion", async () => {
      const promoted = await f.registry.promote(f.digest, "promoter@example.test");
      entered(); await gate; return promoted;
    });
    await begun;
    let revoked = false;
    const revoking = f.acceptance.revoke(f.run.acceptanceDigest, "revoker@example.test", "Workload evidence withdrawn.")
      .then(result => { revoked = true; return result; });
    await new Promise(resolve => setTimeout(resolve, 40));
    expect(revoked).toBe(false);
    release();
    await Promise.all([promoting, revoking]);
    const current = await new Pcm4CodebookRegistry().status();
    expect(current.readiness.codebookMode).toBe("active_evaluation");
    expect(current.activeCodebook?.productionBy).toBe("promoter@example.test");
    expect((await f.acceptance.status(f.digest)).promotionEligible).toBe(false);
  });

  it("blocks promotion after revocation and blocks reviewer/runner promotion", async () => {
    const f = await fixture();
    await expect(f.registry.promote(f.digest, "reviewer@example.test")).rejects.toThrow(/independently attested/);
    await expect(f.registry.promote(f.digest, "runner@example.test")).rejects.toThrow(/independently attested/);
    await f.acceptance.revoke(f.run.acceptanceDigest, "revoker@example.test", "Workload evidence withdrawn.");
    await expect(f.registry.promote(f.digest, "promoter@example.test")).rejects.toThrow(/independently attested/);
  });

  it("rolls back both acceptance revocation and lifecycle suspension together", async () => {
    const f = await fixture();
    await f.registry.promote(f.digest, "promoter@example.test");
    await expect(withPcm4Authority("failed-composite", async () => {
      await f.acceptance.revoke(f.run.acceptanceDigest, "revoker@example.test", "Workload evidence withdrawn.");
      throw new Error("fixture transaction failure");
    })).rejects.toThrow("fixture transaction failure");
    expect((await f.registry.status()).readiness.codebookMode).toBe("production");
    expect((await f.acceptance.status(f.digest)).promotionEligible).toBe(true);
  });

  it("revalidates a rotated reviewer trust root on read and codec admission", async () => {
    const f = await fixture();
    await f.registry.promote(f.digest, "promoter@example.test");
    const replacement = crypto.generateKeyPairSync("ed25519").publicKey;
    fs.writeFileSync(f.reviewerPath, replacement.export({ type: "spki", format: "pem" }));
    expect((await f.registry.status()).readiness.codebookMode).toBe("active_evaluation");
    expect((await f.registry.activeEntries())?.state).toBe("active_evaluation");
    await expect(f.registry.promote(f.digest, "promoter@example.test")).rejects.toThrow(/independently attested/);
  });

  it("keeps independent installation scopes isolated and hashes stable across JSONB roundtrips", async () => {
    const f = await fixture();
    await f.registry.promote(f.digest, "promoter@example.test");
    const events = await pool.query("SELECT before_hash,after_hash,snapshot_preimage FROM pcm4_codebook_authority_events WHERE scope_key=$1 ORDER BY revision", [f.scope]);
    for (let i = 1; i < events.rows.length; i++) expect(events.rows[i].before_hash).toBe(events.rows[i - 1].after_hash);
    expect(JSON.parse(events.rows.at(-1).snapshot_preimage).registry.records[0].state).toBe("production");
    vi.stubEnv("PCM4_AUTHORITY_SCOPE", `${f.scope}-other`);
    expect((await new Pcm4CodebookRegistry().status()).codebooks).toHaveLength(0);
    vi.stubEnv("PCM4_AUTHORITY_SCOPE", f.scope);
    expect((await new Pcm4CodebookRegistry().status()).readiness.codebookMode).toBe("production");
  });
  it("fails closed when queryable state and retained signed preimages diverge", async () => {
    const f = await fixture();
    await pool.query("UPDATE pcm4_codebook_authorities SET state=jsonb_set(state,'{registry,records,0,state}','\"production\"'::jsonb) WHERE scope_key=$1", [f.scope]);
    await expect(f.registry.status()).rejects.toThrow(/preimage differs/);
    await expect(f.registry.activeEntries()).rejects.toThrow(/preimage differs/);
  });

  it("imports validated history once, preserves source bytes and refuses silent empty-state fallback", async () => {
    const f = await fixture();
    const original = JSON.parse((await pool.query("SELECT state_preimage FROM pcm4_codebook_authorities WHERE scope_key=$1", [f.scope])).rows[0].state_preimage);
    const registryPath = path.join(f.dir, "registry.json"), acceptancePath = path.join(f.dir, "acceptance.json");
    const registryBytes = JSON.stringify(original.registry), acceptanceBytes = JSON.stringify(original.acceptance);
    fs.writeFileSync(registryPath, registryBytes);
    fs.writeFileSync(acceptancePath, acceptanceBytes);
    vi.stubEnv("PCM4_AUTHORITY_SCOPE", `${f.scope}-import`);
    await expect(f.registry.status()).rejects.toThrow(/explicit validated import/);
    expect(await importPcm4LegacyHistory("importer@example.test")).toEqual({ registryRecords: 1, acceptanceRecords: 1 });
    expect((await f.registry.status()).codebooks[0]?.createdAt).toBe(original.registry.records[0].createdAt);
    expect((await f.acceptance.status(f.digest)).promotionEligible).toBe(true);
    expect(fs.readFileSync(registryPath, "utf8")).toBe(registryBytes);
    expect(fs.readFileSync(acceptancePath, "utf8")).toBe(acceptanceBytes);
    await expect(importPcm4LegacyHistory("importer@example.test")).rejects.toThrow(/nonempty|already been imported/);
  });

  it("rejects corrupt legacy records and legacy writer locks without deleting files", async () => {
    const f = await fixture();
    const original = JSON.parse((await pool.query("SELECT state_preimage FROM pcm4_codebook_authorities WHERE scope_key=$1", [f.scope])).rows[0].state_preimage);
    const registryPath = path.join(f.dir, "registry.json");
    fs.writeFileSync(registryPath, JSON.stringify(original.registry));
    fs.writeFileSync(`${registryPath}.lock`, "fixture writer");
    vi.stubEnv("PCM4_AUTHORITY_SCOPE", `${f.scope}-invalid-import`);
    await expect(importPcm4LegacyHistory("importer@example.test")).rejects.toThrow(/writer lock/);
    fs.unlinkSync(`${registryPath}.lock`);
    original.registry.records[0].signature = "invalid";
    fs.writeFileSync(registryPath, JSON.stringify(original.registry));
    await expect(importPcm4LegacyHistory("importer@example.test")).rejects.toThrow(/signature/);
    expect(fs.existsSync(registryPath)).toBe(true);
  });
});
