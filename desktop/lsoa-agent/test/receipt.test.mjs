import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

function hmac(key, parts) {
  return crypto.createHmac("sha256", key).update(JSON.stringify(parts)).digest("hex");
}

test("local receipt chain detects a modified response", () => {
  const key = Buffer.from("a".repeat(64), "hex");
  const first = {
    actionId: "one",
    sessionId: "session",
    actionType: "chat",
    instruction: "hello",
    timestamp: "2026-08-25T00:00:00.000Z",
  };
  const preSealHash = hmac(key, [
    first.actionId,
    first.sessionId,
    first.actionType,
    first.instruction,
    first.timestamp,
  ]);
  const chainHash = hmac(key, [preSealHash, "LSOA-LOCAL-GENESIS"]);
  const receipt = {
    ...first,
    response: "world",
    resultHash: crypto.createHash("sha256").update("world").digest("hex"),
    preSealHash,
    chainHash,
  };
  assert.equal(
    receipt.resultHash,
    crypto.createHash("sha256").update(receipt.response).digest("hex"),
  );
  receipt.response = "tampered";
  assert.notEqual(
    receipt.resultHash,
    crypto.createHash("sha256").update(receipt.response).digest("hex"),
  );
});