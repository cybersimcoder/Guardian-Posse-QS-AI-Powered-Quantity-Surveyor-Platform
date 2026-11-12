import assert from "node:assert/strict";
import { test } from "node:test";
import * as crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareTelemetryMirror } from "./telemetryMirrorFiles.js";
import { writeOwnerOnlyAtomic } from "./credentials.js";
type Payload = Record<string, unknown>;
type Summary = { fingerprint: string; deliveryRejected: boolean; networkCalls: number; status?: string;
  durableState: { heartbeatSequence: number; receiptSequence: number };
  mirror: { queuedEvents: number; state: string; issued: { heartbeat: number; receipt: number };
    accepted: { heartbeat: number; receipt: number } } };
const hash = (bytes: Buffer) => crypto.createHash("sha256").update(bytes).digest("hex");
async function fixture(role: string, run: (root: string) => void) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "gp-mirror-qualified-"));
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const identity = { nodeId: `fixture-${role}`, credentialId: `fixture-credential-${role}`, privateKey };
  writeFileSync(join(root, "FIXTURE_ONLY"), "SYNTHETIC_NO_NATIVE_AUTHORITY", { mode: 0o600 });
  writeFileSync(join(root, "fixture-signing.pem"), privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  writeFileSync(join(root, "primary.key"), crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  writeFileSync(join(root, "receiver.json"), JSON.stringify({ events: {}, calls: [] }), { mode: 0o600 });
  writeOwnerOnlyAtomic(join(root, "credential-state.json"), JSON.stringify({ version: 1, nodeId: identity.nodeId,
    credentialId: identity.credentialId, heartbeatSequence: 7, receiptSequence: 11 }));
  writeFileSync(join(root, "mirror-config.json"), JSON.stringify({ version: 1, nodeId: identity.nodeId,
    credentialId: identity.credentialId, destination: "https://hosted.invalid",
    journalDirectory: join(root, "mirror"), maxEvents: 2 }), { mode: 0o600 });
  try { await prepareTelemetryMirror(join(root, "mirror-config.json"), identity); run(root); }
  finally { rmSync(root, { recursive: true, force: true }); }
}
function phase(root: string, role: string, action: string, expectedStatus = 0): Summary {
  const child = spawnSync(process.execPath, ["--import", "tsx",
    fileURLToPath(new URL("./test-fixtures/mirrorRestartWorker.ts", import.meta.url)), root, role, action], {
    cwd: fileURLToPath(new URL("../", import.meta.url)), encoding: "utf8", timeout: 15000, maxBuffer: 128 * 1024,
    env: { PATH: process.env.PATH, HOME: root, TMPDIR: tmpdir() },
  });
  assert.equal(child.error, undefined);
  assert.equal(child.status, expectedStatus, `${child.stdout}\n${child.stderr}`);
  assert.equal(child.stderr, "");
  const summary = JSON.parse(child.stdout);
  assert.equal(summary.scope, "SYNTHETIC_PROCESS_REOPEN_NOT_MAC_REBOOT");
  return summary;
}
function receiver(root: string): { events: Record<string, Payload>;
  calls: { receiver: string; stream: string; payload: Payload }[] } {
  return JSON.parse(readFileSync(join(root, "receiver.json"), "utf8"));
}
function invariantBytes(root: string) {
  return Object.fromEntries(["fixture-signing.pem", "primary.key", "mirror-config.json", "mirror/queue.key"]
    .map(file => [file, hash(readFileSync(join(root, file)))]));
}
for (const role of ["encoder", "decoder"]) {
  test(`${role}: both encrypted journals retain queued telemetry and exact replay when neither receiver acknowledges before process exit`, () => fixture(role, root => {
    const before = invariantBytes(root), first = phase(root, role, "both-offline");
    assert.equal(first.deliveryRejected, true);
    assert.equal(first.durableState.heartbeatSequence, 7); assert.equal(first.durableState.receiptSequence, 11);
    assert.equal(first.mirror.queuedEvents, 2); assert.equal(Object.keys(receiver(root).events).length, 0);
    assert.ok(!readFileSync(join(root, "primary.enc")).toString().includes("fixture-source-first"));
    const next = phase(root, role, "recover"), retained = receiver(root);
    assert.equal(next.fingerprint, first.fingerprint);
    assert.equal(next.durableState.heartbeatSequence, 8); assert.equal(next.durableState.receiptSequence, 13);
    assert.equal(next.mirror.queuedEvents, 0);
    assert.deepEqual(next.mirror.accepted, { heartbeat: 2, receipt: 2 });
    assert.equal(Object.keys(retained.events).length, 7);
    for (const stream of ["heartbeat", "receipt"]) {
      const attempts = retained.calls.filter(call => call.receiver === "primary" && call.stream === stream &&
        call.payload.sequence === (stream === "heartbeat" ? 8 : 12));
      assert.ok(attempts.length >= 2);
      assert.ok(attempts.every(call => JSON.stringify(call.payload) === JSON.stringify(attempts[0].payload)));
    }
    assert.deepEqual(invariantBytes(root), before);
  }));
  test(`${role}: hosted outage preserves local delivery and exact journal replay across a real fixture process exit`, () => fixture(role, root => {
    const before = invariantBytes(root), first = phase(root, role, "outage");
    assert.equal(first.deliveryRejected, false);
    assert.deepEqual(first.durableState.heartbeatSequence, 8); assert.equal(first.durableState.receiptSequence, 12);
    assert.equal(first.mirror.queuedEvents, 2); assert.deepEqual(first.mirror.accepted, { heartbeat: 0, receipt: 0 });
    assert.equal(Object.keys(receiver(root).events).length, 2);
    const journal = readFileSync(join(root, "mirror/events.enc"));
    assert.ok(!journal.toString().includes("fixture-source-first"));
    const next = phase(root, role, "recover"), retained = receiver(root);
    assert.equal(next.fingerprint, first.fingerprint); assert.equal(next.deliveryRejected, false);
    assert.equal(next.durableState.heartbeatSequence, 9); assert.equal(next.durableState.receiptSequence, 13);
    assert.deepEqual(next.mirror.accepted, { heartbeat: 2, receipt: 2 });
    assert.deepEqual(next.mirror.issued, { heartbeat: 2, receipt: 2 }); assert.equal(next.mirror.queuedEvents, 0);
    assert.equal(Object.keys(retained.events).length, 8);
    for (const stream of ["heartbeat", "receipt"]) {
      const attempts = retained.calls.filter(call => call.receiver === "hosted" && call.stream === stream && call.payload.sequence === 1);
      assert.ok(attempts.length >= 2);
      assert.ok(attempts.every(call => JSON.stringify(call.payload) === JSON.stringify(attempts[0].payload)));
    }
    assert.deepEqual(invariantBytes(root), before);
    assert.equal(statSync(join(root, "mirror/events.enc")).mode & 0o777, 0o600);
  }));
  test(`${role}: lost acknowledgements replay identically without a second synthetic receiver effect`, () => fixture(role, root => {
    const before = invariantBytes(root), first = phase(root, role, "lost-ack");
    assert.equal(first.mirror.queuedEvents, 2);
    assert.equal(Object.keys(receiver(root).events).length, 4); // Both receivers committed; hosted acknowledgement was lost.
    const next = phase(root, role, "recover"), retained = receiver(root);
    assert.equal(next.fingerprint, first.fingerprint); assert.equal(next.mirror.queuedEvents, 0);
    assert.equal(Object.keys(retained.events).length, 8); // Replays add no extra committed event.
    assert.deepEqual(next.mirror.accepted, { heartbeat: 2, receipt: 2 });
    assert.deepEqual(invariantBytes(root), before);
  }));
  test(`${role}: full mirror journal reports rejection without dropping pending work or blocking the local commit`, () => fixture(role, root => {
    const before = invariantBytes(root), full = phase(root, role, "capacity");
    assert.equal(full.deliveryRejected, true); assert.equal(full.durableState.receiptSequence, 13);
    assert.equal(full.mirror.queuedEvents, 2); assert.equal(full.mirror.issued.receipt, 1);
    assert.equal(Object.keys(receiver(root).events).length, 3);
    assert.deepEqual(invariantBytes(root), before);
  }));
  test(`${role}: mirror write failure remains visible while primary state advances and original journal is preserved`, () => fixture(role, root => {
    const before = invariantBytes(root), journal = readFileSync(join(root, "mirror/events.enc"));
    const failed = phase(root, role, "write-failure");
    assert.equal(failed.deliveryRejected, true); assert.equal(failed.durableState.heartbeatSequence, 8);
    assert.equal(failed.mirror.state, "persistence-error");
    assert.deepEqual(readFileSync(join(root, "mirror/events.enc")), journal);
    assert.deepEqual(invariantBytes(root), before);
  }));
  test(`${role}: abrupt fixture exit leaves the writer lock and refuses automatic reopening without destroying pending evidence`, () => fixture(role, root => {
    const before = invariantBytes(root), ended = phase(root, role, "crash");
    assert.equal(ended.mirror.queuedEvents, 2);
    const journal = readFileSync(join(root, "mirror/events.enc"));
    const lock = readFileSync(join(root, "mirror/writer.lock"));
    const refused = phase(root, role, "locked", 1);
    assert.equal(refused.status, "FIXTURE_WRITER_LOCK_REFUSED"); assert.equal(refused.networkCalls, 0);
    assert.deepEqual(readFileSync(join(root, "mirror/events.enc")), journal);
    assert.deepEqual(readFileSync(join(root, "mirror/writer.lock")), lock);
    assert.deepEqual(invariantBytes(root), before);
  }));
}
