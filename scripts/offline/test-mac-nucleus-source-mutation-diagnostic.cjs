"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { collectMutations, command, render } = require("./mac-nucleus-source-mutation-diagnostic.cjs");
const hash = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-source-mutation-")), uid = process.getuid() || 1000;
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const own = p => { if (process.getuid() === 0) fs.chownSync(p, uid, process.getgid()); };
  own(home);
  const stageFolder = "GuardianPosseHub-isolated-build.Tkx53d", stage = path.join(home, stageFolder);
  fs.mkdirSync(stage); own(stage);
  function write(relative, text) {
    const p = path.join(stage, relative); fs.mkdirSync(path.dirname(p), { recursive: true });
    for (let d = path.dirname(p); d.startsWith(stage); d = path.dirname(d)) own(d);
    fs.writeFileSync(p, text, { mode: 0o600 }); own(p);
  }
  const row = { path: "lib/fixture.ts", mode: "100644", bytes: 8, sha256: hash("original") };
  write("source/" + row.path, "changed PRIVATE_CONTENT");
  const rows = [row], receipt = { sourceCommit: "3d05c99ab8bf6d422d91709f0564e5682f61d553",
    status: "NATIVE_BUILD_FAILED", productionReady: false, failure: "STOP: unexpected staged source mutation" };
  const save = () => {
    const b = JSON.stringify(rows) + "\n"; receipt.sourceInventorySha256 = hash(b);
    write("source-inventory.json", b); write("build-receipt.json", JSON.stringify(receipt));
  };
  save();
  return { home, stage, write, rows, row, receipt, save, own,
    host: { platform: "darwin", arch: "arm64", uid }, diagnose: () => ({
      status: "READ_ONLY_DIAGNOSTIC", terminalFailureCategory: "POSTBUILD_SOURCE_MUTATION",
      stageFolder, sourceCommit: receipt.sourceCommit, originalSourceReverification: "PASS",
    }) };
}
test("returns exact changed-source hashes without contents and preserves the stage bytes", t => {
  const f = fixture(t), before = fs.readFileSync(path.join(f.stage, "source/lib/fixture.ts"));
  const r = collectMutations(f);
  assert.equal(r.comparisonComplete, true); assert.equal(r.changedFiles, 1);
  assert.deepEqual(r.changedSources[0], { path: "lib/fixture.ts", state: "BYTES_CHANGED",
    beforeSha256: f.row.sha256, afterSha256: hash(before), permittedByPinnedBuilder: false });
  assert.ok(!JSON.stringify(r).includes("PRIVATE_CONTENT"));
  assert.deepEqual(fs.readFileSync(path.join(f.stage, "source/lib/fixture.ts")), before);
  assert.equal(r.productionReady, false);
});
test("classifies unchanged, missing, type and executable-mode changes", t => {
  for (const state of ["unchanged", "missing", "type", "mode"]) {
    const f = fixture(t), p = path.join(f.stage, "source/lib/fixture.ts");
    if (state === "unchanged" || state === "mode") f.write("source/lib/fixture.ts", "original");
    if (state === "missing") fs.unlinkSync(p);
    if (state === "type") { fs.unlinkSync(p); fs.mkdirSync(p); f.own(p); }
    if (state === "mode") fs.chmodSync(p, 0o700);
    const r = collectMutations(f);
    assert.equal(r.comparisonComplete, true);
    if (state === "unchanged") assert.equal(r.changedFiles, 0);
    else assert.equal(r.changedSources[0].state, { missing: "MISSING", type: "TYPE_CHANGED", mode: "EXECUTABLE_MODE_CHANGED" }[state]);
  }
});
test("hashes link metadata without following links and refuses escaping parents", t => {
  const f = fixture(t), p = path.join(f.stage, "source/lib/fixture.ts");
  fs.unlinkSync(p); fs.symlinkSync("/outside/private-key", p);
  f.row.mode = "120000"; f.save();
  const r = collectMutations(f); assert.equal(r.changedSources[0].state, "LINK_METADATA_CHANGED");
  assert.ok(!JSON.stringify(r).includes("/outside"));
  const g = fixture(t), directory = path.join(g.stage, "source/lib");
  fs.rmSync(directory, { recursive: true }); fs.symlinkSync(g.home, directory);
  assert.throws(() => collectMutations(g), /UNSAFE_SOURCE_PARENT/);
});
test("inventory hash, credential rows, duplicate rows and unbound failures stop before source reads", t => {
  const f = fixture(t); f.write("source-inventory.json", "[]");
  assert.throws(() => collectMutations(f), /SOURCE_INVENTORY_HASH_MISMATCH/);
  for (const name of ["../outside", ".env.offline", ".ssh/id_ed25519", "private.key", "private.pem"]) {
    const g = fixture(t); g.row.path = name; g.save();
    assert.throws(() => collectMutations(g), /INVALID_INVENTORY_PATH|FORBIDDEN_INVENTORY_PATH/);
  }
  const g = fixture(t); g.rows.push({ ...g.row }); g.save();
  assert.throws(() => collectMutations(g), /INVALID_SOURCE_INVENTORY/);
  const h = fixture(t); h.receipt.failure = "PRIVATE_UNKNOWN_FAILURE"; h.save();
  assert.throws(() => collectMutations(h), /SOURCE_MUTATION_BINDING_MISMATCH/);
});
test("oversized source inputs stop at the byte budget and never claim a complete comparison", t => {
  const f = fixture(t); fs.truncateSync(path.join(f.stage, "source/lib/fixture.ts"), 2 * 1024 ** 3 + 1);
  const r = collectMutations(f);
  assert.equal(r.comparisonComplete, false); assert.equal(r.bytesRead, 0);
  assert.equal(r.comparedFiles, 0);
});
test("source paths outside code families are withheld while pinned allowed outputs remain explicit", t => {
  const f = fixture(t); f.rows.push({ ...f.row, path: "private/person-name.txt" },
    { ...f.row, path: "artifacts/guardian-qs/public/product-catalog.json" });
  f.write("source/private/person-name.txt", "changed");
  f.write("source/artifacts/guardian-qs/public/product-catalog.json", "changed");
  f.save(); const r = collectMutations(f);
  assert.equal(r.changedSources[1].path, "PATH_WITHHELD");
  assert.equal(r.changedSources[2].permittedByPinnedBuilder, true);
  assert.ok(!JSON.stringify(r).includes("person-name"));
});
test("self-contained command passes syntax and its native guard stops Linux without scanning", () => {
  const text = command(), body = text.slice(text.indexOf("\n") + 1, text.lastIndexOf("GP_NUCLEUS_SOURCE_MUTATION"));
  assert.doesNotThrow(() => new Function(body));
  assert.equal(spawnSync("/bin/bash", ["-n"], { input: text }).status, 0);
  if (process.platform !== "darwin") {
    const r = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 10000 });
    assert.equal(r.status, 1); assert.equal(JSON.parse(r.stdout).reason, "NATIVE_MAC_USER_REQUIRED");
  }
  assert.ok(render().includes("No rebuild")); assert.ok(render().includes("60 seconds"));
});
