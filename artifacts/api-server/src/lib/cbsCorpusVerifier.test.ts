import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encryptCorpusBytes, sha256 } from "./cbsCorpusCustody.js";
import { verifiedApprovedCorpusBytes } from "./cbsCorpusVerifier.js";

const original = process.env.GOVERNED_NUCLEUS_STATE_DIR;
const originalSecret = process.env.SESSION_SECRET;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "cbs-verifier-test-"));
process.env.GOVERNED_NUCLEUS_STATE_DIR = root;
beforeEach(() => { process.env.GOVERNED_NUCLEUS_STATE_DIR = root; process.env.SESSION_SECRET ??= "test-corpus-custody-secret-at-least-32"; });
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  if (original === undefined) delete process.env.GOVERNED_NUCLEUS_STATE_DIR; else process.env.GOVERNED_NUCLEUS_STATE_DIR = original;
  if (originalSecret === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = originalSecret;
});

function row(overrides: Record<string, unknown> = {}) {
  const source = Buffer.from("approved corpus\n");
  const encrypted = encryptCorpusBytes(source);
  const id = "00000000-0000-4000-8000-000000000001";
  fs.mkdirSync(path.join(root, "corpora"), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(root, "corpora", `${id}.bin`), encrypted.ciphertext, { mode: 0o600 });
  const manifest = '{"approved":true}';
  return { approval_status: "approved", expires_at: new Date(Date.now() + 60_000).toISOString(), retention_until: new Date(Date.now() + 60_000).toISOString(),
    source_storage: "local-encrypted", source_locator: `${id}.bin`, source_generation: null, source_envelope: JSON.stringify(encrypted.envelope),
    source_bytes: source.length, source_sha256: sha256(source), manifest_json: manifest, manifest_sha256: sha256(manifest), ...overrides };
}
describe("CBS custody verifier", () => {
  it("rejects expired approval, wrong plaintext hash, and wrong manifest", async () => {
    await expect(verifiedApprovedCorpusBytes(row({ expires_at: new Date(0).toISOString() }))).rejects.toThrow("corpus_approval_not_current");
    await expect(verifiedApprovedCorpusBytes(row({ source_sha256: "0".repeat(64) }))).rejects.toThrow("corpus_provenance_validation_failed");
    await expect(verifiedApprovedCorpusBytes(row({ manifest_sha256: "0".repeat(64) }))).rejects.toThrow("corpus_provenance_validation_failed");
  });
  it("requires an immutable generation for object custody", async () => {
    await expect(verifiedApprovedCorpusBytes(row({ source_storage: "object-store-encrypted", source_generation: null }))).rejects.toThrow("corpus_generation_missing");
  });
});