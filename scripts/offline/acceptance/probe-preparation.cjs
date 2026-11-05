"use strict";
const path = require("node:path");
const { refuse } = require("./contract.cjs");
const { fixtureLease } = require("./probe-fixtures.cjs");
function renderFixtureProfileIntent(scope) {
  // Branding/lease ownership is checked by the private fixture registry.
  const lease = fixtureLease(scope);
  const q = JSON.stringify, root = scope.root, allowed = path.join(root, "allowed");
  const lines = ["(version 1)", "(deny default)", "(allow process-fork)",
    `(allow process-exec (literal ${q(path.join(root, "bin", "node"))}))`,
    `(allow file-read-metadata (subpath ${q(root)}))`,
    `(allow file-read* (subpath ${q(path.join(root, "source"))}))`,
    `(allow file-read* file-write* (subpath ${q(allowed)}))`,
    `(allow file-read* (literal ${q(path.join(root, "fixture-lease.json"))}))`,
    '(allow file-read* (subpath "/System/Library") (subpath "/usr/lib"))',
    '(allow file-read* (literal "/dev/urandom"))',
    '(allow file-read* file-write* (literal "/dev/null"))',
    `(allow network-outbound (remote tcp "127.0.0.1:${lease.ports.allowed}"))`];
  return { profileIntent: lines.join("\n") + "\n", basis: "WORKSPACE_FIXTURE_POLICY_INTENT",
    nativeSyntaxVerified: false, nativeEnforcementVerified: false, nativeLaunchAuthorized: false };
}
function probePreparationStatus() {
  return Object.freeze({ schema: "gp.mac.containment-probe-preparation.v1",
    status: "SOURCES_PREPARED_NATIVE_EXECUTION_UNAVAILABLE", workspaceFixtureHost: "linux",
    nativeProbeExecuted: false, nativeSandboxInvoked: false, nativeLaunchAuthorized: false,
    browserStarted: false, databaseContacted: false, candidateImported: false, productionReady: false });
}
function refuseNativeProbeExecution() { refuse("NATIVE_PROBE_EXECUTION_NOT_APPROVED"); }
module.exports = { renderFixtureProfileIntent, probePreparationStatus, refuseNativeProbeExecution };
