// Synthetic protocol only. No production receipt, enrollment or network adapter.
import { createHash, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { createInterface } from "node:readline";

const canonical = v => Array.isArray(v) ? `[${v.map(canonical)}]` :
  v && typeof v === "object" ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}` : JSON.stringify(v);
const message = (role, body) => {
  if (!["owner", "reviewer", "device"].includes(role) ||
      !body?.schema?.startsWith("gp-observer-binding-fixture-")) throw Error();
  return Buffer.from(`GP-OBSERVER-BINDING-FIXTURE-v1/${role}\0${canonical(body)}`);
};
const fingerprint = pem => {
  if (typeof pem !== "string" || pem.length > 4096 || !pem.startsWith("-----BEGIN PUBLIC KEY-----")) throw Error();
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== "ed25519") throw Error();
  return createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
};
// A test helper owns ephemeral fixture keys in memory; it never returns them.
const fixture = process.argv[2] === "--fixture-signer";
const pairs = fixture ? Object.fromEntries(["device", "fixture-owner-a", "fixture-owner-b", "reviewer"].map(
  id => [id, generateKeyPairSync("ed25519")])) : {};
const pem = id => pairs[id].publicKey.export({ type: "spki", format: "pem" }).toString();
const lines = createInterface({ input: process.stdin, terminal: false });
for await (const line of lines) {
  try {
    if (Buffer.byteLength(line) > 65536) throw Error();
    const r = JSON.parse(line);
    if (fixture && r.op === "registry") {
      console.log(JSON.stringify({
        schema: "gp-observer-binding-fixture-registry-v1",
        nodeId: "fixture-pi-1", keyId: "fixture-key-1",
        nodePublicKeyPem: pem("device"), nodeFingerprintSha256: fingerprint(pem("device")),
        owners: Object.fromEntries(["fixture-owner-a", "fixture-owner-b"].map(id => [id, pem(id)])),
        reviewerPublicKeyPem: pem("reviewer"), policyVersion: "fixture-policy-1",
        deploymentId: "fixture-deployment",
      }));
    } else if (fixture && r.op === "sign" && pairs[r.signer]) {
      console.log(JSON.stringify(sign(null, message(r.role, r.body), pairs[r.signer].privateKey).toString("base64")));
    } else if (!fixture && r.op === "inspect" && Array.isArray(r.keys) && r.keys.length <= 8) {
      console.log(JSON.stringify(r.keys.map(fingerprint)));
    } else if (!fixture && r.op === "verify" && Array.isArray(r.proofs) && r.proofs.length <= 3) {
      console.log(JSON.stringify(r.proofs.map(p => {
        fingerprint(p.pem);
        if (typeof p.signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(p.signature)) return false;
        const bytes = Buffer.from(p.signature, "base64");
        return bytes.toString("base64") === p.signature &&
          verify(null, message(p.role, r.body), p.pem, bytes);
      })));
    } else throw Error();
  } catch {
    console.log(JSON.stringify({ error: "SYNTHETIC_CRYPTO_REJECTED" }));
    process.exitCode = 1;
  }
}
