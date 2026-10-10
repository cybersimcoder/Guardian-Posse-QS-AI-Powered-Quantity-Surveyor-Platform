"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");

const BASELINE = Object.freeze({
  "src/app.ts": "cb744cafeb1feb522545ef87b12e66e8db14c3696f77d12f64d4d63f6f5a9f65",
  "src/middleware/security.ts": "6c482ee090df253d3c3ff07f2a324970c44967872f093d174f92571e39c37e2f",
  "src/routes/nucleus-proxy.ts": "c2744d04af06a5aa17ec9c0f55136392ad1867a87d75685e17a6e1cc5a1662e0",
});
const ADAPTER = "src/middleware/offlineNucleusAuth.ts";
const CLERK_IMPORT = 'import { clerkMiddleware } from "@clerk/express";';
const CLERK_RETURN = "return (clerkMiddleware((req) => ({";
const PROXY_IMPORT = 'import { optionalAuth, requireAuth, requireSuperAdmin } from "../middleware/security.js";';
const STATUS_ROUTE = 'router.get("/nucleus/codebooks/status", requireAuth, requireSuperAdmin,';
const APP_GATE = 'if (req.method === "GET" && /^\\/(?:api|api-server\\/api)\\/nucleus\\/codebooks\\/status$/.test(req.originalUrl.split("?")[0]!) &&\n' +
  "      handleOfflineNucleusAuth(req, res, next)) return;\n  ";
function stop(code) { throw Object.assign(new Error(code), { code }); }
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const count = (text, anchor) => text.split(anchor).length - 1;

