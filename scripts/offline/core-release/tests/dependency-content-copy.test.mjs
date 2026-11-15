import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { hash, inventory } from "../production-dependency-inputs.mjs";
import { APPROVAL, CONSENT, copyPolicy, reviewContentCopy, prepareContentCopy } from "../dependency-content-copy.mjs";
import { proposedContentPolicy, reviewedScope, prepareReviewedDependencies } from "../reviewed-dependency-content.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const header = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
// Deliberately synthetic text, NOT a cryptographic key or copied public fixture.
const fixtureText = `export const testOnly = "${header}\\nRklYVFVSRV9PTkxZX05PVF9BX0tFWQ==\\n-----END PRIVATE KEY-----";\n`;
const put = (root, rel, bytes) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, typeof bytes === "object" && !Buffer.isBuffer(bytes) ?
    JSON.stringify(bytes) : bytes, { mode: 0o600 });
  return file;
};
function snapshot(root) {
  const rows = [];
  const walk = (parent, prefix = "") => {
    for (const name of fs.readdirSync(parent).sort()) {
      const file = path.join(parent, name), rel = prefix + name, s = fs.lstatSync(file);
      if (s.isDirectory()) walk(file, rel + "/");
      else rows.push({ path: rel, mode: s.mode, sha256: hash(fs.readFileSync(file)) });
    }
  };
  walk(root); return rows;
}
function fixture(t, approved = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-content-copy-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const work = path.join(root, "work"), input = path.join(work, "deployment/node_modules");
  const manifest = put(input, "fixture/package.json", { name: "fixture", version: "1.0.0" });
  const mhash = hash(fs.readFileSync(manifest));
  const definitions = [
    ["fixture/parser.js", `throw Error("SOURCE_MUST_NOT_EXECUTE"); const h="${header}";`, "RETAIN_EXACT_DELIMITER_FILE"],
    ["fixture/library.dylib", Buffer.concat([Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0]), Buffer.from(header + "\0")]), "RETAIN_EXACT_DELIMITER_FILE"],
    ["fixture/test-key.js", fixtureText, "OMIT_EXACT_PUBLIC_FIXTURE"],
    ["fixture/types.d.ts", fixtureText.replace("export const", "export declare const"), "OMIT_EXACT_PUBLIC_FIXTURE"],
  ];
  const rules = definitions.map(([name, bytes, disposition]) => {
    const file = put(input, name, bytes), b = fs.readFileSync(file);
    return { path: name, size: b.length, sha256: hash(b), markerCount: 1,
      packageName: "fixture", packageVersion: "1.0.0", manifestPath: "fixture/package.json",
      manifestSha256: mhash, disposition };
  });
  put(input, "fixture/LICENSE", "SYNTHETIC_LICENSE_MUST_REMAIN");
  put(input, ".modules.yaml", "installer metadata");
  put(input, ".pnpm/lock.yaml", "installer lock");
  const scope = { rules, evidenceSha256: "e".repeat(64),
    sourceCommit: "c".repeat(40), buildReceiptSha256: "b".repeat(64) };
  const policy = copyPolicy(scope);
  if (approved) policy.approval = APPROVAL;
  const policyFile = put(root, "policy.json", policy);
  const options = { inputRoot: input, preparationRoot: work, policyFile,
    policySha256: hash(fs.readFileSync(policyFile)), output: path.join(root, "candidate"),
    executionConsent: CONSENT };
  return { root, input, scope, policy, options,
    review: () => reviewContentCopy(Object.fromEntries(Object.entries(options)
      .filter(([k]) => !["output", "executionConsent"].includes(k))), scope),
    copy: hooks => prepareContentCopy(options, scope, hooks) };
}

