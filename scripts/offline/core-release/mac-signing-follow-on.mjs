// Gated, operator-run probes. No production artifact or private-key input.
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, writeFileSync, readFileSync, lstatSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, basename } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const SOURCE = "int main(void) { return 0; }\n";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
export function systemProbe(file, args, timeout = 15000) {
  const result = spawnSync(file, args, {
    encoding: "utf8", input: "", timeout, killSignal: "SIGKILL", maxBuffer: 1024 * 1024,
    env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", HOME: homedir(), LANG: "C", LC_ALL: "C" },
  });
  return {
    ok: !result.error && result.status === 0,
    stdout: result.stdout || "", stderr: result.stderr || "",
  };
}
export function validateFollowOn(request) {
  if (request.mode === "timestamp") {
    if (request.approve !== true || !/^[a-f0-9]{40}$/i.test(request.identity || "") ||
        !/^[A-Z0-9]{10}$/.test(request.team || "")) return false;
    return true;
  }
  return request.mode === "notarization-access" && request.approve === true &&
    /^[A-Za-z0-9][A-Za-z0-9_. -]{0,63}$/.test(request.profile || "");
}
/** Dependency injection supports synthetic fixtures; it does not attest a host. */
export function runSigningFollowOn(request, {
  platform = process.platform, architecture = process.arch,
  nodeMajor = Number(process.versions.node.split(".")[0]), run = systemProbe,
  createStage = () => mkdtempSync(join(realpathSync(tmpdir()), "gp-signing-probe-")),
} = {}) {
  const report = {
    schema: "gp.mac-signing-follow-on.v1", mode: request.mode,
    status: "REFUSED", failureStage: null, releaseReady: false,
    authority: "Operator CLI consent only; not independently authenticated approval",
    evidence: "Local tool-reported observations, not signed or hardware-attested evidence",
    operations: {
      compilation: "NOT_PERFORMED", probeSigning: "NOT_PERFORMED",
      historyRead: "NOT_PERFORMED", notarizationSubmission: "NOT_PERFORMED",
      probeExecution: "NOT_PERFORMED", installation: "NOT_PERFORMED",
      keyExport: "NOT_PERFORMED", trustChanges: "NOT_PERFORMED",
    },
    network: "NOT_ATTEMPTED",
    scope: "Disposable probe or read-only history access only. Not release signing, notarization acceptance, production authorization or native RTOS qualification.",
  };
  if (!validateFollowOn(request)) { report.failureStage = "consent_or_arguments"; return report; }
  if (platform !== "darwin" || architecture !== "arm64" || nodeMajor < 20) {
    report.failureStage = "host_or_node"; return report;
  }
  let stage, safeStage = false, phase = "tool_source_binding";
  function command(file, args, timeout) {
    const result = run(file, args, timeout);
    if (!result.ok) throw Error("PROBE_FAILED");
    return result;
  }
  function binaryHash(file) {
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > 16 * 1024 * 1024)
      throw Error("INVALID_PROBE_FILE");
    return hash(readFileSync(file));
  }
  try {
    report.bindings = {
      probeModuleSourceSha256: hash(readFileSync(fileURLToPath(import.meta.url))),
      probeCliSourceSha256: hash(readFileSync(fileURLToPath(new URL("./mac-signing-follow-on-cli.mjs", import.meta.url)))),
    };
    phase = "developer_directory";
    const selected = command("/usr/bin/xcode-select", ["-p"]);
    if (!selected.stdout.trim().startsWith("/")) throw Error("NO_DEVELOPER_DIRECTORY");
    if (request.mode === "notarization-access") {
      phase = "read_only_notarization_history";
      report.operations.historyRead = "ATTEMPTED_OUTCOME_UNKNOWN";
      report.network = "AUTHORIZED_READ_REQUEST_ATTEMPTED";
      const output = command("/usr/bin/xcrun", [
        "--no-cache", "notarytool", "history", "--keychain-profile", request.profile,
        "--output-format", "json",
      ], 60000);
      phase = "history_response_validation";
      const response = JSON.parse(output.stdout);
      if (!response || !Array.isArray(response.history) || response.history.length > 1000)
        throw Error("UNSUPPORTED_HISTORY_RESPONSE");
      report.operations.historyRead = "COMPLETED";
      report.status = "READ_ONLY_HISTORY_ACCESS_OBSERVED";
      report.scope += " A successful history read does not prove authority to notarize a future artifact.";
      return report;
    }
    phase = "exact_application_identity";
    const listed = command("/usr/bin/security", ["find-identity", "-v", "-p", "codesigning"]).stdout;
    const matching = listed.split(/\r?\n/).filter(line => {
      const match = /^\s*\d+\)\s+([a-f0-9]{40})\s+"Developer ID Application:.*\(([A-Z0-9]{10})\)"\s*$/i.exec(line);
      return match && match[1].toLowerCase() === request.identity.toLowerCase() && match[2] === request.team;
    });
    if (matching.length !== 1) throw Error("IDENTITY_NOT_UNIQUELY_MATCHED");
    phase = "private_probe_staging";
    stage = createStage();
    const stageStat = lstatSync(stage);
    if (!stageStat.isDirectory() || stageStat.isSymbolicLink() ||
        (stageStat.mode & 0o077) !== 0 || stageStat.uid !== process.getuid())
      throw Error("UNSAFE_PROBE_DIRECTORY");
    safeStage = true;
    const source = join(stage, "probe.c"), binary = join(stage, "probe");
    writeFileSync(source, SOURCE, { flag: "wx", mode: 0o600 });
    phase = "compile_disposable_probe";
    report.operations.compilation = "ATTEMPTED_OUTCOME_UNKNOWN";
    command("/usr/bin/xcrun", ["--no-cache", "clang", "-arch", "arm64", source, "-o", binary], 60000);
    report.operations.compilation = "COMPLETED";
    phase = "probe_architecture";
    if (command("/usr/bin/lipo", ["-archs", binary]).stdout.trim() !== "arm64")
      throw Error("WRONG_PROBE_ARCHITECTURE");
    Object.assign(report.bindings, { sourceSha256: hash(SOURCE), unsignedBinarySha256: binaryHash(binary) });
    phase = "sign_disposable_probe_with_timestamp";
    report.operations.probeSigning = "ATTEMPTED_OUTCOME_UNKNOWN";
    report.network = "AUTHORIZED_TIMESTAMP_REQUEST_ATTEMPTED";
    command("/usr/bin/codesign", [
      "--force", "--sign", request.identity, "--timestamp", "--options", "runtime", binary,
    ], 60000);
    phase = "verify_probe_signature";
    command("/usr/bin/codesign", ["--verify", "--strict", "--verbose=4", binary], 30000);
    phase = "verify_probe_identity_and_timestamp";
    const displayed = command("/usr/bin/codesign", ["--display", "--verbose=4", binary]);
    const text = displayed.stdout + "\n" + displayed.stderr;
    const team = /^TeamIdentifier=([A-Z0-9]{10})\s*$/m.exec(text)?.[1];
    const stamp = /^Timestamp=(.+)$/m.exec(text)?.[1]?.trim();
    if (team !== request.team || !stamp || /^(none|unavailable)$/i.test(stamp) ||
        !/^Authority=Developer ID Application:/m.test(text) ||
        !/flags=0x[a-f0-9]+\([^)]*\bruntime\b/i.test(text)) throw Error("DISPLAY_BINDING_FAILED");
    report.bindings.signedBinarySha256 = binaryHash(binary);
    report.operations.probeSigning = "COMPLETED_VERIFIED_BY_CODESIGN";
    report.timestamp = "PRESENT_IN_VERIFIED_CODESIGN_DISPLAY";
    report.status = "DISPOSABLE_TIMESTAMPED_SIGNATURE_OBSERVED";
  } catch {
    report.status = "FAILED";
    report.failureStage = phase;
  }
  if (stage && safeStage) {
    report.retainedProbeDirectoryName = basename(stage);
    report.retention = "Private OS-user temporary directory; no automatic cleanup or Hub changes. Contains probe inputs/results, not private keys.";
    try {
      writeFileSync(join(stage, "probe-report.json"), JSON.stringify(report, null, 2) + "\n",
        { flag: "wx", mode: 0o600 });
    } catch {
      report.status = "FAILED"; report.failureStage = "retain_probe_report";
    }
  }
  return report;
}
