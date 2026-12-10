import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";

const script = new URL("./provision-pilot-foundation.sh", import.meta.url).pathname;
const image = "https://www.googleapis.com/compute/v1/projects/debian-cloud/global/images/debian-12-test";

function fixture(scenario = "") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-cloud-provision-"));
  const log = path.join(dir, "calls");
  fs.writeFileSync(path.join(dir, "gcloud"), `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >> "$CALL_LOG"
case "$*" in
  "billing projects describe "*) echo '{"projectId":"creatorvault-467515","billingEnabled":true}';;
  "compute regions describe "*) echo '{"status":"UP","quotas":[{"metric":"E2_CPUS","limit":24,"usage":0},{"metric":"DISKS_TOTAL_GB","limit":4096,"usage":0}]}';;
  "compute machine-types describe "*) echo '{"guestCpus":2,"memoryMb":8192}';;
  "compute networks subnets list "*)
    if [[ "$SCENARIO" == overlap ]]; then echo '[{"name":"other","ipCidrRange":"10.90.0.0/16"}]'; else echo '[]'; fi;;
  "compute instances list "*)
    if [[ "$SCENARIO" == collision ]]; then echo 'gp-cloud-pilot-1'; fi;;
  "compute disks list "*)
    if [[ "$SCENARIO" == denied ]]; then echo 'PERMISSION_DENIED' >&2; exit 1; fi;;
  "compute images describe-from-family "*) echo '${image}';;
  "compute networks create "*)
    if [[ "$SCENARIO" == partial ]]; then exit 1; fi;;
  "compute instances describe "*) echo '{"status":"RUNNING","networkInterfaces":[{}],"shieldedInstanceConfig":{"enableSecureBoot":true}}';;
esac
`, { mode: 0o700 });
  return {
    run: (args = ["--apply"]) => execFileSync("bash", [script, ...args], {
      encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, CALL_LOG: log,
        SCENARIO: scenario },
    }),
    calls: () => fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "",
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test("requires explicit apply and performs no cloud calls otherwise", () => {
  const f = fixture();
  try {
    assert.throws(() => f.run([]));
    assert.equal(f.calls(), "");
  } finally { f.cleanup(); }
});

for (const scenario of ["collision", "overlap", "denied"]) {
  test(`stops before mutations on ${scenario}`, () => {
    const f = fixture(scenario);
    try {
      assert.throws(() => f.run());
      assert.doesNotMatch(f.calls(), / create | delete | update |set-iam/);
    } finally { f.cleanup(); }
  });
}

test("creates only scoped private foundation, without secrets or IAM grants", () => {
  const f = fixture();
  try {
    assert.match(f.run(), /FOUNDATION_CREATED: no application installed/);
    const calls = f.calls();
    assert.match(calls, /--no-address --no-service-account --no-scopes/);
    assert.match(calls, /--source-ranges=35\.235\.240\.0\/20/);
    assert.match(calls, /--image=https:\/\/www\.googleapis\.com\/compute\/v1\/projects\/debian-cloud\/global\/images\/debian-12-test/);
    assert.match(calls, /size=50GB,type=pd-balanced,auto-delete=no/);
    assert.doesNotMatch(calls, /cpwe-ai-pcaas|set-iam|add-iam| delete | update |startup-script|secrets |asymmetric-sign/);
    assert.equal(calls.split("\n").filter(c => c.startsWith("compute instances create ")).length, 1);
    for (const call of calls.trim().split("\n")) {
      assert.match(call, /(?:--project=(?:creatorvault-467515|debian-cloud)|^billing projects describe creatorvault-467515 )/);
    }
  } finally { f.cleanup(); }
});

test("partial failure stops without automatic rollback or continued creation", () => {
  const f = fixture("partial");
  try {
    assert.throws(() => f.run(), error => {
      assert.match(error.stderr.toString(), /may remain billable/);
      return true;
    });
    assert.doesNotMatch(f.calls(), /compute instances create| delete /);
  } finally { f.cleanup(); }
});
