#!/usr/bin/env node
/**
 * Node 20+ dependency-free client for the signed geospatial governance API.
 * Credentials are environment-only by design.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const canonicalInput = (method, path, timestamp, nonce, bodyHash) =>
  `${method}\n${path}\n${timestamp}\n${nonce}\n${bodyHash}`;
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const sign = (token, method, path, timestamp, nonce, bodyHash) =>
  createHmac("sha256", token).update(canonicalInput(method, path, timestamp, nonce, bodyHash)).digest("hex");

function requireEnvironment() {
  const { GP_GOVERNANCE_BASE_URL: baseUrl, GP_GOVERNANCE_KEY_ID: keyId, GP_GOVERNANCE_TOKEN: token } = process.env;
  if (!baseUrl || !keyId || !token) throw new Error("GP_GOVERNANCE_BASE_URL, GP_GOVERNANCE_KEY_ID, and GP_GOVERNANCE_TOKEN must be set.");
  return { baseUrl, keyId, token };
}
function metadataOnly(value) {
  if (!value || typeof value !== "object") return true;
  return Object.entries(value).every(([key, child]) => !/(geometry|coordinate|latitude|longitude|(^|_)lat($|_)|(^|_)lng($|_)|imagery|image|binary|file|upload)/i.test(key) && metadataOnly(child));
}
async function request({ baseUrl, keyId, token }, method, route, body = Buffer.alloc(0)) {
  const url = new URL(route, baseUrl);
  const path = url.pathname;
  const timestamp = new Date().toISOString();
  const nonce = randomBytes(24).toString("base64url");
  const bodyHash = sha256(body);
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "X-GP-Key-Id": keyId,
      "X-GP-Timestamp": timestamp,
      "X-GP-Nonce": nonce,
      "X-GP-Content-SHA256": bodyHash,
      "X-GP-Signature-256": sign(token, method, path, timestamp, nonce, bodyHash),
      ...(body.length ? { "Content-Type": "application/json" } : {}),
    },
    body: body.length ? body : undefined,
  });
  if (!response.ok) throw new Error(`Request failed with HTTP ${response.status}.`);
  return response.json();
}
async function contract(baseUrl) {
  const response = await fetch(new URL("/api/geospatial-governance/contract", baseUrl));
  if (!response.ok) throw new Error(`Contract discovery failed with HTTP ${response.status}.`);
  return response.json();
}
function usage() {
  console.log("Usage: geospatial-governance-client.mjs contract | event-post <json-file> | event-get <event-id> | codec-round-trip <json-file>");
}
async function main(argv) {
  const command = argv[0];
  if (!command || command === "help" || command === "--help" || command === "-h") return usage();
  const baseUrl = process.env.GP_GOVERNANCE_BASE_URL;
  if (!baseUrl) throw new Error("GP_GOVERNANCE_BASE_URL must be set.");
  if (command === "contract") return console.log(JSON.stringify(await contract(baseUrl), null, 2));
  const credentials = requireEnvironment();
  await contract(credentials.baseUrl); // discover the public protocol before sending a signed call
  if (command === "event-get" && argv[1]) return console.log(JSON.stringify(await request(credentials, "GET", `/api/geospatial-governance/events/${encodeURIComponent(argv[1])}`), null, 2));
  if ((command === "event-post" || command === "codec-round-trip") && argv[1] && argv.length === 2) {
    const bytes = await readFile(argv[1]);
    if (bytes.length > 262144) throw new Error("JSON request file exceeds the 256 KiB contract cap.");
    let parsed;
    try { parsed = JSON.parse(bytes.toString("utf8")); } catch { throw new Error("Request file must be UTF-8 JSON."); }
    if (command === "event-post" && !metadataOnly(parsed)) throw new Error("Raw spatial, imagery, binary, and upload fields are forbidden.");
    const route = command === "event-post" ? "/api/geospatial-governance/events" : "/api/geospatial-governance/codec/round-trip";
    return console.log(JSON.stringify(await request(credentials, "POST", route, bytes), null, 2));
  }
  usage();
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
}