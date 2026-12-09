import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Execute the actual installation gate in isolation; never run the host installer.
const source = fs.readFileSync(new URL("./install.sh", import.meta.url), "utf8");
const start = source.indexOf('bold "7. Isabelle formal verification"');
const end = source.indexOf("\n# ---------------------------------------------------------------------------", start);
assert.ok(start > 0 && end > start);
const gate = source.slice(start, end);

function run({ executable = true, gateStatus = 0, smtStatus = 0, offline = false, required = true, lightFailure = false }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-required-isabelle-"));
  try {
    return spawnSync("bash", ["-c", `
      set -e
      REPO_ROOT="$1"
      WITH_ISABELLE="$2"
      STRICT_OFFLINE="$3"
      ISABELLE_BIN="${executable ? "/bin/true" : "/nonexistent/gp-isabelle-test"}"
      bold() { :; }
      info() { :; }
      warn() { echo "$*" >&2; }
      offline_missing() { echo "Offline assets missing" >&2; exit 1; }
      pnpm() {
        case "$*" in
          *proofs:kernel*) echo STRICT_KERNEL_INVOKED; return ${gateStatus} ;;
          *proofs:smt*) return ${lightFailure ? 1 : smtStatus} ;;
          *) echo "SOURCE_AUDIT_ARGS:$*"; return ${lightFailure ? 1 : 0} ;;
        esac
      }
      ${gate}
      echo INSTALLATION_CONTINUED
    `, "test", root, required ? "1" : "0", offline ? "1" : "0"], { encoding: "utf8" });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("required missing runtime stops installation without downgrading", () => {
  const result = run({ executable: false });
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /INSTALLATION_CONTINUED/);
});
test("required failing kernel gate stops installation", () => {
  const result = run({ gateStatus: 17 });
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /INSTALLATION_CONTINUED/);
});
test("required successful kernel gate allows the next installation step", () => {
  const result = run({});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /STRICT_KERNEL_INVOKED/);
  assert.match(result.stdout, /INSTALLATION_CONTINUED/);
});
test("strict offline can verify pre-staged assets without invoking a downloader", () => {
  const result = run({ offline: true });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /STRICT_KERNEL_INVOKED/);
});
test("optional source-only failure remains explicitly unverified, not kernel success", () => {
  const result = run({ required: false, lightFailure: true });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /readiness remains unverified/);
});
test("required SMT failure cannot be hidden by a successful kernel check", () => {
  const result = run({ smtStatus: 1 });
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /INSTALLATION_CONTINUED/);
});
test("optional installation explicitly selects the four-session source audit", () => {
  const result = run({ required: false });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /proofs:check --include-rtos-pcm --source-audit-only/);
  assert.doesNotMatch(result.stdout, /STRICT_KERNEL_INVOKED/);
});
