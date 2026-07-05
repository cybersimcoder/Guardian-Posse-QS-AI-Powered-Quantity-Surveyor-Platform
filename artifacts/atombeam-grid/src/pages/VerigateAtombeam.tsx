import { type ReactNode } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Circle,
  AlertTriangle,
  ArrowRight,
  Info,
  KeyRound,
  Wrench,
  Cpu,
  Server,
  XCircle,
} from "lucide-react";

// ─── patent refs ──────────────────────────────────────────────────────────────
const PATENTS: { id: string; title: string; lossless: boolean; note: string }[] = [
  { id: "US11232076B2", title: "Bandwidth-efficient cryptographic data transfer", lossless: true,
    note: "Sourceblock → codeword, 3–10 bit range. Deterministic round-trip — eligible for lossless gate." },
  { id: "US11700013B2", title: "Data compaction & security (extended)", lossless: true,
    note: "Core encoder/decoder architecture. Round-trip determinism is the foundation VeriGate needs." },
  { id: "US12566548B2", title: "Asymmetric compression with dual codebooks", lossless: true,
    note: "Behavior + data codebook split. Lossless when codebook version is pinned at encode time." },
  { id: "US11687241B2", title: "Compaction with mismatch probability estimation", lossless: true,
    note: "Mismatch codeword insertion is flagged, not dropped — aligns with VeriGate's caveated verdict." },
  { id: "US11422978B2", title: "Storage/transfer/sync with model training", lossless: true,
    note: "Codebook auto-retraining requires a version bump — must be reflected in codebook.version at encode time." },
  { id: "US20250291485A1", title: "Full binary tree codebooks with minimal resources", lossless: true,
    note: "Sorted-probability codebook for RPi-class nodes. Deterministic on constrained RTOS targets." },
  { id: "US12199643B1", title: "Controllable lossy compression (VQ-VAE / LSTM)", lossless: false,
    note: "VQ-VAE quantization is lossy by design. Hard-rejected by VIDEO_LOSSLESS_CODECS gate regardless of any other layer added." },
  { id: "US12375101B1", title: "Distributed adaptive NN-based compression", lossless: false,
    note: "Edge/cloud split with reconstruction error by design. Ineligible for VeriGate's lossless allowlist." },
];

// ─── integration ladder ───────────────────────────────────────────────────────
interface Rung {
  stage: string;
  title: string;
  what: string;
  gate: string;
  patents: string[];
  code?: string;
  honest: string;
  prereqNote?: string;
  rtosImpact?: string;
}

