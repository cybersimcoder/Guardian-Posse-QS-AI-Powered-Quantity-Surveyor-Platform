import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const checker = fileURLToPath(new URL("./check-formal-proofs.ts", import.meta.url));
const tsxLoader = import.meta.resolve("tsx");
function run(binary: string) {
  return spawnSync(process.execPath, ["--import", tsxLoader, checker], {
    encoding: "utf8", timeout: 30_000,
    env: { ...process.env, ISABELLE_BIN: binary, GP_PROOFS_PCM_RTOS: "1", PROOFS_ALLOW_MISSING_ISABELLE: "1" },
  });
}
test("strict gate cannot downgrade a missing runtime using the source-only escape hatch", () => {
  const result = run("/nonexistent/gp-isabelle-kernel-test");
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stdout, /PASSED/);
});
test("strict kernel mode cannot be bypassed with the explicit source-audit flag", () => {
  const result = spawnSync(process.execPath, ["--import", tsxLoader, checker, "--source-audit-only"], {
    encoding: "utf8", timeout: 30_000,
    env: { ...process.env, ISABELLE_BIN: "/nonexistent/gp-isabelle-kernel-test",
      GP_PROOFS_PCM_RTOS: "1", PROOFS_ALLOW_MISSING_ISABELLE: "1" },
  });
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stdout, /PASSED/);
});
test("downloaded runner retains its explicit four-session source-audit interface", () => {
  const result = spawnSync(process.execPath, ["--import", tsxLoader, checker,
    "--include-rtos-pcm", "--source-audit-only"], {
    encoding: "utf8", timeout: 30_000,
    env: { ...process.env, ISABELLE_BIN: "/nonexistent/gp-isabelle-audit-test",
      GP_PROOFS_PCM_RTOS: "0", PROOFS_ALLOW_MISSING_ISABELLE: "0" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /explicit source-audit-only mode; no Isabelle invocation/);
  assert.match(result.stdout, /PASSED \(source-audit only\)/);
  assert.match(result.stdout, /GPRTOS_Properties/);
  assert.doesNotMatch(result.stdout, /built clean/);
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
test("explicit audit does not invoke even an available Isabelle executable", () => {
  const root = mkdtempSync(join(tmpdir(), "gp-isabelle-audit-"));
  try {
    const marker = join(root, "invoked");
    const binary = join(root, "mock-isabelle");
    writeFileSync(binary, '#!/bin/sh\ntouch "$AUDIT_MARKER"\necho Isabelle2024\n', { mode: 0o755 });
    const result = spawnSync(process.execPath, ["--import", tsxLoader, checker,
      "--include-rtos-pcm", "--source-audit-only"], {
      encoding: "utf8", timeout: 30_000,
      env: { ...process.env, ISABELLE_BIN: binary, AUDIT_MARKER: marker,
        GP_PROOFS_PCM_RTOS: "0", PROOFS_ALLOW_MISSING_ISABELLE: "0" },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /PASSED \(source-audit only\)/);
    assert.equal(existsSync(marker), false, "source audit must not probe or build with Isabelle");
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
