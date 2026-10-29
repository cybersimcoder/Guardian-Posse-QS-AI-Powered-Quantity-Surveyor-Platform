import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const temporary = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "pi-retention-")));
process.env.NODE_ENV = "test";
process.env.PI_FLEET_ROOT = path.join(temporary, "state");
process.env.PI_FLEET_CONFIG = path.join(temporary, "agent.json");
const agent = await import("./pi-fleet-agent.mjs");
agent.enableTestOwnerOverride();
fs.chmodSync(temporary, 0o700);
fs.writeFileSync(process.env.PI_FLEET_CONFIG, JSON.stringify({
  apiBaseUrl: "https://hub.example", nodeId: "pi1-sovereign",
  keyId: "retained-key", enrolled: true, role: "sovereign", label: "Pi 1",
}), { mode: 0o600 });
agent.prepareIdentity();
const evidence = path.join(process.env.PI_FLEET_ROOT, "network-governance");
const snapshot = agent.networkSnapshot({}, {});
after(() => fs.rmSync(temporary, { recursive: true, force: true }));

test("archive is non-destructive and pruning requires explicit confirmation", () => {
  agent.recordNetworkObservation("agent_started", snapshot);
  const archive = path.join(temporary, "first-archive");
  const result = agent.archiveNetworkEvidence(archive);
  assert.equal(result.archivedEvents, 1);
  assert.equal(result.liveEventsRemoved, 0);
  assert.equal(fs.readdirSync(evidence).length, 1);
  assert.throws(() => agent.archiveNetworkEvidence(archive), /already exists/);
  assert.throws(() => agent.pruneArchivedNetworkEvidence(archive), /confirm/);
  agent.recordNetworkObservation("network_observation_resumed", snapshot);
  assert.equal(agent.pruneArchivedNetworkEvidence(archive, "--confirm-archived").liveEventsRemoved, 1);
  assert.equal(fs.readdirSync(evidence).length, 1); // Never delete newer observations.
  assert.equal(agent.pruneArchivedNetworkEvidence(archive, "--confirm-archived").liveEventsRemoved, 0);
  assert.equal(fs.existsSync(path.join(archive, "manifest.json")), true);
});

test("tampered archive and changed live bytes cannot authorize deletion", () => {
  const archive = path.join(temporary, "second-archive");
  agent.archiveNetworkEvidence(archive);
  const name = fs.readdirSync(evidence)[0];
  const archivedFile = path.join(archive, name);
  const original = fs.readFileSync(archivedFile, "utf8");
  fs.writeFileSync(archivedFile, original.replace("passive-observation-only", "changed-policy"));
  assert.throws(() => agent.pruneArchivedNetworkEvidence(archive, "--confirm-archived"), /signature/);
  assert.equal(fs.readdirSync(evidence).length, 1);
  fs.writeFileSync(archivedFile, original);
  const liveFile = path.join(evidence, name);
  fs.writeFileSync(liveFile, `${original} `);
  assert.throws(() => agent.pruneArchivedNetworkEvidence(archive, "--confirm-archived"), /live evidence changed/);
  fs.writeFileSync(liveFile, original);
  const manifestFile = path.join(archive, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  manifest.entries[0].name = "../../identity-ed25519.pem";
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  assert.throws(() => agent.pruneArchivedNetworkEvidence(archive, "--confirm-archived"), /manifest invalid/);
  assert.equal(fs.readdirSync(evidence).length, 1);
});

test("archive parents must be private and canonical; live directories are never destinations", () => {
  assert.throws(() => agent.archiveNetworkEvidence(path.join(evidence, "archive")), /outside/);
  assert.throws(() => agent.archiveNetworkEvidence(path.join(process.env.PI_FLEET_ROOT, "..archive")), /outside/);
  const shared = path.join(temporary, "shared");
  fs.mkdirSync(shared, { mode: 0o755 });
  assert.throws(() => agent.archiveNetworkEvidence(path.join(shared, "archive")), /private/);
  const linked = path.join(temporary, "linked");
  fs.symlinkSync(temporary, linked);
  assert.throws(() => agent.archiveNetworkEvidence(path.join(linked, "archive")), /canonical/);
});

test("a full store can resume without deleting unarchived evidence or changing identity", () => {
  const key = fs.readFileSync(path.join(process.env.PI_FLEET_ROOT, "identity-ed25519.pem"), "utf8");
  while (fs.readdirSync(evidence).length < agent.MAX_NETWORK_EVENTS) {
    agent.recordNetworkObservation("agent_started", snapshot);
  }
  assert.equal(agent.networkEvidenceStatus().capacityReached, true);
  assert.throws(() => agent.recordNetworkObservation("agent_started", snapshot), /capacity/);
  const archive = path.join(temporary, "full-archive");
  assert.equal(agent.archiveNetworkEvidence(archive).archivedEvents, agent.MAX_NETWORK_EVENTS);
  assert.equal(agent.pruneArchivedNetworkEvidence(archive, "--confirm-archived").liveEventsRemoved, agent.MAX_NETWORK_EVENTS);
  agent.recordNetworkObservation("network_observation_resumed", snapshot);
  assert.equal(agent.networkEvidenceStatus().latestLocallyVerified, true);
  assert.equal(fs.readdirSync(archive).length, agent.MAX_NETWORK_EVENTS + 1);
  assert.equal(fs.readFileSync(path.join(process.env.PI_FLEET_ROOT, "identity-ed25519.pem"), "utf8"), key);
});

test("unrecognized files are visible and never reclaimed as signed evidence", () => {
  const retained = path.join(temporary, "retained-events");
  fs.renameSync(evidence, retained);
  fs.mkdirSync(evidence, { mode: 0o700 });
  try {
    for (let i = 0; i < agent.MAX_NETWORK_EVENTS; i++) {
      fs.writeFileSync(path.join(evidence, `unknown-${i}`), "needs review", { mode: 0o600 });
    }
    const status = agent.networkEvidenceStatus();
    assert.equal(status.status, "unavailable");
    assert.equal(status.capacityReached, true);
    assert.equal(status.latestLocallyVerified, false);
    assert.equal(status.unrecognizedEntries, agent.MAX_NETWORK_EVENTS);
    assert.throws(() => agent.archiveNetworkEvidence(path.join(temporary, "unknown-archive")), /requires review/);
    assert.equal(fs.readdirSync(evidence).length, agent.MAX_NETWORK_EVENTS);
  } finally {
    fs.rmSync(evidence, { recursive: true, force: true });
    fs.renameSync(retained, evidence);
  }
});