const LADDER: Rung[] = [
  {
    stage: "L0",
    title: "Current position — compaction without chain-of-custody",
    what:
      "AtomBeam's SDK compresses telemetry 4× before transmission. The decoder reconstructs the original payload. No hash, no codec identity tag, no temporal binding travels alongside the compressed stream. A receiver cannot distinguish an authentic stream from a replayed or modified one.",
    gate: "None — VeriGate rejects unattested payloads before any check runs.",
    patents: ["US11232076B2", "US11700013B2"],
    honest:
      "4× compaction is real and patent-backed. Chain-of-custody is completely absent. The integration testbed's surrogate codec mirrors this gap before any scenario is run.",
    rtosImpact:
      "FreeRTOS does not change L0's gap. It does, however, surface three portability issues in the reference abcodec.cpp that must be fixed before any subsequent stage can run on-target: malloc() in abcodec_init(), printf() in the compress path, and non-reentrant strtok() in the decompress path. See §4 for details.",
  },
  {
    stage: "L1",
    title: "Lossless mode audit — qualify the codec path before adding anything",
    what:
      "Determine which of AtomBeam's codec configurations produce a deterministic, byte-identical round-trip. VQ-VAE (US12199643B1) and the distributed NN encoder (US12375101B1) are ineligible — they have design-level reconstruction error. The sourceblock→codeword core (US11232076B2, US11700013B2) is the eligible path. This audit is run once at integration time, not at runtime.",
    gate: "Pre-condition. All subsequent stages are invalid if this fails.",
    patents: ["US11232076B2", "US11700013B2", "US12566548B2"],
    code: `// ── L1: Lossless audit ── runs on the BUILD HOST, not on the FreeRTOS device ──
// Cross-compile the codec for your host arch and run this test binary there.
// On FreeRTOS itself: no process.exit(), no console, no Node.js runtime.
// On the POSIX simulator (FreeRTOS V11.1.0 + pthreads): exit() is correct;
// do NOT call vTaskEndScheduler() — the POSIX port's teardown segfaults on it.

import { sha256bytes, bytesToHex } from "@workspace/verigate-contract";

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// Load at least 1000 representative vectors: all-zero, max-entropy, boundary values.
// AB_MAX_FRAME_BYTES = 4096 — do not audit with frames larger than this limit;
// abcodec_compress() returns AB_ERR_OVERFLOW for in_len > 4096.
async function losslessAudit(vectors: { id: string; raw: Uint8Array }[]): Promise<void> {
  for (const v of vectors) {
    if (v.raw.length > 4096) throw new Error(\`vector \${v.id} exceeds AB_MAX_FRAME_BYTES\`);

    const compressed   = abcodec_compress(v.raw);
    const decompressed = abcodec_decompress(compressed);

    if (!bytesEqual(v.raw, decompressed)) {
      // Log sha256 of each side so diff is reproducible without full byte dump:
      console.error("LOSSLESS AUDIT FAIL", {
        vector_id:  v.id,
        sha256_in:  bytesToHex(sha256bytes(v.raw)),
        sha256_out: bytesToHex(sha256bytes(decompressed)),
        len_in:     v.raw.length,
        len_out:    decompressed.length,
      });
      process.exit(1);   // BUILD HOST only — not valid on FreeRTOS
    }
  }
  console.log(\`Lossless audit PASS — \${vectors.length} vectors, codec path eligible\`);
}`,
    honest:
      "Audit pass means the codec is ELIGIBLE on the build host. Round-trip determinism may differ on the actual RTOS target due to floating-point ABI, endianness, or compiler optimisation flags. Run the equivalent C test binary built with the same toolchain and flags used for the RTOS target.",
    rtosImpact:
      "The audit binary must be compiled with the same -march, -mfpu, -mfloat-abi, and optimisation flags (-O2 vs -Os) as the target RTOS build. A codec that is lossless on x86-64 with -O2 may not be lossless on ARM Cortex-M4 with -Os if the model inference uses floating-point ops with different rounding modes. Verify on both.",
  },
  {
    stage: "L2",
    title: "Codec identity + PayloadEnvelope — the wire format VeriGate actually reads",
    what:
      "VeriGate does not accept a free-form struct. It reads a PayloadEnvelope. The codebook.id field must exactly match a string registered in VeriGate's VerifierConfig.codebooks — see the VeriGate-side config note in Prerequisites. The codebook.version must change whenever the codebook is retrained (US11422978B2). The PayloadEnvelope is constructed at the GATEWAY, not on the FreeRTOS device.",
    gate: "Evidence family A — Codec lossless allowlist gate, plus schema validation.",
    patents: ["US11700013B2", "US12566548B2", "US11422978B2"],
    prereqNote:
      "VeriGate-side: add 'abcodec-sourceblock' to VIDEO_LOSSLESS_CODECS in verigate-contract/src/schemas.ts AND to VerifierConfig.codebooks before any envelope reaches the gate. The gate hard-rejects unknown codec strings with no fallback.",
    code: `// ── L2: PayloadEnvelope built at the GATEWAY (TypeScript / Node.js) ────────
// The FreeRTOS device sends: compressed bytes + AbRtosAttestation struct (see §4).
// The gateway receives those over the link and builds this envelope.
// Nothing in this block runs on the RTOS itself.

import type { PayloadEnvelope } from "@workspace/verigate-contract";
import { sha256bytes, bytesToHex } from "@workspace/verigate-contract";

// codebookVersion = sha256 of the codebook bytes — computed once at startup.
// On the RTOS side the device sends codebookVersion as a pre-computed hex string
// in the AbRtosAttestation struct (see §4). The gateway trusts it; VeriGate
// verifies it against the registered versions in VerifierConfig.codebooks.
function gatewayBuildEnvelope(
  rtos: AbRtosAttestation,         // received from the FreeRTOS device
  decodedFields: Record<string, unknown>,
  schemaId: string,
): PayloadEnvelope {
  return {
    payloadId:    rtos.frameId,
    codebook: {
      id:         "abcodec-sourceblock",       // MUST match VerifierConfig key
      version:    rtos.codebookVersion,        // hex; sent by device in struct
      sourceNode: rtos.sourceNode,
    },
    schemaId,
    decodedAt:    new Date().toISOString(),    // ISO-8601 string — NOT microseconds
    data:         decodedFields,
    decodedBytes: rtos.rawByteLen,
  };
}`,
    honest:
      "The gateway trusts the codebookVersion string sent by the RTOS device. A compromised device can send any version string. VeriGate's schema check confirms the version is in the registered set but cannot independently verify the codebook bytes were used. That trust boundary is closed by the CRTA key at L5.",
    rtosImpact:
      "On the FreeRTOS device, the codebookVersion is computed once at init time from the in-memory codebook and stored in a static char[65] buffer. It must NOT be recomputed per-frame — SHA-256 over 16 KB of weights takes ~2–5 ms on a Cortex-M4 at 168 MHz, which is unacceptable inside a frame encode loop.",
  },
  {
    stage: "L3",
    title: "Content anchor — sha256 of the raw decoded bytes",
    what:
      "The content anchor (evidence family C) binds a SHA-256 hash of the uncompressed source bytes to every frame. The hash is computed on the FreeRTOS device in C BEFORE compression and placed in AbRtosAttestation. The gateway copies it into CodewordAttestation.sha256 in the PayloadEnvelope. VeriGate re-derives the hash from the decoded data field and compares. Any post-encode corruption produces a mismatch — hard rejection.",
    gate: "Evidence family C — Content anchor.",
    patents: ["US11232076B2", "US11700013B2"],
    code: `// ── L3: Content anchor in C (runs on FreeRTOS device) ───────────────────────
// sha256bytes() from verigate-contract does NOT exist in C.
// Use a freestanding SHA-256 implementation. Options in order of preference:
//   1. mbedtls/sha256.h  (already present in many FreeRTOS+TCP projects)
//   2. wolfSSL/sha256.h  (if wolfSSL is already linked)
//   3. The SHA-256 built into the abgate freestanding core (check abgate.h)
// Do NOT use OpenSSL — not available in freestanding/RTOS builds.

#include "abcodec.h"
#include "mbedtls/sha256.h"  /* or wolfssl/sha256.h or abgate_sha256.h */
#include <string.h>

/* ── Static SHA-256 context (no heap) ─────────────────────────────────── */
static mbedtls_sha256_context g_sha_ctx;

/* Compute SHA-256 of raw bytes, write 64-char hex string to out_hex[65]. */
static void sha256_hex(const uint8_t* data, size_t len, char out_hex[65]) {
    uint8_t digest[32];
    mbedtls_sha256_init(&g_sha_ctx);
    mbedtls_sha256_starts(&g_sha_ctx, 0 /* SHA-256 not SHA-224 */);
    mbedtls_sha256_update(&g_sha_ctx, data, len);
    mbedtls_sha256_finish(&g_sha_ctx, digest);
    mbedtls_sha256_free(&g_sha_ctx);
    for (int i = 0; i < 32; i++) {
        /* no snprintf on strict freestanding — use a lookup table */
        static const char HEX[] = "0123456789abcdef";
        out_hex[i*2+0] = HEX[(digest[i] >> 4) & 0xf];
        out_hex[i*2+1] = HEX[digest[i]        & 0xf];
    }
    out_hex[64] = '\\0';
}

/* Call before abcodec_compress() — hash the raw source bytes first. */
void ab_fill_content_anchor(const uint8_t* raw, size_t raw_len,
                             AbRtosAttestation* att) {
    sha256_hex(raw, raw_len, att->raw_sha256);  /* 64-char hex, null-terminated */
    att->rawByteLen = (uint32_t)raw_len;
}

// ── Gateway side (TypeScript) — attach to PayloadEnvelope ────────────────────
// The gateway receives rtos.raw_sha256 (a hex string) from the device struct
// and attaches it to CodewordAttestation.sha256.
// VeriGate then computes sha256hex(canonicalize(envelope.data)) and compares.
// The canonical form must be agreed between the two sides — see §4.`,
    honest:
      "The content anchor detects post-encode corruption and replay of individual frames. It does NOT detect an adversary who compromises the encoder — a compromised encoder can compute a valid sha256 for any fabricated data before compressing it. That threat requires the keyed CRTA chain at L5.",
    rtosImpact:
      "mbedtls_sha256_context is ~200 bytes. Declared as a static global (not stack-allocated) to avoid overflowing FreeRTOS task stacks. If mbedTLS is not already in the project, it adds ~10 KB flash. wolfSSL SHA-256 is smaller (~6 KB). Either is acceptable on Cortex-M4+ class devices.",
  },
  {
    stage: "L4",
    title: "Merkle chunking — per-chunk integrity over the compressed payload",
    what:
      "For large frames (video GOPs, multi-channel batches), split the compressed payload into fixed-size chunks, hash each, and build a binary Merkle root. VeriGate can spot-verify individual chunks without the full bitstream. Note: abcodec_compress() returns AB_ERR_OVERFLOW for any frame larger than AB_MAX_FRAME_BYTES (4096 bytes). For larger payloads, multiple compress calls are needed and the chunks are the individual call outputs.",
    gate: "Evidence family B — Merkle geometry (chunk count × chunk_size_bytes validated).",
    patents: ["US11700013B2", "US12566548B2"],
    code: `// ── L4: Merkle root at the GATEWAY (TypeScript) over compressed chunks ──────
// The FreeRTOS device sends each compressed chunk as a separate segment.
// AB_MAX_FRAME_BYTES = 4096 bytes per compress() call.
// For a video GOP: multiple compress() calls → multiple chunk segments.
// The gateway builds the Merkle root over those compressed chunks.

import { sha256bytes, bytesToHex, sha256hex } from "@workspace/verigate-contract";

const CHUNK_SIZE_BYTES = 4096;  // matches AB_MAX_FRAME_BYTES — not "chunk_size"

function chunkHash(chunk: Uint8Array): string {
  return sha256hex(bytesToHex(chunk));   // sha256hex takes string, not Uint8Array
}

function merkleReduce(hashes: string[]): string {
  let level = hashes;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left  = level[i];
      const right = level[i + 1] ?? left;   // odd node: duplicate last
      next.push(sha256hex(left + right));    // concatenate hex strings, then hash
    }
    level = next;
  }
  return level[0] ?? "";
}

interface MerkleResult {
  merkle_root:      string;
  chunk_count:      number;
  chunk_size_bytes: number;   // field name is EXACT — gate reads this literally
}

function buildMerkle(compressedChunks: Uint8Array[]): MerkleResult {
  const hashes = compressedChunks.map(chunkHash);
  return {
    merkle_root:      merkleReduce(hashes),
    chunk_count:      hashes.length,
    chunk_size_bytes: CHUNK_SIZE_BYTES,     // NOT "chunk_size"
  };
}

// ── What the RTOS device must send ───────────────────────────────────────────
// For each GOP: call abcodec_compress() once per frame (≤4096 bytes each).
// The ring buffer (AB_RING_BUF_SIZE = 8192 bytes) holds at most 2 frames.
// Flush with abcodec_flush() between frames if the ring fills.
// Send the flush output as a distinct chunk segment over the link.`,
    honest:
      "Merkle chunking localises corruption to a specific chunk and reduces per-frame verification cost. It does NOT prove temporal ordering. Chunks from different sessions can be assembled into a valid Merkle tree by an adversary if the CRTA chain (L5) is absent.",
    rtosImpact:
      "AB_RING_BUF_SIZE = 8192 bytes holds at most 2 frames of AB_MAX_FRAME_BYTES. If a video GOP spans more than 2 frames before the gateway reads them, the ring wraps and older data is silently overwritten. The FreeRTOS task must call abcodec_flush() and transmit the chunk BEFORE encoding the next frame. This sets the minimum link throughput: one compress+flush+transmit cycle per frame, no batching.",
  },
  {
    stage: "L5",
    title: "CRTA temporal chain + full PayloadEnvelope — the complete integration",
    what:
      "The FreeRTOS device computes all CRTA input fields in C and sends them in AbRtosAttestation. The gateway calls codewordTag() (HMAC-SHA256, keyed) to produce the chain tag and assembles the full PayloadEnvelope for verifyPayload(). codewordTag() uses canonicalize() internally — JSON.stringify() is NOT a substitute. The CRTA key must be provisioned to the gateway; the FreeRTOS device never holds the HMAC key, it only produces the input fields.",
    gate: "Evidence families D + E — pHash temporal chain + CRTA frame chain.",
    patents: ["US11232076B2", "US11700013B2"],
    prereqNote:
      "CRTA key (32-byte hex) is provisioned to the GATEWAY only — the FreeRTOS device never holds it. Key rotation per-session is sufficient. The device sends the raw input fields (codebookId, codebookVersion, compressedHex, sequence); the gateway computes the HMAC tag.",
    code: `// ── L5 — Part A: FreeRTOS device side (C) ──────────────────────────────────
// The device fills AbRtosAttestation and sends it alongside the compressed payload.
// The device does NOT compute codewordTag() — it has no HMAC key.
// frame_index MUST be incremented under a FreeRTOS mutex (see §4).
// pts_us uses xTaskGetTickCount() — see §4 for precision notes.

#include "FreeRTOS.h"
#include "semphr.h"

extern SemaphoreHandle_t g_frame_mutex;   /* created once at startup */

static AbRtosAttestation g_att;
static uint64_t          g_prev_phash = 0u;  /* persists across task invocations */

AbCodecStatus ab_encode_frame_with_attestation(
    const uint8_t* raw, size_t raw_len,
    uint8_t* out, size_t* out_len,
    AbRtosAttestation* att_out)
{
    /* ── compute SHA-256 and pHash BEFORE compress ─────────────────── */
    sha256_hex(raw, raw_len, g_att.raw_sha256);
    g_att.phash      = phash_compute(raw, raw_len);   /* your C pHash — 64-bit */
    g_att.phash_prev = g_prev_phash;

    /* ── update frame_index under mutex — preemption-safe ──────────── */
    if (xSemaphoreTake(g_frame_mutex, pdMS_TO_TICKS(10)) != pdTRUE)
        return AB_ERR_TIMEOUT;
    g_att.frame_index++;
    xSemaphoreGive(g_frame_mutex);

    /* ── timestamp from tick counter ───────────────────────────────── */
    TickType_t tick = xTaskGetTickCount();
    /* configTICK_RATE_HZ is typically 1000 (1ms resolution).
       pts_us therefore has 1 ms granularity, not 1 µs. Document this. */
    g_att.pts_us = ((uint64_t)tick * 1000000ULL) / configTICK_RATE_HZ;

    /* ── compress ───────────────────────────────────────────────────── */
    AbCodecStatus rc = abcodec_compress(raw, raw_len, out, out_len);
    if (rc != AB_OK) return rc;

    /* ── store phash for next frame's phash_prev ────────────────────── */
    g_prev_phash = g_att.phash;

    *att_out = g_att;
    return AB_OK;
}


// ── L5 — Part B: Gateway (TypeScript) ────────────────────────────────────────
// Receives AbRtosAttestation from the device, builds PayloadEnvelope,
// calls codewordTag() for the CRTA chain, then calls verifyPayload().

import {
  codewordTag, canonicalize, sha256hex, bytesToHex,
  type CodewordTagInput, type PayloadEnvelope, type VideoFrameAnchorV1,
} from "@workspace/verigate-contract";
import { verifyPayload } from "@workspace/verigate-edge";

// phash from the C device is a uint64 — convert to 16-char hex string.
function phashToHex(phash: bigint): string {
  return phash.toString(16).padStart(16, "0");
}

// prevTag starts as undefined for frame 0 and is the gateway's output for frame N-1.
let gatewayPrevTag: string | undefined = undefined;

function processRtosFrame(
  rtos: AbRtosAttestation,
  compressedChunks: Uint8Array[],
  sharedKeyHex: string,              // 32-byte hex — provisioned at gateway, not device
  schemaId: string,
  decodedFields: Record<string, unknown>,
) {
  const compressedHex = Array.from(compressedChunks)
    .map(c => bytesToHex(c)).join("");

  // CRTA input — gateway owns this computation, not the device:
  const crtaInput: CodewordTagInput = {
    codebookId:      "abcodec-sourceblock",
    codebookVersion: rtos.codebookVersion,
    bits:            compressedHex,            // hex stand-in for codeword bits
    sequence:        rtos.frameIndex,
    prevTag:         gatewayPrevTag,           // undefined on frame 0
  };
  // codewordTag uses canonicalize() internally — JSON.stringify is NOT equivalent:
  const tag = codewordTag(sharedKeyHex, crtaInput);
  gatewayPrevTag = tag;

  const anchor: VideoFrameAnchorV1 = {
    sha256:          rtos.rawSha256,           // from device — computed before compress
    phash:           phashToHex(rtos.phash),   // hex string, NOT a number
    phash_prev:      phashToHex(rtos.phashPrev),
    stream_id:       rtos.streamId,
    frame_index:     rtos.frameIndex,
    pts_us:          Number(rtos.ptsUs),       // 1 ms resolution — see §4
    codec:           "abcodec-sourceblock",    // MUST be in VIDEO_LOSSLESS_CODECS
    is_keyframe:     rtos.frameIndex % 30 === 0,
    gop_index:       Math.floor(rtos.frameIndex / 30),
    gop_merkle_root: buildMerkle(compressedChunks).merkle_root,
    frame_tag:       tag,
    prev_frame_tag:  gatewayPrevTag ?? "",
  };

  const envelope: PayloadEnvelope = {
    payloadId:    rtos.frameId,
    codebook: {
      id:         "abcodec-sourceblock",
      version:    rtos.codebookVersion,
      sourceNode: rtos.sourceNode,
    },
    schemaId,
    decodedAt:    new Date().toISOString(),
    data:         { ...decodedFields, video_anchor: anchor },
    decodedBytes: rtos.rawByteLen,
    codeword: {
      tag, codebookId: "abcodec-sourceblock",
      codebookVersion: rtos.codebookVersion,
      sha256: rtos.rawSha256,
      sequence: rtos.frameIndex,
      roundtrip: true,
    },
  };

  const { receipt, timing } = verifyPayload(envelope);
  return { receipt, timing, anchor };
}`,
    honest:
      "The device sends phash as a uint64 integer; the gateway converts it to a 16-char hex string. If the C pHash library outputs a different bit ordering, the Hamming distance gate produces wrong results — agree on byte ordering before L5 integration. pts_us has 1 ms resolution when configTICK_RATE_HZ=1000; sub-millisecond timestamps require a hardware timer extension.",
    rtosImpact:
      "g_prev_phash is a static uint64 that persists across task invocations. If the FreeRTOS task is deleted and recreated (e.g., after a watchdog reset), g_prev_phash resets to 0. The first frame after a reset will have phash_prev=0 — VeriGate's Hamming gate compares this against the real previous frame and may produce a spurious CAVEATED verdict. Gate this by resetting the stream_id on device restart so the gateway recognises a new session.",
  },
];

