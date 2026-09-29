import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// macOS needs an unlocked user Keychain; exercise that path on the actual Mac.
if (process.platform === "darwin") {
  console.log("SKIP: run provisioning on the logged-in Mac to verify Keychain access");
  process.exit(0);
}

const root = mkdtempSync(join(tmpdir(), "nucleus-provision-test-"));
chmodSync(root, 0o700);
const script = resolve("scripts/offline/provision-nucleus-credentials.mjs");
const run = () => spawnSync(process.execPath, [script], {
  encoding: "utf8",
  env: { ...process.env, NUCLEUS_CREDENTIALS_DIR: root },
});
try {
  const first = run();
  assert.equal(first.status, 0, first.stderr || first.stdout);
  const identities = ["encoder", "decoder"].map(role => {
    const dir = join(root, role);
    const request = JSON.parse(readFileSync(join(dir, "enrollment-request.json"), "utf8"));
    const state = JSON.parse(readFileSync(join(dir, "credential-state.json"), "utf8"));
    assert.equal(request.mode, role);
    assert.equal(request.credentialId, state.credentialId);
    for (const file of ["private-key.blob", "credential-state.json", "enrollment-request.json", "offline-queue.key", "public-key.pem"]) {
      assert.equal(statSync(join(dir, file)).mode & 0o077, 0, `${role}/${file} is not owner-only`);
    }
    assert.equal(readFileSync(join(dir, "public-key.pem"), "utf8"), request.publicKeyPem);
    return { id: state.credentialId, digest: createHash("sha256").update(readFileSync(join(dir, "private-key.blob"))).digest("hex") };
  });
  assert.notEqual(identities[0].id, identities[1].id, "roles share an identity");
  const second = run();
  assert.equal(second.status, 0, second.stderr || second.stdout);
  for (const [index, role] of ["encoder", "decoder"].entries()) {
    const dir = join(root, role);
    assert.equal(JSON.parse(readFileSync(join(dir, "credential-state.json"), "utf8")).credentialId, identities[index].id);
    assert.equal(createHash("sha256").update(readFileSync(join(dir, "private-key.blob"))).digest("hex"), identities[index].digest);
  }
  const encoderKey = join(root, "encoder", "private-key.blob");
  const originalKey = readFileSync(encoderKey);
  writeFileSync(encoderKey, generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const mismatched = run();
  assert.notEqual(mismatched.status, 0, "existing identity accepted an unrelated private key");
  assert.match(mismatched.stderr, /refusing automatic rotation/);
  writeFileSync(encoderKey, originalKey, { mode: 0o600 });
  unlinkSync(join(root, "encoder", "public-key.pem"));
  const partial = run();
  assert.notEqual(partial.status, 0, "incomplete identity was silently regenerated");
  assert.match(partial.stderr, /refusing automatic rotation/);
  assert.equal(JSON.parse(readFileSync(join(root, "decoder", "credential-state.json"), "utf8")).credentialId, identities[1].id);
  console.log("PASS: distinct, owner-only, idempotent identities; partial identity rejected");
} finally {
  rmSync(root, { recursive: true, force: true });
}