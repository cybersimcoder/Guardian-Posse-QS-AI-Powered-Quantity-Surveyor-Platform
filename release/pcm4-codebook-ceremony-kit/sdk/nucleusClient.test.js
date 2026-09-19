import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as crypto from "node:crypto";
import { NucleusClient, canonicalFieldEvent } from "./nucleusClient.js";
describe("NucleusClient signed delivery", () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const config = {
        nucleusApiUrl: "https://hub.invalid", nodeId: "node-1", nodeLabel: "Node 1",
        mode: "encoder", credentialId: "cred-1", privateKey: pair.privateKey,
        heartbeatIntervalMs: 60_000, initialHeartbeatSequence: 7, initialReceiptSequence: 11,
    };
    it("uses canonical Ed25519 payloads and independent restored streams", async () => {
        const calls = [];
        const old = globalThis.fetch;
        globalThis.fetch = async (_url, init) => { calls.push(JSON.parse(String(init?.body))); return new Response("{}", { status: 200 }); };
        try {
            const client = new NucleusClient(config);
            await client.sendHeartbeat();
            await client.sendReceipt({ type: "ENCODER-CRTA", sourceReceiptId: "receipt-1", sessionId: "session-1", chainHead: "a".repeat(64), blockCount: 1, originalBytes: 8 });
            assert.equal(calls[0].sequence, 8);
            assert.equal(calls[1].sequence, 12);
            assert.ok(crypto.verify(null, Buffer.from(canonicalFieldEvent("heartbeat", calls[0])), pair.publicKey, Buffer.from(String(calls[0].signature), "base64")));
            assert.ok(crypto.verify(null, Buffer.from(canonicalFieldEvent("receipt", calls[1])), pair.publicKey, Buffer.from(String(calls[1].signature), "base64")));
        }
        finally {
            globalThis.fetch = old;
        }
    });
    it("surfaces Hub HTTP rejection", async () => {
        const old = globalThis.fetch;
        globalThis.fetch = async () => new Response("bad signature", { status: 401 });
        try {
            await assert.rejects(new NucleusClient(config).sendHeartbeat(), /delivery rejected \(401\)/);
        }
        finally {
            globalThis.fetch = old;
        }
    });
    it("reuses an uncommitted sequence after failed delivery", async () => {
        const calls = [];
        const old = globalThis.fetch;
        let failed = false;
        globalThis.fetch = async (_url, init) => {
            calls.push(JSON.parse(String(init?.body)));
            if (!failed) {
                failed = true;
                return new Response("down", { status: 503 });
            }
            return new Response("{}", { status: 200 });
        };
        try {
            const client = new NucleusClient(config);
            await assert.rejects(client.sendHeartbeat());
            await client.sendHeartbeat();
            assert.equal(calls[0].sequence, calls[1].sequence);
        }
        finally {
            globalThis.fetch = old;
        }
    });
    it("serializes one stream while retaining independent receipt sequences", async () => {
        const calls = [];
        const old = globalThis.fetch;
        globalThis.fetch = async (_url, init) => {
            calls.push(JSON.parse(String(init?.body)));
            await new Promise(resolve => setTimeout(resolve, 5));
            return new Response("{}", { status: 200 });
        };
        try {
            const client = new NucleusClient(config);
            await Promise.all([client.sendHeartbeat(), client.sendHeartbeat(), client.sendReceipt({ type: "ENCODER-CRTA", sourceReceiptId: "r", sessionId: "s", chainHead: "a".repeat(64), blockCount: 1, originalBytes: 1 })]);
            const heartbeats = calls.filter(c => "nodeLabel" in c).map(c => c.sequence);
            const receipts = calls.filter(c => !("nodeLabel" in c)).map(c => c.sequence);
            assert.deepEqual(heartbeats, [8, 9]);
            assert.deepEqual(receipts, [12]);
        }
        finally {
            globalThis.fetch = old;
        }
    });
    it("retries the same sequence when local state persistence fails after Hub acceptance", async () => {
        const delivered = [];
        const old = globalThis.fetch;
        globalThis.fetch = (async (_url, init) => {
            delivered.push(JSON.parse(String(init?.body)));
            return new Response("{}", { status: 200 });
        });
        let commits = 0;
        const client = new NucleusClient({
            ...config,
            sequenceStateStore: {
                commit() {
                    commits += 1;
                    if (commits === 1)
                        throw new Error("disk unavailable");
                },
            },
        });
        try {
            await assert.rejects(() => client.sendHeartbeat(), /disk unavailable/);
            await client.sendHeartbeat();
            assert.deepEqual(delivered.map(payload => payload.sequence), [8, 8]);
            assert.equal(delivered[0].signature, delivered[1].signature);
            assert.equal(delivered[0].ts, delivered[1].ts);
        }
        finally {
            globalThis.fetch = old;
        }
    });
    it("journals a signed heartbeat before delivery and replays its exact payload after restart", async () => {
        class MemoryStore {
            contents;
            async read() { return this.contents; }
            async writeAtomic(contents) { this.contents = Buffer.from(contents); }
        }
        const store = new MemoryStore();
        const delivered = [];
        const old = globalThis.fetch;
        let unavailable = true;
        globalThis.fetch = (async (_url, init) => {
            const payload = JSON.parse(String(init?.body));
            delivered.push(payload);
            return new Response(unavailable ? "offline" : JSON.stringify({ ok: true, idempotentReplay: true }), { status: unavailable ? 503 : 200 });
        });
        const journal = { store, key: Buffer.alloc(32, 7), keyVersion: "event-key-1", maxEvents: 5 };
        try {
            await assert.rejects(() => new NucleusClient({ ...config, offlineEventQueue: journal }).sendHeartbeat(), /503/);
            assert.ok(store.contents);
            assert.ok(!store.contents.toString().includes(String(delivered[0].signature)));
            unavailable = false;
            await new NucleusClient({ ...config, offlineEventQueue: journal }).sendHeartbeat();
            assert.deepEqual(delivered[1], delivered[0]);
        }
        finally {
            globalThis.fetch = old;
        }
    });
});
//# sourceMappingURL=nucleusClient.test.js.map