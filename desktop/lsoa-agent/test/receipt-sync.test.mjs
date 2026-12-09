import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { makeReceiptRelayEnvelope, queueLocalReceipts, relayQueuedReceipts, SerialReceiptQueue } = require("../dist/receipt-sync.js");

const localReceipt = () => ({
  actionId: crypto.randomUUID(),
  sessionId: crypto.randomUUID(),
  seq: 1,
  actionType: "chat",
  timestamp: new Date().toISOString(),
  modelProvider: "ollama",
  modelName: "local-model",
  instruction: "private prompt must not leave the device",
  response: "private model output must not leave the device",
  resultHash: crypto.randomBytes(32).toString("hex"),
  priorHash: null,
  preSealHash: crypto.randomBytes(32).toString("hex"),
  chainHash: crypto.randomBytes(32).toString("hex"),
  keyFingerprint: crypto.randomBytes(32).toString("hex"),
  regulationPackVersion: "pack-v1",
  regulationPackHash: crypto.randomBytes(32).toString("hex"),
});

test("receipt relay envelope contains hashes and governance metadata, not chat content", () => {
  const receipt = localReceipt();
  const envelope = makeReceiptRelayEnvelope(receipt);
  assert.equal(envelope.actionId, receipt.actionId);
  assert.equal(envelope.chainHash, receipt.chainHash);
  assert.equal(Object.hasOwn(envelope, "instruction"), false);
  assert.equal(Object.hasOwn(envelope, "response"), false);
});

test("local receipts are queued as metadata-only when Hub relay is enabled", () => {
  const original = localReceipt();
  const receipt = { ...original, relayStatus: "not-queued" };
  assert.equal(queueLocalReceipts([receipt]), true);
  assert.equal(receipt.relayStatus, "queued");
  assert.deepEqual(receipt.relayEnvelope, makeReceiptRelayEnvelope(original));
  assert.equal(Object.hasOwn(receipt.relayEnvelope, "instruction"), false);
  assert.equal(queueLocalReceipts([receipt]), false);
});

test("concurrent chat completions receive serialized, contiguous local receipt sequence numbers", async () => {
  const queue = new SerialReceiptQueue();
  const chain = [];
  await Promise.all(Array.from({ length: 24 }, (_, index) => queue.run(async () => {
    const prior = chain.at(-1);
    await new Promise((resolve) => setTimeout(resolve, index % 3));
    chain.push({
      seq: (prior?.seq ?? 0) + 1,
      priorHash: prior?.chainHash ?? null,
      chainHash: crypto.createHash("sha256").update(`${prior?.chainHash ?? "GENESIS"}:${index}`).digest("hex"),
    });
  })));
  assert.equal(chain.length, 24);
  for (let i = 0; i < chain.length; i++) {
    assert.equal(chain[i].seq, i + 1);
    assert.equal(chain[i].priorHash, chain[i - 1]?.chainHash ?? null);
  }
});