test("shipped proposal is exact, fixed to 13 retains and two omissions, and grants no execution", () => {
  const actual = JSON.parse(fs.readFileSync(path.join(HERE, "../DEPENDENCY_CONTENT_POLICY_PROPOSAL.json")));
  assert.deepEqual(actual, proposedContentPolicy());
  assert.equal(actual.approval, "NOT_GRANTED");
  assert.equal(actual.executionAuthorized, false);
  assert.equal(actual.retainedDelimiterFiles, 13);
  assert.equal(actual.omittedFixtureFiles, 2);
  assert.equal(reviewedScope().rules.length, 15);
});
test("proposal review is read-only and never evaluates fixture source", t => {
  const f = fixture(t, false), before = snapshot(f.root);
  const report = f.review();
  assert.equal(report.status, "SOURCE_REPAIR_REVIEW_ONLY_NOT_EXECUTED");
  assert.equal(report.policyApproved, false);
  assert.equal(report.outputWritten, false);
  assert.equal(report.scopedDispositions.length, 4);
  assert.equal(JSON.stringify(report).includes("RklYVFVSRV"), false);
  assert.deepEqual(snapshot(f.root), before);
});
test("scope approval alone cannot start a copy", t => {
  const f = fixture(t);
  delete f.options.executionConsent;
  assert.throws(() => f.copy(), /SEPARATE_FRESH_COPY_EXECUTION_CONSENT_REQUIRED/);
  assert.equal(fs.existsSync(f.options.output), false);
});
test("execution flag alone cannot activate the unapproved proposal", t => {
  const f = fixture(t, false);
  assert.throws(() => f.copy(), /CONTENT_POLICY_NOT_APPROVED/);
  assert.equal(fs.existsSync(f.options.output), false);
});
test("approved synthetic copy retains exact delimiter bytes and license, omits only exact fixtures and metadata", t => {
  const f = fixture(t), before = snapshot(f.input), r = f.copy();
  const out = path.join(f.options.output, "node_modules");
  assert.equal(r.status, "CONTENT_COPY_CANDIDATE_CREATED_NOT_QUALIFIED");
  for (const name of ["parser.js", "library.dylib", "LICENSE"])
    assert.deepEqual(fs.readFileSync(path.join(out, "fixture", name)), fs.readFileSync(path.join(f.input, "fixture", name)));
  for (const name of ["fixture/test-key.js", "fixture/types.d.ts", ".modules.yaml", ".pnpm/lock.yaml"])
    assert.equal(fs.existsSync(path.join(out, name)), false);
  assert.deepEqual(snapshot(f.input), before);
  const bytes = fs.readFileSync(path.join(f.options.output, "fixture-copy-transformation.json"));
  const transform = JSON.parse(bytes);
  assert.equal(hash(bytes), r.transformationSha256);
  assert.equal(transform.omittedFixtureFiles.length, 2);
  assert.equal(transform.excludedInstallerMetadata.length, 2);
  assert.equal(transform.inputModified, false);
  assert.equal(r.releaseReady, false);
  assert.equal(r.packageManagerExecuted, false);
  assert.equal(r.applicationExecuted, false);
  assert.equal(r.nativeCompatibility, "NOT_QUALIFIED");
  assert.equal(r.sourceBuildBindingVerified, false);
  assert.equal(bytes.includes(Buffer.from("RklYVFVSRV")), false);
  assert.equal(fs.statSync(f.options.output).mode & 0o777, 0o700);
});
for (const [label, mutate, reason] of [
  ["appended header", f => fs.appendFileSync(path.join(f.input, "fixture/parser.js"), header), /SCOPED_CONTENT_FILE_DRIFT/],
  ["changed delimiter bytes", f => fs.writeFileSync(path.join(f.input, "fixture/parser.js"), "NO_HEADER_NOW"), /SCOPED_CONTENT_FILE_DRIFT/],
  ["changed manifest version", f => put(f.input, "fixture/package.json", { name: "fixture", version: "2.0.0" }), /SCOPED_PACKAGE_MANIFEST_DRIFT/],
  ["missing retain", f => fs.unlinkSync(path.join(f.input, "fixture/parser.js")), /SCOPED_CONTENT_FILE_MISSING/],
  ["pre-pruned fixture", f => fs.unlinkSync(path.join(f.input, "fixture/test-key.js")), /SCOPED_CONTENT_FILE_MISSING/],
  ["wrong path with identical bytes", f => fs.renameSync(path.join(f.input, "fixture/parser.js"), path.join(f.input, "fixture/moved.js")), /UNREVIEWED_PRIVATE_KEY_MARKER_REFUSED/],
  ["escaped fixture at another path", f => put(f.input, "fixture/another.d.ts", fixtureText), /UNREVIEWED_PRIVATE_KEY_MARKER_REFUSED/],
  ["new encrypted key marker", f => put(f.input, "fixture/key.txt", ["-----BEGIN ", "ENCRYPTED PRIVATE KEY-----"].join("")), /UNREVIEWED_PRIVATE_KEY_MARKER_REFUSED/],
  ["environment file", f => put(f.input, ".env", "NOT_A_REAL_SECRET"), /PRIVATE_TREE_INPUT_REFUSED/],
  ["symlink", f => fs.symlinkSync("/not-read", path.join(f.input, "fixture/link")), /TREE_LINK_REFUSED/],
  ["unexpected virtual store payload", f => put(f.input, ".pnpm/other.js", "not allowed"), /UNEXPECTED_VIRTUAL_STORE_LAYOUT/],
  ["non-relocatable shim", f => put(f.input, ".bin/shim", f.options.preparationRoot), /NON_RELOCATABLE_EXECUTABLE_SHIM/],
]) test(`refuses ${label} before claiming output`, t => {
  const f = fixture(t); mutate(f);
  assert.throws(() => f.copy(), reason);
  assert.equal(fs.existsSync(f.options.output), false);
});
for (const ext of [".js", ".d.ts", ".dylib"])
  test(`never exempts ${ext} files by extension`, t => {
    const f = fixture(t); put(f.input, "fixture/unknown" + ext, header);
    assert.throws(() => f.copy(), /UNREVIEWED_PRIVATE_KEY_MARKER_REFUSED/);
  });
