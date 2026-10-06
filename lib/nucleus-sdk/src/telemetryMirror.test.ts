import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { describe, it } from "node:test";
import { TelemetryMirror, mirrorDestination } from "./telemetryMirror.js";
import { NucleusClient, canonicalFieldEvent } from "./nucleusClient.js";
import type { OfflineEventQueueStore } from "./offlineEventQueue.js";

class MemoryStore implements OfflineEventQueueStore {
  contents?: Buffer;
  fail = false;
  async read() { return this.contents && Buffer.from(this.contents); }
  async writeAtomic(bytes: Buffer) {
    if (this.fail) throw Error("injected persistence failure");
    this.contents = Buffer.from(bytes);
  }
}
const pair = crypto.generateKeyPairSync("ed25519");
const identity = { nodeId: "mac-encoder-fixture", credentialId: "existing-fixture", privateKey: pair.privateKey };
const heartbeat = { nodeLabel: "Mac encoder", mode: "encoder", uptimeMs: 10, sessionsTotal: 2, blocksTotal: 3 };
const receipt = { type: "ENCODER-CRTA", sourceReceiptId: "receipt-fixture", sessionId: "session-fixture", chainHead: "a".repeat(64), blockCount: 3, originalBytes: 64 };
const options = (store: MemoryStore) => ({ destination: "https://hosted.invalid", store, key: Buffer.alloc(32, 8), timeoutMs: 100 });
const acknowledgement = (stream: string, payload: Record<string, unknown>) => new Response(JSON.stringify(
  stream === "heartbeat" ? { ok: true, acknowledged: new Date().toISOString() } :
    { ok: true, receiptId: "receiver-fixture", nodeSignatureVerification: "verified_ed25519" }),
  { headers: { "Content-Type": "application/json" } });

