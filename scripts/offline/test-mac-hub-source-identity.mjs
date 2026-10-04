import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import { captureSourceIdentity } from "./capture-mac-hub-source-identity.mjs";

test("a non-Git package retains observed source hashes without inventing a commit", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hub-source-"));
  try {
    fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
    fs.writeFileSync(path.join(root, "scripts/offline/install-mac-hub.sh"), "fixture bytes");
    fs.writeFileSync(path.join(root, ".env.offline"), "SECRET_FIXTURE=never-share-this");
    const report = captureSourceIdentity({ root });
    assert.equal(report.sourceCommit, null);
    assert.match(report.files[0].sha256, /^[a-f0-9]{64}$/);
    assert.equal(report.localChanges, "NOT_INSPECTED");
    assert.equal(report.productionReady, false);
    assert.ok(!JSON.stringify(report).includes("never-share-this"));
    assert.ok(!JSON.stringify(report).includes(root));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("Git metadata cannot become clean-source or running-runtime acceptance", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hub-source-"));
  const commands = [];
  try {
    const report = captureSourceIdentity({ root, run: (cmd, args, opts) => {
      commands.push(args);
      assert.equal(cmd, "git");
      assert.equal(opts.env.GIT_OPTIONAL_LOCKS, "0");
      assert.equal(opts.env.GIT_NO_REPLACE_OBJECTS, "1");
      return { status: 0, stdout: args.includes("--show-toplevel") ? root : "a".repeat(40) };
    }, platform: "linux" });
    assert.equal(report.sourceCommit, "a".repeat(40));
    assert.equal(report.runtimeSourceBinding, "UNVERIFIED");
    assert.equal(report.sourceState, "COMMIT_OBSERVED_NOT_CLEAN_VERIFIED");
    assert.ok(commands.every(a => !a.some(v => ["status", "diff", "fetch", "pull", "push", "reset"].includes(v))));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("unavailable Apple developer tools cannot trigger a Git installation prompt", () => {
  let calls = 0;
  const report = captureSourceIdentity({ platform: "darwin", run: (cmd) => {
    calls++; assert.equal(cmd, "/usr/bin/xcode-select"); return { status: 1 };
  } });
  assert.equal(calls, 1);
  assert.equal(report.sourceCommit, null);
});
test("source symlinks and enclosing repositories remain unverified", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hub-source-"));
  try {
    fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
    fs.symlinkSync("/etc/hosts", path.join(root, "scripts/offline/install-mac-hub.sh"));
    const report = captureSourceIdentity({ root, platform: "linux",
      run: () => ({ status: 0, stdout: path.dirname(root) }) });
    assert.equal(report.gitRootVerified, false);
    assert.equal(report.files[0].sha256, null);
    assert.equal(report.files[0].status, "NOT_CAPTURED");
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});