import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { signWithKms } from "./kms-sign-manifest.mjs";
import { sha256 } from "./cloud-release.mjs";

const version = "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-kms-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const pair = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }); // test only
  const manifestPath = path.join(root, "manifest.json"), output = path.join(root, "envelope.json");
  const bytes = Buffer.from(JSON.stringify({ schema: "gp.cloud-release-manifest.v1",
    product: "guardian-posse-cloud-platform", status: "SIGNING_CANDIDATE_NOT_PRODUCTION_QUALIFIED" }));
  fs.writeFileSync(manifestPath, bytes);
  const metadata = { name: version, algorithm: "EC_SIGN_P256_SHA256", protectionLevel: "HSM", state: "ENABLED" };
  const calls = [];
  let corruptSignature = false;
  const run = (command, args) => {
    assert.equal(command, "gcloud"); calls.push(args);
    if (args.includes("describe")) return JSON.stringify(metadata);
    const arg = flag => args.find(a => a.startsWith(flag + "="))?.slice(flag.length + 1);
    if (args.includes("get-public-key")) {
      fs.writeFileSync(arg("--output-file"), pair.publicKey.export({ type: "spki", format: "pem" }));
    } else if (args.includes("asymmetric-sign")) {
      const snapshot = fs.readFileSync(arg("--input-file"));
      assert.deepEqual(snapshot, bytes);
      fs.writeFileSync(arg("--signature-file"), crypto.sign("sha256",
        corruptSignature ? Buffer.from("different manifest") : snapshot, pair.privateKey));
    } else throw new Error("unexpected fake gcloud command");
    return "";
  };
  const options = { manifestPath, output, keyVersion: version, expectedManifestSha256: sha256(bytes),
    expectedSpkiSha256: sha256(pair.publicKey.export({ type: "spki", format: "der" })), run };
  return { options, metadata, calls, bytes, pair, corrupt: () => { corruptSignature = true; } };
}

test("KMS adapter signs only the pinned manifest with the approved HSM public-key identity", t => {
  const f = fixture(t), result = signWithKms(f.options);
  assert.equal(result.signatureVerified, true);
  assert.equal(result.productionQualified, false);
  const envelope = JSON.parse(fs.readFileSync(f.options.output));
  assert.equal(envelope.algorithm, "ECDSA_P256_SHA256");
  assert.equal(envelope.keyId, version);
  assert.equal(crypto.verify("sha256", f.bytes, f.pair.publicKey, Buffer.from(envelope.signature, "base64")), true);
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls.some(args => args.includes("create") || args.includes("add-iam-policy-binding")), false);
});

for (const [property, value] of [["algorithm", "EC_SIGN_P384_SHA384"], ["protectionLevel", "SOFTWARE"],
  ["state", "DISABLED"], ["name", version.replace("/1", "/2")]]) {
  test(`rejects unapproved live KMS metadata: ${property}`, t => {
    const f = fixture(t); f.metadata[property] = value;
    assert.throws(() => signWithKms(f.options), /approved enabled HSM/);
    assert.equal(f.calls.length, 1);
    assert.equal(fs.existsSync(f.options.output), false);
  });
}

test("wrong project or missing manifest pins cannot trigger a signing API call", t => {
  const f = fixture(t);
  assert.throws(() => signWithKms({ ...f.options, keyVersion: version.replace("creatorvault-467515", "cpwe-ai-pcaas") }), /approved project/);
  assert.throws(() => signWithKms({ ...f.options, expectedManifestSha256: "0".repeat(64) }), /digest/);
  assert.throws(() => signWithKms({ ...f.options, expectedSpkiSha256: "" }), /pins/);
  assert.equal(f.calls.length, 0);
});

test("a substituted public key prevents use of the remote signing operation", t => {
  const f = fixture(t);
  assert.throws(() => signWithKms({ ...f.options, expectedSpkiSha256: "0".repeat(64) }), /trust pin/);
  assert.equal(f.calls.length, 2);
  assert.equal(fs.existsSync(f.options.output), false);
});

test("bad KMS response signature is rejected without publishing an envelope", t => {
  const f = fixture(t); f.corrupt();
  assert.throws(() => signWithKms(f.options), /independent verification/);
  assert.equal(fs.existsSync(f.options.output), false);
});

test("a preexisting envelope is never overwritten or resigned", t => {
  const f = fixture(t); fs.writeFileSync(f.options.output, "retained");
  assert.throws(() => signWithKms(f.options), /refusing to overwrite/);
  assert.equal(f.calls.length, 0);
  assert.equal(fs.readFileSync(f.options.output, "utf8"), "retained");
});
