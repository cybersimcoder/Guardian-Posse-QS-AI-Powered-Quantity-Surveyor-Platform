"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm");
const { collectApiLaunchMetadata } = require("./mac-hub-api-launch-metadata-readonly.cjs");
function fixture() {
  const touched = [];
  const fs = {
    lstatSync(file) {
      touched.push(file);
      if (file.endsWith("missing.mjs")) throw Object.assign(Error("SECRET"), { code: "ENOENT" });
      return { isDirectory: () => false, isSymbolicLink: () => file.endsWith("/node"),
        uid: 501, size: 12, nlink: 1, mode: 0o644 };
    },
    realpathSync: () => "/opt/homebrew/Cellar/node@20/20.20.2/bin/node",
    statSync: () => ({ dev: 1, ino: 2 })
  };
  const deps = { fs, home: "/synthetic", uid: 501, platform: "darwin",
    execute(file, args, options) {
      assert.equal(file, "/bin/launchctl");
      assert.deepEqual(Array.from(args), ["print", "gui/501/com.guardianposse.api-server"]);
      assert.equal(options.shell, undefined);
      return { status: 0, stdout: "gui/service = {\n\tprogram = /synthetic/.local/bin/node\n\targuments = {\n" +
        "\t\t/synthetic/.local/bin/node\n\t\t/synthetic/Builds/GuardianPosseHub-old/missing.mjs\n" +
        "\t\t./relative.js\n\t\t--api-key=SECRET\n\t}\n\tstderr path = /tmp/api.log\n\tenvironment = {\n" +
        "\t\tprogram = /synthetic/SECRET\n\t\tTOKEN = SECRET\n\t}\n}\n" };
    } };
  return { deps, touched };
}
test("inspects actual loaded script hints and Node symlink identity without reading contents", () => {
  const f = fixture(), out = collectApiLaunchMetadata(f.deps);
  assert.equal(out.candidateScriptArguments[0].location, "$HOME/Builds/GuardianPosseHub-old/missing.mjs");
  assert.equal(out.candidateScriptArguments[0].status, "MISSING");
  assert.equal(out.candidateScriptArguments[1].status, "RELATIVE_SCRIPT_WITHOUT_REPORTED_CWD");
  assert.equal(out.nodePathsResolveToSameFile, true);
  assert.equal(out.loadedFields.program.location, "$HOME/.local/bin/node");
  assert.equal(out.loadedFields["stderr path"].location, "/tmp/api.log");
  assert.equal(out.logContentsRead, false);
  assert.equal(out.actualStartupScripts[0].location, "$HOME/GuardianPosseHub/scripts/offline/start.sh");
  assert.doesNotMatch(JSON.stringify(out), /SECRET/);
  assert.ok(f.touched.every(p => !p.includes("SECRET")));
});
test("failed loaded-service query and unsupported hosts return no raw errors", () => {
  const f = fixture();
  f.deps.execute = () => ({ status: 1, stdout: "SECRET", stderr: "SECRET" });
  const out = collectApiLaunchMetadata(f.deps);
  assert.equal(out.status, "API_LAUNCH_CHECK_STOPPED");
  assert.doesNotMatch(JSON.stringify(out), /SECRET/);
  assert.equal(collectApiLaunchMetadata({ platform: "linux", uid: 501 }).status, "API_LAUNCH_CHECK_STOPPED");
});
test("delivered readable function runs self-contained in the native harness", () => {
  const f = fixture(), logs = [];
  const script = collectApiLaunchMetadata.toString() + "\nconsole.log(JSON.stringify(collectApiLaunchMetadata()));";
  vm.runInNewContext(script, { process: { platform: "darwin", getuid: () => 501 }, console: { log: s => logs.push(s) },
    require: n => n === "node:fs" ? f.deps.fs : n === "node:os" ? { homedir: () => "/synthetic" } :
      n === "node:child_process" ? { spawnSync: f.deps.execute } : require(n) }, { timeout: 3000 });
  assert.equal(JSON.parse(logs[0]).nodePathsResolveToSameFile, true);
  assert.doesNotMatch(logs[0], /SECRET/);
});
test("verified-file launcher runs exact tested bytes and refuses an altered download", () => {
  const fs = require("node:fs"), crypto = require("node:crypto"), f = fixture();
  const original = fs.readFileSync(require.resolve("./mac-hub-api-launch-metadata-readonly.cjs"));
  const launcher = fs.readFileSync(require.resolve("./mac-hub-api-launch-metadata-launcher.sh"), "utf8");
  assert.ok(launcher.includes(crypto.createHash("sha256").update(original).digest("hex")));
  const source = launcher.slice(launcher.indexOf("\n") + 1, launcher.lastIndexOf("GP_API_LAUNCH_FILE"));
  for (const corrupt of [false, true]) {
    const bytes = Buffer.from(original); if (corrupt) bytes[0] ^= 1;
    const stat = { isFile: () => true, uid: 501, mode: 0o600, nlink: 1, size: bytes.length,
      dev: 1, ino: 2, mtimeMs: 1, ctimeMs: 1 };
    const io = { ...f.deps.fs, constants: fs.constants,
      openSync: file => { assert.equal(file, "/synthetic/Downloads/mac-hub-api-launch-metadata-readonly.cjs"); return 9; },
      fstatSync: () => stat, closeSync: () => {},
      readSync: (fd, b, offset, length, position) => { bytes.copy(b, offset, position, position + length); return length; },
      lstatSync: file => file.includes("/Downloads/") ? stat : f.deps.fs.lstatSync(file) };
    let queries = 0; const logs = [];
    const nativeRequire = n => n === "node:fs" ? io : n === "node:os" ? { homedir: () => "/synthetic" } :
      n === "node:child_process" ? { spawnSync: (...args) => { queries++; return f.deps.execute(...args); } } : require(n);
    vm.runInNewContext(source, { require: nativeRequire, Buffer,
      process: { platform: "darwin", getuid: () => 501 }, console: { log: s => logs.push(s) } }, { timeout: 3000 });
    assert.equal(logs.length, 1);
    assert.equal(queries, corrupt ? 0 : 1);
    const out = JSON.parse(logs[0]);
    assert.equal(out.status, corrupt ? "BASELINE_CHECK_STOPPED" : "READ_ONLY_API_LAUNCH_METADATA");
    if (!corrupt) assert.equal(out.nodePathsResolveToSameFile, true);
    assert.doesNotMatch(logs[0], /SECRET/);
  }
});
