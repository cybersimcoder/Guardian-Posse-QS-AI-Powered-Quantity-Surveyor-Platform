import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { prepareHubCodebook, sanitizedObservation } from "./mac-hub-codebook.mjs";
import { publishCodebook } from "./publish-nucleus-codebook.mjs";

const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hub-codebook-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
function nativeFixture() {
  let n = 0;
  return {
    platform: "darwin", arch: "arm64", wait: async () => {},
    capture: () => JSON.stringify({
      schema: "nucleus-native-host-observation-v1", source: "encoder-host-os-observation",
      platform: "darwin", arch: "arm64", observedAt: new Date(1700000000000 + ++n * 1000).toISOString(),
      uptimeSeconds: 100 + n, loadAverage: [1, 2, 3],
      totalMemoryBytes: 16000000, freeMemoryBytes: 8000000 + n,
      secret: "TEST_ONLY_UNAPPROVED_FIELD",
    }),
  };
}
async function candidate(root) {
  const out = path.join(root, "candidate");
  await prepareHubCodebook({ out, approvalId: "test-approval", samples: 8, intervalMs: 100 }, nativeFixture());
  return path.join(out, "codebook-v2.json");
}
function signed(root, artifactFile) {
  // Disposable test authority only; never used by preparation/publication commands.
  const keys = crypto.generateKeyPairSync("ed25519");
  const publicPem = keys.publicKey.export({ type: "spki", format: "pem" });
  const fingerprint = hash(keys.publicKey.export({ type: "spki", format: "der" }));
  const digest = JSON.parse(fs.readFileSync(artifactFile)).artifactDigest;
  const signature = crypto.sign(null, Buffer.from(`nucleus-codebook-v2:${digest}`), keys.privateKey).toString("base64");
  const publicKeyFile = path.join(root, "public.pem");
  const signatureFile = path.join(root, "signature.b64");
  fs.writeFileSync(publicKeyFile, publicPem);
  fs.writeFileSync(signatureFile, signature);
  const publicationRoot = path.join(root, "publications");
  fs.mkdirSync(publicationRoot);
  return { artifactFile, publicKeyFile, signatureFile, expectedSignerFingerprint: fingerprint, publicationRoot };
}
test("native preparation gate refuses cloud Linux without creating files", async t => {
  const root = setup(t), out = path.join(root, "candidate");
  await assert.rejects(prepareHubCodebook({ out, approvalId: "approved-training" },
    { platform: "linux", arch: "x64" }), /native Apple Silicon/);
  assert.equal(fs.existsSync(out), false);
});
test("preparation creates a private candidate and exact held-out smoke results, not acceptance", async t => {
  const root = setup(t), out = path.join(root, "candidate");
  const report = await prepareHubCodebook({ out, approvalId: "test-approval", samples: 8, intervalMs: 100 }, nativeFixture());
  assert.equal(report.trainingSamples, 6);
  assert.equal(report.heldOutSamples, 2);
  assert.equal(report.productionReady, false);
  assert.equal(report.status, "UNSIGNED_CANDIDATE_NOT_ACTIVATED");
  assert.equal(report.rawSamplesRetained, false);
  assert.ok(report.cases.every(x => x.exact && x.inputDigest === x.restoredDigest && Number.isFinite(x.payloadSavingsPercent)));
  assert.deepEqual(fs.readdirSync(out).sort(), ["codebook-v2.json", "preparation-report.json"]);
  assert.equal(fs.statSync(out).mode & 0o777, 0o700);
  assert.equal(fs.statSync(path.join(out, "codebook-v2.json")).mode & 0o777, 0o600);
  assert.ok(!fs.readFileSync(path.join(out, "codebook-v2.json"), "utf8").includes("TEST_ONLY_UNAPPROVED_FIELD"));
  await assert.rejects(prepareHubCodebook({ out, approvalId: "test-approval", samples: 8, intervalMs: 100 }, nativeFixture()), /already exists/);
});
test("approval and sample bounds fail closed", async t => {
  const root = setup(t), out = path.join(root, "candidate");
  await assert.rejects(prepareHubCodebook({ out, approvalId: "", samples: 8 }, nativeFixture()), /approval/);
  await assert.rejects(prepareHubCodebook({ out, approvalId: "test-approval", samples: 1 }, nativeFixture()), /8–128/);
  const deps = nativeFixture();
  const first = deps.capture();
  deps.capture = () => first;
  await assert.rejects(prepareHubCodebook({ out, approvalId: "test-approval", samples: 8 }, deps), /increasing timestamps/);
  assert.equal(fs.existsSync(out), false);
});
test("publication verifies pinned signer and creates an immutable normalized artifact", async t => {
  const root = setup(t);
  const options = signed(root, await candidate(root));
  const input = JSON.parse(fs.readFileSync(options.artifactFile));
  input.unapprovedExtra = "DO_NOT_PUBLISH";
  fs.writeFileSync(options.artifactFile, JSON.stringify(input));
  const result = publishCodebook(options);
  assert.equal(result.productionReady, false);
  assert.equal(result.status, "SIGNED_DISTRIBUTION_ONLY_NOT_ACTIVATED");
  const folder = path.join(options.publicationRoot, result.artifactDigest);
  assert.equal(fs.readFileSync(path.join(folder, "codebook-v2.json"), "utf8").includes("DO_NOT_PUBLISH"), false);
  for (const entry of result.files) {
    const bytes = fs.readFileSync(path.join(folder, entry.name));
    assert.equal(hash(bytes), entry.sha256);
    assert.equal(bytes.length, entry.bytes);
  }
  assert.throws(() => publishCodebook(options), /already exists/);
  assert.deepEqual(fs.readdirSync(options.publicationRoot), [result.artifactDigest]);
});
test("wrong signer pin, forged signature and tampered artifact cannot publish", async t => {
  const root = setup(t), options = signed(root, await candidate(root));
  assert.throws(() => publishCodebook({ ...options, expectedSignerFingerprint: "0".repeat(64) }), /pinned fingerprint/);
  fs.writeFileSync(options.signatureFile, Buffer.alloc(64).toString("base64"));
  assert.throws(() => publishCodebook(options), /signature/);
  const artifact = JSON.parse(fs.readFileSync(options.artifactFile));
  artifact.entries[0].centroid[0] ^= 1;
  fs.writeFileSync(options.artifactFile, JSON.stringify(artifact));
  assert.throws(() => publishCodebook(options), /digest/);
  assert.deepEqual(fs.readdirSync(options.publicationRoot), []);
});
test("symlinked inputs and concurrent publication locks are refused", async t => {
  const root = setup(t), options = signed(root, await candidate(root));
  const link = path.join(root, "linked-artifact.json");
  fs.symlinkSync(options.artifactFile, link);
  assert.throws(() => publishCodebook({ ...options, artifactFile: link }));
  const digest = JSON.parse(fs.readFileSync(options.artifactFile)).artifactDigest;
  const lock = path.join(options.publicationRoot, `.${digest}.publication.lock`);
  fs.writeFileSync(lock, "another publisher");
  assert.throws(() => publishCodebook(options), /EEXIST/);
  assert.equal(fs.readFileSync(lock, "utf8"), "another publisher");
});
test("sample allowlist rejects nonfinite fields and strips unrelated content", () => {
  const raw = JSON.parse(nativeFixture().capture());
  assert.ok(!sanitizedObservation(JSON.stringify(raw)).toString().includes("TEST_ONLY_UNAPPROVED_FIELD"));
  raw.loadAverage[0] = "secret";
  assert.throws(() => sanitizedObservation(JSON.stringify(raw)), /Invalid native sample/);
});
test("publication refuses private-key input rather than treating it as a public trust root", async t => {
  const root = setup(t), options = signed(root, await candidate(root));
  // Marker-only fixture, not production key material.
  fs.writeFileSync(options.publicKeyFile, ["-----BEGIN ", "PRIVATE KEY-----\nNOT_A_KEY\n-----END PRIVATE KEY-----\n"].join(""));
  assert.throws(() => publishCodebook(options), /Public-only SPKI/);
  assert.deepEqual(fs.readdirSync(options.publicationRoot), []);
});
