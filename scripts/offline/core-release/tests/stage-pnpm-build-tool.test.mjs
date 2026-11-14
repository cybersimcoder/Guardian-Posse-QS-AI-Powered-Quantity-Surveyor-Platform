import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { stagePnpmBuildTool, main } from "../stage-pnpm-build-tool.mjs";
import { hash, inventory } from "../production-dependency-inputs.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-pnpm-input-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cache = path.join(root, "cache"), output = path.join(root, "copy");
  fs.mkdirSync(path.join(cache, "bin"), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(cache, "package.json"), '{"name":"pnpm","version":"10.26.1"}');
  fs.writeFileSync(path.join(cache, "bin/pnpm.cjs"), "throw Error('TOOL_MUST_NEVER_EXECUTE');");
  const reference = { archiveSha256: "a".repeat(64), files: 2 };
  const review = path.join(root, "review.json");
  fs.writeFileSync(review, JSON.stringify({ schema: "gp.pnpm-tool-review.v1", version: "10.26.1",
    entry: "bin/pnpm.cjs", files: inventory(cache).files,
    basis: { archiveSha256: reference.archiveSha256, verification: "EXACT_PREVIOUSLY_PINNED_ARCHIVE" } }));
  const options = { mode: "stage", input: cache, review,
    reviewSha256: hash(fs.readFileSync(review)), output };
  const deps = { reference, runtime() {} };
  return { root, cache, output, review, options, deps };
}
test("plan reads all pinned vendor inputs without creating output or running a tool", t => {
  const f = fixture(t);
  const { output, ...options } = f.options;
  const result = stagePnpmBuildTool({ ...options, mode: "plan" },
    { ...f.deps, runtime() { assert.fail("native gate invoked in data-only plan"); } });
  assert.equal(result.status, "TOOL_INPUT_PLAN_NOT_COPIED");
  assert.equal(fs.existsSync(f.output), false);
  assert.equal(result.toolExecuted, false);
});
test("private copy matches the independent review and excludes unread Corepack metadata", t => {
  const f = fixture(t), marker = path.join(f.cache, ".corepack");
  fs.writeFileSync(marker, ["-----BEGIN ", "PRIVATE KEY-----"].join(""));
  const open = fs.openSync;
  t.mock.method(fs, "openSync", (file, ...args) => {
    assert.notEqual(file, marker, "Corepack metadata content must never be read");
    return open(file, ...args);
  });
  const result = stagePnpmBuildTool(f.options, f.deps);
  assert.equal(result.status, "REVIEWED_VENDOR_TOOL_STAGED_NOT_NATIVE_QUALIFIED");
  assert.equal(result.excludedCorepackMetadata, true);
  assert.equal(fs.existsSync(path.join(f.output, ".corepack")), false);
  assert.equal(fs.statSync(f.output).mode & 0o777, 0o700);
  assert.equal(result.releaseReady, false);
  assert.equal(result.toolExecuted, false);
});
for (const kind of ["changed", "extra", "directory", "link", "missing"]) {
  test(`${kind} cached input refuses before output without repairs`, t => {
    const f = fixture(t);
    if (kind === "changed") fs.appendFileSync(path.join(f.cache, "bin/pnpm.cjs"), "CHANGED");
    if (kind === "extra") fs.writeFileSync(path.join(f.cache, "extra.js"), "MUST_NOT_RUN");
    if (kind === "directory") fs.mkdirSync(path.join(f.cache, "unexpected"));
    if (kind === "link") fs.symlinkSync("/etc", path.join(f.cache, "extra"));
    if (kind === "missing") fs.unlinkSync(path.join(f.cache, "bin/pnpm.cjs"));
    assert.throws(() => stagePnpmBuildTool(f.options, f.deps));
    assert.equal(fs.existsSync(f.output), false);
  });
}
test("no reuse of an occupied tool destination", t => {
  const f = fixture(t); fs.mkdirSync(f.output); fs.writeFileSync(path.join(f.output, "KEEP"), "KEPT");
  assert.throws(() => stagePnpmBuildTool(f.options, f.deps), /EEXIST/);
  assert.equal(fs.readFileSync(path.join(f.output, "KEEP"), "utf8"), "KEPT");
});
test("an independent review pin is mandatory and cannot be replaced with a proposal", t => {
  const f = fixture(t);
  assert.throws(() => stagePnpmBuildTool({ ...f.options, reviewSha256: "0".repeat(64) }, f.deps),
    /INPUT_HASH_MISMATCH/);
  assert.throws(() => stagePnpmBuildTool(f.options), /INDEPENDENT_PINNED_VENDOR_REVIEW_REQUIRED/);
  for (const args of [["--install"], ["--stage", "--stage"], ["--stage", "--approve"]])
    assert.throws(() => main(args));
});
test("Linux cannot stage with the native gate, and malformed review paths never escape the cache", t => {
  const f = fixture(t);
  if (process.platform === "linux") {
    assert.throws(() => stagePnpmBuildTool(f.options, { reference: f.deps.reference }));
    assert.equal(fs.existsSync(f.output), false);
  }
  const value = JSON.parse(fs.readFileSync(f.review));
  value.files.find(row => row.path !== "bin/pnpm.cjs").path = "../outside";
  fs.writeFileSync(f.review, JSON.stringify(value));
  assert.throws(() => stagePnpmBuildTool({ ...f.options,
    reviewSha256: hash(fs.readFileSync(f.review)) }, f.deps), /UNSAFE_RELATIVE_PATH/);
  assert.equal(fs.existsSync(f.output), false);
});
test("source-reviewed public tool inventory binds every file of the independently pinned vendor archive", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = path.join(here, "../PNPM_TOOL_REVIEW.json"), bytes = fs.readFileSync(file);
  const value = JSON.parse(bytes);
  const { REFERENCE } = createRequire(import.meta.url)("../../verify-cached-pnpm.cjs");
  assert.equal(hash(bytes), "9abee1bfa7a21d1be17271317a2d7469addb5fbb3da404a09563df1482d06510");
  assert.equal(value.basis.archiveSha256, REFERENCE.archiveSha256);
  assert.equal(value.files.length, REFERENCE.files);
  assert.equal(value.basis.securityAuditPerformed, false);
  assert.equal(value.basis.publisherSignatureVerified, false);
  assert.equal(value.basis.releaseReady, false);
});
