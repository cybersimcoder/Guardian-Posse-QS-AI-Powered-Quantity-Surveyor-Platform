import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Fixed, read-only native tools. No arbitrary command, sudo, scan or remediation.
export function collectSecurity({ platform = process.platform, uid = process.getuid?.(),
  run = spawnSync, now = Date.now(), includeHardwareObservations = false } = {}) {
  const checks = {};
  const command = (bin, args) => {
    if (platform !== "darwin" || !Number.isInteger(uid)) return null;
    try {
      const r = run(bin, args, { encoding: "utf8", timeout: 5000,
        maxBuffer: 131072, stdio: ["ignore", "pipe", "pipe"] });
      return r.status === 0 && !r.error && !r.signal ? r.stdout : null;
    } catch { return null; }
  };
  const observe = (name, output, on, off) => {
    const enabled = output !== null && on.test(output);
    const disabled = output !== null && off.test(output);
    checks[name] = enabled === disabled ? "UNKNOWN" : enabled ? "PASS" : "FAIL";
  };
  observe("fileVault", command("/usr/bin/fdesetup", ["status"]),
    /^FileVault is On\.\s*$/m, /^FileVault is Off\.\s*$/m);
  observe("applicationFirewall", command("/usr/libexec/ApplicationFirewall/socketfilterfw", ["--getglobalstate"]),
    /Firewall is enabled.*State = [12]/, /Firewall is disabled.*State = 0/);
  observe("firewallStealth", command("/usr/libexec/ApplicationFirewall/socketfilterfw", ["--getstealthmode"]),
    /^(?:Stealth mode enabled|Firewall stealth mode is on)\.?\s*$/m,
    /^(?:Stealth mode disabled|Firewall stealth mode is off)\.?\s*$/m);
  observe("systemIntegrityProtection", command("/usr/bin/csrutil", ["status"]),
    /^System Integrity Protection status: enabled\.\s*$/m,
    /^System Integrity Protection status: disabled\.\s*$/m);
  observe("gatekeeper", command("/usr/sbin/spctl", ["--status"]),
    /^assessments enabled\s*$/m, /^assessments disabled\s*$/m);
  const power = command("/usr/bin/pmset", ["-g", "batt"]);
  observe("acPower", power, /Now drawing from 'AC Power'/, /Now drawing from 'Battery Power'/);
  const job = command("/bin/launchctl", ["print", `gui/${uid}/com.guardianposse.hub`]);
  const jobPid = job?.match(/^\s*pid = (\d+)\s*$/m)?.[1];
  const processes = command("/bin/ps", ["-axo", "pid=,ppid=,comm="]);
  const assertions = command("/usr/bin/pmset", ["-g", "assertions"]);
  const parents = new Map();
  for (const line of processes?.split("\n") ?? []) {
    const row = line.match(/^\s*(\d+)\s+(\d+)\s+(.+)$/);
    if (row) parents.set(row[1], { parent: row[2], command: row[3] });
  }
  const belongsToHub = (pid) => {
    const seen = new Set();
    for (let i = 0; pid && i < 64 && !seen.has(pid); i++) {
      if (pid === jobPid) return true;
      seen.add(pid); pid = parents.get(pid)?.parent;
    }
    return false;
  };
  const assertionOwned = (kind) => (assertions?.split("\n") ?? []).some((line) => {
    const pid = line.match(/^\s*pid (\d+)\(caffeinate\):/)?.[1];
    return pid && new RegExp(`\\b${kind}\\b`).test(line) &&
      /(^|\/)caffeinate$/.test(parents.get(pid)?.command ?? "") && belongsToHub(pid);
  });
  // Aggregate pmset flags or an unrelated caffeinate process are insufficient.
  checks.hubOwnedIdleAssertion = jobPid && processes && assertions
    ? assertionOwned("PreventUserIdleSystemSleep") ? "PASS" : "FAIL" : "UNKNOWN";
  checks.hubOwnedAcSleepAssertion = jobPid && processes && assertions && checks.acPower === "PASS"
    ? assertionOwned("PreventSystemSleep") ? "PASS" : "FAIL" : "UNKNOWN";
  const hardwareRoot = {
    collection: "NOT_REQUESTED", reportedModel: null, reportedFamily: "UNKNOWN",
    secureBootPolicy: "UNVERIFIED", hardwareBackedSigningKey: "UNVERIFIED",
    ownerBoundIdentity: "UNVERIFIED", attestation: "NOT_PROVIDED",
    acceptance: "NOT_READY", scope: "unattested-local-observation-not-hardware-identity",
  };
  if (includeHardwareObservations === true) {
    hardwareRoot.collection = platform === "darwin" ? "REQUESTED" : "UNSUPPORTED_HOST";
    const model = command("/usr/sbin/sysctl", ["-n", "hw.model"])?.trim();
    // Retain only conventional model identifiers, never serials, UUIDs or raw profiler JSON.
    if (/^(?:Mac(?:Book(?:Air|Pro)?|mini|Pro|Studio)?|iMac(?:Pro)?|VirtualMac)\d{1,3},\d{1,3}$/.test(model ?? "")) {
      hardwareRoot.reportedModel = model;
    }
    const arm = command("/usr/sbin/sysctl", ["-n", "hw.optional.arm64"])?.trim();
    if (arm === "1") hardwareRoot.reportedFamily = "APPLE_SILICON_REPORTED";
    else if (arm === "0") {
      try {
        const profile = JSON.parse(command("/usr/sbin/system_profiler", ["SPiBridgeDataType", "-json"]) ?? "null");
        if (Array.isArray(profile?.SPiBridgeDataType) &&
          profile.SPiBridgeDataType.some(item => item?.ibridge_model_name === "Apple T2 Security Chip")) {
          hardwareRoot.reportedFamily = "INTEL_T2_REPORTED";
        }
      } catch { /* Missing, malformed or inaccessible profiler data stays unknown. */ }
    }
  }
  const baselinePassed = platform === "darwin" && Object.values(checks).every((v) => v === "PASS");
  return { schema: "gp.mac-hub.native-security-observation.v1",
    capturedAt: new Date(now).toISOString(), source: platform === "darwin" ? "native-read-only-tools" : "unsupported-host",
    checks, baselinePassed, baselineScope: "configuration-and-power-observations-only",
    hardwareRoot, authority: "OBSERVATION_ONLY", signature: "NOT_PROVIDED",
    productionReady: false, missionStartReady: false,
    limitations: ["No scans or corrective changes executed.",
      "Caffeinate cannot prevent shutdown, manual sleep, lid sleep, thermal protection or power loss.",
      "The existing LaunchAgent starts after user sign-in; FileVault unlock/boot acceptance is separate.",
      "Configuration observations do not prove effective attack containment or compliance.",
      "Reported model/family, SIP, Gatekeeper and FileVault do not attest secure boot or hardware-backed signing-key custody."] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = {};
    for (let i = 2; i < process.argv.length; i += 2) {
      const k = process.argv[i], v = process.argv[i + 1];
      if (!["--output", "--service-uid", "--include-hardware-observations"].includes(k) || !v || args[k]) throw new Error();
      args[k] = v;
    }
    if (args["--service-uid"] && !/^\d{1,10}$/.test(args["--service-uid"])) throw new Error();
    if (args["--include-hardware-observations"] &&
      !["true", "false"].includes(args["--include-hardware-observations"])) throw new Error();
    const report = collectSecurity({
      ...(args["--service-uid"] ? { uid: Number(args["--service-uid"]) } : {}),
      includeHardwareObservations: args["--include-hardware-observations"] === "true",
    });
    const text = `${JSON.stringify(report, null, 2)}\n`;
    if (args["--output"]) fs.writeFileSync(args["--output"], text, { flag: "wx", mode: 0o600 });
    process.stdout.write(text);
    process.exitCode = report.baselinePassed ? 0 : 20;
  } catch {
    console.error("Security observation failed; no security or power settings were changed.");
    process.exitCode = 1;
  }
}