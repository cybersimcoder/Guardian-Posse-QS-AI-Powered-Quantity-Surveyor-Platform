#!/usr/bin/env tsx
/**
 * LWQP checkpoint CLI — production tool to bind and verify quantization
 * provenance for a REAL safetensors checkpoint file on disk.
 *
 * Usage:
 *   pnpm --filter @workspace/scripts run lwqp:verify -- \
 *     --file model.safetensors --tensor model.layers.0.mlp.gate_proj.weight \
 *     [--values-per-block 8] [--bits-per-value 8] [--codebook-size 16] \
 *     [--distortion-bound 100000] [--model-id my-model] [--layer-id layer-0] \
 *     [--out receipt.json] [--list]
 *
 * `--list` prints every tensor name/dtype/shape in the file and exits —
 * use it first to find a real tensor name, since safetensors files don't
 * follow one fixed naming scheme across model families.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  parseSafetensorsHeader,
  readSafetensorsTensor,
  listSafetensorsTensors,
  quantizeCheckpointTensor,
  verifyLwqpReceipt,
  LWQP_GENESIS_TAG,
} from "@workspace/neurpac-pcm";

function arg(name: string, argv: string[]): string | undefined {
  const idx = argv.indexOf(`--${name}`);
  return idx >= 0 ? argv[idx + 1] : undefined;
}
function hasFlag(name: string, argv: string[]): boolean {
  return argv.includes(`--${name}`);
}

async function main() {
  const argv = process.argv.slice(2);
  const filePath = arg("file", argv);
  if (!filePath) {
    console.error("Usage: --file <path.safetensors> [--list] [--tensor <name>] ...");
    process.exit(1);
  }

  const bytes = new Uint8Array(readFileSync(filePath));
  const file = parseSafetensorsHeader(bytes);

  if (hasFlag("list", argv)) {
    const tensors = listSafetensorsTensors(file);
    console.log(`${filePath}: ${tensors.length} tensors`);
    for (const t of tensors) {
      console.log(`  ${t.name}  dtype=${t.dtype}  shape=[${t.shape.join(",")}]  n=${t.numElements}`);
    }
    return;
  }

  const tensorName = arg("tensor", argv);
  if (!tensorName) {
    console.error("Missing --tensor <name>. Run with --list to see available tensor names.");
    process.exit(1);
  }

  const valuesPerBlock = Number(arg("values-per-block", argv) ?? "8");
  const bitsPerValue = Number(arg("bits-per-value", argv) ?? "8");
  const codebookSize = Number(arg("codebook-size", argv) ?? "16");
  const distortionBound = Number(arg("distortion-bound", argv) ?? "1e9");
  const modelId = arg("model-id", argv) ?? filePath;
  const layerId = arg("layer-id", argv) ?? tensorName;
  const outPath = arg("out", argv);

  const { values, shape, dtype } = readSafetensorsTensor(file, tensorName);
  console.log(`Read tensor "${tensorName}" dtype=${dtype} shape=[${shape.join(",")}] n=${values.length}`);

  const { secretKey, publicKey } = ml_dsa65.keygen();

  const start = Date.now();
  const result = await quantizeCheckpointTensor(
    values,
    { valuesPerBlock, bitsPerValue },
    { codebookSize, maxIterations: 200 },
    distortionBound,
    modelId,
    layerId,
    LWQP_GENESIS_TAG,
    secretKey,
    publicKey,
  );
  const elapsedMs = Date.now() - start;

  console.log(`\nQuantized ${result.numBlocks} blocks (dropped ${result.droppedTrailingValues} trailing values)`);
  console.log(`Codebook size: ${result.codebookSize}   Final Hamming distortion: ${result.finalDistortion}`);
  console.log(`Mean abs reconstruction error (sampled): ${result.meanAbsReconstructionError.toFixed(6)}`);
  console.log(`Verdict: ${result.receipt.entry.verdict}`);
  console.log(`LWQP tag: ${result.receipt.lwqpTag}`);
  console.log(`Elapsed: ${elapsedMs}ms`);

  const verify = await verifyLwqpReceipt(result.receipt);
  console.log(`\nSelf-verification: ${verify.verdict} (valid=${verify.valid})`);

  if (outPath) {
    writeFileSync(outPath, JSON.stringify(result.receipt, null, 2));
    console.log(`\nReceipt written to ${outPath}`);
  }

  if (!verify.valid || result.receipt.entry.verdict === "DISTORTION_EXCEEDS_BOUND") {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("lwqp-verify-checkpoint failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