test("offline queue survives restart and delivers the exact same idempotent receipt envelope", async () => {
  const receipt = localReceipt();
  const record = {
    ...receipt,
    relayStatus: "queued",
    relayEnvelope: makeReceiptRelayEnvelope(receipt),
  };
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "lsoa-receipt-relay-"));
  const file = path.join(directory, "receipts.json");
  const persist = (records) => fs.writeFile(file, JSON.stringify(records));
  try {
    await persist([record]);
    const beforeOutage = JSON.parse(await fs.readFile(file, "utf8"))[0].relayEnvelope;
    await relayQueuedReceipts([record], async () => { throw new Error("Hub offline"); }, persist);
    const afterOutage = JSON.parse(await fs.readFile(file, "utf8"))[0];
    assert.equal(afterOutage.relayStatus, "queued");
    assert.deepEqual(afterOutage.relayEnvelope, beforeOutage);

    // Simulate process restart by loading only from durable local storage.
    const restarted = JSON.parse(await fs.readFile(file, "utf8"));
    const accepted = new Map();
    const submitted = [];
    const storeThenLoseAck = async (envelope) => {
      submitted.push(envelope);
      accepted.set(envelope.actionId, structuredClone(envelope));
      throw new Error("Hub stored it, but the acknowledgement was lost");
    };
    await relayQueuedReceipts(restarted, storeThenLoseAck, persist);
    const afterLostAck = JSON.parse(await fs.readFile(file, "utf8"))[0];
    assert.equal(afterLostAck.relayStatus, "queued");
    const retryAfterRestart = JSON.parse(await fs.readFile(file, "utf8"));
    const deduplicatingHub = async (envelope) => {
      submitted.push(envelope);
      const existing = accepted.get(envelope.actionId);
      if (existing) assert.deepEqual(existing, envelope);
      else accepted.set(envelope.actionId, structuredClone(envelope));
      return {
        accepted: true,
        actionId: envelope.actionId,
        sessionId: envelope.sessionId,
        chainHash: envelope.chainHash,
      };
    };
    await relayQueuedReceipts(retryAfterRestart, deduplicatingHub, persist);
    await relayQueuedReceipts(JSON.parse(await fs.readFile(file, "utf8")), deduplicatingHub, persist);
    const delivered = JSON.parse(await fs.readFile(file, "utf8"))[0];
    assert.equal(delivered.relayStatus, "delivered");
    assert.equal(submitted.length, 2);
    assert.deepEqual(submitted[1], beforeOutage);
    assert.deepEqual(submitted[0], beforeOutage);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("a denied or mismatched acknowledgement never completes a queued relay", async () => {
  const receipt = localReceipt();
  const record = { ...receipt, relayStatus: "queued", relayEnvelope: makeReceiptRelayEnvelope(receipt) };
  await relayQueuedReceipts([record], async (envelope) => ({
    accepted: false,
    actionId: envelope.actionId,
    sessionId: envelope.sessionId,
    chainHash: envelope.chainHash,
  }), async () => {});
  assert.equal(record.relayStatus, "queued");
  await relayQueuedReceipts([record], async (envelope) => ({
    accepted: true,
    actionId: envelope.actionId,
    sessionId: envelope.sessionId,
    chainHash: "0".repeat(64),
  }), async () => {});
  assert.equal(record.relayStatus, "queued");
});

test("Hub receipt intake preserves session authorization and idempotent conflict denial", async () => {
  const routePath = new URL("../../../artifacts/api-server/src/routes/lsoa.ts", import.meta.url);
  const source = await fs.readFile(routePath, "utf8");
  const route = source.split('router.post("/lsoa/receipt-intake"')[1].split("// ── POST /api/lsoa/chat")[0];
  assert.match(route, /requireSession\(req, res\)/);
  assert.match(route, /body\.sessionId !== sessionId/);
  assert.match(route, /bearerCredential\(req\)/);
  assert.match(route, /credential_hash=\$2/);
  assert.match(route, /pg_advisory_xact_lock/);
  assert.match(route, /receipt chain discontinuity/);
  assert.match(route, /receipt replay or conflicting action\/sequence/);
  assert.match(source, /UNIQUE \(session_id, action_id\)/);
  assert.match(source, /CREATE UNIQUE INDEX IF NOT EXISTS lsoa_receipt_intake_session_seq_idx/);
  assert.match(route, /res\.status\(409\)/);
  assert.match(route, /Object\.keys\(body\)\.some\(\(key\) => !allowed\.includes\(key\)\)/);
  assert.doesNotMatch(route, /instruction|localResponse/);
  const registration = source.split('router.post(\n  "/lsoa/session"')[1].split("// ── Scoped LSOA")[0];
  assert.match(registration, /randomBytes\(32\)\.toString\("base64url"\)/);
  assert.match(registration, /ON CONFLICT \(session_id\) DO NOTHING/);
  assert.match(registration, /credentialInsert\.rows\[0\]/);
  const desktop = await fs.readFile(new URL("../src-main/main.ts", import.meta.url), "utf8");
  assert.match(desktop, /const verification = await verifyReceipts\(\)/);
  assert.match(desktop, /const relayCredential = credentialForHub\(state, hubUrl\)/);
  assert.match(desktop, /Authorization: `Bearer \$\{relayCredential\}`/);
});