"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), zlib = require("node:zlib"), { spawnSync } = require("node:child_process");
const { recover, tarEntries, verifiedArchive, installPrivateManager, verifyBundle } = require("./recover-staged-mac-hub-pnpm10.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const cache = path.resolve(".local/mac-hub-pnpm10-recovery");
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-private-pnpm-test-"));
  const toolRoot = path.join(root, "tools"); fs.mkdirSync(toolRoot, { mode: 0o700 });
  const mapping = {
    "recover-staged-mac-hub-pnpm10.cjs": path.join(__dirname, "recover-staged-mac-hub-pnpm10.cjs"),
    "stage-mac-hub-governance-source.cjs": path.join(__dirname, "stage-mac-hub-governance-source.cjs"),
    "build-staged-mac-hub-governance.cjs": path.join(__dirname, "build-staged-mac-hub-governance.cjs"),
    "pnpm-10.26.1.tgz": path.join(cache, "pnpm-10.26.1.tgz"),
  };
  for (const [name, p] of Object.entries(mapping)) fs.copyFileSync(p, path.join(toolRoot, name));
  fs.writeFileSync(path.join(toolRoot, "README.md"), "test documentation\n");
  fs.writeFileSync(path.join(toolRoot, "validation.json"), "{}\n");
  const names = [...Object.keys(mapping), "README.md", "validation.json"].sort();
  fs.writeFileSync(path.join(toolRoot, "CHECKSUMS.sha256"), names.map(n => sha(fs.readFileSync(path.join(toolRoot, n))) + "  " + n + "\n").join(""));
  const old = path.join(root, "original-failed-stage");
  fs.mkdirSync(old, { mode: 0o700 }); fs.writeFileSync(path.join(old, "build-failed.json"), "immutable old failure\n");
  const destination = path.join(root, "new-stage");
  return { root, toolRoot, old, destination, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
test("actual npm archive is integrity-bound and all 1068 members are regular", () => {
  const entries = verifiedArchive(cache);
  assert.equal(entries.length, 1068);
  assert.equal(entries.reduce((n, x) => n + x.bytes.length, 0), 17486834);
  assert.equal(JSON.parse(entries.find(x => x.path === "package/package.json").bytes).version, "10.26.1");
});
test("tampered helper or archive stops before staging or executing anything", () => {
  for (const name of ["build-staged-mac-hub-governance.cjs", "pnpm-10.26.1.tgz"]) {
    const f = fixture();
    try {
      fs.appendFileSync(path.join(f.toolRoot, name), "changed");
      let calls = 0;
      assert.throws(() => recover({ toolRoot: f.toolRoot, destination: f.destination,
        stageSource: () => calls++, buildCandidate: () => calls++ }), /checksum mismatch/);
      assert.equal(calls, 0); assert.ok(!fs.existsSync(f.destination));
      assert.equal(fs.readFileSync(path.join(f.old, "build-failed.json"), "utf8"), "immutable old failure\n");
    } finally { f.cleanup(); }
  }
});
test("links in tool delivery and occupied destinations are refused", () => {
  const f = fixture();
  try {
    fs.mkdirSync(f.destination, { mode: 0o700 });
    fs.writeFileSync(path.join(f.destination, "sentinel"), "keep");
    assert.throws(() => recover({ toolRoot: f.toolRoot, destination: f.destination,
      stageSource: ({ destination }) => fs.mkdirSync(destination), buildCandidate: () => assert.fail("must not build") }), /EEXIST/);
    assert.equal(fs.readFileSync(path.join(f.destination, "sentinel"), "utf8"), "keep");
    fs.unlinkSync(path.join(f.toolRoot, "README.md"));
    fs.symlinkSync(path.join(f.old, "build-failed.json"), path.join(f.toolRoot, "README.md"));
    assert.throws(() => verifyBundle(f.toolRoot), /linked/);
  } finally { f.cleanup(); }
});
test("recovery prepares a private manager and preserves old records on build failure", () => {
  const f = fixture();
  try {
    assert.throws(() => recover({ toolRoot: f.toolRoot, destination: f.destination,
      stageSource: ({ destination }) => fs.mkdirSync(destination, { mode: 0o700 }),
      buildCandidate: options => {
        assert.equal(options.stage, f.destination);
        assert.ok(options.pnpmEntry.startsWith(f.destination + "/"));
        assert.ok(options.toolsBin.startsWith(f.destination + "/"));
        const r = JSON.parse(fs.readFileSync(path.join(f.destination, "private-pnpm-10.26.1/receipt.json")));
        assert.equal(r.productionReady, false); assert.equal(r.globalActivation, "NOT_RUN");
        throw Error("synthetic compiler failure");
      }
    }), /synthetic compiler failure/);
    assert.equal(fs.readFileSync(path.join(f.old, "build-failed.json"), "utf8"), "immutable old failure\n");
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.destination, "recovery-failed.json"))).productionReady, false);
  } finally { f.cleanup(); }
});
test("real private pnpm runs through the original Node without installation or global activation", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-real-pnpm-version-"));
  try {
    fs.chmodSync(root, 0o700);
    const { pnpmEntry, toolsBin } = installPrivateManager(root, verifiedArchive(cache));
    for (const p of ["tmp", "cache", "config"]) fs.mkdirSync(path.join(root, p), { mode: 0o700 });
    fs.writeFileSync(path.join(root, "config/user"), "");
    fs.writeFileSync(path.join(root, "config/global"), "");
    const env = { PATH: toolsBin + ":/usr/bin:/bin", HOME: root, TMPDIR: path.join(root, "tmp"),
      XDG_CACHE_HOME: path.join(root, "cache"), NPM_CONFIG_USERCONFIG: path.join(root, "config/user"),
      NPM_CONFIG_GLOBALCONFIG: path.join(root, "config/global"), COREPACK_ENABLE_NETWORK: "0",
      COREPACK_ENABLE_PROJECT_SPEC: "0", CI: "true" };
    const result = spawnSync(process.execPath, [pnpmEntry, "--version"], { cwd: root, env, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr); assert.equal(result.stdout.trim(), "10.26.1");
    const shim = spawnSync(path.join(toolsBin, "pnpm"), ["--version"], { cwd: root, env, encoding: "utf8" });
    assert.equal(shim.status, 0, shim.stderr); assert.equal(shim.stdout.trim(), "10.26.1");
    assert.equal(fs.existsSync(path.join(root, "node_modules")), false);
    assert.throws(() => installPrivateManager(root, verifiedArchive(cache)), /EEXIST/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("real pnpm accepts pinned root override configuration with frozen lockfile before missing offline packages", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pinned-frozen-policy-"));
  try {
    fs.chmodSync(root, 0o700);
    const { pnpmEntry, toolsBin } = installPrivateManager(root, verifiedArchive(cache));
    const project = path.join(root, "project"); fs.mkdirSync(project, { mode: 0o700 });
    for (const name of ["package.json", "pnpm-workspace.yaml", ".npmrc", "pnpm-lock.yaml"])
      fs.copyFileSync(path.join(cache, "pinned", name), path.join(project, name));
    const lock = fs.readFileSync(path.join(project, "pnpm-lock.yaml"));
    assert.equal(sha(lock), "8be5c39d1f9ad2a72e33174db36fd299f7d3829b8e61566ee0ea8ef15ff83a6f");
    for (const p of ["tmp", "cache", "config"]) fs.mkdirSync(path.join(root, p), { mode: 0o700 });
    for (const name of ["user", "global"]) fs.writeFileSync(path.join(root, "config", name), "");
    const env = { PATH: toolsBin + ":/usr/bin:/bin", HOME: root, TMPDIR: path.join(root, "tmp"),
      XDG_CACHE_HOME: path.join(root, "cache"), XDG_CONFIG_HOME: path.join(root, "config"),
      NPM_CONFIG_USERCONFIG: path.join(root, "config/user"),
      NPM_CONFIG_GLOBALCONFIG: path.join(root, "config/global"),
      COREPACK_ENABLE_NETWORK: "0", COREPACK_ENABLE_PROJECT_SPEC: "0", CI: "true" };
    const result = spawnSync(process.execPath, [pnpmEntry, "--config.manage-package-manager-versions=false",
      "--config.package-manager-strict=false", "install", "--offline", "--frozen-lockfile",
      "--ignore-scripts", "--ignore-pnpmfile", "--store-dir", path.join(root, "store")],
      { cwd: project, env, encoding: "utf8", timeout: 60000, maxBuffer: 2 * 1024 * 1024 });
    const output = (result.stdout || "") + (result.stderr || "");
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1, output);
    assert.match(output, /ERR_PNPM_NO_OFFLINE_(TARBALL|META)/);
    assert.doesNotMatch(output, /ERR_PNPM_LOCKFILE_CONFIG_MISMATCH|ERR_PNPM_OUTDATED_LOCKFILE/);
    assert.match(output, /Lockfile is up to date, resolution step is skipped/);
    assert.equal(sha(fs.readFileSync(path.join(project, "pnpm-lock.yaml"))), sha(lock));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("tar rejects traversal and links even with valid tar header checksums", () => {
  const original = zlib.gunzipSync(fs.readFileSync(path.join(cache, "pnpm-10.26.1.tgz")));
  for (const kind of ["traversal", "link", "checksum", "truncated"]) {
    const tar = Buffer.from(original);
    if (kind === "traversal") { tar.fill(0, 0, 100); tar.write("package/../escape", 0); }
    if (kind === "link") tar[156] = "2".charCodeAt(0);
    if (kind === "checksum") tar[0] ^= 1;
    if (kind !== "checksum" && kind !== "truncated") {
      tar.fill(32, 148, 156);
      let sum = 0; for (let i = 0; i < 512; i++) sum += tar[i];
      tar.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
    }
    assert.throws(() => tarEntries(zlib.gzipSync(kind === "truncated" ? tar.subarray(0, 1024) : tar)));
  }
});
test("recovery native CLI refuses Linux execution", { skip: process.platform === "darwin" }, () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, "recover-staged-mac-hub-pnpm10.cjs")], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.match(result.stderr, /run this tool on the Mac/);
});