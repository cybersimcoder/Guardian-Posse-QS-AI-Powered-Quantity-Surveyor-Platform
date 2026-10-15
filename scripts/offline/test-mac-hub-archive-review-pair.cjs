"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const crypto = require("node:crypto"), vm = require("node:vm");
const renderer = require("./render-mac-hub-archive-review.cjs");
function binding(letter) {
  return { directory: "backup_" + letter.repeat(24), clusterFingerprint: "a".repeat(64),
    databaseFingerprint: "b".repeat(64),
    files: ["database.dump", "archive-list.txt", "schema-review.sql"].map(name =>
      ({ name, bytes: 1, sha256: "c".repeat(64) })) };
}
test("pair binding rejects duplicates, mixed sources, unknown paths and excess targets", () => {
  const a = binding("c"), b = binding("d");
  for (const invalid of [[a], [a, a], [a, b, a], [a, { ...b, clusterFingerprint: "f".repeat(64) }],
    [a, { ...b, databaseFingerprint: "f".repeat(64) }], [a, { ...b, directory: "../private" }]])
    assert.throws(() => renderer.buildBatch(invalid));
  const built = renderer.buildBatch([a, b]);
  new vm.Script(built.script);
  assert.equal(built.sha256, crypto.createHash("sha256").update(built.command).digest("hex"));
});
function fixture(t, corrupt = false) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-archive-pair-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const parent = path.join(home, "GuardianPosseHub-recovery");
  fs.mkdirSync(parent, { mode: 0o700 });
  const bindings = [binding("c"), binding("d")], calls = [];
  for (const b of bindings) {
    const dir = path.join(parent, b.directory); fs.mkdirSync(dir, { mode: 0o700 });
    const data = { "database.dump": "private synthetic records",
      "archive-list.txt": "; metadata\n1; 0 1 TABLE public private_table private_owner\n",
      "schema-review.sql": "CREATE TABLE public.private_table (id integer);\n" };
    b.files = b.files.map(f => {
      fs.writeFileSync(path.join(dir, f.name), data[f.name], { mode: 0o600 });
      return { name: f.name, bytes: Buffer.byteLength(data[f.name]),
        sha256: crypto.createHash("sha256").update(data[f.name]).digest("hex") };
    });
  }
  if (corrupt) fs.writeFileSync(path.join(parent, bindings[0].directory, "database.dump"), "changed");
  const context = {
    process: { platform: "darwin", arch: "arm64", versions: { node: "22.23.1" }, getuid: () => process.getuid() },
    console: { log: value => calls.push(JSON.parse(value)) }, Buffer,
    require: name => name === "node:os" ? { userInfo: () => ({ homedir: home }) } :
      name === "node:child_process" ? { spawnSync: (tool, args) => {
        assert.equal(tool, "/bin/ls"); assert.equal(args[0], "-lde");
        return { status: 0, stdout: "drwx------ 2 synthetic staff 64 Jan 1 12:00 synthetic\n" };
      } } : require(name)
  };
  return { bindings, calls, context };
}
test("delivered pair command uses OS home default, returns one sanitized JSON and never grants recovery", t => {
  const f = fixture(t);
  vm.runInNewContext(renderer.buildBatch(f.bindings).script, f.context, { timeout: 5000 });
  assert.equal(f.calls.length, 1);
  const result = f.calls[0];
  assert.equal(result.status, "EXACT_ARCHIVE_PAIR_INVENTORIES_OBSERVED");
  assert.equal(result.results.length, 2);
  assert.ok(result.results.every(r => r.inventory.reportedArtifactHashesMatch));
  assert.equal(result.acceptedRecovery, "NOT_VERIFIED");
  assert.equal(result.archiveEquivalence, "NOT_ESTABLISHED");
  assert.doesNotMatch(JSON.stringify(result), /private_table|private_owner|private synthetic/);
});
test("first retained-file mismatch stops the pair before examining the second archive", t => {
  const f = fixture(t, true);
  vm.runInNewContext(renderer.buildBatch(f.bindings).script, f.context, { timeout: 5000 });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].status, "STOPPED");
  assert.equal(f.calls[0].results.length, 1);
  assert.equal(f.calls[0].remainingArchivesNotRead, 1);
  assert.equal(f.context.process.exitCode, 1);
});
test("pair HTML copy and fallback retain the exact tested complete command", async () => {
  const { createRequire } = require("node:module");
  const { JSDOM } = createRequire(process.cwd() + "/artifacts/guardian-qs/package.json")("jsdom");
  const bindings = [binding("c"), binding("d")], expected = renderer.buildBatch(bindings).command;
  const dom = new JSDOM(renderer.renderBatch(bindings), { runScripts: "dangerously", url: "https://local.example/" });
  try {
    let copied;
    Object.defineProperty(dom.window.navigator, "clipboard", { value: { writeText: async v => { copied = v; } } });
    dom.window.document.getElementById("copy").click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(copied, expected);
    dom.window.navigator.clipboard.writeText = async () => { throw Error("unavailable"); };
    dom.window.document.getElementById("copy").click();
    await new Promise(resolve => setTimeout(resolve, 0));
    const box = dom.window.document.getElementById("command");
    assert.equal(box.value, expected);
    assert.equal(box.selectionEnd - box.selectionStart, expected.length);
  } finally { dom.window.close(); }
});
