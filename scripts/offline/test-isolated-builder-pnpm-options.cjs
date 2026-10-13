"use strict";
// Real pnpm 10 parser/config regression. Only disposable /tmp fixtures are changed.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync, execFileSync } = require("node:child_process");
const builder = fs.readFileSync(path.join(__dirname, "build-isolated-mac-hub.cjs"), "utf8");
function existingPnpmCli() {
  // pnpm lifecycle supplies the already selected CLI. Run that exact file under
  // the selected Node: a HOME-dependent Corepack shim would otherwise search
  // the disposable private HOME for a manager and try a forbidden download.
  let candidate = process.env.npm_execpath;
  if (!candidate) {
    for (const dir of (process.env.PATH || "").split(path.delimiter)) {
      const file = path.join(dir, "pnpm");
      try { fs.accessSync(file, fs.constants.X_OK); candidate = file; break; } catch {}
    }
  }
  assert.ok(candidate && path.isAbsolute(candidate), "Run the regression gate with the existing pnpm 10.26.1");
  const cli = fs.realpathSync(candidate);
  assert.ok(fs.statSync(cli).isFile(), "Selected pnpm CLI must be a regular file");
  assert.doesNotMatch(fs.readFileSync(cli, "utf8").slice(0, 512),
    /^#![^\n]*(?:\/(?:ba|z)?sh|\/env\s+(?:ba|z)?sh)(?:\s|$)/,
    "Run through pnpm run test:mac-nucleus-build to resolve a HOME-dependent shell shim");
  return cli;
}
test("builder keeps ignore-pnpmfile as a config value, not an unsupported exec option", () => {
  assert.ok(builder.includes('const common = ["--config.ignore-pnpmfile=true"];'));
  assert.ok(!builder.includes('const common = ["--ignore-pnpmfile"];'));
  assert.ok(builder.includes('NPM_CONFIG_IGNORE_PNPMFILE: "true"'));
  assert.ok(builder.includes('execute("pnpm-version", [...common, "--version"])'));
});
test("typed numeric retry flags pass a real frozen offline tarball install; generic concurrency fails", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pnpm-numeric-"));
  t.after(() => fs.rmSync(root, {recursive:true,force:true}));
  const pkg = path.join(root, "package"), home = path.join(root, "home");
  fs.mkdirSync(pkg); fs.mkdirSync(home);
  fs.writeFileSync(path.join(pkg,"package.json"),
    JSON.stringify({name:"typed-network-fixture",version:"1.0.0"}));
  execFileSync("tar", ["-czf",path.join(root,"fixture.tgz"),"-C",root,"package"]);
  fs.writeFileSync(path.join(root,"package.json"),JSON.stringify({
    private:true,packageManager:"pnpm@10.26.1",dependencies:{"typed-network-fixture":"file:./fixture.tgz"}
  }));
  fs.writeFileSync(path.join(root,".pnpmfile.cjs"),"throw Error('HOOK_MUST_STAY_DISABLED');\n");
  for(const name of ["user.npmrc","global.npmrc"]) fs.writeFileSync(path.join(home,name),"");
  const env = {PATH:path.dirname(process.execPath)+path.delimiter+process.env.PATH,
    HOME:home,CI:"true",LC_ALL:"C",COREPACK_ENABLE_NETWORK:"0",
    NPM_CONFIG_USERCONFIG:path.join(home,"user.npmrc"),
    NPM_CONFIG_GLOBALCONFIG:path.join(home,"global.npmrc"),
    NPM_CONFIG_IGNORE_PNPMFILE:"true",NPM_CONFIG_IGNORE_SCRIPTS:"true"};
  const flags = ["--network-concurrency=4","--fetch-retries=3","--fetch-timeout=180000"];
  const cli = existingPnpmCli();
  const run = args => spawnSync(process.execPath, [cli, "--config.ignore-pnpmfile=true",...args],
    {cwd:root,env,encoding:"utf8",timeout:30000});
  const version = run(["--version"]);
  assert.equal(version.status, 0, version.stdout + version.stderr);
  assert.equal(version.stdout.trim(), "10.26.1");
  const lock = run(["install","--offline","--lockfile-only","--ignore-scripts",
    "--store-dir",path.join(root,"store"),...flags]);
  assert.equal(lock.status,0,lock.stdout+lock.stderr);
  const before = fs.readFileSync(path.join(root,"pnpm-lock.yaml"));
  const negative = run(["install","--offline","--frozen-lockfile","--ignore-scripts",
    "--store-dir",path.join(root,"store"),"--config.network-concurrency=4"]);
  assert.notEqual(negative.status,0);
  assert.match(negative.stdout+negative.stderr,/concurrency.*number|number.*concurrency/i);
  const install = run(["install","--offline","--frozen-lockfile","--ignore-scripts",
    "--prod=false","--store-dir",path.join(root,"store"),...flags]);
  assert.equal(install.status,0,install.stdout+install.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,
    "node_modules/typed-network-fixture/package.json"))).version,"1.0.0");
  assert.ok(fs.readFileSync(path.join(root,"pnpm-lock.yaml")).equals(before));
  for(const flag of flags) assert.ok(builder.includes(JSON.stringify(flag)));
});
test("pnpm 10.26.1 version/install/exec/run accept the config flag with early hook suppression", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pnpm-parser-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, "private-home"); fs.mkdirSync(home);
  const userConfig = path.join(home, "user.npmrc"), globalConfig = path.join(home, "global.npmrc");
  fs.writeFileSync(userConfig, ""); fs.writeFileSync(globalConfig, "");
  const api = path.join(root, "artifacts/api-server"); fs.mkdirSync(api, { recursive: true });
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ private: true, packageManager: "pnpm@10.26.1" }));
  fs.writeFileSync(path.join(root, "pnpm-workspace.yaml"), "packages:\n  - artifacts/*\n");
  fs.writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\nsettings:\n  autoInstallPeers: true\n  excludeLinksFromLockfile: false\nimporters:\n  .: {}\n  artifacts/api-server: {}\n");
  fs.writeFileSync(path.join(api, "package.json"), JSON.stringify({ name: "@workspace/api-server",
    scripts: { probe: "node -e \"console.log('PROBE_PASSED')\"" } }));
  fs.writeFileSync(path.join(root, ".pnpmfile.cjs"), "throw new Error('HOOK_MUST_STAY_DISABLED');\n");
  const env = { PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH,
    HOME: home, CI: "true", LANG: "C", LC_ALL: "C", COREPACK_ENABLE_NETWORK: "0",
    NPM_CONFIG_USERCONFIG: userConfig, NPM_CONFIG_GLOBALCONFIG: globalConfig, NPM_CONFIG_IGNORE_SCRIPTS: "true",
    NPM_CONFIG_IGNORE_PNPMFILE: "true" };
  const cli = existingPnpmCli();
  const run = (args, extra = {}) => spawnSync(process.execPath, [cli, ...args], { cwd: root, env: { ...env, ...extra }, encoding: "utf8", timeout: 30000 });
  const v = run(["--config.ignore-pnpmfile=true", "--version"]); assert.equal(v.status, 0, v.stdout + v.stderr); assert.equal(v.stdout.trim(), "10.26.1");
  const control = run(["install", "--offline", "--lockfile-only", "--frozen-lockfile", "--ignore-scripts"],
    { NPM_CONFIG_IGNORE_PNPMFILE: "false" });
  assert.notEqual(control.status, 0); assert.match(control.stdout + control.stderr, /HOOK_MUST_STAY_DISABLED/);
  const install = run(["--config.ignore-pnpmfile=true", "install", "--offline", "--lockfile-only", "--frozen-lockfile", "--ignore-scripts"]);
  assert.equal(install.status, 0, install.stdout + install.stderr);
  const exec = run(["--config.ignore-pnpmfile=true", "--filter", "@workspace/api-server", "exec",
    process.execPath, "-e", "console.log('EXEC_PASSED')"]);
  assert.equal(exec.status, 0, exec.stdout + exec.stderr); assert.match(exec.stdout, /EXEC_PASSED/);
  const script = run(["--config.ignore-pnpmfile=true", "--filter", "@workspace/api-server", "run", "probe"]);
  assert.equal(script.status, 0, script.stdout + script.stderr); assert.match(script.stdout, /PROBE_PASSED/);
});
test("HOME-dependent pnpm shim cannot replace the selected CLI in private fixtures", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pnpm-shim-control-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const log = path.join(root, "shim-ran"), shim = path.join(root, "pnpm");
  fs.writeFileSync(shim, `#!/bin/sh\nprintf 'UNEXPECTED_SHIM\\n' > '${log}'\nexit 99\n`, { mode: 0o700 });
  const child = spawnSync(process.execPath, ["--test",
    "--test-name-pattern=^(typed numeric retry|pnpm 10.26.1 version)", __filename], {
    env: { ...process.env, npm_execpath: existingPnpmCli(),
      PATH: root + path.delimiter + process.env.PATH, COREPACK_ENABLE_NETWORK: "0" },
    encoding: "utf8", timeout: 90000,
  });
  assert.equal(child.status, 0, child.stdout + child.stderr);
  assert.equal(fs.existsSync(log), false);
});
