"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { repair, sha } = require("./apply-mac-hub-ui-repair.cjs");

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-ui-test-"));
  const front = "artifacts/guardian-qs/";
  function write(file, bytes) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), bytes);
  }
  write(front + "src/App.tsx", "old source");
  write(front + "dist/public/index.html", "old index");
  write(front + "dist/public/assets/old-12345678.js", "old chunk");
  const preserved = ["artifacts/api-server/src/app.ts", "scripts/offline/start.sh",
    front + "vite.config.ts", front + "package.json"].map(file => {
    write(file, "preserved " + file);
    return { file, sha256: sha(Buffer.from("preserved " + file)) };
  });
  const bytes = Buffer.from("new source");
  const payload = {
    schema: "gp.mac-hub.frontend-compatibility-repair.v1",
    scope: "frontend-only-source-and-browser-assets", backendUpdate: false,
    databaseOperations: false, serviceRestart: false, productionReady: false,
    files: [{ file: front + "src/App.tsx", before: sha(Buffer.from("old source")),
      after: sha(bytes), content: bytes.toString("base64") }], preserved,
  };
  const recoveryParent = path.join(root, "private-recovery");
  const options = { root, payload, platform: "darwin", arch: "arm64",
    uid: process.getuid(), recoveryParent,
    observe: async () => fs.readFileSync(path.join(root, front + "dist/public/index.html")),
    compile: (_, out) => {
      fs.mkdirSync(path.join(out, "assets"), { recursive: true });
      fs.writeFileSync(path.join(out, "assets/new-12345678.js"), "new chunk");
      fs.writeFileSync(path.join(out, "assets/pdf-worker-12345678.mjs"), "module worker");
      fs.writeFileSync(path.join(out, "index.html"), '<script src="/assets/new-12345678.js"></script>');
    } };
  return { root, front, payload, options, write,
    read: p => fs.readFileSync(path.join(root, p), "utf8"),
    close: () => fs.rmSync(root, { recursive: true, force: true }) };
}
function nativeOptions(f, t) {
  // CI may run as root; fixtures are owned by its actual UID. Production CLI
  // explicitly rejects sudo, so use a fixture-only owner shim when necessary.
  if (process.getuid() === 0) {
    t.skip("Native ownership fixtures require a non-root test runner");
    return null;
  }
  return f.options;
}
test("dry-run is non-mutating, and retained native files are checked", async () => {
  const f = fixture(); try {
    if (process.getuid() === 0) { await assert.rejects(repair(f.options), /without sudo/); return; }
    const opts = f.options;
    const r = await repair(opts);
    assert.equal(r.status, "PREFLIGHT_PASSED");
    assert.equal(f.read(f.front + "src/App.tsx"), "old source");
    assert.equal(fs.existsSync(f.options.recoveryParent), false);
    f.write("scripts/offline/start.sh", "local new edit");
    await assert.rejects(repair(opts), /preserved native file changed/);
  } finally { f.close(); }
});
test("apply preserves old chunks, native files, and a private recovery journal", async t => {
  const f = fixture(); try {
    const opts = nativeOptions(f, t); if (!opts) return;
    const r = await repair({ ...opts, apply: true });
    assert.equal(r.status, "UI_REPAIR_APPLIED");
    assert.equal(r.productionReady, false);
    assert.equal(r.serviceRestart, false);
    assert.equal(f.read(f.front + "src/App.tsx"), "new source");
    assert.equal(f.read(f.front + "dist/public/assets/old-12345678.js"), "old chunk");
    assert.equal(f.read(f.front + "dist/public/assets/pdf-worker-12345678.mjs"), "module worker");
    assert.match(f.read("scripts/offline/start.sh"), /^preserved /);
    assert.equal(fs.statSync(r.recovery).mode & 0o077, 0);
    assert.ok(fs.existsSync(path.join(r.recovery, "recovery.json")));
  } finally { f.close(); }
});
test("compile failure restores original source without replacing live HTML", async t => {
  const f = fixture(); try {
    const opts = nativeOptions(f, t); if (!opts) return;
    await assert.rejects(repair({ ...opts, apply: true,
      compile: () => { throw Error("build failed"); } }), /original source\/index restored/);
    assert.equal(f.read(f.front + "src/App.tsx"), "old source");
    assert.equal(f.read(f.front + "dist/public/index.html"), "old index");
    assert.equal(fs.existsSync(path.join(f.root, f.front, ".gp-ui-repair-lock")), false);
  } finally { f.close(); }
});
test("same-name differing assets stop before index publication", async t => {
  const f = fixture(); try {
    const opts = nativeOptions(f, t); if (!opts) return;
    f.write(f.front + "dist/public/assets/new-12345678.js", "operator asset");
    await assert.rejects(repair({ ...opts, apply: true }), /would be overwritten/);
    assert.equal(f.read(f.front + "dist/public/assets/new-12345678.js"), "operator asset");
    assert.equal(f.read(f.front + "dist/public/index.html"), "old index");
  } finally { f.close(); }
});
test("wrong web source binding and occupied source paths fail closed", async t => {
  const f = fixture(); try {
    const opts = nativeOptions(f, t); if (!opts) return;
    await assert.rejects(repair({ ...opts, observe: async () => Buffer.from("other server") }),
      /not serving the selected/);
    f.write(f.front + "src/App.tsx", "operator edit");
    await assert.rejects(repair(opts), /source changed/);
  } finally { f.close(); }
});
test("symlinks, host mismatch and corrupt payloads are rejected", async t => {
  const f = fixture(); try {
    await assert.rejects(repair({ ...f.options, platform: "linux" }), /existing Apple Silicon/);
    const opts = nativeOptions(f, t); if (!opts) return;
    const file = path.join(f.root, f.front, "src/App.tsx");
    fs.renameSync(file, file + ".kept"); fs.symlinkSync(file + ".kept", file);
    await assert.rejects(repair(opts), /Unsafe repair destination/);
    fs.unlinkSync(file); fs.renameSync(file + ".kept", file);
    f.payload.files[0].content = Buffer.from("corrupt").toString("base64");
    await assert.rejects(repair(opts), /payload integrity/);
  } finally { f.close(); }
});
test("a preview retaining the old index triggers recovery without service calls", async t => {
  const f = fixture(); try {
    const opts = nativeOptions(f, t); if (!opts) return;
    await assert.rejects(repair({ ...opts, apply: true,
      observe: async () => Buffer.from("old index") }), /Preview did not serve the new index/);
    assert.equal(f.read(f.front + "dist/public/index.html"), "old index");
    assert.equal(f.read(f.front + "src/App.tsx"), "old source");
    assert.equal(f.read(f.front + "dist/public/assets/new-12345678.js"), "new chunk");
    assert.equal(fs.existsSync(path.join(f.root, f.front, ".gp-ui-repair-lock")), false);
  } finally { f.close(); }
});
for (const [failureCall, stage] of [[2, "after-build-before-publish"], [3, "after-publish"]]) {
  test(`network failure at ${stage} reports its cause and restores source/index`, async t => {
    const f = fixture(); try {
      const opts = nativeOptions(f, t); if (!opts) return;
      let calls = 0;
      await assert.rejects(repair({ ...opts, apply: true, observe: async () => {
        if (++calls === failureCall)
          throw Object.assign(Error("connection dropped"), { code: "ECONNRESET" });
        return opts.observe();
      } }), new RegExp(`${stage} \\[ECONNRESET\\].*original source/index restored`));
      assert.equal(f.read(f.front + "dist/public/index.html"), "old index");
      assert.equal(f.read(f.front + "src/App.tsx"), "old source");
      assert.equal(fs.existsSync(path.join(f.root, f.front, ".gp-ui-repair-lock")), false);
      for (const row of f.payload.preserved)
        assert.equal(sha(Buffer.from(f.read(row.file))), row.sha256);
    } finally { f.close(); }
  });
}
