import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { SNAPSHOT_FILES, captureFourFileSnapshot, captureOnMac } from "./capture-mac-hub-four-file-snapshot.mjs";

const head = "a".repeat(40);
function fixture() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "four-file-snapshot-test-")));
  const root = path.join(base, "source"), parent = path.join(base, "snapshots");
  fs.mkdirSync(root, { mode: 0o700 }); fs.mkdirSync(parent, { mode: 0o700 });
  for (const file of SNAPSHOT_FILES) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(root, file), `fixture bytes ${file}\r\n`, { mode: file.endsWith(".sh") ? 0o755 : 0o644 });
  }
  fs.writeFileSync(path.join(root, ".env.offline"), "excluded synthetic fixture\n");
  return { base, root, parent, sourceHead: head, checkIdentity() {} };
}
function withFixture(work) {
  const input = fixture();
  try { work(input); } finally { fs.rmSync(input.base, { recursive: true, force: true }); }
}

test("captures exactly four files, verifies raw CRLF bytes, keeps sources unchanged and private modes", () => withFixture(input => {
  const before = SNAPSHOT_FILES.map(file => fs.statSync(path.join(input.root, file)));
  const result = captureFourFileSnapshot(input);
  assert.equal(result.filesCopied, 4);
  assert.equal(result.status, "PARTIAL_SOURCE_SNAPSHOT_VERIFIED");
  const destination = path.join(input.parent, result.snapshotName);
  assert.equal(fs.statSync(destination).mode & 0o777, 0o700);
  const manifest = JSON.parse(fs.readFileSync(path.join(destination, "manifest.json")));
  assert.deepEqual(manifest.files.map(file => file.file), SNAPSHOT_FILES);
  assert.equal(manifest.files[3].originalMode, "755");
  assert.equal(fs.existsSync(path.join(destination, ".env.offline")), false);
  assert.equal(fs.existsSync(path.join(destination, "INCOMPLETE")), false);
  assert.equal(fs.statSync(path.join(destination, "manifest.json")).mode & 0o777, 0o600);
  SNAPSHOT_FILES.forEach((file, index) => {
    assert.ok(fs.readFileSync(path.join(input.root, file)).equals(fs.readFileSync(path.join(destination, file))));
    assert.equal(fs.statSync(path.join(destination, file)).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.join(input.root, file)).mode, before[index].mode);
    assert.equal(fs.statSync(path.join(input.root, file)).mtimeMs, before[index].mtimeMs);
  });
  const second = captureFourFileSnapshot(input);
  assert.notEqual(second.snapshotName, result.snapshotName);
  assert.equal(fs.readdirSync(input.parent).length, 2);
}));

test("rejects a source file symlink before creating a snapshot", () => withFixture(input => {
  const file = path.join(input.root, SNAPSHOT_FILES[0]);
  fs.unlinkSync(file); fs.symlinkSync(path.join(input.root, ".env.offline"), file);
  assert.throws(() => captureFourFileSnapshot(input));
  assert.deepEqual(fs.readdirSync(input.parent), []);
}));
test("rejects redirected source directory", () => withFixture(input => {
  const original = path.join(input.root, "scripts", "offline");
  const moved = path.join(input.base, "moved");
  fs.renameSync(original, moved); fs.symlinkSync(moved, original);
  assert.throws(() => captureFourFileSnapshot(input));
  assert.deepEqual(fs.readdirSync(input.parent), []);
}));
test("rejects hard-linked sources and oversized files", () => withFixture(input => {
  const source = path.join(input.root, SNAPSHOT_FILES[0]);
  fs.linkSync(source, path.join(input.base, "alias"));
  assert.throws(() => captureFourFileSnapshot(input));
  fs.unlinkSync(path.join(input.base, "alias"));
  fs.truncateSync(source, 16 * 1024 * 1024 + 1);
  assert.throws(() => captureFourFileSnapshot(input));
  assert.deepEqual(fs.readdirSync(input.parent), []);
}));
test("rejects public or redirected destination parents without chmod", () => withFixture(input => {
  fs.chmodSync(input.parent, 0o755);
  assert.throws(() => captureFourFileSnapshot(input));
  assert.equal(fs.statSync(input.parent).mode & 0o777, 0o755);
  fs.chmodSync(input.parent, 0o700);
  const link = path.join(input.base, "link"); fs.symlinkSync(input.parent, link);
  assert.throws(() => captureFourFileSnapshot({ ...input, parent: link }));
}));
test("rejects a destination inside source and stale identity without creating files", () => withFixture(input => {
  const inside = path.join(input.root, "snapshots"); fs.mkdirSync(inside, { mode: 0o700 });
  assert.throws(() => captureFourFileSnapshot({ ...input, parent: inside }));
  assert.throws(() => captureFourFileSnapshot({ ...input, checkIdentity() { throw Error("stale"); } }));
  assert.deepEqual(fs.readdirSync(inside), []);
  assert.deepEqual(fs.readdirSync(input.parent), []);
}));
test("identity change before sealing retains an unsealed private snapshot", () => withFixture(input => {
  let calls = 0;
  assert.throws(() => captureFourFileSnapshot({ ...input, checkIdentity() {
    if (++calls === 2) throw Error("changed");
  } }));
  const [name] = fs.readdirSync(input.parent);
  assert.ok(name);
  assert.equal(fs.statSync(path.join(input.parent, name)).mode & 0o777, 0o700);
  assert.equal(fs.existsSync(path.join(input.parent, name, "INCOMPLETE")), true);
  assert.equal(fs.existsSync(path.join(input.parent, name, "manifest.json")), false);
}));
test("source mutation during copying cannot become a sealed snapshot", () => withFixture(input => {
  const original = fs.writeFileSync;
  let changed = false;
  fs.writeFileSync = function(target, ...args) {
    const result = original.call(this, target, ...args);
    if (!changed && typeof target === "number") {
      changed = true;
      original(path.join(input.root, SNAPSHOT_FILES[0]), "changed during capture\n");
    }
    return result;
  };
  try { assert.throws(() => captureFourFileSnapshot(input), /source-changed/); }
  finally { fs.writeFileSync = original; }
  const [name] = fs.readdirSync(input.parent);
  assert.equal(fs.existsSync(path.join(input.parent, name, "INCOMPLETE")), true);
  assert.equal(fs.existsSync(path.join(input.parent, name, "manifest.json")), false);
}));
test("native entry refuses non-Mac execution before observing processes or writing", () => {
  if (process.platform !== "darwin") assert.throws(() => captureOnMac(["2701", "18080", head]), /Mac-only/);
});
