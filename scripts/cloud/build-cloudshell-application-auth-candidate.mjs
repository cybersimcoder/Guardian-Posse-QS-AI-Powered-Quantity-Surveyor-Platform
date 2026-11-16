#!/usr/bin/env node
// Source-only unsigned successor; never changes an admitted release or VM.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();
const sourceRoot = path.join(root, "generated-artifacts/workspace-governance-pr");
const prior = path.join(sourceRoot, "generated-artifacts/gp-cloud-cloudshell-transport-candidate");
const output = path.join(root, "generated-artifacts/gp-cloud-application-auth-candidate");
const expected = "ce4ef360f5756246b97bf07b22483c510728cfa5a09159db7616b5c92fa5ad4c";
const spki = "cc4fcf1d85eb1eb27739f780389b280723e92b38418dfcf5ba8d67673474b7b5";
const keyId = "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1";
const sha = raw => crypto.createHash("sha256").update(raw).digest("hex");
const requireValue = (value, message) => { if (!value) throw new Error(message); };

const raw = fs.readFileSync(path.join(prior, "release-manifest.json"));
requireValue(sha(raw) === expected, "Prior manifest pin differs");
const manifest = JSON.parse(raw);
const envelope = JSON.parse(fs.readFileSync(path.join(prior, "release-signature.json")));
const trust = JSON.parse(fs.readFileSync(path.join(sourceRoot, "deploy/google-cloud/publisher-trust.json")));
const keys = trust.keys.filter(key => key.keyId === keyId && key.status === "active" && key.revoked !== true);
requireValue(keys.length === 1, "Publisher key is not admitted");
const publicKey = crypto.createPublicKey(keys[0].publicKeyPem);
requireValue(publicKey.asymmetricKeyType === "ec" &&
  publicKey.asymmetricKeyDetails.namedCurve === "prime256v1" &&
  sha(publicKey.export({ type: "spki", format: "der" })) === spki, "Publisher trust pin differs");
requireValue(envelope.schema === "gp.release-signature-envelope.v1" &&
  envelope.algorithm === "ECDSA_P256_SHA256" && envelope.keyId === keyId &&
  typeof envelope.signature === "string" &&
  crypto.verify("sha256", raw, publicKey, Buffer.from(envelope.signature, "base64")),
  "Prior publisher signature rejected");
requireValue(!fs.existsSync(output), "Never overwrite an existing candidate");
const gatewayName = "controls/cloudshell-gateway-template.py";
const names = new Set();
for (const entry of manifest.files) {
  requireValue(typeof entry.path === "string" && !path.isAbsolute(entry.path) &&
    !entry.path.split("/").some(part => ["", ".", ".."].includes(part)) &&
    !entry.path.includes("\\") && !names.has(entry.path), "Unsafe or duplicate payload path");
  names.add(entry.path);
  const file = path.join(prior, entry.path);
  requireValue(fs.lstatSync(file).isFile() &&
    fs.realpathSync(file).startsWith(fs.realpathSync(prior) + path.sep), "Unsafe payload");
  const bytes = fs.readFileSync(file);
  requireValue(bytes.length === entry.size && sha(bytes) === entry.sha256, "Prior payload differs");
}
requireValue(names.has(gatewayName), "Prior signed gateway missing");
const gateway = fs.readFileSync(path.join(root, "scripts/cloud/cloudshell-gateway-template.py"));
requireValue(gateway.toString().split("__ADMITTED_RELEASE_MANIFEST_SHA256__").length === 2,
  "Unexpected gateway derivation markers");
fs.mkdirSync(output, { mode: 0o700 });
for (const entry of manifest.files) {
  const target = path.join(output, entry.path);
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  if (entry.path === gatewayName) {
    fs.writeFileSync(target, gateway, { flag: "wx" });
    entry.size = gateway.length;
    entry.sha256 = sha(gateway);
  } else {
    fs.copyFileSync(path.join(prior, entry.path), target, fs.constants.COPYFILE_EXCL);
  }
}
const nextRaw = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
fs.writeFileSync(path.join(output, "release-manifest.json"), nextRaw, { flag: "wx" });
const report = {
  status: "UNSIGNED_GATEWAY_SUCCESSOR_PREPARED_NOT_ADMITTED",
  previousManifestSha256: expected, candidateManifestSha256: sha(nextRaw),
  changedPayloads: [gatewayName], unchangedComponents: manifest.components.length,
  priorPublisherSignatureVerified: true, signed: false, vmChanged: false,
  realGoogleProxyAcceptance: false, liveDataTransferred: false,
};
fs.writeFileSync(path.join(root, "generated-artifacts/gp-cloud-application-auth-preparation-report.json"),
  JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify({ ...report, directory: path.relative(root, output) }, null, 2));
