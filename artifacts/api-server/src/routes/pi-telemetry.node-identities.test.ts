import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseNodeKeyRegistration } from "./pi-telemetry.js";

describe("signed Pi identity lookup contract", () => {
  it("limits wizard prefill identities to active Ed25519 keys and same-key verified receipts", () => {
    const source = fs.readFileSync(path.resolve("src/routes/pi-telemetry.ts"), "utf8");
    const route = source.match(/router\.get\("\/telemetry\/node-identities"[\s\S]*?\n\}\);/);
    const lookup = source.match(/async function sendNodeIdentities\([\s\S]*?\n\}/);
    expect(route).not.toBeNull();
    expect(lookup).not.toBeNull();
    // Wizard prefill is now admin-only; don't weaken it to the broader read policy.
    expect(route?.[0]).toContain("requirePiGlobalOperatorAdmin");
    expect(lookup?.[0]).toContain("k.status = 'active' AND k.algorithm = 'Ed25519'");
    expect(lookup?.[0]).toContain("node_id = k.node_id AND key_id = k.key_id");
    expect(lookup?.[0]).toContain("crypto_status = 'verified'");
    expect(lookup?.[0]).toContain("p.payload->>'role' IN ('sovereign', 'pentest')");
    expect(lookup?.[0]).not.toContain("crypto_status = 'legacy'");
  });

  it("accepts the maximum-length colon-containing derived key ID", () => {
    const nodeId = `edge:${"a".repeat(123)}`;
    const keyId = `${nodeId}-ed25519`;
    const publicKeyPem = crypto.generateKeyPairSync("ed25519").publicKey
      .export({ type: "spki", format: "pem" }).toString();
    expect(nodeId).toHaveLength(128);
    expect(keyId).toHaveLength(136);
    expect(parseNodeKeyRegistration({ nodeId, keyId, publicKeyPem })).toEqual({
      nodeId, keyId, publicKeyPem: publicKeyPem.trim(),
    });
  });
});