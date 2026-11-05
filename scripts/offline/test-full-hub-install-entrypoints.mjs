import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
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

function macEnvironment(root) {
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "uname"), "#!/bin/sh\nprintf 'Darwin\\n'\n", { mode: 0o755 });
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
}
test("plain install on a fresh Mac selects every Hub platform with no special flag", t => {
  const { root, entry } = fixture(t);
  const out = execFileSync("bash", [entry, "--port", "18080", "--strict-offline"],
    { encoding: "utf8", env: macEnvironment(root) });
  assert.deepEqual(out.trim().split("\n").slice(1),
    ["--full-platforms", "--port", "18080", "--strict-offline"]);
});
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
test("retained Hub state is never inferred to be a fresh Mac installation", t => {
  for (const state of [".env.offline", "hub-info.env", ".guardian-posse", ".nucleus", ".spiderclaw"]) {
    const { root, entry } = fixture(t);
    writeFileSync(join(root, state), "retained fixture");
    const out = spawnSync("bash", [entry],
      { encoding: "utf8", env: macEnvironment(root) });
    assert.equal(out.status, 1);
    assert.match(out.stderr, /Retained Mac Hub state detected/);
    assert.match(out.stderr, /will not fall back to generic installation/);
    assert.match(out.stderr, /approved --full-hub migration/);
    assert.doesNotMatch(out.stdout, /delegating/);
    assert.doesNotMatch(out.stdout, /Installing|PostgreSQL|Ollama/);
    assert.equal(readFileSync(join(root, state), "utf8"), "retained fixture");
  }
});

test("retained Mac state preserves explicit generic repair dispatch", t => {
  const { root, entry } = fixture(t);
  writeFileSync(join(root, ".env.offline"), "retained fixture");
  // Invalid arguments stop before repair or host commands; only dispatch is exercised.
  const out = spawnSync("bash", [entry, "--repair", "--invalid-test-option"],
    { encoding: "utf8", env: macEnvironment(root) });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /unknown option/);
  assert.doesNotMatch(out.stderr, /Retained Mac Hub state detected/);
  assert.doesNotMatch(out.stdout, /delegating/);
  assert.equal(readFileSync(join(root, ".env.offline"), "utf8"), "retained fixture");
});

test("retained Mac state permits the explicit full-Hub selector without inferring freshness", t => {
  const { root, entry } = fixture(t);
  writeFileSync(join(root, ".env.offline"), "retained fixture");
  const out = execFileSync("bash", [entry, "--full-hub", "--help"],
    { encoding: "utf8", env: macEnvironment(root) });
  assert.deepEqual(out.trim().split("\n").slice(1), ["--full-platforms", "--help"]);
  assert.equal(readFileSync(join(root, ".env.offline"), "utf8"), "retained fixture");
});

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
