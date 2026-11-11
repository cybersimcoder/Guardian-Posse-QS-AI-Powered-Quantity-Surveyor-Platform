"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { collect } = require("./mac-nucleus-postbuild-readonly.cjs");
const { build, render } = require("./render-mac-nucleus-postbuild-readonly.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex"), json = v => Buffer.from(JSON.stringify(v) + "\n");
function fixture(t, options = {}) {
  const { nested = false } = typeof options === "string" ? {} : options;
  const testParent = typeof options === "string" ? options
    : process.platform === "darwin" ? fs.realpathSync("/tmp") : os.tmpdir();
  const home = fs.realpathSync(fs.mkdtempSync(path.join(testParent, "p."))), uid = process.getuid() || 1000;
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  function own(p) { if (process.getuid() === 0) fs.chownSync(p, uid, process.getgid()); }
  own(home);
  const buildParentFolder = "GuardianPosseHub-build-aaaaaaaaaaaa";
  const parent = nested ? path.join(home, buildParentFolder) : home;
  if (nested) { fs.mkdirSync(parent, { mode: 0o700 }); own(parent); }
  const folder = "GuardianPosseHub-isolated-build.fixture", stage = path.join(parent, folder), source = path.join(stage, "source");
  function write(root, relative, b) {
    const p = path.join(root, relative); fs.mkdirSync(path.dirname(p), { recursive: true });
    for (let d = path.dirname(p); d.startsWith(home) && d !== home; d = path.dirname(d)) own(d);
    fs.writeFileSync(p, b); own(p);
  }
  const paths = ["artifacts/guardianposse-grid/src/data/oscalExport.generated.json",
    "artifacts/guardianposse-grid/src/data/whitepaperSource.generated.json"];
  const pretty = v => Buffer.from(JSON.stringify(v, null, 2) + "\n");
  const originals = [pretty({ generatedAt: "2026-10-01T21:01:24Z", familyCount: 14 }),
    pretty({ generatedAt: "2026-10-01T21:01:25Z", markdownSha256: "b".repeat(64) })];
  const next = originals.map(b => Buffer.from(b.toString().replace(/2026-10-01T21:01:2[45]Z/, "2026-10-06T23:00:00Z")));
  const before = paths.map((p, i) => ({ path: p, mode: "100644", bytes: originals[i].length, sha256: sha(originals[i]) }));
  const after = paths.map((p, i) => ({ ...before[i], sha256: sha(next[i]), bytes: next[i].length }));
  paths.forEach((p, i) => write(source, p, next[i]));
  const out = "lib/nucleus-sdk/dist/index.js", output = Buffer.from("synthetic compiled bytes\n");
  write(source, out, output);
  const artifacts = [{ path: out, bytes: output.length, sha256: sha(output) }];
  const a = json(artifacts), b = json(before), c = json(after);
  const binding = { sourceCommit: "a".repeat(40), stageFolder: folder, artifactCount: 1,
    artifactInventorySha256: sha(a), stepCount: 1, targetCount: 1,
    timestampPreimages: paths.map((p, i) => ({ path: p, json: originals[i].toString() })) };
  if (nested) Object.assign(binding, { buildParentFolder, temporaryFolder: "gp-tmp.abcdef" });
  const receipt = { schema: "gp.mac-hub.isolated-build.v1", stage, sourceCommit: binding.sourceCommit,
    status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED", productionReady: false, originalSourceReverification: "PASS",
    steps: [{ status: "PASS" }], targets: [{ status: "COMPILED_NOT_ACCEPTED" }],
    artifactCount: 1, artifactInventorySha256: sha(a), sourceInventorySha256: sha(b), postbuildSourceInventorySha256: sha(c),
    generatedSourceChanges: paths.map((p, i) => ({ path: p, beforeSha256: before[i].sha256, afterSha256: after[i].sha256,
      validation: "TIMESTAMP_ONLY_EXACT_PINNED_PREIMAGE" })) };
  if (nested) {
    const temporary = path.join(parent, binding.temporaryFolder);
    fs.mkdirSync(temporary, { mode: 0o700 }); own(temporary);
    Object.assign(receipt, { buildTemporaryDirectory: temporary,
      temporaryDirectoryPolicy: "PRIVATE_SHORT_SIBLING_RETAINED" });
  }
  const save = () => write(stage, "build-receipt.json", json(receipt));
  save(); write(stage, "build-artifact-inventory.json", a); write(stage, "source-inventory.json", b);
  write(stage, "postbuild-source-inventory.json", c);
  return { home, stage, source, paths, binding, receipt, save, write, out, artifacts, before, after,
    options: { home, binding, host: { platform: "darwin", arch: "arm64", node: 22, uid } } };
}
test("verifies inventoried bytes and two exact timestamp preimages without claiming runtime acceptance", t => {
  const f = fixture(t), receipt = fs.readFileSync(path.join(f.stage, "build-receipt.json"));
  const r = collect(f.options);
  assert.equal(r.status, "INVENTORIED_OUTPUTS_VERIFIED"); assert.equal(r.artifactsVerified, 1);
  assert.equal(r.timestampOnlyChangesVerified, 2); assert.equal(r.writesPerformed, false);
  assert.equal(r.subprocessesStarted, false); assert.equal(r.productionReady, false);
  assert.equal(r.allSourcePayloadsRehashed, false); assert.equal(r.unlistedFiles, "NOT_SCANNED");
  assert.ok(!JSON.stringify(r).includes(f.home)); assert.ok(!JSON.stringify(r).includes("synthetic compiled bytes"));
  assert.ok(fs.readFileSync(path.join(f.stage, "build-receipt.json")).equals(receipt));
});
test("temporary-parent aliases do not change the synthetic receipt's stage binding", t => {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-postbuild-alias-")));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const alias = path.join(parent, "alias");
  fs.symlinkSync(parent, alias);
  const f = fixture(t, alias);
  assert.equal(f.home, fs.realpathSync(f.home));
  assert.equal(f.receipt.stage, fs.realpathSync(f.stage));
  assert.equal(collect(f.options).status, "INVENTORIED_OUTPUTS_VERIFIED");
});
test("wrong host, failed build, wrong pin and wrong external checksum stop", t => {
  const f = fixture(t);
  assert.throws(() => collect({ ...f.options, host: { ...f.options.host, platform: "linux" } }), /NATIVE_MAC/);
  for (const change of [{ status: "NATIVE_BUILD_FAILED" }, { sourceCommit: "b".repeat(40) },
    { artifactInventorySha256: "0".repeat(64) }, { productionReady: true }]) {
    const original = { ...f.receipt }; Object.assign(f.receipt, change); f.save();
    assert.throws(() => collect(f.options), /SUCCESSFUL_BUILD_BINDING_MISMATCH/);
    Object.assign(f.receipt, original); f.save();
  }
});
test("tampered inventory, artifact bytes, source bytes and symlink outputs stop", t => {
  let f = fixture(t); f.write(f.stage, "build-artifact-inventory.json", json([]));
  assert.throws(() => collect(f.options), /ARTIFACT_INVENTORY_HASH_MISMATCH/);
  f = fixture(t); f.write(f.source, f.out, "wrong bytes");
  assert.throws(() => collect(f.options), /INVENTORIED_FILE_SIZE_MISMATCH/);
  f = fixture(t); const p = path.join(f.source, f.out), bytes = fs.readFileSync(p);
  bytes[0] ^= 1; f.write(f.source, f.out, bytes);
  assert.throws(() => collect(f.options), /INVENTORIED_FILE_HASH_MISMATCH/);
  f = fixture(t); fs.unlinkSync(path.join(f.source, f.out)); fs.symlinkSync("/etc/passwd", path.join(f.source, f.out));
  assert.throws(() => collect(f.options), /UNSAFE_POSTBUILD_FILE/);
});
test("substantive metadata change cannot be hidden behind rewritten local source receipts", t => {
  const f = fixture(t), p = f.paths[0], bytes = Buffer.from(JSON.stringify({ generatedAt: "2026-10-06T23:00:00Z", familyCount: 15 }) + "\n");
  f.write(f.source, p, bytes); f.after[0].sha256 = sha(bytes); f.after[0].bytes = bytes.length;
  const after = json(f.after); f.write(f.stage, "postbuild-source-inventory.json", after);
  f.receipt.postbuildSourceInventorySha256 = sha(after); f.receipt.generatedSourceChanges[0].afterSha256 = sha(bytes); f.save();
  assert.throws(() => collect(f.options), /SUBSTANTIVE_GENERATED_SOURCE_CHANGE/);
});
test("missing validation, duplicate changes, forged preimages and zero budget fail closed", t => {
  let f = fixture(t); delete f.receipt.generatedSourceChanges[0].validation; f.save();
  assert.throws(() => collect(f.options), /MISSING_TIMESTAMP_VALIDATION/);
  f = fixture(t); f.receipt.generatedSourceChanges.push(f.receipt.generatedSourceChanges[0]); f.save();
  assert.throws(() => collect(f.options), /GENERATED_CHANGE_RECEIPT_MISMATCH/);
  f = fixture(t); f.binding.timestampPreimages[0].json += " ";
  assert.throws(() => collect(f.options), /TIMESTAMP_PREIMAGE_BINDING_MISMATCH/);
  f = fixture(t); assert.throws(() => collect({ ...f.options, budgetBytes: 0 }), /POSTBUILD_VERIFICATION_BUDGET_REACHED/);
});
test("unsafe inventory paths and source set replacement stop before payload hashing", t => {
  let f = fixture(t); f.artifacts[0].path = "../escape";
  let a = json(f.artifacts); f.write(f.stage, "build-artifact-inventory.json", a);
  f.binding.artifactInventorySha256 = sha(a); f.receipt.artifactInventorySha256 = sha(a); f.save();
  assert.throws(() => collect(f.options), /UNSAFE_INVENTORY_PATH/);
  f = fixture(t); f.after[0].path = "artifacts/other/src/example.json";
  a = json(f.after); f.write(f.stage, "postbuild-source-inventory.json", a);
  f.receipt.postbuildSourceInventorySha256 = sha(a); f.save();
  assert.throws(() => collect(f.options), /SOURCE_INVENTORY_SHAPE_CHANGED/);
});
test("self-contained command compiles and report preserves verification limits", t => {
  const f = fixture(t), result = build(f.binding), marker = "GP_NUCLEUS_POSTBUILD_READONLY";
  new Function(result.command.slice(result.command.indexOf("\n") + 1, result.command.lastIndexOf(marker)));
  const html = render(f.binding);
  assert.ok(html.includes("Does not rehash every unchanged source payload"));
  assert.ok(html.includes("not release signing")); assert.ok(html.includes("productionReady: false"));
});
test("nested stage verifies against operator-returned receipt and source digests", t => {
  const f = fixture(t, { nested: true });
  Object.assign(f.binding, {
    receiptSha256: sha(fs.readFileSync(path.join(f.stage, "build-receipt.json"))),
    sourceInventorySha256: f.receipt.sourceInventorySha256,
    postbuildSourceInventorySha256: f.receipt.postbuildSourceInventorySha256,
  });
  const r = collect(f.options);
  assert.equal(r.status, "INVENTORIED_OUTPUTS_VERIFIED");
  assert.equal(r.buildParentFolder, f.binding.buildParentFolder);
  assert.equal(r.receiptBinding, "OPERATOR_RETURNED_HASH_VERIFIED");
  assert.ok(render(f.binding).includes("$HOME/" + f.binding.buildParentFolder + "/" + f.binding.stageFolder));
  f.binding.receiptSha256 = "0".repeat(64);
  assert.throws(() => collect(f.options), /BUILD_RECEIPT_HASH_MISMATCH/);
  delete f.binding.receiptSha256;
  f.binding.sourceInventorySha256 = "0".repeat(64);
  assert.throws(() => collect(f.options), /EXTERNAL_SOURCE_INVENTORY_HASH_MISMATCH/);
});
test("nested temp binding and unapproved parents refuse without modifying receipt", t => {
  const f = fixture(t, { nested: true }), bytes = fs.readFileSync(path.join(f.stage, "build-receipt.json"));
  f.binding.buildParentFolder = "../elsewhere";
  assert.throws(() => collect(f.options), /INVALID_POSTBUILD_BINDING/);
  f.binding.buildParentFolder = "GuardianPosseHub-build-aaaaaaaaaaaa";
  f.binding.temporaryFolder = "gp-tmp.zzzzzz";
  assert.throws(() => collect(f.options), /TEMPORARY_DIRECTORY_BINDING_MISMATCH/);
  assert.ok(fs.readFileSync(path.join(f.stage, "build-receipt.json")).equals(bytes));
});
function addArtifact(f, name, content, mode) {
  const bytes = Buffer.from(content); f.write(f.source, name, bytes);
  if (mode) fs.chmodSync(path.join(f.source, name), mode);
  f.artifacts.push({ path: name, bytes: bytes.length, sha256: sha(bytes) });
  const inventory = json(f.artifacts); f.write(f.stage, "build-artifact-inventory.json", inventory);
  f.receipt.artifactCount = f.binding.artifactCount = f.artifacts.length;
  f.receipt.artifactInventorySha256 = f.binding.artifactInventorySha256 = sha(inventory); f.save();
}
test("only the exact generated SDK launcher is admitted under node_modules", t => {
  const f = fixture(t), launcher = "artifacts/api-server/node_modules/.bin/nucleus-field";
  addArtifact(f, launcher, "#!/bin/sh\nexit 99\n", 0o700);
  assert.equal(collect(f.options).artifactsVerified, 2);
  fs.chmodSync(path.join(f.source, launcher), 0o600);
  assert.throws(() => collect(f.options), /SDK_LAUNCHER_MODE_CHANGED/);
  fs.chmodSync(path.join(f.source, launcher), 0o700);
  fs.unlinkSync(path.join(f.source, launcher)); fs.symlinkSync("/etc/passwd", path.join(f.source, launcher));
  assert.throws(() => collect(f.options), /UNSAFE_POSTBUILD_FILE/);
  const other = fixture(t);
  addArtifact(other, "artifacts/api-server/node_modules/.bin/other", "unapproved\n");
  assert.throws(() => collect(other.options), /FORBIDDEN_INVENTORY_PATH/);
});
test("compiled compiler-cache names differ from tracked source admission", t => {
  const f = fixture(t);
  addArtifact(f, "lib/nucleus-sdk/dist/tsconfig.tsbuildinfo", "compiled metadata\n");
  assert.equal(collect(f.options).artifactsVerified, 2);
  f.before[0].path = "source.tsbuildinfo";
  const bytes = json(f.before); f.write(f.stage, "source-inventory.json", bytes);
  f.receipt.sourceInventorySha256 = sha(bytes); f.save();
  assert.throws(() => collect(f.options), /FORBIDDEN_INVENTORY_PATH/);
});
function bindCompletion(f) {
  const before = json(f.before), after = json(f.after);
  f.write(f.stage, "source-inventory.json", before);
  f.write(f.stage, "postbuild-source-inventory.json", after);
  f.receipt.sourceInventorySha256 = sha(before);
  f.receipt.postbuildSourceInventorySha256 = sha(after);
  f.receipt.targets[0].id = "nucleus-sdk";
  f.save();
  Object.assign(f.binding, {
    receiptSha256: sha(fs.readFileSync(path.join(f.stage, "build-receipt.json"))),
    sourceInventorySha256: sha(before), postbuildSourceInventorySha256: sha(after),
  });
  return { ...f.options, verifyAllSource: true, scanUnlisted: true };
}
function unchangedSource(f, name, text, mode = "100644") {
  const bytes = Buffer.from(text); f.write(f.source, name, bytes);
  if (mode === "100755") fs.chmodSync(path.join(f.source, name), 0o700);
  const row = { path: name, mode, bytes: bytes.length, sha256: sha(bytes) };
  f.before.push({ ...row }); f.after.push({ ...row });
}
test("completion rehashes unchanged sources, checks modes and scans only declared outputs", t => {
  const f = fixture(t);
  unchangedSource(f, "src/unchanged.ts", "unchanged source\n");
  unchangedSource(f, "scripts/check.sh", "#!/bin/sh\nexit 99\n", "100755");
  f.write(f.source, "node_modules/unobserved-dependency/sentinel", "not inspected\n");
  fs.mkdirSync(path.join(f.source, "lib/nucleus-sdk/dist/empty"), { mode: 0o700 });
  if (process.getuid() === 0)
    fs.chownSync(path.join(f.source, "lib/nucleus-sdk/dist/empty"), f.options.host.uid, process.getgid());
  const options = bindCompletion(f), original = fs.readFileSync(path.join(f.stage, "build-receipt.json"));
  const r = collect(options);
  assert.equal(r.status, "SOURCE_AND_OUTPUT_COMPLETENESS_VERIFIED");
  assert.equal(r.allSourcePayloadsRehashed, true); assert.equal(r.sourceRegularFilesRehashed, 4);
  assert.equal(r.compiledOutputRootsScanned, 1); assert.equal(r.emptyCompiledDirectoriesObserved, 1);
  assert.equal(r.unlistedFiles, "NONE_IN_DECLARED_COMPILED_OUTPUT_ROOTS");
  assert.equal(r.dependencyTreesScanned, false); assert.equal(r.sourceUnlistedFiles, "NOT_SCANNED");
  assert.equal(r.writesPerformed, false); assert.equal(r.subprocessesStarted, false);
  assert.ok(fs.readFileSync(path.join(f.stage, "build-receipt.json")).equals(original));
  f.write(f.source, "src/unchanged.ts", "changed-- source\n");
  assert.throws(() => collect(options), e => e.inventoryPath === "src/unchanged.ts" && /INVENTORIED_FILE/.test(e.code));
});
test("completion catches executable-bit changes without changing source bytes", t => {
  const f = fixture(t); unchangedSource(f, "scripts/check.sh", "test\n", "100755");
  const options = bindCompletion(f); fs.chmodSync(path.join(f.source, "scripts/check.sh"), 0o600);
  assert.throws(() => collect(options), e => e.code === "SOURCE_EXECUTABLE_MODE_CHANGED" &&
    e.inventoryPath === "scripts/check.sh");
});
test("completion verifies the exact source link and rejects replacement links", t => {
  const f = fixture(t), name = "artifacts/guardian-qs/public/kojie-tools";
  unchangedSource(f, "artifacts/kojie-tools/public/.keep", "");
  f.write(f.source, name, "temporary fixture"); fs.unlinkSync(path.join(f.source, name));
  fs.symlinkSync("../../kojie-tools/public", path.join(f.source, name));
  if (process.getuid() === 0) fs.lchownSync(path.join(f.source, name), f.options.host.uid, process.getgid());
  const bytes = Buffer.from("../../kojie-tools/public");
  const row = { path: name, mode: "120000", bytes: bytes.length, sha256: sha(bytes) };
  f.before.push({ ...row }); f.after.push({ ...row });
  const options = bindCompletion(f); assert.equal(collect(options).sourceLinksVerified, 1);
  fs.unlinkSync(path.join(f.source, name)); fs.symlinkSync("/etc", path.join(f.source, name));
  if (process.getuid() === 0) fs.lchownSync(path.join(f.source, name), f.options.host.uid, process.getgid());
  assert.throws(() => collect(options), e => e.code === "SOURCE_LINK_TEXT_CHANGED" && e.inventoryPath === name);
});
test("completion reports extra compiled files and never follows extra output symlinks", t => {
  let f = fixture(t), options = bindCompletion(f);
  f.write(f.source, "lib/nucleus-sdk/dist/unexpected.js", "not executed\n");
  assert.throws(() => collect(options), e => e.code === "UNLISTED_COMPILED_FILE" &&
    e.inventoryPath === "lib/nucleus-sdk/dist/unexpected.js");
  f = fixture(t); options = bindCompletion(f);
  fs.symlinkSync("/etc", path.join(f.source, "lib/nucleus-sdk/dist/foreign"));
  assert.throws(() => collect(options), e => e.code === "COMPILED_OUTPUT_LINK_FOUND" &&
    e.inventoryPath === "lib/nucleus-sdk/dist/foreign");
});
test("completion requires external anchors and bounds traversal before returning verified", t => {
  const f = fixture(t), options = bindCompletion(f);
  assert.throws(() => collect({ ...options, entryBudget: 1 }), /COMPLETENESS_TRAVERSAL_BUDGET_REACHED/);
  delete f.binding.receiptSha256;
  assert.throws(() => collect(options), /COMPLETENESS_REQUIRES_EXTERNAL_BINDINGS/);
  assert.throws(() => collect({ ...options, scanUnlisted: "yes" }), /INVALID_COMPLETENESS_OPTIONS/);
});
test("completion detects source changes after hashing but before output enumeration finishes", t => {
  const f = fixture(t); unchangedSource(f, "src/stable.ts", "original\n");
  const options = bindCompletion(f), original = fs.opendirSync;
  fs.opendirSync = function(...args) {
    f.write(f.source, "src/stable.ts", "changed during observation\n");
    return original.apply(this, args);
  };
  try {
    assert.throws(() => collect(options), e => e.code === "COMPLETENESS_OBSERVATION_CHANGED" &&
      e.inventoryPath === "src/stable.ts");
  } finally { fs.opendirSync = original; }
});
test("completion refuses forged output roots even with internally consistent receipt hashes", t => {
  const f = fixture(t); bindCompletion(f);
  f.receipt.targets = [{ id: "foreign", output: "../../private", status: "COMPILED_NOT_ACCEPTED" }];
  f.save(); f.binding.receiptSha256 = sha(fs.readFileSync(path.join(f.stage, "build-receipt.json")));
  assert.throws(() => collect({ ...f.options, scanUnlisted: true }), /UNAPPROVED_COMPILED_OUTPUT_ROOT/);
});
test("self-contained completion command and guide preserve exact scan limits", t => {
  const f = fixture(t); bindCompletion(f);
  const options = { verifyAllSource: true, scanUnlisted: true }, result = build(f.binding, options);
  const marker = "GP_NUCLEUS_POSTBUILD_READONLY";
  new Function(result.command.slice(result.command.indexOf("\n") + 1, result.command.lastIndexOf(marker)));
  const html = render(f.binding, options);
  assert.ok(html.includes("SOURCE_AND_OUTPUT_COMPLETENESS_VERIFIED"));
  assert.ok(html.includes("Does not scan unlisted source files"));
  assert.ok(html.includes("without following links"));
});
test("actual output-only delivery uses native defaults and read-only file descriptors without source imports", t => {
  const f = fixture(t), output = [];
  const forbidden = new Set(["writeFileSync", "writeSync", "appendFileSync", "mkdirSync",
    "renameSync", "unlinkSync", "rmSync", "chmodSync", "symlinkSync", "truncateSync"]);
  const readonlyFs = new Proxy(fs, { get(target, key) {
    if (forbidden.has(key)) return () => { throw Error("UNEXPECTED_WRITE"); };
    if (key === "openSync") return (p, flags, ...rest) => {
      assert.equal(flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR |
        fs.constants.O_CREAT | fs.constants.O_TRUNC), 0);
      return fs.openSync(p, flags, ...rest);
    };
    return target[key];
  } });
  const { command } = build(f.binding), marker = "GP_NUCLEUS_POSTBUILD_READONLY";
  const js = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(marker));
  require("node:vm").runInNewContext(js, {
    require: name => {
      if (name === "node:fs") return readonlyFs;
      assert.ok(["node:path", "node:crypto"].includes(name), `Unexpected import: ${name}`);
      return require(name);
    },
    Buffer,
    process: { env: { HOME: f.home }, platform: "darwin", arch: "arm64",
      versions: { node: "22.23.1" }, getuid: () => f.options.host.uid },
    console: { log: s => output.push(s) },
  }, { timeout: 10000 });
  assert.equal(output.length, 1);
  const result = JSON.parse(output[0]);
  assert.equal(result.status, "INVENTORIED_OUTPUTS_VERIFIED");
  assert.equal(result.artifactsVerified, 1);
  assert.equal(result.writesPerformed, false);
  assert.equal(result.subprocessesStarted, false);
  assert.equal(result.productionReady, false);
});
test("actual output-only stdin command refuses unsupported host with one bounded result", t => {
  const f = fixture(t), { command } = build(f.binding), marker = "GP_NUCLEUS_POSTBUILD_READONLY";
  const js = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(marker));
  if (process.platform !== "darwin") {
    const result = require("node:child_process").spawnSync(process.execPath, ["--input-type=commonjs"], {
      input: js, encoding: "utf8", timeout: 10000, env: { HOME: f.home, PATH: process.env.PATH },
    });
    assert.equal(result.status, 1); assert.equal(result.stderr, "");
    const lines = result.stdout.trim().split("\n");
    assert.equal(lines.length, 1);
    const report = JSON.parse(lines[0]);
    assert.equal(report.reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
    assert.equal(report.writesPerformed, false);
    assert.equal(report.subprocessesStarted, false);
  }
});
test("binding capture returns only current metadata hashes without reading source or output payloads", t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.source, f.out));
  for (const p of f.paths) fs.unlinkSync(path.join(f.source, p));
  const receipt = fs.readFileSync(path.join(f.stage, "build-receipt.json"));
  const result = collect({ ...f.options, captureBindingsOnly: true });
  assert.equal(result.status, "POSTBUILD_METADATA_BINDINGS_CAPTURED");
  assert.equal(result.receiptSha256, sha(receipt));
  assert.equal(result.sourceInventorySha256, f.receipt.sourceInventorySha256);
  assert.equal(result.postbuildSourceInventorySha256, f.receipt.postbuildSourceInventorySha256);
  assert.equal(result.sourcePayloadsRehashed, false);
  assert.equal(result.outputPayloadsRehashed, false);
  assert.equal(result.completenessVerification, "NOT_PERFORMED");
  assert.equal(result.writesPerformed, false);
  assert.ok(fs.readFileSync(path.join(f.stage, "build-receipt.json")).equals(receipt));
  assert.ok(!JSON.stringify(result).includes(f.home));
});
test("binding capture cannot be combined with broader checks or nonboolean scope flags", t => {
  const f = fixture(t);
  for (const options of [{ verifyAllSource: true }, { scanUnlisted: true }])
    assert.throws(() => collect({ ...f.options, captureBindingsOnly: true, ...options }),
      /BINDING_CAPTURE_SCOPE_CONFLICT/);
  assert.throws(() => collect({ ...f.options, captureBindingsOnly: "yes" }),
    /INVALID_COMPLETENESS_OPTIONS/);
});
test("binding capture refuses metadata changed between the initial read and final reread", t => {
  const f = fixture(t), original = fs.openSync; let receipts = 0;
  fs.openSync = function(p, ...args) {
    if (p === path.join(f.stage, "build-receipt.json") && ++receipts === 2)
      f.write(f.stage, "source-inventory.json", Buffer.concat([json(f.before), Buffer.from("\n")]));
    return original.call(this, p, ...args);
  };
  try {
    assert.throws(() => collect({ ...f.options, captureBindingsOnly: true }),
      /POSTBUILD_METADATA_CHANGED/);
  } finally { fs.openSync = original; }
});
test("actual metadata-capture delivery reads only four fixed metadata files with read-only descriptors", t => {
  const f = fixture(t), output = [], opened = new Set();
  const forbidden = new Set(["writeFileSync", "writeSync", "appendFileSync", "mkdirSync",
    "renameSync", "unlinkSync", "rmSync", "chmodSync", "symlinkSync", "truncateSync",
    "readFileSync", "readdirSync", "opendirSync", "readlinkSync"]);
  const readonlyFs = new Proxy(fs, { get(target, key) {
    if (forbidden.has(key)) return () => { throw Error("UNEXPECTED_IO"); };
    if (key === "openSync") return (p, flags, ...rest) => {
      assert.equal(path.dirname(p), f.stage);
      assert.equal(flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR |
        fs.constants.O_CREAT | fs.constants.O_TRUNC), 0);
      opened.add(path.basename(p));
      return fs.openSync(p, flags, ...rest);
    };
    return target[key];
  } });
  const options = { captureBindingsOnly: true, budgetBytes: 96 * 1024 ** 2, budgetMs: 30000 };
  const { command } = build(f.binding, options), marker = "GP_NUCLEUS_POSTBUILD_READONLY";
  const js = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(marker));
  require("node:vm").runInNewContext(js, {
    require: name => {
      if (name === "node:fs") return readonlyFs;
      assert.ok(["node:path", "node:crypto"].includes(name));
      return require(name);
    }, Buffer,
    process: { env: { HOME: f.home }, platform: "darwin", arch: "arm64",
      versions: { node: "22.23.1" }, getuid: () => f.options.host.uid },
    console: { log: s => output.push(s) },
  }, { timeout: 10000 });
  assert.equal(output.length, 1);
  const result = JSON.parse(output[0]);
  assert.equal(result.status, "POSTBUILD_METADATA_BINDINGS_CAPTURED");
  assert.equal(result.receiptSha256, sha(fs.readFileSync(path.join(f.stage, "build-receipt.json"))));
  assert.deepEqual([...opened].sort(), ["build-receipt.json", "build-artifact-inventory.json",
    "source-inventory.json", "postbuild-source-inventory.json"].sort());
  assert.equal(result.subprocessesStarted, false);
  const html = render(f.binding, options);
  assert.ok(html.includes("first capture the metadata hashes"));
  assert.ok(html.includes("does not itself perform that check"));
  if (process.platform !== "darwin") {
    const actual = require("node:child_process").spawnSync(process.execPath, ["--input-type=commonjs"], {
      input: js, encoding: "utf8", timeout: 10000, env: { HOME: f.home, PATH: process.env.PATH },
    });
    assert.equal(actual.status, 1); assert.equal(actual.stderr, "");
    assert.equal(JSON.parse(actual.stdout).reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
  }
});
test("actual completeness delivery verifies bound sources and output roots without candidate imports or writes", t => {
  const f = fixture(t), output = [];
  unchangedSource(f, "src/stable.ts", "stable source\n");
  unchangedSource(f, "scripts/check.sh", "#!/bin/sh\nexit 99\n", "100755");
  bindCompletion(f);
  const forbidden = new Set(["writeFileSync", "writeSync", "appendFileSync", "mkdirSync",
    "renameSync", "unlinkSync", "rmSync", "chmodSync", "symlinkSync", "truncateSync"]);
  const readonlyFs = new Proxy(fs, { get(target, key) {
    if (forbidden.has(key)) return () => { throw Error("UNEXPECTED_WRITE"); };
    if (key === "openSync") return (p, flags, ...rest) => {
      assert.equal(flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR |
        fs.constants.O_CREAT | fs.constants.O_TRUNC), 0);
      return fs.openSync(p, flags, ...rest);
    };
    return target[key];
  } });
  const { command } = build(f.binding, { verifyAllSource: true, scanUnlisted: true });
  const marker = "GP_NUCLEUS_POSTBUILD_READONLY";
  require("node:vm").runInNewContext(
    command.slice(command.indexOf("\n") + 1, command.lastIndexOf(marker)), {
      require: name => {
        if (name === "node:fs") return readonlyFs;
        assert.ok(["node:path", "node:crypto"].includes(name), `Unexpected import: ${name}`);
        return require(name);
      }, Buffer,
      process: { env: { HOME: f.home }, platform: "darwin", arch: "arm64",
        versions: { node: "22.23.1" }, getuid: () => f.options.host.uid },
      console: { log: s => output.push(s) },
    }, { timeout: 10000 });
  assert.equal(output.length, 1);
  const result = JSON.parse(output[0]);
  assert.equal(result.status, "SOURCE_AND_OUTPUT_COMPLETENESS_VERIFIED");
  assert.equal(result.receiptBinding, "OPERATOR_RETURNED_HASH_VERIFIED");
  assert.equal(result.allSourcePayloadsRehashed, true);
  assert.equal(result.sourceRegularFilesRehashed, 4);
  assert.equal(result.compiledOutputRootsScanned, 1);
  assert.equal(result.unlistedFiles, "NONE_IN_DECLARED_COMPILED_OUTPUT_ROOTS");
  assert.equal(result.writesPerformed, false);
  assert.equal(result.subprocessesStarted, false);
  assert.equal(result.productionReady, false);
});
