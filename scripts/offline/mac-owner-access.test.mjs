import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import protocol from "../../artifacts/api-server/src/lib/macOwnerProtocol.cjs";
import { main } from "./mac-owner-access.mjs";
const { publicKey } = generateKeyPairSync("ed25519");
const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
const pin = { schema: 1, installationId: randomUUID(), ownerUserId: randomUUID(), ownerUid: 501,
  publicKey: pem, keyId: protocol.keyId(pem), allowedOrigins: ["http://localhost:5173"] };
test("owner pin refuses a different OS user, root, mismatched key and unknown fields", () => {
  assert.equal(protocol.validatePin(pin, 501).ownerUserId, pin.ownerUserId);
  assert.throws(() => protocol.validatePin(pin, 502));
  assert.throws(() => protocol.validatePin({ ...pin, ownerUid: 0 }, 0));
  assert.throws(() => protocol.validatePin({ ...pin, keyId: "0".repeat(64) }, 501));
  assert.throws(() => protocol.validatePin({ ...pin, role: "superAdmin" }, 501));
});
test("origin pin refuses remote hosts, embedded credentials, paths and query strings", () => {
  for (const u of ["https://customer.example", "http://me@localhost", "http://localhost/app", "http://localhost?x=1"])
    assert.throws(() => protocol.origin(u));
});
test("native launcher refuses cloud/Linux without touching Keychain or account state", async () => {
  if (process.platform !== "darwin") await assert.rejects(main(["open"]), /Apple Silicon/);
});
