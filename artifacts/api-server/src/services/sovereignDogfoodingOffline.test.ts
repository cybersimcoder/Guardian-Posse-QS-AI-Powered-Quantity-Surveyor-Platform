import { afterEach, describe, expect, it } from "vitest";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { canonicalJson, sha256 } from "./sovereignDogfoodingGate.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach(d => rmSync(d, { recursive: true, force: true })));
function run(bundle: unknown, registry?: unknown, expected = "test") {
  const dir = mkdtempSync(join(tmpdir(), "dogfood-verifier-")); dirs.push(dir);
  const file = join(dir, "bundle.json"); writeFileSync(file, JSON.stringify(bundle));
  const args = ["scripts/verify-sovereign-dogfood-evidence.mjs", file];
  if (registry !== undefined) { const trust = join(dir, "trust.json"); writeFileSync(trust, typeof registry === "string" ? registry : JSON.stringify(registry)); args.push("--trust-registry", trust, "--expected-key-id", expected); }
  return spawnSync(process.execPath, args, { cwd: process.cwd() }).status;
}
describe("offline dogfood verifier", () => {
  it("accepts valid Ed25519 and fails closed otherwise", () => {
    const one = generateKeyPairSync("ed25519"), two = generateKeyPairSync("ed25519"), payload = { version: 1, release: "r" }, bytes = Buffer.from(canonicalJson(payload));
    const valid = { algorithm: "Ed25519", payload, payloadDigest: sha256(bytes), signature: sign(null, bytes, one.privateKey).toString("base64"), keyId: "test", publicKey: one.publicKey.export({ type: "spki", format: "pem" }).toString() };
    const pem = one.publicKey.export({ type: "spki", format: "pem" }).toString();
    const fingerprint = createHash("sha256").update(one.publicKey.export({ type: "spki", format: "der" })).digest("hex");
    const registry = { test: { publicKeyPem: pem, sha256Fingerprint: fingerprint } };
    expect(run(valid, registry)).toBe(0);
    expect(run(valid)).not.toBe(0);
    expect(run({ ...valid, payload: { version: 2 } }, registry)).not.toBe(0);
    expect(run({ ...valid, publicKey: two.publicKey.export({ type: "spki", format: "pem" }).toString() }, registry)).toBe(0); // informational bundle key is ignored
    expect(run({ ...valid, publicKey: pem, signature: sign(null, bytes, two.privateKey).toString("base64") }, registry)).not.toBe(0);
    expect(run(valid, { other: pem })).not.toBe(0);
    expect(run(valid, { test: two.publicKey.export({ type: "spki", format: "pem" }).toString() })).not.toBe(0);
    expect(run(valid, { test: { publicKeyPem: pem, sha256Fingerprint: "0".repeat(64) } })).not.toBe(0);
    expect(run(valid, "{bad")).not.toBe(0);
    expect(run({ payload }, registry)).not.toBe(0);
    expect(run({ payload, payloadDigest: sha256(bytes) }, registry)).not.toBe(0);
    expect(run(valid, registry, "different")).not.toBe(0);
  });
});