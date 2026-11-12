"use strict";
const path = require("node:path");
const { refuse, assertPolicy } = require("./contract.cjs");
// Produces policy INTENT only. SBPL syntax and effects require native qualification.
function renderProfileIntent(policy, role) {
  assertPolicy(policy);
  if (!["api", "database", "browser"].includes(role)) refuse("INVALID_ACCEPTANCE_ROLE");
  if (role === "browser") refuse("BROWSER_SANDBOX_ADAPTER_NOT_QUALIFIED");
  const root = policy.manifest.runRoot, dirs = policy.directories;
  const executable = path.join(dirs.bin, role === "api" ? "node" : "postgres");
  const quote = JSON.stringify;
  const readOnly = [dirs.source, dirs.dependencies, dirs.bin, "/System/Library", "/usr/lib"];
  const writable = [path.join(dirs.state, role), path.join(dirs.tmp, role), path.join(dirs.logs, role)];
  const lines = ["(version 1)", "(deny default)",
    "(allow process-fork)", `(allow process-exec (literal ${quote(executable)}))`,
    ...readOnly.map(p => `(allow file-read* (subpath ${quote(p)}))`),
    ...writable.map(p => `(allow file-read* file-write* (subpath ${quote(p)}))`),
    '(allow file-read* (literal "/dev/urandom"))',
    '(allow file-read* file-write* (literal "/dev/null"))'];
  if (role === "api") {
    lines.push(`(allow network-inbound (local tcp "127.0.0.1:${policy.manifest.ports.api}"))`);
    lines.push(`(allow network-outbound (remote tcp "127.0.0.1:${policy.manifest.ports.database}"))`);
  } else lines.push(`(allow network-inbound (local tcp "127.0.0.1:${policy.manifest.ports.database}"))`);
  return { schema: "gp.mac.acceptance-profile-intent.v1", role, profile: lines.join("\n") + "\n",
    nativeSyntaxChecked: false, nativeEnforcementVerified: false, executable,
    launchAuthorized: false, productionReady: false };
}
// Deliberately no option, receipt field, environment variable or injection hook
// can turn this source-preparation adapter into native admission.
function nativeAdmissionStatus() {
  return Object.freeze({ status: "BLOCKED", launchAuthorized: false, applicationImported: false,
    reasons: Object.freeze(["NATIVE_KERNEL_DENIAL_PROBES_NOT_QUALIFIED",
      "CHILD_INHERITANCE_NOT_QUALIFIED", "BROWSER_CONTAINMENT_NOT_QUALIFIED",
      "LIVE_DISPOSABLE_DATABASE_OWNERSHIP_NOT_VERIFIED", "FULL_IMPORT_SIDE_EFFECT_REVIEW_NOT_COMPLETED",
      "NATIVE_CRASH_PERSISTENCE_NOT_QUALIFIED", "SOURCE_OVERLAY_NOT_APPLIED_OR_BUILT"]),
    productionReady: false });
}
function refuseNativeExecution() {
  refuse("NATIVE_ACCEPTANCE_EXECUTION_NOT_QUALIFIED");
}
module.exports = { renderProfileIntent, nativeAdmissionStatus, refuseNativeExecution };
