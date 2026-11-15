import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";

const script = new URL("./pilot-cloudshell-inventory.sh", import.meta.url).pathname;

function fixture(services, fail = "") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-cloud-inventory-"));
  const log = path.join(dir, "calls");
  fs.writeFileSync(path.join(dir, "gcloud"), `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >> "$CALL_LOG"
if [[ -n "\${FAIL_COMMAND:-}" && "$*" == *"$FAIL_COMMAND"* ]]; then
  echo 'PERMISSION_DENIED' >&2
  exit 1
fi
if [[ "$1 $2" == "services list" ]]; then
  printf '%s\\n' "$TEST_SERVICES"
else
  printf '[]\\n'
fi
`, { mode: 0o700 });
  return {
    run: () => execFileSync("bash", [script], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, CALL_LOG: log,
        TEST_SERVICES: services, FAIL_COMMAND: fail },
      stdio: ["ignore", "pipe", "pipe"],
    }),
    calls: () => fs.readFileSync(log, "utf8"),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test("disabled APIs are not enabled or treated as empty inventories", () => {
  const f = fixture("cloudkms.googleapis.com");
  try {
    const output = f.run();
    assert.match(output, /COMPUTE_API_DISABLED/);
    assert.match(output, /BUILD_API_DISABLED/);
    assert.doesNotMatch(f.calls(), /compute |builds |(?:^| )enable(?: |$)|create|delete|set-iam/);
  } finally { f.cleanup(); }
});

test("enabled APIs use scoped metadata-only commands without truncation", () => {
  const f = fixture("compute.googleapis.com\ncloudbuild.googleapis.com");
  try {
    assert.match(f.run(), /READ_ONLY_CHECKS_FINISHED/);
    const calls = f.calls().trim().split("\n");
    for (const call of calls) {
      assert.match(call, /creatorvault-467515/);
      assert.doesNotMatch(call, /cpwe-ai-pcaas|--limit|create|delete|set-iam|enable /);
    }
    assert.match(f.calls(), /compute instances list/);
    assert.match(f.calls(), /--region=global/);
    assert.match(f.calls(), /--region=us-central1/);
    assert.doesNotMatch(f.calls(), /metadata|access-token|secrets|keys list/);
  } finally { f.cleanup(); }
});

test("a denied inventory fails explicitly rather than claiming completion", () => {
  const f = fixture("compute.googleapis.com", "compute instances list");
  try {
    assert.throws(() => f.run(), error => {
      assert.match(error.stderr.toString(), /PERMISSION_DENIED/);
      assert.doesNotMatch(error.stdout.toString(), /READ_ONLY_CHECKS_FINISHED/);
      return true;
    });
  } finally { f.cleanup(); }
});
