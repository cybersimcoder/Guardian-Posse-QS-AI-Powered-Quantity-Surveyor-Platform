"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "../..");

function fixture(t, guardExit = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-mac-install-regression-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, "bin"), offline = path.join(dir, "scripts/offline");
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(offline, { recursive: true });
  // These tests explicitly select the existing generic path with --skip-start
  // so they reach its listener and prerequisite guards. Plain retained-Mac
  // dispatch must refuse earlier; the cases below and the independent
  // test-full-hub-install-entrypoints.mjs cover that separate boundary.
  fs.mkdirSync(path.join(dir, ".guardian-posse"));
  function command(name, text) {
    const file = path.join(bin, name);
    fs.writeFileSync(file, "#!/bin/sh\n" + text, { mode: 0o755 });
  }
  command("uname", 'echo Darwin\n');
  command("id", 'echo 1000\n');
  command("pnpm", 'echo 11.17.0\n');
  command("chmod", 'echo mutation > "$HOME/MUTATED"\n');
  fs.symlinkSync(process.execPath, path.join(bin, "node"));
  fs.copyFileSync(path.join(root, "scripts/offline/install.sh"), path.join(offline, "install.sh"));
  fs.copyFileSync(path.join(root, "scripts/offline/install-usb-watcher.sh"), path.join(offline, "install-usb-watcher.sh"));
  fs.mkdirSync(path.join(offline, "lib"));
  fs.copyFileSync(path.join(root, "scripts/offline/lib/hub-port-config.sh"), path.join(offline, "lib/hub-port-config.sh"));
  fs.copyFileSync(path.join(root, "scripts/offline/lib/mac-prerequisites.sh"), path.join(offline, "lib/mac-prerequisites.sh"));
  fs.writeFileSync(path.join(offline, "check-hub-port-collisions.sh"),
    `#!/bin/bash\nprintf '%s\\n' "$@" >> "$HOME/preflight-args"\nfor arg in "$@"; do\n  if [ "$arg" = --select-api-port ]; then printf '%s\\n' 18080; fi\ndone\nexit ${guardExit}\n`);
  const env = { HOME: dir, PATH: bin + ":/usr/bin:/bin", LANG: "C" };
  return { dir, offline, env };
}

test("explicit generic install stops on occupied Mac listeners before env/schema/dependency changes", t => {
  const f = fixture(t, 1);
  const run = spawnSync("/bin/bash", [path.join(f.offline, "install.sh"), "--skip-start", "--port", "18080"], { env: f.env, encoding: "utf8" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /occupied Hub listeners remain untouched; install stopped/);
  assert.doesNotMatch(run.stderr, /Retained Mac Hub state detected/);
  assert.match(fs.readFileSync(path.join(f.dir, "preflight-args"), "utf8"), /--api-port\n18080/);
  assert.equal(fs.existsSync(path.join(f.dir, ".env.offline")), false);
  assert.equal(fs.existsSync(path.join(f.dir, "MUTATED")), false);
});
test("explicit generic strict-offline install stops on missing Homebrew before configuration changes or network provisioning", t => {
  const f = fixture(t);
  const run = spawnSync("/bin/bash", [path.join(f.offline, "install.sh"), "--skip-start", "--strict-offline"], { env: f.env, encoding: "utf8" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /OFFLINE_CACHE_MISSING: Homebrew/);
  assert.doesNotMatch(run.stderr, /Retained Mac Hub state detected/);
  assert.match(fs.readFileSync(path.join(f.dir, "preflight-args"), "utf8"), /--api-port\n18080/);
  assert.equal(fs.existsSync(path.join(f.dir, ".env.offline")), false);
  assert.equal(fs.existsSync(path.join(f.dir, "MUTATED")), false);
});
for (const args of [["--port", "18080"], ["--strict-offline"]]) {
  test(`plain retained Mac install refuses before generic preflight (${args.join(" ")})`, t => {
    const f = fixture(t);
    const run = spawnSync("/bin/bash", [path.join(f.offline, "install.sh"), ...args], {
      env: f.env, encoding: "utf8",
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Retained Mac Hub state detected/);
    assert.doesNotMatch(run.stdout + run.stderr, /Full Mac Hub: delegating/);
    for (const file of ["preflight-args", ".env.offline", "MUTATED"]) {
      assert.equal(fs.existsSync(path.join(f.dir, file)), false, `${file} must remain absent`);
    }
  });
}
test("non-admin Mac USB watcher refuses before chmod or launchd writes", t => {
  const f = fixture(t);
  const run = spawnSync("/bin/bash", [path.join(f.offline, "install-usb-watcher.sh")], { env: f.env, encoding: "utf8" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /No watcher changes made/);
  assert.equal(fs.existsSync(path.join(f.dir, "MUTATED")), false);
});
test("lightweight proofs use maintained runners rather than the Bash-4 install harness", () => {
  const source = fs.readFileSync(path.join(root, "scripts/offline/install.sh"), "utf8");
  const light = source.slice(source.indexOf('info "Running lightweight'), source.indexOf('bold "8. USB'));
  assert.match(light, /@workspace\/scripts run proofs:check/);
  assert.match(light, /@workspace\/scripts run proofs:smt/);
  assert.doesNotMatch(light, /bash "\$HARNESS" --skip-proofs/);
  assert.match(source, /@workspace\/scripts exec tsx "\$SEED_SCRIPT"/);
});
