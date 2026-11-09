"use strict";
// Read public enrollment metadata and bounded loopback GETs only.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const LIMIT = 16384;
function stop(code) { throw Object.assign(Error(code), { code }); }
function ownedFile(file, uid, limit = LIMIT, metadataOnly = false) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.uid !== uid || st.size > limit) stop("UNSAFE_PUBLIC_FILE");
    if (metadataOnly) return;
    const buffer = Buffer.alloc(limit + 1);
    const length = fs.readSync(fd, buffer, 0, buffer.length, 0);
    if (length > limit) stop("PUBLIC_FILE_LIMIT");
    return buffer.subarray(0, length).toString("utf8");
  } finally { fs.closeSync(fd); }
}
function ownedDirectory(directory, uid) {
  const st = fs.lstatSync(directory);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid) stop("UNSAFE_DIRECTORY");
}
function plistValue(plist, key, uid) {
  ownedFile(plist, uid, 65536, true); // owner/size check without reading plist contents
  return cp.execFileSync("/usr/bin/plutil", ["-extract", key, "raw", "-o", "-", plist],
    { encoding: "utf8", timeout: 2000, maxBuffer: 2048, stdio: ["ignore", "pipe", "pipe"] }).trim();
}
function publicIdentity(root, role, uid) {
  if (!root) return { output: { role, state: "RUNTIME_ROOT_UNRESOLVED" }, request: null };
  try {
    let directory = root;
    for (const name of [".nucleus", "credentials", role]) {
      directory = path.join(directory, name); ownedDirectory(directory, uid);
    }
    const request = JSON.parse(ownedFile(path.join(directory, "enrollment-request.json"), uid));
    const pem = ownedFile(path.join(directory, "public-key.pem"), uid);
    if (!pem.trim().startsWith("-----BEGIN PUBLIC KEY-----") || /PRIVATE KEY/.test(pem) ||
        request.mode !== role || request.publicKeyPem !== pem ||
        typeof request.nodeId !== "string" || !request.nodeId || request.nodeId.length > 128 ||
        typeof request.credentialId !== "string" || !request.credentialId)
      stop("INVALID_PUBLIC_RECORD");
    const key = crypto.createPublicKey(pem);
    if (key.asymmetricKeyType !== "ed25519") stop("INVALID_PUBLIC_RECORD");
    const fingerprint = crypto.createHash("sha256")
      .update(key.export({ type: "spki", format: "der" })).digest("hex");
    if (request.fingerprint !== fingerprint) stop("INVALID_PUBLIC_RECORD");
    return { output: { role, state: "PUBLIC_RECORD_VALIDATED", fingerprint,
      keychainCorrespondence: "NOT_CHECKED", receiverEnrollment: "NOT_VERIFIED" }, request };
  } catch (error) {
    return { output: { role, state: error.code === "ENOENT" ? "PUBLIC_RECORD_NOT_FOUND"
      : "PUBLIC_RECORD_UNSAFE_OR_INVALID", receiverEnrollment: "NOT_VERIFIED" }, request: null };
  }
}
const count = value => Number.isSafeInteger(value) && value >= 0;
function mirrorSummary(data, now) {
  if (!Object.hasOwn(data, "telemetryMirror")) return { observation: "MIRROR_STATUS_UNSUPPORTED" };
  const mirror = data.telemetryMirror;
  if (mirror === null) return { observation: "MIRROR_NOT_CONFIGURED" };
  try {
    if (!mirror || !["idle", "queued", "accepted", "delivery-error", "persistence-error"].includes(mirror.state) ||
        mirror.acceptance !== "receiver-acknowledgement-only" ||
        ![mirror.queuedEvents, mirror.accepted?.heartbeat, mirror.accepted?.receipt,
          mirror.issued?.heartbeat, mirror.issued?.receipt].every(count))
      stop("INVALID_MIRROR");
    const destination = new URL(mirror.destination);
    if (destination.protocol !== "https:" || destination.username || destination.password ||
        destination.search || destination.hash) stop("INVALID_MIRROR");
    if (mirror.lastAcknowledgedAt !== null && typeof mirror.lastAcknowledgedAt !== "string") stop("INVALID_MIRROR");
    const acknowledged = mirror.lastAcknowledgedAt === null ? null : Date.parse(mirror.lastAcknowledgedAt);
    if (acknowledged !== null && !Number.isFinite(acknowledged)) stop("INVALID_MIRROR");
    return { observation: "REPORTED_MIRROR_STATUS", state: mirror.state,
      destinationHash: crypto.createHash("sha256").update(destination.href).digest("hex"),
      queuedEvents: mirror.queuedEvents,
      accepted: { heartbeat: mirror.accepted.heartbeat, receipt: mirror.accepted.receipt },
      issued: { heartbeat: mirror.issued.heartbeat, receipt: mirror.issued.receipt },
      acknowledgementAge: acknowledged === null ? "NEVER_REPORTED" :
        acknowledged > now ? "CLOCK_GAP" : now - acknowledged <= 60000
          ? "RECENT_REPORTED" : "HISTORICAL_REPORTED",
      errorCode: typeof mirror.errorCode === "string" &&
        /^(mirror_http_[1-5]\d{2}|mirror_ack_invalid|mirror_delivery_failed|mirror_persistence_failed)$/.test(mirror.errorCode)
        ? mirror.errorCode : mirror.errorCode === null ? null : "UNCLASSIFIED_REDACTED",
      acceptance: "REPORTED_ACKNOWLEDGEMENT_ONLY_NOT_RETAINED_VERIFICATION" };
  } catch { return { observation: "MIRROR_STATUS_INVALID" }; }
}
async function observe(url, role, request, fetchImpl, now) {
  let response, reader;
  try {
    response = await fetchImpl(url, { method: "GET", redirect: "error", credentials: "omit",
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    if (response.status !== 200) {
      await response.body?.cancel();
      return { httpStatus: response.status, observation: [401, 403].includes(response.status)
        ? "AUTHORIZATION_REQUIRED_NOT_EVIDENCE_OF_DOWN" : "HTTP_NON_SUCCESS" };
    }
    if (response.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
      stop("NON_JSON_RESPONSE");
    reader = response.body.getReader();
    const chunks = []; let bytes = 0;
    for (;;) {
      const part = await reader.read(); if (part.done) break;
      bytes += part.value.byteLength; if (bytes > LIMIT) stop("RESPONSE_LIMIT");
      chunks.push(Buffer.from(part.value));
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || data.ok !== true || data.mode !== role) stop("UNSUPPORTED_RESPONSE");
    return { httpStatus: 200, observation: "REPORTED_ROLE_STATUS",
      nodeIdentifierCorrespondence: !request ? "PUBLIC_RECORD_UNAVAILABLE" :
        typeof data.nodeId !== "string" || !data.nodeId ? "NODE_IDENTIFIER_NOT_REPORTED" :
        data.nodeId === request.nodeId ? "REPORTED_NODE_ID_MATCH_NOT_SIGNER_PROOF" : "REPORTED_NODE_ID_MISMATCH",
      mirror: mirrorSummary(data, now), runningSignerKey: "NOT_VERIFIED" };
  } catch {
    return { httpStatus: response?.status ?? null, observation: "UNREACHABLE_OR_UNSUPPORTED_NOT_DOWN_PROOF" };
  } finally {
    if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    else await response?.body?.cancel().catch(() => {});
  }
}
async function collect({ host = { platform: process.platform, arch: process.arch,
  node: Number(process.versions.node.split(".")[0]), uid: process.getuid?.() },
  runtimeRoot, encoderPort, decoderPort, fetchImpl = fetch, now = Date.now(),
  home = os.homedir(), discover = plistValue } = {}) {
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid <= 0) stop("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
  const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
  let root = null, rootSource = "UNRESOLVED";
  try {
    const supplied = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
    if (typeof supplied !== "string" || !path.isAbsolute(supplied)) stop("INVALID_RUNTIME_ROOT");
    root = fs.realpathSync(supplied); ownedDirectory(root, host.uid);
    rootSource = runtimeRoot ? "EXPLICIT_OWNED_RUNTIME" : "OWNED_HUB_WORKING_DIRECTORY";
  } catch {
    root = null;
    if (runtimeRoot) stop("EXPLICIT_RUNTIME_ROOT_UNSAFE_OR_UNAVAILABLE");
  }
  const ports = [];
  for (const [role, supplied, fallback] of [["encoder", encoderPort, 7340], ["decoder", decoderPort, 7341]]) {
    let value = supplied, source = "EXPLICIT";
    if (value === undefined) {
      try { value = discover(plist, `EnvironmentVariables.NUCLEUS_${role.toUpperCase()}_PORT`, host.uid); source = "LAUNCH_AGENT_LITERAL"; }
      catch { value = fallback; source = "SDK_DEFAULT_HINT_NOT_VERIFIED_CONFIGURATION"; }
    }
    if (!/^\d{1,5}$/.test(String(value)) || Number(value) < 1 || Number(value) > 65535) stop("INVALID_PORT");
    ports.push({ role, port: Number(value), source });
  }
  if (ports[0].port === ports[1].port) stop("DISTINCT_ROLE_PORTS_REQUIRED");
  const roles = [];
  for (const { role, port, source } of ports) {
    const identity = publicIdentity(root, role, host.uid);
    roles.push({ role, port, portSource: source, publicIdentity: identity.output,
      health: await observe(`http://127.0.0.1:${port}/health`, role, identity.request, fetchImpl, now),
      status: await observe(`http://127.0.0.1:${port}/status`, role, identity.request, fetchImpl, now) });
  }
  const fingerprints = roles.map(r => r.publicIdentity.fingerprint);
  return { schema: "gp.mac-nucleus.publisher-readonly.v1", status: "READ_ONLY_OBSERVATION",
    publicRoleKeySeparation: fingerprints.every(Boolean) ? fingerprints[0] === fingerprints[1]
      ? "NOT_DISTINCT" : "DISTINCT_PUBLIC_KEYS_NOT_RUNNING_SIGNER_PROOF" : "NOT_VERIFIED",
    runtimeDiscovery: rootSource, roles, privateKeysAccessed: false, credentialTokensAccessed: false,
    journalsAccessed: false, filesWritten: false, telemetryCaptured: false, telemetrySent: false,
    enrollmentChanged: false, servicesChanged: false, hostedRequestsMade: false,
    receiverEnrollment: "NOT_VERIFIED_REQUIRES_SEPARATE_AUTHENTICATED_READBACK",
    retainedReceiptVerification: "NOT_PERFORMED", productionReady: false };
}
module.exports = { collect, mirrorSummary, publicIdentity, plistValue };
