import { describe, expect, it } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { canonicalJson, sanitizeLearningRecord, sha256, verifyEvidenceBundle, verifySignedReview } from "./sovereignDogfoodingGate.js";
import { loadSovereignArtifactTrustedKeys, resolveContainedCanonicalFile, verifyDetachedEd25519Artifact } from "../lib/sovereignPackage.js";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("sovereign dogfooding cryptographic boundaries", () => {
  it("canonicalizes deterministically and rejects sensitive learning data", () => {
    expect(canonicalJson({ b: 1, a: [true] })).toBe('{"a":[true],"b":1}');
    expect(() => sanitizeLearningRecord({ lesson: "x", apiKey: "no" })).toThrow(/allowlisted/);
    expect(() => sanitizeLearningRecord({ observedBehavior: "Bearer abcdefghijklmnopqrstuvwxyz" })).toThrow(/secret/i);
  });
  it("verifies a registered-key review and rejects payload tampering or expiry", () => {
    const pair = generateKeyPairSync("ed25519");
    const release = { release_id: "r1", artifact_digest: "a".repeat(64), manifest_digest: "b".repeat(64) };
    const payload = { releaseId: "r1", actor: "reviewer@example.test", role: "BUILDER", verdict: true, expiresAt: new Date(Date.now() + 60_000).toISOString(), artifactDigest: release.artifact_digest, manifestDigest: release.manifest_digest, runDigests: ["c".repeat(64)], trainingContentDigest: "d".repeat(64), modelIdentity: "bounded-model", adapterIdentity: null };
    const signature = sign(null, Buffer.from(canonicalJson(payload)), pair.privateKey).toString("base64");
    const key = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    expect(verifySignedReview({ payload, signature, publicKey: key, actor: payload.actor, release }).digest).toBe(sha256(canonicalJson(payload)));
    expect(() => verifySignedReview({ payload: { ...payload, verdict: false }, signature, publicKey: key, actor: payload.actor, release })).toThrow(/signature/i);
    expect(() => verifySignedReview({ payload: { ...payload, expiresAt: "2000-01-01T00:00:00.000Z" }, signature, publicKey: key, actor: payload.actor, release })).toThrow(/expired/i);
  });
  it("fails closed for wrong evidence key or digest", () => {
    const one = generateKeyPairSync("ed25519"), two = generateKeyPairSync("ed25519"), payload = { version: 1 };
    const bytes = Buffer.from(canonicalJson(payload));
    const attackerPublicKey = one.publicKey.export({ type: "spki", format: "pem" }).toString();
    const trustedPublicKey = two.publicKey.export({ type: "spki", format: "pem" }).toString();
    const bundle = {
      payload,
      payloadDigest: sha256(bytes),
      signature: sign(null, bytes, one.privateKey).toString("base64"),
      keyId: "customer-evidence",
      algorithm: "Ed25519",
      publicKey: attackerPublicKey,
    };
    expect(verifyEvidenceBundle(bundle, {
      expectedKeyId: "customer-evidence",
      trustedKeysJson: JSON.stringify({ "customer-evidence": trustedPublicKey }),
    })).toBe(false);
    expect(verifyEvidenceBundle(bundle, {
      expectedKeyId: "customer-evidence",
      trustedKeysJson: JSON.stringify({ "customer-evidence": attackerPublicKey }),
    })).toBe(true);
    expect(verifyEvidenceBundle(bundle, {
      expectedKeyId: "other-key",
      trustedKeysJson: JSON.stringify({ "customer-evidence": attackerPublicKey }),
    })).toBe(false);
  });
  it("cryptographically verifies artifact bytes rather than signed status", () => {
    const one = generateKeyPairSync("ed25519"), two = generateKeyPairSync("ed25519"), bytes = Buffer.from("immutable artifact");
    const original = process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON;
    process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON = JSON.stringify({ "artifact-key": one.publicKey.export({ type: "spki", format: "pem" }).toString() });
    const material = { algorithm: "Ed25519", keyId: "artifact-key", signature: sign(null, bytes, one.privateKey).toString("base64") };
    expect(verifyDetachedEd25519Artifact(bytes, material)).toBe(true);
    expect(verifyDetachedEd25519Artifact(Buffer.from("tampered"), material)).toBe(false);
    process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON = JSON.stringify({ "artifact-key": two.publicKey.export({ type: "spki", format: "pem" }).toString() });
    expect(verifyDetachedEd25519Artifact(bytes, material)).toBe(false);
    expect(verifyDetachedEd25519Artifact(bytes, { ...material, signature: "" })).toBe(false);
    expect(verifyDetachedEd25519Artifact(bytes, { ...material, algorithm: "SHA256" })).toBe(false);
    if (original === undefined) delete process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON;
    else process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON = original;
  });
  it("uses only the external trust registry and rejects malformed/substituted trust", () => {
    const trusted = generateKeyPairSync("ed25519"), attacker = generateKeyPairSync("ed25519"), bytes = Buffer.from("canonical manifest bytes");
    const dir = mkdtempSync(join(tmpdir(), "sovereign-trust-")), keyPath = join(dir, "trusted.pem");
    writeFileSync(keyPath, trusted.publicKey.export({ type: "spki", format: "pem" }));
    const original = process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON;
    try {
      process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON = JSON.stringify({ pinned: { publicKeyPath: keyPath } });
      expect(loadSovereignArtifactTrustedKeys().has("pinned")).toBe(true);
      const valid = { algorithm: "Ed25519", keyId: "pinned", signature: sign(null, bytes, trusted.privateKey).toString("base64") };
      expect(verifyDetachedEd25519Artifact(bytes, valid)).toBe(true);
      expect(verifyDetachedEd25519Artifact(bytes, { ...valid, publicKey: attacker.publicKey.export({ type: "spki", format: "pem" }).toString(), signature: sign(null, bytes, attacker.privateKey).toString("base64") } as any)).toBe(false);
      expect(verifyDetachedEd25519Artifact(bytes, { ...valid, keyId: "unknown" })).toBe(false);
      process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON = "{malformed";
      expect(() => loadSovereignArtifactTrustedKeys()).toThrow(/Invalid SOVEREIGN/);
      process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON = `{"same":"x","same":"y"}`;
      expect(() => loadSovereignArtifactTrustedKeys()).toThrow(/duplicate/i);
    } finally {
      if (original === undefined) delete process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON; else process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON = original;
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("contains manifest artifact and detached-signature paths beneath one real root", () => {
    const parent = mkdtempSync(join(tmpdir(), "sovereign-path-")), root = join(parent, "root"), sibling = join(parent, "root-evil");
    mkdirSync(root); mkdirSync(sibling); writeFileSync(join(root, "artifact.bin"), "ok"); writeFileSync(join(root, "artifact.sig"), "sig"); writeFileSync(join(sibling, "stolen"), "no");
    symlinkSync(join(sibling, "stolen"), join(root, "escape"));
    expect(resolveContainedCanonicalFile(root, "artifact.bin")).toBe(join(root, "artifact.bin"));
    expect(resolveContainedCanonicalFile(root, "artifact.sig")).toBe(join(root, "artifact.sig"));
    expect(() => resolveContainedCanonicalFile(root, "../root-evil/stolen")).toThrow(/contained|escapes/);
    expect(() => resolveContainedCanonicalFile(root, join(sibling, "stolen"))).toThrow(/contained/);
    expect(() => resolveContainedCanonicalFile(root, "escape")).toThrow(/escapes/);
    expect(() => resolveContainedCanonicalFile(root, "../root-evil")).toThrow();
    rmSync(parent, { recursive: true, force: true });
  });
});