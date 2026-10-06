import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createFieldServer } from "./server.js";

async function listen(app: ReturnType<typeof createFieldServer>["app"]) {
  const server = app.listen(0, "127.0.0.1");
  if (!server.listening) await new Promise<void>(resolve => server.once("listening", resolve));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}
const close = (server: Server) => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));

test("real HTTP field encoder forwards to decoder, keeps session key server-side, and rejects missing forwarding", async () => {
  const key = "88".repeat(32);
  const identity = {
    nodeId: "fixture", credentialId: "fixture-credential", privateKey: generateKeyPairSync("ed25519").privateKey,
    nodeLabel: "Fixture", heartbeatIntervalMs: 30000, nucleusApiUrl: "https://unused.invalid",
    sequenceStateStore: { commit() {} },
  };
  const decoder = createFieldServer({ mode: "decoder", port: 0, nodeId: "fixture-decoder", nodeLabel: "Fixture",
    nucleus: { ...identity, mode: "decoder" } });
  const receipts: Record<string, unknown>[] = [];
  decoder.client.sendReceipt = async receipt => { receipts.push({ ...receipt }); };
  const d = await listen(decoder.app);
  const encoder = createFieldServer({ mode: "encoder", port: 0, nodeId: "fixture-encoder", nodeLabel: "Fixture",
    sessionKeyHex: key, decoderEndpointUrl: `${d.url}/decode`, nucleus: { ...identity, mode: "encoder" } });
  encoder.client.sendReceipt = async receipt => { receipts.push({ ...receipt }); };
  const e = await listen(encoder.app);
  const standalone = createFieldServer({ mode: "encoder", port: 0, nodeId: "standalone", nodeLabel: "Fixture",
    nucleus: { ...identity, mode: "encoder" } });
  const s = await listen(standalone.app);
  try {
    const manual = await fetch(`${e.url}/encode`, { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: "existing operator manual session", source: "manual" }) });
    assert.equal((await manual.json() as any).ok, true);
    const manualBefore = await (await fetch(`${e.url}/session`)).json() as any;
    assert.ok(manualBefore.seq > 0);
    const receiptOffset = receipts.length;
    const data = "field HTTP fixture café 日本語\0odd-tail";
    const response = await fetch(`${e.url}/encode`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ data, source: "manual", verifyRoundtrip: true }) });
    const body = await response.json() as any;
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.roundtrip.verified, true);
    assert.equal(body.roundtrip.inputSha256, body.roundtrip.restoredSha256);
    assert.equal(body.decoderReceipt.type, "DECODER-VERIFY");
    assert.equal(body.receipt.sourceReceiptId, receipts[receiptOffset].sourceReceiptId);
    assert.equal(body.decoderReceipt.sourceReceiptId, receipts[receiptOffset + 1].sourceReceiptId);
    assert.equal(JSON.stringify(body).includes(key), false);
    const nextResponse = await fetch(`${e.url}/encode`, { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: `${data} second observation`, source: "manual", verifyRoundtrip: true }) });
    const next = await nextResponse.json() as any;
    assert.equal(next.ok, true);
    assert.equal(next.roundtrip.verified, true);
    assert.equal(next.roundtripSessionScope, "independent-payload-genesis");
    assert.notEqual(next.sessionId, body.sessionId);
    assert.equal(next.payload.blocks[0].prevTag, "0".repeat(64));
    assert.equal(next.receipt.sourceReceiptId, receipts[receiptOffset + 2].sourceReceiptId);
    assert.equal(next.decoderReceipt.sourceReceiptId, receipts[receiptOffset + 3].sourceReceiptId);
    assert.deepEqual(await (await fetch(`${e.url}/session`)).json(), manualBefore);
    assert.equal(JSON.stringify(next).includes(key), false);
    const missing = await fetch(`${s.url}/encode`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ data, verifyRoundtrip: true }) });
    assert.equal(missing.status, 409);
    assert.equal((await missing.json() as any).error, "decoder_forwarding_not_configured");
    const fabricated = await fetch(`${e.url}/encode`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: "not live", source: "native-host-telemetry", verifyRoundtrip: true }) });
    assert.equal(fabricated.status, 400);
    assert.equal(receipts.length, receiptOffset + 4);
  } finally { await Promise.all([close(e.server), close(d.server), close(s.server)]); }
});
