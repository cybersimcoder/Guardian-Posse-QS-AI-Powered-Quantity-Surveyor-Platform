import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const checker = fileURLToPath(new URL("./check-formal-proofs.ts", import.meta.url));
function run(binary: string) {
  return spawnSync(process.execPath, ["--import", "tsx", checker], {
    encoding: "utf8", timeout: 30_000,
    env: { ...process.env, ISABELLE_BIN: binary, GP_PROOFS_PCM_RTOS: "1", PROOFS_ALLOW_MISSING_ISABELLE: "1" },
  });
}
test("strict gate cannot downgrade a missing runtime using the source-only escape hatch", () => {
  const result = run("/nonexistent/gp-isabelle-kernel-test");
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stdout, /PASSED/);
});
test("strict gate rejects a different Isabelle version", () => {
  const root = mkdtempSync(join(tmpdir(), "gp-isabelle-version-"));
  try {
    const binary = join(root, "mock-isabelle");
    writeFileSync(binary, '#!/bin/sh\necho Isabelle2025\n', { mode: 0o755 });
    const result = run(binary);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /requires Isabelle2024/);
    assert.doesNotMatch(result.stdout, /PASSED/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test("strict gate propagates a kernel process failure", () => {
  const root = mkdtempSync(join(tmpdir(), "gp-isabelle-failure-"));
  try {
    const binary = join(root, "mock-isabelle");
    writeFileSync(binary, '#!/bin/sh\nif [ "$1" = version ]; then echo Isabelle2024; exit 0; fi\necho "TEST MOCK: deliberate kernel failure" >&2\nexit 9\n', { mode: 0o755 });
    const result = run(binary);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /TEST MOCK: deliberate kernel failure/);
    assert.doesNotMatch(result.stdout, /PASSED/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
