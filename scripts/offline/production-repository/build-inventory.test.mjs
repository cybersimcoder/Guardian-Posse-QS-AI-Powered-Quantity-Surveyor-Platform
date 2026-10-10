import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { buildInventory } from "./build-inventory.mjs";
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-build-inventory-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "source-manifest.json"), JSON.stringify({
    inventorySha256: "a".repeat(64), gates: { productionReady: false },
  }));
  for (const name of ["artifacts/api-server/dist/index.mjs",
    "artifacts/guardian-qs/dist/public/index.html",
    "artifacts/ai-governance-evidence/dist/public/index.html", "lib/nucleus-sdk/dist/index.js"]) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), "fixture");
  }
  return root;
}
test("binds exact built bytes without asserting native or signed acceptance", t => {
  const root = fixture(t), first = buildInventory(root, "b".repeat(40));
  assert.equal(first.files.length, 4); assert.equal(first.productionReady, false);
  assert.equal(first.releaseMediaQualified, false);
  fs.writeFileSync(path.join(root, "lib/nucleus-sdk/dist/index.js"), "changed");
  assert.notEqual(buildInventory(root).files.at(-1).sha256, first.files.at(-1).sha256);
});
test("rejects missing outputs, unsafe symlinks and invalid commit pins", t => {
  const root = fixture(t);
  assert.throws(() => buildInventory(root, "not-a-commit"), /INVALID_SOURCE_COMMIT/);
  const entry = path.join(root, "lib/nucleus-sdk/dist/index.js");
  fs.unlinkSync(entry); assert.throws(() => buildInventory(root), /MISSING_BUILD_ENTRY/);
  fs.symlinkSync(path.join(root, "source-manifest.json"), entry);
  assert.throws(() => buildInventory(root), /UNSAFE_BUILD_PATH/);
});
