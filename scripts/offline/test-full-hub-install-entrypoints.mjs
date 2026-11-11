import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, lstatSync, readlinkSync, readdirSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const installer = new URL("./install.sh", import.meta.url);
const macInstaller = new URL("./install-mac-hub.sh", import.meta.url);
const startup = readFileSync(new URL("./start.sh", import.meta.url), "utf8");
const macSource = readFileSync(macInstaller, "utf8");

function fixture(t, withDelegate = true) {
  const root = mkdtempSync(join(tmpdir(), "gp-full-hub-entry-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, "scripts", "offline");
  mkdirSync(scripts, { recursive: true });
  const entry = join(scripts, "install.sh");
  copyFileSync(installer, entry);
  if (withDelegate) writeFileSync(join(scripts, "install-mac-hub.sh"),
    '#!/bin/bash\nprintf "%s\\n" "$@"\n');
  return { root, scripts, entry };
}

function hostEnvironment(root, platform = "Darwin") {
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "uname"), `#!/bin/sh\nprintf '${platform}\\n'\n`, { mode: 0o755 });
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
}
const macEnvironment = root => hostEnvironment(root);

// Exercise the maintained dispatcher with real arguments, but never permit a
// regression to enter generic host setup. This fixture-only tripwire is after
// dispatch, not an invalid parser argument that could mask the missing guard.
function dispatchFixture(t, withDelegate = true) {
  const f = fixture(t, withDelegate);
  const boundary = "# FULL_HUB_DISPATCH_END\n";
  const source = readFileSync(f.entry, "utf8");
  assert.equal(source.split(boundary).length, 2);
  writeFileSync(f.entry, source.replace(boundary,
    `${boundary}printf '%s\\n' 'GENERIC_DISPATCH_REACHED'\nexit 73\n`));
  return f;
}

const retainedStates = [".env.offline", "hub-info.env", ".guardian-posse", ".nucleus", ".spiderclaw"];
function addRetainedState(root, state, kind) {
  const marker = join(root, state);
  const target = join(root, "retained-target");
  if (kind === "file") writeFileSync(marker, "retained fixture");
  else if (kind === "directory") {
    mkdirSync(marker);
    writeFileSync(join(marker, "retained.txt"), "retained fixture");
  } else {
    if (kind === "symlink") writeFileSync(target, "retained target");
    symlinkSync(target, marker);
  }
  return () => {
    const stat = lstatSync(marker);
    return {
      mode: stat.mode,
      inode: stat.ino,
      value: stat.isSymbolicLink() ? readlinkSync(marker)
        : stat.isDirectory() ? readdirSync(marker).map(name => [name, readFileSync(join(marker, name), "utf8")])
        : readFileSync(marker, "utf8"),
      target: kind === "symlink" ? readFileSync(target, "utf8") : undefined,
    };
  };
}

for (const args of [[], ["--port", "18080", "--strict-offline"]]) {
  test(`fresh Mac delegates once with actual arguments ${JSON.stringify(args)}`, t => {
    const { root, entry } = dispatchFixture(t);
    const out = execFileSync("bash", [entry, ...args],
      { encoding: "utf8", env: macEnvironment(root), timeout: 5000 });
    assert.deepEqual(out.trim().split("\n").slice(1), ["--full-platforms", ...args]);
    assert.doesNotMatch(out, /GENERIC_DISPATCH_REACHED/);
  });
}
test("fresh Mac help remains read-only and does not delegate", t => {
  const { root, entry } = fixture(t);
  const out = execFileSync("bash", [entry, "--help"],
    { encoding: "utf8", env: macEnvironment(root) });
  assert.doesNotMatch(out, /delegating/);
});
test("plain fresh Mac install refuses an incomplete delegate instead of generic fallback", t => {
  const { root, entry } = fixture(t, false);
  const out = spawnSync("bash", [entry], { encoding: "utf8", env: macEnvironment(root) });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /complete source checkout/);
});
for (const state of retainedStates) {
  for (const kind of ["file", "directory", "symlink", "dangling-symlink"]) {
    for (const args of [[], ["--port", "18080"], ["--strict-offline"]]) {
      test(`retained ${state} ${kind} refuses actual default dispatch ${JSON.stringify(args)}`, t => {
        const { root, entry } = dispatchFixture(t);
        const snapshot = addRetainedState(root, state, kind);
        const before = snapshot();
        const out = spawnSync("bash", [entry, ...args],
          { encoding: "utf8", env: macEnvironment(root), timeout: 5000 });
        assert.equal(out.error, undefined);
        assert.equal(out.status, 1);
        assert.match(out.stderr, /Retained Mac Hub state detected in this checkout/);
        assert.match(out.stderr, /will not fall back to generic installation/);
        assert.match(out.stderr, /approved --full-hub migration/);
        assert.doesNotMatch(out.stdout, /GENERIC_DISPATCH_REACHED|delegating|Installing|PostgreSQL|Ollama/);
        assert.deepEqual(snapshot(), before);
      });
    }
  }
}

