import assert from "node:assert/strict";
import { test } from "node:test";
import { validateApprovedCommand } from "./pi-command-approval-guard.mjs";

const now = Date.parse("2026-10-04T12:00:00Z");
const command = () => ({
  version: "gp.pi-command.v1",
  commandId: "c1c11c11-1234-1234-1234-123456789abc",
  nodeId: "pi2-pentesting", sequence: 1, operation: "agent.restart",
  parameters: { service: "spiderclaw" },
  issuedAt: new Date(now - 1000).toISOString(),
  expiresAt: new Date(now + 60_000).toISOString(),
  approvalReference: `GP-PI-APR-${"A".repeat(64)}`, proposalHash: null,
});
const deny = (patch, node = "pi2-pentesting") =>
  assert.throws(() => validateApprovedCommand({ ...command(), ...patch }, node, now));
test("bounded target-bound approved operation passes local validation", () =>
  assert.equal(validateApprovedCommand(command(), "pi2-pentesting", now), true));
test("missing, arbitrary and wrong-type approval references are denied", () => {
  for (const approvalReference of [undefined, null, "", true, "operator-approved"])
    deny({ approvalReference });
});
test("cross-device command is denied", () => deny({}, "pi1-sovereign"));
test("unsafe command IDs never become journal paths", () => {
  for (const commandId of ["../../config", "/tmp/target", null]) deny({ commandId });
});
test("invalid sequence is denied", () => {
  for (const sequence of [0, -1, 1.5, "1", Number.MAX_SAFE_INTEGER + 1]) deny({ sequence });
});
test("expiry, future issue and invalid date are denied", () => {
  deny({ expiresAt: new Date(now).toISOString() });
  deny({ issuedAt: new Date(now + 1000).toISOString() });
  deny({ expiresAt: "not-a-date" });
  deny({ expiresAt: new Date(now + 7200_000).toISOString() });
});
test("arbitrary services, shell operations and extra parameters are denied", () => {
  deny({ parameters: { service: "sshd" } });
  deny({ operation: "shell.run", parameters: { command: "true" } });
  deny({ parameters: { service: "spiderclaw", command: "true" } });
  deny({ operation: "firewall.disable", parameters: {} });
});
test("read-only command still requires an explicit approval binding", () => {
  const c = { ...command(), operation: "status.collect", parameters: {} };
  assert.equal(validateApprovedCommand(c, c.nodeId, now), true);
  assert.throws(() => validateApprovedCommand({ ...c, approvalReference: "" }, c.nodeId, now));
});
test("manifest traversal and unexpected envelope fields are denied", () => {
  deny({ operation: "package.verify", parameters: { manifestPath: "/opt/guardian-posse/../../etc/passwd" } });
  deny({ automaticApproval: true });
});
test("expired retained work may be classified but never authorized for an effect", () => {
  const expired = { ...command(), expiresAt: new Date(now - 500).toISOString() };
  assert.equal(validateApprovedCommand(expired, expired.nodeId, now, { retained: true }), true);
  assert.throws(() => validateApprovedCommand(expired, expired.nodeId, now));
});