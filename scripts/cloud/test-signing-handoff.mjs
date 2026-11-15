import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { prepareSigningHandoff } from "./prepare-signing-handoff.mjs";
import { sha256 } from "./cloud-release.mjs";

async function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-sign-handoff-"));
  try {
    const generated = path.join(root, "generated-artifacts"), release = path.join(root, "candidate");
    fs.mkdirSync(generated); fs.mkdirSync(release);
    for (const name of ["kms-sign-manifest.mjs", "cloud-release.mjs", "fresh-cloud-preflight.mjs"]) {
      const destination = path.join(root, "scripts/cloud", name);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(new URL(name, import.meta.url), destination);
    }
    const payload = Buffer.from("SYNTHETIC FIXTURE ONLY");
    fs.writeFileSync(path.join(release, "fixture.tar.gz"), payload);
    fs.writeFileSync(path.join(release, "release-manifest.json"), JSON.stringify({
      schema: "gp.cloud-release-manifest.v1", product: "guardian-posse-cloud-platform",
      status: "SIGNING_CANDIDATE_NOT_PRODUCTION_QUALIFIED",
      components: Array.from({ length: 11 }, (_, i) => ({ directory: `artifacts/fixture-${i}` })),
      files: [{ path: "fixture.tar.gz", size: payload.length, sha256: sha256(payload) }],
    }));
    const publicKey = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }).publicKey;
    const registry = path.join(root, "trust.json");
    fs.writeFileSync(registry, JSON.stringify({ keys: [{
      keyId: "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1",
      status: "active", algorithm: "ECDSA_P256_SHA256",
      publicKeyPem: publicKey.export({ type: "spki", format: "pem" }),
      spkiSha256: sha256(publicKey.export({ type: "spki", format: "der" })),
    }] }));
    await run({ root, release, registry, output: path.join(generated, "handoff") });
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test("portable handoff preserves exact bytes without signing or importing the API", () => fixture(async options => {
  const result = await prepareSigningHandoff(options);
  assert.equal(result.signed, false);
  assert.equal(result.credentialsRead, false);
  assert.equal(result.applicationStarted, false);
  assert.deepEqual(fs.readFileSync(path.join(options.output, "release-manifest.json")),
    fs.readFileSync(path.join(options.release, "release-manifest.json")));
  execFileSync("bash", ["-n", path.join(options.output, "sign-candidate.sh")]);
  execFileSync("sha256sum", ["-c", "SHA256SUMS"], { cwd: options.output });
  // Import from outside the workspace proves the copied module closure exists.
  execFileSync(process.execPath, ["--input-type=module", "-e",
    "await import('./scripts/cloud/kms-sign-manifest.mjs')"], { cwd: options.output, env: { PATH: process.env.PATH } });
  assert(!fs.existsSync(path.join(options.output, "release-signature.json")));
  await assert.rejects(() => prepareSigningHandoff(options), /new direct child/);
}));

test("payload tampering and unsafe output paths fail before handoff creation", () => fixture(async options => {
  fs.writeFileSync(path.join(options.release, "fixture.tar.gz"), "changed");
  await assert.rejects(() => prepareSigningHandoff(options), /file mismatch/);
  assert(!fs.existsSync(options.output));
  await assert.rejects(() => prepareSigningHandoff({ ...options, output: path.join(options.root, "outside") }), /new direct child/);
}));

test("revoked keys and candidate-carried trust cannot prepare a signing request", () => fixture(async options => {
  const value = JSON.parse(fs.readFileSync(options.registry));
  value.keys[0].status = "revoked";
  fs.writeFileSync(options.registry, JSON.stringify(value));
  await assert.rejects(() => prepareSigningHandoff(options), /active/);
  const nested = path.join(options.release, "trust.json");
  fs.copyFileSync(options.registry, nested);
  await assert.rejects(() => prepareSigningHandoff({ ...options, registry: nested }), /external/);
}));
