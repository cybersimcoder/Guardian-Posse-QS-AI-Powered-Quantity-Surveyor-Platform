import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { assembleCandidate, frontendBase, inspectPayload, verifyCloudRelease, fileDigest, sha256 } from "./cloud-release.mjs";

const profile = JSON.parse(fs.readFileSync(new URL("../../deploy/google-cloud/fresh-cloud-profile.json", import.meta.url), "utf8"));

async function fixture(t, algorithm = "Ed25519") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-cloud-release-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runtime = path.join(root, "isolated-api");
  fs.mkdirSync(path.join(runtime, "dist"), { recursive: true });
  fs.mkdirSync(path.join(runtime, "node_modules"));
  fs.writeFileSync(path.join(runtime, "dist/index.mjs"), "// fixture only\n");
  fs.writeFileSync(path.join(runtime, "dist/cloud-first-admin-policy.json"), JSON.stringify({
    schema: "gp.cloud-first-admin-policy.v1", publicSetupDenied: true,
    runtimeOverride: false, enrollmentImplemented: false,
  }));
  fs.writeFileSync(path.join(runtime, "dist/cloud-boot-policy.json"), JSON.stringify({
    schema: "gp.cloud-boot-policy.v1", cloudPilotBuild: true,
    automaticStartupTasksAllowed: false, governedTrainingWorkerAllowed: false,
    mutableRuntimeRelayAllowed: false, runtimeOverride: false, allImportEffectsQualified: false,
  }));
  for (const c of profile.components.filter(c => c.kind === "web")) {
    const dir = path.join(root, c.directory, "dist/public");
    fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
    fs.writeFileSync(path.join(dir, "assets/index-fixture.js"), "// fixture only");
    fs.writeFileSync(path.join(dir, "index.html"), '<script type="module" src="/fixture/assets/index-fixture.js"></script>');
  }
  const output = path.join(root, "generated-artifacts", "candidate");
  const result = await assembleCandidate({ root, runtime, output, profile, provenance: { fixture: true } });
  // Ephemeral test-only key. Never a production authority and never written to disk.
  const keys = algorithm === "Ed25519" ? crypto.generateKeyPairSync("ed25519") :
    crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const registryPath = path.join(root, "external-registry.json");
  fs.writeFileSync(registryPath, JSON.stringify({ keys: [{
    keyId: "test-fixture-only", status: "active", publicKeyPem: keys.publicKey.export({ type: "spki", format: "pem" }),
    algorithm, spkiSha256: sha256(keys.publicKey.export({ type: "spki", format: "der" })),
  }] }));
  const sign = () => fs.writeFileSync(path.join(output, "release-signature.json"), JSON.stringify({
    schema: "gp.release-signature-envelope.v1", algorithm, keyId: "test-fixture-only",
    signature: crypto.sign(algorithm === "Ed25519" ? null : "sha256", fs.readFileSync(path.join(output, "release-manifest.json")), keys.privateKey).toString("base64"),
  }));
  const verify = () => verifyCloudRelease(output, registryPath, "test-fixture-only");
  return { root, output, runtime, result, registryPath, sign, verify };
}

test("web-only rebuilding preserves the previously admitted API archive exactly", async t => {
  const f = await fixture(t);
  f.sign();
  const manifest = JSON.parse(fs.readFileSync(path.join(f.output, "release-manifest.json"), "utf8"));
  const api = manifest.components.find(c => c.kind === "api");
  fs.writeFileSync(path.join(f.runtime, "dist/index.mjs"), "// must not be rebuilt or packaged\n");
  const output = path.join(f.root, "generated-artifacts", "web-only");
  await assembleCandidate({ root: f.root, output, profile, provenance: { fixture: true },
    frozenApi: { release: f.output, manifestSha256: await fileDigest(path.join(f.output, "release-manifest.json")) } });
  assert.equal(await fileDigest(path.join(output, api.payload)), await fileDigest(path.join(f.output, api.payload)));
});

