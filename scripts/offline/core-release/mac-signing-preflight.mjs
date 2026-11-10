#!/usr/bin/env node
// Local observations only: never signs, exports keys, changes trust or submits.
import { spawnSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

function localRun(file, args) {
  const result = spawnSync(file, args, {
    encoding: "utf8", input: "", timeout: 8000, killSignal: "SIGKILL",
    maxBuffer: 256 * 1024, windowsHide: true,
  });
  return { ok: !result.error && result.status === 0, stdout: result.stdout || "" };
}
function executable(file) {
  try { accessSync(file, constants.X_OK); return true; } catch { return false; }
}
function safely(run, file, args) {
  try { return run(file, args); } catch { return { ok: false, stdout: "" }; }
}
function identities(result, role) {
  if (!result.ok) return { state: "UNKNOWN", count: null };
  const prefix = `Developer ID ${role}:`;
  const count = result.stdout.split(/\r?\n/).filter(line =>
    /^\s*\d+\)\s+[a-f0-9]{40,64}\s+"/i.test(line) && line.includes(`"${prefix}`)).length;
  return { state: count ? "ENUMERATED_NOT_SIGNING_TESTED" : "NO_MATCHING_VALID_IDENTITY", count };
}

/** Injected probes are for fixture tests, not a hardware or authority attestation. */
export function collectSigningPreflight({
  platform = process.platform, architecture = process.arch,
  nodeMajor = Number(process.versions.node.split(".")[0]),
  run = localRun, canExecute = executable,
} = {}) {
  const report = {
    schema: "gp.mac-signing-preflight.v1",
    status: "PREFLIGHT_INCOMPLETE",
    host: { platform, nodeArchitecture: architecture, nodeMajor },
    checks: {},
    releaseReady: false,
    signingCapability: "NOT_TESTED",
    notarizationAuthorization: "NOT_TESTED",
    releaseArtifactVerification: "NOT_PERFORMED",
    operations: {
      signing: "NOT_PERFORMED", notarizationSubmission: "NOT_PERFORMED",
      keyExport: "NOT_PERFORMED", trustChanges: "NOT_PERFORMED",
      installation: "NOT_PERFORMED", networkProbe: "NOT_PERFORMED",
    },
    scope: "Read-only local tooling and identity enumeration, not proof of signing capability, notarization access, key custody, hardware identity or release acceptance. No identity names, hashes, paths or credential values are reported.",
  };
  if (platform !== "darwin" || nodeMajor < 20) {
    report.status = "UNSUPPORTED_HOST_OR_NODE";
    return report;
  }
  report.checks.arm64NodeProcess = architecture === "arm64";
  for (const [name, file] of Object.entries({
    codesign: "/usr/bin/codesign", productsign: "/usr/bin/productsign",
    pkgutil: "/usr/sbin/pkgutil", spctl: "/usr/sbin/spctl",
  })) {
    try { report.checks[name] = canExecute(file) === true; }
    catch { report.checks[name] = false; }
  }
  const selected = safely(run, "/usr/bin/xcode-select", ["-p"]);
  report.checks.developerDirectorySelected = selected.ok && selected.stdout.trim().startsWith("/");
  for (const tool of ["notarytool", "stapler"]) {
    // Do not invoke xcrun with no selected developer directory; no provisioning.
    const found = report.checks.developerDirectorySelected
      ? safely(run, "/usr/bin/xcrun", ["--no-cache", "--find", tool])
      : { ok: false, stdout: "" };
    report.checks[tool] = found.ok && found.stdout.trim().startsWith("/");
  }
  report.checks.applicationIdentity = identities(
    safely(run, "/usr/bin/security", ["find-identity", "-v", "-p", "codesigning"]), "Application");
  // Basic-policy pairing is a candidate only, not Installer-purpose verification.
  report.checks.installerIdentityBasicPolicy = identities(
    safely(run, "/usr/bin/security", ["find-identity", "-v", "-p", "basic"]), "Installer");
  const ready = Object.values(report.checks).every(value =>
    typeof value === "boolean" ? value : value.count > 0);
  if (ready) report.status = "LOCAL_PREREQUISITES_OBSERVED_NOT_RELEASE_READY";
  return report;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 2) {
    process.stderr.write("Usage: node mac-signing-preflight.mjs (no arguments or credentials)\n");
    process.exitCode = 2;
  } else {
    const report = collectSigningPreflight();
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    process.exitCode = report.status.startsWith("LOCAL_PREREQUISITES_") ? 0
      : report.status === "UNSUPPORTED_HOST_OR_NODE" ? 2 : 1;
  }
}
