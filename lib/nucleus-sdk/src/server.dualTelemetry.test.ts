import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import type { AddressInfo } from "node:net";
import { it } from "node:test";
import { TelemetryMirror } from "./telemetryMirror.js";
import { createFieldServer } from "./server.js";

it("keeps a local codec result explicit about queued hosted metadata and hides journal status from health", async () => {
  const identity = { nodeId: "mac-encoder-fixture", credentialId: "credential-fixture",
    privateKey: generateKeyPairSync("ed25519").privateKey };
  let bytes: Buffer | undefined;
  const mirrorConfig = { destination: "https://hosted.invalid", key: Buffer.alloc(32, 7),
    store: { async read() { return bytes; }, async writeAtomic(value: Buffer) { bytes = Buffer.from(value); } } };
  await new TelemetryMirror(mirrorConfig, identity).initialize();
  let primary: Buffer | undefined;
  const { app, client } = createFieldServer({
    mode: "encoder", port: 0, nodeId: identity.nodeId, nodeLabel: "Fixture Mac",
    nucleus: { ...identity, mode: "encoder", nodeLabel: "Fixture Mac", heartbeatIntervalMs: 30000,
      nucleusApiUrl: "http://127.0.0.1:19001", sequenceStateStore: { commit() {} },
      offlineEventQueue: { key: Buffer.alloc(32, 6), keyVersion: "v1",
        store: { async read() { return primary; }, async writeAtomic(value: Buffer) { primary = Buffer.from(value); } } },
      telemetryMirror: mirrorConfig },
  });
  const server = app.listen(0, "127.0.0.1");
  if (!server.listening) await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const old = globalThis.fetch;
  const mirrored: Record<string, unknown>[] = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://127.0.0.1:19001")) return Response.json({
      ok: true, receiptId: "fixture-primary", nodeSignatureVerification: "verified_ed25519",
    });
    if (String(url).startsWith("https://hosted.invalid")) {
      mirrored.push(JSON.parse(String(init?.body)));
      return new Response("offline", { status: 503 });
    }
    return old(url, init);
  };
  try {
    const result = await (await fetch(`${base}/encode`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: "representative fixture" }),
    })).json();
    assert.equal(result.ok, true);
    assert.equal(result.telemetryMirror.queuedEvents, 1);
    await client.flushMirror();
    const status = await (await fetch(`${base}/status`)).json();
    assert.equal(status.telemetryMirror.state, "delivery-error");
    assert.equal(status.telemetryMirror.accepted.receipt, 0);
    assert.equal(status.telemetryMirror.queuedEvents, 1);
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.telemetryMirror, undefined);
    assert.ok(mirrored.length > 0);
    assert.ok(mirrored.every(event => !("payload" in event) && !("sessionKeyHex" in event) && !("data" in event)));
  } finally {
    await client.close();
    globalThis.fetch = old;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
