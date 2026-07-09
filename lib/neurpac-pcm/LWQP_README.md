# LWQP — LLM Weight Quantization Provenance (PCM-XXXVII, GP-#57)

Bind and verify provenance for a quantized LLM checkpoint tensor: real GCQ
codebook quantization + a signed, chained receipt over a REAL safetensors
file. Three equally-supported ways to use it, all calling the same pipeline:

- **SDK** — one function call, embeddable in any Node/browser build.
- **CLI** — `pnpm --filter @workspace/scripts run lwqp:verify`.
- **Browser page** — `/lwqp-checkpoint` in `artifacts/atombeam-grid`.

## Quick start (SDK)

```ts
import { verifySafetensorsCheckpoint } from "@workspace/neurpac-pcm";
import { readFileSync } from "node:fs";

const fileBytes = new Uint8Array(readFileSync("model.safetensors"));
const report = await verifySafetensorsCheckpoint(fileBytes);

report.tensorName;                          // auto-picked, or pass { tensorName }
report.result.receipt.entry.verdict;         // "DISTORTION_ACCEPTABLE" | "DISTORTION_EXCEEDS_BOUND"
report.result.receipt.lwqpTag;               // chain tag for this receipt
report.publicKeyHex;                         // share with downstream verifiers
report.selfVerify;                           // { verdict, valid } — sanity check
```

`verifySafetensorsCheckpoint` picks sane defaults (block size, bit depth,
codebook size, distortion bound) so a first call needs nothing but file
bytes — every default is documented in `lwqpIntegration.ts` and independently
overridable via the options object.

### Bring your own keypair

By default each call generates a fresh ML-DSA-65 keypair in memory (the
secret key is returned but never persisted). To chain multiple receipts
under one identity, generate a keypair once and reuse it:

```ts
import { generateLwqpKeypair, verifySafetensorsCheckpoint } from "@workspace/neurpac-pcm";

const { secretKey, publicKey } = generateLwqpKeypair();
const first = await verifySafetensorsCheckpoint(bytes1, { secretKey, publicKey });
const second = await verifySafetensorsCheckpoint(bytes2, {
  secretKey,
  publicKey,
  prevLwqpTag: first.result.receipt.lwqpTag,
});
```

### Downstream verification (no quantization code needed)

A consumer who only has a receipt JSON and the signer's public key doesn't
need this package's quantization logic at all:

```ts
import { verifyLwqpReceiptHex } from "@workspace/neurpac-pcm";

const verdict = await verifyLwqpReceiptHex(receiptJson);
// { verdict: "VALID" | "SIGNATURE_INVALID" | "TAG_MISMATCH", valid: boolean }
```

## CLI

```bash
# List tensors in a checkpoint
pnpm --filter @workspace/scripts run lwqp:verify -- --file model.safetensors --list

# Quantize + sign (auto-picks first supported tensor if --tensor omitted)
pnpm --filter @workspace/scripts run lwqp:verify -- \
  --file model.safetensors --tensor <name> --out receipt.json

# Re-verify a receipt without touching the original checkpoint
pnpm --filter @workspace/scripts run lwqp:verify -- --verify-only --receipt receipt.json
```

## Scope (honest)

- Reads the **safetensors container format only** — not PyTorch pickle
  `.bin`/`.pt` files (those require an unpickler this repo intentionally
  does not ship, for the same reason it does not execute untrusted code).
- The quantizer is a real, working uniform binary-pattern quantizer bound to
  GCQ's Hamming-lattice codebook — a genuine but different scheme than a
  production INT4/AWQ/GPTQ quantizer. Not a drop-in replacement for those.
- `modelId`/`layerId` are caller-asserted labels, not verified against any
  real model registry.
- No formal (Isabelle/Z3) proof of the LWQP.1 (chain integrity) / LWQP.2
  (distortion-gate soundness) properties yet — TypeScript-tested only.

See `src/llmWeightQuantizationProvenance.ts` for the full design rationale
and `src/lwqpIntegration.ts` for the SDK layer's defaults.
