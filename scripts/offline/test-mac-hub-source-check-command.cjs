"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { build, renderInstructions } = require("./build-mac-hub-source-check-command.cjs");

const run = (script, home) => spawnSync(process.execPath, ["-"], {
  input: script, encoding: "utf8", timeout: 10000,
  env: { ...process.env, HOME: home },
});
test("delivery embeds the exact existing collector and rejects substituted bytes", () => {
  const { script, digest } = build();
  const source = fs.readFileSync(path.join(__dirname, "capture-mac-hub-source-identity.mjs"));
  assert.equal(digest, crypto.createHash("sha256").update(source).digest("hex"));
  const pattern = /const packed = \[[\s\S]*?\]\.join\(''\);/;
  const block = script.match(pattern)[0];
  const packed = [...block.matchAll(/'([A-Za-z0-9+/=]+)'/g)].map(m => m[1]).join("");
  assert.deepEqual(zlib.gunzipSync(Buffer.from(packed, "base64")), source);
  const replacement = zlib.gzipSync(Buffer.from("throw Error('must never execute');")).toString("base64");
  const result = run(script.replace(pattern, `const packed = ['${replacement}'].join('');`), os.tmpdir());
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).status, "DELIVERY_INTEGRITY_FAILED");
  assert.equal(result.stderr, "");
});
test("standalone command works without any installed checker and preserves local files", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hub-standalone-"));
  try {
    const root = path.join(home, "GuardianPosseHub");
    fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
    const file = path.join(root, "scripts/offline/install-mac-hub.sh");
    fs.writeFileSync(file, "synthetic existing installer bytes");
    fs.writeFileSync(path.join(root, ".env.offline"), "SECRET_FIXTURE_DO_NOT_SHARE");
    const result = run(build().script, home);
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.authority, "OBSERVATION_ONLY");
    assert.equal(report.productionReady, false);
    assert.equal(report.runtimeSourceBinding, "UNVERIFIED");
    assert.equal(report.files[0].status, "BYTES_OBSERVED");
    assert.equal(report.files[0].sha256, crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"));
    assert.ok(!result.stdout.includes(home));
    assert.ok(!result.stdout.includes("SECRET_FIXTURE_DO_NOT_SHARE"));
    assert.equal(fs.readFileSync(file, "utf8"), "synthetic existing installer bytes");
    assert.equal(fs.readFileSync(path.join(root, ".env.offline"), "utf8"), "SECRET_FIXTURE_DO_NOT_SHARE");
    assert.deepEqual(fs.readdirSync(root).sort(), [".env.offline", "scripts"]);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
test("missing target stops with a sanitized failure instead of inspecting another folder", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hub-missing-"));
  try {
    const result = run(build().script, home);
    assert.equal(result.status, 1);
    assert.deepEqual(JSON.parse(result.stdout), { status: "HUB_SOURCE_CHECK_FAILED", productionReady: false });
    assert.equal(result.stderr, "");
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
test("copyable instructions disclose scope and exclude network execution", () => {
  const delivery = build();
  assert.match(delivery.command, /^node <<'GP_MAC_SOURCE_CHECK'\n/);
  assert.match(delivery.command, /\nGP_MAC_SOURCE_CHECK\n$/);
  assert.ok(!delivery.command.includes("curl"));
  assert.match(renderInstructions(delivery), /does not establish source cleanliness/);
  assert.match(renderInstructions(delivery), /readonly aria-label="Complete standalone/);
});
