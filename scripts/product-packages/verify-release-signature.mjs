#!/usr/bin/env node
/* External-trust Ed25519 / P-256 release-manifest verifier; private keys are never read
 * from environment values, only an operator-controlled file path is used by
 * the builder. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
const [releaseArg, registryArg, expectedId] = process.argv.slice(2);
if (!releaseArg || !registryArg || !expectedId) throw new Error("usage: verify-release-signature RELEASE TRUST_REGISTRY EXPECTED_KEY_ID");
if (!path.isAbsolute(registryArg)) throw new Error("release trust registry must be an approved absolute path");
const release = path.resolve(releaseArg), registryPath = path.resolve(registryArg);
const envelope = JSON.parse(fs.readFileSync(path.join(release, "release-signature.json"), "utf8"));
if (envelope.schema !== "gp.release-signature-envelope.v1" || !["Ed25519", "ECDSA_P256_SHA256"].includes(envelope.algorithm) || envelope.keyId !== expectedId || typeof envelope.signature !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.signature) || Buffer.from(envelope.signature, "base64").toString("base64") !== envelope.signature) throw new Error("invalid or unexpected release signature envelope");
const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
const entry = (registry.keys || registry).find?.(item => item.keyId === expectedId);
if (!entry) throw new Error("expected release trust key is not pinned");
let publicKey;
if (typeof entry.publicKeyPem === "string") publicKey = entry.publicKeyPem;
else if (typeof entry.publicKeyPath === "string" && path.isAbsolute(entry.publicKeyPath)) publicKey = fs.readFileSync(entry.publicKeyPath, "utf8");
else throw new Error("trust entry requires PEM or absolute publicKeyPath");
const key = crypto.createPublicKey(publicKey);
if (envelope.algorithm === "Ed25519" && key.asymmetricKeyType !== "ed25519") throw new Error("release trust key must be Ed25519");
if (envelope.algorithm === "ECDSA_P256_SHA256" &&
    (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1" ||
     entry.algorithm !== "ECDSA_P256_SHA256" || !/^[a-f0-9]{64}$/.test(entry.spkiSha256 || ""))) {
  throw new Error("P-256 release trust requires an explicit algorithm and independent SPKI pin");
}
if (entry.spkiSha256) {
  const actual = crypto.createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
  if (actual !== entry.spkiSha256) throw new Error("pinned SPKI fingerprint mismatch");
}
const manifest = fs.readFileSync(path.join(release, "release-manifest.json"));
if (!crypto.verify(envelope.algorithm === "Ed25519" ? null : "sha256", manifest, key, Buffer.from(envelope.signature, "base64"))) throw new Error("release manifest signature verification failed");
console.log("release signature verified");