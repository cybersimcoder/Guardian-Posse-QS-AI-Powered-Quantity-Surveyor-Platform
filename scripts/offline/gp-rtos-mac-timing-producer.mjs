#!/usr/bin/env node
/**
 * One explicitly ticketed Mac job; local report only. No source enrollment,
 * background service, network upload, private-key creation or arbitrary commands.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { canonical, validateTicket, verifyReceiptPair } from "./gp-rtos-bridge-contract.mjs";
import { loadBridge, executeTicket, readFile, durableWrite, privateDirectory,
  syncDirectory } from "./gp-rtos-mac-hub-bridge.mjs";
import { validatePublication, signMeasurement, approvalDigest } from "./gp-rtos-timing-contract.mjs";

export const MEASURED_BOUNDARY =
  "governed-job-lifecycle-including-validation-spawn-roundtrip-and-durable-journaling";

export async function executeTimedTicket(bridge, envelope, input, publication, signal) {
  bridge.assertFresh();
  const { approval, authorityPem, authorityKeyId } = publication;
  validatePublication(approval, authorityPem, authorityKeyId, bridge);
  // Reject invalid execution authority before creating even a timing intent.
  validateTicket(envelope, bridge.config, bridge.authorityKey, input);
  if (signal?.aborted) throw new Error("timing_cancelled_before_execution");
  const root = bridge.config.stateRoot;
  privateDirectory(root);
  const timingRoot = path.join(root, "timing");
  try { fs.mkdirSync(timingRoot, { mode: 0o700 }); syncDirectory(root); }
  catch (e) { if (e.code !== "EEXIST") throw e; }
  privateDirectory(timingRoot);
  const runId = randomUUID();
  const dir = path.join(timingRoot, runId);
  fs.mkdirSync(dir, { mode: 0o700 });
  syncDirectory(timingRoot);
  durableWrite(path.join(dir, "intent.json"), {
    schema: "gp.rtos.timing.intent.v1", runId, jobId: envelope.body.jobId,
    ticketHash: envelope.hash, configHash: bridge.configHash,
    approvalSha256: approvalDigest(approval), measuredBoundary: MEASURED_BOUNDARY,
    timestamp: new Date().toISOString(), automaticRetry: false,
  });
  // This is the whole governed job, not a kernel-only latency measurement.
  // Wall time is used only for freshness; never subtract wall-clock timestamps.
  const started = process.hrtime.bigint();
  let pair;
  try {
    pair = await executeTicket(bridge, envelope, input, signal);
  } catch (e) {
    durableWrite(path.join(dir, "unpublished.json"), {
      schema: "gp.rtos.timing.unpublished.v1", reason: "execution_did_not_return_verified_terminal",
      automaticRetry: false, physicalQualification: false,
    });
    throw e;
  }
  const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
  try {
    const verified = verifyReceiptPair(pair.accepted, pair.terminal,
      { ...bridge.config, configHash: bridge.configHash }, bridge.nodeKey);
    if (!verified.terminal.processTerminationVerified ||
        ["configuration_or_binary_changed", "authority_or_process_check_failed"]
          .includes(verified.terminal.reason))
      throw new Error("timing_process_or_identity_unverified");
    bridge.assertFresh();
    validatePublication(approval, authorityPem, authorityKeyId, bridge);
    const outcome = verified.terminal.phase === "completed" ? "completed" :
      verified.terminal.reason === "worker_deadline" ? "timeout" : "failed";
    const submission = signMeasurement(approval, bridge.signingKey, {
      runId, observedAt: new Date().toISOString(), durationMs, outcome,
    });
    // Evidence is durable before the API-ready file becomes visible.
    durableWrite(path.join(dir, "evidence.json"), {
      schema: "gp.rtos.timing.local-evidence.v1", measuredBoundary: MEASURED_BOUNDARY,
      submission, approval, authorityPublicKey: authorityPem, authorityKeyId,
      acceptedHash: pair.accepted.hash, terminalHash: pair.terminal.hash,
      jobId: envelope.body.jobId, configHash: bridge.configHash,
      productionReady: false, hardwareClockAttested: false,
      receiverAdmission: "not_attempted", automaticRetry: false,
    });
    durableWrite(path.join(dir, "submission.json"), submission);
    return { schema: "gp.rtos.timing.produced.v1", outcome, durationMs,
      deadlineMs: approval.body.deadlineMs,
      withinDeclaredBudget: outcome === "completed" && durationMs <= approval.body.deadlineMs,
      submissionFile: path.join(dir, "submission.json"),
      evidenceFile: path.join(dir, "evidence.json"), receiverAdmission: "not_attempted",
      productionReady: false };
  } catch (e) {
    durableWrite(path.join(dir, "unpublished.json"), {
      schema: "gp.rtos.timing.unpublished.v1", reason: "timing_verification_or_persistence_failed",
      automaticRetry: false, physicalQualification: false,
    });
    throw e;
  }
}

async function main(args) {
  const mode = args.shift(), options = {};
  const required = ["--config", "--config-sha256", "--publication-approval",
    "--publication-authority-key", "--publication-authority-sha256"];
  const allowed = [...required, "--ticket", "--input"];
  while (args.length) {
    const key = args.shift(), value = args.shift();
    if (!allowed.includes(key) || !value || options[key]) throw new Error("invalid_arguments");
    options[key] = value;
  }
  if (!["inspect", "run"].includes(mode) || required.some(k => !options[k]) ||
      (mode === "run") !== !!options["--ticket"] || (mode === "run") !== !!options["--input"])
    throw new Error("invalid_arguments");
  // No CLI platform, clock, worker or Apple-signature bypass.
  const bridge = loadBridge(options["--config"], options["--config-sha256"]);
  const publication = {
    approval: JSON.parse(readFile(options["--publication-approval"], 16384)),
    authorityPem: readFile(options["--publication-authority-key"], 4096).toString("utf8"),
    authorityKeyId: options["--publication-authority-sha256"],
  };
  validatePublication(publication.approval, publication.authorityPem, publication.authorityKeyId, bridge);
  if (mode === "inspect") {
    console.log(canonical({ schema: "gp.rtos.timing.preflight.v1",
      publicationApproval: "verified", measuredBoundary: MEASURED_BOUNDARY,
      execution: "not_attempted", receiverAdmission: "not_attempted", productionReady: false }));
    return;
  }
  const ticket = JSON.parse(readFile(options["--ticket"], 16384, true));
  const input = readFile(options["--input"], bridge.config.maxInputBytes, true);
  const controller = new AbortController(), abort = () => controller.abort();
  process.once("SIGINT", abort); process.once("SIGTERM", abort);
  try {
    const result = await executeTimedTicket(bridge, ticket, input, publication, controller.signal);
    console.log(canonical(result));
    if (result.outcome !== "completed" || !result.withinDeclaredBudget) process.exitCode = 2;
  } finally {
    process.removeListener("SIGINT", abort); process.removeListener("SIGTERM", abort);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch(() => {
    // No keys, raw input, native output or arbitrary filesystem diagnostics.
    console.error("GP_RTOS timing: blocked or failed; retain local journals. No automatic retry.");
    process.exitCode = 1;
  });
