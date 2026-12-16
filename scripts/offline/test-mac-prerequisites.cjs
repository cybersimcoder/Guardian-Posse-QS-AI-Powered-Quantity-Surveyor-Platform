"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const helper = path.resolve(__dirname, "lib/mac-prerequisites.sh");

function fixture(t, { major = 22, pnpm = "10.26.1", cachedNode = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-mac-prereq-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  function executable(name, content) {
    fs.writeFileSync(path.join(bin, name), "#!/usr/bin/env bash\nset -eu\n" + content, { mode: 0o755 });
  }
  executable("uname", "echo Darwin\n");
  executable("id", "echo 1000\n");
  executable("node", `case "\${1:-}" in -p|-e) echo ${major};; *) echo v${major}.0.0;; esac\n`);
  if (pnpm) executable("pnpm", `echo ${pnpm}\n`);
  const node22 = "#!/usr/bin/env bash\ncase \"${1:-}\" in -p|-e) echo 22;; *) echo v22.0.0;; esac\n";
  fs.writeFileSync(path.join(root, "node22"), node22, { mode: 0o755 });
  if (cachedNode) {
    fs.mkdirSync(path.join(root, "node@22/bin"), { recursive: true });
    fs.copyFileSync(path.join(root, "node22"), path.join(root, "node@22/bin/node"));
  }
  executable("brew", `
printf 'brew %s\\n' "$*" >> "$FIXTURE_ROOT/commands"
case "\${1:-}" in
  install) mkdir -p "$FIXTURE_ROOT/node@22/bin"; cp "$FIXTURE_ROOT/node22" "$FIXTURE_ROOT/node@22/bin/node" ;;
  --prefix) printf '%s/node@22\\n' "$FIXTURE_ROOT" ;;
esac
`);
  executable("npm", `
printf 'npm %s\\n' "$*" >> "$FIXTURE_ROOT/commands"
prefix=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = --prefix ]; then prefix="$2"; shift 2; else shift; fi
done
[ -n "$prefix" ]
mkdir -p "$prefix/node_modules/.bin"
printf '#!/usr/bin/env bash\\necho 10.26.1\\n' > "$prefix/node_modules/.bin/pnpm"
chmod +x "$prefix/node_modules/.bin/pnpm"
`);
  function run(body) {
    const result = spawnSync("bash", ["-c", `set -eu\nsource "$HELPER"\n${body}`], {
      encoding: "utf8",
      env: { ...process.env, HOME: root, PATH: `${bin}:${process.env.PATH}`, HELPER: helper, FIXTURE_ROOT: root },
      timeout: 10000,
    });
    const commands = fs.existsSync(path.join(root, "commands")) ? fs.readFileSync(path.join(root, "commands"), "utf8") : "";
    return { ...result, commands };
  }
  return { run, root };
}

test("preserves a qualified existing pair without package installation", t => {
  const result = fixture(t).run("gp_mac_bootstrap_toolchain 0");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.commands, "");
});
test("root installation is refused before any prerequisite mutation", t => {
  const result = fixture(t).run("id() { echo 0; }\ngp_mac_bootstrap_toolchain 0");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /regular installation operator/);
  assert.equal(result.commands, "");
});
test("selects scoped Node 22 and pnpm without global relinking or activation", t => {
  const result = fixture(t, { major: 18, pnpm: "11.0.0" }).run("gp_mac_bootstrap_toolchain 0\nnode --version\npnpm --version");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.commands, /brew install node@22/);
  assert.match(result.commands, /npm install --prefix .*--ignore-scripts.*pnpm@10\.26\.1/);
  assert.doesNotMatch(result.commands, /brew link|npm install -g|corepack/);
  assert.match(result.stdout, /v22\.0\.0/);
});
test("reuses the managed pnpm directory on a second invocation", t => {
  const f = fixture(t, { pnpm: "11.0.0" });
  const result = f.run("gp_mac_bootstrap_toolchain 0\ngp_mac_bootstrap_toolchain 0");
  assert.equal(result.status, 0, result.stderr);
  assert.equal((result.commands.match(/npm install/g) || []).length, 1);
});
test("offline missing Homebrew fails before any installer is executed", t => {
  const result = fixture(t).run('gp_mac_find_brew() { return 1; }\ngp_mac_install_brew() { echo forbidden; }\ngp_mac_bootstrap_toolchain 1');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /OFFLINE_CACHE_MISSING: Homebrew/);
  assert.doesNotMatch(result.stdout, /forbidden/);
});
test("offline uses an already installed scoped Node without brew install", t => {
  const result = fixture(t, { major: 18, cachedNode: true }).run("gp_mac_bootstrap_toolchain 1");
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.commands, /brew install/);
});
test("offline pinned pnpm provisioning is explicitly cache-only", t => {
  const result = fixture(t, { pnpm: "11.0.0" }).run("gp_mac_bootstrap_toolchain 1");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.commands, /npm install .*--offline pnpm@10\.26\.1/);
  assert.doesNotMatch(result.commands, /brew install/);
});
test("repair mode cannot provision an incompatible pnpm", t => {
  const result = fixture(t, { pnpm: "11.0.0" }).run("gp_mac_bootstrap_toolchain 0 1");
  assert.notEqual(result.status, 0);
  assert.equal(result.commands, "");
  assert.match(result.stderr, /Repair requires/);
});
test("Homebrew checksum mismatch prevents execution of downloaded content", t => {
  const result = fixture(t).run(`
curl() {
  while [ "$1" != --output ]; do shift; done
  printf '#!/bin/bash\\necho FORBIDDEN_EXECUTION\\n' > "$2"
}
gp_mac_installer_digest() { echo "wrong-hash  $1"; }
gp_mac_install_brew
`);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /checksum mismatch/);
  assert.doesNotMatch(result.stdout, /FORBIDDEN_EXECUTION/);
});
test("online missing Homebrew invokes provisioning then verifies its executable", t => {
  const result = fixture(t).run(`
gp_mac_find_brew() { [ -f "$FIXTURE_ROOT/brew-ready" ] && echo "$FIXTURE_ROOT/bin/brew"; }
gp_mac_install_brew() { echo started > "$FIXTURE_ROOT/brew-ready"; }
gp_mac_bootstrap_toolchain 0
`);
  assert.equal(result.status, 0, result.stderr);
});
test("offline build tools never launch an Apple installation request", t => {
  const result = fixture(t).run("xcrun() { return 1; }\nxcode-select() { echo forbidden; }\ngp_mac_ensure_build_tools 1");
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /forbidden/);
});
test("online build tools request Apple installation and wait for actual availability", t => {
  const result = fixture(t).run(`
xcrun() { [ -f "$FIXTURE_ROOT/apple-ready" ]; }
xcode-select() { [ "$1" = --install ]; touch "$FIXTURE_ROOT/apple-ready"; }
gp_mac_ensure_build_tools 0
`);
  assert.equal(result.status, 0, result.stderr);
});
test("online run uses an installed scoped Node 22 without brew install or upgrade", t => {
  const result = fixture(t, { major: 18, cachedNode: true }).run("gp_mac_bootstrap_toolchain 0\nnode --version");
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.commands, /brew install/);
  assert.match(result.stdout, /v22\.0\.0/);
});
