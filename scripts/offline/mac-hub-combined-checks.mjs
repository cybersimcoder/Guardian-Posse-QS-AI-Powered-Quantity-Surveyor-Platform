#!/usr/bin/env node
/**
 * Mac-only observation coordinator. No install, POST, enrollment, restart,
 * database access, credential copying or network reconfiguration.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { collectHubPreflight, parsePort } from "./collect-mac-hub-live-preflight.mjs";
import { collectQualification } from "./collect-mac-hub-qualification.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCHEMA = "gp.mac-hub.combined-checks.v1";
export const HUBS = ["macbook", "mini"];
export const OBSERVATION_IDS = [
  "host.native", "source.exactClean",
  ...["nativeHardware", "localApi", "apiRuntimeBinding", "anonymousJournalAccess"].map(id => `live.${id}`),
  ...["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"].map(id => `services.${id}`),
  ...["node", "pnpm", "pdftotext", "pdfinfo", "pdftoppm", "tesseract", "englishOcr"].map(id => `tools.${id}`),
  ...["exactCleanSource", "nativeAppleSiliconHost", "nucleusKeychainCorrespondence",
    "configuredPortsAndLan", "installationReceiptAcceptance"].map(id => `baseline.${id}`),
  ...["fileVault", "applicationFirewall", "firewallStealth", "systemIntegrityProtection", "gatekeeper"].map(id => `security.${id}`),
  ...["status", "profile", "services", "intelligenceMode"].map(id => `qualification.${id}`),
];
const PIN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;
const statuses = ["PASS", "FAIL", "BLOCKED", "NOT_TESTED"];
const acceptance = [
  ["releaseSignatures", "Independently verify release/payload/platform signatures, trust pins and delivered bytes."],
  ["hardwareIdentity", "Verify independent enrolled identity and current owner-bound authority on this Hub."],
  ["installedRuntimeBinding", "Bind the installed release, selected port, launchd toolchain and configuration to this runtime; baseline configured-port checks and explicit loopback probes have different scopes."],
  ["localApplications", "Exercise every supported Hub-linked app locally, including protected access and denial cases; record unsupported adapters."],
  ["nucleusRoundtrip", "Witness native telemetry compression, exact-byte restoration and measured byte counts."],
  ["spiderclawGovernance", "Retain approved and denied bounded workflow outcomes, chain continuity and VeriGate readback."],
  ["effectiveEnforcement", "Measure approved target enforcement; settings and telemetry do not prove enforcement."],
  ["recovery", "Accept private backup recovery, restart and reboot-after-unlock/sign-in on this physical Hub; preserve FileVault."],
  ["cutover", "Obtain explicit approval before changing a working runtime, state, keys or service ownership."],
];
const observationStatus = checks => checks.some(c => c.status === "FAIL") ? "FAILED" :
  checks.every(c => c.status === "PASS") ? "PASSED" : "BLOCKED";

export function observeSource({ root, expectedCommit, run = spawnSync }) {
  const result = run("/bin/bash", [
    path.join(HERE, "verify-mac-hub-source-pin.sh"), root, expectedCommit,
  ], { encoding: "utf8", timeout: 45000, maxBuffer: 262144,
    stdio: ["ignore", "pipe", "pipe"] });
  return result.status === 0 && !result.error && !result.signal &&
    result.stdout?.trim() === `SOURCE_PIN_VERIFIED ${expectedCommit}`;
}

/** Fixed version commands only. Output/errors are never copied into reports. */
export function observeDependencies({ run = spawnSync, nodeVersion = process.versions.node } = {}) {
  const checks = [];
  const probe = (tool, args) => {
    try {
      const r = run(tool, args, { encoding: "utf8", timeout: 8000, maxBuffer: 65536,
        env: { ...process.env, COREPACK_ENABLE_NETWORK: "0", COREPACK_ENABLE_DOWNLOAD_PROMPT: "0" },
        stdio: ["ignore", "pipe", "pipe"] });
      return r.status === 0 && !r.error && !r.signal ? `${r.stdout ?? ""}\n${r.stderr ?? ""}` : null;
    } catch { return null; }
  };
  const add = (id, ok, meaning) => checks.push({ id, status: ok ? "PASS" : "BLOCKED", meaning });
  add("tools.node", Number(nodeVersion.split(".")[0]) >= 22,
    "Collector Node is 22+; this does not identify launchd's selected Node.");
  add("tools.pnpm", probe("pnpm", ["--version"])?.trim() === "10.26.1",
    "Available pnpm matches maintained installer 10.26.1; no manager is installed or changed.");
  for (const [name, args, pattern] of [
    ["pdftotext", ["-v"], /^pdftotext version /m],
    ["pdfinfo", ["-v"], /^pdfinfo version /m],
    ["pdftoppm", ["-v"], /^pdftoppm version /m],
    ["tesseract", ["--version"], /^tesseract [0-9]/m],
  ]) {
    add(`tools.${name}`, pattern.test(probe(name, args) ?? ""),
      "Native PDF/OCR version availability only; not a real resume extraction test.");
  }
  add("tools.englishOcr", /^eng\r?$/m.test(probe("tesseract", ["--list-langs"]) ?? ""),
    "English OCR data is listed; Mac extraction and installed API PATH still require workflow acceptance.");
  return checks;
}

