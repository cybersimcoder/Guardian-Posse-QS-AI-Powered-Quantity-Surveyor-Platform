import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as crypto from "node:crypto";
import { NucleusClient, canonicalFieldEvent } from "./nucleusClient.js";
import type { OfflineEventQueueStore } from "./offlineEventQueue.js";

const acknowledgement = () => Response.json({
  ok: true, acknowledged: new Date().toISOString(),
  receiptId: "fixture-receipt", nodeSignatureVerification: "verified_ed25519",
});

describe("NucleusClient signed delivery", () => {
  const pair = crypto.generateKeyPairSync("ed25519");
  const config = {
    nucleusApiUrl: "https://hub.invalid", nodeId: "node-1", nodeLabel: "Node 1",
    mode: "encoder" as const, credentialId: "cred-1", privateKey: pair.privateKey,
    heartbeatIntervalMs: 60_000, initialHeartbeatSequence: 7, initialReceiptSequence: 11,
  };
  it("uses canonical Ed25519 payloads and independent restored streams", async () => {
    const calls: Record<string, unknown>[] = [];
    const old = globalThis.fetch;
    globalThis.fetch = async (_url, init) => { calls.push(JSON.parse(String(init?.body))); return acknowledgement(); };
    try {
      const client = new NucleusClient(config);
      await client.sendHeartbeat();
      await client.sendReceipt({ type:"ENCODER-CRTA",sourceReceiptId:"receipt-1",sessionId:"session-1",chainHead:"a".repeat(64),blockCount:1,originalBytes:8 });
      assert.equal(calls[0].sequence, 8);
      assert.equal(calls[1].sequence, 12);
      assert.ok(crypto.verify(null, Buffer.from(canonicalFieldEvent("heartbeat", calls[0])), pair.publicKey, Buffer.from(String(calls[0].signature), "base64")));
      assert.ok(crypto.verify(null, Buffer.from(canonicalFieldEvent("receipt", calls[1])), pair.publicKey, Buffer.from(String(calls[1].signature), "base64")));
    } finally { globalThis.fetch = old; }
  });
  it("surfaces Hub HTTP rejection", async () => {
    const old = globalThis.fetch;
    globalThis.fetch = async () => new Response("bad signature", { status: 401 });
    try {
      await assert.rejects(new NucleusClient(config).sendHeartbeat(), /delivery rejected \(401\)/);
    } finally { globalThis.fetch = old; }
  });
  it("close joins a primary delivery and its durable commit before releasing ownership", async () => {
    const old = globalThis.fetch;
    let accept!: () => void, commit!: () => void, started!: () => void;
    const requestStarted = new Promise<void>(resolve => { started = resolve; });
    const accepted = new Promise<void>(resolve => { accept = resolve; });
    const committed = new Promise<void>(resolve => { commit = resolve; });
    let closingFinished = false, commitStarted = false;
    globalThis.fetch = async () => { started(); await accepted; return acknowledgement(); };
    const client = new NucleusClient({
      ...config,
      sequenceStateStore: { commit: async () => { commitStarted = true; await committed; } },
    });
    try {
      const sending = client.sendHeartbeat();
      await requestStarted;
      const closing = client.close().then(() => { closingFinished = true; });
      await assert.rejects(client.sendHeartbeat(), /CLIENT_CLOSING/);
      client.start(); // Must not schedule any new heartbeats during close.
      assert.equal(closingFinished, false);
      accept();
      while (!commitStarted) await new Promise(resolve => setImmediate(resolve));
      assert.equal(closingFinished, false);
      commit();
      await sending; await closing;
      assert.equal(closingFinished, true);
      await client.close();
    } finally { accept(); commit(); globalThis.fetch = old; }
  });
  it("reuses an uncommitted sequence after failed delivery", async () => {
    const calls: Record<string, unknown>[] = [];
    const old = globalThis.fetch;
    let failed = false;
    globalThis.fetch = async (_url, init) => {
      calls.push(JSON.parse(String(init?.body)));
      if (!failed) { failed = true; return new Response("down", { status: 503 }); }
      return acknowledgement();
    };
    try {
      const client = new NucleusClient(config);
      await assert.rejects(client.sendHeartbeat());
      await client.sendHeartbeat();
      assert.equal(calls[0].sequence, calls[1].sequence);
    } finally { globalThis.fetch = old; }
  });
  it("serializes one stream while retaining independent receipt sequences", async () => {
    const calls: Record<string, unknown>[] = [];
    const old = globalThis.fetch;
    globalThis.fetch = async (_url, init) => {
      calls.push(JSON.parse(String(init?.body)));
      await new Promise(resolve => setTimeout(resolve, 5));
      return acknowledgement();
    };
    try {
      const client = new NucleusClient(config);
      await Promise.all([client.sendHeartbeat(), client.sendHeartbeat(), client.sendReceipt({ type:"ENCODER-CRTA",sourceReceiptId:"r",sessionId:"s",chainHead:"a".repeat(64),blockCount:1,originalBytes:1 })]);
      const heartbeats = calls.filter(c => "nodeLabel" in c).map(c => c.sequence);
      const receipts = calls.filter(c => !("nodeLabel" in c)).map(c => c.sequence);
      assert.deepEqual(heartbeats, [8, 9]);
      assert.deepEqual(receipts, [12]);
    } finally { globalThis.fetch = old; }
  });

  it("retries the same sequence when local state persistence fails after Hub acceptance", async () => {
    const delivered: any[] = [];
    const old = globalThis.fetch;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      delivered.push(JSON.parse(String(init?.body)));
      return acknowledgement();
    }) as typeof fetch;
    let commits = 0;
    const client = new NucleusClient({
      ...config,
      sequenceStateStore: {
        commit() {
          commits += 1;
          if (commits === 1) throw new Error("disk unavailable");
        },
      },
    });

    try {
      await assert.rejects(() => client.sendHeartbeat(), /disk unavailable/);
      await client.sendHeartbeat();
      assert.deepEqual(delivered.map(payload => payload.sequence), [8, 8]);
      assert.equal(delivered[0].signature, delivered[1].signature);
      assert.equal(delivered[0].ts, delivered[1].ts);
    } finally {
      globalThis.fetch = old;
    }
  });

  it("journals a signed heartbeat before delivery and replays its exact payload after restart", async () => {
    class MemoryStore implements OfflineEventQueueStore {
      contents?: Buffer;
      async read() { return this.contents; }
      async writeAtomic(contents: Buffer) { this.contents = Buffer.from(contents); }
    }
    const store = new MemoryStore();
    const delivered: Record<string, unknown>[] = [];
    const old = globalThis.fetch;
    let unavailable = true;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body));
      delivered.push(payload);
      return unavailable ? new Response("offline", { status: 503 }) : acknowledgement();
    }) as typeof fetch;
    const journal = { store, key: Buffer.alloc(32, 7), keyVersion: "event-key-1", maxEvents: 5 };
    try {
      await assert.rejects(() => new NucleusClient({ ...config, offlineEventQueue: journal }).sendHeartbeat(), /503/);
      assert.ok(store.contents);
      assert.ok(!store.contents.toString().includes(String(delivered[0].signature)));
      unavailable = false;
      await new NucleusClient({ ...config, offlineEventQueue: journal }).sendHeartbeat();
      assert.deepEqual(delivered[1], delivered[0]);
    } finally {
      globalThis.fetch = old;
    }
  });
  it("retains new primary receipts behind an unavailable older receipt instead of losing them", async () => {
    let contents: Buffer | undefined;
    const store = { async read() { return contents; }, async writeAtomic(bytes: Buffer) { contents = Buffer.from(bytes); } };
    const old = globalThis.fetch;
    const calls: Record<string, unknown>[] = [];
    let offline = true;
    globalThis.fetch = async (_url, init) => {
      calls.push(JSON.parse(String(init?.body)));
      return offline ? new Response("offline", { status: 503 }) : acknowledgement();
    };
    const cfg = { ...config, sequenceStateStore: { commit() {} },
      offlineEventQueue: { store, key: Buffer.alloc(32, 4), keyVersion: "v1" } };
    const receipt = { type: "ENCODER-CRTA", sourceReceiptId: "first", sessionId: "s", chainHead: "a".repeat(64), blockCount: 1, originalBytes: 4 };
    try {
      const first = new NucleusClient(cfg);
      await assert.rejects(() => first.sendReceipt(receipt));
      await assert.rejects(() => first.sendReceipt({ ...receipt, sourceReceiptId: "second" }));
      offline = false;
      const restarted = new NucleusClient(cfg);
      await restarted.sendReceipt({ ...receipt, sourceReceiptId: "second" });
      assert.deepEqual(calls.slice(-2).map(row => row.sourceReceiptId), ["first", "second"]);
      assert.deepEqual(calls.slice(-2).map(row => row.sequence), [12, 13]);
      assert.deepEqual(calls[0], calls.at(-2));
    } finally { globalThis.fetch = old; }
  });
  it("never commits a sequence on HTML, malformed/oversized JSON or an invalid acknowledgement, and retries exact bytes", async () => {
    const old = globalThis.fetch;
    try {
      for (const invalid of [
        () => new Response("<html>login</html>", { headers: { "Content-Type": "text/html" } }),
        () => Response.json({ ok: false }),
        () => Response.json({ ok: true }),
        () => Response.json({ ok: true, idempotentReplay: true, sequence: 999 }),
        () => new Response("!", { headers: { "Content-Type": "application/json" } }),
        () => new Response(" ".repeat(8193), { headers: { "Content-Type": "application/json" } }),
      ]) {
        const calls: Record<string, unknown>[] = [];
        let accepted = false;
        let commits = 0;
        globalThis.fetch = async (_url, init) => {
          assert.equal(init?.redirect, "error");
          calls.push(JSON.parse(String(init?.body)));
          return accepted ? acknowledgement() : invalid();
        };
        const client = new NucleusClient({ ...config, sequenceStateStore: { commit() { commits++; } } });
        await assert.rejects(client.sendHeartbeat(), /acknowledgement invalid/);
        assert.equal(commits, 0);
        accepted = true;
        await client.sendHeartbeat();
        assert.deepEqual(calls[0], calls[1]);
        assert.equal(commits, 1);
      }
      globalThis.fetch = async () => Response.json({ ok: true, receiptId: "unverified" });
      let commits = 0;
      const client = new NucleusClient({ ...config, sequenceStateStore: { commit() { commits++; } } });
      await assert.rejects(client.sendReceipt({ type: "ENCODER-CRTA", sourceReceiptId: "unverified",
        sessionId: "s", chainHead: "a".repeat(64), blockCount: 1, originalBytes: 1 }), /acknowledgement invalid/);
      assert.equal(commits, 0);
    } finally { globalThis.fetch = old; }
  });
});