test("web-only rebuilding rejects a changed previously admitted API archive", async t => {
  const f = await fixture(t);
  f.sign();
  const digest = await fileDigest(path.join(f.output, "release-manifest.json"));
  const manifest = JSON.parse(fs.readFileSync(path.join(f.output, "release-manifest.json"), "utf8"));
  fs.appendFileSync(path.join(f.output, manifest.components.find(c => c.kind === "api").payload), "tampered");
  await assert.rejects(assembleCandidate({ root: f.root,
    output: path.join(f.root, "generated-artifacts", "web-only"), profile, provenance: { fixture: true },
    frozenApi: { release: f.output, manifestSha256: digest } }), /archive differs/);
});
test("all 11 selected components are assembled, with every metadata file hash-bound", async t => {
  const f = await fixture(t);
  const m = JSON.parse(fs.readFileSync(path.join(f.output, "release-manifest.json")));
  assert.equal(f.result.components, 11);
  assert.equal(m.components.filter(c => c.kind === "web").length, 10);
  assert.equal(m.components.filter(c => c.kind === "api").length, 1);
  assert.equal(m.files.length, 14);
  assert.equal(await fileDigest(path.join(f.output, "release-manifest.json")), f.result.manifestSha256);
  assert.equal(fs.existsSync(path.join(f.output, "release-signature.json")), false);
  await assert.rejects(f.verify); // preparing a candidate never invents a signature
  f.sign();
  assert.deepEqual(await f.verify(), { status: "PUBLISHER_SIGNATURE_AND_FILES_VERIFIED", components: 11,
    productionQualified: false, deploymentAuthorized: false });
});

test("new cloud assembly refuses missing or reopened first-admin build policy", async t => {
  const f = await fixture(t);
  const policy = path.join(f.runtime, "dist/cloud-first-admin-policy.json");
  fs.unlinkSync(policy);
  await assert.rejects(assembleCandidate({
    root: f.root, runtime: f.runtime, output: path.join(f.root, "generated-artifacts/missing"),
    profile, provenance: { fixture: true },
  }), /first-admin deny build policy/);
  fs.writeFileSync(policy, JSON.stringify({
    schema: "gp.cloud-first-admin-policy.v1", publicSetupDenied: false,
    runtimeOverride: false, enrollmentImplemented: false,
  }));
  await assert.rejects(assembleCandidate({
    root: f.root, runtime: f.runtime, output: path.join(f.root, "generated-artifacts/reopened"),
    profile, provenance: { fixture: true },
  }), /closed first-admin build/);
});

test("missing or permissive cloud startup policy cannot be packaged", async t => {
  const f = await fixture(t);
  const policy = path.join(f.runtime, "dist/cloud-boot-policy.json");
  const original = fs.readFileSync(policy, "utf8");
  for (const field of ["automaticStartupTasksAllowed", "governedTrainingWorkerAllowed", "mutableRuntimeRelayAllowed", "runtimeOverride"]) {
    fs.writeFileSync(policy, JSON.stringify({ ...JSON.parse(original), [field]: true }));
    await assert.rejects(() => assembleCandidate({ root: f.root, runtime: f.runtime,
      output: path.join(f.root, "generated-artifacts", "permissive-" + field), profile, provenance: {} }), /boot policy/);
  }
  fs.unlinkSync(policy);
  await assert.rejects(() => assembleCandidate({ root: f.root, runtime: f.runtime,
    output: path.join(f.root, "generated-artifacts", "missing-boot-policy"), profile, provenance: {} }), /boot policy/);
});

test("the existing verifier accepts HSM-compatible P-256 signatures without losing Ed25519 support", async t => {
  const f = await fixture(t, "ECDSA_P256_SHA256"); f.sign();
  assert.equal((await f.verify()).status, "PUBLISHER_SIGNATURE_AND_FILES_VERIFIED");
  const envelopePath = path.join(f.output, "release-signature.json");
  const envelope = JSON.parse(fs.readFileSync(envelopePath));
  envelope.algorithm = "Ed25519";
  fs.writeFileSync(envelopePath, JSON.stringify(envelope));
  await assert.rejects(f.verify);
});

for (const filename of ["payloads/api-server.tar.gz", "runtime-contract.json", "build-provenance.json", "payload-inventory.json"]) {
  test(`rejects changed signed bytes: ${filename}`, async t => {
    const f = await fixture(t);
    f.sign();
    fs.appendFileSync(path.join(f.output, filename), "tampered");
    await assert.rejects(f.verify, /mismatch/);
  });
}

test("rejects an altered manifest and an unexpected signing authority", async t => {
  const f = await fixture(t); f.sign();
  fs.appendFileSync(path.join(f.output, "release-manifest.json"), "\n");
  await assert.rejects(f.verify);
  f.sign();
  await assert.rejects(() => verifyCloudRelease(f.output, f.registryPath, "another-authority"));
});

