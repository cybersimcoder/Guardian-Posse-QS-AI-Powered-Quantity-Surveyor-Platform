import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { verifySource } from "./verify-source.mjs";

const hash = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-source-verifier-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "source.txt"), "approved source", { mode: 0o644 });
  const files = [{ path: "source.txt", mode: "100644", bytes: 15, sha256: hash("approved source") }];
  const manifest = {
    schema: "gp.sovereign.production-source.v1", status: "SOURCE_CANDIDATE_NOT_PRODUCTION_QUALIFIED",
    files, inventorySha256: hash(JSON.stringify(files)), gates: { productionReady: false },
  };
  const save = () => fs.writeFileSync(path.join(root, "source-manifest.json"), JSON.stringify(manifest));
  save();
  return { root, manifest, save };
}
test("verifies exact source without promoting signature or native acceptance", t => {
  const f = fixture(t);
  assert.equal(verifySource(f.root).files, 1);
  assert.equal(verifySource(f.root).productionReady, false);
  assert.equal(verifySource(f.root).releaseSignatureVerified, false);
});
test("rejects altered bytes and execute-bit drift", t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, "source.txt"), "modified source");
  assert.throws(() => verifySource(f.root), /MISMATCH/);
  fs.writeFileSync(path.join(f.root, "source.txt"), "approved source");
  fs.chmodSync(path.join(f.root, "source.txt"), 0o755);
  assert.throws(() => verifySource(f.root), /MISMATCH/);
});
test("rejects inventory tampering, duplicate paths and readiness promotion", t => {
  const f = fixture(t);
  f.manifest.files[0].bytes = 1; f.save();
  assert.throws(() => verifySource(f.root), /INVALID_SOURCE_INVENTORY/);
  f.manifest.files[0].bytes = 15;
  f.manifest.files.push({ ...f.manifest.files[0] });
  f.manifest.inventorySha256 = hash(JSON.stringify(f.manifest.files)); f.save();
  assert.throws(() => verifySource(f.root), /UNSAFE_INVENTORY_ENTRY/);
  f.manifest.files.pop(); f.manifest.inventorySha256 = hash(JSON.stringify(f.manifest.files));
  f.manifest.gates.productionReady = true; f.save();
  assert.throws(() => verifySource(f.root), /INVALID_SOURCE_INVENTORY/);
});
test("rejects traversal and symlink substitution", t => {
  const f = fixture(t);
  f.manifest.files[0].path = "../source.txt";
  f.manifest.inventorySha256 = hash(JSON.stringify(f.manifest.files)); f.save();
  assert.throws(() => verifySource(f.root), /UNSAFE_INVENTORY_ENTRY/);
  f.manifest.files[0].path = "source.txt";
  f.manifest.inventorySha256 = hash(JSON.stringify(f.manifest.files)); f.save();
  fs.renameSync(path.join(f.root, "source.txt"), path.join(f.root, "real.txt"));
  fs.symlinkSync("real.txt", path.join(f.root, "source.txt"));
  assert.throws(() => verifySource(f.root), /UNSAFE_SOURCE_FILE/);
});
