#!/usr/bin/env node
import * as piTelemetryOS from "node:os";
/**
 * Signed GP Pi telemetry agent.  The private key and pending receipts never
 * leave the node; retries replay the exact receipt bytes accepted by signing.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULTS = {
  sovereign: { nodeId: "pi1-sovereign", role: "sovereign", label: "Sovereign Pi" },
  pentest: { nodeId: "pi2-pentesting", role: "pentest", label: "Pentesting Pi" },
};
const root = process.env.PI_FLEET_ROOT || "/var/lib/pi-fleet";
const configFile = process.env.PI_FLEET_CONFIG || "/etc/pi-fleet/agent.json";
const hostReportFile = process.env.NODE_ENV === "test" && process.env.PI_FLEET_HOST_REPORT
  ? process.env.PI_FLEET_HOST_REPORT
  : "/var/lib/pi-fleet/home-network-passive/measurements.json";
const MAX_HOST_REPORT_BYTES = 32 * 1024;
const MAX_HOST_REPORT_AGE_MS = 10 * 60_000;
const surveyDirectory = path.join(root, "marssim-survey");
const surveyFile = path.join(surveyDirectory, "measurements.json");
const keyFile = path.join(root, "identity-ed25519.pem");
const stateFile = path.join(root, "chain.json");
const spool = path.join(root, "spool");
const codebookCacheFile = path.join(root, "codebooks", "active-codebook-v2.json");
const deliveryFile = path.join(root, "delivery.json");
const sendLockFile = path.join(root, "sendOnce.lock");
const sendLockRecoveryFile = path.join(root, "sendOnce.lock-recovery");
const SEND_LOCK_WAIT_MS = 30_000;
const SEND_LOCK_POLL_MS = 25;
const HEARTBEAT_FRESHNESS_MS = 150_000;
export const HEARTBEAT_INTERVAL_MS = 30_000;
export const MIN_RETRY_DELAY_MS = 30_000;
export const MAX_RETRY_DELAY_MS = 5 * 60_000;
export const MAX_SPOOL_RECEIPTS = 512;
export const MAX_SPOOL_BYTES = 64 * 1024 * 1024;
export const LOCAL_EVIDENCE_HOST = process.env.PI_FLEET_LOCAL_HOST || "127.0.0.1";
export const LOCAL_EVIDENCE_PORT = Number(process.env.PI_FLEET_LOCAL_PORT || 8765);
const mode = (file) => fs.statSync(file).mode & 0o777;
let testOwnerOverride = null;
let lastRetryObservation = null;
let telemetryAgentState = "not_started";
let localEvidenceBrowserState = "not_started";
let networkGovernanceObservation = { status: "not_observed" };
const networkEvidenceDir = path.join(root, "network-governance");
export const NETWORK_OBSERVATION_INTERVAL_MS = 2000;
export const MAX_NETWORK_EVENTS = 512;

export function localLinkStates() {
  if (process.platform !== "linux") return {};
  const states = {};
  for (const name of fs.readdirSync("/sys/class/net")) {
    if (name === "lo" || !/^[A-Za-z0-9_.:-]+$/.test(name)) continue;
    const state = fs.readFileSync(`/sys/class/net/${name}/operstate`, "utf8").trim();
    states[name] = ["up", "down", "dormant", "unknown", "lowerlayerdown",
      "notpresent", "testing"].includes(state) ? state : "unknown";
  }
  return states;
}

/** Kernel link/address state is not a reachability or enforcement test. */
export function networkSnapshot(interfaces = os.networkInterfaces(), linkStates = localLinkStates()) {
  const addresses = Object.entries(interfaces).flatMap(([name, entries]) =>
    (entries ?? []).filter(entry => !entry.internal).map(entry => ({
      name, family: entry.family, address: entry.address, cidr: entry.cidr,
    })));
  addresses.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const links = Object.entries(linkStates).sort(([a], [b]) => a.localeCompare(b));
  const activeLinks = links.filter(([, state]) => state === "up").length;
  return {
    status: links.length && !activeLinks ? "no_active_link" :
      (addresses.length ? "address_assigned" : (activeLinks ? "link_up_address_pending" : "no_address")),
    interfaceCount: new Set(addresses.map(entry => entry.name)).size,
    activeLinks, linkStateObserved: links.length > 0,
    fingerprint: crypto.createHash("sha256").update(canonicalJson({ addresses, links })).digest("hex"),
  };
}

/** Immutable, standalone signed observations; deliberately not a Hub admission chain. */
export function recordNetworkObservation(kind, snapshot) {
  const c = cfg();
  // Never generate a replacement identity as a side effect of observation.
  const pem = readProtected(keyFile);
  safeDir(networkEvidenceDir);
  const files = fs.readdirSync(networkEvidenceDir);
  if (files.length >= MAX_NETWORK_EVENTS) throw new Error("network_evidence_capacity");
  const event = {
    format: "GP-PI-NETWORK-OBSERVATION-v1", eventId: crypto.randomUUID(),
    nodeId: c.nodeId, keyId: c.keyId ?? null, observedAt: new Date().toISOString(),
    kind, observation: snapshot,
    policy: "passive-observation-only",
    activeActionsAuthorized: false, hubAdmission: "not_established",
  };
  const signature = crypto.sign(null, Buffer.from(canonicalJson(event)), pem).toString("base64");
  const bytes = `${JSON.stringify({ ...event, signature })}\n`;
  atomic(path.join(networkEvidenceDir, `${String(Date.now()).padStart(16, "0")}-${event.eventId}.json`), bytes);
  networkGovernanceObservation = {
    status: "local_signed_observation",
    eventId: event.eventId, observedAt: event.observedAt, kind,
    observation: snapshot, eventHash: crypto.createHash("sha256").update(bytes).digest("hex"),
    activeActionsAuthorized: false, hubAdmission: "not_established",
  };
  return networkGovernanceObservation;
}

export function createNetworkObserver({
  snapshot = networkSnapshot, record = recordNetworkObservation,
  log = message => process.stderr.write(`${message}\n`),
} = {}) {
  let previous = null;
  let failed = false;
  return () => {
    try {
      const current = snapshot();
      if (!previous || previous.fingerprint !== current.fingerprint || failed) {
        const kind = !previous ? "agent_started" :
          (failed ? "network_observation_resumed" :
          (current.activeLinks > previous.activeLinks ? "network_link_acquired" :
          (current.activeLinks < previous.activeLinks ? "network_link_lost" :
          (current.status === "no_address" ? "network_address_lost" :
            (previous.status === "no_address" ? "network_address_acquired" : "network_address_changed")))));
        record(kind, current);
        previous = current; // Only advance after durable evidence was retained.
        failed = false;
      }
    } catch {
      networkGovernanceObservation = { status: "unavailable", activeActionsAuthorized: false };
      if (!failed) log("pi-fleet-agent: local network governance evidence unavailable; telemetry remains independent");
      failed = true;
    }
  };
}

