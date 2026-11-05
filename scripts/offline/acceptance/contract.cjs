"use strict";
const path = require("node:path"), crypto = require("node:crypto");
const MARKER = "GP_ISOLATED_ACCEPTANCE";
const validatedPolicies = new WeakSet();
const EFFECTS = Object.freeze(["relay", "recruiting", "notifications", "payments", "telemetry",
  "piCommands", "training", "schemaInitialization"]);
function refuse(code) { throw Object.assign(Error(code), { code }); }
function exact(value, keys, code) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).sort().join("\0") !== [...keys].sort().join("\0")) refuse(code);
}
function digest(bytes) { return crypto.createHash("sha256").update(bytes).digest("hex"); }
const hex = s => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
function absolute(p) {
  if (typeof p !== "string" || !path.isAbsolute(p) || path.normalize(p) !== p ||
      p === "/" || /[\\\x00-\x1f\x7f]/.test(p) || p.endsWith("/")) refuse("UNSAFE_ACCEPTANCE_PATH");
  return p;
}
function instant(s) {
  if (typeof s !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s) ||
      !Number.isFinite(Date.parse(s)) || new Date(s).toISOString() !== s) refuse("INVALID_ACCEPTANCE_TIME");
  return Date.parse(s);
}
function port(n) {
  if (!Number.isInteger(n) || n < 1024 || n > 65535) refuse("INVALID_ACCEPTANCE_PORT");
}
// This validates correspondence with an external human approval; it is not a signature.
function validateContract(bytes, { approvedDigest, home, now = Date.now(), listeners } = {}) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 32768 || !hex(approvedDigest) ||
      digest(bytes) !== approvedDigest) refuse("ACCEPTANCE_APPROVAL_HASH_MISMATCH");
  const text = bytes.toString("utf8");
  if (!Buffer.from(text).equals(bytes)) refuse("INVALID_ACCEPTANCE_UTF8");
  let m; try { m = JSON.parse(text); } catch { refuse("INVALID_ACCEPTANCE_JSON"); }
  if (JSON.stringify(m) + "\n" !== text) refuse("NONCANONICAL_ACCEPTANCE_JSON");
  exact(m, ["schema", "runId", "sourceCommit", "sourceInventorySha256", "artifactInventorySha256",
    "issuedAt", "expiresAt", "attemptLimit", "runRoot", "ports", "database", "effects"], "INVALID_ACCEPTANCE_CONTRACT");
  if (m.schema !== "gp.mac.acceptance-contract.v1" || !/^[a-z0-9-]{12,64}$/.test(m.runId || "") ||
      !/^[a-f0-9]{40}$/.test(m.sourceCommit || "") || !hex(m.sourceInventorySha256) ||
      !hex(m.artifactInventorySha256) || m.attemptLimit !== 1) refuse("INVALID_ACCEPTANCE_SCOPE");
  const issued = instant(m.issuedAt), expires = instant(m.expiresAt);
  if (!Number.isFinite(now) || issued > now || expires <= now || expires <= issued ||
      expires - issued > 15 * 60000) refuse("ACCEPTANCE_EXPIRED_OR_UNBOUNDED");
  absolute(home); absolute(m.runRoot);
  if (path.dirname(m.runRoot) !== home || !/^GuardianPosseHub-acceptance\.[A-Za-z0-9]{6}$/.test(path.basename(m.runRoot)))
    refuse("ACCEPTANCE_ROOT_NOT_DISPOSABLE");
  exact(m.ports, ["api", "ui", "database"], "INVALID_ACCEPTANCE_ENDPOINTS");
  Object.values(m.ports).forEach(port);
  if (new Set(Object.values(m.ports)).size !== 3) refuse("ACCEPTANCE_ENDPOINT_COLLISION");
  // Defense in depth: never use conventional operational service ports.
  const protectedPorts = new Set([8080, 18080, 5432, 11434, 7340, 7341,
    ...Array.from({ length: 12 }, (_, i) => 5173 + i)]);
  if (Object.values(m.ports).some(p => protectedPorts.has(p))) refuse("OPERATIONAL_PORT_FORBIDDEN");
  exact(listeners, ["status", "observedAt", "ports"], "ACCEPTANCE_LISTENERS_UNKNOWN");
  if (listeners.status !== "OBSERVED" || !Number.isSafeInteger(listeners.observedAt) ||
      listeners.observedAt > now || now - listeners.observedAt > 30000 ||
      !Array.isArray(listeners.ports) || listeners.ports.length > 512 ||
      listeners.ports.some(p => !Number.isInteger(p) || p < 1 || p > 65535))
    refuse("ACCEPTANCE_LISTENERS_UNKNOWN");
  if (Object.values(m.ports).some(p => listeners.ports.includes(p))) refuse("ACCEPTANCE_PORT_OCCUPIED");
  exact(m.database, ["host", "port", "name", "role"], "INVALID_ACCEPTANCE_DATABASE");
  if (m.database.host !== "127.0.0.1" || m.database.port !== m.ports.database ||
      m.database.name !== `gp_acceptance_${m.runId.replace(/-/g, "_")}` ||
      m.database.role !== m.database.name) refuse("ACCEPTANCE_DATABASE_NOT_ISOLATED");
  exact(m.effects, EFFECTS, "INVALID_ACCEPTANCE_EFFECTS");
  if (EFFECTS.some(name => m.effects[name] !== false)) refuse("UNAPPROVED_ACCEPTANCE_EFFECT");
  // Freeze the copy rather than trusting the caller's later mutation.
  const directories = Object.fromEntries(["source", "dependencies", "bin", "state", "tmp", "logs", "browser"]
    .map(name => [name, path.join(m.runRoot, name)]));
  const policy = deepFreeze({ manifest: m, approvedDigest, directories,
    endpoints: { api: `http://127.0.0.1:${m.ports.api}`, ui: `http://127.0.0.1:${m.ports.ui}` },
    expiresAt: expires, portReservation: "NOT_PERFORMED", approvalMeaning: "HASH_CORRESPONDENCE_NOT_SIGNATURE" });
  validatedPolicies.add(policy); return policy;
}
function assertPolicy(policy) {
  if (!policy || !validatedPolicies.has(policy)) refuse("ACCEPTANCE_POLICY_NOT_VALIDATED");
}
function deepFreeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object") deepFreeze(child);
  return Object.freeze(value);
}
// Construct a new environment; never spread/inherit an operational environment.
function buildEnvironment(policy) {
  assertPolicy(policy);
  return Object.freeze({ PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C",
    HOME: policy.directories.state, TMPDIR: policy.directories.tmp,
    [MARKER]: "1", PORT: String(policy.manifest.ports.api),
    HUB_API_PORT: String(policy.manifest.ports.api), GUARDIAN_PORT: String(policy.manifest.ports.ui),
    PGHOST: policy.manifest.database.host, PGPORT: String(policy.manifest.database.port),
    PGDATABASE: policy.manifest.database.name, PGUSER: policy.manifest.database.role });
}
function assertEnvironment(policy, env) {
  const expected = buildEnvironment(policy);
  if (!env || Object.keys(env).sort().join("\0") !== Object.keys(expected).sort().join("\0") ||
      Object.entries(expected).some(([name, value]) => env[name] !== value))
    refuse("ACCEPTANCE_ENVIRONMENT_NOT_EXACT");
}
function verifyDatabaseObservation(policy, observation) {
  assertPolicy(policy);
  exact(observation, ["host", "port", "name", "role", "clusterId", "expectedClusterId", "ownedInstanceVerified"],
    "ACCEPTANCE_DATABASE_UNVERIFIED");
  if (observation.ownedInstanceVerified !== true || !/^[0-9]{10,24}$/.test(observation.clusterId || "") ||
      observation.clusterId !== observation.expectedClusterId ||
      Object.entries(policy.manifest.database).some(([k, v]) => observation[k] !== v))
    refuse("ACCEPTANCE_DATABASE_UNVERIFIED");
  // Only a comparison primitive. A JSON observation cannot authorize native startup.
  return { matchesExpectedTestDestination: true, nativeAuthority: false };
}
function evaluateReadiness(checks) {
  exact(checks, ["graphReady", "databaseVerified", "effectsDisabled", "nativeContainment",
    "browserContainment", "dependenciesVerified", "routingVerified", "cleanupKnown"], "INVALID_ACCEPTANCE_READINESS");
  const missing = Object.entries(checks).filter(([, v]) => v !== true).map(([k]) => k);
  return { status: missing.length ? "NOT_READY" : "MODEL_PREREQUISITES_MATCHED_NOT_NATIVE_AUTHORITY",
    missing, nativeLaunchAuthorized: false, productionReady: false };
}
module.exports = { MARKER, EFFECTS, refuse, digest, validateContract, buildEnvironment,
  assertEnvironment, verifyDatabaseObservation, evaluateReadiness, assertPolicy };
