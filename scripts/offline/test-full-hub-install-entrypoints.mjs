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