for (const [label, change] of [
  ["execution-authorized policy", p => { p.executionAuthorized = true; }],
  ["broader omission count", p => { p.omittedFixtureFiles = 3; }],
  ["altered scope pin", p => { p.scopeSha256 = "f".repeat(64); }],
  ["unknown policy field", p => { p.allowVendorTree = true; }],
]) test(`refuses ${label} even with a fresh policy hash`, t => {
  const f = fixture(t); change(f.policy);
  put(f.root, "policy.json", f.policy);
  f.options.policySha256 = hash(fs.readFileSync(f.options.policyFile));
  assert.throws(() => f.copy(), /CONTENT_POLICY_SCOPE_MISMATCH/);
});
test("wrong external policy hash refuses", t => {
  const f = fixture(t); f.options.policySha256 = "f".repeat(64);
  assert.throws(() => f.copy(), /INPUT_HASH_MISMATCH/);
});
test("production wrapper cannot be given the synthetic scope through policy fields", t => {
  const f = fixture(t);
  assert.throws(() => prepareReviewedDependencies(f.options), /CONTENT_POLICY_SCOPE_MISMATCH/);
});
test("production copy stays blocked on lock provenance even if the exact scope policy were approved", t => {
  const f = fixture(t);
  put(f.root, "policy.json", { ...proposedContentPolicy(), approval: APPROVAL });
  f.options.policySha256 = hash(fs.readFileSync(f.options.policyFile));
  assert.throws(() => prepareReviewedDependencies(f.options), /DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED/);
  assert.equal(fs.existsSync(f.options.output), false);
});
test("historical strict inventory still refuses the delimiter-only fixtures", t => {
  const f = fixture(t);
  assert.throws(() => inventory(f.input), /PRIVATE_KEY_CONTENT_REFUSED/);
});
test("occupied output is preserved without rename, reuse or cleanup", t => {
  const f = fixture(t); put(f.options.output, "keep.txt", "PRESERVE");
  assert.throws(() => f.copy(), /EEXIST/);
  assert.equal(fs.readFileSync(path.join(f.options.output, "keep.txt"), "utf8"), "PRESERVE");
});
test("output inside the work stage is refused", t => {
  const f = fixture(t); f.options.output = path.join(f.input, "candidate");
  assert.throws(() => f.copy(), /SEPARATE_OUTPUT_REQUIRED/);
  assert.equal(fs.existsSync(f.options.output), false);
});
for (const [label, mutate, reason] of [
  ["input", f => put(f.input, "fixture/LICENSE", "CHANGED"), /CONTENT_COPY_SOURCE_DRIFT/],
  ["policy", f => fs.appendFileSync(f.options.policyFile, "\n"), /INPUT_HASH_MISMATCH/],
  ["omitted fixture reappearance", f => put(path.join(f.options.output, "node_modules"), "fixture/test-key.js", fixtureText), /OMITTED_FIXTURE_REAPPEARED/],
  ["new output key", f => put(path.join(f.options.output, "node_modules"), "fixture/unknown.key", header), /UNREVIEWED_PRIVATE_KEY_MARKER_REFUSED/],
]) test(`mid-copy ${label} drift preserves a stopped candidate`, t => {
  const f = fixture(t);
  assert.throws(() => f.copy({ beforeReverify: () => mutate(f) }), reason);
  const r = JSON.parse(fs.readFileSync(path.join(f.options.output, "content-copy-receipt.json")));
  assert.equal(r.status, "CONTENT_COPY_STOPPED_PRESERVE_OUTPUT");
  assert.equal(r.releaseReady, false);
  assert.equal(fs.existsSync(path.join(f.options.output, "node_modules")), true);
  assert.throws(() => f.copy());
});
test("review refuses write/execution options", t => {
  const f = fixture(t);
  assert.throws(() => reviewContentCopy(f.options, f.scope), /UNSUPPORTED_CONTENT_COPY_OPTION/);
});
test("no CLI or approval flag can run the production source-only wrapper", () => {
  const r = spawnSync(process.execPath, [path.join(HERE, "../reviewed-dependency-content.mjs"), "--materialize"], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /SOURCE_ONLY_REPAIR_NO_CLI_OR_NATIVE_EXECUTION/);
});

