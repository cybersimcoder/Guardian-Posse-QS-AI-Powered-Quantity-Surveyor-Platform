#!/usr/bin/env node
/**
 * Signed GP Pi telemetry agent.  The private key and pending receipts never
 * leave the node; retries replay the exact receipt bytes accepted by signing.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DEFAULTS = {
  sovereign: { nodeId: "pi1-sovereign", role: "sovereign", label: "Sovereign Pi" },
  pentest: { nodeId: "pi2-pentesting", role: "pentest", label: "Pentesting Pi" },
};
const root = process.env.PI_FLEET_ROOT || "/var/lib/pi-fleet";
const configFile = process.env.PI_FLEET_CONFIG || "/etc/pi-fleet/agent.json";
const keyFile = path.join(root, "identity-ed25519.pem");
const stateFile = path.join(root, "chain.json");
const spool = path.join(root, "spool");
const mode = (file) => fs.statSync(file).mode & 0o777;
const safeDir = (dir) => { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.chownSync(dir, 0, 0); fs.chmodSync(dir, 0o700); };
const atomic = (file, text) => {
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, "wx", 0o600);
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file); fs.chownSync(file, 0, 0); fs.chmodSync(file, 0o600);
};
const readProtected = (file) => {
  const s = fs.statSync(file);
  if (s.uid !== 0 || mode(file) !== 0o600 || s.isSymbolicLink()) throw new Error(`unsafe protected file: ${file}`);
  return fs.readFileSync(file, "utf8");
};
export const canonicalJson = (v) => {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(",")}}`;
};
export const signingPayload = (r) => canonicalJson({
  algorithm: r.algorithm, epochSeq: r.epochSeq, formatVersion: r.formatVersion,
  issuedAt: r.issuedAt, keyId: r.keyId, nodeId: r.nodeId, payload: r.payload,
  prevReceiptHash: r.prevReceiptHash,
});
export const receiptHash = (p) => crypto.createHash("sha256").update("GP-PI-RECEIPT-v1\0").update(p).digest("hex");
const endpoint = (base, route) => `${base.replace(/\/$/, "")}${route}`;
export function assertApiUrl(url) {
  let u; try { u = new URL(url); } catch { throw new Error("invalid API base URL"); }
  if (u.protocol === "https:") return url;
  const privateIp = /^(127\.|10\.|192\.168\.|169\.254\.|localhost$)/.test(u.hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(u.hostname);
  if (u.protocol === "http:" && privateIp) { process.stderr.write("WARNING: HTTP LAN transport is not secure; use HTTPS when available.\n"); return url; }
  throw new Error("HTTPS is required except for explicit RFC1918/loopback Hub URLs");
}
function identity() {
  safeDir(root);
  if (!fs.existsSync(keyFile)) {
    const pair = crypto.generateKeyPairSync("ed25519");
    atomic(keyFile, pair.privateKey.export({ type: "pkcs8", format: "pem" }));
  }
  const pem = readProtected(keyFile);
  const pub = crypto.createPublicKey(pem);
  return { pem, publicKeyPem: pub.export({ type: "spki", format: "pem" }).toString(), fingerprint: crypto.createHash("sha256").update(pub.export({ type: "spki", format: "der" })).digest("hex") };
}
function cfg() {
  const c = JSON.parse(readProtected(configFile));
  if (!c.apiBaseUrl || !c.nodeId || !c.role || !c.label) throw new Error("invalid agent configuration");
  assertApiUrl(c.apiBaseUrl); return c;
}
async function post(url, body, headers = {}) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${data.error || "request failed"}`);
  return data;
}
export async function enroll(ticket) {
  if (!ticket || ticket.length > 512) throw new Error("missing enrollment ticket");
  const c = cfg(), id = identity();
  const result = await post(endpoint(c.apiBaseUrl, "/api/telemetry/pi2/enroll"), {
    nodeId: c.nodeId, keyId: `${c.nodeId}-ed25519`, publicKeyPem: id.publicKeyPem,
  }, { authorization: `Bearer ${ticket}` });
  if (result.key?.nodeId !== c.nodeId) throw new Error("enrollment identity mismatch");
  atomic(configFile, JSON.stringify({ ...c, keyId: `${c.nodeId}-ed25519`, enrolled: true }) + "\n");
}
function makeReceipt(c, id, state, payload) {
  const r = { formatVersion: 1, nodeId: c.nodeId, keyId: c.keyId, algorithm: "Ed25519",
    epochSeq: state.epochSeq + 1, issuedAt: new Date().toISOString(), payload,
    prevReceiptHash: state.receiptHash || "GENESIS" };
  r.signature = crypto.sign(null, Buffer.from(signingPayload(r)), id.pem).toString("base64");
  return r;
}
export async function sendOnce(payload = { role: cfg().role, label: cfg().label, health: "ok" }) {
  const c = cfg(), id = identity(); if (!c.enrolled || !c.keyId) throw new Error("agent is not enrolled");
  safeDir(spool);
  const state = fs.existsSync(stateFile) ? JSON.parse(readProtected(stateFile)) : { epochSeq: 0, receiptHash: "GENESIS" };
  // A queued receipt is immutable: retries must submit its original signature,
  // rather than creating a new issuedAt/signature for the same sequence.
  const queued = fs.readdirSync(spool).filter(name => /^\d+\.json$/.test(name)).sort()[0];
  const file = path.join(spool, queued || `${String(state.epochSeq + 1).padStart(20, "0")}.json`);
  const receipt = queued
    ? JSON.parse(readProtected(file))
    : makeReceipt(c, id, state, payload);
  if (!queued) atomic(file, JSON.stringify(receipt) + "\n");
  try {
    const result = await post(endpoint(c.apiBaseUrl, "/api/telemetry/ingest"), receipt);
    if (!result.ok || !result.receipt?.verification?.status || result.receipt.verification.status !== "verified") throw new Error("server did not verify receipt");
    const hash = result.receipt.verification.receiptHash || receiptHash(signingPayload(receipt));
    atomic(stateFile, JSON.stringify({ epochSeq: receipt.epochSeq, receiptHash: hash }) + "\n");
    fs.unlinkSync(file); return result;
  } catch (error) { throw error; }
}
async function main() {
  const command = process.argv[2];
  if (command === "enroll") {
    if (process.argv[3] !== "--ticket-stdin") throw new Error("ticket must be supplied on protected stdin");
    const ticket = fs.readFileSync(0, "utf8").trim(); await enroll(ticket); return;
  }
  if (command === "run") { for (;;) { try { await sendOnce(); } catch { /* spool remains immutable */ } await new Promise(r => setTimeout(r, 30000)); } }
  throw new Error("usage: pi-fleet-agent enroll --ticket-stdin | run");
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { process.stderr.write(`pi-fleet-agent: ${e.message}\n`); process.exitCode = 1; });