for (const flag of ["--repair", "--update-url"]) {
  test(`retained Mac routes actual ${flag} to the existing generic maintenance boundary`, t => {
    const { root, entry } = dispatchFixture(t);
    const snapshot = addRetainedState(root, ".env.offline", "file"), before = snapshot();
    const out = spawnSync("bash", [entry, flag],
      { encoding: "utf8", env: macEnvironment(root), timeout: 5000 });
    assert.equal(out.error, undefined);
    assert.equal(out.status, 73);
    assert.match(out.stdout, /GENERIC_DISPATCH_REACHED/);
    assert.doesNotMatch(out.stderr, /Retained Mac Hub state detected/);
    assert.doesNotMatch(out.stdout, /delegating/);
    assert.deepEqual(snapshot(), before);
  });
}

test("retained Mac help remains read-only with real arguments", t => {
  const { root, entry } = fixture(t);
  const snapshot = addRetainedState(root, ".env.offline", "file"), before = snapshot();
  const out = execFileSync("bash", [entry, "--help"],
    { encoding: "utf8", env: macEnvironment(root), timeout: 5000 });
  assert.match(out, /--repair/);
  assert.doesNotMatch(out, /delegating/);
  assert.deepEqual(snapshot(), before);
});

test("retained Linux checkout retains generic dispatch rather than the Mac refusal", t => {
  const { root, entry } = dispatchFixture(t);
  const snapshot = addRetainedState(root, ".env.offline", "file"), before = snapshot();
  const out = spawnSync("bash", [entry],
    { encoding: "utf8", env: hostEnvironment(root, "Linux"), timeout: 5000 });
  assert.equal(out.error, undefined);
  assert.equal(out.status, 73);
  assert.match(out.stdout, /GENERIC_DISPATCH_REACHED/);
  assert.doesNotMatch(out.stderr, /Retained Mac Hub state detected/);
  assert.deepEqual(snapshot(), before);
});

for (const selector of ["--full-hub", "--full-platforms"]) {
  for (const suffix of [[], ["--help"]]) {
    test(`retained Mac permits explicit delegation ${selector} ${suffix.join(" ")} without inferring freshness`, t => {
      const { root, entry } = dispatchFixture(t);
      const snapshot = addRetainedState(root, ".env.offline", "file"), before = snapshot();
      const out = execFileSync("bash", [entry, selector, ...suffix],
        { encoding: "utf8", env: macEnvironment(root), timeout: 5000 });
      assert.deepEqual(out.trim().split("\n").slice(1), ["--full-platforms", ...suffix]);
      assert.doesNotMatch(out, /GENERIC_DISPATCH_REACHED/);
      assert.deepEqual(snapshot(), before);
    });
  }
}

test("full-Hub selector delegates once and preserves Mac options", t => {
  const { entry } = fixture(t);
  const out = execFileSync("bash", [entry, "--full-hub", "--port", "18080", "--strict-offline"], { encoding: "utf8" });
  assert.deepEqual(out.trim().split("\n").slice(1),
    ["--full-platforms", "--port", "18080", "--strict-offline"]);
});

test("full-platforms alias delegates without duplicate flags", t => {
  const { entry } = fixture(t);
  const out = execFileSync("bash", [entry, "--full-platforms", "--full-hub", "--help"], { encoding: "utf8" });
  assert.deepEqual(out.trim().split("\n").slice(1), ["--full-platforms", "--help"]);
});

