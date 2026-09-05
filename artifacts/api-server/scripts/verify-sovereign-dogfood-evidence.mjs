#!/usr/bin/env node
// Dependency-free, fail-closed verifier for a downloaded customer-ready bundle.
import { readFileSync } from "node:fs";
import { createHash, createPublicKey, verify } from "node:crypto";

const canonical = value => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
};
try {
  const args = process.argv.slice(2), file = args[0];
  const option = name => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
  const registryFile = option("--trust-registry"), expectedKeyId = option("--expected-key-id");
  if (!file || !registryFile || !expectedKeyId) throw new Error("usage: verify-sovereign-dogfood-evidence.mjs bundle.json --trust-registry trusted-keys.json --expected-key-id KEY_ID");
  if (!/^[A-Za-z0-9._:-]{1,120}$/.test(expectedKeyId)) throw new Error("invalid expected key id");
  const rawRegistry = readFileSync(registryFile, "utf8");
  const topKeys = (() => {
    const keys = []; let depth = 0, string = false, escaped = false, start = -1;
    for (let i = 0; i < rawRegistry.length; i++) {
      const c = rawRegistry[i];
      if (string) {
        if (escaped) escaped = false; else if (c === "\\") escaped = true;
        else if (c === '"') { string = false; if (depth === 1 && start >= 0) { let n = i + 1; while (/\s/.test(rawRegistry[n] ?? "")) n++; if (rawRegistry[n] === ":") keys.push(JSON.parse(rawRegistry.slice(start, i + 1))); } start = -1; }
      } else if (c === '"') { string = true; start = i; }
      else if (c === "{" || c === "[") depth++; else if (c === "}" || c === "]") depth--;
    }
    return keys;
  })();
  if (new Set(topKeys).size !== topKeys.length) throw new Error("duplicate trust registry key id");
  const registry = JSON.parse(rawRegistry);
  if (!registry || typeof registry !== "object" || Array.isArray(registry)) throw new Error("trust registry must be an object");
  const configured = registry[expectedKeyId];
  if (!configured) throw new Error("expected key id is unknown to trust registry");
  let pem, pinned;
  if (typeof configured === "string") pem = configured;
  else if (configured && typeof configured === "object" && !Array.isArray(configured)) {
    if (typeof configured.publicKeyPem === "string") pem = configured.publicKeyPem;
    else if (typeof configured.publicKeyPath === "string" && configured.publicKeyPath.startsWith("/")) pem = readFileSync(configured.publicKeyPath, "utf8");
    else throw new Error("trusted key needs publicKeyPem or absolute publicKeyPath");
    pinned = configured.sha256Fingerprint;
  } else throw new Error("malformed trusted key");
  const trustedKey = createPublicKey(pem);
  if (trustedKey.asymmetricKeyType !== "ed25519") throw new Error("trusted key is not Ed25519");
  const fingerprint = createHash("sha256").update(trustedKey.export({ type: "spki", format: "der" })).digest("hex");
  if (pinned !== undefined && (typeof pinned !== "string" || pinned.toLowerCase() !== fingerprint)) throw new Error("trusted key fingerprint mismatch");
  const bundle = JSON.parse(readFileSync(file, "utf8"));
  if (bundle?.algorithm !== "Ed25519" || !bundle.payload || !bundle.signature || !bundle.payloadDigest || !bundle.keyId) throw new Error("not a complete Ed25519 evidence bundle");
  if (bundle.keyId !== expectedKeyId) throw new Error("unexpected signing key id");
  const bytes = Buffer.from(canonical(bundle.payload));
  if (createHash("sha256").update(bytes).digest("hex") !== bundle.payloadDigest) throw new Error("payload digest mismatch");
  const signature = Buffer.from(bundle.signature, "base64");
  if (!signature.length || signature.toString("base64").replace(/=+$/, "") !== bundle.signature.replace(/=+$/, "")) throw new Error("malformed signature");
  if (!verify(null, bytes, trustedKey, signature)) throw new Error("invalid signature");
  console.log(`VALID: ${bundle.keyId} ${bundle.payloadDigest}`);
} catch (error) {
  console.error(`INVALID: ${error.message}`);
  process.exitCode = 1;
}