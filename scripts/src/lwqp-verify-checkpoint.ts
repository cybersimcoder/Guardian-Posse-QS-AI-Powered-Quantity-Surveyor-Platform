#!/usr/bin/env tsx
/**
 * LWQP checkpoint CLI — production tool to bind and verify quantization
 * provenance for a REAL safetensors checkpoint file on disk.
 *
 * Thin wrapper over @workspace/nucleus-pcm's `verifySafetensorsCheckpoint`
 * one-call SDK function — this file owns only CLI arg parsing / stdout
 * formatting, not the quantization or signing logic itself.
 *
 * Usage:
 *   pnpm --filter @workspace/scripts run lwqp:verify -- --file model.safetensors --list
 *
 *   pnpm --filter @workspace/scripts run lwqp:verify -- \
 *     --file model.safetensors [--tensor model.layers.0.mlp.gate_proj.weight] \
 *     [--values-per-block 8] [--bits-per-value 8] [--codebook-size 16] \
 *     [--distortion-bound 100000] [--model-id my-model] [--layer-id layer-0] \
 *     [--out receipt.json]
 *
 *   pnpm --filter @workspace/scripts run lwqp:verify -- --verify-only --receipt receipt.json
 *
 * `--list` prints every tensor name/dtype/shape in the file and exits.
 * `--tensor` is optional — omit it to auto-pick the first tensor with a
 * supported dtype (F32/F16/BF16), which is convenient for a first run but
 * you should pass it explicitly once you know which layer you care about.
 * `--verify-only` re-checks a previously written receipt JSON file without
 * touching the original checkpoint or doing any quantization — this is the
 * downstream-consumer path: they only need the receipt + its public key.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  listSafetensorsTensors,
  parseSafetensorsHeader,
  verifySafetensorsCheckpoint,
  verifyLwqpReceiptHex,
  type LwqpReceipt,
} from "@workspace/nucleus-pcm";

function arg(name: string, argv: string[]): string | undefined {
  const idx = argv.indexOf(`--${name}`);
  return idx >= 0 ? argv[idx + 1] : undefined;
}
function hasFlag(name: string, argv: string[]): boolean {
  return argv.includes(`--${name}`);
}

async function main() {
  const argv = process.argv.slice(2);

  if (hasFlag("verify-only", argv)) {
    const receiptPath = arg("receipt", argv);
    if (!receiptPath) {
      console.error("Usage: --verify-only --receipt <receipt.json>");
      process.exit(1);
    }
    const parsed = JSON.parse(readFileSync(receiptPath, "utf8"));
    const receipt: LwqpReceipt = parsed.receipt ?? parsed;
    const verify = await verifyLwqpReceiptHex(receipt);
    console.log(`Verdict: ${verify.verdict} (valid=${verify.valid})`);
    console.log(`Entry: ${JSON.stringify(receipt.entry, null, 2)}`);
    if (parsed.complianceSummary) {
      console.log(`Compliance summary (from bundle, not re-derived): ${JSON.stringify(parsed.complianceSummary)}`);
    }
    if (!verify.valid) process.exitCode = 1;
    return;
  }

  const filePath = arg("file", argv);
  if (!filePath) {
    console.error("Usage: --file <path.safetensors> [--list] [--tensor <name>] ...");
    process.exit(1);
  }

  const bytes = new Uint8Array(readFileSync(filePath));

  if (hasFlag("list", argv)) {
    const file = parseSafetensorsHeader(bytes);
    const tensors = listSafetensorsTensors(file);
    console.log(`${filePath}: ${tensors.length} tensors`);
    for (const t of tensors) {
      console.log(`  ${t.name}  dtype=${t.dtype}  shape=[${t.shape.join(",")}]  n=${t.numElements}`);
    }
    return;
  }

  const start = Date.now();
  const report = await verifySafetensorsCheckpoint(bytes, {
    tensorName: arg("tensor", argv),
    valuesPerBlock: arg("values-per-block", argv) ? Number(arg("values-per-block", argv)) : undefined,
    bitsPerValue: arg("bits-per-value", argv) ? Number(arg("bits-per-value", argv)) : undefined,
    codebookSize: arg("codebook-size", argv) ? Number(arg("codebook-size", argv)) : undefined,
    distortionBound: arg("distortion-bound", argv) ? Number(arg("distortion-bound", argv)) : undefined,
    modelId: arg("model-id", argv) ?? filePath,
    layerId: arg("layer-id", argv),
  });
  const elapsedMs = Date.now() - start;
  const { result, selfVerify } = report;

  console.log(`Quantized tensor "${report.tensorName}": ${result.numBlocks} blocks (dropped ${result.droppedTrailingValues} trailing values)`);
  console.log(`Codebook size: ${result.codebookSize}   Final Hamming distortion: ${result.finalDistortion}`);
  console.log(`Mean abs reconstruction error (sampled): ${result.meanAbsReconstructionError.toFixed(6)}`);
  console.log(`Verdict: ${result.receipt.entry.verdict}`);
  console.log(`LWQP tag: ${result.receipt.lwqpTag}`);
  console.log(`Public key (share this with verifiers): ${report.publicKeyHex.slice(0, 32)}...`);
  console.log(`Elapsed: ${elapsedMs}ms`);
  console.log(`\nSelf-verification: ${selfVerify.verdict} (valid=${selfVerify.valid})`);

  if (hasFlag("compliance", argv)) {
    console.log(`\nCompliance evidence (self-asserted mapping, not a certification):`);
    for (const item of report.complianceEvidence) {
      console.log(`  [${item.status.toUpperCase()}] ${item.framework} — ${item.clauseId}`);
      console.log(`    ${item.evidence}`);
    }
    console.log(`\nSummary: ${JSON.stringify(report.complianceSummary)}`);
  }

  const outPath = arg("out", argv);
  if (outPath) {
    const bundle = hasFlag("compliance", argv)
      ? { receipt: result.receipt, complianceEvidence: report.complianceEvidence, complianceSummary: report.complianceSummary }
      : result.receipt;
    writeFileSync(outPath, JSON.stringify(bundle, null, 2));
    console.log(`\nReceipt written to ${outPath}${hasFlag("compliance", argv) ? " (with compliance evidence bundle — verify-only expects the raw receipt at .receipt if this shape is used)" : ""}`);
    console.log(`(Secret key was generated in-memory and NOT saved — pass --model-id/--layer-id consistently and keep your own keypair via generateLwqpKeypair() if you need to re-sign or chain future receipts.)`);
  }

  if (!selfVerify.valid || result.receipt.entry.verdict === "DISTORTION_EXCEEDS_BOUND") {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("lwqp-verify-checkpoint failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
