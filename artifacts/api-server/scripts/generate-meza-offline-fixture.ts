import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { runMeza2629Proof } from "../src/services/gpMeza2629Proof.js";
import { sha256, MEZA2629_FILING_INPUTS } from "../src/services/gpMeza2629Shared.js";
import {
  candidateBindingDigest30,
  MEZA30_FILING_INPUTS,
} from "../src/services/gpMeza30Shared.js";
import { runMeza30Proof, type Meza30PathSpec } from "../src/services/gpMeza30Proof.js";

const upstreamRunId = "ecdf8b22-20d4-4f22-895f-c2217b0cf494";
const completePath: Meza30PathSpec = {
  pathId: "synthetic-result",
  scope: "synthetic-linac",
  nodeIds: [
    "concept:synthetic-linac-frame",
    "constraint:frame-window",
    "mechanism:keyframe-recovery",
    "mechanism:resource-decode",
    "outcome:technical-result",
  ],
  edgeIds: [
    "concept:synthetic-linac-frame→constraint:frame-window",
    "constraint:frame-window→mechanism:keyframe-recovery",
    "mechanism:keyframe-recovery→mechanism:resource-decode",
    "mechanism:resource-decode→outcome:technical-result",
  ],
};

function zeroProcessAuthTags<T>(value: T): T {
  if (Array.isArray(value)) return value.map(zeroProcessAuthTags) as T;
  if (!value || typeof value !== "object") return value;
  const result = Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, child]) => [
      key,
      key === "authTag" ? "0".repeat(64) : zeroProcessAuthTags(child),
    ]),
  );
  return result as T;
}

function recalculateRecordHash(result: Record<string, unknown>) {
  const { recordHash: _old, ...body } = result;
  return { ...body, recordHash: sha256(body) };
}

const now = () => 1_704_067_200_000;
const raw2629 = runMeza2629Proof({
  seed: "meza-offline-fixed-fixture",
  mode: "lossless",
  clock: now,
});
const rawUpstreamBundle = raw2629.stages["GP-MEZA-29"].bundle;
const rawUpstream = {
  runId: upstreamRunId,
  sourceScope: "synthetic-linac" as const,
  resultDigest: sha256(raw2629),
  result: raw2629,
  bundle: rawUpstreamBundle,
  anchor: { headHash: rawUpstreamBundle.headHash, count: rawUpstreamBundle.expectedCount },
};
const raw30 = runMeza30Proof({
  upstream: rawUpstream,
  paths: [completePath],
  confidenceContext: { level: 0.8, basis: "retained synthetic MEZA-29 evidence" },
  clock: now,
});
const normalized2629 = recalculateRecordHash(zeroProcessAuthTags(raw2629)) as typeof raw2629;
const normalized2629Digest = sha256(normalized2629);
const upstreamBundle = normalized2629.stages["GP-MEZA-29"].bundle;
const normalized30 = zeroProcessAuthTags(raw30);
normalized30.detail.upstreamResultDigest = normalized2629Digest;
const receiptBase = {
  timestampMs: normalized30.receipt!.timestampMs,
  sequence: normalized30.receipt!.sequence,
  docket: normalized30.receipt!.docket,
  decision: normalized30.receipt!.decision,
  inputDigest: sha256({
    detail: normalized30.detail,
    upstream: {
      runId: upstreamRunId,
      resultDigest: normalized2629Digest,
      receiptHash: upstreamBundle.headHash,
    },
  }),
  artifactDigests: normalized30.receipt!.artifactDigests,
  predecessorHash: normalized30.receipt!.predecessorHash,
  references: normalized30.receipt!.references,
};
const normalizedReceipt = {
  ...receiptBase,
  eventHash: sha256(receiptBase),
  authTag: "0".repeat(64),
};
normalized30.receipt = normalizedReceipt;
normalized30.bundle.events = [normalizedReceipt];
normalized30.bundle.headHash = normalizedReceipt.eventHash;

const filings = Object.fromEntries([
  ...Object.entries(MEZA2629_FILING_INPUTS).map(([docket, filing]) => [
    docket,
    { ...filing, candidateBindingDigest: sha256({ docket, ...filing }) },
  ]),
  ["GP-MEZA-30", { ...MEZA30_FILING_INPUTS, candidateBindingDigest: candidateBindingDigest30() }],
]);
const bundles = Object.values(normalized2629.stages).map((stage) => stage.bundle);
const anchors = bundles.map((bundle) => ({
  docket: bundle.docket,
  headHash: bundle.headHash,
  count: bundle.expectedCount,
}));
const fixture = {
  schema: "gp-meza-offline-fixture/v1",
  fixtureId: "gp-meza-26-30-lossless-fixed-v1",
  sourceScope: "synthetic-linac",
  honesty: "Technical, bounded, deterministic synthetic host evidence only; not physical camera evidence, hardware-rooted provenance, a latency guarantee, certification, legal conclusion, compliance conclusion, or patentability determination.",
  filingInputs: filings,
  meza2629: {
    runId: upstreamRunId,
    sourceScope: "synthetic-linac",
    resultDigest: normalized2629Digest,
    result: normalized2629,
    bundles,
    anchors,
  },
  meza30: {
    runId: "de8b9ef4-9c1c-4b37-8f5e-7a8a8bcf1b43",
    sourceScope: "synthetic-linac" as const,
    resultDigest: sha256(normalized30),
    result: normalized30,
    bundle: normalized30.bundle,
    anchor: { headHash: normalized30.bundle.headHash, count: normalized30.bundle.expectedCount },
  },
};

const target = resolve(
  process.cwd(),
  process.argv[2] ?? "fixtures/gp-meza-26-30-lossless-fixed-v1.json",
);
writeFileSync(target, `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
console.log(`Wrote ${target}`);