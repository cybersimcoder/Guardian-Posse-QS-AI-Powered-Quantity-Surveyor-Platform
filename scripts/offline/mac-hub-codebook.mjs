#!/usr/bin/env node
// Target-side preparation only. Never starts services, alters keys or activates a codebook.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { buildGcqCodebook, CODEBOOK_ALGORITHM, verifyCodebookArtifactV2 } from "../../lib/nucleus-sdk/dist/codebookBuilder.js";
import { CODEBOOK_ID } from "../../lib/nucleus-sdk/dist/codec.js";
import { encodeFull, decodeFull } from "../../lib/nucleus-sdk/dist/fastCodec.js";
import { captureNativeHostTelemetry } from "../../lib/nucleus-sdk/dist/roundtripEvidence.js";

const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const json = value => `${JSON.stringify(value, null, 2)}\n`;

export function sanitizedObservation(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > 8192) throw Error("Invalid native sample");
  const x = JSON.parse(text);
  if (x.schema !== "nucleus-native-host-observation-v1" || x.platform !== "darwin" ||
      x.arch !== "arm64" || x.source !== "encoder-host-os-observation" ||
      typeof x.observedAt !== "string" || !Number.isFinite(Date.parse(x.observedAt)) ||
      !Array.isArray(x.loadAverage) || x.loadAverage.length !== 3 ||
      ![x.uptimeSeconds, ...x.loadAverage, x.totalMemoryBytes, x.freeMemoryBytes]
        .every(n => typeof n === "number" && Number.isFinite(n) && n >= 0) ||
      x.totalMemoryBytes <= 0 || x.freeMemoryBytes > x.totalMemoryBytes) throw Error("Invalid native sample");
  // Explicit allowlist: no hostname, paths, prompts, credentials or arbitrary fields.
  return Buffer.from(JSON.stringify({
    schema: x.schema, observedAt: x.observedAt, source: x.source,
    platform: x.platform, arch: x.arch, uptimeSeconds: x.uptimeSeconds,
    loadAverage: x.loadAverage, totalMemoryBytes: x.totalMemoryBytes,
    freeMemoryBytes: x.freeMemoryBytes,
  }) + "\n");
}

export async function prepareHubCodebook(
  { out, approvalId, samples = 32, intervalMs = 1000 },
  { platform = process.platform, arch = process.arch, capture = captureNativeHostTelemetry, wait = sleep } = {},
) {
  if (platform !== "darwin" || arch !== "arm64") throw Error("Run preparation on the native Apple Silicon Mac Hub");
  if (!/^[A-Za-z0-9._:-]{3,120}$/.test(approvalId ?? "")) throw Error("A recorded operator training approval ID is required");
  if (!Number.isSafeInteger(samples) || samples < 8 || samples > 128 ||
      !Number.isSafeInteger(intervalMs) || intervalMs < 100 || intervalMs > 10000) throw Error("Use 8–128 samples and 100–10000 ms intervals");
  const destination = path.resolve(out);
  if (fs.existsSync(destination)) throw Error("Candidate destination already exists; no overwrite allowed");
  const observations = [];
  for (let i = 0; i < samples; i++) {
    if (i) await wait(intervalMs);
    const observation = sanitizedObservation(capture());
    if (i && Date.parse(JSON.parse(observation).observedAt) <=
        Date.parse(JSON.parse(observations[i - 1]).observedAt)) throw Error("Samples must have strictly increasing timestamps");
    observations.push(observation);
  }
  const split = Math.floor(samples * 0.75);
  const source = Buffer.concat(observations.slice(0, split));
  const sourceManifestDigest = hash(JSON.stringify([{
    path: "native-host-telemetry.jsonl", bytes: source.length, sha256: hash(source),
  }]));
  const built = buildGcqCodebook(source, {
    mode: "approved-local-corpus", sourceManifestDigest,
    sourceFileCount: 1, approvalId,
  });
  const artifact = {
    version: "2", codebookId: CODEBOOK_ID, algorithm: CODEBOOK_ALGORITHM,
    artifactDigest: built.artifactDigest, training: built.provenance, entries: built.entries,
  };
  verifyCodebookArtifactV2(artifact);
  let lut;
  const cases = observations.slice(split).map((input, index) => {
    const encoded = encodeFull(built.entries, input, { lutCache: lut });
    lut = encoded.lut;
    const restored = decodeFull(built.entries, encoded.packed);
    if (!input.equals(restored)) throw Error("Held-out byte restoration failed; no candidate published");
    return {
      caseId: `held-out-${index + 1}`, inputBytes: input.length,
      packedBytes: encoded.packed.length, inputDigest: hash(input),
      restoredDigest: hash(restored), exact: true,
      payloadSavingsPercent: 100 * (input.length - encoded.packed.length) / input.length,
    };
  });
  const report = {
    schema: "gp.mac-hub-codebook-preparation.v1", artifactDigest: built.artifactDigest,
    status: "UNSIGNED_CANDIDATE_NOT_ACTIVATED",
    source: "NATIVE_MAC_HOST_OS_TELEMETRY_ONLY",
    samples, trainingSamples: split, heldOutSamples: samples - split,
    approvalBasis: "OPERATOR_SUPPLIED_RECORD_ID_NOT_INDEPENDENTLY_VALIDATED",
    rawSamplesRetained: false, cases,
    acceptance: "LOCAL_SMOKE_ONLY_NOT_INDEPENDENT_PCM_ACCEPTANCE",
    spiderClawReceiptCoverage: "NOT_TESTED", lsoaReceiptCoverage: "NOT_TESTED",
    pcmDisposition: "UNVERIFIED", verigateAdmission: "NOT_TESTED",
    sub1MsGovernorVerification: "NOT_MEASURED",
    transportSavings: "UNMEASURED", productionReady: false,
  };
  // Exclusive private directory: never replaces the running .nucleus/codebook.json.
  fs.mkdirSync(destination, { mode: 0o700 });
  try {
    fs.writeFileSync(path.join(destination, "codebook-v2.json"), json(artifact), { flag: "wx", mode: 0o600 });
    fs.writeFileSync(path.join(destination, "preparation-report.json"), json(report), { flag: "wx", mode: 0o600 });
  } catch (error) {
    fs.rmSync(destination, { recursive: true, force: true });
    throw error;
  }
  return report;
}

export async function main(argv) {
  if (argv.length === 1 && argv[0] === "--help") {
    console.log("Usage: node scripts/offline/mac-hub-codebook.mjs --out NEW_DIRECTORY --approval-id RECORDED_ID [--samples 32] [--interval-ms 1000]");
    console.log("Native Apple Silicon Mac only. Creates an unsigned candidate; no publication or activation.");
    return;
  }
  const values = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!["--out", "--approval-id", "--samples", "--interval-ms"].includes(argv[i]) ||
        argv[i + 1] === undefined || values[argv[i]] !== undefined) throw Error("Invalid or duplicate option");
    values[argv[i]] = argv[i + 1];
  }
  if (!values["--out"] || !values["--approval-id"]) throw Error("--out and --approval-id are required");
  const result = await prepareHubCodebook({
    out: values["--out"], approvalId: values["--approval-id"],
    samples: values["--samples"] === undefined ? 32 : Number(values["--samples"]),
    intervalMs: values["--interval-ms"] === undefined ? 1000 : Number(values["--interval-ms"]),
  });
  console.log(json(result));
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
