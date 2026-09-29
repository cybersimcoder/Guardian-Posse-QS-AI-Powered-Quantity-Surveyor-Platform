#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkIdentities } from "./check-mac-nucleus-identities.mjs";

const root = mkdtempSync(join(tmpdir(), "mac-nucleus-readonly-"));
const credentials = new Map();
try {
  for (const role of ["encoder", "decoder"]) {
    const dir = join(root, role);
    mkdirSync(dir, { mode: 0o700 });
    const pair = generateKeyPairSync("ed25519");
    const pem = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const publicPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    const fingerprint = createHash("sha256").update(pair.publicKey.export({ type: "spki", format: "der" })).digest("hex");
    const credentialId = `test-${role}`;
    writeFileSync(join(dir, "credential-state.json"), JSON.stringify({ credentialId, nodeId: `test-${role}-node` }));
    writeFileSync(join(dir, "enrollment-request.json"), JSON.stringify({ mode: role, credentialId, nodeId: `test-${role}-node`, publicKeyPem: publicPem, fingerprint }));
    writeFileSync(join(dir, "public-key.pem"), publicPem);
    credentials.set(credentialId, role === "decoder" ? Buffer.from(pem).toString("hex").toUpperCase() + "\n" : pem);
  }
  const lookup = (id) => credentials.get(id);
  const stateFile = join(root, "encoder", "credential-state.json");
  const before = readFileSync(stateFile);
  assert.deepEqual(checkIdentities(root, lookup), [
    { role: "encoder", result: "MATCH" }, { role: "decoder", result: "MATCH" },
  ]);
  credentials.set("test-decoder", Buffer.from("truncated", "utf8").toString("hex"));
  assert.deepEqual(checkIdentities(root, lookup), [
    { role: "encoder", result: "MATCH" }, { role: "decoder", result: "UNVERIFIED" },
  ]);
  credentials.set("test-decoder", credentials.get("test-encoder"));
  assert.equal(checkIdentities(root, lookup)[1].result, "UNVERIFIED", "unrelated private key must not match");
  assert.deepEqual(readFileSync(stateFile), before, "diagnostic must not modify identity state");
  console.log("PASS read-only Mac identity diagnostic: PEM, hex, and mismatch");
} finally {
  rmSync(root, { recursive: true, force: true });
}