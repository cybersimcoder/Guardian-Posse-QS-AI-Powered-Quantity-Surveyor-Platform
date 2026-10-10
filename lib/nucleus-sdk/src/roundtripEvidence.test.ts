import assert from "node:assert/strict";
import test from "node:test";
import { createSession, encodeBuffer, decodePayload, type EncodedPayload } from "./codec.js";
import { verifyCodecRoundtrip } from "./roundtripEvidence.js";

function fixture() {
  const input = Buffer.from("actual UTF-8 café 日本語\0odd", "utf8");
  const session = createSession("77".repeat(32));
  const encoded = encodeBuffer(session, input);
  const payload: EncodedPayload = {
    sessionId: encoded.sessionId, codewords: encoded.codewords,
    blocks: encoded.blocks.map(({ seq, prevTag, hexIn, codeword, crtaTag }) => ({ seq, prevTag, hexIn, codeword, crtaTag })),
    originalBytes: encoded.originalBytes,
  };
  const decoded = { ok: true, sessionId: payload.sessionId, ...decodePayload(session.sessionKeyHex, payload) };
  return { input, payload, decoded };
}

test("byte proof includes UTF-8/NUL/odd tail and measures retained-raw payload expansion honestly", () => {
  const { input, payload, decoded } = fixture();
  const evidence = verifyCodecRoundtrip(input, payload, decoded);
  assert.equal(evidence.verified, true);
  assert.equal(evidence.inputSha256, evidence.restoredSha256);
  assert.equal(evidence.applicationPayloadBytes, Buffer.byteLength(JSON.stringify(payload)));
  assert.ok(evidence.netPayloadSavingsPercent < 0);
  assert.equal(evidence.evidenceScope, "operational-observation-not-verigate-acceptance");
});

test("a valid-chain label cannot hide changed restored bytes or malformed hex", () => {
  const { input, payload, decoded } = fixture();
  for (const decodedHex of ["ff".repeat(input.length), "!" + String(decoded.decodedHex).slice(1)]) {
    assert.equal(verifyCodecRoundtrip(input, payload, { ...decoded, decodedHex }).verified, false);
  }
});

test("matching bytes cannot hide wrong session, chain head, failed blocks or false chain validity", () => {
  const { input, payload, decoded } = fixture();
  for (const change of [
    { sessionId: "other" }, { chainHead: "other" }, { chainValid: false },
    { failedBlocks: [1] }, { verifiedBlocks: 0 }, { decodedBytes: input.length + 1 }, { ok: false },
  ]) {
    assert.equal(verifyCodecRoundtrip(input, payload, { ...decoded, ...change }).verified, false);
  }
});

test("actual CRTA math rejects tampered original bytes and codewords before roundtrip acceptance", () => {
  for (const field of ["hexIn", "codeword"] as const) {
    const { input, payload } = fixture();
    if (field === "hexIn") payload.blocks[0]!.hexIn = "ffff";
    else payload.blocks[0]!.codeword = (payload.blocks[0]!.codeword + 1) % 16;
    const decoded = { ok: true, sessionId: payload.sessionId, ...decodePayload("77".repeat(32), payload) };
    assert.equal(decoded.chainValid, false);
    assert.equal(verifyCodecRoundtrip(input, payload, decoded).verified, false);
  }
});
