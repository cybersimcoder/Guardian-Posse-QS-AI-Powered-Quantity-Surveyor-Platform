// Isolated fixture protocol only. These are NOT production VeriGate/Pi receipts.
import { createHash, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { readFileSync } from "node:fs";

const hash = value => createHash("sha256").update(canonical(value)).digest("hex");
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
const fields = ["format", "owner", "source", "keyId", "seq", "prevHash",
  "issuedAt", "actionId", "event", "policyVersion", "resultHash"].sort();
const events = new Set(["policy-ack", "started", "completed", "denied", "failed", "expired", "interrupted"]);
const id = value => typeof value === "string" && /^[a-zA-Z0-9_.:-]{1,100}$/.test(value);
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

function check(envelope, source) {
  const receiptHash = hash(envelope);
  const bad = reason => ({ hash: receiptHash, valid: false, reason });
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope) ||
      Object.keys(envelope).sort().join() !== "body,signature") return bad("SCHEMA");
  const b = envelope.body;
  if (!b || typeof b !== "object" || Array.isArray(b) ||
      Object.keys(b).sort().join() !== fields.join() ||
      b.format !== "gp-observer-fixture-v1" ||
      !["owner", "source", "keyId", "actionId", "policyVersion"].every(k => id(b[k])) ||
      !Number.isSafeInteger(b.seq) || b.seq < 1 ||
      !Number.isSafeInteger(b.issuedAt) || b.issuedAt < 0 ||
      !digest(b.prevHash) || !digest(b.resultHash) || !events.has(b.event)) return bad("SCHEMA");
  if (b.owner !== source.owner || b.source !== source.source) return bad("OWNER_OR_SOURCE");
  if (b.keyId !== source.keyId) return bad("UNTRUSTED_KEY");
  if (typeof envelope.signature !== "string" ||
      !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature)) return bad("SIGNATURE_ENCODING");
  if (Buffer.from(envelope.signature, "base64").toString("base64") !== envelope.signature) {
    return bad("SIGNATURE_ENCODING");
  }
  try {
    const key = createPublicKey(source.publicKey);
    if (key.asymmetricKeyType !== "ed25519") return bad("UNTRUSTED_KEY_TYPE");
    if (!verify(null, Buffer.from(canonical(b)), key, Buffer.from(envelope.signature, "base64"))) {
      return bad("SIGNATURE");
    }
    return { hash: receiptHash, valid: true, body: b };
  } catch {
    return bad("KEY_OR_SIGNATURE");
  }
}

// Generate explicitly synthetic evidence with an ephemeral key never returned
// or persisted. Multiple branches allow adversarial tests under the same key.
function fixtures(request) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const source = {
    owner: "fixture-owner", source: "fixture-source", keyId: "fixture-key",
    publicKey: publicKey.export({ type: "spki", format: "pem" }),
    policyVersion: "fixture-policy-1", freshnessSeconds: 180, terminalSeconds: 120,
  };
  const chains = request.chains.map(chain => {
    let previous = "0".repeat(64);
    return chain.map((event, i) => {
      const body = {
        format: "gp-observer-fixture-v1", owner: source.owner, source: source.source,
        keyId: source.keyId, seq: i + 1, prevHash: previous,
        issuedAt: request.now, actionId: `fixture-action-${i}`, event: "completed",
        policyVersion: source.policyVersion,
        resultHash: createHash("sha256").update("synthetic result").digest("hex"), ...event,
      };
      const envelope = { body, signature: sign(null, Buffer.from(canonical(body)), privateKey).toString("base64") };
      previous = hash(envelope);
      return envelope;
    });
  });
  return { registry: { schema: "gp-observer-fixture-registry-v1", sources: [source] }, chains };
}

try {
  const bytes = readFileSync(0);
  if (bytes.length > 2 * 1024 * 1024) throw Error("INPUT_LIMIT");
  const request = JSON.parse(bytes.toString("utf8"));
  if (request.op === "verify" && Array.isArray(request.receipts) && request.receipts.length <= 100) {
    console.log(JSON.stringify(request.receipts.map(r => check(r, request.source))));
  } else if (request.op === "fixtures" && Array.isArray(request.chains) &&
      request.chains.length <= 10 && request.chains.every(c => Array.isArray(c) && c.length <= 100)) {
    console.log(JSON.stringify(fixtures(request)));
  } else throw Error("UNSUPPORTED_OPERATION");
} catch {
  console.error("Fixture crypto operation rejected; no input or credentials logged.");
  process.exitCode = 1;
}
