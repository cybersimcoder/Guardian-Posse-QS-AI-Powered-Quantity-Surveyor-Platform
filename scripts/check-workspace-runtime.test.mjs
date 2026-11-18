import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const checker = fileURLToPath(new URL("./check-workspace-runtime.mjs", import.meta.url));
const run = (extra = {}) => spawnSync(process.execPath, [checker], {
  encoding: "utf8",
  env: { ...process.env, npm_node_execpath: process.execPath,
    npm_config_user_agent: "pnpm/10.26.1 node/test", ...extra },
});

test("accepts the supported lifecycle and child runtimes", () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.child.groupBy, "function");
  assert.equal(report.packageManager.groupBy, "function");
});

test("refuses to claim manager verification outside a lifecycle", () => {
  const result = run({ npm_node_execpath: "" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /through pnpm run check:runtime/);
});

test("rejects an unapproved package manager", () => {
  const result = run({ npm_config_user_agent: "pnpm/9.0.0 node/test" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /requires pnpm 10\.26\.1/);
});

test("rejects a stale manager interpreter even when the child is supported", () => {
  const directory = mkdtempSync(join(tmpdir(), "runtime-check-fixture-"));
  try {
    const fixture = join(directory, "reported-node20");
    // Synthetic interpreter report tests the guard, not runtime qualification.
    writeFileSync(fixture, '#!/bin/sh\nprintf \'%s\\n\' \'{"version":"20.20.0","executable":"synthetic-node20","groupBy":"undefined"}\'\n', { mode: 0o700 });
    const result = run({ npm_node_execpath: fixture });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /observed.*20\.20\.0/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
