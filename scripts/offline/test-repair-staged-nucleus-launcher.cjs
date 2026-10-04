"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { repairLauncher, PIN, TARGET, LAUNCHER } = require("./repair-staged-nucleus-launcher.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-launcher-'quoted-"));
  fs.chmodSync(root, 0o700);
  const put = (p, content) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(root, p), content, { mode: 0o600 }); };
  const cli = 'throw Error("CLI MUST NEVER EXECUTE");\n';
  put(TARGET, cli);
  fs.mkdirSync(path.dirname(path.join(root, LAUNCHER)), { recursive: true, mode: 0o700 });
  const pkg = JSON.stringify({ name: "@guardian-posse/nucleus-sdk", bin: { "nucleus-field": "dist/bin/nucleus-field.js" } });
  put("source/lib/nucleus-sdk/package.json", pkg); put("source/pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  const source = Buffer.from(JSON.stringify(["pnpm-lock.yaml", "lib/nucleus-sdk/package.json"].map(p => [p, sha(fs.readFileSync(path.join(root, "source", p)))])) + "\n");
  const artifacts = Buffer.from(JSON.stringify([{ path: TARGET, bytes: Buffer.byteLength(cli), sha256: sha(Buffer.from(cli)) }]) + "\n");
  put("source-inventory.json", source); put("build-artifact-inventory.json", artifacts);
  const quote = value => "'" + value.replace(/'/g, "'\\''") + "'";
  put("private-pnpm-10.26.1/build-bin/node", "#!/bin/sh\nexec " + quote(process.execPath) + ' "$@"\n');
  const receipt = { schema: "gp.mac-hub.native-build.v1", status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
    baseline: PIN, platform: "darwin", architecture: "arm64", node: process.versions.node, pnpm: "10.26.1",
    toolchainSelection: "PRIVATE_STAGE_COPY", productionReady: false, sourceInventorySha256: sha(source),
    artifactInventorySha256: sha(artifacts), artifactInventoryFile: "build-artifact-inventory.json",
    artifactCount: 1, installHooks: "DISABLED", lockfile: "UNCHANGED", installation: "NOT_RUN",
    restart: "NOT_RUN", changedSourceFiles: [] };
  put("build-receipt.json", JSON.stringify(receipt)); put("build-attempt.json", '{"status":"BUILD_ATTEMPT_STARTED"}\n');
  put("staging-receipt.json", '{"status":"SOURCE_STAGED_NOT_BUILT"}\n');
  const options = { stage: root, sourceHash: sha(source), artifactHash: sha(artifacts), artifactCount: 1 };
  function snapshot() {
    const result = {};
    function walk(p = "") {
      for (const name of fs.readdirSync(path.join(root, p))) {
        const relative = p ? p + "/" + name : name, st = fs.lstatSync(path.join(root, relative));
        if (st.isDirectory()) walk(relative);
        else result[relative] = st.isSymbolicLink() ? "link:" + fs.readlinkSync(path.join(root, relative)) : sha(fs.readFileSync(path.join(root, relative)));
      }
    } walk(); return result;
  }
  return { root, options, put, snapshot, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
test("creates exactly one quoted-path launcher without executing CLI or changing existing bytes", () => {
  const f = fixture();
  try {
    const before = f.snapshot(), report = repairLauncher(f.options), after = f.snapshot();
    assert.deepEqual(Object.keys(after).filter(p => !(p in before)), [LAUNCHER]);
    for (const p of Object.keys(before)) assert.equal(after[p], before[p]);
    assert.equal(report.productionReady, false); assert.equal(report.cliExecution, "NOT_RUN");
    assert.equal(report.nativeBuildRecords, "UNCHANGED"); assert.equal(report.filesCreatedInStage, 1);
    assert.equal(fs.statSync(path.join(f.root, LAUNCHER)).mode & 0o777, 0o700);
    assert.equal(report.launcherSha256, after[LAUNCHER]);
    const script = fs.readFileSync(path.join(f.root, LAUNCHER), "utf8");
    assert.ok(script.includes("'\\''")); assert.ok(script.endsWith(' "$@"\n'));
    const syntax = spawnSync("/bin/sh", ["-n", path.join(f.root, LAUNCHER)], { encoding: "utf8" });
    assert.equal(syntax.status, 0, syntax.stderr);
    assert.throws(() => repairLauncher(f.options), /occupied/);
    assert.deepEqual(f.snapshot(), after);
  } finally { f.cleanup(); }
});
test("occupied files, valid links and broken links are preserved unchanged", () => {
  for (const kind of ["file", "link", "broken"]) {
    const f = fixture();
    try {
      const p = path.join(f.root, LAUNCHER);
      if (kind === "file") fs.writeFileSync(p, "keep");
      else fs.symlinkSync(kind === "link" ? path.join(f.root, TARGET) : "/missing/never-replace", p);
      const before = f.snapshot();
      assert.throws(() => repairLauncher(f.options), /occupied/); assert.deepEqual(f.snapshot(), before);
    } finally { f.cleanup(); }
  }
});
test("changed target, inventory, lockfile, SDK manifest and Node wrapper stop before writing", () => {
  for (const p of [TARGET, "build-artifact-inventory.json", "source-inventory.json", "source/pnpm-lock.yaml",
    "source/lib/nucleus-sdk/package.json", "private-pnpm-10.26.1/build-bin/node"]) {
    const f = fixture();
    try {
      fs.appendFileSync(path.join(f.root, p), "changed"); const before = f.snapshot();
      assert.throws(() => repairLauncher(f.options)); assert.deepEqual(f.snapshot(), before);
    } finally { f.cleanup(); }
  }
});
test("different Node, completed installation and promoted build receipt are refused", () => {
  for (const [key, value] of [["node", "0.0.0"], ["installation", "RUN"], ["productionReady", true]]) {
    const f = fixture();
    try {
      const p = path.join(f.root, "build-receipt.json"), receipt = JSON.parse(fs.readFileSync(p));
      receipt[key] = value; fs.writeFileSync(p, JSON.stringify(receipt)); const before = f.snapshot();
      assert.throws(() => repairLauncher(f.options), /receipt/); assert.deepEqual(f.snapshot(), before);
    } finally { f.cleanup(); }
  }
});
test("linked launcher parent and linked compiled target are refused", () => {
  for (const kind of ["parent", "target"]) {
    const f = fixture();
    try {
      const p = path.join(f.root, kind === "parent" ? path.dirname(LAUNCHER) : TARGET);
      const elsewhere = path.join(f.root, kind === "parent" ? "elsewhere" : "saved-cli");
      fs.renameSync(p, elsewhere); fs.symlinkSync(elsewhere, p);
      const before = f.snapshot(); assert.throws(() => repairLauncher(f.options)); assert.deepEqual(f.snapshot(), before);
    } finally { f.cleanup(); }
  }
});
test("missing parent is not created and stage privacy is required", () => {
  for (const kind of ["missing", "public"]) {
    const f = fixture();
    try {
      if (kind === "missing") fs.rmdirSync(path.dirname(path.join(f.root, LAUNCHER)));
      else fs.chmodSync(f.root, 0o755);
      const before = f.snapshot(); assert.throws(() => repairLauncher(f.options)); assert.deepEqual(f.snapshot(), before);
    } finally { f.cleanup(); }
  }
});
test("CLI refuses cloud execution without filesystem changes", { skip: process.platform === "darwin" }, () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, "repair-staged-nucleus-launcher.cjs")], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.match(result.stderr, /Apple Silicon Mac/);
});