describe("destination-bound Mac telemetry mirror", () => {
  it("requires explicit preparation and preserves exact signed events across restart", async () => {
    const store = new MemoryStore();
    const first = new TelemetryMirror(options(store), identity);
    await assert.rejects(() => first.open(), /missing/);
    await first.initialize();
    await assert.rejects(() => first.initialize(), /overwrite/);
    await first.enqueue("receipt", receipt);
    assert.ok(!store.contents!.toString().includes(receipt.sourceReceiptId));
    const old = globalThis.fetch;
    const calls: Record<string, unknown>[] = [];
    let offline = true;
    globalThis.fetch = async (_url, init) => {
      assert.equal(init?.redirect, "error");
      const payload = JSON.parse(String(init?.body));
      calls.push(payload);
      return offline ? new Response("offline", { status: 503 }) : acknowledgement("receipt", payload);
    };
    try {
      await first.flush();
      assert.equal(first.status().queuedEvents, 1);
      await first.close();
      offline = false;
      const restarted = new TelemetryMirror(options(store), identity);
      await restarted.flush();
      assert.deepEqual(calls[1], calls[0]);
      assert.equal(restarted.status().accepted.receipt, 1);
      assert.equal(restarted.status().queuedEvents, 0);
      await restarted.enqueue("receipt", { ...receipt, sourceReceiptId: "second" });
      await restarted.flush();
      assert.equal(calls[2].sequence, 2);
      await restarted.close();
    } finally { globalThis.fetch = old; }
  });

  it("refuses retargeting, a different identity/key, and corrupted journal bytes", async () => {
    const store = new MemoryStore();
    const mirror = new TelemetryMirror(options(store), identity);
    await mirror.initialize();
    await mirror.enqueue("heartbeat", heartbeat);
    await assert.rejects(() => new TelemetryMirror({ ...options(store), destination: "https://other.invalid" }, identity).open(), /integrity/);
    await assert.rejects(() => new TelemetryMirror(options(store), { ...identity, credentialId: "other" }).open(), /integrity/);
    await assert.rejects(() => new TelemetryMirror({ ...options(store), key: Buffer.alloc(32, 2) }, identity).open(), /integrity/);
    const envelope = JSON.parse(store.contents!.toString());
    envelope.tag = Buffer.alloc(16).toString("base64");
    store.contents = Buffer.from(JSON.stringify(envelope));
    await assert.rejects(() => new TelemetryMirror(options(store), identity).open(), /integrity/);
  });

  it("does not advance a counter or drop earlier events on capacity/write failure", async () => {
    const store = new MemoryStore();
    const mirror = new TelemetryMirror({ ...options(store), maxEvents: 1 }, identity);
    await mirror.initialize();
    store.fail = true;
    await assert.rejects(() => mirror.enqueue("heartbeat", heartbeat), /persistence/);
    assert.equal(mirror.status().issued.heartbeat, 0);
    store.fail = false;
    await mirror.enqueue("heartbeat", heartbeat);
    await assert.rejects(() => mirror.enqueue("receipt", receipt), /capacity/);
    assert.equal(mirror.status().queuedEvents, 1);
    assert.equal(mirror.status().issued.receipt, 0);
  });

  it("rejects changed source-receipt retries while retaining the original signature", async () => {
    const store = new MemoryStore();
    const mirror = new TelemetryMirror(options(store), identity);
    await mirror.initialize();
    await mirror.enqueue("receipt", receipt);
    const before = Buffer.from(store.contents!);
    await mirror.enqueue("receipt", receipt);
    assert.deepEqual(store.contents, before);
    await assert.rejects(() => mirror.enqueue("receipt", { ...receipt, originalBytes: 100 }), /different content/);
    assert.equal(mirror.status().queuedEvents, 1);
  });

  it("does not treat HTML, false acknowledgements or oversized bodies as delivery", async () => {
    const old = globalThis.fetch;
    try {
      for (const response of [
        new Response("<html>sign in</html>", { headers: { "Content-Type": "text/html" } }),
        new Response('{"ok":false}', { headers: { "Content-Type": "application/json" } }),
        new Response(" ".repeat(9000), { headers: { "Content-Type": "application/json" } }),
      ]) {
        const mirror = new TelemetryMirror(options(new MemoryStore()), identity);
        await mirror.initialize();
        await mirror.enqueue("heartbeat", heartbeat);
        globalThis.fetch = async () => response;
        await mirror.flush();
        assert.equal(mirror.status().accepted.heartbeat, 0);
        assert.equal(mirror.status().queuedEvents, 1);
        await mirror.close();
      }
    } finally { globalThis.fetch = old; }
  });

  it("keeps streams independent and retries an accepted event after local commit failure", async () => {
    const store = new MemoryStore();
    const mirror = new TelemetryMirror(options(store), identity);
    await mirror.initialize();
    await mirror.enqueue("receipt", receipt);
    const calls: Record<string, unknown>[] = [];
    const old = globalThis.fetch;
    globalThis.fetch = async (_url, init) => {
      const payload = JSON.parse(String(init?.body));
      calls.push(payload);
      store.fail = calls.length === 1;
      return acknowledgement("receipt", payload);
    };
    try {
      await mirror.flush();
      assert.equal(mirror.status().accepted.receipt, 0);
      assert.equal(mirror.status().state, "persistence-error");
      await mirror.flush();
      assert.deepEqual(calls[1], calls[0]);
      assert.equal(mirror.status().accepted.receipt, 1);
      await mirror.close();
      const restarted = new TelemetryMirror(options(store), identity);
      await restarted.enqueue("heartbeat", heartbeat);
      await restarted.enqueue("receipt", { ...receipt, sourceReceiptId: "next" });
      globalThis.fetch = async (url, init) => String(url).endsWith("heartbeat")
        ? new Response("denied", { status: 401 }) : acknowledgement("receipt", JSON.parse(String(init?.body)));
      await restarted.flush();
      assert.equal(restarted.status().accepted.heartbeat, 0);
      assert.equal(restarted.status().accepted.receipt, 2);
      assert.equal(restarted.status().queuedEvents, 1);
      await restarted.close();
    } finally { globalThis.fetch = old; }
  });

  it("keeps the local primary advancing while hosted delivery is offline", async () => {
    const mirrorStore = new MemoryStore(), primaryStore = new MemoryStore();
    const prepared = new TelemetryMirror(options(mirrorStore), identity);
    await prepared.initialize();
    const old = globalThis.fetch;
    const local: Record<string, unknown>[] = [];
    const hosted: Record<string, unknown>[] = [];
    let offline = true;
    globalThis.fetch = async (url, init) => {
      const payload = JSON.parse(String(init?.body));
      if (String(url).startsWith("http://127.0.0.1")) {
        local.push(payload);
        return acknowledgement(String(url).endsWith("/heartbeat") ? "heartbeat" : "receipt", payload);
      }
      hosted.push(payload);
      return offline ? new Response("offline", { status: 503 }) :
        acknowledgement(String(url).endsWith("heartbeat") ? "heartbeat" : "receipt", payload);
    };
    const client = new NucleusClient({
      ...identity, nodeLabel: "Mac encoder", mode: "encoder", nucleusApiUrl: "http://127.0.0.1:8080",
      heartbeatIntervalMs: 30000, initialHeartbeatSequence: 7, initialReceiptSequence: 11,
      sequenceStateStore: { commit() {} },
      offlineEventQueue: { store: primaryStore, key: Buffer.alloc(32, 9), keyVersion: "v1" },
      telemetryMirror: options(mirrorStore),
    });
    try {
      await client.sendHeartbeat();
      await client.sendReceipt(receipt);
      await client.flushMirror();
      assert.deepEqual(local.map(event => event.sequence), [8, 12]);
      assert.equal(client.mirrorStatus()?.queuedEvents, 2);
      await client.sendReceipt({ ...receipt, sourceReceiptId: "receipt-two" });
      await client.flushMirror();
      assert.equal(local.at(-1)?.sequence, 13);
      assert.equal(client.mirrorStatus()?.queuedEvents, 3);
      offline = false;
      await client.flushMirror();
      assert.deepEqual(client.mirrorStatus()?.accepted, { heartbeat: 1, receipt: 2 });
      assert.equal(client.mirrorStatus()?.state, "accepted");
      for (const payload of hosted) {
        const stream = "nodeLabel" in payload ? "heartbeat" : "receipt";
        assert.ok(crypto.verify(null, Buffer.from(canonicalFieldEvent(stream, payload)), pair.publicKey, Buffer.from(String(payload.signature), "base64")));
        assert.ok(!("data" in payload) && !("sessionKey" in payload));
      }
    } finally { await client.close(); globalThis.fetch = old; }
  });

  it("rejects non-HTTPS, credential URLs and shared primary/mirror encryption keys", () => {
    for (const url of ["http://host.invalid", "https://localhost", "https://user:secret@host.invalid", "https://host.invalid?token=x", "https://host.invalid#x"])
      assert.throws(() => mirrorDestination(url));
    assert.throws(() => new NucleusClient({
      ...identity, nodeLabel: "fixture", mode: "encoder", nucleusApiUrl: "http://127.0.0.1",
      heartbeatIntervalMs: 30000, sequenceStateStore: { commit() {} },
      offlineEventQueue: { store: new MemoryStore(), key: Buffer.alloc(32, 8), keyVersion: "v1" },
      telemetryMirror: options(new MemoryStore()),
    }), /separate mirror journal/);
  });
  it("refuses payload/session-key fields instead of forwarding them as unsigned extras", async () => {
    const mirror = new TelemetryMirror(options(new MemoryStore()), identity);
    await mirror.initialize();
    await assert.rejects(() => mirror.enqueue("receipt", { ...receipt, data: "private source bytes" }), /Only field telemetry/);
    await assert.rejects(() => mirror.enqueue("receipt", { ...receipt, sessionKeyHex: "private" }), /Only field telemetry/);
    assert.equal(mirror.status().queuedEvents, 0);
  });
  it("does not let a later network error hide a concurrent persistence failure", async () => {
    const store = new MemoryStore();
    const mirror = new TelemetryMirror(options(store), identity);
    await mirror.initialize();
    await mirror.enqueue("heartbeat", heartbeat);
    await mirror.enqueue("receipt", receipt);
    store.fail = true;
    const old = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("heartbeat")) {
        await new Promise(resolve => setTimeout(resolve, 15));
        return new Response("offline", { status: 503 });
      }
      return acknowledgement("receipt", JSON.parse(String(init?.body)));
    };
    try {
      await mirror.flush();
      assert.equal(mirror.status().state, "persistence-error");
      assert.equal(mirror.status().errorCode, "mirror_persistence_failed");
      assert.equal(mirror.status().queuedEvents, 2);
    } finally { await mirror.close(); globalThis.fetch = old; }
  });
});