export async function collectCombined({
  root, hub, expectedCommit, port = 8080, receipt, phase = "online",
  platform = process.platform, arch = process.arch, now = Date.now(),
  source = observeSource, preflight = collectHubPreflight,
  qualification = collectQualification, dependencies = observeDependencies,
}) {
  if (!HUBS.includes(hub) || !PIN.test(expectedCommit ?? "") ||
      typeof root !== "string" || !root || !["online", "offline"].includes(phase) ||
      (receipt !== undefined && (typeof receipt !== "string" || !receipt))) {
    throw new Error("Hub role, checkout root, reviewed full source commit and supported phase are required.");
  }
  port = parsePort(port);
  expectedCommit = expectedCommit.toLowerCase();
  root = path.resolve(root);
  const checks = [];
  const add = (id, status, meaning) => {
    if (!statuses.includes(status)) status = "BLOCKED";
    checks.push({ id, status, meaning });
  };
  const native = platform === "darwin" && arch === "arm64";
  add("host.native", native ? "PASS" : "BLOCKED", "Native Apple Silicon observation, not enrolled device identity.");
  let pinned = false;
  try { pinned = source({ root, expectedCommit }) === true; } catch { /* Fail closed. */ }
  add("source.exactClean", pinned ? "PASS" : "BLOCKED",
    "Exact clean reviewed Git source; ignored build outputs and signatures are assessed separately.");
  const eligible = native && pinned;
  const observations = { live: null, qualification: null };
  if (eligible) {
    try {
      const live = await preflight({ port });
      if (live?.schema !== "gp.mac-hub.live-preflight.v1") throw new Error();
      observations.live = live;
      for (const name of ["nativeHardware", "localApi", "apiRuntimeBinding", "anonymousJournalAccess"]) {
        const c = live.checks?.[name];
        add(`live.${name}`, ({ pass: "PASS", fail: "FAIL", blocked: "BLOCKED", not_run: "NOT_TESTED" })[c?.result],
          c?.meaning ?? "Required live observation missing.");
      }
      for (const name of ["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"]) {
        const c = live.checks?.services?.[name];
        add(`services.${name}`, ({ pass: "PASS", fail: "FAIL", blocked: "BLOCKED", not_run: "NOT_TESTED" })[c?.result],
          "API-reported service observation; not a functional workflow.");
      }
    } catch {
      add("live.collector", "FAIL", "Live collector failed; no raw service response or error was retained.");
    }
    try {
      const tools = dependencies();
      const ids = ["node", "pnpm", "pdftotext", "pdfinfo", "pdftoppm", "tesseract", "englishOcr"];
      for (const id of ids) {
        const matches = tools.filter(c => c.id === `tools.${id}`);
        const c = matches.length === 1 ? matches[0] : null;
        add(`tools.${id}`, c?.status, c?.meaning ?? "Required dependency observation missing or ambiguous.");
      }
    } catch {
      add("tools.collector", "FAIL", "Dependency collector failed; no raw command output was retained.");
    }
    if (receipt) {
      try {
        const q = await qualification({ root, expectedCommit, receipt: path.resolve(receipt), phase,
          healthUrl: `http://127.0.0.1:${port}/api/hub/health` });
        if (q?.schema !== "gp.mac-hub.equipment-qualification-observation.v1") throw new Error();
        observations.qualification = q;
        for (const name of ["exactCleanSource", "nativeAppleSiliconHost", "nucleusKeychainCorrespondence",
          "configuredPortsAndLan", "installationReceiptAcceptance"]) {
          const matches = q.baseline?.gates?.filter(g => g.name === name) ?? [];
          const value = matches.length === 1 ? matches[0].status : null;
          add(`baseline.${name}`, ({ VERIFIED: "PASS", UNVERIFIED: "BLOCKED", NOT_RUN: "NOT_TESTED" })[value],
            "Maintained baseline observation; receipt checksums are not release signatures.");
        }
        for (const name of ["fileVault", "applicationFirewall", "firewallStealth", "systemIntegrityProtection", "gatekeeper"]) {
          const value = q.nativeSecurity?.checks?.[name];
          add(`security.${name}`, value === "PASS" ? "PASS" : value === "FAIL" ? "FAIL" : "BLOCKED",
            "Native configuration observation only, not measured enforcement.");
        }
        for (const [name, expected] of [["status", "OBSERVED"], ["profile", "OBSERVED"],
          ["services", "REACHABLE"], ["intelligenceMode", "CONFIGURATION_OBSERVED"]]) {
          add(`qualification.${name}`, q.local?.[name] === expected ? "PASS" : "BLOCKED",
            "Existing equipment collector's phase-specific loopback observation.");
        }
      } catch {
        add("qualification.collector", "FAIL", "Equipment collector failed; existing receipts were not changed.");
      }
    } else {
      add("qualification.receipt", "NOT_TESTED",
        "Supply the existing installation receipt to run baseline, Keychain, ports/LAN and native security checks. Do not create a replacement receipt.");
    }
  } else {
    add("live.collector", "NOT_TESTED", "Requires native Mac ARM64 and a clean reviewed source pin; cloud services are never substituted.");
    add("tools.collector", "NOT_TESTED", "Native tools were not probed on an ineligible target.");
    add("qualification.collector", "NOT_TESTED", "Equipment qualification requires the native/source prerequisites.");
  }
  return {
    schema: SCHEMA, capturedAt: new Date(now).toISOString(),
    hub, roleBinding: "OPERATOR_DECLARED_NOT_AUTHENTICATED",
    expectedSourceCommit: expectedCommit, port, phase,
    scope: "two-mac-hubs-first-pi1-deferred", pi1Required: false,
    checks, observations,
    automatedObservations: observationStatus(checks),
    acceptance: acceptance.map(([id, nextStep]) => ({ id, status: "NOT_TESTED", nextStep })),
    status: "NOT_READY", productionReady: false, authority: "OBSERVATION_ONLY",
    signature: "NOT_PROVIDED",
  };
}

