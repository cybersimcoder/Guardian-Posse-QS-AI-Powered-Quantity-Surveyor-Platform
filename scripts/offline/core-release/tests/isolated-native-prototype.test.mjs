import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { hash } from "../production-dependency-inputs.mjs";
import { isolatedContentScope, isolatedContentPolicy } from "../isolated-content-policy.mjs";
import { reviewIsolatedNativePrototype, assembleIsolatedNativePrototype, PROTOTYPE_CONSENT } from "../isolated-native-prototype.mjs";
import { reviewIsolatedWorkspace, assembleReviewedMacWorkspace } from "../frozen-workspace-assembly.mjs";
import { inventoryResources } from "../build-native-app.mjs";
import { inspectPackageInputs } from "../prepare-packages.mjs";

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-isolated-native-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const inputRoot = path.join(root, "source");
  const put = (base, rel, value) => {
    const file = path.join(base, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value), { mode: 0o644 });
    return file;
  };
  put(inputRoot, "package.json", { private: true });
  put(inputRoot, "pnpm-workspace.yaml", "packages:\n - lib/*\n");
  const lock = put(inputRoot, "pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  put(inputRoot, "node_modules/.pnpm/lock.yaml", "lockfileVersion: '9.0'\n");
  put(inputRoot, "node_modules/.modules.yaml", "nodeLinker: isolated\n");
  const prefix = "node_modules/.pnpm/value@1.0.0/node_modules/value";
  const manifestPath = prefix + "/package.json";
  put(inputRoot, manifestPath, { name: "value", version: "1.0.0" });
  put(inputRoot, prefix + "/index.js", "throw Error('DO_NOT_EXECUTE_PAYLOAD');");
  put(inputRoot, prefix + "/LICENSE", "RETAIN_LICENSE");
  const marker = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
  const rules = ["delimiter.js", "fixture.d.ts"].map((suffix, i) => {
    const file = put(inputRoot, prefix + "/" + suffix, marker + (i ? " SYNTHETIC_FIXTURE" : " DELIMITER"));
    return { path: prefix + "/" + suffix, size: fs.statSync(file).size, sha256: hash(fs.readFileSync(file)),
      markerCount: 1, manifestPath, manifestSha256: hash(fs.readFileSync(path.join(inputRoot, manifestPath))),
      packageName: "value", packageVersion: "1.0.0",
      disposition: i ? "OMIT_EXACT_FIXTURE" : "RETAIN_EXACT_DELIMITER" };
  });
  put(inputRoot, "lib/local/package.json", { name: "@fixture/local", version: "1.0.0" });
  const link = (rel, target) => {
    const file = path.join(inputRoot, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.symlinkSync(path.relative(path.dirname(file), path.join(inputRoot, target)), file);
    return file;
  };
  const storeLink = link("artifacts/api-server/node_modules/value", prefix);
  link("artifacts/api-server/node_modules/@fixture/local", "lib/local");
  const scope = { rootLockSha256: hash(fs.readFileSync(lock)), rules };
  const policyFile = put(root, "policy.json", isolatedContentPolicy(scope));
  const options = { inputRoot, policyFile, policySha256: hash(fs.readFileSync(policyFile)) };
  const review = () => reviewIsolatedNativePrototype(options, scope);
  const seal = () => {
    const reviewFile = put(root, "review.json", review());
    return { ...options, reviewFile, reviewSha256: hash(fs.readFileSync(reviewFile)),
      output: path.join(root, "candidate"), executionConsent: PROTOTYPE_CONSENT };
  };
  return { root, inputRoot, prefix, put, scope, options, storeLink, review, seal };
}

test("fixed proposal has thirteen exact dispositions, one omission, six package identities and no approval", () => {
  const scope = isolatedContentScope(), policy = isolatedContentPolicy();
  assert.equal(scope.rules.length, 13);
  assert.equal(scope.rules.filter(r => r.disposition === "OMIT_EXACT_FIXTURE").length, 1);
  assert.equal(new Set(scope.rules.map(r => r.packageName)).size, 6);
  assert.equal(scope.rules.find(r => r.disposition === "OMIT_EXACT_FIXTURE").packageVersion, "3.23.1");
  assert.equal(policy.approval, "NOT_GRANTED");
  assert.equal(policy.productionAuthorized, false);
  assert.equal(policy.releaseReady, false);
});
test("source-only review binds content, manifest, lock and both link geometries without writing", t => {
  const f = fixture(t), before = fs.readdirSync(f.root), r = f.review();
  assert.equal(r.omittedFixtures.length, 1);
  assert.equal(r.retainedDelimiterFiles.length, 1);
  assert.deepEqual(r.links.map(l => l.kind).sort(), ["VIRTUAL_STORE_PACKAGE", "WORKSPACE_PACKAGE"]);
  assert.ok(r.files.every(row => row.path.startsWith("hub/")));
  assert.equal(r.nativeConsumerCompatible, false);
  assert.equal(r.productionAuthorized, false);
  assert.equal(r.releaseReady, false);
  assert.deepEqual(fs.readdirSync(f.root), before);
});
test("fresh prototype omits only exact fixture and metadata, retains bytes, assets, licenses and links", t => {
  const f = fixture(t), before = f.review(), opts = f.seal(), r = assembleIsolatedNativePrototype(opts, f.scope);
  const hub = path.join(opts.output, "hub");
  assert.equal(fs.existsSync(path.join(hub, f.prefix, "fixture.d.ts")), false);
  assert.equal(fs.existsSync(path.join(hub, "node_modules/.modules.yaml")), false);
  assert.equal(fs.readFileSync(path.join(hub, f.prefix, "LICENSE"), "utf8"), "RETAIN_LICENSE");
  assert.equal(fs.readlinkSync(path.join(hub, path.relative(f.inputRoot, f.storeLink))), fs.readlinkSync(f.storeLink));
  assert.deepEqual(f.review(), before);
  assert.equal(r.status, "EXACT_SOURCE_PROTOTYPE_CREATED_NOT_NATIVE_ADMITTED");
  assert.equal(r.payloadExecuted, false);
  assert.equal(r.releaseReady, false);
});
test("old strict scanner, native consumers and fixed entry remain refusing", t => {
  const f = fixture(t), opts = f.seal();
  assembleIsolatedNativePrototype(opts, f.scope);
  assert.throws(() => reviewIsolatedWorkspace({ inputRoot: f.inputRoot,
    expectedRootLockSha256: f.scope.rootLockSha256 }), /CONTENT_OR_TOOLING/);
  for (const [name, hub, inspect, plain] of [
    ["resources", "hub", inventoryResources, /RESOURCE_LINK_REFUSED/],
    ["package", "mac/GuardianPosseHub.app/Contents/Resources/hub", inspectPackageInputs, /LINKED_INPUT_REFUSED/],
  ]) {
    const base = path.join(f.root, name);
    f.put(base, hub + "/node_modules/.pnpm/value@1.0.0/node_modules/value/package.json",
      { name: "value", version: "1.0.0" });
    f.put(base, (name === "resources" ? "runtime" : "pi-fleet-agent") + "/LICENSE", "SYNTHETIC_LICENSE");
    fs.symlinkSync(".pnpm/value@1.0.0/node_modules/value", path.join(base, hub, "node_modules/value"));
    assert.throws(() => inspect(base), plain);
    assert.throws(() => inspect(base, []), /PACKAGE_LINK_ESCAPE_OR_STORE_TARGET/);
  }
  assert.throws(() => assembleReviewedMacWorkspace(), /INTEGRATION_NOT_REVIEWED/);
});
test("new declaration or export references block fixture omission", t => {
  const f = fixture(t);
  f.put(f.inputRoot, f.prefix + "/referenced.d.ts", 'export * from "./fixture.d.ts";');
  assert.throws(f.review, /FIXTURE_LITERAL_REFERENCE/);
});
for (const change of ["file", "manifest", "lock", "extra-marker", "build-tool", "missing-fixture"]) {
  test(`review refuses ${change} instead of broad content exceptions`, t => {
    const f = fixture(t);
    if (change === "file") fs.appendFileSync(path.join(f.inputRoot, f.scope.rules[0].path), "DRIFT");
    if (change === "manifest") f.put(f.inputRoot, f.prefix + "/package.json", { name: "value", version: "2.0.0" });
    if (change === "lock") fs.appendFileSync(path.join(f.inputRoot, "pnpm-lock.yaml"), "DRIFT");
    if (change === "extra-marker") f.put(f.inputRoot, "unreviewed.txt", ["-----BEGIN ", "PRIVATE KEY-----"].join(""));
    if (change === "build-tool") f.put(f.inputRoot, f.prefix + "/nested/package.json", { name: "picomatch" });
    if (change === "missing-fixture") fs.unlinkSync(path.join(f.inputRoot, f.scope.rules[1].path));
    assert.throws(f.review);
    assert.equal(fs.existsSync(path.join(f.root, "candidate")), false);
  });
}
test("policy pins, authority flags, unknown options and consent cannot be substituted", t => {
  const f = fixture(t), opts = f.seal();
  assert.throws(() => reviewIsolatedNativePrototype({ ...f.options, policySha256: "0".repeat(64) }, f.scope), /HASH_MISMATCH/);
  assert.throws(() => reviewIsolatedNativePrototype({ ...f.options, allowPrivateMarkers: true }, f.scope), /UNSUPPORTED/);
  f.put(f.root, "policy.json", { ...isolatedContentPolicy(f.scope), approval: "APPROVED" });
  const pin = hash(fs.readFileSync(f.options.policyFile));
  assert.throws(() => reviewIsolatedNativePrototype({ ...f.options, policySha256: pin }, f.scope), /EXACT_PROTOTYPE_POLICY/);
  assert.throws(() => assembleIsolatedNativePrototype({ ...opts, executionConsent: "NATIVE_APPROVED" }, f.scope), /CONSENT/);
});
test("occupied and nested destinations never overwrite input", t => {
  const f = fixture(t), opts = f.seal();
  assert.throws(() => assembleIsolatedNativePrototype({ ...opts, output: path.join(f.inputRoot, "nested") }, f.scope), /SEPARATE/);
  fs.mkdirSync(opts.output); f.put(opts.output, "preserve", "KEEP");
  assert.throws(() => assembleIsolatedNativePrototype(opts, f.scope));
  assert.equal(fs.readFileSync(path.join(opts.output, "preserve"), "utf8"), "KEEP");
});
for (const side of ["input", "output", "review", "policy", "link", "receipt"]) {
  test(`post-copy ${side} drift stops with preserved evidence`, t => {
    const f = fixture(t), opts = f.seal();
    assert.throws(() => assembleIsolatedNativePrototype(opts, f.scope, { beforeReverify: () => {
      if (side === "input" || side === "output")
        f.put(side === "input" ? f.inputRoot : path.join(opts.output, "hub"), f.prefix + "/LICENSE", "DRIFT");
      if (side === "review" || side === "policy") fs.appendFileSync(opts[side === "review" ? "reviewFile" : "policyFile"], "\n");
      if (side === "link") {
        const file = path.join(opts.output, "hub", path.relative(f.inputRoot, f.storeLink));
        fs.unlinkSync(file); fs.symlinkSync("/outside", file);
      }
      if (side === "receipt") {
        const file = path.join(opts.output, "prototype-receipt.json");
        fs.unlinkSync(file); fs.linkSync(path.join(f.inputRoot, f.prefix, "LICENSE"), file);
      }
    } }));
    if (side !== "receipt") assert.equal(JSON.parse(fs.readFileSync(path.join(opts.output,
      "prototype-receipt.json"))).status, "STOPPED_PRESERVE_OUTPUT");
    assert.notEqual(fs.readFileSync(path.join(f.inputRoot, f.prefix, "LICENSE"), "utf8"), "");
  });
}
test("CLI remains unavailable rather than executing a native or package entry", () => {
  const result = spawnSync(process.execPath, [new URL("../isolated-native-prototype.mjs", import.meta.url).pathname],
    { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /SOURCE_ONLY_PROTOTYPE/);
});
test("two fresh outputs from identical pins have identical inventories and receipts", t => {
  const f = fixture(t), opts = f.seal();
  const first = assembleIsolatedNativePrototype(opts, f.scope);
  const secondOutput = path.join(f.root, "candidate-two");
  const second = assembleIsolatedNativePrototype({ ...opts, output: secondOutput }, f.scope);
  assert.deepEqual(second, first);
  assert.deepEqual(fs.readFileSync(path.join(opts.output, "prototype-receipt.json")),
    fs.readFileSync(path.join(secondOutput, "prototype-receipt.json")));
});
test("copy I/O failure preserves stopped receipt rather than retrying or deleting", t => {
  const f = fixture(t), opts = f.seal(), original = fs.writeFileSync;
  fs.writeFileSync = function(file, ...args) {
    if (String(file).startsWith(opts.output + "/hub/") && String(file).endsWith("/LICENSE"))
      throw Error("SYNTHETIC_COPY_IO_FAILURE");
    return original.call(this, file, ...args);
  };
  try {
    assert.throws(() => assembleIsolatedNativePrototype(opts, f.scope), /SYNTHETIC_COPY_IO_FAILURE/);
  } finally { fs.writeFileSync = original; }
  assert.equal(JSON.parse(fs.readFileSync(path.join(opts.output, "prototype-receipt.json"))).status,
    "STOPPED_PRESERVE_OUTPUT");
  assert.equal(fs.readFileSync(path.join(f.inputRoot, f.prefix, "LICENSE"), "utf8"), "RETAIN_LICENSE");
});
