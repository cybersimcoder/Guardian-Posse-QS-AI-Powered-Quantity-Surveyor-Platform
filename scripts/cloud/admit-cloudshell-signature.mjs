#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";

const root = path.resolve("generated-artifacts/workspace-governance-pr");
const applicationAuth = process.argv[2] === "--application-auth";
const release = applicationAuth
  ? path.resolve("generated-artifacts/gp-cloud-application-auth-candidate")
  : path.join(root, "generated-artifacts/gp-cloud-cloudshell-transport-candidate");
const expectedManifest = applicationAuth
  ? "ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072"
  : "ce4ef360f5756246b97bf07b22483c510728cfa5a09159db7616b5c92fa5ad4c";
const expectedSpki = "cc4fcf1d85eb1eb27739f780389b280723e92b38418dfcf5ba8d67673474b7b5";
const keyId = "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1";
const envelopeFile = process.argv[applicationAuth ? 3 : 2];
if (!envelopeFile) throw new Error("Provide the public signature envelope.");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const raw = fs.readFileSync(path.join(release, "release-manifest.json"));
if (sha(raw) !== expectedManifest) throw new Error("Candidate manifest identity differs.");
const envelopeRaw = fs.readFileSync(envelopeFile);
const envelope = JSON.parse(envelopeRaw);
if (envelope.schema !== "gp.release-signature-envelope.v1" ||
    envelope.algorithm !== "ECDSA_P256_SHA256" || envelope.keyId !== keyId ||
    typeof envelope.signature !== "string" ||
    Buffer.from(envelope.signature, "base64").toString("base64") !== envelope.signature) {
  throw new Error("Unexpected public signature envelope.");
}
const registryPath = path.join(root, "deploy/google-cloud/publisher-trust.json");
const keys = JSON.parse(fs.readFileSync(registryPath)).keys.filter(key => key.keyId === keyId);
if (keys.length !== 1 || keys[0].status !== "active" || keys[0].revoked === true) {
  throw new Error("Publisher key is not independently admitted.");
}
const publicKey = crypto.createPublicKey(keys[0].publicKeyPem);
if (publicKey.asymmetricKeyType !== "ec" || publicKey.asymmetricKeyDetails.namedCurve !== "prime256v1" ||
    sha(publicKey.export({ type: "spki", format: "der" })) !== expectedSpki) {
  throw new Error("Publisher trust pin differs.");
}
const signature = Buffer.from(envelope.signature, "base64");
if (!crypto.verify("sha256", raw, publicKey, signature)) throw new Error("Publisher signature rejected.");
const changed = Buffer.from(raw);
changed[changed.length - 1] ^= 1;
if (crypto.verify("sha256", changed, publicKey, signature)) throw new Error("Tampering was not rejected.");
const destination = path.join(release, "release-signature.json");
if (fs.existsSync(destination)) {
  if (!fs.readFileSync(destination).equals(envelopeRaw)) throw new Error("Existing envelope differs; refusing replacement.");
} else fs.writeFileSync(destination, envelopeRaw, { flag: "wx" });
const { verifyCloudRelease } = await import(pathToFileURL(path.join(root, "scripts/cloud/cloud-release.mjs")));
const result = await verifyCloudRelease(release, registryPath, keyId);
const report = { ...result, manifestSha256: expectedManifest, spkiSha256: expectedSpki,
  signatureEnvelopeSha256: sha(envelopeRaw), alteredManifestRejected: true,
  vmChanged: false, targetAcceptancePending: true };
fs.writeFileSync(applicationAuth
  ? "generated-artifacts/cloudshell-browser-qa/application-auth-publisher-verification.json"
  : "generated-artifacts/cloudshell-browser-qa/publisher-verification.json",
JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
