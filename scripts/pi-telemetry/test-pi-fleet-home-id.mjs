import assert from "node:assert/strict";
import { heartbeatFreshness, isNetworkFailure, validHomeId, withHomeId } from "./pi-fleet-agent.mjs";

assert.equal(validHomeId("HOME-OFFICE"), true);
assert.equal(validHomeId("192.168.1.1;echo bad"), false);
assert.equal(validHomeId("HOME WITH SPACES"), false);
const original = { nodeId: "pi1-sovereign", role: "sovereign", enrolled: true, keyId: "key-1" };
assert.deepEqual(withHomeId(original, "HOME-OFFICE"), { ...original, homeId: "HOME-OFFICE" });
assert.equal(original.homeId, undefined);
assert.throws(() => withHomeId({ ...original, role: "pentest" }, "HOME-OFFICE"));
assert.throws(() => withHomeId(original, "HOME;shutdown"));
const now = Date.parse("2026-04-20T10:00:00.000Z");
const freshAck = {
  nodeId: "pi1-sovereign", keyId: "pi1-sovereign-ed25519",
  issuedAt: "2026-04-20T09:59:30.000Z", verifiedAt: "2026-04-20T09:59:31.000Z",
  receiptHash: "a".repeat(64),
};
assert.deepEqual(heartbeatFreshness(freshAck, now), { accepted: true, fresh: true });
assert.deepEqual(heartbeatFreshness({
  ...freshAck, issuedAt: "2026-04-20T09:50:00.000Z",
  verifiedAt: "2026-04-20T09:50:01.000Z",
}, now), { accepted: true, fresh: false });
assert.deepEqual(heartbeatFreshness({ ...freshAck, receiptHash: "invalid" }, now),
  { accepted: false, fresh: false });
assert.equal(isNetworkFailure(new TypeError("fetch failed")), true);
const unavailable = new Error("HTTP 503: unavailable");
unavailable.name = "ApiResponseError";
unavailable.status = 503;
assert.equal(isNetworkFailure(unavailable), true);
const rejectedTicket = new Error("HTTP 401: invalid ticket");
rejectedTicket.name = "ApiResponseError";
rejectedTicket.status = 401;
assert.equal(isNetworkFailure(rejectedTicket), false);
console.log("Pi fleet Home ID validation passed");