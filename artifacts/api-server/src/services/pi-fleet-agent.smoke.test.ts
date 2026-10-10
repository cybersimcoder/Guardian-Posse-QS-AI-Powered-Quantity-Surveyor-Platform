import { describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  receiptHash,
  receiptSigningPayload,
  verifySignedTelemetryReceipt,
} from "./pi-telemetry-evidence";
import {
  canonicalJson,
  signingPayload,
  assertApiUrl,
} from "../../../../scripts/pi-telemetry/pi-fleet-agent.mjs";

describe("Pi fleet agent contract", () => {
  it("generates a v1 receipt accepted by the production verifier", () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const receipt = {
      formatVersion: 1, nodeId: "pi1-sovereign", keyId: "pi1-sovereign-ed25519",
      algorithm: "Ed25519", epochSeq: 1, issuedAt: "2025-01-01T00:00:00.000Z",
      payload: { health: "ok", label: "Sovereign Pi", role: "sovereign" },
      prevReceiptHash: "GENESIS",
    };
    const canonical = signingPayload(receipt);
    const signed = {
      ...receipt,
      signature: crypto.sign(null, Buffer.from(canonical), pair.privateKey).toString("base64"),
    };
    const result = verifySignedTelemetryReceipt(signed, pair.publicKey.export({ type: "spki", format: "pem" }).toString());
    expect(result.ok).toBe(true);
    expect(result.canonicalPayload).toBe(receiptSigningPayload(receipt));
    expect(result.receiptHash).toBe(receiptHash(canonical));
    expect(signed.prevReceiptHash).toBe("GENESIS");
  });

  it("rejects payload and signature tampering", () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const receipt = {
      formatVersion: 1, nodeId: "pi2-pentesting", keyId: "pi2-pentesting-ed25519",
      algorithm: "Ed25519", epochSeq: 2, issuedAt: new Date().toISOString(),
      payload: { health: "ok", label: "Pentesting Pi", role: "pentest" }, prevReceiptHash: "a".repeat(64),
    };
    const signature = crypto.sign(null, Buffer.from(signingPayload(receipt)), pair.privateKey).toString("base64");
    const pub = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    expect(verifySignedTelemetryReceipt({ ...receipt, payload: { ...receipt.payload, health: "bad" }, signature }, pub).ok).toBe(false);
    expect(verifySignedTelemetryReceipt({ ...receipt, signature: `${signature.slice(0, -2)}xx` }, pub).ok).toBe(false);
  });

  it("verifies receipts with the longest colon-containing derived key ID", () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const nodeId = `edge:${"a".repeat(123)}`;
    const receipt = {
      formatVersion: 1, nodeId, keyId: `${nodeId}-ed25519`,
      algorithm: "Ed25519", epochSeq: 1, issuedAt: new Date().toISOString(),
      payload: { health: "ok" }, prevReceiptHash: "GENESIS",
    };
    const signature = crypto.sign(null, Buffer.from(signingPayload(receipt)), pair.privateKey).toString("base64");
    expect(verifySignedTelemetryReceipt(
      { ...receipt, signature },
      pair.publicKey.export({ type: "spki", format: "pem" }).toString(),
    ).ok).toBe(true);
  });

  it("enforces stable identities, URL policy, and installer secret custody", () => {
    expect(canonicalJson({ role: "sovereign", nodeId: "pi1-sovereign", label: "Sovereign Pi" })).toContain("pi1-sovereign");
    expect(canonicalJson({ role: "pentest", nodeId: "pi2-pentesting", label: "Pentesting Pi" })).toContain("pi2-pentesting");
    expect(() => assertApiUrl("https://cloud.example")).not.toThrow();
    expect(() => assertApiUrl("https://cloud.example/api")).toThrow();
    expect(() => assertApiUrl("http://192.168.1.1:8080")).not.toThrow();
    expect(() => assertApiUrl("http://127.0.0.1:8080")).not.toThrow();
    expect(() => assertApiUrl("http://cloud.example")).toThrow();
    expect(() => assertApiUrl("http://10.evil.example")).toThrow();
    const installer = fs.readFileSync(path.resolve("../../scripts/pi-telemetry/install-pi-fleet-agent.sh"), "utf8");
    const agent = fs.readFileSync(path.resolve("../../scripts/pi-telemetry/pi-fleet-agent.mjs"), "utf8");
    expect(installer).toContain("mode:0o600");
    expect(installer).toContain("systemctl enable --now pi-fleet-agent.service");
    expect(installer).toContain("unset ticket");
    expect(installer).not.toMatch(/--ticket[= ]\$\{?ticket/);
    expect(installer).not.toContain("Environment=ENROLLMENT_TOKEN");
    expect(agent).toContain("const stateFile");
    expect(agent).toContain('command === "identity-status"');
    expect(agent).toContain("publicKeyFingerprintSha256");
    expect(agent).toContain("pi-fleet-agent: heartbeat failed:");
    expect(agent).not.toContain("enrollmentToken");
    expect(agent).not.toContain("console.log(ticket");
    expect(agent).not.toContain("process.env.ENROLLMENT");
    expect(installer).toContain("ReadWritePaths=$data_root $config_dir");
  });
});