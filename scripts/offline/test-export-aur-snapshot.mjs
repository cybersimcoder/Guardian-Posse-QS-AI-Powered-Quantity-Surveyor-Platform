import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { assertLocalDatabase, exportAurSnapshot } from "./export-aur-snapshot.mjs";
const env = { GP_AUTH_MODE: "local", DATABASE_URL: "postgresql://synthetic:synthetic@127.0.0.1/fixture" };
const bundle = () => ({ schema: "gp.aur.verification-bundle.v1", snapshotDigest: "a".repeat(64),
  capture: { complete: true, totalCount: 0 }, receipts: [], events: [] });
test("local socket and bounded port overrides cannot redirect to a remote host", () => {
  assert.doesNotThrow(() => assertLocalDatabase("postgresql://postgres@localhost/fixture?host=/tmp/private_socket&port=55432"));
  for (const query of ["host=remote.invalid", "host=/tmp,remote.invalid", "port=0", "port=70000", "hostaddr=203.0.113.1"]) {
    assert.throws(() => assertLocalDatabase(`postgresql://postgres@localhost/fixture?${query}`), /LOCAL_DATABASE_REQUIRED/);
  }
});
test("writes one complete private snapshot without claiming alpha readiness", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-alpha-export-"));
  try {
    const file = path.join(dir, "bundle.json");
    const result = await exportAurSnapshot(file, async () => bundle(), env);
    assert.equal(result.alphaReady, false); assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    await assert.rejects(exportAurSnapshot(file, async () => bundle(), env), /OUTPUT_OCCUPIED/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test("remote database, non-local mode and partial capture fail before publication", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-alpha-refusal-"));
  try {
    const file = path.join(dir, "bundle.json");
    let called = false;
    await assert.rejects(exportAurSnapshot(file, async () => { called = true; return bundle(); },
      { ...env, DATABASE_URL: "postgresql://synthetic:synthetic@remote.invalid/fixture" }), /LOCAL_DATABASE_REQUIRED/);
    assert.equal(called, false);
    await assert.rejects(exportAurSnapshot(file, async () => bundle(), { ...env, GP_AUTH_MODE: "hosted" }), /LOCAL_HUB_REQUIRED/);
    await assert.rejects(exportAurSnapshot(file, async () => ({ ...bundle(), capture: { complete: false, totalCount: 0 } }), env), /COMPLETE_SNAPSHOT_REQUIRED/);
    assert.equal(fs.existsSync(file), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test("public output directories are refused without reading the database", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-alpha-output-"));
  try {
    fs.chmodSync(dir, 0o755);
    await assert.rejects(exportAurSnapshot(path.join(dir, "bundle.json"), async () => bundle(), env), /PRIVATE_OUTPUT_DIRECTORY_REQUIRED/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test("a symlinked exporter refuses unapproved invocation instead of silently succeeding", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-alpha-export-link-"));
  try {
    const link = path.join(dir, "export.mjs");
    fs.symlinkSync(new URL("./export-aur-snapshot.mjs", import.meta.url), link);
    const result = spawnSync(process.execPath, [link], { env: {}, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /AUR export refused or incomplete/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
