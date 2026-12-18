#!/usr/bin/env node
/**
 * Coordinated Sovereign Pi 1 <-> Mac Hub Governance Qualification Script (Read-Only).
 *
 * Inspects local Pi 1 state, Ed25519 identity, Hub-Ack key pinning, Master Switch mode,
 * sensor pulse collector health, and (optionally) Hub governance trail readiness.
 *
 * STRICT-HONESTY: Synthetic or non-ARM64 runs always report `hardwareQualified: false`.
 * Running this script never mutates keys, chain state, enrollments, or services.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readPiSensorPulses } from "./pi-fleet-agent.mjs";

const root = process.env.PI_FLEET_ROOT || "/var/lib/pi-fleet";
const configFile = process.env.PI_FLEET_CONFIG || "/etc/pi-fleet/agent.json";
const chainFile = path.join(root, "chain.json");
const spoolDir = path.join(root, "spool");

function safeReadJson(file) {
  try {
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export async function runPi1Qualification() {
  const hostPlatform = process.platform;
  const hostArch = process.arch;
  const isPhysicalPiArm64 = hostPlatform === "linux" && hostArch === "arm64";

  const config = safeReadJson(configFile);
  const chain = safeReadJson(chainFile);
  const sensorPulses = readPiSensorPulses();

  const spoolFiles = fs.existsSync(spoolDir)
    ? fs.readdirSync(spoolDir).filter((n) => /^\d+\.json$/.test(n))
    : [];

  const hubKeyPinned = Boolean(
    typeof config?.hubAckPublicKeyPem === "string" && config.hubAckPublicKeyPem.trim().length > 0,
  );
  const hubKeyFingerprint = hubKeyPinned
    ? crypto.createHash("sha256").update(config.hubAckPublicKeyPem.trim()).digest("hex")
    : null;

  const checks = [
    {
      id: "host_arm64_linux",
      label: "Running on physical Linux ARM64 Pi 1 hardware",
      pass: isPhysicalPiArm64,
      detail: `${hostPlatform}/${hostArch} (${os.hostname()})`,
    },
    {
      id: "enrolled_sovereign_identity",
      label: "Enrolled sovereign Ed25519 identity present",
      pass: Boolean(config?.enrolled === true && config?.role === "sovereign" && config?.nodeId && config?.keyId),
      detail: config?.nodeId ? `nodeId=${config.nodeId} role=${config.role ?? "unknown"}` : "No enrolled agent.json found",
    },
    {
      id: "chain_journal_active",
      label: "Signed receipt chain journal has verified acceptance",
      pass: Boolean(Number.isSafeInteger(chain?.epochSeq) && chain.epochSeq > 0 && chain?.lastAcceptedHeartbeat?.receiptHash),
      detail: chain?.epochSeq ? `epochSeq=${chain.epochSeq}` : "No accepted receipt recorded yet",
    },
    {
      id: "hub_ack_key_pinned",
      label: "Hub Ed25519 acknowledgement public key pinned in agent.json",
      pass: hubKeyPinned,
      detail: hubKeyFingerprint ? `sha256=${hubKeyFingerprint.slice(0, 16)}…` : "hubAckPublicKeyPem not configured",
    },
    {
      id: "hub_ack_verified",
      label: "Latest Hub reply passed two-way Ed25519 acknowledgement verification",
      pass: chain?.hubAckVerified === true,
      detail: chain?.hubAckVerified === true ? "Verified" : "Unverified or not yet pinned",
    },
    {
      id: "master_switch_synced",
      label: "Master Pipeline Switch policy synced from Hub",
      pass: Boolean(chain?.pipelineControl?.mode && chain?.pipelineControl?.receiptHash),
      detail: chain?.pipelineControl
        ? `mode=${chain.pipelineControl.mode} source=${chain.pipelineControl.source}`
        : "Default local mode (no Hub policy synced yet)",
    },
    {
      id: "nucleus_mac_restoration",
      label: "Apple Silicon Mac Hub confirmed verified-lossless NC2 restoration",
      pass: Boolean(
        chain?.lastAcceptedHeartbeat?.nucleusCompression?.status === "verified-lossless" &&
        chain?.lastAcceptedHeartbeat?.nucleusCompression?.decoderPlatform === "darwin" &&
        chain?.lastAcceptedHeartbeat?.nucleusCompression?.decoderArch === "arm64",
      ),
      detail: chain?.lastAcceptedHeartbeat?.nucleusCompression?.status ?? "No NC2 restoration recorded",
    },
    {
      id: "sensor_pulses_available",
      label: "Hardware sensor pulse collector reporting numeric telemetry",
      pass: Object.keys(sensorPulses).length > 0,
      detail: Object.keys(sensorPulses).length > 0
        ? Object.entries(sensorPulses).map(([k, v]) => `${k}=${v}`).join(", ")
        : "No sensor channels read",
    },
    {
      id: "spool_drained",
      label: "Offline receipt spool currently drained (0 pending)",
      pass: spoolFiles.length === 0,
      detail: `${spoolFiles.length} pending spooled receipt(s)`,
    },
    {
      id: "codebook_v2_synced",
      label: "Signed PCM4 Codebook Full v2 verified locally against pinned signer key",
      pass: Boolean(
        typeof config?.codebookSignerPublicKeyPem === "string" &&
        config.codebookSignerPublicKeyPem.trim().length > 0 &&
        chain?.codebookSync?.status === "synced" &&
        chain?.codebookSync?.verifiedLocally === true &&
        fs.existsSync(path.join(root, "codebooks", "active-codebook-v2.json")),
      ),
      detail: chain?.codebookSync?.status === "synced"
        ? `codebook=${chain.codebookSync.codebookId} state=${chain.codebookSync.state} digest=${String(chain.codebookSync.artifactDigest ?? "").slice(0, 16)}…`
        : (chain?.codebookSync?.status ?? "NC2 baseline only (no pinned Codebook Full v2 synced)"),
    },
  ];

  const passedCount = checks.filter((c) => c.pass).length;
  const allPassed = passedCount === checks.length;

  return {
    schema: "gp.pi1.governance-qualification.v1",
    evaluatedAt: new Date().toISOString(),
    hardwareQualified: isPhysicalPiArm64 && allPassed,
    summary: {
      passed: passedCount,
      total: checks.length,
      note: isPhysicalPiArm64 && allPassed
        ? "All Pi 1 <-> Mac Hub governance checks passed on ARM64 hardware."
        : "Not yet hardware-qualified. Resolve failed checks on physical ARM64 Pi 1 + Apple Silicon Mac Hub.",
    },
    checks,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await runPi1Qualification();
  console.log(JSON.stringify(report, null, 2));
}
