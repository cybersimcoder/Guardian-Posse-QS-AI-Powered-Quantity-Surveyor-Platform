"use strict";
const { spawnSync } = require("node:child_process");
const custody = require("./mac-api-account-custody-readonly.cjs");
const ROUTES = Object.freeze([
  ["LOCAL_SETUP_STATUS", "/api/platform/setup-status"],
  ["LOCAL_IDENTITY_GATE", "/api/platform/me"],
  ["LOCAL_NUCLEUS_READ_GATE", "/api/nucleus/codebooks/status"]
]);
function stop(code) { throw Object.assign(new Error(code), { code }); }
function errorSignal(data) {
  if (data.error === "pcm4_codebook_registry_unavailable") return "CODEBOOK_REGISTRY_UNAVAILABLE_CODE";
  if (data.error === "platform_cookie_isolation_required") return "PLATFORM_COOKIE_ISOLATION_CODE";
  if (data.error === "unauthorized") return "HOSTED_AUTH_REQUIRED_CODE";
  const messages = [data.error, data.message].filter(v => typeof v === "string");
  if (messages.some(v => /\bclerk\b/i.test(v) && /publishable.?key|secret.?key/i.test(v) &&
      /missing|invalid|not provided/i.test(v)))
    return "CLERK_KEY_CONFIGURATION_TEXT_PATTERN_NOT_CAUSE_PROOF";
  return "UNCLASSIFIED_RESPONSE_NO_RAW_TEXT_RETURNED";
}
function listener(uid, envPath, execute) {
  const result = execute("lsof", ["-nP", "-a", "-u", String(uid),
    "-iTCP:18080", "-sTCP:LISTEN", "-Fpc"], {
    env: { PATH: envPath, HOME: "/nonexistent", LC_ALL: "C" },
    encoding: "utf8", timeout: 3500, killSignal: "SIGKILL", maxBuffer: 16384
  });
  if (result.error || result.status !== 0) stop("OWNED_API_LISTENER_UNAVAILABLE");
  const rows = custody.processes(result.stdout);
  if (rows.length !== 1 || !/^node/i.test(rows[0].command)) stop("OWNED_API_LISTENER_NOT_UNIQUE");
  return rows[0].pid;
}
async function observe(id, route, fetchImpl) {
  let response, reader;
  const result = { id, httpStatus: null, observation: "UNREACHABLE_OR_UNSUPPORTED" };
  try {
    response = await fetchImpl(`http://127.0.0.1:18080${route}`, {
      method: "GET", redirect: "error", credentials: "omit",
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(4000)
    });
    result.httpStatus = response.status;
    if (response.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      await response.body?.cancel(); result.observation = "NON_JSON_RESPONSE"; return result;
    }
    reader = response.body.getReader();
    const chunks = []; let bytes = 0;
    for (;;) {
      const part = await reader.read(); if (part.done) break;
      bytes += part.value.byteLength; if (bytes > 8192) throw Error("RESPONSE_LIMIT");
      chunks.push(Buffer.from(part.value));
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error("UNSUPPORTED_BODY");
    if (id === "LOCAL_SETUP_STATUS" && response.status === 200 && typeof data.setupComplete === "boolean") {
      result.observation = "LOCAL_SETUP_STATUS_OBSERVED";
      result.setupComplete = data.setupComplete;
    } else if (id !== "LOCAL_SETUP_STATUS" && response.status === 401 && data.error === "platform_auth_required") {
      result.observation = "LOCAL_PLATFORM_AUTH_REQUIRED";
    } else {
      // Never return remote error text, identities, deployment names or contents.
      result.observation = response.status === 200
        ? "EXPECTED_AUTH_BOUNDARY_NOT_OBSERVED" : "EXPECTED_LOCAL_INTERFACE_NOT_OBSERVED";
      if (id === "LOCAL_NUCLEUS_READ_GATE") result.errorSignal = errorSignal(data);
    }
  } catch { result.observation = "UNREACHABLE_OR_UNSUPPORTED"; }
  finally {
    if (reader) {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  return result;
}
function limits() {
  return { configurationFilesRead: false, credentialsUsed: false, cookiesSent: false,
    credentialValuesReturned: false, rawResponseContentsReturned: false,
    databaseQueryScope: "ONLY_SETUP_STATUS_HANDLER_AGGREGATE_IF_REACHED",
    accountWrites: false, accountsCreated: false, configFilesWritten: false,
    servicesRestarted: false, postRequests: false, encodeRequested: false, telemetryCaptured: false,
    loadedRuntimeBinding: "NOT_VERIFIED", acceptedRecovery: "NOT_VERIFIED",
    offlineLogin: "NOT_VERIFIED", pcmAcceptance: "NOT_VERIFIED", enrollmentMayProceed: false };
}
async function collect(deps = {}) {
  const host = deps.host || { platform: process.platform, arch: process.arch,
    node: Number(process.versions.node.split(".")[0]), uid: process.getuid?.() };
  if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.node) || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid <= 0) stop("NATIVE_MAC_NODE22_USER_REQUIRED");
  const execute = deps.execute || spawnSync, envPath = deps.envPath ?? process.env.PATH;
  const before = listener(host.uid, envPath, execute), observations = [];
  let blocker = null;
  const routes = deps.nucleusOnly === true ? ROUTES.slice(2) : ROUTES;
  for (const [id, route] of routes) {
    const row = await observe(id, route, deps.fetchImpl || fetch);
    observations.push(row);
    if (id === "LOCAL_SETUP_STATUS") {
      if (row.observation !== "LOCAL_SETUP_STATUS_OBSERVED") blocker = "LOCAL_SETUP_INTERFACE_UNVERIFIED";
      else if (row.setupComplete) blocker = "LOCAL_SETUP_ALREADY_COMPLETE_DO_NOT_INITIALIZE";
    } else if (row.observation !== "LOCAL_PLATFORM_AUTH_REQUIRED") {
      blocker = id === "LOCAL_IDENTITY_GATE"
        ? "LOCAL_IDENTITY_AUTH_INTERFACE_UNVERIFIED" : "LOCAL_NUCLEUS_AUTH_INTERFACE_UNVERIFIED";
    }
    if (blocker) break;
  }
  if (listener(host.uid, envPath, execute) !== before) stop("API_LISTENER_CHANGED_DURING_OBSERVATION");
  return { schema: "gp.mac-hub.offline-login-preflight.v1",
    status: deps.nucleusOnly === true
      ? blocker ? "NUCLEUS_READ_GATE_BLOCKED" : "NUCLEUS_READ_GATE_OBSERVED"
      : blocker ? "OFFLINE_LOGIN_INTERFACE_CHECK_BLOCKED" : "OFFLINE_LOGIN_INTERFACES_OBSERVED",
    blocker, observations, ownedApiListenerStable: true,
    runtimeProofScope: "OBSERVED_LOCAL_INTERFACES_NOT_COMPILED_ARTIFACT_ATTESTATION",
    nextGate: deps.nucleusOnly === true
      ? blocker ? "DIAGNOSE_NUCLEUS_READ_GATE" : "VERIFY_NATIVE_RUNTIME_AND_AUTHORIZED_SESSION_BEFORE_TELEMETRY"
      : blocker ? "REVIEW_INTERFACE_BLOCKER" : "VERIFY_RUNTIME_BINDING_AND_ACCEPTED_RECOVERY",
    ...limits(), ...(deps.nucleusOnly === true
      ? { databaseQueryScope: "NO_DIRECT_SQL_REMOTE_NUCLEUS_HANDLER_READS_NOT_VERIFIED" } : {}) };
}
function failure(error) {
  const codes = new Set(["NATIVE_MAC_NODE22_USER_REQUIRED", "OWNED_API_LISTENER_UNAVAILABLE",
    "OWNED_API_LISTENER_NOT_UNIQUE", "API_LISTENER_CHANGED_DURING_OBSERVATION"]);
  return { schema: "gp.mac-hub.offline-login-preflight.v1", status: "STOPPED",
    reason: codes.has(error?.code) ? error.code : "OFFLINE_LOGIN_PREFLIGHT_UNAVAILABLE", ...limits() };
}
module.exports = { ROUTES, collect, observe, failure };
