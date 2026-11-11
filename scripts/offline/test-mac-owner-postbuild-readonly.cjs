"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { verify, hash } = require("./mac-owner-postbuild-readonly.cjs");
const { createHash } = require("node:crypto");
const { readInput } = require("./mac-isolated-build-source.cjs");
const { build } = require("./build-mac-owner-postbuild-readonly-command.cjs");
function fixture(t) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "GuardianPosseHub-isolated-build."));
  t.after(() => fs.rmSync(stage, { recursive: true, force: true }));
  const source = path.join(stage, "source");
  fs.mkdirSync(path.join(source, "artifacts/guardian-qs/public"), { recursive: true });
  fs.mkdirSync(path.join(source, "artifacts/kojie-tools/public"), { recursive: true });
  fs.writeFileSync(path.join(source, "built.txt"), "compiled", { mode: 0o600 });
  fs.writeFileSync(path.join(source, "input.txt"), "source", { mode: 0o600 });
  const link = path.join(source, "artifacts/guardian-qs/public/kojie-tools");
  fs.symlinkSync("../../kojie-tools/public", link);
  const row = (file, mode) => {
    const bytes = mode === "120000" ? Buffer.from(fs.readlinkSync(path.join(source, file)))
      : fs.readFileSync(path.join(source, file));
    return { path: file, bytes: bytes.length, sha256: hash(bytes), ...(mode ? { mode } : {}) };
  };
  const artifacts = [row("built.txt")];
  const sourceRows = [row("input.txt", "100644"),
    row("artifacts/guardian-qs/public/kojie-tools", "120000")];
  const binding = { folder: path.basename(stage), commit: "1".repeat(40),
    ownerDigest: hash(JSON.stringify(artifacts)), artifacts: 1, frontends: 12 };
  const owner = { schema: "gp.mac-owner.candidate-audit.v1",
    status: "BUILD_AND_DELIVERY_CHECKED_NATIVE_ACCEPTANCE_PENDING", installationReady: false,
    inventorySha256: binding.ownerDigest, artifacts };
  const report = { schema: "gp.mac-hub.isolated-build.v1",
    status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED", stage,
    sourceCommit: binding.commit, node: "22.23.1", platform: "darwin", architecture: "arm64",
    requiredPnpm: "10.26.1", frontendCount: 12, artifactCount: 1, productionReady: false };
  function writeSource() {
    const bytes = Buffer.from(JSON.stringify(sourceRows) + "\n");
    fs.writeFileSync(path.join(stage, "postbuild-source-inventory.json"), bytes);
    report.postbuildSourceInventorySha256 = hash(bytes);
    fs.writeFileSync(path.join(stage, "build-receipt.json"), JSON.stringify(report));
  }
  const bytes = Buffer.from(JSON.stringify(artifacts) + "\n");
  fs.writeFileSync(path.join(stage, "build-artifact-inventory.json"), bytes);
  report.artifactInventorySha256 = hash(bytes);
  fs.writeFileSync(path.join(stage, "owner-candidate-receipt.json"), JSON.stringify(owner));
  writeSource();
  return { stage, source, link, binding, sourceRows, writeSource };
}
test("accepts exact builder-approved source alias, without promoting runtime acceptance", t => {
  const f = fixture(t), before = fs.readFileSync(path.join(f.stage, "build-receipt.json"));
  const text = Buffer.from("../../kojie-tools/public");
  const blob = createHash("sha1").update(Buffer.from(`blob ${text.length}\0`)).update(text).digest("hex");
  assert.deepEqual(readInput(f.source, { ...f.sourceRows[1], blob }), text);
  const result = verify(f.stage, f.binding);
  assert.equal(result.productionReady, false);
  assert.equal(result.nativeAcceptance, "NOT_VERIFIED");
  assert.deepEqual(fs.readFileSync(path.join(f.stage, "build-receipt.json")), before);
});
test("reports changed link path and source inventory, even with updated local link hash", t => {
  const f = fixture(t);
  fs.unlinkSync(f.link); fs.symlinkSync("../../different/public", f.link);
  f.sourceRows[1].sha256 = hash("../../different/public");
  f.sourceRows[1].bytes = Buffer.byteLength("../../different/public"); f.writeSource();
  assert.throws(() => verify(f.stage, f.binding), e =>
    e.message === "UNAPPROVED_SOURCE_LINK" &&
    e.inventoryPath === "artifacts/guardian-qs/public/kojie-tools" &&
    e.inventory === "postbuild-source-inventory.json");
});
test("rejects symlinked alias target directory", t => {
  const f = fixture(t), target = path.join(f.source, "artifacts/kojie-tools/public");
  fs.rmdirSync(target); fs.symlinkSync(os.tmpdir(), target);
  assert.throws(() => verify(f.stage, f.binding), /LINKED_OR_INVALID_INVENTORY_PATH/);
});
test("rejects unapproved source link paths", t => {
  const f = fixture(t);
  f.sourceRows[1].path = "unexpected-alias"; f.writeSource();
  assert.throws(() => verify(f.stage, f.binding), /UNAPPROVED_SOURCE_LINK/);
});
test("rejects compiled-output symlinks and identifies the relative path", t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.source, "built.txt")); fs.symlinkSync("input.txt", path.join(f.source, "built.txt"));
  assert.throws(() => verify(f.stage, f.binding), e =>
    e.message === "LINKED_OR_INVALID_INVENTORY_PATH" &&
    e.inventoryPath === "built.txt" && e.inventory === "owner-candidate-receipt.json");
});
test("rejects source executable-bit changes", t => {
  const f = fixture(t); fs.chmodSync(path.join(f.source, "input.txt"), 0o700);
  assert.throws(() => verify(f.stage, f.binding), /SOURCE_EXECUTABLE_MODE_CHANGED/);
});
test("rejects changed compiled bytes", t => {
  const f = fixture(t); fs.writeFileSync(path.join(f.source, "built.txt"), "changed");
  assert.throws(() => verify(f.stage, f.binding), /RETAINED_BYTES_CHANGED/);
});
test("rejects changed local inventory preimages", t => {
  const f = fixture(t); fs.appendFileSync(path.join(f.stage, "postbuild-source-inventory.json"), " ");
  assert.throws(() => verify(f.stage, f.binding), /LOCAL_INVENTORY_DIGEST_MISMATCH/);
});
test("rejects traversal before filesystem access", t => {
  const f = fixture(t); f.sourceRows[0].path = "../outside"; f.writeSource();
  assert.throws(() => verify(f.stage, f.binding), /UNSAFE_INVENTORY_PATH/);
});
test("rejects incorrect operator source binding", t => {
  const f = fixture(t);
  assert.throws(() => verify(f.stage, { ...f.binding, commit: "2".repeat(40) }),
    /BUILD_RECEIPT_BINDING_MISMATCH/);
});
test("delivered command embeds the maintained checker exactly", t => {
  const f = fixture(t), result = build(f.binding);
  const source = fs.readFileSync(path.join(__dirname, "mac-owner-postbuild-readonly.cjs"), "utf8");
  assert.ok(result.command.includes(source));
  assert.ok(result.command.includes(`main(${JSON.stringify(f.binding)});`));
  const embedded = result.html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1]
    .replaceAll("&quot;", '"').replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&");
  assert.equal(embedded, result.command);
  new (require("node:vm").Script)(result.command.split("\n").slice(1, -2).join("\n"));
});
