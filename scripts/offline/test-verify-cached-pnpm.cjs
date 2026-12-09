"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), zlib = require("node:zlib");
const { verifyCachedPnpm } = require("./verify-cached-pnpm.cjs");
const hash = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture(t) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-cache-manager-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const root = path.join(home, ".cache/node/corepack/v1/pnpm/10.26.1");
  fs.mkdirSync(path.join(root, "bin"), { recursive: true, mode: 0o700 });
  const files = [["package.json", Buffer.from('{"name":"pnpm","version":"10.26.1"}')],
    ["bin/pnpm.cjs", Buffer.from("throw Error('THIS_TOOL_MUST_NOT_EXECUTE');")]];
  for (const [p, b] of files) fs.writeFileSync(path.join(root, p), b, { mode: 0o600 });
  const json = Buffer.from(JSON.stringify(files.map(([p, b]) => [p, b.length, hash(b)])));
  return { home, root, uid: process.getuid(),
    inventoryGzipBase64: zlib.gzipSync(json).toString("base64"),
    reference: { files: 2, inventorySha256: hash(json) } };
}
test("verifies every cached input without running the CLI and excludes only root Corepack metadata", t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, ".corepack"), "PRIVATE_METADATA_MUST_NOT_BE_READ");
  const r = verifyCachedPnpm(f, f.reference);
  assert.equal(r.filesVerified, 2); assert.equal(r.toolExecuted, false); assert.equal(r.writes, false);
  assert.equal(r.corepackMetadataExcluded, true); assert.equal(r.entry, path.join(f.root, "bin/pnpm.cjs"));
  assert.equal(fs.readFileSync(path.join(f.root, ".corepack"), "utf8"), "PRIVATE_METADATA_MUST_NOT_BE_READ");
});
test("changed, missing, additional, linked and writable cache inputs fail closed", t => {
  for (const [change, reason] of [
    [f => fs.writeFileSync(path.join(f.root, "bin/pnpm.cjs"), "changed"), /CACHED_PNPM_FILE_MISMATCH/],
    [f => fs.unlinkSync(path.join(f.root, "bin/pnpm.cjs")), /CACHED_PNPM_FILE_MISSING/],
    [f => fs.writeFileSync(path.join(f.root, "foreign.cjs"), ""), /UNEXPECTED_CACHED_PNPM_INPUT/],
    [f => fs.symlinkSync("/no-target", path.join(f.root, "foreign")), /UNSAFE_CACHED_PNPM_INPUT/],
    [f => fs.chmodSync(path.join(f.root, "package.json"), 0o666), /UNSAFE_CACHED_PNPM_INPUT/],
  ]) {
    const f = fixture(t); change(f);
    assert.throws(() => verifyCachedPnpm(f, f.reference), reason);
  }
});
test("production reference cannot be supplied by package metadata or an untrusted inventory", t => {
  const f = fixture(t);
  assert.throws(() => verifyCachedPnpm(f), /CACHED_PNPM_REFERENCE_MISMATCH/);
  assert.throws(() => verifyCachedPnpm({ ...f, inventoryGzipBase64: "invalid" }), /INVALID_CACHED_PNPM_REFERENCE/);
});