test("missing maintained installer fails without falling back to generic setup", t => {
  const { entry } = fixture(t, false);
  const out = spawnSync("bash", [entry, "--full-hub"], { encoding: "utf8" });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /complete source checkout/);
  assert.doesNotMatch(out.stdout, /Installing|PostgreSQL|Ollama/);
});

test("generic help remains non-mutating and documents the explicit selector", t => {
  const { entry } = fixture(t, false);
  const out = execFileSync("bash", [entry, "--help"], { encoding: "utf8" });
  assert.match(out, /--full-hub/);
  assert.doesNotMatch(out, /delegating/);
});

test("standalone Mac installer rejects incomplete source before host setup", t => {
  const { scripts } = fixture(t, false);
  const entry = join(scripts, "install-mac-hub.sh");
  copyFileSync(macInstaller, entry);
  const out = spawnSync("bash", [entry, "--full-platforms"], { encoding: "utf8" });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /incomplete Mac Hub source checkout/);
  assert.doesNotMatch(out.stdout, /Installing|PostgreSQL|Ollama/);
});
test("verified source candidates use source compilation without weakening release-media gates", () => {
  const guard = macSource.indexOf('SOURCE_CANDIDATE_BUILD=0');
  assert.ok(guard > 0);
  assert.ok(macSource.indexOf("verify-source.mjs", guard) < macSource.indexOf('step "1.'));
  assert.ok(macSource.includes('if [ "$SOURCE_CANDIDATE_BUILD" = 1 ]; then\n  pnpm run build:sovereign-source'));
  assert.ok(macSource.includes("pnpm run build:sovereign-release"));
  assert.ok(macSource.includes("export NPM_CONFIG_IGNORE_PNPMFILE=true"));
});

for (const configured of [false, true]) {
  test(`Mac refresh ${configured ? "preserves configured field URLs" : "backfills missing field URLs"}`, t => {
    const { root } = fixture(t);
    const envFile = join(root, "fixture.env");
    const original = configured
      ? "NUCLEUS_ENCODER_URL=http://127.0.0.1:9230\nNUCLEUS_DECODER_URL=http://127.0.0.1:9231\n"
      : "";
    writeFileSync(envFile, original);
    const snippet = macSource.match(/  if ! grep -q '\^NUCLEUS_ENCODER_URL=\.'[^\n]*\n[\s\S]*?\n  fi\n  if ! grep -q '\^NUCLEUS_DECODER_URL=\.'[^\n]*\n[\s\S]*?\n  fi/)?.[0];
    assert.ok(snippet, "field URL backfill guard missing");
    execFileSync("bash", ["-c", `set_env_var() { printf '%s=%s\\n' "$1" "$2" >> "$ENV_FILE"; }\n${snippet}`],
      { env: { ENV_FILE: envFile, NUCLEUS_ENCODER_PORT: "8340", NUCLEUS_DECODER_PORT: "8341" } });
    assert.equal(readFileSync(envFile, "utf8"), configured ? original
      : "NUCLEUS_ENCODER_URL=http://localhost:8340\nNUCLEUS_DECODER_URL=http://localhost:8341\n");
  });
}

for (const [port, configured, expected] of [
  ["7341", "", "http://127.0.0.1:7341/decode"],
  ["8351", "", "http://127.0.0.1:8351/decode"],
  ["8351", "http://127.0.0.1:9654/decode", "http://127.0.0.1:9654/decode"],
]) {
  test(`decoder forwarding resolves actual port and preserves configuration (${expected})`, () => {
    const assignment = startup.match(/^_NUCLEUS_DECODER_ENDPOINT="[^"\n]+"$/m)?.[0];
    assert.ok(assignment);
    const endpoint = execFileSync("bash", ["-c", `${assignment}; printf '%s' "$_NUCLEUS_DECODER_ENDPOINT"`],
      { encoding: "utf8", env: { NUCLEUS_DECODER_PORT: port, DECODER_ENDPOINT_URL: configured } });
    assert.equal(endpoint, expected);
    const encoder = startup.slice(startup.indexOf("_nucleus_role_env encoder"), startup.indexOf("ENCODER_PID=$!"));
    assert.ok(encoder.includes('DECODER_ENDPOINT_URL="$_NUCLEUS_DECODER_ENDPOINT"'));
    assert.ok(!startup.includes("-> Nucleus field servers ready"));
  });
}
