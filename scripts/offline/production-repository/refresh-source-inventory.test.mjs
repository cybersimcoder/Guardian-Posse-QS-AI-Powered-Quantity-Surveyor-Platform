import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { refreshSourceInventory } from "./refresh-source-inventory.mjs";
import { verifySource } from "./verify-source.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-inventory-refresh-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q", root]);
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(root, "scripts/example.mjs"), "export const source = true;\n");
  fs.writeFileSync(path.join(root, ".env.offline"), "SYNTHETIC_TEST_ONLY=fixture\n");
  fs.writeFileSync(path.join(root, "source-manifest.json"), JSON.stringify({
    schema: "gp.sovereign.production-source.v1",
    status: "SOURCE_CANDIDATE_NOT_PRODUCTION_QUALIFIED",
    files: [{ path: "retired-source.mjs" }],
    gates: { productionReady: false, releaseSignatures: "NOT_VERIFIED" },
  }));
  execFileSync("git", ["add", "."], { cwd: root });
  execFileSync("git", ["-c", "user.name=Inventory Test", "-c", "user.email=test@invalid",
    "commit", "-qm", "fixture"], { cwd: root });
  return root;
}

test("refresh hashes current tracked eligible bytes without restoring removed historical entries", t => {
  const root = fixture(t);
  fs.writeFileSync(path.join(root, "scripts/example.mjs"), "export const source = false;\n");
  const result = refreshSourceInventory(root);
  assert.equal(result.files, 1);
  assert.equal(result.productionReady, false);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "source-manifest.json")));
  assert.deepEqual(manifest.files.map(f => f.path), ["scripts/example.mjs"]);
  assert.equal(manifest.gates.releaseSignatures, "NOT_VERIFIED");
  assert.equal(verifySource(root).productionReady, false);
  assert.equal(fs.existsSync(path.join(root, "retired-source.mjs")), false);
});

test("unsafe eligible content refuses before inventory write", t => {
  const root = fixture(t);
  const before = fs.readFileSync(path.join(root, "source-manifest.json"));
  fs.writeFileSync(path.join(root, "scripts/example.mjs"), "ghp_" + "x".repeat(36));
  assert.throws(() => refreshSourceInventory(root), /CONTENT_REVIEW_REQUIRED/);
  assert.deepEqual(fs.readFileSync(path.join(root, "source-manifest.json")), before);
});

test("requires the exact checkout root and an unsigned non-ready candidate", t => {
  const root = fixture(t);
  assert.throws(() => refreshSourceInventory(path.join(root, "scripts")), /CHECKOUT_ROOT_REQUIRED/);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "source-manifest.json")));
  manifest.gates.productionReady = true;
  fs.writeFileSync(path.join(root, "source-manifest.json"), JSON.stringify(manifest));
  assert.throws(() => refreshSourceInventory(root), /CANDIDATE_INVENTORY_REQUIRED/);
});
