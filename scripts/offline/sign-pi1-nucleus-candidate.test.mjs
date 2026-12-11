// Unit tests for Pi 1 Nucleus detached Ed25519 candidate signing and verification.
// Uses disposable test keypairs in temporary directories only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { signCandidate } from "./sign-pi1-nucleus-candidate.mjs";
import { verifySignedCandidate } from "./verify-pi1-nucleus-signature.mjs";

const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

function makeFixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "pi1-sign-test-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const candidateDir = path.join(base, "candidate");
  fs.mkdirSync(path.join(candidateDir, "runtime/bin"), { recursive: true });
  const entry = Buffer.from("// disposable entry\n");
  const nc2 = Buffer.from("// disposable nc2\n");
  fs.writeFileSync(path.join(candidateDir, "runtime/bin/nucleus-field.js"), entry);
  fs.writeFileSync(path.join(candidateDir, "runtime/nc2Binary.js"), nc2);
  const manifest = {
    schema: "gp.pi1-nucleus.repair-candidate.v1",
    status: "UNSIGNED_NOT_APPROVED_FOR_INSTALLATION",
    target: { role: "existing-pi1-encoder", platform: "linux", arch: "arm64" },
    boundaries: { signatureVerified: false, physicalAcceptance: false, installationAuthorized: false },
    runtimeEntry: "runtime/bin/nucleus-field.js",
    nc2Runtime: { path: "runtime/nc2Binary.js", sha256: sha256(nc2) },
    files: [
      { path: "runtime/bin/nucleus-field.js", bytes: entry.length, sha256: sha256(entry) },
      { path: "runtime/nc2Binary.js", bytes: nc2.length, sha256: sha256(nc2) },
    ],
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  fs.writeFileSync(path.join(candidateDir, "candidate.json"), manifestBytes);

  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const privFile = path.join(base, "test-ed25519.key.pem");
  const pubFile = path.join(base, "test-ed25519.pub.pem");
  fs.writeFileSync(privFile, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  fs.writeFileSync(pubFile, publicKey.export({ type: "spki", format: "pem" }), { mode: 0o644 });
  const keyId = sha256(publicKey.export({ type: "spki", format: "der" }));

  return {
    base,
    candidateDir,
    manifestSha256: sha256(manifestBytes),
    privFile,
    pubFile,
    keyId,
    sigOut: path.join(base, "sig-out"),
  };
}

test("signs and verifies a valid candidate and cross-checks with openssl raw Ed25519", t => {
  const f = makeFixture(t);
  const signed = signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: f.sigOut,
    privateKeyFile: f.privFile,
  });
  assert.equal(signed.status, "SIGNED_CANDIDATE_NOT_INSTALLATION_OR_PHYSICAL_ACCEPTANCE");
  assert.equal(signed.publisherKeyId, f.keyId);
  assert.equal(signed.signatureVerified, true);
  assert.equal(signed.installationAuthorized, false);
  assert.equal(signed.physicalAcceptance, false);

  const verified = verifySignedCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureFile: path.join(f.sigOut, "candidate.json.sig"),
    publicKeyFile: f.pubFile,
    expectedKeyId: f.keyId,
  });
  assert.equal(verified.status, "PUBLISHER_SIGNATURE_AND_BYTES_VERIFIED_NOT_PHYSICAL_ACCEPTANCE");
  assert.equal(verified.signatureVerified, true);
  assert.equal(verified.installationAuthorized, false);
  assert.equal(verified.physicalAcceptance, false);

  const openssl = spawnSync("openssl", [
    "pkeyutl", "-verify", "-pubin", "-inkey", f.pubFile,
    "-rawin", "-in", path.join(f.candidateDir, "candidate.json"),
    "-sigfile", path.join(f.sigOut, "candidate.json.sig"),
  ], { encoding: "utf8" });
  if (!openssl.error) {
    assert.equal(openssl.status, 0, openssl.stderr);
  }
});

test("refuses insecure key permissions, symlinked keys, and non-Ed25519 keys", t => {
  const f = makeFixture(t);
  fs.chmodSync(f.privFile, 0o644);
  assert.throws(() => signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: path.join(f.base, "sig-perm"),
    privateKeyFile: f.privFile,
  }), /INSECURE_PRIVATE_KEY_PERMISSIONS/);
  fs.chmodSync(f.privFile, 0o600);

  const linkKey = path.join(f.base, "link.pem");
  fs.symlinkSync(f.privFile, linkKey);
  assert.throws(() => signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: path.join(f.base, "sig-link"),
    privateKeyFile: linkKey,
  }), /SYMLINK_REFUSED/);

  const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const rsaFile = path.join(f.base, "rsa.pem");
  fs.writeFileSync(rsaFile, rsa.privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  assert.throws(() => signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: path.join(f.base, "sig-rsa"),
    privateKeyFile: rsaFile,
  }), /ED25519_REQUIRED/);
});

test("refuses writing signature inside candidate directory or overwriting existing output", t => {
  const f = makeFixture(t);
  assert.throws(() => signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: path.join(f.candidateDir, "sig"),
    privateKeyFile: f.privFile,
  }), /SIGNATURE_OUTPUT_MUST_BE_OUTSIDE_CANDIDATE/);

  signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: f.sigOut,
    privateKeyFile: f.privFile,
  });
  assert.throws(() => signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: f.sigOut,
    privateKeyFile: f.privFile,
  }), /SIGNATURE_OUTPUT_EXISTS/);
});

test("verifier rejects key-id mismatch, wrong public key, private-key pin, corrupted signature, and tampered payload", t => {
  const f = makeFixture(t);
  signCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureOutDir: f.sigOut,
    privateKeyFile: f.privFile,
  });
  const sigFile = path.join(f.sigOut, "candidate.json.sig");

  assert.throws(() => verifySignedCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureFile: sigFile,
    publicKeyFile: f.pubFile,
    expectedKeyId: "0".repeat(64),
  }), /PUBLISHER_KEY_ID_MISMATCH/);

  assert.throws(() => verifySignedCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureFile: sigFile,
    publicKeyFile: f.privFile,
    expectedKeyId: f.keyId,
  }), /PRIVATE_KEY_REFUSED_AS_PUBLIC_PIN/);

  const other = crypto.generateKeyPairSync("ed25519");
  const otherPub = path.join(f.base, "other.pub.pem");
  fs.writeFileSync(otherPub, other.publicKey.export({ type: "spki", format: "pem" }));
  const otherKeyId = sha256(other.publicKey.export({ type: "spki", format: "der" }));
  assert.throws(() => verifySignedCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureFile: sigFile,
    publicKeyFile: otherPub,
    expectedKeyId: otherKeyId,
  }), /INVALID_PUBLISHER_SIGNATURE/);

  const badSig = Buffer.from(fs.readFileSync(sigFile));
  badSig[0] ^= 0xff;
  const badSigFile = path.join(f.base, "bad.sig");
  fs.writeFileSync(badSigFile, badSig);
  assert.throws(() => verifySignedCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureFile: badSigFile,
    publicKeyFile: f.pubFile,
    expectedKeyId: f.keyId,
  }), /INVALID_PUBLISHER_SIGNATURE/);

  fs.writeFileSync(path.join(f.candidateDir, "runtime/nc2Binary.js"), "// tampered\n");
  assert.throws(() => verifySignedCandidate({
    candidateDir: f.candidateDir,
    expectedManifestSha256: f.manifestSha256,
    signatureFile: sigFile,
    publicKeyFile: f.pubFile,
    expectedKeyId: f.keyId,
  }), /CANDIDATE_BYTES_MISMATCH/);
});
