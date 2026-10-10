import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EncryptedOfflineEventQueue, OfflineEventQueueCapacityError, OfflineEventQueueIntegrityError, type OfflineEventQueueStore } from "./offlineEventQueue.js";

class MemoryStore implements OfflineEventQueueStore {
  contents?: Buffer;
  async read() { return this.contents; }
  async writeAtomic(contents: Buffer) { this.contents = Buffer.from(contents); }
}

describe("EncryptedOfflineEventQueue", () => {
  const key = Buffer.alloc(32, 9);
  const options = (store: MemoryStore) => ({ key, keyVersion: "queue-v1", store, metadata: { credentialId: "cred", nodeId: "node" }, maxEvents: 3 });

  it("encrypts exact signed payloads and preserves stream order across restart", async () => {
    const store = new MemoryStore();
    const queue = new EncryptedOfflineEventQueue(options(store));
    const heartbeat = await queue.enqueue({ stream: "heartbeat", path: "/h", payload: { ts: "fixed", signature: "signed" } });
    await queue.enqueue({ stream: "receipt", path: "/r", payload: { sequence: 1, signature: "receipt" } });
    await queue.enqueue({ stream: "heartbeat", path: "/h", payload: { sequence: 2, signature: "second" } });
    assert.ok(!store.contents!.toString().includes("signed"));
    const restarted = new EncryptedOfflineEventQueue(options(store));
    assert.deepEqual((await restarted.next("heartbeat"))?.payload, { ts: "fixed", signature: "signed" });
    await restarted.acknowledge(heartbeat.id);
    assert.equal((await restarted.next("heartbeat"))?.payload.signature, "second");
    assert.equal((await restarted.next("receipt"))?.payload.signature, "receipt");
  });

  it("fails closed for tampering, metadata/key mismatch, and capacity", async () => {
    const store = new MemoryStore();
    const queue = new EncryptedOfflineEventQueue({ ...options(store), maxEvents: 1 });
    await queue.enqueue({ stream: "heartbeat", path: "/h", payload: {} });
    await assert.rejects(() => queue.enqueue({ stream: "receipt", path: "/r", payload: {} }), OfflineEventQueueCapacityError);
    await assert.rejects(
      () => new EncryptedOfflineEventQueue({ ...options(store), metadata: { credentialId: "other", nodeId: "node" } }).next("heartbeat"),
      OfflineEventQueueIntegrityError,
    );
    assert.throws(() => new EncryptedOfflineEventQueue({ ...options(store), key: Buffer.alloc(31) }), /exactly 32 bytes/);
    store.contents![store.contents!.length - 2] ^= 1;
    await assert.rejects(() => new EncryptedOfflineEventQueue(options(store)).next("heartbeat"), OfflineEventQueueIntegrityError);
  });
  it("rolls back in-memory queue changes when persistence fails", async () => {
    const store = new MemoryStore();
    const queue = new EncryptedOfflineEventQueue(options(store));
    const first = await queue.enqueue({ stream: "receipt", path: "/r", payload: { sequence: 1 } });
    const write = store.writeAtomic.bind(store);
    store.writeAtomic = async () => { throw Error("injected disk failure"); };
    await assert.rejects(() => queue.enqueue({ stream: "receipt", path: "/r", payload: { sequence: 2 } }));
    assert.equal((await queue.snapshot("receipt")).length, 1);
    await assert.rejects(() => queue.acknowledge(first.id));
    assert.equal((await queue.next("receipt"))?.id, first.id);
    store.writeAtomic = write;
    await queue.acknowledge(first.id);
    assert.equal((await queue.snapshot("receipt")).length, 0);
  });
});