function transformApp(text) {
  if (text.includes("handleOfflineNucleusAuth") ||
      count(text, CLERK_IMPORT) !== 1 || count(text, CLERK_RETURN) !== 2)
    stop("APP_INSERTION_POINTS_NOT_EXACT");
  return text.replace(CLERK_IMPORT, CLERK_IMPORT +
    '\nimport { handleOfflineNucleusAuth } from "./middleware/offlineNucleusAuth.js";')
    .split(CLERK_RETURN).join(APP_GATE + CLERK_RETURN);
}
function transformProxy(text) {
  if (text.includes("requireCodebookStatusAccess") ||
      count(text, PROXY_IMPORT) !== 1 || count(text, STATUS_ROUTE) !== 1)
    stop("STATUS_ROUTE_INSERTION_POINTS_NOT_EXACT");
  return text.replace(PROXY_IMPORT, PROXY_IMPORT +
    '\nimport { requireCodebookStatusAccess } from "../middleware/offlineNucleusAuth.js";')
    .replace(STATUS_ROUTE, 'router.get("/nucleus/codebooks/status", requireCodebookStatusAccess,');
}
function buildPlan(sources, adapterText, baseline = BASELINE) {
  for (const [name, expected] of Object.entries(baseline))
    if (typeof sources[name] !== "string" || sha256(sources[name]) !== expected)
      stop("SOURCE_PREIMAGE_MISMATCH");
  const security = sources["src/middleware/security.ts"];
  for (const name of ["requireAuth", "requireSuperAdmin", "requirePlatformAuth",
    "requirePlatformSuperAdmin", "verifyPlatformToken"])
    if (!security.includes(`export function ${name}(`)) stop("LOCAL_AUTH_EXPORT_UNAVAILABLE");
  if (typeof adapterText !== "string" || Buffer.byteLength(adapterText) > 32768 ||
      !adapterText.includes("export function handleOfflineNucleusAuth(") ||
      !adapterText.includes("export function requireCodebookStatusAccess("))
    stop("REVIEWED_ADAPTER_UNAVAILABLE");
  const proposed = {
    "src/app.ts": transformApp(sources["src/app.ts"]),
    "src/routes/nucleus-proxy.ts": transformProxy(sources["src/routes/nucleus-proxy.ts"]),
    [ADAPTER]: adapterText,
  };
  const files = Object.entries(proposed).map(([file, content]) => ({
    file, action: file === ADAPTER ? "CREATE" : "PATCH",
    beforeSha256: baseline[file] ?? null, proposedSha256: sha256(content),
    proposedBytes: Buffer.byteLength(content),
  }));
  return { proposed, files };
}
function limits() {
  return { sourceFilesWritten: false, backupCreated: false, configurationFilesRead: false,
    credentialsUsed: false, rawSourceReturned: false, httpRequests: false,
    servicesRestarted: false, compilationPerformed: false, accountsChanged: false,
    codebookLifecycleChanged: false, loadedRuntimeBinding: "NOT_VERIFIED",
    acceptedRecovery: "NOT_VERIFIED", productionReady: false };
}
function collect({ adapterText } = {}) {
  const uid = process.getuid?.();
  if (process.platform !== "darwin" || process.arch !== "arm64" ||
      !Number.isInteger(uid) || uid <= 0 || Number(process.versions.node.split(".")[0]) < 22)
    stop("NATIVE_MAC_NODE22_OWNER_REQUIRED");
  const root = fs.realpathSync(path.join(os.homedir(), "GuardianPosseHub/artifacts/api-server"));
  const run = args => {
    const result = spawnSync("/usr/sbin/lsof", args, {
      env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", HOME: "/nonexistent", LC_ALL: "C" },
      encoding: "utf8", timeout: 3500, killSignal: "SIGKILL", maxBuffer: 16384,
    });
    if (result.error || result.status !== 0) stop("OWNED_LISTENER_METADATA_UNAVAILABLE");
    return result.stdout;
  };
  const bind = () => {
    const listener = run(["-nP", "-a", "-u", String(uid), "-iTCP:18080", "-sTCP:LISTEN", "-Fpc"]);
    const pids = [...listener.matchAll(/^p(\d+)$/gm)].map(m => m[1]);
    if (pids.length !== 1 || !/^c(?:node|nodejs)$/m.test(listener)) stop("OWNED_NODE_LISTENER_NOT_UNIQUE");
    const cwd = run(["-a", "-p", pids[0], "-d", "cwd", "-Fn"])
      .split("\n").filter(line => line.startsWith("n/")).map(line => line.slice(1));
    if (cwd.length !== 1 || fs.realpathSync(cwd[0]) !== root) stop("API_WORKING_DIRECTORY_MISMATCH");
    return pids[0];
  };
  const before = bind(), sources = {};
  try { fs.lstatSync(path.join(root, ADAPTER)); stop("ADAPTER_PATH_ALREADY_OCCUPIED"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const read = name => {
    const file = path.join(root, name), stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.uid !== uid || stat.size > 524288 ||
        fs.realpathSync(file) !== file) stop("SOURCE_METADATA_UNSAFE");
    const bytes = fs.readFileSync(file), after = fs.lstatSync(file);
    if (bytes.length !== stat.size || stat.ino !== after.ino || stat.dev !== after.dev ||
        stat.mtimeMs !== after.mtimeMs || stat.size !== after.size)
      stop("SOURCE_CHANGED_DURING_READ");
    return bytes.toString("utf8");
  };
  for (const name of Object.keys(BASELINE)) sources[name] = read(name);
  const plan = buildPlan(sources, adapterText);
  for (const [name, expected] of Object.entries(BASELINE))
    if (sha256(read(name)) !== expected) stop("SOURCE_PREIMAGE_MISMATCH");
  // Recheck absence without creating the proposed path.
  try { fs.lstatSync(path.join(root, ADAPTER)); stop("ADAPTER_PATH_ALREADY_OCCUPIED"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  if (bind() !== before) stop("OWNED_LISTENER_CHANGED");
  return { schema: "gp.mac-nucleus.auth-backport-plan.v1",
    status: "SOURCE_BACKPORT_PLAN_AVAILABLE_NOT_APPLIED", files: plan.files,
    unchangedSecuritySha256: BASELINE["src/middleware/security.ts"],
    scope: "EXACT_CODEBOOK_STATUS_GET_ONLY_BOTH_CLERK_PASSES",
    sourcePreimagesMatched: true, listenerCwdRechecked: true, ...limits() };
}
function failure(error) {
  const known = new Set(["NATIVE_MAC_NODE22_OWNER_REQUIRED", "SOURCE_PREIMAGE_MISMATCH",
    "APP_INSERTION_POINTS_NOT_EXACT", "STATUS_ROUTE_INSERTION_POINTS_NOT_EXACT",
    "LOCAL_AUTH_EXPORT_UNAVAILABLE", "REVIEWED_ADAPTER_UNAVAILABLE",
    "OWNED_LISTENER_METADATA_UNAVAILABLE", "OWNED_NODE_LISTENER_NOT_UNIQUE",
    "API_WORKING_DIRECTORY_MISMATCH", "ADAPTER_PATH_ALREADY_OCCUPIED",
    "SOURCE_METADATA_UNSAFE", "SOURCE_CHANGED_DURING_READ", "OWNED_LISTENER_CHANGED"]);
  return { schema: "gp.mac-nucleus.auth-backport-plan.v1", status: "STOPPED",
    reason: known.has(error?.code) ? error.code : "BACKPORT_SOURCE_PLAN_UNAVAILABLE", ...limits() };
}
module.exports = { BASELINE, ADAPTER, sha256, transformApp, transformProxy, buildPlan, collect, failure };
