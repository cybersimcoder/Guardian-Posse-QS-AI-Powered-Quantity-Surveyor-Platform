#!/usr/bin/env node
// Run on the authorized signing host/Cloud Shell. No private key is exported,
// read from environment variables, generated locally, or included in the output.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { sha256 } from "./cloud-release.mjs";

export function signWithKms({ manifestPath, keyVersion, expectedManifestSha256, expectedSpkiSha256, output, run = execFileSync }) {
  const match = /^projects\/(creatorvault-467515)\/locations\/(us-central1)\/keyRings\/(gp-cloud-release-signing)\/cryptoKeys\/(gp-cloud-platform)\/cryptoKeyVersions\/([1-9]\d*)$/.exec(keyVersion);
  if (!match) throw new Error("Only the approved project, location and dedicated release key are allowed.");
  if (!/^[a-f0-9]{64}$/.test(expectedManifestSha256) || !/^[a-f0-9]{64}$/.test(expectedSpkiSha256)) throw new Error("Explicit manifest and independent SPKI SHA-256 pins are required.");
  if (fs.existsSync(output)) throw new Error("Signature output already exists; refusing to overwrite.");
  const bytes = fs.readFileSync(manifestPath);
  const manifest = JSON.parse(bytes);
  if (sha256(bytes) !== expectedManifestSha256 || manifest.schema !== "gp.cloud-release-manifest.v1" ||
      manifest.product !== "guardian-posse-cloud-platform" || manifest.status !== "SIGNING_CANDIDATE_NOT_PRODUCTION_QUALIFIED") {
    throw new Error("Candidate identity or exact manifest digest does not match the approved signing request.");
  }
  const [, project, location, keyring, key, version] = match;
  const flags = [`--project=${project}`, `--location=${location}`, `--keyring=${keyring}`, `--key=${key}`];
  const metadata = JSON.parse(run("gcloud", ["kms", "keys", "versions", "describe", version, ...flags, "--format=json"], { encoding: "utf8" }));
  if (metadata.name !== keyVersion || metadata.algorithm !== "EC_SIGN_P256_SHA256" ||
      metadata.protectionLevel !== "HSM" || metadata.state !== "ENABLED") throw new Error("KMS key is not the approved enabled HSM P-256 version.");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-kms-release-"));
  try {
    const publicFile = path.join(temp, "public.pem");
    run("gcloud", ["kms", "keys", "versions", "get-public-key", version, ...flags, `--output-file=${publicFile}`], { stdio: "pipe" });
    const publicKey = crypto.createPublicKey(fs.readFileSync(publicFile));
    if (publicKey.asymmetricKeyType !== "ec" || publicKey.asymmetricKeyDetails?.namedCurve !== "prime256v1" ||
        sha256(publicKey.export({ type: "spki", format: "der" })) !== expectedSpkiSha256) throw new Error("KMS public key does not match the independently approved trust pin.");
    // Sign a private snapshot of the already-approved bytes, not a mutable input path.
    const snapshot = path.join(temp, "manifest.json"), signatureFile = path.join(temp, "signature.der");
    fs.writeFileSync(snapshot, bytes, { flag: "wx" });
    run("gcloud", ["kms", "asymmetric-sign", ...flags, `--version=${version}`,
      "--digest-algorithm=sha256", `--input-file=${snapshot}`, `--signature-file=${signatureFile}`], { stdio: "pipe" });
    const signature = fs.readFileSync(signatureFile);
    if (!crypto.verify("sha256", bytes, publicKey, signature)) throw new Error("KMS signature failed local independent verification.");
    const envelope = { schema: "gp.release-signature-envelope.v1", algorithm: "ECDSA_P256_SHA256",
      keyId: keyVersion, signature: signature.toString("base64") };
    fs.writeFileSync(output, JSON.stringify(envelope, null, 2) + "\n", { flag: "wx" });
    return { keyVersion, manifestSha256: expectedManifestSha256, signatureVerified: true, productionQualified: false };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const [manifestPath, keyVersion, expectedManifestSha256, expectedSpkiSha256, output] = process.argv.slice(2);
    if (process.argv.length !== 7) throw new Error("Usage: kms-sign-manifest.mjs MANIFEST KEY_VERSION MANIFEST_SHA256 APPROVED_SPKI_SHA256 NEW_ENVELOPE_PATH");
    console.log(JSON.stringify(signWithKms({ manifestPath, keyVersion, expectedManifestSha256, expectedSpkiSha256, output }), null, 2));
  } catch (error) {
    console.error(`KMS_SIGNING_REJECTED: ${error.message}`);
    process.exitCode = 1;
  }
}