// ─── helpers ──────────────────────────────────────────────────────────────────
function Article({ children }: { children: ReactNode }) {
  return (
    <section className="border-t border-border/50 px-5 md:px-10 py-8 space-y-5">
      {children}
    </section>
  );
}
function SectionLabel({ n, title }: { n: string; title: string }) {
  return (
    <div className="flex items-baseline gap-3 mb-3">
      <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">§{n}</span>
      <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-foreground">{title}</h2>
    </div>
  );
}
function CodePane({ children }: { children: string }) {
  return (
    <pre className="text-[11px] leading-relaxed font-mono bg-muted/40 border border-border rounded p-4 overflow-x-auto whitespace-pre text-muted-foreground">
      {children}
    </pre>
  );
}
function Provision({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest text-primary">
      {children}
    </span>
  );
}
function HonestBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded border border-amber-500/30 bg-amber-500/10 p-3">
      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
      <p className="text-[11px] font-mono text-amber-300 leading-relaxed">{children}</p>
    </div>
  );
}
function InfoBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded border border-sky-500/30 bg-sky-500/10 p-3">
      <Info className="w-3.5 h-3.5 text-sky-400 mt-0.5 shrink-0" />
      <p className="text-[11px] font-mono text-sky-300 leading-relaxed">{children}</p>
    </div>
  );
}
function RtosBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded border border-violet-500/30 bg-violet-500/10 p-3">
      <Cpu className="w-3.5 h-3.5 text-violet-400 mt-0.5 shrink-0" />
      <p className="text-[11px] font-mono text-violet-300 leading-relaxed">{children}</p>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function VerigateAtombeam() {
  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      {/* ── sticky header ───────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="container mx-auto px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 text-xs uppercase tracking-widest">
            <Link href="/verigate" className="text-muted-foreground hover:text-foreground transition-colors">← VeriGate</Link>
            <span className="text-border">/</span>
            <span className="text-primary font-bold">AtomBeam Path Forward</span>
          </div>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link href="/verigate-integration" className="hover:text-foreground transition-colors">Integration Testbed</Link>
            <Link href="/pipeline" className="text-primary hover:text-primary/80 transition-colors font-bold">▶ Live Pipeline</Link>
            <Link href="/" className="hover:text-foreground transition-colors">← AtomBeam × Energration</Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
        {/* ── masthead ────────────────────────────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
          className="py-10 space-y-4">
          <div className="flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            <Provision>GP-VERIGATE-AB-001</Provision>
            <Provision>Roadmap · Not a certification</Provision>
            <Provision>Honest posture</Provision>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight leading-tight">
            AtomBeam — Route to Lossless<br />
            <span className="text-primary">Chain-of-Custody</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            This document maps AtomBeam's published patent portfolio against the five evidence
            families VeriGate requires. It identifies eligible codec paths, gives concrete code
            against the <strong className="text-foreground">real verigate-contract API</strong>,
            and covers <strong className="text-violet-300">FreeRTOS-specific constraints</strong> throughout —
            what runs on-device in C, what runs at the gateway in TypeScript, and where the
            two meet. It is a staged roadmap, not a certification.
          </p>
        </motion.div>

        {/* ── Prerequisites ───────────────────────────────────────────────── */}
        <section className="border border-amber-500/40 bg-amber-500/5 rounded-lg px-5 md:px-8 py-6 space-y-4 mb-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-400" />
            <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-amber-300">
              Prerequisites — before writing any code
            </h2>
          </div>
          <p className="text-[11px] text-amber-200/80 leading-relaxed">
            Four things must be in place. Skipping any one causes hard rejections or silent
            incorrect behaviour with no diagnostic output.
          </p>
          <div className="space-y-3">
            {[
              {
                icon: <KeyRound className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                title: "VeriGate-side: Register AtomBeam's codec string",
                body: `In verigate-contract/src/schemas.ts, add "abcodec-sourceblock" to VIDEO_LOSSLESS_CODECS.
In VerifierConfig.codebooks, add: { "abcodec-sourceblock": { versions: ["*"] } }.
Until this is done, every PayloadEnvelope from AtomBeam is hard-rejected at the codec gate (evidence family A). Rebuild and redeploy the verifier after this change.`,
              },
              {
                icon: <KeyRound className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                title: "Both sides: Provision the shared CRTA key — to the gateway only",
                body: `codewordTag() is HMAC-SHA256 with a 32-byte shared key. The GATEWAY holds this key — the FreeRTOS device does NOT. The device sends raw input fields; the gateway computes the HMAC tag. Provision the key at gateway deployment time — never hardcoded, never in source, never on-device.`,
              },
              {
                icon: <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                title: "AtomBeam-side: Pick a pHash library with a consistent hex output",
                body: `VideoFrameAnchorV1.phash and phash_prev are 16-char hex strings (64-bit dHash) — not numbers. The C pHash library must output a uint64 with a consistent byte ordering. Agree on the exact algorithm and bit ordering with the VeriGate integration team before L5 — a mismatch produces correct individual hashes but wrong Hamming distances.`,
              },
              {
                icon: <Cpu className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                title: "FreeRTOS-side: Fix three portability issues in abcodec.cpp before any stage runs",
                body: `The reference SDK has known portability issues that block RTOS deployment:
  1. abcodec_init() calls malloc() for model weights → fails with configSUPPORT_DYNAMIC_ALLOCATION=0.
     Fix: declare a static float weight buffer and remove malloc/free.
  2. abcodec_compress() calls printf() in the hot path → blocked in most FreeRTOS configs.
     Fix: remove printf() or gate with #ifdef ABCODEC_DEBUG.
  3. abcodec_decompress() calls strtok() — non-reentrant, unsafe under preemptive scheduling.
     Fix: replace with strtok_r() or remove the metadata parse if unused in the RTOS path.
These are not optional polish items — each one is a hard failure on-target.`,
              },
            ].map((item, i) => (
              <div key={i} className="flex gap-3 rounded border border-amber-500/20 bg-amber-900/20 px-4 py-3">
                {item.icon}
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-amber-200 uppercase tracking-widest">{item.title}</p>
                  <pre className="text-[10px] font-mono text-amber-300/80 leading-relaxed whitespace-pre-wrap">{item.body}</pre>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── §1 Architecture boundary ─────────────────────────────────────── */}
        <Article>
          <SectionLabel n="1" title="Architecture boundary — what runs where" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            The most important thing for an AtomBeam engineer to understand before reading any
            code: the TypeScript in L2–L5 does NOT run on the FreeRTOS device. The device
            runs C. The gateway runs TypeScript. They communicate over the link.
          </p>

          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded border border-violet-500/30 bg-violet-900/10 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-violet-400" />
                <span className="text-xs font-bold text-violet-300 uppercase tracking-widest">FreeRTOS Device (C)</span>
              </div>
              <ul className="space-y-1.5 text-[11px] font-mono text-violet-200/80">
                {[
                  "abcodec_compress() / abcodec_decompress()",
                  "SHA-256 of raw bytes (mbedTLS/wolfSSL/abgate)",
                  "pHash computation (uint64, before compress)",
                  "frame_index increment (under mutex)",
                  "pts_us from xTaskGetTickCount()",
                  "codebookVersion (computed once at init)",
                  "Send: compressed bytes + AbRtosAttestation",
                ].map(s => <li key={s} className="flex gap-1.5"><span className="text-violet-500">→</span>{s}</li>)}
              </ul>
            </div>
            <div className="rounded border border-primary/30 bg-primary/5 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-primary" />
                <span className="text-xs font-bold text-primary uppercase tracking-widest">Gateway (TypeScript)</span>
              </div>
              <ul className="space-y-1.5 text-[11px] font-mono text-primary/80">
                {[
                  "Build PayloadEnvelope from AbRtosAttestation",
                  "codewordTag(sharedKeyHex, input) — HMAC-SHA256",
                  "canonicalize() for CRTA serialisation",
                  "Build VideoFrameAnchorV1 with phash as hex string",
                  "Build Merkle root over compressed chunks",
                  "Call verifyPayload() → AttestationReceipt",
                  "Store receipts / forward to VeriGate",
                ].map(s => <li key={s} className="flex gap-1.5"><span className="text-primary/50">→</span>{s}</li>)}
              </ul>
            </div>
          </div>

          <CodePane>{`/* ── AbRtosAttestation — the C struct crossing the link boundary ─────────────
   The FreeRTOS device fills this and sends it alongside the compressed payload.
   The gateway reads it and builds PayloadEnvelope + VideoFrameAnchorV1.
   Packed to avoid padding surprises across different compiler ABIs. */

#pragma pack(push, 1)
typedef struct {
    char     stream_id[37];        /* UUID string, null-terminated — resets on watchdog */
    char     source_node[33];      /* e.g. "edge-node-001\\0" */
    char     frame_id[37];         /* per-frame UUID — unique across all sessions */
    uint32_t frame_index;          /* monotonic — protected by g_frame_mutex */
    uint64_t pts_us;               /* (xTaskGetTickCount()*1e6)/configTICK_RATE_HZ
                                      resolution = 1000µs at configTICK_RATE_HZ=1000 */
    char     raw_sha256[65];       /* 64-char hex + null terminator */
    uint64_t phash;                /* 64-bit dHash — gateway converts to 16-char hex */
    uint64_t phash_prev;           /* previous frame's phash — static on device */
    char     codebook_version[65]; /* sha256 of active codebook bytes, computed at init */
    uint32_t raw_byte_len;         /* length of uncompressed source before this frame */
} AbRtosAttestation;
#pragma pack(pop)`}</CodePane>

          <InfoBox>
            The link protocol (UART, CAN, Ethernet, RF) serialises AbRtosAttestation + compressed payload.
            The gateway deserialises them. The exact wire format (length-prefixed, COBS, etc.) is outside
            VeriGate's scope — agree on it independently. VeriGate only sees the PayloadEnvelope after
            the gateway assembles it.
          </InfoBox>
        </Article>

        {/* ── §2 Patent eligibility ─────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="2" title="Patent eligibility — which paths can reach lossless" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            VeriGate's codec gate hard-rejects any codec not on the <code className="text-sky-300">VIDEO_LOSSLESS_CODECS</code> allowlist.
            The two ineligible patents (marked ✗) have design-level reconstruction error — no FreeRTOS
            integration layer changes this fact.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border border-border rounded">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Patent</th>
                  <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Title</th>
                  <th className="text-center px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Eligible</th>
                </tr>
              </thead>
              <tbody>
                {PATENTS.map((p) => (
                  <tr key={p.id} className={`border-b border-border/40 ${p.lossless ? "" : "bg-red-950/20"}`}>
                    <td className="px-3 py-2">
                      <a href={`https://patents.google.com/patent/${p.id}`} target="_blank" rel="noreferrer"
                        className="text-primary hover:text-primary/80 underline underline-offset-2">{p.id}</a>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{p.title}</td>
                    <td className="px-3 py-2 text-center">
                      {p.lossless
                        ? <CheckCircle2 className="w-4 h-4 text-primary inline" />
                        : <XCircle className="w-4 h-4 text-red-400 inline" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
            {PATENTS.filter(p => p.lossless).map(p => (
              <div key={p.id} className="flex gap-2 items-start rounded border border-border/40 bg-muted/20 px-3 py-2">
                <CheckCircle2 className="w-3 h-3 text-primary mt-0.5 shrink-0" />
                <span className="text-muted-foreground"><span className="text-foreground">{p.id}</span> — {p.note}</span>
              </div>
            ))}
          </div>
        </Article>

        {/* ── §3 Gap analysis ───────────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="3" title="Gap analysis — five families, all currently absent" />
          <div className="grid gap-3">
            {[
              { family: "A — Codec lossless allowlist", stage: "L2", detail: "PayloadEnvelope.codebook.id must be registered in VIDEO_LOSSLESS_CODECS. Gateway assembles this from AbRtosAttestation." },
              { family: "C — Content anchor (sha256)", stage: "L3", detail: "SHA-256 of raw bytes computed on-device in C before compress. Gateway copies into CodewordAttestation.sha256." },
              { family: "B — Merkle geometry", stage: "L4", detail: "Gateway builds Merkle root over compressed chunks (one chunk per abcodec_compress() call ≤ AB_MAX_FRAME_BYTES)." },
              { family: "D — pHash temporal chain", stage: "L5", detail: "Device computes pHash (uint64) per frame. Gateway converts to 16-char hex. Hamming gate: 0–25 verified, 26–45 caveated, >45 rejected." },
              { family: "E — CRTA temporal frame chain", stage: "L5", detail: "Gateway calls codewordTag(sharedKey, input) using canonicalize() — NOT JSON.stringify(). Device sends raw input fields only." },
            ].map((row) => (
              <div key={row.family} className="flex gap-3 items-start rounded border border-border/50 bg-muted/20 px-4 py-3">
                <Circle className="w-4 h-4 text-muted-foreground/40 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-foreground uppercase tracking-widest">{row.family}</p>
                    <span className="text-[9px] border border-primary/30 text-primary px-1.5 py-0.5 rounded font-mono uppercase tracking-widest">{row.stage}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{row.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* ── §4 Integration ladder ─────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="4" title="Integration ladder — L0 through L5" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            Each stage is additive. Code snippets are labelled{" "}
            <span className="text-violet-300 font-bold">RTOS (C)</span> or{" "}
            <span className="text-primary font-bold">GATEWAY (TypeScript)</span>.{" "}
            <span className="text-violet-300">Purple</span> blocks run on the FreeRTOS device.{" "}
            <span className="text-primary">Cyan</span> blocks run at the gateway.
            FreeRTOS impact notes appear beneath each rung in violet.
          </p>
          <div className="space-y-10 pt-2">
            {LADDER.map((rung, i) => (
              <motion.div key={rung.stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }} className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 text-xs font-bold text-primary shrink-0">
                    {rung.stage}
                  </span>
                  <h3 className="text-sm font-bold text-foreground leading-tight">{rung.title}</h3>
                </div>
                <div className="ml-12 space-y-3">
                  <p className="text-[12px] text-muted-foreground leading-relaxed">{rung.what}</p>
                  <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                    <span className="border border-border/60 px-2 py-0.5 rounded text-muted-foreground/60 uppercase tracking-widest">{rung.gate}</span>
                    {rung.patents.map((id) => (
                      <a key={id} href={`https://patents.google.com/patent/${id}`} target="_blank" rel="noreferrer"
                        className="border border-primary/20 bg-primary/5 px-2 py-0.5 rounded text-primary hover:text-primary/80 uppercase tracking-widest">{id}</a>
                    ))}
                  </div>
                  {rung.prereqNote && <InfoBox><strong>VeriGate-side required: </strong>{rung.prereqNote}</InfoBox>}
                  {rung.code && <CodePane>{rung.code}</CodePane>}
                  <HonestBox>{rung.honest}</HonestBox>
                  {rung.rtosImpact && <RtosBox><strong>FreeRTOS impact: </strong>{rung.rtosImpact}</RtosBox>}
                  {i < LADDER.length - 1 && (
                    <div className="flex items-center gap-2 pt-1 text-[10px] text-muted-foreground/40 font-mono uppercase tracking-widest">
                      <ArrowRight className="w-3 h-3" />
                      Next: {LADDER[i + 1].stage} — {LADDER[i + 1].title.split("—")[0].trim()}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </Article>

        {/* ── §5 FreeRTOS portability fixes ─────────────────────────────────── */}
        <Article>
          <SectionLabel n="5" title="FreeRTOS portability fixes — three must-fix items in abcodec.cpp" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            The reference abcodec.cpp has three issues that silently break on FreeRTOS.
            These are not theoretical — they produce AB_ERR_NO_MEM, undefined behaviour under
            preemption, and blocked tasks respectively. Fix all three before L1.
          </p>

          <div className="space-y-4">
            {[
              {
                severity: "hard",
                title: "Fix 1: Replace malloc() with a static weight buffer",
                problem: `// FLAGGED in abcodec_init() (line ~152):
g_model_weights = (float*)malloc(g_weight_count * sizeof(float));
// → AB_ERR_NO_MEM when configSUPPORT_DYNAMIC_ALLOCATION=0
// → heap fragmentation when dynamic alloc IS enabled`,
                fix: `// Fix: declare a static weight array at compile time.
// AB_MAX_MODEL_WEIGHTS = 16384 floats = 64 KB — allocate statically.
static float g_model_weights_buf[AB_MAX_MODEL_WEIGHTS];

AbCodecStatus abcodec_init(const AbCodecConfig* cfg) {
    if (!cfg || !cfg->model_weights) return AB_ERR_NULL_PTR;
    if (cfg->model_weight_count > AB_MAX_MODEL_WEIGHTS) return AB_ERR_OVERFLOW;

    g_weight_count = cfg->model_weight_count;
    g_model_weights = g_model_weights_buf;          /* static, no malloc */
    memcpy(g_model_weights, cfg->model_weights,
           g_weight_count * sizeof(float));
    /* ... rest of init unchanged ... */
}

// Also fix abcodec_reset() — remove free():
void abcodec_reset(void) {
    g_model_weights = NULL;                         /* don't free static buf */
    memset(&g_ctx, 0, sizeof(g_ctx));
    g_ring_head = g_ring_tail = 0;
}`,
              },
              {
                severity: "hard",
                title: "Fix 2: Remove printf() from the compress hot path",
                problem: `// FLAGGED in abcodec_compress() (line ~175):
printf("[abcodec] compress: %zu bytes in\\n", in_len);
// → blocked on FreeRTOS configs that don't route stdout
// → non-deterministic timing — printf holds a mutex in many libc implementations
// → stack pressure from format string evaluation`,
                fix: `// Fix: gate behind a debug macro, default off.
// In abcodec.h:
#ifndef ABCODEC_DEBUG
  #define ABCODEC_LOG(fmt, ...) ((void)0)
#else
  /* FreeRTOS-safe logging — use vLoggingPrintf() or your UART sink */
  #define ABCODEC_LOG(fmt, ...) vLoggingPrintf(fmt, ##__VA_ARGS__)
#endif

// In abcodec_compress():
ABCODEC_LOG("[abcodec] compress: %zu bytes in\\n", in_len);  /* no-op by default */`,
              },
              {
                severity: "hard",
                title: "Fix 3: Replace strtok() with strtok_r() in the decompress path",
                problem: `// FLAGGED in abcodec_decompress() (line ~198):
char* tok = strtok(meta_buf, ":");
// → strtok() uses a global internal state pointer
// → not reentrant — two concurrent tasks decompress → state corruption
// → undefined behaviour under preemptive FreeRTOS scheduling`,
                fix: `// Fix: use strtok_r() which takes an explicit save pointer.
char  meta_buf[64];
char* save_ptr = NULL;
memcpy(meta_buf, in, in_len < 63 ? in_len : 63);
meta_buf[63] = '\\0';
char* tok = strtok_r(meta_buf, ":", &save_ptr);
(void)tok;
// strtok_r is in POSIX and available in most embedded libc implementations
// including newlib (used with ARM GCC). Verify your toolchain supports it.`,
              },
            ].map((item) => (
              <div key={item.title} className="space-y-2 rounded border border-red-500/20 bg-red-900/10 p-4">
                <div className="flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <p className="text-xs font-bold text-red-300 uppercase tracking-widest">{item.title}</p>
                </div>
                <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Problem:</p>
                <CodePane>{item.problem}</CodePane>
                <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Fix:</p>
                <CodePane>{item.fix}</CodePane>
              </div>
            ))}
          </div>
        </Article>

        {/* ── §6 Testbed verification ───────────────────────────────────────── */}
        <Article>
          <SectionLabel n="6" title="Testbed verification — how to confirm each stage passes" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            Once the gateway assembles a <code className="text-sky-300">PayloadEnvelope</code> from
            a real or simulated AtomBeam frame, run it through the Integration Testbed. The surrogate
            codec is replaced by the AtomBeam codec path — every scenario remains identical.
          </p>
          <CodePane>{`// Run a real AtomBeam frame through the gate:
import { verifyPayload } from "@workspace/verigate-edge";

const { receipt, timing } = verifyPayload(envelope);

console.log("verdict:   ", receipt.verdict);     // "verified" | "caveated" | "rejected"
console.log("confidence:", receipt.confidence);  // 0–100
console.log("latency:   ", timing.totalMicros, "µs");
console.log("checks:    ", receipt.checksRun.map(c => c.name + "=" + c.verdict));

// ── Common first-run failure modes and their root cause ───────────────────────
// "rejected" + check "codec_allowlist"  → "abcodec-sourceblock" not in VIDEO_LOSSLESS_CODECS
// "rejected" + check "sha256_anchor"    → sha256 computed after compression, not before
// "rejected" + check "crta_tag"         → JSON.stringify used instead of canonicalize()
//                                          OR wrong CRTA key on one side
// "caveated" + check "phash_hamming"    → phash sent as number not 16-char hex string
//                                          OR pHash algorithm mismatch between sides
// "caveated" + check "merkle_geometry"  → field is "chunk_size" not "chunk_size_bytes"
// "caveated" + check "timestamp_order"  → pts_us is not monotonically increasing
//                                          (possible if FreeRTOS tick wraps: uint32 wraps
//                                          after ~49 days at configTICK_RATE_HZ=1000)
// "rejected" + all checks missing       → abcodec.cpp malloc/printf/strtok not fixed;
//                                          the FreeRTOS task is faulting before the
//                                          gateway receives any attestation data`}</CodePane>

          <InfoBox>
            The FreeRTOS POSIX simulator (V11.1.0, pthreads) lets you run the codec pipeline on the
            build host before committing to hardware. It is NOT on-target execution — floating-point
            ABI, timing, and interrupt latency all differ. Use the simulator to validate the
            attestation pipeline logic; use the target hardware to validate timing and codec fidelity.
          </InfoBox>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/verigate-integration"
              className="inline-flex items-center gap-2 border border-primary/40 bg-primary/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors">
              Open Integration Testbed <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link href="/pipeline"
              className="inline-flex items-center gap-2 border border-border bg-muted/20 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
              ▶ Live Pipeline
            </Link>
            <Link href="/rtos-sdk"
              className="inline-flex items-center gap-2 border border-border bg-muted/20 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
              SDK Validator
            </Link>
          </div>
        </Article>

        {/* ── §7 Engineer checklist ─────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="7" title="Engineer checklist — before declaring a stage complete" />
          <div className="space-y-2">
            {[
              { stage: "Pre", rtos: true, check: "abcodec_init(): malloc() removed, static weight buffer used. Verify with: nm abcodec.o | grep ' U malloc' → no output." },
              { stage: "Pre", rtos: true, check: "abcodec_compress(): printf() removed or gated behind ABCODEC_DEBUG=0. Confirm compress path has no blocking calls." },
              { stage: "Pre", rtos: true, check: "abcodec_decompress(): strtok() replaced with strtok_r(). Confirm with a race test: two tasks decompress concurrently — both must succeed." },
              { stage: "L1", rtos: false, check: `Lossless audit runs with the SAME compiler flags as the RTOS target build (-march, -mfpu, -mfloat-abi, -O level). A codec that is lossless on x86 may not be lossless on ARM Cortex-M4 with different FP rounding.` },
              { stage: "L1", rtos: false, check: "Audit vector set includes: all-zero frame, max-entropy (random) frame, frames at AB_MAX_FRAME_BYTES - 1 (4095 bytes) and AB_MAX_FRAME_BYTES (4096 bytes). Zero failures accepted." },
              { stage: "L2", rtos: false, check: `"abcodec-sourceblock" is in VIDEO_LOSSLESS_CODECS in verigate-contract/src/schemas.ts AND in VerifierConfig.codebooks. Rebuild the verifier after adding. Verify: verifyPayload({...envelope, codebook:{id:"abcodec-sourceblock",...}}) does not reject on codec_allowlist check.` },
              { stage: "L2", rtos: false, check: "PayloadEnvelope.decodedAt is an ISO-8601 string (new Date().toISOString()), NOT a microsecond integer. Schema validation rejects numeric timestamps." },
              { stage: "L3", rtos: true, check: "SHA-256 is computed in C BEFORE abcodec_compress(), not after. Confirm: encode one frame, verify receipt.verdict is 'verified'. Then flip: compute sha256 after compress → receipt.verdict must be 'rejected' on sha256_anchor check." },
              { stage: "L4", rtos: false, check: "Field name is chunk_size_bytes (not chunk_size). Verify: Object.keys(anchor).includes('chunk_size_bytes') === true." },
              { stage: "L5", rtos: true, check: "frame_index is incremented under xSemaphoreTake(g_frame_mutex, ...). Verify with a two-task race: both tasks encode concurrently — frame_index values must be strictly sequential with no duplicates." },
              { stage: "L5", rtos: true, check: "g_prev_phash is reset and stream_id regenerated after any watchdog reset or task restart. Verify: simulate a device reset; the first frame after reset must produce verdict 'verified' (not 'caveated' on phash_hamming)." },
              { stage: "L5", rtos: true, check: "pts_us precision is documented. At configTICK_RATE_HZ=1000, resolution is 1 ms (1000 µs). This is acceptable for ordering but not sub-millisecond provenance. If sub-ms resolution is needed, add a hardware timer extension." },
              { stage: "L5", rtos: false, check: "CRTA key is 32 bytes hex. The gateway holds it — the FreeRTOS device does not. Confirm: device code has no reference to the key hex string." },
              { stage: "L5", rtos: false, check: "phash is a 16-char hex string from phashToHex(uint64). Verify: typeof anchor.phash === 'string' && anchor.phash.length === 16." },
              { stage: "ALL", rtos: false, check: "Run Integration Testbed 'forged' scenario — must reject. If it verifies, CRTA key is wrong or not being checked." },
              { stage: "ALL", rtos: false, check: "Run Integration Testbed 'corrupted' scenario — must reject on sha256_anchor. If it verifies, sha256 is computed post-compression not pre." },
            ].map((item, i) => (
              <div key={i} className="flex gap-2 items-start rounded border border-border/40 bg-muted/10 px-4 py-2.5">
                <span className="text-[9px] border border-primary/30 text-primary px-1.5 py-0.5 rounded font-mono uppercase tracking-widest shrink-0 mt-0.5 min-w-[2.5rem] text-center">
                  {item.stage}
                </span>
                {item.rtos && <Cpu className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />}
                <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">{item.check}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] font-mono text-muted-foreground/50 pt-2">
            <Cpu className="w-3 h-3 text-violet-400 inline mr-1" />= runs on FreeRTOS device (C) · unmarked = gateway or build host (TypeScript/Node.js)
          </p>
        </Article>

        {/* ── §8 Honest scope ───────────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="8" title="Honest scope of this document" />
          <div className="space-y-2 text-[11px] text-muted-foreground leading-relaxed">
            <p>This roadmap is authored by Guardian Posse. It is based on AtomBeam's published patent record and the verigate-contract/verigate-edge library specification. It has not been reviewed or endorsed by AtomBeam, Inc.</p>
            <p>The three abcodec.cpp portability issues identified in §5 are observed in the reference SDK as committed. AtomBeam's production SDK may differ. Verify against the current SDK version before applying the fixes.</p>
            <p>The FreeRTOS POSIX simulator (V11.1.0, pthreads) is what Guardian Posse runs on the build host. It is not on-target execution. Timing, floating-point behaviour, and interrupt handling all differ from real hardware.</p>
            <p>Reaching L5 makes AtomBeam's streams <em>eligible</em> for a verified verdict. It does not constitute a certification, safety analysis, security audit, or legal opinion.</p>
          </div>
        </Article>

        {/* ── footer ──────────────────────────────────────────────────────── */}
        <footer className="border-t border-border/50 px-5 md:px-10 py-8 text-center">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
            GP-VERIGATE-AB-001 · Guardian Posse™ × AtomBeam ·{" "}
            <Link href="/verigate" className="hover:text-muted-foreground transition-colors">VeriGate Spec</Link>
            {" "}·{" "}
            <Link href="/verigate-integration" className="hover:text-muted-foreground transition-colors">Integration Testbed</Link>
            {" "}·{" "}
            <Link href="/rtos-sdk" className="hover:text-muted-foreground transition-colors">SDK Validator</Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
