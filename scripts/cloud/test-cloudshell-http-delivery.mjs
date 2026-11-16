import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const script = path.resolve("scripts/cloud/qualify-cloudshell-http-delivery.mjs");
const sha = raw => createHash("sha256").update(raw).digest("hex");
const run = (...args) => spawnSync(process.execPath, [script, ...args], {
  encoding: "utf8", timeout: 15000,
});

test("requires a separately supplied exact release pin", () => {
  const result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Usage:/);
});

test("rejects an altered manifest before starting HTTP or Chromium", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-http-pin-test-"));
  try {
    fs.writeFileSync(path.join(directory, "release-manifest.json"), "{}\n");
    const result = run(directory, "0".repeat(64));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Release identity differs/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects an altered archive before extraction or browser execution", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-http-archive-test-"));
  try {
    const bytes = Buffer.from("altered payload");
    fs.writeFileSync(path.join(directory, "qs.tar.gz"), bytes);
    const raw = Buffer.from(JSON.stringify({
      components: [{
        directory: "artifacts/guardian-qs", basePath: "/", payload: "qs.tar.gz",
      }],
      files: [{ path: "qs.tar.gz", size: bytes.length, sha256: "0".repeat(64) }],
    }));
    fs.writeFileSync(path.join(directory, "release-manifest.json"), raw);
    const result = run(directory, sha(raw));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Digest differs: qs.tar.gz/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("the harness keeps JavaScript on real HTTP and labels local-only evidence", () => {
  const source = fs.readFileSync(script, "utf8");
  assert.ok(source.includes("route.continue()"));
  assert.ok(!source.includes("route.fulfill("));
  assert.ok(source.includes('assert.equal(browserBytes.sha256, sha(main)'));
  assert.ok(source.includes("liveVmAcceptance: false"));
  assert.ok(source.includes("liveDataTransferred: false"));
  execFileSync(process.execPath, ["--check", script]);
});
