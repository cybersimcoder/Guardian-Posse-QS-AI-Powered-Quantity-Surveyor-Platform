/**
 * Measures the EXISTING deterministic deepCheck packet re-verification.
 * No HTTP, database, LLM, authenticated admission or Governor execution is timed.
 * Optional input: an array of retained UplinkMessage packets, read locally.
 */
import { readFileSync, statSync } from "node:fs";
import { cpus, platform, arch } from "node:os";
import { UplinkMessageSchema, type UplinkMessage } from "@workspace/verigate-contract";
import { verifyPayload, makeTrack } from "@workspace/verigate-edge";
import { deepCheck } from "../src/services/verigateCore.js";

const args = process.argv.slice(2);
let iterations = 5000;
let input: string | undefined;
let enforce = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--iterations") iterations = Number(args[++i]);
  else if (args[i] === "--input") {
    input = args[++i];
    if (!input || input.startsWith("--")) throw new Error("--input requires a local JSON file");
  } else if (args[i] === "--enforce") enforce = true;
  else throw new Error("Usage: bench-verigate-receipts.ts [--iterations N] [--input local-packets.json] [--enforce]");
}
if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > 1_000_000) {
  throw new Error("Iterations must be an integer from 1 to 1000000");
}
let raw: unknown;
if (input) {
  if (statSync(input).size > 16 * 1024 * 1024) throw new Error("Input exceeds 16 MiB");
  raw = JSON.parse(readFileSync(input, "utf8"));
} else {
  raw = Array.from({ length: 32 }, () => {
    const payload = makeTrack("clean");
    return { payload, receipt: verifyPayload(payload).receipt, reason: "sampled" };
  });
}
if (!Array.isArray(raw) || raw.length === 0 || raw.length > 1000) {
  throw new Error("Input must contain 1–1000 receipt packets");
}
// Schema parsing is repeated INSIDE timing below: do not time only a trusted object.
const wirePackets = raw.map(packet => JSON.stringify(UplinkMessageSchema.parse(packet)));
if (wirePackets.some(packet => Buffer.byteLength(packet) > 64 * 1024)) {
  throw new Error("A packet exceeds the benchmark's 64 KiB bound");
}
function check(wire: string) {
  const packet: UplinkMessage = UplinkMessageSchema.parse(JSON.parse(wire));
  return deepCheck(packet);
}
// Correctness guards are not counted as performance successes.
const payload = makeTrack("clean");
const receipt = verifyPayload(payload).receipt;
if (deepCheck({ payload, receipt, reason: "sampled" }).reconciledVerdict !== "verified" ||
    deepCheck({ receipt, reason: "sampled" }).reconciledVerdict !== "rejected" ||
    deepCheck({ payload, receipt: { ...receipt, digest: "0".repeat(64) }, reason: "sampled" })
      .reconciledVerdict !== "rejected") {
  throw new Error("Packet verification correctness guard failed");
}
const baseline = wirePackets.map(check);
for (let i = 0; i < 1000; i++) check(wirePackets[i % wirePackets.length]);
const samples: number[] = [];
let unstable = 0;
let verified = 0;
for (let i = 0; i < iterations; i++) {
  const index = i % wirePackets.length;
  const start = performance.now();
  const result = check(wirePackets[index]);
  samples.push((performance.now() - start) * 1000);
  if (!result.stable || result.reconciledVerdict !== baseline[index].reconciledVerdict ||
      result.calibratedConfidence !== baseline[index].calibratedConfidence) unstable++;
  if (result.reconciledVerdict === "verified") verified++;
}
samples.sort((a, b) => a - b);
const percentile = (p: number) => samples[Math.max(0, Math.ceil(samples.length * p) - 1)];
const misses = samples.filter(value => value >= 1000).length;
console.log(JSON.stringify({
  scope: "local JSON parsing + schema validation + existing deterministic VeriGate deepCheck, including replay-stability pass",
  source: input ? "LOCAL_SUPPLIED_PACKETS" : "SYNTHETIC_CLEAN_PACKETS",
  measuredAt: new Date().toISOString(),
  host: { platform: platform(), architecture: arch(), node: process.version, cpu: cpus()[0]?.model ?? "UNKNOWN" },
  iterations, packetCount: wirePackets.length,
  maxPacketBytes: Math.max(...wirePackets.map(value => Buffer.byteLength(value))),
  latencyMicros: { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), max: samples.at(-1) },
  strictSub1Ms: { misses, withinPercent: 100 * (iterations - misses) / iterations,
    status: misses === 0 && unstable === 0 ? "MET_IN_THIS_RUN_ONLY" : "NOT_MET" },
  unstable, verified,
  excluded: ["network", "queueing", "database", "LLM", "Governor authority/lease/revocation transaction", "device signature admission"],
  receiptOriginAuthentication: "NOT_ESTABLISHED_BY_THIS_BENCHMARK",
  codebookBinding: "CURRENT_VERIGATE_ID_VERSION_AND_CRTA_CHECKS_NOT_NUCLEUS_ARTIFACT_PROMOTION",
  physicalHubPi1Acceptance: "NOT_ESTABLISHED",
}, null, 2));
if (unstable > 0 || (enforce && misses > 0)) process.exitCode = 1;
