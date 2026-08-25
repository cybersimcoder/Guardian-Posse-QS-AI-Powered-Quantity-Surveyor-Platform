import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  buildCorpusManifest,
  buildCorpusUploadToken,
  decryptCorpusBytes,
  encryptCorpusBytes,
  persistWithCorpusCompensation,
  readLocalStagedCorpus,
  validateCorpusDescriptor,
  verifyCorpusUploadToken,
} from "./cbsCorpusCustody.js";

const originalEnv = { ...process.env };
let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "cbs-corpus-custody-"));
  process.env.SESSION_SECRET = "test-only-corpus-custody-secret";
});

afterEach(() => {
  process.env = { ...originalEnv };
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("CBS approved corpus custody primitives", () => {
  it("encrypts source bytes and rejects any ciphertext tampering", () => {
    const source = Buffer.from("nuclear safety corpus record: controlled");
    const { ciphertext, envelope } = encryptCorpusBytes(source);

    expect(ciphertext.equals(source)).toBe(false);
    expect(decryptCorpusBytes(ciphertext, envelope)).toEqual(source);

    const tampered = Buffer.from(ciphertext);
    tampered[0] ^= 0xff;
    expect(() => decryptCorpusBytes(tampered, envelope)).toThrow("integrity");
  });

  it("binds an upload grant to its owner and rejects expired replay attempts", () => {
    const valid = buildCorpusUploadToken({
      objectPath: "/objects/cbs-corpus/staging/4f95f0a8-e818-42af-a51a-0b1b7a1da2a3",
      ownerEmail: "operator@example.test",
      name: "approved.json",
      size: 24,
      contentType: "application/json",
      expiresAt: Date.now() + 60_000,
    });
    expect(verifyCorpusUploadToken(valid, "operator@example.test")).not.toBeTypeOf("string");
    expect(verifyCorpusUploadToken(valid, "other@example.test")).toBe("wrong_owner");

    const expired = buildCorpusUploadToken({
      objectPath: "/objects/cbs-corpus/staging/4f95f0a8-e818-42af-a51a-0b1b7a1da2a3",
      ownerEmail: "operator@example.test",
      name: "approved.json",
      size: 24,
      contentType: "application/json",
      expiresAt: Date.now() - 1,
    });
    expect(verifyCorpusUploadToken(expired, "operator@example.test")).toBe("expired_token");
  });

  it("rejects traversal and symlink staging while accepting a bounded local file", () => {
    fs.writeFileSync(path.join(tempDir, "approved.json"), "{\"safe\":true}");
    fs.symlinkSync(path.join(tempDir, "approved.json"), path.join(tempDir, "alias.json"));

    expect(readLocalStagedCorpus(tempDir, "approved.json").toString()).toContain("safe");
    expect(() => readLocalStagedCorpus(tempDir, "../approved.json")).toThrow("invalid_local_staging_path");
    expect(() => readLocalStagedCorpus(tempDir, "alias.json")).toThrow("invalid_local_staged_corpus");
  });

  it("creates a deterministic source manifest without retaining source content", () => {
    const first = buildCorpusManifest({
      corpusId: "4f95f0a8-e818-42af-a51a-0b1b7a1da2a3",
      profileId: "nuclear-safety-approved",
      profileVersion: "1.0.0",
      domainId: "nuclear-safety",
      filename: "approved.json",
      contentType: "application/json",
      sourceSha256: "a".repeat(64),
      sourceBytes: 42,
      collectionMethod: "customer-approved export",
      temporalRange: "2026-Q1",
      purpose: "codebook evaluation",
    });
    const second = buildCorpusManifest({
      corpusId: "4f95f0a8-e818-42af-a51a-0b1b7a1da2a3",
      profileId: "nuclear-safety-approved",
      profileVersion: "1.0.0",
      domainId: "nuclear-safety",
      filename: "approved.json",
      contentType: "application/json",
      sourceSha256: "a".repeat(64),
      sourceBytes: 42,
      collectionMethod: "customer-approved export",
      temporalRange: "2026-Q1",
      purpose: "codebook evaluation",
    });
    expect(first.sha256).toBe(second.sha256);
    expect(JSON.stringify(first.manifest)).not.toContain("controlled-private-payload");
    expect(JSON.stringify(first.manifest)).toContain("a".repeat(64));
  });

  it("requires bounded, explicit corpus metadata", () => {
    expect(validateCorpusDescriptor({
      profileId: "nuclear-approved", profileVersion: "1.0.0", domainId: "nuclear-safety",
      name: "../corpus.json", size: 2, contentType: "application/json",
      collectionMethod: "approved export", purpose: "codebook", retentionUntil: new Date(Date.now() + 60_000).toISOString(),
      maxSampleCount: 100,
    })).toBe("invalid_name");
  });

  it("removes newly written ciphertext when custody persistence rejects", async () => {
    const ciphertextPath = path.join(tempDir, "untracked.bin");
    fs.writeFileSync(ciphertextPath, "encrypted-not-yet-registered");

    await expect(persistWithCorpusCompensation(
      async () => { throw new Error("duplicate_profile_version"); },
      async () => { fs.rmSync(ciphertextPath, { force: true }); },
    )).rejects.toThrow("duplicate_profile_version");

    expect(fs.existsSync(ciphertextPath)).toBe(false);
  });
});