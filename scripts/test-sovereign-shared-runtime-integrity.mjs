import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const repository = path.resolve(import.meta.dirname, "..");
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const manifestPath = "artifacts/api-server/src/data/sovereign-package-manifest.json";
const inventoryPath = "artifacts/api-server/src/data/sovereign-package-shared-runtime-integrity.json";
const separatePath = "desktop/lsoa-agent/release/fixture-mac-arm64.zip";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-shared-integrity-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name, bytes) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  };
  for (const script of ["scripts/generate-sovereign-package-integrity.mjs", "scripts/lib/file-digest.mjs"])
    write(script, fs.readFileSync(path.join(repository, script)));
  for (const name of [
    "artifacts/api-server/dist/index.mjs",
    "artifacts/api-server/dist/chunk-fixture.mjs",
    "artifacts/ai-governance-evidence/dist/public/index.html",
    "artifacts/ai-governance-evidence/dist/public/assets/fixture.js",
    "artifacts/guardian-qs/dist/public/index.html",
    "artifacts/guardian-qs/dist/public/assets/legal.js",
    "lib/nucleus-sdk/dist/index.js",
    "lib/nucleus-sdk/dist/bin/nucleus-field.js",
    "lib/nucleus-sdk/dist/runtime-data.json",
  ]) write(name, "fixture-only");
  const manifest = {
    sharedRuntimeDeliveryIntegrityPath: inventoryPath,
    sharedRuntimeDeliveryIntegritySha256: "0".repeat(64),
    components: [
      { id: "verigate", deliveryIntegrity: { artifacts: [] } },
      { id: "lsoa", deliveryIntegrity: { artifacts: [
        { path: separatePath, sha256: digest("separate-fixture") },
      ] } },
    ],
  };
  write(manifestPath, JSON.stringify(manifest));
  const run = (...args) => spawnSync(process.execPath,
    [path.join(root, "scripts/generate-sovereign-package-integrity.mjs"), ...args],
    { cwd: root, encoding: "utf8", timeout: 5000 });
  const read = name => JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
  return { root, write, run, read };
}

test("explicit source profile inventories actual runtime and legal bytes without claiming separate media", t => {
  const f = fixture(t), result = f.run("--shared-runtime-only");
  assert.equal(result.status, 0, result.stderr);
  const inventory = f.read(inventoryPath);
  assert.equal(inventory.validationProfile, "shared-runtime-source-build");
  assert.equal(inventory.separateMediaVerification, "NOT_PERFORMED");
  assert.deepEqual(inventory.separatelyDeclaredComponentIds, ["lsoa"]);
  for (const key of ["signingVerified", "activationVerified", "productionReady"])
    assert.equal(inventory[key], false);
  assert.equal(inventory.artifacts.length, 9);
  assert.ok(inventory.artifacts.every(a => a.signature.status === "unsigned"));
  const manifest = f.read(manifestPath);
  assert.equal(manifest.components[1].deliveryIntegrity.artifacts[0].path, separatePath);
  assert.equal(manifest.sharedRuntimeDeliveryIntegritySha256,
    digest(fs.readFileSync(path.join(f.root, inventoryPath))));
  assert.match(result.stdout, /separate desktop\/native media, signatures and activation NOT VERIFIED/);
  assert.equal(f.run("--shared-runtime-only", "--check").status, 0);
  assert.equal(f.run("--check").status, 1, "full-media check must not accept source-only success");
});

test("default full release still refuses missing desktop media without writing inventory", t => {
  const f = fixture(t), result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Manifest component lsoa declares a missing or unsafe artifact/);
  assert.equal(fs.existsSync(path.join(f.root, inventoryPath)), false);
});

test("full release verifies the declared separate bytes and rejects changed media", t => {
  const f = fixture(t);
  f.write(separatePath, "separate-fixture");
  assert.equal(f.run().status, 0);
  assert.equal(f.run("--check").status, 0);
  f.write(separatePath, "changed");
  const result = f.run("--check");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /stale artifact hash/);
});

test("source-profile check rejects changed runtime bytes and inventory trust roots", t => {
  const f = fixture(t);
  assert.equal(f.run("--shared-runtime-only").status, 0);
  f.write("artifacts/api-server/dist/chunk-fixture.mjs", "changed");
  assert.match(f.run("--shared-runtime-only", "--check").stderr, /inventory is stale/);
  assert.equal(f.run("--shared-runtime-only").status, 0);
  const manifest = f.read(manifestPath);
  manifest.sharedRuntimeDeliveryIntegritySha256 = "0".repeat(64);
  f.write(manifestPath, JSON.stringify(manifest));
  assert.match(f.run("--shared-runtime-only", "--check").stderr, /trust root is stale/);
});

for (const entry of [
  "artifacts/api-server/dist/index.mjs",
  "artifacts/ai-governance-evidence/dist/public/index.html",
  "artifacts/guardian-qs/dist/public/index.html",
  "lib/nucleus-sdk/dist/index.js",
]) {
  test(`source scope cannot omit required entrypoint: ${entry}`, t => {
    const f = fixture(t);
    fs.unlinkSync(path.join(f.root, entry));
    assert.equal(f.run("--shared-runtime-only").status, 1);
    assert.equal(fs.existsSync(path.join(f.root, inventoryPath)), false);
  });
}

test("source scope refuses linked runtime directories and linked files", t => {
  const f = fixture(t), directory = path.join(f.root, "lib/nucleus-sdk/dist");
  fs.renameSync(directory, `${directory}-original`);
  fs.symlinkSync("dist-original", directory);
  assert.match(f.run("--shared-runtime-only").stderr, /runtime directory is unsafe/);
  fs.unlinkSync(directory);
  fs.renameSync(`${directory}-original`, directory);
  const file = path.join(directory, "index.js");
  fs.unlinkSync(file);
  fs.symlinkSync("runtime-data.json", file);
  assert.match(f.run("--shared-runtime-only").stderr, /Unsafe runtime artifact/);
});

test("unknown or repeated scope flags fail closed", t => {
  const f = fixture(t);
  for (const args of [["--skip-integrity"], ["--shared-runtime-only", "--shared-runtime-only"]])
    assert.equal(f.run(...args).status, 1);
  assert.equal(fs.existsSync(path.join(f.root, inventoryPath)), false);
});
