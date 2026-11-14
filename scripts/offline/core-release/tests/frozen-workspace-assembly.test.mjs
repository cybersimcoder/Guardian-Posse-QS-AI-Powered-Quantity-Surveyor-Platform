import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { hash, LIMIT } from "../production-dependency-inputs.mjs";
import { reviewFrozenWorkspace, assembleFrozenWorkspace, assembleReviewedMacWorkspace,
  ASSEMBLY_CONSENT } from "../frozen-workspace-assembly.mjs";

const put = (root, name, value, mode = 0o644) => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value), { mode });
  return file;
};
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-workspace-assembly-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const inputRoot = path.join(root, "input");
  put(inputRoot, "package.json", { private: true });
  put(inputRoot, "pnpm-workspace.yaml", "packages:\n  - lib/*\n");
  const lock = put(inputRoot, "pnpm-lock.yaml", "lockfileVersion: '9.0'\npackages: {}\n");
  put(inputRoot, "node_modules/.pnpm/lock.yaml", "lockfileVersion: '9.0'\npackages: {}\n");
  put(inputRoot, "node_modules/.modules.yaml", "storeDir: " + inputRoot + "/private-store\n");
  put(inputRoot, "lib/runtime/package.json", { name: "@fixture/runtime", version: "1.0.0" });
  put(inputRoot, "lib/runtime/data.txt", "REQUIRED_ASSET");
  put(inputRoot, "lib/runtime/LICENSE", "REQUIRED_LICENSE");
  put(inputRoot, "lib/runtime/dist/bin/tool.js", "#!/usr/bin/env node\nthrow Error('DO_NOT_EXECUTE');", 0o755);
  put(inputRoot, "node_modules/.bin/fixture-tool", "#!/bin/sh\nexit 99\n", 0o755);
  fs.mkdirSync(path.join(inputRoot, "empty"), { mode: 0o700 });
  fs.mkdirSync(path.join(inputRoot, "node_modules/@fixture"), { recursive: true, mode: 0o700 });
  const link = path.join(inputRoot, "node_modules/@fixture/runtime");
  fs.symlinkSync(path.relative(path.dirname(link), path.join(inputRoot, "lib/runtime")), link);
  const expectedRootLockSha256 = hash(fs.readFileSync(lock));
  const review = () => reviewFrozenWorkspace({ inputRoot, expectedRootLockSha256 });
  const seal = () => {
    const value = review();
    const inventoryFile = put(root, "review.json", value, 0o600);
    return { inputRoot, inventoryFile, inventorySha256: hash(fs.readFileSync(inventoryFile)),
      output: path.join(root, "output"), executionConsent: ASSEMBLY_CONSENT };
  };
  return { root, inputRoot, link, expectedRootLockSha256, review, seal };
}
test("read-only review binds files, relative links and root lock without execution or output", t => {
  const f = fixture(t), before = fs.readdirSync(f.root);
  const r = f.review();
  assert.equal(r.links.length, 1);
  assert.equal(r.excludedInstallerMetadata.length, 1);
  assert.equal(r.frozenInstallExecutionVerified, false);
  assert.equal(r.selectedDependencyGraphVerified, false);
  assert.equal(r.releaseReady, false);
  assert.deepEqual(fs.readdirSync(f.root), before);
});
test("assembly preserves layout, links, compiled bin mode, empty dirs, assets and locks, but not installer metadata", t => {
  const f = fixture(t), before = f.review(), options = f.seal();
  const report = assembleFrozenWorkspace(options);
  const workspace = path.join(options.output, "workspace");
  assert.equal(report.status, "SOURCE_WORKSPACE_COPY_VERIFIED_NOT_QUALIFIED");
  assert.equal(report.releaseReady, false);
  assert.equal(report.payloadExecuted, false);
  assert.equal(report.packageManagerExecuted, false);
  assert.equal(report.sourceBuildBindingVerified, false);
  assert.deepEqual(f.review(), before);
  assert.equal(fs.readlinkSync(path.join(workspace, "node_modules/@fixture/runtime")), fs.readlinkSync(f.link));
  assert.equal(fs.readFileSync(path.join(workspace, "node_modules/@fixture/runtime/data.txt"), "utf8"), "REQUIRED_ASSET");
  assert.equal(fs.readFileSync(path.join(workspace, "lib/runtime/LICENSE"), "utf8"), "REQUIRED_LICENSE");
  assert.equal(fs.statSync(path.join(workspace, "lib/runtime/dist/bin/tool.js")).mode & 0o777, 0o755);
  assert.equal(fs.statSync(path.join(workspace, "node_modules/.bin/fixture-tool")).mode & 0o777, 0o755);
  assert.equal(fs.statSync(path.join(workspace, "empty")).isDirectory(), true);
  assert.equal(fs.existsSync(path.join(workspace, "node_modules/.modules.yaml")), false);
  assert.equal(hash(fs.readFileSync(path.join(workspace, "pnpm-lock.yaml"))), f.expectedRootLockSha256);
  const raw = fs.readFileSync(path.join(options.output, "workspace-transformation.json"));
  assert.equal(hash(raw), report.transformationSha256);
  const transformation = JSON.parse(raw);
  assert.equal(transformation.originalInputReverification, "PASS");
  assert.equal(transformation.excludedInstallerMetadata.length, 1);
  assert.equal(transformation.preservedWorkspaceLinks.length, 1);
  assert.throws(() => assembleFrozenWorkspace(options), /OUTPUT_OCCUPIED/);
});
test("explicit separate execution consent is required before any output", t => {
  const f = fixture(t), options = f.seal(); delete options.executionConsent;
  assert.throws(() => assembleFrozenWorkspace(options), /CONSENT_REQUIRED/);
  assert.equal(fs.existsSync(options.output), false);
});
test("wrong root lock and wrong inventory hash refuse before output", t => {
  const f = fixture(t);
  assert.throws(() => reviewFrozenWorkspace({ inputRoot: f.inputRoot, expectedRootLockSha256: "a".repeat(64) }), /ROOT_LOCK_BINDING/);
  const options = f.seal();
  assert.throws(() => assembleFrozenWorkspace({ ...options, inventorySha256: "b".repeat(64) }), /INPUT_HASH_MISMATCH/);
  assert.equal(fs.existsSync(options.output), false);
});
test("unreviewed files refuse inventory matching", t => {
  const f = fixture(t), options = f.seal();
  put(f.inputRoot, "UNREVIEWED.txt", "NEW");
  assert.throws(() => assembleFrozenWorkspace(options), /INVENTORY_MISMATCH/);
  assert.equal(fs.existsSync(options.output), false);
});
test("source drift after copying stops and preserves output with a sanitized terminal receipt", t => {
  const f = fixture(t), options = f.seal();
  assert.throws(() => assembleFrozenWorkspace(options, {
    beforeReverify: () => put(f.inputRoot, "lib/runtime/data.txt", "CHANGED"),
  }), /WORKSPACE_SOURCE_CHANGED/);
  const r = JSON.parse(fs.readFileSync(path.join(options.output, "assembly-receipt.json")));
  assert.equal(r.status, "WORKSPACE_ASSEMBLY_STOPPED_PRESERVE_OUTPUT");
  assert.equal(fs.existsSync(path.join(options.output, "workspace/lib/runtime/data.txt")), true);
});
test("output drift refuses and never claims success", t => {
  const f = fixture(t), options = f.seal();
  assert.throws(() => assembleFrozenWorkspace(options, {
    beforeReverify: () => put(path.join(options.output, "workspace"), "lib/runtime/data.txt", "CHANGED"),
  }), /ASSEMBLED_WORKSPACE_MISMATCH/);
});
test("changed link target refuses and preserves failed output", t => {
  const f = fixture(t), options = f.seal();
  assert.throws(() => assembleFrozenWorkspace(options, { beforeReverify: () => {
    fs.unlinkSync(f.link); fs.symlinkSync("/outside-must-not-follow", f.link);
  } }), /UNSAFE_WORKSPACE_LINK_TEXT/);
  assert.equal(fs.existsSync(options.output), true);
});
test("external, dangling, store and file links are refused rather than flattened", t => {
  for (const target of ["/outside", "../../../missing", "../../.pnpm/store", "../../../lib/runtime/data.txt"]) {
    const f = fixture(t); fs.unlinkSync(f.link); fs.symlinkSync(target, f.link);
    assert.throws(() => f.review());
  }
});
test("wrong package identity and link cycles refuse", t => {
  const f = fixture(t);
  put(f.inputRoot, "lib/runtime/package.json", { name: "@fixture/other" });
  assert.throws(() => f.review(), /PACKAGE_IDENTITY_MISMATCH/);
  fs.unlinkSync(f.link); fs.symlinkSync("../runtime", f.link);
  assert.throws(() => f.review());
});
test("private names, key markers and credentials are refused with no exceptions", t => {
  for (const [name, content] of [
    [".env.production", "SYNTHETIC_NOT_A_SECRET"],
    ["node_modules/vendor/fixture.js", ["-----BEGIN ", "PRIVATE KEY-----"].join("")],
    [".npmrc", "_authToken=SYNTHETIC_NEVER_REAL"],
    ["node_modules/.pnpm-workspace-state-v1.json", '{"_authToken":"SYNTHETIC_NEVER_REAL"}'],
    ["pnpm-lock.yaml", "tarball: https://SYNTHETIC@example.invalid/archive"],
  ]) {
    const f = fixture(t); put(f.inputRoot, name, content);
    assert.throws(() => f.review(), /PRIVATE_|CREDENTIAL_/);
  }
});
test("absolute source paths in payload and case collisions refuse", t => {
  const f = fixture(t);
  put(f.inputRoot, "node_modules/.bin/bad", f.inputRoot);
  assert.throws(() => f.review(), /ABSOLUTE_INPUT_PATH/);
  fs.unlinkSync(path.join(f.inputRoot, "node_modules/.bin/bad"));
  put(f.inputRoot, "lib/runtime/DATA.txt", "COLLISION");
  assert.throws(() => f.review(), /TREE_NAME_COLLISION/);
});
test("nested output and retained inventory inside input cannot be used", t => {
  const f = fixture(t), options = f.seal();
  assert.throws(() => assembleFrozenWorkspace({ ...options, output: path.join(f.inputRoot, "nested") }), /SEPARATE_WORKSPACE_OUTPUT/);
  assert.throws(() => assembleFrozenWorkspace({ ...options, inventoryFile: path.join(f.inputRoot, "review.json") }), /EXTERNAL_WORKSPACE_INVENTORY/);
});
test("inventory drift and occupied transformation paths retain failure without overwriting", t => {
  for (const which of ["review", "transformation"]) {
    const f = fixture(t), options = f.seal();
    assert.throws(() => assembleFrozenWorkspace(options, { beforeReverify: () => {
      if (which === "review") fs.appendFileSync(options.inventoryFile, "\n");
      else put(options.output, "workspace-transformation.json", "DO_NOT_OVERWRITE");
    } }));
    assert.equal(JSON.parse(fs.readFileSync(path.join(options.output, "assembly-receipt.json"))).status,
      "WORKSPACE_ASSEMBLY_STOPPED_PRESERVE_OUTPUT");
    if (which === "transformation") assert.equal(fs.readFileSync(path.join(options.output, "workspace-transformation.json"), "utf8"),
      "DO_NOT_OVERWRITE");
  }
});
test("receipt replacement cannot overwrite an original input through a hardlink", t => {
  const f = fixture(t), options = f.seal();
  const original = fs.readFileSync(path.join(f.inputRoot, "lib/runtime/data.txt"));
  assert.throws(() => assembleFrozenWorkspace(options, { beforeReverify: () => {
    const r = path.join(options.output, "assembly-receipt.json");
    fs.unlinkSync(r); fs.linkSync(path.join(f.inputRoot, "lib/runtime/data.txt"), r);
  } }), /RECEIPT_WRITE_FAILED/);
  assert.deepEqual(fs.readFileSync(path.join(f.inputRoot, "lib/runtime/data.txt")), original);
});
test("native adapter always refuses; caller options cannot grant it authority", () => {
  assert.throws(() => assembleReviewedMacWorkspace({ executionAuthorized: true }), /INTEGRATION_NOT_REVIEWED/);
});
test("entry, per-file and total byte budgets fail closed", t => {
  const f = fixture(t);
  for (const [key, value, reason] of [["entries", 1, /TREE_ENTRY_LIMIT/],
    ["file", 1, /UNSAFE_REGULAR_FILE/], ["total", 1, /TREE_BYTE_LIMIT/]]) {
    const old = LIMIT[key];
    try { LIMIT[key] = value; assert.throws(() => f.review(), reason); }
    finally { LIMIT[key] = old; }
  }
});