export function writePrivateReport(destination, report) {
  // Exclusive creation: never replace prior evidence or follow a destination symlink.
  fs.writeFileSync(destination, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx", mode: 0o600 });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = {};
    const allowed = ["--root", "--hub", "--expected-source-commit", "--port", "--receipt", "--phase", "--output"];
    for (let i = 2; i < process.argv.length; i += 2) {
      const [k, v] = process.argv.slice(i, i + 2);
      if (!allowed.includes(k) || !v || v.startsWith("--") || Object.hasOwn(args, k)) throw new Error();
      args[k] = v;
    }
    const report = await collectCombined({
      root: args["--root"], hub: args["--hub"], expectedCommit: args["--expected-source-commit"],
      port: args["--port"], receipt: args["--receipt"], phase: args["--phase"],
    });
    if (args["--output"]) writePrivateReport(args["--output"], report);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = 20; // Valid observations never authorize install or cutover.
  } catch {
    console.error("Combined Hub checks failed. Use --root CHECKOUT --hub macbook|mini --expected-source-commit REVIEWED_FULL_SHA [--port PORT] [--receipt EXISTING_RECEIPT] [--phase online|offline] [--output NEW_PRIVATE_FILE]. No installation or service change was performed.");
    process.exitCode = 1;
  }
}
