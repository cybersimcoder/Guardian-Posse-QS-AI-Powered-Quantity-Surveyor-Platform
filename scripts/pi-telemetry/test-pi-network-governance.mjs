import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pi-network-governance-"));
process.env.NODE_ENV = "test";
process.env.PI_FLEET_ROOT = path.join(directory, "state");
process.env.PI_FLEET_CONFIG = path.join(directory, "agent.json");
const agent = await import("./pi-fleet-agent.mjs");
agent.enableTestOwnerOverride();

test("passive address observations are immediate, change-only, and do not authorize actions", () => {
  const empty = agent.networkSnapshot({}, {});
  const assigned = agent.networkSnapshot({ eth0: [{
    internal: false, family: "IPv4", address: "192.168.1.22", cidr: "192.168.1.22/24",
  }] }, {});
  assert.equal(empty.status, "no_address");
  assert.equal(assigned.status, "address_assigned");
  assert.ok(!JSON.stringify(assigned).includes("192.168"));
  let current = empty;
  const events = [];
  const observe = agent.createNetworkObserver({
    snapshot: () => current, record: (kind, snapshot) => events.push({ kind, snapshot }),
  });
  observe(); observe();
  current = assigned;
  observe(); observe();
  current = empty;
  observe();
  assert.deepEqual(events.map(event => event.kind), [
    "agent_started", "network_address_acquired", "network_address_lost",
  ]);
  assert.equal(agent.NETWORK_OBSERVATION_INTERVAL_MS, 2000);
});

test("evidence failure is explicit, boundedly logged, retryable, and cannot invent success", () => {
  let fail = true;
  const logs = [], kinds = [];
  const observe = agent.createNetworkObserver({
    snapshot: () => agent.networkSnapshot({}, {}),
    record: kind => { if (fail) throw new Error("disk full"); kinds.push(kind); },
    log: line => logs.push(line),
  });
  observe(); observe();
  assert.equal(logs.length, 1);
  fail = false;
  observe();
  assert.deepEqual(kinds, ["agent_started"]);
});

test("signed local evidence persists, excludes raw addresses, rejects tampering and bounds retention", () => {
  try {
    fs.writeFileSync(process.env.PI_FLEET_CONFIG, JSON.stringify({
      apiBaseUrl: "https://hub.example", nodeId: "pi1-sovereign",
      keyId: "existing-key", enrolled: true, role: "sovereign", label: "Pi 1",
    }), { mode: 0o600 });
    agent.prepareIdentity();
    const snapshot = agent.networkSnapshot({}, {});
    agent.recordNetworkObservation("agent_started", snapshot);
    let status = agent.networkEvidenceStatus();
    assert.equal(status.latestLocallyVerified, true);
    assert.equal(status.activeActionsAuthorized, false);
    assert.equal(status.hubAdmission, "not_established");
    const evidenceDir = path.join(process.env.PI_FLEET_ROOT, "network-governance");
    const file = path.join(evidenceDir, fs.readdirSync(evidenceDir)[0]);
    const original = fs.readFileSync(file, "utf8");
    const altered = JSON.parse(original);
    altered.activeActionsAuthorized = true;
    fs.writeFileSync(file, JSON.stringify(altered));
    assert.throws(() => agent.networkEvidenceStatus(), /signature_invalid/);
    fs.writeFileSync(file, original);
    for (let i = 1; i < agent.MAX_NETWORK_EVENTS; i++) {
      fs.writeFileSync(path.join(evidenceDir, `reserved-${i}`), "", { mode: 0o600 });
    }
    assert.throws(() => agent.recordNetworkObservation("agent_started", snapshot), /capacity/);
    assert.equal(fs.readFileSync(file, "utf8"), original);
    const keyFile = path.join(process.env.PI_FLEET_ROOT, "identity-ed25519.pem");
    const key = fs.readFileSync(keyFile, "utf8");
    assert.equal(crypto.createPrivateKey(key).asymmetricKeyType, "ed25519");
    fs.unlinkSync(keyFile);
    assert.throws(() => agent.recordNetworkObservation("agent_started", snapshot));
    assert.equal(fs.existsSync(keyFile), false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("kernel link-up is observable before DHCP and stale addresses do not imply link-up", () => {
  const down = agent.networkSnapshot({}, { eth0: "down" });
  const up = agent.networkSnapshot({}, { eth0: "up" });
  const stale = agent.networkSnapshot({ eth0: [{
    internal: false, family: "IPv4", address: "192.168.1.22", cidr: "192.168.1.22/24",
  }] }, { eth0: "down" });
  assert.equal(up.status, "link_up_address_pending");
  assert.equal(stale.status, "no_active_link");
  let current = down;
  const kinds = [];
  const observe = agent.createNetworkObserver({
    snapshot: () => current, record: kind => kinds.push(kind),
  });
  observe(); current = up; observe(); current = down; observe();
  assert.deepEqual(kinds, ["agent_started", "network_link_acquired", "network_link_lost"]);
});