export function startNetworkObserver() {
  const observe = createNetworkObserver();
  observe();
  const timer = setInterval(observe, NETWORK_OBSERVATION_INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}

export function networkEvidenceStatus() {
  if (!fs.existsSync(networkEvidenceDir)) return { status: "not_observed" };
  safeDir(networkEvidenceDir);
  const entries = fs.readdirSync(networkEvidenceDir);
  const files = entries.filter(name => /^\d{16}-[a-f0-9-]+\.json$/.test(name)).sort();
  if (!files.length) return {
    status: entries.length ? "unavailable" : "not_observed",
    retainedEvents: 0, latestLocallyVerified: false,
    capacityReached: entries.length >= MAX_NETWORK_EVENTS,
    unrecognizedEntries: entries.length,
  };
  if (files.length > MAX_NETWORK_EVENTS) throw new Error("network_evidence_capacity");
  const bytes = readProtected(path.join(networkEvidenceDir, files.at(-1)));
  const { signature, ...event } = JSON.parse(bytes);
  const c = cfg();
  const valid = event.nodeId === c.nodeId && event.keyId === (c.keyId ?? null) &&
    crypto.verify(null, Buffer.from(canonicalJson(event)),
      crypto.createPublicKey(readProtected(keyFile)), Buffer.from(signature, "base64"));
  if (!valid) throw new Error("network_evidence_signature_invalid");
  return {
    status: "local_signed_observation", retainedEvents: files.length,
    latestLocallyVerified: true, observedAt: event.observedAt,
    kind: event.kind, observation: event.observation,
    activeActionsAuthorized: false, hubAdmission: "not_established",
    capacityReached: entries.length >= MAX_NETWORK_EVENTS,
    unrecognizedEntries: entries.length - files.length,
  };
}

const NETWORK_EVENT_NAME = /^\d{16}-[a-f0-9-]+\.json$/;
const networkArchivePayload = manifest => `GP-PI-NETWORK-ARCHIVE-v1\0${canonicalJson(manifest)}`;
function verifyNetworkEventBytes(bytes, config, publicKey) {
  const { signature, ...event } = JSON.parse(bytes);
  if (event.format !== "GP-PI-NETWORK-OBSERVATION-v1" ||
      event.nodeId !== config.nodeId || event.keyId !== (config.keyId ?? null) ||
      !crypto.verify(null, Buffer.from(canonicalJson(event)), publicKey, Buffer.from(signature, "base64"))) {
    throw new Error("network_evidence_signature_invalid");
  }
}
function archiveDirectory(destination) {
  if (!path.isAbsolute(destination)) throw new Error("archive destination must be absolute");
  const normalized = path.resolve(destination);
  const relative = path.relative(root, normalized);
  const outsideState = relative === ".." || relative.startsWith(`..${path.sep}`);
  if (normalized !== destination || path.dirname(normalized) === normalized ||
      !outsideState) {
    throw new Error("archive must be outside the live agent state directory");
  }
  const parent = path.dirname(normalized);
  // Do not follow a link or silently chmod an operator-supplied ancestor.
  if (fs.realpathSync(parent) !== parent) throw new Error("archive parent must be canonical");
  const stat = fs.lstatSync(parent);
  if (!stat.isDirectory() || stat.uid !== expectedOwner().uid || (stat.mode & 0o777) !== 0o700) {
    throw new Error("archive parent must already be private and owned by the agent operator");
  }
  return normalized;
}

/** Export first; no live evidence is removed by this operation. */
export function archiveNetworkEvidence(destination) {
  const target = archiveDirectory(destination);
  if (fs.existsSync(target)) throw new Error("archive destination already exists; choose a new directory");
  safeDir(networkEvidenceDir);
  const names = fs.readdirSync(networkEvidenceDir).sort();
  if (!names.length || names.length > MAX_NETWORK_EVENTS || names.some(name => !NETWORK_EVENT_NAME.test(name))) {
    throw new Error("network evidence inventory requires review; no archive created");
  }
  const config = cfg();
  const pem = readProtected(keyFile), publicKey = crypto.createPublicKey(pem);
  fs.mkdirSync(target, { mode: 0o700 });
  fsyncDirectory(path.dirname(target));
  const entries = [];
  for (const name of names) {
    const bytes = readProtected(path.join(networkEvidenceDir, name));
    verifyNetworkEventBytes(bytes, config, publicKey);
    atomic(path.join(target, name), bytes);
    if (readProtected(path.join(target, name)) !== bytes) throw new Error("archive readback failed");
    entries.push({ name, sha256: crypto.createHash("sha256").update(bytes).digest("hex") });
  }
  const manifest = {
    format: "GP-PI-NETWORK-ARCHIVE-v1", nodeId: config.nodeId, keyId: config.keyId ?? null,
    createdAt: new Date().toISOString(), entries,
    authority: "local-retention-only", hubAdmission: "not_established",
  };
  const signature = crypto.sign(null, Buffer.from(networkArchivePayload(manifest)), pem).toString("base64");
  atomic(path.join(target, "manifest.json"), `${JSON.stringify({ ...manifest, signature })}\n`);
  return { archivedEvents: entries.length, liveEventsRemoved: 0, hubAdmission: "not_established" };
}

/** Explicit reclamation only after the complete signed archive has been reverified. */
export function pruneArchivedNetworkEvidence(destination, confirmation) {
  if (confirmation !== "--confirm-archived") throw new Error("explicit --confirm-archived required");
  const target = archiveDirectory(destination);
  const targetStat = fs.lstatSync(target);
  if (!targetStat.isDirectory() || targetStat.isSymbolicLink() ||
      targetStat.uid !== expectedOwner().uid || (targetStat.mode & 0o777) !== 0o700) {
    throw new Error("unsafe archive directory");
  }
  const { signature, ...manifest } = JSON.parse(readProtected(path.join(target, "manifest.json")));
  const config = cfg(), publicKey = crypto.createPublicKey(readProtected(keyFile));
  if (manifest.format !== "GP-PI-NETWORK-ARCHIVE-v1" || manifest.nodeId !== config.nodeId ||
      manifest.keyId !== (config.keyId ?? null) ||
      !Array.isArray(manifest.entries) || !manifest.entries.length || manifest.entries.length > MAX_NETWORK_EVENTS ||
      new Set(manifest.entries.map(entry => entry.name)).size !== manifest.entries.length ||
      !crypto.verify(null, Buffer.from(networkArchivePayload(manifest)), publicKey, Buffer.from(signature, "base64"))) {
    throw new Error("network archive manifest invalid");
  }
  const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
  // Validate the entire archive and every still-present source before removing anything.
  for (const entry of manifest.entries) {
    if (!NETWORK_EVENT_NAME.test(entry.name) || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error("unsafe network archive entry");
    }
    const bytes = readProtected(path.join(target, entry.name));
    verifyNetworkEventBytes(bytes, config, publicKey);
    if (digest(bytes) !== entry.sha256) throw new Error("network archive hash mismatch");
    const source = path.join(networkEvidenceDir, entry.name);
    if (fs.existsSync(source) && digest(readProtected(source)) !== entry.sha256) {
      throw new Error("live evidence changed; no pruning authorized");
    }
  }
  let removed = 0;
  for (const entry of manifest.entries) {
    const source = path.join(networkEvidenceDir, entry.name);
    if (!fs.existsSync(source)) continue; // Resume interrupted reclamation safely.
    if (digest(readProtected(source)) !== entry.sha256) throw new Error("live evidence changed during pruning");
    fs.unlinkSync(source);
    removed++;
  }
  fsyncDirectory(networkEvidenceDir);
  return { liveEventsRemoved: removed, archiveVerified: true, hubAdmission: "not_established" };
}
const expectedOwner = () => testOwnerOverride || { uid: 0, gid: 0 };
export function enableTestOwnerOverride() {
  if (process.env.NODE_ENV !== "test") throw new Error("test owner override is unavailable outside tests");
  testOwnerOverride = { uid: process.getuid?.() ?? 0, gid: process.getgid?.() ?? 0 };
}
const safeDir = (dir) => {
  const owner = expectedOwner();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chownSync(dir, owner.uid, owner.gid);
  fs.chmodSync(dir, 0o700);
};
function fsyncDirectory(dir) {
  const fd = fs.openSync(dir, fs.constants.O_RDONLY);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
const atomic = (file, text) => {
  const parent = path.dirname(file);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, "wx", 0o600);
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  const owner = expectedOwner();
  fs.chownSync(tmp, owner.uid, owner.gid);
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, file);
  fsyncDirectory(parent);
};
export const readProtected = (file) => {
  const s = fs.lstatSync(file);
  if (!s.isFile() || s.isSymbolicLink() || s.uid !== expectedOwner().uid || mode(file) !== 0o600) {
    throw new Error(`unsafe protected file: ${file}`);
  }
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
  if (typeof url !== "string" || url !== url.trim() || /[\\\x00-\x20]/.test(url)) {
    throw new Error("invalid API base URL");
  }
  let u; try { u = new URL(url); } catch { throw new Error("invalid API base URL"); }
  let decodedPath;
  try { decodedPath = decodeURIComponent(u.pathname); } catch { throw new Error("invalid API base path"); }
  if (u.username || u.password || u.search || u.hash ||
      /(?:^|\/)api\/?$/i.test(decodedPath) ||
      decodedPath.includes("//") || /%2f|%5c/i.test(u.pathname)) {
    throw new Error("API upstream base must not contain credentials, query, fragment, ambiguous separators or a terminal /api");
  }
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new Error("Hub TLS verification must remain enabled");
  }
  if (u.protocol === "https:") return url;
  const octets = u.hostname.split(".").map(Number);
  const ipv4 = octets.length === 4 && octets.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
  const privateIp = u.hostname === "localhost" || (ipv4 &&
    (octets[0] === 127 || octets[0] === 10 ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)));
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
  if (c.reportingMigration !== undefined &&
      (!c.reportingMigration || typeof c.reportingMigration !== "object" ||
        c.reportingMigration.to !== c.apiBaseUrl ||
        typeof c.reportingMigration.from !== "string" ||
        !Number.isFinite(Date.parse(c.reportingMigration.changedAt)))) {
    throw new Error("invalid retained reporting migration metadata");
  }
  if (c.homeId !== undefined && (c.role !== "sovereign" || !validHomeId(c.homeId))) throw new Error("invalid office Home ID in agent configuration");
  if (c.includeHostDiagnostics !== undefined &&
      (typeof c.includeHostDiagnostics !== "boolean" || c.role !== "sovereign")) {
    throw new Error("host diagnostics opt-in is valid only for a Sovereign Pi");
  }
  assertApiUrl(c.apiBaseUrl); return c;
}
export const validHomeId = (value) => typeof value === "string" && /^[A-Za-z0-9._:-]{2,128}$/.test(value);
export function withHomeId(config, homeId) {
  if (config.role !== "sovereign" || !validHomeId(homeId)) throw new Error("a valid Home ID can only be set on a Sovereign Pi");
  return { ...config, homeId };
}
export function setHomeId(homeId) {
  if (process.getuid?.() !== 0) throw new Error("set-home-id must be run as root on the physical Pi");
  const c = cfg();
  atomic(configFile, JSON.stringify(withHomeId(c, homeId)) + "\n");
}
export function setHostDiagnostics(enabled) {
  if (process.getuid?.() !== 0) throw new Error("set-host-diagnostics must be run as root on the physical Pi");
  if (enabled !== "on" && enabled !== "off") throw new Error("usage: set-host-diagnostics on|off");
  const c = cfg();
  if (c.role !== "sovereign") throw new Error("host diagnostics are only available on Sovereign Pi");
  if (enabled === "on" && !readHostDiagnostics().hostDiagnostics) {
    throw new Error("a fresh, protected passive collector report is required before enabling host diagnostics");
  }
  atomic(configFile, JSON.stringify({ ...c, includeHostDiagnostics: enabled === "on" }) + "\n");
}
const byteCount = v => Number.isSafeInteger(v) && v >= 0;
export function readHostDiagnostics(now = Date.now()) {
  try {
    const directory = path.dirname(hostReportFile);
    const dir = fs.lstatSync(directory);
    if (!dir.isDirectory() || dir.isSymbolicLink() ||
        dir.uid !== expectedOwner().uid || (dir.mode & 0o777) !== 0o700) {
      return { hostDiagnosticsStatus: "unsafe_report_directory" };
    }
    const stat = fs.lstatSync(hostReportFile);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_HOST_REPORT_BYTES ||
        stat.uid !== expectedOwner().uid || (stat.mode & 0o777) !== 0o600) {
      return { hostDiagnosticsStatus: "unsafe_report_file" };
    }
    const report = JSON.parse(readProtected(hostReportFile));
    const timestamp = Date.parse(report?.observedAt);
    const host = report?.host;
    const memory = host?.memory, disk = host?.rootFilesystem;
    if (report?.schemaVersion !== 1 || report?.source !== "local_host_diagnostics" ||
        typeof report.observedAt !== "string" || !Number.isFinite(timestamp) ||
        timestamp > now + 30_000 || now - timestamp > MAX_HOST_REPORT_AGE_MS ||
        stat.mtimeMs + 30_000 < timestamp ||
        !byteCount(memory?.totalBytes) || !memory.totalBytes ||
        !byteCount(memory?.freeBytes) || memory.freeBytes > memory.totalBytes ||
        !byteCount(disk?.totalBytes) || !disk.totalBytes ||
        !byteCount(disk?.availableBytes) || disk.availableBytes > disk.totalBytes ||
        !byteCount(host?.uptimeSeconds) ||
        (host?.interfaces?.available !== false &&
          (host?.interfaces?.trafficSource !== "local_kernel_interface_counters_since_boot" ||
            !Array.isArray(host.interfaces.names) || host.interfaces.names.length > 32))) {
      return { hostDiagnosticsStatus: "invalid_or_stale_report" };
    }
    const names = [];
    for (const entry of host.interfaces.available === false ? [] : host.interfaces.names) {
      if (typeof entry?.name !== "string" || !/^[A-Za-z0-9_.:-]{1,32}$/.test(entry.name) ||
          (entry.rxBytes !== null && !byteCount(entry.rxBytes)) ||
          (entry.txBytes !== null && !byteCount(entry.txBytes))) {
        return { hostDiagnosticsStatus: "invalid_or_stale_report" };
      }
      names.push({ name: entry.name, rxBytes: entry.rxBytes, txBytes: entry.txBytes });
    }
    const thermal = host.thermalZone0?.valueC;
    if (thermal !== null && (typeof thermal !== "number" || !Number.isFinite(thermal) ||
        thermal < -40 || thermal > 150)) return { hostDiagnosticsStatus: "invalid_or_stale_report" };
    // Never transport the neighbour cache, IP addresses, arbitrary report fields,
    // or a claimed instrument reading through this host-only path.
    return { hostDiagnostics: {
      schemaVersion: 1, source: "local_host_diagnostics", observedAt: report.observedAt,
      host: {
        uptimeSeconds: host.uptimeSeconds,
        memory: { totalBytes: memory.totalBytes, freeBytes: memory.freeBytes },
        rootFilesystem: { totalBytes: disk.totalBytes, availableBytes: disk.availableBytes },
        thermalZone0: { valueC: thermal },
        interfaces: host.interfaces.available === false
          ? { available: false } : { trafficSource: host.interfaces.trafficSource, names },
      },
    } };
  } catch {
    return { hostDiagnosticsStatus: "report_unavailable" };
  }
}
function surveyDir() {
  if (!fs.existsSync(surveyDirectory)) fs.mkdirSync(surveyDirectory, { mode: 0o700 });
  const stat = fs.lstatSync(surveyDirectory);
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      stat.uid !== expectedOwner().uid || (stat.mode & 0o777) !== 0o700) {
    throw new Error("unsafe MARSSIM survey directory");
  }
}
export function normalizedSurvey(value, sourceHash) {
  const label = text => typeof text === "string" && /^[A-Za-z0-9 _./:-]{2,100}$/.test(text);
  const iso = text => typeof text === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(text) &&
    Number.isFinite(Date.parse(text));
  const instrument = value?.instrument;
  if (value?.schemaVersion !== 1 || value?.unit !== "dpm/100cm2" ||
      typeof value.surveyUnitId !== "string" || !/^[\w .:/-]{1,100}$/.test(value.surveyUnitId) ||
      typeof value.nuclide !== "string" || !/^[A-Za-z0-9-]{2,30}$/.test(value.nuclide) ||
      !label(instrument?.manufacturer) || !label(instrument?.model) || !label(instrument?.serial) ||
      !label(instrument?.calibrationRecordId) || !iso(instrument?.calibratedAt) ||
      !iso(instrument?.calibrationValidUntil) ||
      Date.parse(instrument.calibrationValidUntil) <= Date.parse(instrument.calibratedAt) ||
      !Array.isArray(value.readings) || value.readings.length < 6 || value.readings.length > 200) {
    throw new Error("invalid MARSSIM dataset, units or instrument reference");
  }
  const counts = { reference: 0, survey: 0 };
  const readings = value.readings.map(row => {
    if (row?.kind !== "reference" && row?.kind !== "survey") throw new Error("invalid MARSSIM reading kind");
    if (typeof row.value !== "number" || !Number.isFinite(row.value) ||
        row.value < 0 || row.value > 1e9 || !iso(row.recordedAt) ||
        Date.parse(row.recordedAt) < Date.parse(instrument.calibratedAt) ||
        Date.parse(row.recordedAt) > Date.parse(instrument.calibrationValidUntil)) {
      throw new Error("invalid MARSSIM reading or calibration-window claim");
    }
    counts[row.kind]++;
    return { kind: row.kind, value: row.value, recordedAt: row.recordedAt };
  });
  if (counts.reference < 3 || counts.survey < 3) throw new Error("MARSSIM WRS needs three reference and three survey readings");
  return {
    schemaVersion: 1, surveyUnitId: value.surveyUnitId, nuclide: value.nuclide,
    unit: "dpm/100cm2",
    instrument: {
      manufacturer: instrument.manufacturer, model: instrument.model,
      serial: instrument.serial, calibrationRecordId: instrument.calibrationRecordId,
      calibratedAt: instrument.calibratedAt, calibrationValidUntil: instrument.calibrationValidUntil,
    },
    readings, source: { method: "operator_imported_json", sha256: sourceHash },
  };
}
export function assertSurveySlotAvailable(previousHash, acknowledgedHash) {
  if (previousHash !== null && previousHash !== acknowledgedHash) {
    throw new Error("prior MARSSIM import awaits a verified signed receipt; retry after acknowledgement");
  }
}
export async function importMarssimSurvey(sourceFile) {
  if (process.getuid?.() !== 0) throw new Error("import-marssim-survey must run as root on the Pi");
  const c = cfg();
  if (c.role !== "sovereign" || !c.enrolled) throw new Error("MARSSIM survey imports require an enrolled Sovereign Pi");
  const stat = fs.lstatSync(sourceFile);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024) throw new Error("unsafe MARSSIM import file");
  const raw = readProtected(sourceFile);
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  const normalized = normalizedSurvey(JSON.parse(raw), hash);
  const releaseLock = await acquireSendLock();
  try {
    surveyDir();
    safeDir(spool);
    const state = fs.existsSync(stateFile) ? JSON.parse(readProtected(stateFile)) : {};
    const prior = fs.existsSync(surveyFile) ? JSON.parse(readProtected(surveyFile)) : null;
    if (prior && (typeof prior.source?.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(prior.source.sha256))) throw new Error("unsafe previous MARSSIM import");
    assertSurveySlotAvailable(prior?.source?.sha256 ?? null, state.lastSurveyDigest ?? null);
    const queued = fs.readdirSync(spool).filter(name => /^\d+\.json$/.test(name));
    for (const file of queued) {
      const packet = JSON.parse(readProtected(path.join(spool, file)));
      if (packet.payload?.calculatorMeasurements) {
        throw new Error("prior MARSSIM signed receipt is still queued; retry after acknowledgement");
      }
    }
    atomic(surveyFile, JSON.stringify(normalized) + "\n");
    return { surveyUnitId: normalized.surveyUnitId, readings: normalized.readings.length,
      sourceSha256: hash, status: "awaiting_signed_receipt" };
  } finally {
    releaseLock();
  }
}
function pendingMarssimSurvey(lastSurveyDigest) {
  try {
    surveyDir();
    const stat = fs.lstatSync(surveyFile);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024) {
      return { surveyStatus: "unsafe_import" };
    }
    const data = JSON.parse(readProtected(surveyFile));
    const hash = data?.source?.sha256;
    if (typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) return { surveyStatus: "invalid_import" };
    const normalized = normalizedSurvey(data, hash);
    if (hash === lastSurveyDigest) return {};
    return { calculatorMeasurements: normalized };
  } catch {
    return { surveyStatus: "import_unavailable" };
  }
}
async function post(url, body, headers = {}) {
  const r = await fetch(url, { method: "POST", redirect: "error", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  if (r.redirected || (r.status >= 300 && r.status < 400)) throw new Error("Hub redirects are not permitted");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    // Never reflect arbitrary peer text: it may contain credentials or payloads.
    const error = new Error(`HTTP ${r.status}: request failed`);
    error.name = "ApiResponseError";
    error.status = r.status;
    throw error;
  }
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
export function isNetworkFailure(error) {
  const codes = new Set(["ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "EHOSTUNREACH",
    "EAI_AGAIN", "ENOTFOUND", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"]);
  for (let current = error; current; current = current.cause) {
    if (current.name === "ApiResponseError" && current.status >= 500) return true;
    if (current.name === "AbortError" || current.name === "TimeoutError" ||
        (typeof current.code === "string" && codes.has(current.code))) return true;
  }
  // Node fetch also uses TypeError("fetch failed") for TLS verification failures.
  // Unknown causes must not be disguised as an offline network interruption.
  return error instanceof TypeError && !error.cause && /fetch failed/i.test(error.message);
}
export class SpoolCapacityError extends Error {
  constructor(message) {
    super(message);
    this.name = "SpoolCapacityError";
  }
}
export function spoolUsage(directory = spool) {
  const names = fs.readdirSync(directory).filter(name => /^\d+\.json$/.test(name));
  let bytes = 0;
  for (const name of names) {
    const file = path.join(directory, name);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.uid !== expectedOwner().uid || mode(file) !== 0o600) {
      throw new Error(`unsafe queued receipt: ${file}`);
    }
    bytes += stat.size;
  }
  return { receipts: names.length, bytes };
}
export function assertSpoolCapacity(directory = spool, incomingBytes = 0) {
  const usage = spoolUsage(directory);
  if (usage.receipts >= MAX_SPOOL_RECEIPTS || usage.bytes + incomingBytes > MAX_SPOOL_BYTES) {
    throw new SpoolCapacityError(
      `signed receipt spool is full (${usage.receipts}/${MAX_SPOOL_RECEIPTS} receipts, ${usage.bytes}/${MAX_SPOOL_BYTES} bytes); no heartbeat was discarded`,
    );
  }
  return usage;
}
function currentProcessIdentity(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const endOfCommand = stat.lastIndexOf(")");
    if (endOfCommand < 0) return null;
    const fields = stat.slice(endOfCommand + 1).trim().split(/\s+/);
    const startTime = fields[19];
    const bootId = fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
    if (!startTime || !bootId) return null;
    return { startTime, bootId };
  } catch {
    return null;
  }
}
function readLockOwner(file) {
  try {
    const stat = fs.lstatSync(file);
    if (stat.uid !== expectedOwner().uid) {
      throw new Error(`unsafe lock owner: ${file}`);
    }
    let bytes;
    if (stat.isSymbolicLink()) {
      bytes = fs.readlinkSync(file);
    } else if (stat.isFile() && mode(file) === 0o600) {
      // Read files written by versions predating atomic symlink lock creation.
      bytes = fs.readFileSync(file, "utf8");
    } else {
      throw new Error(`unsafe lock owner: ${file}`);
    }
    const owner = JSON.parse(bytes);
    if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0 ||
        typeof owner.token !== "string" || owner.token.length === 0) {
      throw new Error(`malformed lock owner at ${file}; inspect and remove it only after confirming no pi-fleet-agent send is running`);
    }
    return { owner, stat };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    if (error instanceof SyntaxError) {
      throw new Error(`malformed lock at ${file}; inspect and remove it only after confirming no pi-fleet-agent send is running`);
    }
    throw error;
  }
}
function lockOwnerStatus(owner) {
  try {
    process.kill(owner.pid, 0);
  } catch (error) {
    // ESRCH is the only proof that a recorded process is gone.
    return error.code === "ESRCH" ? "stale" : "ambiguous";
  }
  const identity = currentProcessIdentity(owner.pid);
  if (!identity) return "ambiguous";
  // Old-format live owners cannot be distinguished from a reused PID. Never
  // guess: an operator can inspect the lock and running process explicitly.
  if (typeof owner.startTime !== "string" || typeof owner.bootId !== "string") return "ambiguous";
  return identity.startTime === owner.startTime && identity.bootId === owner.bootId
    ? "alive"
    : "stale";
}
const lockHelp = file =>
  `cannot safely recover ${file}; inspect its owner and remove the lock only after confirming no pi-fleet-agent send is running`;
function removeObservedLock(file, observed) {
  const current = readLockOwner(file);
  if (!current || current.stat.dev !== observed.stat.dev ||
      current.stat.ino !== observed.stat.ino) return false;
  fs.unlinkSync(file);
  fsyncDirectory(root);
  return true;
}
function newLockOwner(token = crypto.randomUUID()) {
  const identity = currentProcessIdentity(process.pid);
  if (!identity) throw new Error("cannot determine this process identity for the send lock");
  return { pid: process.pid, token, ...identity };
}
function createLockLink(file, owner) {
  // symlink creation is atomic and includes the complete owner record. Unlike
  // O_EXCL followed by write, SIGKILL cannot leave an ownerless lock.
  fs.symlinkSync(JSON.stringify(owner), file);
  fsyncDirectory(root);
}
function acquireRecoveryLock() {
  const recoveryOwner = newLockOwner();
  while (true) {
    try {
      createLockLink(sendLockRecoveryFile, recoveryOwner);
      const stat = fs.lstatSync(sendLockRecoveryFile);
      return () => {
        const current = readLockOwner(sendLockRecoveryFile);
        if (current?.stat.dev === stat.dev && current.stat.ino === stat.ino &&
            current.owner.token === recoveryOwner.token) {
          fs.unlinkSync(sendLockRecoveryFile);
          fsyncDirectory(root);
        }
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    const observed = readLockOwner(sendLockRecoveryFile);
    if (!observed) continue;
    const status = lockOwnerStatus(observed.owner);
    if (status === "alive") return null;
    if (status === "ambiguous") throw new Error(lockHelp(sendLockRecoveryFile));
    removeObservedLock(sendLockRecoveryFile, observed);
  }
}
function removeStaleSendLock() {
  const observed = readLockOwner(sendLockFile);
  if (!observed) return false;
  const status = lockOwnerStatus(observed.owner);
  if (status === "alive") return false;
  if (status === "ambiguous") throw new Error(lockHelp(sendLockFile));
  const releaseRecovery = acquireRecoveryLock();
  if (!releaseRecovery) return false;
  try {
    const current = readLockOwner(sendLockFile);
    if (!current || current.stat.dev !== observed.stat.dev ||
        current.stat.ino !== observed.stat.ino ||
        current.owner.token !== observed.owner.token) return false;
    const currentStatus = lockOwnerStatus(current.owner);
    if (currentStatus === "ambiguous") throw new Error(lockHelp(sendLockFile));
    if (currentStatus !== "stale") return false;
    return removeObservedLock(sendLockFile, current);
  } finally {
    releaseRecovery();
  }
}
async function acquireSendLock() {
  safeDir(root);
  const deadline = Date.now() + SEND_LOCK_WAIT_MS;
  const token = crypto.randomUUID();
  const owner = newLockOwner(token);
  while (true) {
    try {
      createLockLink(sendLockFile, owner);
      const stat = fs.lstatSync(sendLockFile);
      return () => {
        const current = readLockOwner(sendLockFile);
        if (current?.stat.dev === stat.dev && current.stat.ino === stat.ino &&
            current.owner.pid === process.pid && current.owner.token === token) {
          fs.unlinkSync(sendLockFile);
          fsyncDirectory(root);
        }
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (removeStaleSendLock()) continue;
      if (Date.now() >= deadline) {
        throw new Error("timed out waiting for another pi-fleet-agent sendOnce invocation; inspect sendOnce.lock and sendOnce.lock-recovery before retrying");
      }
      await new Promise(resolve => setTimeout(resolve, SEND_LOCK_POLL_MS));
    }
  }
}
/** NC2-LZ77-v2 binary wire encoder. Drift-tested against the SDK implementation.
 * Runs in the source agent, never in a Hub proxy or browser. Small/incompressible
 * inputs retain an explicit raw-passthrough strategy; savings may be negative.
 */
export function encodePiTelemetryBytes(src) {
  if (!Buffer.isBuffer(src) || !src.length || src.length > 262144) throw Error("pi_telemetry_input_bound");
  const head = new Int32Array(65536).fill(-1), chain = new Int32Array(src.length).fill(-1), out = [];
  const index = i => (((src[i] * 2654435761) ^ (src[i+1] * 2246822519) ^ (src[i+2] * 3266489917)) >>> 0) & 65535;
  let i = 0;
  while (i < src.length) {
    let length = 0, offset = 0;
    if (i + 2 < src.length) {
      const h = index(i); let pos = head[h], hops = 0;
      while (pos >= 0 && i-pos <= 32768 && hops++ < 32) {
        let n = 0;
        while (n < Math.min(255, src.length-i) && src[pos+n] === src[i+n]) n++;
        if (n > length) { length = n; offset = i-pos; }
        pos = chain[pos];
      }
      chain[i] = head[h]; head[h] = i;
    }
    if (length >= 3) {
      out.push(254, offset >> 8, offset & 255, length);
      for (let k=1; k<length && i+k+2<src.length; k++) {
        const h = index(i+k); chain[i+k] = head[h]; head[h] = i+k;
      }
      i += length;
    } else {
      if (src[i] === 254) out.push(254, 0, 0); else out.push(src[i]);
      i++;
    }
  }
  return out.length >= src.length ? { strategy: "raw-passthrough", bytes: Buffer.from(src) }
    : { strategy: "packed", bytes: Buffer.from(out) };
}

const VALID_PIPELINE_MODES = new Set(["on", "passthrough", "off"]);

export function sanitizePipelineControl(raw, fallback = null) {
  if (!raw || typeof raw !== "object") return fallback;
  const mode = typeof raw.mode === "string" ? raw.mode.trim().toLowerCase() : "";
  if (!VALID_PIPELINE_MODES.has(mode)) return fallback;
  const source = raw.source === "node_override" || raw.source === "fleet_master" || raw.source === "default"
    ? raw.source : "fleet_master";
  const receiptHash = typeof raw.receiptHash === "string" && raw.receiptHash.length <= 128
    ? raw.receiptHash : "unknown";
  const updatedAt = typeof raw.updatedAt === "string" && raw.updatedAt.length <= 64
    ? raw.updatedAt : new Date().toISOString();
  return {
    mode,
    source,
    receiptHash,
    updatedAt,
    receivedAt: new Date().toISOString(),
  };
}

/**
 * Cryptographically verify a Hub-signed Ed25519 acknowledgement envelope against
 * a pinned Hub public key PEM (`hubAckPublicKeyPem` in agent.json).
 */
export function verifyHubAckEnvelope(hubAck, publicKeyPem, expected) {
  try {
    if (!hubAck || hubAck.schema !== "gp.hub.ack.v1" || hubAck.algorithm !== "Ed25519") return false;
    if (!publicKeyPem || typeof publicKeyPem !== "string") return false;
    const expectedFp = crypto.createHash("sha256").update(publicKeyPem).digest("hex");
    if (hubAck.hubKeyFingerprint !== expectedFp) return false;
    const p = hubAck.payload;
    if (!p || p.nodeId !== expected.nodeId || p.epochSeq !== expected.epochSeq ||
        p.receiptHash !== expected.receiptHash || p.accepted !== true) {
      return false;
    }
    const signingBytes = Buffer.from(`GP-HUB-ACK-v1\0${canonicalJson(p)}`, "utf8");
    return crypto.verify(null, signingBytes, publicKeyPem, Buffer.from(hubAck.signature, "base64"));
  } catch {
    return false;
  }
}

/**
 * Verify a Hub-distributed PCM4 Codebook Full v2 bundle locally on Pi 1 using
 * the node's independently pinned `codebookSignerPublicKeyPem` (Ed25519 SPKI).
 * Fail-closed: rejects unsigned, tampered, wrong-signer, or non-v2 artifacts.
 */
export function verifySyncedCodebookRecord(record, signerPublicKeyPem) {
  try {
    if (!record || typeof record !== "object") return { ok: false, reason: "missing_record" };
    if (!signerPublicKeyPem || typeof signerPublicKeyPem !== "string" || /PRIVATE KEY/i.test(signerPublicKeyPem)) {
      return { ok: false, reason: "invalid_pinned_public_key" };
    }
    if (!/^[a-f0-9]{64}$/.test(record.artifactDigest ?? "")) return { ok: false, reason: "invalid_digest" };
    if (record.state !== "active_evaluation" && record.state !== "production") {
      return { ok: false, reason: "ineligible_state" };
    }
    if (record.artifact?.version !== "2" || !Array.isArray(record.artifact?.entries)) {
      return { ok: false, reason: "invalid_v2_artifact" };
    }
    if (record.artifact.artifactDigest !== record.artifactDigest) {
      return { ok: false, reason: "artifact_digest_mismatch" };
    }
    const key = crypto.createPublicKey(signerPublicKeyPem.trim());
    if (key.asymmetricKeyType !== "ed25519") return { ok: false, reason: "non_ed25519_key" };
    const der = key.export({ type: "spki", format: "der" });
    const expectedFp = crypto.createHash("sha256").update(der).digest("hex");
    if (expectedFp !== record.signerFingerprint) {
      return { ok: false, reason: "signer_fingerprint_mismatch" };
    }
    const rawSig = String(record.signature ?? "").trim();
    const sigBytes = /^[a-f0-9]{128}$/i.test(rawSig)
      ? Buffer.from(rawSig, "hex")
      : Buffer.from(rawSig, "base64");
    if (sigBytes.byteLength !== 64) return { ok: false, reason: "invalid_signature_length" };
    const message = Buffer.from(`nucleus-codebook-v2:${record.artifactDigest}`, "utf8");
    if (!crypto.verify(null, message, key, sigBytes)) {
      return { ok: false, reason: "signature_verification_failed" };
    }
    return {
      ok: true,
      summary: {
        artifactDigest: record.artifactDigest,
        codebookId: String(record.codebookId ?? record.artifact.codebookId ?? "unknown"),
        algorithm: String(record.algorithm ?? record.artifact.algorithm ?? "nucleus-full-v2"),
        state: record.state,
        signerFingerprint: expectedFp,
        entryCount: record.artifact.entries.length,
        verifiedLocally: true,
      },
    };
  } catch {
    return { ok: false, reason: "verification_exception" };
  }
}

async function reconcilePiCodebookSync(c, prevSync, hint) {
  if (c.role !== "sovereign") return prevSync ?? null;
  const pinnedPem = typeof c.codebookSignerPublicKeyPem === "string" ? c.codebookSignerPublicKeyPem.trim() : "";
  if (!pinnedPem) return prevSync ?? null;

  const revoked = Array.isArray(hint?.revokedDigests) ? hint.revokedDigests : [];
  const currentDigest = prevSync?.artifactDigest ?? null;
  if (hint && (hint.activeDigest === null || (currentDigest && revoked.includes(currentDigest)))) {
    try { if (fs.existsSync(codebookCacheFile)) fs.unlinkSync(codebookCacheFile); } catch {}
    return {
      status: currentDigest && revoked.includes(currentDigest) ? "revoked_fallback_nc2" : "none_active_nc2",
      artifactDigest: null,
      verifiedLocally: false,
      updatedAt: new Date().toISOString(),
    };
  }

  const targetDigest = typeof hint?.activeDigest === "string" ? hint.activeDigest : null;
  if (!targetDigest) return prevSync ?? null;
  if (prevSync?.status === "synced" && currentDigest === targetDigest && fs.existsSync(codebookCacheFile)) {
    return prevSync;
  }

  try {
    const res = await fetch(endpoint(c.apiBaseUrl, "/api/telemetry/codebook-sync"), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return prevSync ?? null;
    const bundle = await res.json();
    if (!bundle?.active) return prevSync ?? null;
    const check = verifySyncedCodebookRecord(bundle.active, pinnedPem);
    if (!check.ok) {
      return {
        status: "rejected_untrusted",
        reason: check.reason,
        artifactDigest: null,
        verifiedLocally: false,
        updatedAt: new Date().toISOString(),
      };
    }
    safeDir(path.dirname(codebookCacheFile));
    atomic(codebookCacheFile, `${JSON.stringify(bundle.active, null, 2)}\n`);
    return {
      status: "synced",
      ...check.summary,
      syncedAt: new Date().toISOString(),
    };
  } catch {
    return prevSync ?? null;
  }
}

const ALLOWED_SENSOR_KEYS = [
  "sensor_value", "dose_rate_mr_hr", "cpm", "temp_c",
  "voltage_v", "pressure_kpa", "vibration_g", "rssi_dbm",
];

/**
 * Bounded, real-hardware sensor pulse collector for Sovereign Pi 1.
 * Reads Linux thermal zone + memory/CPU utilization plus optional local drop-file
 * (`PI_FLEET_SENSOR_FILE` or `/var/lib/pi-fleet/sensors/latest.json`) for external
 * radiation/environmental probes. Never fabricates readings.
 */
export function readPiSensorPulses() {
  const pulses = {};
  try {
    if (fs.existsSync("/sys/class/thermal/thermal_zone0/temp")) {
      const raw = Number(fs.readFileSync("/sys/class/thermal/thermal_zone0/temp", "utf8").trim());
      if (Number.isFinite(raw) && raw > 0 && raw < 150_000) {
        pulses.cpu_temp_c = Number((raw / 1000).toFixed(2));
      }
    }
  } catch { /* thermal sysfs unavailable on container/non-Pi host */ }

  const totalMem = piTelemetryOS.totalmem();
  const freeMem = piTelemetryOS.freemem();
  if (totalMem > 0) {
    pulses.mem_percent = Number((((totalMem - freeMem) / totalMem) * 100).toFixed(2));
  }
  const load1 = piTelemetryOS.loadavg()?.[0];
  const cpuCount = Math.max(1, piTelemetryOS.cpus()?.length || 1);
  if (typeof load1 === "number" && Number.isFinite(load1)) {
    pulses.cpu_percent = Number(Math.min(100, (load1 / cpuCount) * 100).toFixed(2));
  }

  const sensorFile = process.env.PI_FLEET_SENSOR_FILE || path.join(root, "sensors", "latest.json");
  try {
    if (fs.existsSync(sensorFile)) {
      const stat = fs.statSync(sensorFile);
      if (stat.isFile() && stat.size <= 16_384 && Date.now() - stat.mtimeMs <= 5 * 60_000) {
        const parsed = JSON.parse(fs.readFileSync(sensorFile, "utf8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          for (const key of ALLOWED_SENSOR_KEYS) {
            if (typeof parsed[key] === "number" && Number.isFinite(parsed[key])) {
              pulses[key] = parsed[key];
            }
          }
        }
      }
    }
  } catch { /* ignore unreadable/stale drop-file */ }

  return pulses;
}

export function compressPiOwnTelemetry(payload) {
  if (payload.role !== "sovereign") throw Error("sovereign_pi_telemetry_required");
  // Survey/instrument data is not host telemetry and retains its separate
  // existing approval/custody path. Never substitute Mac or caller-supplied data.
  const { calculatorMeasurements, ...ownTelemetry } = payload;
  const input = Buffer.from(canonicalJson(ownTelemetry), "utf8");
  const encoded = encodePiTelemetryBytes(input);
  const compressionPct = input.length > 0
    ? Number((((input.length - encoded.bytes.length) / input.length) * 100).toFixed(2))
    : 0;
  const sensorScalars = {};
  for (const k of ["cpu_temp_c", "mem_percent", "cpu_percent", ...ALLOWED_SENSOR_KEYS]) {
    if (typeof payload[k] === "number" && Number.isFinite(payload[k])) {
      sensorScalars[k] = payload[k];
    }
  }
  return {
    role: payload.role, label: payload.label, health: payload.health,
    ...sensorScalars,
    compression_pct: compressionPct,
    original_bytes: input.length,
    ...(calculatorMeasurements ? { calculatorMeasurements } : {}),
    nucleusTelemetry: {
      schema: "gp.pi1.telemetry.nc2.v1", profile: "nc2-lz77-v2-binary",
      encoder: "source-node", strategy: encoded.strategy, originalBytes: input.length,
      originalSha256: crypto.createHash("sha256").update(input).digest("hex"),
      encodedSha256: crypto.createHash("sha256").update(encoded.bytes).digest("hex"),
      packed: encoded.bytes.toString("base64"),
    },
  };
}

function makeReceipt(c, id, state, payload) {
  const r = { formatVersion: 1, nodeId: c.nodeId, keyId: c.keyId, algorithm: "Ed25519",
    epochSeq: state.epochSeq + 1, issuedAt: new Date().toISOString(), payload,
    prevReceiptHash: state.receiptHash || "GENESIS" };
  r.signature = crypto.sign(null, Buffer.from(signingPayload(r)), id.pem).toString("base64");
  return r;
}
export async function sendOnce(payload) {
  const releaseLock = await acquireSendLock();
  try {
    return await sendOnceWithLock(payload);
  } finally {
    releaseLock();
  }
}
async function sendOnceWithLock(payload) {
  const c = cfg(), id = identity(); if (!c.enrolled || !c.keyId) throw new Error("agent is not enrolled");
  safeDir(spool);
  const state = fs.existsSync(stateFile) ? JSON.parse(readProtected(stateFile)) : { epochSeq: 0, receiptHash: "GENESIS" };
  const activePipeline = sanitizePipelineControl(state.pipelineControl, null);
  const effectiveMode = activePipeline?.mode ?? "on";
  const pipelineModeAck = activePipeline
    ? { mode: effectiveMode, source: activePipeline.source, policyReceiptHash: activePipeline.receiptHash }
    : undefined;
  const ownObservation = payload === undefined;
  if (ownObservation && c.role === "sovereign" && effectiveMode === "off") {
    payload = {
      role: c.role,
      label: c.label,
      health: "suspended",
      pipelineModeAck,
    };
  }
  payload ??= { role: c.role, label: c.label, health: "ok",
    networkGovernance: networkGovernanceObservation,
    ...(c.homeId ? { homeId: c.homeId } : {}),
    ...(pipelineModeAck ? { pipelineModeAck } : {}),
    ...(c.role === "sovereign" ? {
      ...(c.includeHostDiagnostics === true ? readHostDiagnostics() : { hostDiagnosticsStatus: "disabled" }),
      ...pendingMarssimSurvey(state.lastSurveyDigest),
    } : {}) };
  if (ownObservation && c.role === "sovereign" && effectiveMode !== "off") {
    if (process.platform !== "linux") throw Error("pi1_linux_source_required_no_mac_payload_forwarding");
    Object.assign(payload, readPiSensorPulses());
    payload.sourceNodeObservation = {
      schema: "gp.pi1.agent-host-observation.v1",
      source: "agent-host-os-observation", observedAt: new Date().toISOString(),
      platform: process.platform, arch: process.arch,
      uptimeSeconds: piTelemetryOS.uptime(), loadAverage: piTelemetryOS.loadavg(),
      totalMemoryBytes: piTelemetryOS.totalmem(), freeMemoryBytes: piTelemetryOS.freemem(),
    };
  }
  // Replays send the exact bytes fsynced before the first network attempt.
  const queued = fs.readdirSync(spool).filter(name => /^\d+\.json$/.test(name)).sort()[0];
  let file;
  let receipt;
  let receiptBytes;
  if (queued) {
    file = path.join(spool, queued);
    receiptBytes = readProtected(file);
    receipt = JSON.parse(receiptBytes);
    if (receipt.nodeId !== c.nodeId || receipt.keyId !== c.keyId ||
        !Number.isSafeInteger(receipt.epochSeq) ||
        queued !== `${String(receipt.epochSeq).padStart(20, "0")}.json`) {
      throw new Error("queued signed receipt does not match the configured identity and sequence");
    }
  } else {
    assertSpoolCapacity(spool);
    // Compress every new Pi 1 self-observation when Master Switch mode is "on".
    // In "passthrough", send raw uncompressed telemetry with signed PCM receipt.
    // In "off", send only the minimal suspended heartbeat so the node can resume.
    const activeCodebookSync = state.codebookSync?.status === "synced" && fs.existsSync(codebookCacheFile)
      ? {
          artifactDigest: state.codebookSync.artifactDigest,
          codebookId: state.codebookSync.codebookId,
          state: state.codebookSync.state,
          signerFingerprint: state.codebookSync.signerFingerprint,
          entryCount: state.codebookSync.entryCount,
          verifiedLocally: true,
        }
      : undefined;
    const finalPayload = ownObservation && c.role === "sovereign" && effectiveMode === "on"
      ? {
          ...compressPiOwnTelemetry(payload),
          ...(pipelineModeAck ? { pipelineModeAck } : {}),
          ...(activeCodebookSync ? { activeCodebookSync } : {}),
        }
      : payload;
    receipt = makeReceipt(c, id, state, finalPayload);
    receiptBytes = `${JSON.stringify(receipt)}\n`;
    assertSpoolCapacity(spool, Buffer.byteLength(receiptBytes));
    file = path.join(spool, `${String(receipt.epochSeq).padStart(20, "0")}.json`);
    atomic(file, receiptBytes);
  }
  try {
    const result = await post(endpoint(c.apiBaseUrl, "/api/telemetry/ingest"), receiptBytes);
    const verification = result.receipt?.verification;
    const verifiedAt = typeof verification?.verifiedAt === "string" ? Date.parse(verification.verifiedAt) : NaN;
    const issuedAt = Date.parse(receipt.issuedAt);
    if (!result.ok || result.receipt?.accepted !== true ||
        result.receipt?.nodeId !== receipt.nodeId ||
        result.receipt?.epochSeq !== receipt.epochSeq ||
        verification?.status !== "verified" ||
        verification?.method !== "Ed25519" ||
        verification?.keyId !== receipt.keyId ||
        verification?.receiptHash !== receiptHash(signingPayload(receipt)) ||
        !Number.isFinite(issuedAt) || !Number.isFinite(verifiedAt)) {
      throw new Error("server did not confirm this signed receipt");
    }
    const compression = receipt.payload.nucleusTelemetry;
    if (compression && (result.receipt?.nucleusCompression?.status !== "verified-lossless" ||
        result.receipt.nucleusCompression.profile !== compression.profile ||
        result.receipt.nucleusCompression.encoderNodeId !== receipt.nodeId ||
        result.receipt.nucleusCompression.originalSha256 !== compression.originalSha256 ||
        result.receipt.nucleusCompression.restoredSha256 !== compression.originalSha256 ||
        result.receipt.nucleusCompression.decoderPlatform !== "darwin" ||
        result.receipt.nucleusCompression.decoderArch !== "arm64")) {
      throw new Error("Mac Hub did not confirm exact restoration of this Pi 1 telemetry");
    }
    const hash = verification.receiptHash;
    let hubAckVerified = false;
    if (typeof c.hubAckPublicKeyPem === "string" && c.hubAckPublicKeyPem.trim()) {
      const ok = verifyHubAckEnvelope(result.hubAck, c.hubAckPublicKeyPem.trim(), {
        nodeId: receipt.nodeId,
        epochSeq: receipt.epochSeq,
        receiptHash: hash,
      });
      if (!ok) {
        throw new Error("Hub Ed25519 acknowledgement signature verification failed (fail-closed)");
      }
      hubAckVerified = true;
    }
    const desiredFromReply = hubAckVerified
      ? result.hubAck?.payload?.desiredPipelineMode
      : result.desiredPipelineMode;
    const nextPipelineControl = sanitizePipelineControl(desiredFromReply, activePipeline);
    const nextCodebookSync = await reconcilePiCodebookSync(c, state.codebookSync ?? null, result.activeCodebookHint ?? null);
    atomic(stateFile, JSON.stringify({
      epochSeq: receipt.epochSeq,
      receiptHash: hash,
      hubAckVerified,
      lastSurveyDigest: receipt.payload.calculatorMeasurements?.source?.sha256 ?? state.lastSurveyDigest ?? null,
      ...(nextPipelineControl ? { pipelineControl: nextPipelineControl } : {}),
      ...(nextCodebookSync ? { codebookSync: nextCodebookSync } : {}),
      lastAcceptedHeartbeat: {
        apiBaseUrl: c.apiBaseUrl,
        confirmedAt: new Date().toISOString(),
        // Retain only bounded fields constructed here, not arbitrary Hub text.
        nucleusCompression: compression ? {
          status: "verified-lossless", profile: compression.profile,
          encoderNodeId: receipt.nodeId, originalSha256: compression.originalSha256,
          restoredSha256: compression.originalSha256, originalBytes: compression.originalBytes,
          decoderPlatform: "darwin", decoderArch: "arm64",
          evidenceScope: "Hub-reported-restoration-not-independent-hardware-attestation-or-governance-acceptance",
        } : null,
        nodeId: receipt.nodeId,
        keyId: receipt.keyId,
        issuedAt: receipt.issuedAt,
        verifiedAt: new Date(verifiedAt).toISOString(),
        receiptHash: hash,
      },
    }) + "\n");
    fs.unlinkSync(file);
    fsyncDirectory(spool);
    return result;
  } catch (error) { throw error; }
}
export function retryDelayMs(error, consecutiveFailures) {
  if (error instanceof SpoolCapacityError) return MAX_RETRY_DELAY_MS;
  if (!isNetworkFailure(error)) return HEARTBEAT_INTERVAL_MS;
  const exponent = Math.max(0, Math.min(20, consecutiveFailures - 1));
  return Math.min(MAX_RETRY_DELAY_MS, MIN_RETRY_DELAY_MS * (2 ** exponent));
}
/** Bounded historical diagnostics, never credentials, peer text or authority. */
export function deliveryFailure(error) {
  return {
    category: error instanceof SpoolCapacityError ? "spool_capacity" :
      ([401, 403].includes(error?.status) ? "authentication_rejected" :
      (isNetworkFailure(error) ? "transport_unavailable" :
      (error?.name === "ApiResponseError" ? "hub_rejected" : "local_or_unverified_response"))),
    httpStatus: Number.isInteger(error?.status) && error.status >= 100 && error.status <= 599 ? error.status : null,
  };
}
export function recordDeliveryObservation(observation) {
  safeDir(root);
  atomic(deliveryFile, `${JSON.stringify(observation)}\n`);
}
export function readDeliveryObservation() {
  if (!fs.existsSync(deliveryFile)) return null;
  if (fs.lstatSync(deliveryFile).size > 4096) throw new Error("delivery observation exceeds read bound");
  const observation = JSON.parse(readProtected(deliveryFile));
  if (observation?.format !== "GP-PI-DELIVERY-DIAGNOSTIC-v1") throw new Error("invalid delivery observation");
  return observation;
}
export async function runLoop({
  send = sendOnce,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  log = message => process.stderr.write(`${message}\n`),
  shouldStop = () => false,
  observe = recordDeliveryObservation,
} = {}) {
  let consecutiveNetworkFailures = 0;
  const record = observation => {
    try { observe({ format: "GP-PI-DELIVERY-DIAGNOSTIC-v1", ...observation }); }
    catch { log("pi-fleet-agent: delivery diagnostics unavailable; telemetry remains independent"); }
  };
  while (!shouldStop()) {
    const attemptedAt = new Date().toISOString();
    record({ attemptedAt, outcome: "attempt_started", processId: process.pid });
    try {
      await send();
      consecutiveNetworkFailures = 0;
      lastRetryObservation = null;
      record({ attemptedAt, completedAt: new Date().toISOString(), outcome: "send_completed",
        interpretation: "locally_checked_response_not_independent_hub_readback" });
      await sleep(HEARTBEAT_INTERVAL_MS);
    } catch (error) {
      consecutiveNetworkFailures = isNetworkFailure(error) ? consecutiveNetworkFailures + 1 : 0;
      lastRetryObservation = {
        observedAt: new Date().toISOString(),
        ...deliveryFailure(error),
        retryInMs: retryDelayMs(error, consecutiveNetworkFailures),
      };
      record({ attemptedAt, outcome: "retry_scheduled", ...lastRetryObservation,
        nextAttemptAt: new Date(Date.now() + lastRetryObservation.retryInMs).toISOString() });
      log(`pi-fleet-agent: heartbeat failed: ${error instanceof Error ? error.message : "unknown error"}`);
      await sleep(lastRetryObservation.retryInMs);
    }
  }
}
export function heartbeatFreshness(ack, now = Date.now()) {
  if (!ack || typeof ack.nodeId !== "string" || typeof ack.keyId !== "string" ||
      typeof ack.issuedAt !== "string" || typeof ack.verifiedAt !== "string" ||
      typeof ack.receiptHash !== "string") return { accepted: false, fresh: false };
  const issuedAt = Date.parse(ack.issuedAt);
  const verifiedAt = Date.parse(ack.verifiedAt);
  const age = now - verifiedAt;
  return {
    accepted: Number.isFinite(issuedAt) && Number.isFinite(verifiedAt) &&
      /^[a-f0-9]{64}$/i.test(ack.receiptHash),
    fresh: Number.isFinite(issuedAt) && Number.isFinite(verifiedAt) &&
      /^[a-f0-9]{64}$/i.test(ack.receiptHash) &&
      issuedAt <= now && now - issuedAt <= HEARTBEAT_FRESHNESS_MS &&
      verifiedAt <= now + 30_000 && age >= 0 && age <= HEARTBEAT_FRESHNESS_MS,
  };
}
export function prepareIdentity() {
  cfg();
  identity();
  return identityStatus();
}
/** Read-only operator view. Does not generate a key, enroll, or contact the API. */
const CLOUD_REPORTING_ORIGINS = new Set([
  "https://guardianposse.com", "https://gpjacob.com", "https://kojie.works", "https://kojieai.com",
]);

/** Read-only and deliberately separate from enrollment/identity preparation. */
export function reportingMigrationPlan(from, to, expectedNodeId, expectedFingerprint) {
  checkEvidenceDirectory(root);
  checkEvidenceDirectory(path.dirname(configFile));
  const raw = readProtected(configFile);
  const c = cfg();
  const cloudRoot = value => {
    try {
      const url = new URL(value);
      return CLOUD_REPORTING_ORIGINS.has(url.origin) && url.pathname === "/" &&
        !url.username && !url.password && !url.search && !url.hash;
    } catch { return false; }
  };
  if (!cloudRoot(from) || !cloudRoot(to) || new URL(from).origin === new URL(to).origin) {
    throw new Error("only an explicit approved reporting-origin migration or rollback is supported; local/custom upstreams are unchanged");
  }
  if (c.apiBaseUrl !== from || c.nodeId !== expectedNodeId || c.enrolled !== true ||
      c.keyId !== `${c.nodeId}-ed25519`) throw new Error("retained enrollment or source destination mismatch");
  const key = crypto.createPublicKey(readProtected(keyFile));
  if (key.asymmetricKeyType !== "ed25519") throw new Error("retained identity is not Ed25519");
  const fingerprint = crypto.createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
  if (!/^[a-f0-9]{64}$/.test(expectedFingerprint ?? "") || fingerprint !== expectedFingerprint) {
    throw new Error("retained public-key fingerprint mismatch");
  }
  return {
    status: "READ_ONLY_PLAN", nodeId: c.nodeId, keyId: c.keyId, from, to,
    publicKeyFingerprintSha256: fingerprint,
    configSha256: crypto.createHash("sha256").update(raw).digest("hex"),
    receiverAdmission: "NOT_VERIFIED", ownerReadback: "NOT_VERIFIED",
    serviceChanged: false, networkAttempted: false,
  };
}

/** Explicit, same-key transport change. Does not enroll, send or operate services. */
export async function migrateReportingOrigin(from, to, nodeId, fingerprint, configSha256, confirmation) {
  if (confirmation !== "--confirm-destination-change" || !/^[a-f0-9]{64}$/.test(configSha256 ?? "")) {
    throw new Error("explicit destination-change confirmation and pinned config SHA-256 required");
  }
  // Check before acquiring the sender lock, whose acquisition can create state.
  reportingMigrationPlan(from, to, nodeId, fingerprint);
  const releaseLock = await acquireSendLock();
  try {
    const plan = reportingMigrationPlan(from, to, nodeId, fingerprint);
    if (plan.configSha256 !== configSha256) throw new Error("configuration changed since read-only plan; no migration performed");
    const original = readProtected(configFile);
    const backup = path.join(root, `reporting-config-${configSha256}.json`);
    if (fs.existsSync(backup)) {
      if (readProtected(backup) !== original) throw new Error("retained migration backup mismatch");
    } else {
      const fd = fs.openSync(backup, "wx", 0o600);
      try { fs.writeFileSync(fd, original); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fsyncDirectory(root);
    }
    const c = cfg();
    atomic(configFile, `${JSON.stringify({ ...c, apiBaseUrl: to,
      reportingMigration: { from, to, changedAt: new Date().toISOString() } })}\n`);
    return { ...plan, status: "DESTINATION_CHANGED_AWAITING_LIVE_ACCEPTANCE",
      cachedAcknowledgementProvesNewDestination: false,
      backupFile: path.basename(backup) };
  } finally { releaseLock(); }
}

function destinationHeartbeatFreshness(ack, config, now = Date.now()) {
  const heartbeat = heartbeatFreshness(ack, now);
  if (config.reportingMigration && (ack?.apiBaseUrl !== config.apiBaseUrl ||
      !Number.isFinite(Date.parse(ack?.confirmedAt)) ||
      Date.parse(ack.confirmedAt) < Date.parse(config.reportingMigration.changedAt))) {
    return { ...heartbeat, fresh: false };
  }
  return heartbeat;
}

export function identityStatus() {
  const c = cfg();
  const privateKeyPresent = fs.existsSync(keyFile);
  const fingerprint = privateKeyPresent
    ? crypto.createHash("sha256").update(
      crypto.createPublicKey(readProtected(keyFile)).export({ type: "spki", format: "der" }),
    ).digest("hex")
    : null;
  let lastAcceptedHeartbeat = null;
  if (fs.existsSync(stateFile)) {
    const state = JSON.parse(readProtected(stateFile));
    lastAcceptedHeartbeat = state.lastAcceptedHeartbeat ?? null;
    if (lastAcceptedHeartbeat !== null &&
        (lastAcceptedHeartbeat.nodeId !== c.nodeId || lastAcceptedHeartbeat.keyId !== c.keyId)) {
      throw new Error("last accepted heartbeat does not match configured identity");
    }
  }
  const heartbeat = destinationHeartbeatFreshness(lastAcceptedHeartbeat, c);
  return {
    nodeId: c.nodeId, role: c.role, label: c.label, homeId: c.homeId ?? null,
    configuredDestination: new URL(c.apiBaseUrl).origin + new URL(c.apiBaseUrl).pathname,
    installedAgentSha256: crypto.createHash("sha256").update(fs.readFileSync(fileURLToPath(import.meta.url))).digest("hex"),
    lastDeliveryObservation: readDeliveryObservation(),
    keyId: c.keyId || null, publicKeyFingerprintSha256: fingerprint,
    privateKeyPresent, localEnrollmentConfigured: c.enrolled === true && !!c.keyId,
    lastAcceptedHeartbeat,
    freshSignedHeartbeatAccepted: heartbeat.fresh,
    reportingMigration: c.reportingMigration ? {
      ...c.reportingMigration, freshDestinationAcknowledgementReported: heartbeat.fresh,
      ownerReadback: "NOT_VERIFIED_BY_AGENT",
    } : null,
  };
}
const MAX_EVIDENCE_FILE_BYTES = 64 * 1024;
function assertNoSymlinkComponents(target) {
  const absolute = path.resolve(target);
  const parsed = path.parse(absolute);
  let current = parsed.root;
  for (const component of absolute.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error("unsafe local evidence path");
  }
}
function readEvidenceFile(file, { required = true } = {}) {
  // Validate every parent without requiring an optional leaf to exist. lstat
  // below checks the leaf itself and O_NOFOLLOW closes the open race.
  assertNoSymlinkComponents(path.dirname(file));
  let before;
  try {
    before = fs.lstatSync(file);
  } catch (error) {
    if (error.code === "ENOENT" && !required) return null;
    throw new Error("local evidence file is unavailable");
  }
  if (!before.isFile() || before.isSymbolicLink() ||
      before.uid !== expectedOwner().uid || mode(file) !== 0o600 ||
      before.size > MAX_EVIDENCE_FILE_BYTES) {
    throw new Error("local evidence file is unsafe or exceeds its read limit");
  }
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino ||
        opened.size > MAX_EVIDENCE_FILE_BYTES) throw new Error("local evidence file changed while opening");
    return fs.readFileSync(fd, "utf8");
  } finally {
    fs.closeSync(fd);
  }
}
function checkEvidenceDirectory(directory) {
  assertNoSymlinkComponents(directory);
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      stat.uid !== expectedOwner().uid || (stat.mode & 0o777) !== 0o700) {
    throw new Error("local evidence directory is unsafe");
  }
}
function checkedJournal(config) {
  const raw = readEvidenceFile(stateFile, { required: false });
  if (raw === null) return { journalStatus: "unavailable", chain: null, lastAccepted: null };
  let state;
  try { state = JSON.parse(raw); } catch { throw new Error("local chain journal is malformed"); }
  if (!state || Array.isArray(state) || typeof state !== "object" ||
      !Number.isSafeInteger(state.epochSeq) || state.epochSeq < 0 ||
      typeof state.receiptHash !== "string" ||
      (state.epochSeq === 0 ? state.receiptHash !== "GENESIS" :
        !/^[a-f0-9]{64}$/i.test(state.receiptHash))) {
    throw new Error("local chain journal is malformed");
  }
  const ack = state.lastAcceptedHeartbeat ?? null;
  if ((state.epochSeq === 0 && ack !== null) ||
      (state.epochSeq > 0 && (!ack || ack.nodeId !== config.nodeId ||
        ack.keyId !== config.keyId || ack.receiptHash !== state.receiptHash ||
        !heartbeatFreshness(ack).accepted))) {
    throw new Error("local chain journal is inconsistent");
  }
  return {
    journalStatus: "available",
    freshForMigration: !config.reportingMigration || destinationHeartbeatFreshness(ack, config).fresh,
    chain: { sequence: state.epochSeq, hash: state.receiptHash },
    lastAccepted: ack ? {
      issuedAt: ack.issuedAt,
      verifiedAt: ack.verifiedAt,
      sequence: state.epochSeq,
      hash: state.receiptHash,
    } : null,
  };
}
/** Bounded, sanitized local view. It never reads or serializes queued receipt contents. */
export function localEvidenceStatus(now = Date.now()) {
  let c;
  try { c = JSON.parse(readEvidenceFile(configFile)); }
  catch (error) {
    if (error instanceof SyntaxError) throw new Error("local agent configuration is malformed");
    throw error;
  }
  if (!c || Array.isArray(c) || typeof c !== "object" ||
      typeof c.nodeId !== "string" || typeof c.role !== "string" ||
      typeof c.label !== "string" || typeof c.apiBaseUrl !== "string") {
    throw new Error("local agent configuration is malformed");
  }
  checkEvidenceDirectory(root);
  checkEvidenceDirectory(spool);
  const journal = checkedJournal(c);
  const entries = fs.readdirSync(spool);
  const receipts = entries.filter(name => /^\d+\.json$/.test(name));
  if (receipts.length > MAX_SPOOL_RECEIPTS) throw new Error("local spool exceeds its receipt limit");
  let spoolBytes = 0;
  for (const name of receipts) {
    const file = path.join(spool, name);
    assertNoSymlinkComponents(file);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() ||
        stat.uid !== expectedOwner().uid || mode(file) !== 0o600) {
      throw new Error("local spool contains an unsafe receipt");
    }
    spoolBytes += stat.size;
    if (spoolBytes > MAX_SPOOL_BYTES) throw new Error("local spool exceeds its byte limit");
  }
  const enrollment = c.enrolled === true && c.keyId === `${c.nodeId}-ed25519`
    ? "configured" : "pending";
  let transportSecurity;
  try {
    const protocol = new URL(c.apiBaseUrl).protocol;
    if (protocol !== "https:" && protocol !== "http:") throw new Error();
    transportSecurity = protocol === "https:" ? "authenticated_tls" : "unauthenticated_http";
  } catch {
    throw new Error("local API transport configuration is invalid");
  }
  const acceptedFreshness = journal.lastAccepted
    ? heartbeatFreshness({
      nodeId: c.nodeId, keyId: c.keyId,
      issuedAt: journal.lastAccepted.issuedAt,
      verifiedAt: journal.lastAccepted.verifiedAt,
      receiptHash: journal.lastAccepted.hash,
    }, now)
    : { fresh: false };
  let network;
  try {
    const observed = networkEvidenceStatus();
    network = {
      status: observed.status, observedAt: observed.observedAt ?? null,
      kind: observed.kind ?? null,
      latestLocallyVerified: observed.latestLocallyVerified === true,
      retainedEvents: observed.retainedEvents ?? 0,
      capacityReached: observed.capacityReached === true,
      unrecognizedEntries: observed.unrecognizedEntries ?? 0,
    };
  } catch {
    // Optional network evidence must not hide telemetry delivery status.
    network = { status: "unavailable", latestLocallyVerified: false };
  }
  return {
    capturedAt: new Date(now).toISOString(),
    nodeId: c.nodeId,
    role: c.role,
    enrollment,
    transportSecurity,
    acceptanceInterpretation: transportSecurity === "authenticated_tls"
      ? "TLS-authenticated Hub response plus locally signed receipt; not proof of hardware identity."
      : "Reported acceptance over unauthenticated HTTP; not proof of Hub acceptance.",
    chainJournal: journal.journalStatus,
    chainTip: journal.chain,
    pipelineControl: (() => {
      try {
        const s = fs.existsSync(stateFile) ? JSON.parse(readProtected(stateFile)) : null;
        return s?.pipelineControl ?? { mode: "on", source: "default" };
      } catch {
        return { mode: "unknown", source: "unavailable" };
      }
    })(),
    hubAckVerified: (() => {
      try {
        const s = fs.existsSync(stateFile) ? JSON.parse(readProtected(stateFile)) : null;
        return s?.hubAckVerified === true;
      } catch {
        return false;
      }
    })(),
    codebookSync: (() => {
      try {
        const s = fs.existsSync(stateFile) ? JSON.parse(readProtected(stateFile)) : null;
        return s?.codebookSync ?? { status: "nc2_baseline_only", verifiedLocally: false };
      } catch {
        return { status: "unavailable", verifiedLocally: false };
      }
    })(),
    reportedAcceptance: journal.lastAccepted,
    reportedAcceptanceFresh: acceptedFreshness.fresh && journal.freshForMigration !== false,
    spool: { receipts: receipts.length, bytes: spoolBytes },
    lastRetry: lastRetryObservation,
    lastDeliveryObservation: readDeliveryObservation(),
    network,
    governance: {
      activeActionsAuthorized: false,
      scope: "Read-only local evidence; no scanning, remediation or command authority.",
      hubAdmission: "not_established_by_this_view",
    },
    services: {
      telemetryAgent: telemetryAgentState,
      localEvidenceBrowser: localEvidenceBrowserState,
      enrollment: enrollment === "configured" ? "active" : "waiting",
    },
  };
}
const EVIDENCE_HTML = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Pi fleet local evidence</title>
<style>
body{font:16px system-ui,sans-serif;max-width:760px;margin:3rem auto;padding:0 1rem;background:#101820;color:#edf4f7}
h1{font-size:1.7rem}.card{background:#1b2a34;border:1px solid #405461;border-radius:12px;padding:1rem;margin:1rem 0}
dt{color:#a8c0ca;margin-top:.8rem}dd{margin:.15rem 0 0;overflow-wrap:anywhere}
.notice{border-left:4px solid #e8bb61;padding:.7rem 1rem;background:#302b20}
</style>
<h1>Pi fleet — local evidence</h1>
<p class="notice">Read-only, on-device view. No tickets, keys, queued payloads, or file paths are shown. Neither TLS nor a signed receipt proves hardware identity.</p>
<p id="refresh-status" role="status">Waiting for the first local status read…</p>
<button id="refresh" type="button">Refresh now</button>
<section id="evidence" class="card" aria-live="polite">Loading local evidence…</section>
<script>
const fields=[["Device","nodeId"],["Role","role"],["Enrollment","enrollment"],["Master Pipeline Mode","pipelineControl"],["PCM4 Codebook Full v2","codebookSync"],["Hub Ed25519 Ack Verified","hubAckVerified"],["Hub transport security","transportSecurity"],["Telemetry agent","services.telemetryAgent"],["Evidence browser","services.localEvidenceBrowser"],["Chain journal","chainJournal"],["Signed chain tip","chainTip"],["Reported acceptance fresh","reportedAcceptanceFresh"],["Spool","spool"],["Most recent retry (historical)","lastRetry"],["Latest retained network observation","network"],["Governance boundary","governance"]];
const get=(obj,key)=>key.split(".").reduce((value,part)=>value?.[part],obj);
let pending=false, stopped=false, timer, controller, lastSuccess=null;
async function refresh(){
  if(pending||stopped)return;
  pending=true;clearTimeout(timer);controller=new AbortController();
  const deadline=setTimeout(()=>controller.abort(),4000);
  const banner=document.querySelector("#refresh-status"),button=document.querySelector("#refresh");
  button.disabled=true;
  try{
    const response=await fetch("/api/status",{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error("unavailable");
    const data=await response.json();
    if(stopped)return;
    const section=document.querySelector("#evidence");section.replaceChildren();
    for(const [label,key]of fields){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=label;const value=get(data,key);dd.textContent=value==null?"None recorded":typeof value==="object"?JSON.stringify(value):String(value);section.append(dt,dd)}
    const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent="Acceptance interpretation";dd.textContent=data.acceptanceInterpretation+" "+(data.reportedAcceptance==null?"No response recorded.":JSON.stringify(data.reportedAcceptance));section.append(dt,dd);
    lastSuccess=data.capturedAt||new Date().toISOString();
    banner.textContent="Local status read: "+lastSuccess+". Refreshes every 5 seconds; this is not a Hub reachability check.";
  }catch{
    if(stopped)return;
    banner.textContent=lastSuccess?"Current local status unavailable. Displaying the retained snapshot from "+lastSuccess+"; it is not current evidence. Retrying.":"Local status unavailable or unsafe. No current evidence. Retrying.";
  }finally{
    clearTimeout(deadline);pending=false;button.disabled=false;
    if(!stopped)timer=setTimeout(refresh,5000);
  }
}
document.querySelector("#refresh").addEventListener("click",refresh);
window.addEventListener("pagehide",()=>{stopped=true;clearTimeout(timer);controller?.abort()});
window.addEventListener("pageshow",()=>{if(stopped){stopped=false;refresh()}});
refresh();
</script></html>`;
function isLoopbackHost(host) {
  if (net.isIP(host) === 4) return Number(host.split(".")[0]) === 127;
  return host === "::1";
}
export function createLocalEvidenceServer({ host = LOCAL_EVIDENCE_HOST, port = LOCAL_EVIDENCE_PORT } = {}) {
  if (!isLoopbackHost(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("local evidence browser must use a valid loopback address and port");
  }
  return http.createServer((request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
    // Loopback binding alone does not prevent DNS rebinding or cross-site reads.
    let authority;
    try { authority = new URL(`http://${request.headers.host}`); } catch {}
    if (!authority || !["localhost", "127.0.0.1", "[::1]"].includes(authority.hostname) ||
        authority.username || authority.password || authority.pathname !== "/" ||
        authority.search || authority.hash ||
        (request.headers.origin && request.headers.origin !== authority.origin) ||
        request.headers["sec-fetch-site"] === "cross-site") {
      response.writeHead(403).end();
      return;
    }
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" }).end();
      return;
    }
    let pathname;
    try { pathname = new URL(request.url, "http://loopback.invalid").pathname; }
    catch { response.writeHead(400).end(); return; }
    if (pathname === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(EVIDENCE_HTML);
      return;
    }
    if (pathname !== "/api/status") {
      response.writeHead(404).end();
      return;
    }
    try {
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" })
        .end(JSON.stringify(localEvidenceStatus()));
    } catch {
      response.writeHead(503, { "Content-Type": "application/json; charset=utf-8" })
        .end(JSON.stringify({ error: "local evidence unavailable or unsafe" }));
    }
  });
}
export async function startLocalEvidenceServer(options = {}) {
  const server = createLocalEvidenceServer(options);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? LOCAL_EVIDENCE_PORT, options.host ?? LOCAL_EVIDENCE_HOST, resolve);
  });
  localEvidenceBrowserState = "running";
  return server;
}
/** Local GUI availability must never become telemetry/enrollment authority. */
export async function runAgent({
  host = LOCAL_EVIDENCE_HOST, port = LOCAL_EVIDENCE_PORT,
  browserRetryMs = 30_000, runTelemetry = runLoop,
  observe = startNetworkObserver,
  log = message => process.stderr.write(`${message}\n`),
} = {}) {
  // Reject unsafe configuration, rather than turning an invalid bind into a fallback.
  if (!isLoopbackHost(host) || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !Number.isInteger(browserRetryMs) || browserRetryMs < 10) {
    throw new Error("invalid loopback evidence browser configuration");
  }
  let browser = null, pending = null, stopped = false, timer;
  const stopObserver = observe();
  const attempt = () => {
    if (stopped || browser || pending) return pending;
    pending = (async () => {
      try {
        const opened = await startLocalEvidenceServer({ host, port });
        browser = opened;
        opened.on("error", () => {
          localEvidenceBrowserState = "unavailable";
          opened.close();
          if (browser === opened) browser = null;
        });
        log(`pi-fleet-agent: read-only local evidence browser at http://${host}:${port}/`);
      } catch (error) {
        const state = error?.code === "EADDRINUSE" ? "unavailable_port_occupied" : "unavailable";
        if (localEvidenceBrowserState !== state) {
          log(`pi-fleet-agent: local evidence browser ${state}; telemetry continues; retrying the same loopback port.`);
        }
        localEvidenceBrowserState = state;
      }
    })().finally(() => { pending = null; });
    return pending;
  };
  try {
    await attempt();
    telemetryAgentState = "running";
    timer = setInterval(() => { void attempt(); }, browserRetryMs);
    timer.unref();
    await runTelemetry();
  } finally {
    stopped = true;
    clearInterval(timer);
    telemetryAgentState = "stopped";
    stopObserver();
    if (pending) await pending;
    if (browser) {
      await new Promise(resolve => browser.close(resolve));
    }
    localEvidenceBrowserState = "stopped";
  }
}
async function main() {
  const command = process.argv[2];
  if (command === "plan-reporting-origin" || command === "migrate-reporting-origin") {
    const [from, to, nodeId, fingerprint, digest, confirmation] = process.argv.slice(3);
    const expected = command === "plan-reporting-origin" ? 7 : 9;
    if (process.argv.length !== expected) {
      throw new Error("supply from, to, expected node ID, public fingerprint; migration also requires config SHA-256 and --confirm-destination-change");
    }
    const result = command === "plan-reporting-origin"
      ? reportingMigrationPlan(from, to, nodeId, fingerprint)
      : await migrateReportingOrigin(from, to, nodeId, fingerprint, digest, confirmation);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`); return;
  }
  if (command === "archive-network-evidence" || command === "prune-network-evidence") {
    const expectedArgs = command === "archive-network-evidence" ? 4 : 5;
    if (process.argv.length !== expectedArgs) throw new Error("supply an absolute private archive directory; pruning also requires --confirm-archived");
    const result = command === "archive-network-evidence"
      ? archiveNetworkEvidence(process.argv[3])
      : pruneArchivedNetworkEvidence(process.argv[3], process.argv[4]);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`); return;
  }
  if (command === "network-status") {
    process.stdout.write(`${JSON.stringify(networkEvidenceStatus(), null, 2)}\n`); return;
  }
  if (command === "identity-status") {
    process.stdout.write(`${JSON.stringify(identityStatus(), null, 2)}\n`); return;
  }
  if (command === "prepare-identity") {
    process.stdout.write(`${JSON.stringify(prepareIdentity(), null, 2)}\n`); return;
  }
  if (command === "set-home-id") {
    if (process.argv.length !== 4) throw new Error("usage: pi-fleet-agent set-home-id <Home ID>");
    setHomeId(process.argv[3]); return;
  }
  if (command === "set-host-diagnostics") {
    if (process.argv.length !== 4) throw new Error("usage: pi-fleet-agent set-host-diagnostics on|off");
    setHostDiagnostics(process.argv[3]); return;
  }
  if (command === "import-marssim-survey") {
    if (process.argv.length !== 4) throw new Error("usage: pi-fleet-agent import-marssim-survey <protected JSON file>");
    process.stdout.write(`${JSON.stringify(await importMarssimSurvey(process.argv[3]))}\n`); return;
  }
  if (command === "enroll") {
    if (process.argv[3] !== "--ticket-stdin") throw new Error("ticket must be supplied on protected stdin");
    const allowOffline = process.argv.includes("--allow-offline");
    const ticket = fs.readFileSync(0, "utf8").trim();
    try {
      await enroll(ticket);
    } catch (error) {
      if (!allowOffline || !isNetworkFailure(error)) throw error;
      prepareIdentity();
      process.stdout.write(`${JSON.stringify({ enrollment: "pending", reason: "api_unreachable" })}\n`);
      return;
    }
    return;
  }
  if (command === "run") {
    await runAgent();
    return;
  }
  throw new Error("usage: pi-fleet-agent archive-network-evidence <private-directory> | prune-network-evidence <private-directory> --confirm-archived | network-status | identity-status | prepare-identity | set-home-id <Home ID> | set-host-diagnostics on|off | import-marssim-survey <protected JSON file> | enroll --ticket-stdin [--allow-offline] | run");
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { process.stderr.write(`pi-fleet-agent: ${e.message}\n`); process.exitCode = 1; });
