"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const { collect, parseArgs, MAX_ENTRIES } = require("./mac-training-preflight-readonly.cjs");
const os = require("node:os"), crypto = require("node:crypto");
const { render } = require("./render-mac-training-preflight.cjs");

function fixture() {
  const rows = new Map(), calls = [], entries = [];
  const add = (name, kind = "directory", extra = {}) =>
    rows.set(name, { kind, uid: 501, mode: kind === "directory" ? 0o755 : 0o644, ...extra });
  for (const name of ["/", "/Users"]) add(name, "directory", { uid: 0 });
  for (const name of ["/Users/operator", "/Users/operator/base", "/Users/operator/site-packages"]) add(name);
  for (const name of ["config.json", "tokenizer_config.json", "model.safetensors"]) add("/Users/operator/base/" + name, "file");
  add("/Users/operator/python3", "file", { mode: 0o755 });
  for (const [name, version] of [["mlx", "0.29.3"], ["mlx_lm", "0.28.4"]]) {
    add("/Users/operator/site-packages/" + name);
    add(`/Users/operator/site-packages/${name}-${version}.dist-info`);
    entries.push({ name: `${name}-${version}.dist-info` });
  }
  const io = {
    lstatSync(name) {
      calls.push(name);
      const row = rows.get(name);
      if (!row) throw Object.assign(Error("PRIVATE_ERROR_PATH_NOT_FOR_REPORTS"), { code: "ENOENT" });
      if (row.error) throw Object.assign(Error("PRIVATE_ERROR_BODY"), { code: row.error });
      return { uid: row.uid, mode: row.mode, isSymbolicLink: () => row.kind === "symlink",
        isDirectory: () => row.kind === "directory", isFile: () => row.kind === "file" };
    },
    statfsSync() { return { bavail: 100n * 1024n * 1024n, bsize: 1024n }; },
    opendirSync() {
      let i = 0;
      return { readSync() { calls.push("READ_DIRECTORY_ENTRY"); return entries[i++] ?? null; },
        closeSync() { calls.push("CLOSE_DIRECTORY"); } };
    }
  };
  const deps = { fs: io, os: { totalmem: () => 48 * 1024 ** 3, homedir: () => "/Users/operator" },
    host: { platform: "darwin", arch: "arm64", uid: 501, node: "22.23.4" },
    now: () => "2026-11-17T00:00:00.000Z" };
  return { rows, add, calls, entries, io, deps,
    options: { modelRoot: "/Users/operator/base", sitePackages: "/Users/operator/site-packages",
      pythonBinary: "/Users/operator/python3" } };
}
test("synthetic Mac metadata never becomes readiness, target admission or training", () => {
  const f = fixture(), r = collect(f.options, f.deps);
  assert.equal(r.status, "NOT_READY");
  assert.equal(r.productionReady, false);
  assert.equal(r.trainingAuthorized, false);
  assert.equal(r.totalMemoryGiB, 48);
  assert.equal(r.homeVolumeAvailableGiB, 100);
  assert.equal(r.packageMetadata.mlx.version, "0.29.3");
  assert.equal(r.packageMetadata.mlx.runtimeUsable, "NOT_TESTED");
  assert.ok(r.unverifiedGates.some(s => /pinned target/.test(s)));
  assert.ok(Object.values(r.safety).every(v => v === false));
  assert.equal(r.pythonExecution, "NOT_ATTEMPTED_NO_STARTUP_HOOKS_OR_INSTALL_PROMPTS");
  assert.ok(!JSON.stringify(r).includes("/Users/operator"));
});
test("Linux, Rosetta and root stop before filesystem inspection", () => {
  for (const host of [
    { platform: "linux", arch: "x64", uid: 1000, node: "22.23.4" },
    { platform: "darwin", arch: "x64", uid: 501, node: "22.23.4" },
    { platform: "darwin", arch: "arm64", uid: 0, node: "22.23.4" }
  ]) {
    const f = fixture(), r = collect({}, { ...f.deps, host });
    assert.equal(f.calls.length, 0);
    assert.equal(r.observation, "STOPPED_BEFORE_FILESYSTEM_INSPECTION");
    assert.equal(r.status, "NOT_READY");
  }
});
test("no arguments means no search for models, Python, packages or secrets", () => {
  const f = fixture(), r = collect({}, f.deps);
  assert.equal(r.checks.selectedModelDirectory, "NOT_SELECTED");
  assert.equal(r.checks.selectedSitePackagesDirectory, "NOT_SELECTED");
  assert.ok(f.calls.every(p => ["/", "/Users", "/Users/operator"].includes(p)));
  assert.equal(r.safety.modelDirectoriesAutoDiscovered, false);
});
test("unsupported arguments and noncanonical paths are rejected without printing values", () => {
  for (const args of [["--key", "TEST_SENTINEL"], ["constructor", "/a"], ["__proto__", "/a"], ["--model-root", "relative"],
    ["--model-root", "/Users/../private"], ["--model-root", "/Users/operator/"],
    ["--model-root", "/Users/\noperator"], ["--site-packages"], ["--model-root", "/a", "--model-root", "/b"]]) {
    assert.throws(() => parseArgs(args), /INVALID_ARGUMENTS/);
  }
  assert.throws(() => collect({ modelRoot: "relative" }), /INVALID_ARGUMENTS/);
  assert.deepEqual(parseArgs(["--help"]), { help: true });
});
test("source and parent symlinks or writable metadata are not followed or repaired", () => {
  for (const change of [
    f => { f.rows.get("/Users/operator/base").kind = "symlink"; },
    f => { f.rows.get("/Users").kind = "symlink"; },
    f => { f.rows.get("/Users/operator/base").mode = 0o777; },
    f => { f.rows.get("/Users/operator/base").uid = 502; }
  ]) {
    const f = fixture(); change(f);
    const r = collect(f.options, f.deps);
    assert.notEqual(r.checks.selectedModelDirectory, "OBSERVED");
    assert.equal(r.modelFileMetadata, undefined);
  }
});
test("missing, denied and unknown files remain distinguishable without private errors", () => {
  const f = fixture();
  f.rows.get("/Users/operator/base/config.json").error = "EACCES";
  f.rows.delete("/Users/operator/python3");
  const r = collect(f.options, f.deps);
  assert.equal(r.checks.modelConfigFileMetadata, "ACCESS_DENIED");
  assert.equal(r.checks.selectedPythonBinaryMetadata, "MISSING");
  assert.ok(!JSON.stringify(r).includes("PRIVATE_ERROR"));
});
test("package filenames are bounded and unrelated names are never returned", () => {
  const f = fixture();
  f.entries.unshift({ name: "PRIVATE_FILENAME_NOT_FOR_REPORTS" });
  const r = collect(f.options, f.deps);
  assert.ok(!JSON.stringify(r).includes("PRIVATE_FILENAME"));
  assert.ok(!f.calls.some(p => p.includes("PRIVATE_FILENAME")));
  const big = fixture();
  big.entries.push(...Array.from({ length: MAX_ENTRIES + 5 }, (_, i) => ({ name: `irrelevant-${i}` })));
  const bounded = collect(big.options, big.deps);
  assert.equal(bounded.packageScan, "BOUND_REACHED");
  assert.equal(bounded.packageMetadata.mlx.version, null);
  assert.equal(bounded.packageMetadata.mlx.status, "INCOMPLETE_SCAN");
  assert.ok(big.calls.filter(c => c === "READ_DIRECTORY_ENTRY").length <= MAX_ENTRIES + 1);
});
test("duplicate metadata, absent package directories and symlinked metadata do not prove MLX works", () => {
  const f = fixture();
  f.entries.push({ name: "mlx-0.28.0.dist-info" });
  f.add("/Users/operator/site-packages/mlx-0.28.0.dist-info");
  f.rows.get("/Users/operator/site-packages/mlx_lm-0.28.4.dist-info").kind = "symlink";
  const r = collect(f.options, f.deps);
  assert.equal(r.packageMetadata.mlx.status, "AMBIGUOUS_METADATA");
  assert.equal(r.packageMetadata.mlx_lm.status, "SYMLINK_REFUSED");
  const missing = fixture(); missing.rows.delete("/Users/operator/site-packages/mlx");
  assert.equal(collect(missing.options, missing.deps).packageMetadata.mlx.status, "MISSING");
});
test("unknown disk space and missing standard weight names do not silently pass", () => {
  const f = fixture();
  f.io.statfsSync = () => { throw Object.assign(Error("PRIVATE_VOLUME_ERROR"), { code: "EPERM" }); };
  f.rows.delete("/Users/operator/base/model.safetensors");
  const r = collect(f.options, f.deps);
  assert.equal(r.checks.freeSpaceSnapshotNotModelSizing, "UNKNOWN");
  assert.equal(r.checks.knownSafetensorsLayoutMetadata, "UNESTABLISHED_LAYOUT_NOT_PROOF_OF_CORRUPTION");
});
test("observer has no body reads, subprocesses, writes, HTTP or package imports", () => {
  const source = fs.readFileSync(path.join(__dirname, "mac-training-preflight-readonly.cjs"), "utf8");
  assert.doesNotMatch(source, /(?:readFileSync|writeFileSync|spawnSync|execFileSync|chmodSync|unlinkSync|fetch)\s*\(/);
  assert.doesNotMatch(source, /require\(["'](?!node:(?:fs|os|path)["'])/);
});
test("actual workspace CLI refuses non-Mac acceptance and sanitizes argument failures", () => {
  const file = path.join(__dirname, "mac-training-preflight-readonly.cjs");
  const result = spawnSync(process.execPath, [file], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stdout).status, "NOT_READY");
  assert.equal(result.stderr, "");
  const invalid = spawnSync(process.execPath, [file, "--secret", "TEST_SENTINEL"], { encoding: "utf8", timeout: 5000 });
  assert.equal(invalid.status, 64);
  assert.ok(!invalid.stdout.includes("TEST_SENTINEL"));
});
function handoffFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-training-handoff-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = fs.readFileSync(path.join(__dirname, "mac-training-preflight-readonly.cjs"));
  const rendered = render(source), file = path.join(dir, "gp-mac-training-preflight.html");
  fs.writeFileSync(file, rendered.html, { mode: 0o600 });
  const body = rendered.command.split("<<'GP_TRAINING_PREFLIGHT'\n")[1].split("\nGP_TRAINING_PREFLIGHT")[0];
  const run = input => spawnSync(process.execPath, ["-", input || file], { input: body,
    encoding: "utf8", timeout: 5000, env: { HOME: dir, PATH: "/usr/bin:/bin" } });
  return { dir, source, rendered, file, body, run };
}
test("handoff embeds exact bytes with no external assets or browser-executable script", t => {
  const f = handoffFixture(t);
  const match = /<script id="gp-training-observer-data" type="application\/octet-stream">([A-Za-z0-9+/=]+)<\/script>/.exec(f.rendered.html);
  assert.deepEqual(Buffer.from(match[1], "base64"), f.source);
  assert.equal(f.rendered.observerSha256, crypto.createHash("sha256").update(f.source).digest("hex"));
  assert.doesNotMatch(f.rendered.html, /(?:src=|href=["']https?:|<iframe)/i);
  assert.equal((f.rendered.html.match(/<script\b/g) || []).length, 1);
  assert.doesNotMatch(f.rendered.command, /\b(?:sudo|curl|wget|pip|brew|npm|pnpm|launchctl)\b/);
  assert.match(f.rendered.command, /env -i/);
  const syntax = spawnSync("/bin/bash", ["-n"], { input: f.rendered.command, encoding: "utf8", timeout: 5000 });
  assert.equal(syntax.status, 0, syntax.stderr);
});
test("verified in-memory recovery prints a report without creating another file", t => {
  const f = handoffFixture(t), before = fs.readdirSync(f.dir).sort();
  const result = f.run();
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).status, "NOT_READY");
  assert.deepEqual(fs.readdirSync(f.dir).sort(), before);
});
test("changed payload, ambiguous payload and symlinked handoffs stop before execution", t => {
  const f = handoffFixture(t);
  const altered = f.rendered.html.replace(/(id="gp-training-observer-data" type="application\/octet-stream">)[A-Za-z0-9+/]/, "$1A");
  fs.writeFileSync(f.file, altered);
  assert.equal(f.run().status, 64);
  fs.writeFileSync(f.file, f.rendered.html.replace("</body>", '<script id="gp-training-observer-data" type="application/octet-stream">AAAA</script></body>'));
  assert.equal(f.run().status, 64);
  fs.writeFileSync(f.file, f.rendered.html);
  const link = path.join(f.dir, "link.html");
  fs.symlinkSync(f.file, link);
  assert.equal(f.run(link).status, 64);
});
test("missing or oversized handoffs fail with no private path or exception body", t => {
  const f = handoffFixture(t);
  const missing = f.run(path.join(f.dir, "PRIVATE_FILENAME"));
  assert.equal(missing.status, 64);
  assert.ok(!missing.stderr.includes("PRIVATE_FILENAME"));
  fs.appendFileSync(f.file, "x".repeat(262144));
  assert.equal(f.run().status, 64);
});
