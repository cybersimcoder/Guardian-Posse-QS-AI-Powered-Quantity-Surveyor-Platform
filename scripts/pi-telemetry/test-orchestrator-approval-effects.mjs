import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const credential = "local-fixture-credential-not-a-real-device-key";

function fixture(patch = {}, badSignature = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-approved-effect-"));
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  const command = {
    approvalReference: `GP-PI-APR-${"A".repeat(64)}`,
    commandId: "c1c11c11-1234-1234-1234-123456789abc",
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
    issuedAt: new Date(Date.now() - 1000).toISOString(),
    nodeId: "pi2-pentesting", operation: "agent.restart",
    parameters: { service: "spiderclaw" }, proposalHash: null,
    sequence: 1, version: "gp.pi-command.v1", ...patch,
  };
  // Match the protocol's canonical sorted keys; only this dummy credential is used.
  const canonical = JSON.stringify(Object.fromEntries(Object.entries(command).sort(([a], [b]) => a.localeCompare(b))));
  const signature = badSignature ? "invalid" :
    crypto.createHmac("sha256", credential).update(canonical).digest("base64url");
  fs.writeFileSync(path.join(root, "command.json"), JSON.stringify({ command, signature, leaseToken: "fixture-lease" }));
  fs.writeFileSync(path.join(root, "config"), [
    "HUB_URL=http://local.fixture.invalid", "NODE_ID=pi2-pentesting",
    `NODE_CREDENTIAL=${credential}`, `STATE_DIR=${root}/state`, "POLL_SECONDS=0",
  ].join("\n"), { mode: 0o600 });
  const scripts = {
    curl: `#!/usr/bin/env bash
set -eu
case "\${*: -1}" in
  */heartbeat) echo '{"ok":true}';;
  */commands/pull) cat "$FIXTURE_ROOT/command.json";;
  */commands/ack) echo ack >> "$FIXTURE_ROOT/accepted"; echo '{"ok":true}';;
  *) exit 1;;
esac
`,
    sleep: `#!/usr/bin/env bash
if [[ -f "$FIXTURE_ROOT/iteration" ]]; then exit 1; fi
touch "$FIXTURE_ROOT/iteration"
`,
    systemctl: `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FIXTURE_ROOT/effects"
`,
  };
  for (const [name, source] of Object.entries(scripts))
    fs.writeFileSync(path.join(bin, name), source, { mode: 0o755 });
  const result = spawnSync("bash", [path.join(directory, "gp-orchestrator-agent.sh")], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`,
      FIXTURE_ROOT: root, GP_ORCHESTRATOR_CONFIG: path.join(root, "config"),
      GP_COMMAND_GUARD: path.join(directory, "pi-command-approval-guard.mjs") },
    encoding: "utf8", timeout: 10_000,
  });
  return { root, result, command, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test("signed command with an approval binding executes only after Hub acceptance", t => {
  const f = fixture();
  t.after(f.cleanup);
  assert.equal(f.result.status, 0, f.result.stderr);
  assert.ok(fs.existsSync(path.join(f.root, "accepted")));
  assert.equal(fs.readFileSync(path.join(f.root, "effects"), "utf8").trim(), "restart spiderclaw");
  const receipt = JSON.parse(fs.readFileSync(path.join(f.root, "state/outbox", f.command.commandId + ".json")));
  assert.equal(receipt.status, "succeeded");
});

for (const [name, patch, badSignature] of [
  ["missing approval", { approvalReference: "" }, false],
  ["wrong device", { nodeId: "pi1-sovereign" }, false],
  ["expired approval", { expiresAt: new Date(Date.now() - 500).toISOString() }, false],
  ["unapproved service", { parameters: { service: "sshd" } }, false],
  ["invalid signature", {}, true],
]) test(`${name} produces no service change`, t => {
  const f = fixture(patch, badSignature);
  t.after(f.cleanup);
  assert.equal(f.result.status, 0, f.result.stderr);
  assert.equal(fs.existsSync(path.join(f.root, "effects")), false);
  assert.equal(fs.existsSync(path.join(f.root, "accepted")), false);
});