test("rejects self-contained trust, revoked trust, and duplicate key IDs", async t => {
  const f = await fixture(t); f.sign();
  const registry = JSON.parse(fs.readFileSync(f.registryPath));
  const inside = path.join(f.output, "untrusted-registry.json");
  fs.copyFileSync(f.registryPath, inside);
  await assert.rejects(() => verifyCloudRelease(f.output, inside, "test-fixture-only"), /outside/);
  fs.unlinkSync(inside);
  registry.keys[0].revoked = true;
  fs.writeFileSync(f.registryPath, JSON.stringify(registry));
  await assert.rejects(f.verify, /not active/);
  delete registry.keys[0].revoked;
  registry.keys.push(registry.keys[0]);
  fs.writeFileSync(f.registryPath, JSON.stringify(registry));
  await assert.rejects(f.verify, /exactly once/);
});

test("rejects extra files, empty directories, missing payloads and symlink replacements", async t => {
  const f = await fixture(t); f.sign();
  const extra = path.join(f.output, "unexpected");
  fs.writeFileSync(extra, "extra");
  await assert.rejects(f.verify, /Unexpected/);
  fs.unlinkSync(extra);
  fs.mkdirSync(extra);
  await assert.rejects(f.verify, /Unexpected/);
  fs.rmdirSync(extra);
  const target = path.join(f.output, "payloads/api-server.tar.gz");
  fs.unlinkSync(target);
  await assert.rejects(f.verify, /missing/);
  fs.symlinkSync(f.registryPath, target);
  await assert.rejects(f.verify, /non-regular/);
});

test("rejects malicious signed paths and duplicate manifest entries", async t => {
  const f = await fixture(t);
  const filename = path.join(f.output, "release-manifest.json");
  const original = fs.readFileSync(filename, "utf8");
  for (const badPath of ["../outside", "/outside", "payloads/../outside", "payloads\\outside", "release-signature.json"]) {
    const manifest = JSON.parse(original); manifest.files[0].path = badPath;
    fs.writeFileSync(filename, JSON.stringify(manifest)); f.sign();
    await assert.rejects(f.verify, /Invalid/);
  }
  const manifest = JSON.parse(original); manifest.files.push(manifest.files[0]);
  fs.writeFileSync(filename, JSON.stringify(manifest)); f.sign();
  await assert.rejects(f.verify, /duplicate/);
});

test("payload inspection permits portable pnpm links but rejects escaping or absolute links", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-cloud-links-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "file"), "fixture");
  const link = path.join(root, "link");
  fs.symlinkSync("file", link); assert.equal(inspectPayload(root), 1); fs.unlinkSync(link);
  fs.symlinkSync(root, link); assert.throws(() => inspectPayload(root), /symlink/); fs.unlinkSync(link);
  fs.symlinkSync("../", link); assert.throws(() => inspectPayload(root), /symlink/);
});

test("routes are taken from real asset URLs, never invented directory-name defaults", () => {
  assert.equal(frontendBase('<script src="/assets/index-abc.js"></script>'), "/");
  assert.equal(frontendBase('<script src="/sovereign-desktop-agent/assets/index-abc.js"></script>'), "/sovereign-desktop-agent/");
  assert.equal(frontendBase('<script src="https://plausible.io/js/script.js"></script><script src="/kojie-tools/assets/index-abc.js"></script>'), "/kojie-tools/");
  assert.throws(() => frontendBase('<script src="/one/assets/index-a.js"></script><script src="/two/assets/index-b.js"></script>'));
  for (const src of ["https://evil.invalid/a.js", "../assets/a.js", "/x/../assets/a.js"]) {
    assert.throws(() => frontendBase(`<script src="${src}"></script>`));
  }
});

test("candidate publication never overwrites a previous candidate or follows a symlinked output parent", async t => {
  const f = await fixture(t);
  await assert.rejects(() => assembleCandidate({ root: f.root, runtime: f.runtime, output: f.output, profile, provenance: {} }), /new direct child/);
  await assert.rejects(() => assembleCandidate({ root: f.root, runtime: f.runtime, output: path.join(f.root, "elsewhere"), profile, provenance: {} }), /new direct child/);
});