function rewriteSyntheticPolicy(f) {
  f.policy = { ...copyPolicy(f.scope), approval: APPROVAL };
  put(f.root, "policy.json", f.policy);
  f.options.policySha256 = hash(fs.readFileSync(f.options.policyFile));
}
test("scoped vendor package names preserve the same exact bindings", t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.input, "@scope"), { mode: 0o700 });
  fs.renameSync(path.join(f.input, "fixture"), path.join(f.input, "@scope/fixture"));
  const manifest = put(f.input, "@scope/fixture/package.json", { name: "@scope/fixture", version: "1.0.0" });
  for (const rule of f.scope.rules) {
    rule.path = rule.path.replace(/^fixture\//, "@scope/fixture/");
    rule.manifestPath = "@scope/fixture/package.json";
    rule.packageName = "@scope/fixture";
    rule.manifestSha256 = hash(fs.readFileSync(manifest));
  }
  rewriteSyntheticPolicy(f);
  assert.equal(f.copy().status, "CONTENT_COPY_CANDIDATE_CREATED_NOT_QUALIFIED");
});
test("multiple reviewed header examples are counted exactly", t => {
  const f = fixture(t), rule = f.scope.rules.find(r => r.path === "fixture/parser.js");
  fs.appendFileSync(path.join(f.input, rule.path), `\n// ${header}\n`);
  const b = fs.readFileSync(path.join(f.input, rule.path));
  Object.assign(rule, { size: b.length, sha256: hash(b), markerCount: 2 });
  rewriteSyntheticPolicy(f);
  assert.equal(f.copy().status, "CONTENT_COPY_CANDIDATE_CREATED_NOT_QUALIFIED");
});
test("header count is checked even with a correctly bound synthetic file hash", t => {
  const f = fixture(t); f.scope.rules[0].markerCount = 2;
  rewriteSyntheticPolicy(f);
  assert.throws(() => f.copy(), /SCOPED_CONTENT_FILE_DRIFT/);
});
test("case-folding collisions are rejected", t => {
  const f = fixture(t); put(f.input, "fixture/license", "ANOTHER_LICENSE");
  assert.throws(() => f.copy(), /TREE_NAME_COLLISION/);
});
test("excess header matches are bounded before any output is claimed", t => {
  const f = fixture(t); put(f.input, "fixture/excess.js", header.repeat(1025));
  assert.throws(() => f.copy(), /PRIVATE_MARKER_COUNT_LIMIT/);
  assert.equal(fs.existsSync(f.options.output), false);
});
test("oversized files are rejected before allocating their contents", t => {
  const f = fixture(t), fd = fs.openSync(path.join(f.input, "fixture/oversize.bin"), "wx", 0o600);
  try { fs.ftruncateSync(fd, 513 * 1024 ** 2); } finally { fs.closeSync(fd); }
  assert.throws(() => f.copy(), /UNSAFE_REGULAR_FILE/);
  assert.equal(fs.existsSync(f.options.output), false);
});
test("malformed package metadata errors never echo contents", t => {
  const f = fixture(t);
  const manifest = put(f.input, "fixture/package.json", "SYNTHETIC_UNEXPECTED_PRIVATE_TEXT");
  for (const rule of f.scope.rules) rule.manifestSha256 = hash(fs.readFileSync(manifest));
  rewriteSyntheticPolicy(f);
  assert.throws(() => f.copy(), error => error.message === "SCOPED_PACKAGE_MANIFEST_INVALID");
});
test("unsupported execution or network options are refused", t => {
  const f = fixture(t); f.options.fetch = true;
  assert.throws(() => f.copy(), /UNSUPPORTED_CONTENT_COPY_OPTION/);
  assert.equal(fs.existsSync(f.options.output), false);
});
