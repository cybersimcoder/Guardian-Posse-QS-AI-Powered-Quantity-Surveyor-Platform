import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

/** Read-only observations, not a signature, release acceptance or mission lease. */
export function collectBaseline({ root, expectedCommit, receipt, platform = process.platform,
  arch = process.arch, run = spawnSync, now = Date.now() }) {
  const gates = [];
  const check = (name, command, args) => {
    const result = run(command, args, {
      cwd: root, encoding: "utf8", timeout: 45000, maxBuffer: 262144,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const ok = result.status === 0 && !result.error && !result.signal;
    gates.push({ name, status: ok ? "VERIFIED" : "UNVERIFIED" });
    return { ok, output: ok ? result.stdout ?? "" : "" };
  };
  const source = check("exactCleanSource", "bash", [
    path.join(root, "scripts/offline/verify-mac-hub-source-pin.sh"), root, expectedCommit,
  ]);
  const sourceBound = source.ok && source.output.trim() === `SOURCE_PIN_VERIFIED ${expectedCommit.toLowerCase()}`;
  if (!sourceBound) gates[0].status = "UNVERIFIED";
  const native = platform === "darwin" && arch === "arm64";
  gates.push({ name: "nativeAppleSiliconHost", status: native ? "VERIFIED" : "UNVERIFIED" });
  // Never execute a dirty/wrong source tree or cloud-host diagnostics as Mac evidence.
  if (sourceBound && native) {
    const identities = check("nucleusKeychainCorrespondence", process.execPath, [
      path.join(root, "scripts/offline/check-mac-nucleus-identities.mjs"),
    ]);
    if (!/^encoder: MATCH$/m.test(identities.output) || !/^decoder: MATCH$/m.test(identities.output)) {
      gates[gates.length - 1].status = "UNVERIFIED";
    }
    check("configuredPortsAndLan", "bash", [path.join(root, "scripts/offline/verify-hub-ports.sh"), "--quiet"]);
    const accepted = check("installationReceiptAcceptance", process.execPath, [
      path.join(root, "scripts/offline/verify-installation-receipt.mjs"),
      "verify", "--file", receipt, "--expected-architecture", "darwin/arm64",
    ]);
    try {
      const r = JSON.parse(fs.readFileSync(receipt, "utf8"));
      const age = now - Date.parse(r.timestamps?.issuedAt);
      const statAge = now - fs.statSync(receipt).mtimeMs;
      // Legacy/mismatched receipts are retained, never rewritten into new acceptance.
      if (r.componentVersions?.sourceCommit !== expectedCommit.toLowerCase() ||
          !Number.isFinite(age) || age < 0 || age > 300000 || statAge < 0 || statAge > 300000) {
        gates[gates.length - 1].status = "UNVERIFIED";
      }
    } catch { if (accepted.ok) gates[gates.length - 1].status = "UNVERIFIED"; }
  } else {
    for (const name of ["nucleusKeychainCorrespondence", "configuredPortsAndLan", "installationReceiptAcceptance"]) {
      gates.push({ name, status: "NOT_RUN" });
    }
  }
  const sourceChecksPassed = gates.every((g) => g.status === "VERIFIED");
  return {
    schema: "gp.mac-hub.operator-baseline.v1", capturedAt: new Date(now).toISOString(),
    sourceCommit: expectedCommit.toLowerCase(), gates, sourceChecksPassed,
    status: "NOT_READY", productionReady: false, missionStartReady: false,
    authority: "OBSERVATION_ONLY", signature: "NOT_PROVIDED",
    requiredAcceptance: [
      "independently verified signed release and delivered-byte integrity",
      "clean-target restart/reboot and recovery acceptance",
      "fresh hardware-bound actor/node authority and bounded mission approval",
      "Nucleus exact-byte restoration and measured delivered-byte savings",
      "SpiderClaw authorized action, terminal outcome and owner-bound receiver acknowledgement",
      "effective cybersecurity enforcement measured on the approved target",
    ],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = {};
    for (let i = 2; i < process.argv.length; i += 2) {
      const k = process.argv[i], v = process.argv[i + 1];
      if (!["--root", "--expected-source-commit", "--receipt", "--output"].includes(k) || !v || args[k])
        throw new Error("Use --root ROOT --expected-source-commit FULL_SHA --receipt FILE [--output NEW_FILE]");
      args[k] = v;
    }
    const root = path.resolve(args["--root"] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "../.."));
    const expectedCommit = args["--expected-source-commit"];
    if (!/^(?:[a-fA-F0-9]{40}|[a-fA-F0-9]{64})$/.test(expectedCommit ?? "") || !args["--receipt"])
      throw new Error("Exact source commit and installation receipt are required.");
    const report = collectBaseline({ root, expectedCommit, receipt: path.resolve(args["--receipt"]) });
    const text = `${JSON.stringify(report, null, 2)}\n`;
    if (args["--output"]) fs.writeFileSync(args["--output"], text, { flag: "wx", mode: 0o600 });
    process.stdout.write(text);
    process.exitCode = 20; // Observation alone never grants production or mission authority.
  } catch {
    console.error("Baseline collection failed. No installation, key, service or mission was changed.");
    process.exitCode = 1;
  }
}