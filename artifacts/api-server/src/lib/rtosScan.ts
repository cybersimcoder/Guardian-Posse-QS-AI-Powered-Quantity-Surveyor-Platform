/**
 * RTOS portability signal scanner — deterministic, dependency-free.
 *
 * Scans C / C++ / embedded source for two distinct finding classes:
 *
 *  A. PRESENCE RULES — patterns that are problematic when porting an SDK to a
 *     bare-metal or RTOS target (FreeRTOS, Zephyr, Azure RTOS, NuttX, etc.).
 *     A flagged pattern is a *concern to review*, not a guarantee of failure.
 *
 *  B. ABSENCE RULES (patent requirements) — patterns that are REQUIRED by the
 *     AtomBeam patent portfolio for VeriGate chain-of-custody integration. These
 *     only fire when the scanned file set looks like a codec SDK (compress /
 *     decompress / codebook patterns detected). A missing pattern is a concrete
 *     gap that MUST be filled before VeriGate can issue a VERIFIED verdict.
 *
 * HONESTY CONTRACT:
 *   - A file set with zero findings is NOT certified portable. The scan is a
 *     non-exhaustive heuristic and cannot see runtime behaviour, build flags,
 *     linker scripts, or on-target timing.
 *   - Absence findings (isAbsence = true) flag required patterns NOT found.
 *     They are concerns to resolve, not proven violations.
 *   - Comments and string literals are blanked before matching (line numbers
 *     are preserved) so findings reflect actual code, not prose.
 */

export type RtosSeverity = "blocker" | "concern" | "note";

export interface RtosFinding {
  category: string;
  label: string;
  severity: RtosSeverity;
  file: string;
  /** 1-indexed for presence rules. 0 = file-set level (absence finding). */
  line: number;
  snippet: string;
  why: string;
  fix: string;
  /** Patent numbers this finding relates to (US11232076B2, etc.) */
  patents?: string[];
  /**
   * true  = ABSENCE finding — required pattern NOT found anywhere in the SDK.
   * false / undefined = PRESENCE finding — problematic pattern found.
   */
  isAbsence?: boolean;
}

export interface RtosScanFile {
  path: string;
  content: string;
}

export interface RtosScanResult {
  filesScanned: number;
  linesScanned: number;
  findings: RtosFinding[];
  byCategory: Record<string, number>;
  bySeverity: Record<RtosSeverity, number>;
  skippedFiles: string[];
  truncated: boolean;
  /** true when the file set matched codec patterns (compress/decompress/codebook). */
  isCodecSdk: boolean;
}

// ─── Presence rules ────────────────────────────────────────────────────────────
// Pattern found → file it.

interface Rule {
  category: string;
  label: string;
  severity: RtosSeverity;
  pattern: RegExp;
  why: string;
  fix: string;
  patents?: string[];
  /** When true, report only the first match per file (avoids noise). */
  oncePerFile?: boolean;
}

const RULES: Rule[] = [
  // ── Generic RTOS portability ────────────────────────────────────────────────
  {
    category: "dynamic-memory",
    label: "Dynamic heap allocation",
    severity: "blocker",
    pattern: /\b(malloc|calloc|realloc|free)\s*\(/,
    why: "Heap allocation risks fragmentation and non-deterministic latency. Most safety-critical RTOS configs forbid it after init (configSUPPORT_DYNAMIC_ALLOCATION=0 in FreeRTOS disables it entirely). For AtomBeam codecs: abcodec_init() must not call malloc() — use static float g_model_weights_buf[AB_MAX_MODEL_WEIGHTS] instead.",
    fix: "Use static buffers, a fixed-block memory pool, or the RTOS's own allocator (pvPortMalloc) with bounded lifetime. Remove free() from hot paths.",
  },
  {
    category: "dynamic-memory",
    label: "C++ new / delete",
    severity: "concern",
    pattern: /\b(new\s+[\w:<>]+|new\s*\[|delete\b|delete\s*\[\s*\])/,
    why: "operator new/delete pull in the heap and (often) exceptions, both commonly disabled on embedded targets.",
    fix: "Prefer stack/static objects, placement new into a pool, or container-free designs; verify against your target's freestanding limits.",
  },
  {
    category: "filesystem",
    label: "Filesystem / stdio file access",
    severity: "blocker",
    pattern: /\b(fopen|fread|fwrite|fclose|fseek|freopen)\s*\(|std::(i|o|f)stream\b/,
    why: "Bare-metal/RTOS targets usually have no hosted filesystem; these calls have no implementation without a porting layer.",
    fix: "Replace with an RTOS filesystem (LittleFS/FatFs) behind an abstraction, or remove file I/O from the portable core.",
  },
  {
    category: "blocking-io",
    label: "Console / stdio I/O",
    severity: "concern",
    pattern: /\b(printf|fprintf|scanf|sscanf|puts|gets|perror)\s*\(|std::(cout|cin|cerr|clog)\b/,
    why: "Standard I/O may block on a UART mutex, is often unimplemented bare-metal, and can stall the scheduler. In abcodec_compress() this causes non-deterministic latency in the encoding hot path.",
    fix: "Route diagnostics through vLoggingPrintf() or SEGGER RTT. Gate with #define ABCODEC_LOG(f,...) ((void)0) by default; enable only when -DABCODEC_DEBUG is set.",
  },
  {
    category: "posix-threads",
    label: "POSIX / std threading primitive",
    severity: "blocker",
    pattern: /\bpthread_\w+\s*\(|std::(thread|mutex|condition_variable|async)\b/,
    why: "POSIX/std threading is a different concurrency model than RTOS tasks; it typically will not link or schedule correctly on-target. A pthread_create is not a FreeRTOS task.",
    fix: "Map to the RTOS's native primitives (xTaskCreate, SemaphoreHandle_t) behind a thin portability shim. Remove pthread.h from the bare-metal build.",
  },
  {
    category: "process-control",
    label: "Process / shell control",
    severity: "blocker",
    pattern: /\b(fork|vfork|execve|execl|execlp|execvp|system|waitpid|popen)\s*\(/,
    why: "There are no processes or a shell on an RTOS; these have no meaning on-target.",
    fix: "Remove entirely from the portable core — there is no RTOS equivalent.",
  },
  {
    category: "networking",
    label: "BSD socket call",
    severity: "concern",
    pattern: /\b(socket|connect|bind|listen|accept|recv|recvfrom|sendto|getaddrinfo)\s*\(/,
    why: "Raw BSD sockets assume a hosted network stack; RTOS networking (LwIP/Zephyr net) needs an abstraction and config.",
    fix: "Wrap network access behind an interface and bind it to the target's network stack; keep the core transport-agnostic.",
  },
  {
    category: "cpp-exceptions",
    label: "C++ exceptions",
    severity: "concern",
    pattern: /\b(throw|catch)\s*[\(;{]|\btry\s*\{/,
    why: "Exceptions are frequently compiled out (-fno-exceptions) on embedded targets due to code size and determinism.",
    fix: "Use explicit error-return/Result types; confirm whether the target build enables exceptions before relying on them.",
  },
  {
    category: "cpp-rtti",
    label: "C++ RTTI",
    severity: "concern",
    pattern: /\b(dynamic_cast|typeid)\b/,
    why: "RTTI is often disabled (-fno-rtti) on embedded targets; dynamic_cast/typeid then fail to compile.",
    fix: "Replace with static polymorphism, tagged unions, or virtual dispatch without RTTI.",
  },
  {
    category: "timing",
    label: "Host timing / sleep call",
    severity: "concern",
    pattern: /\b(usleep|nanosleep|gettimeofday|clock_gettime|Sleep)\s*\(/,
    why: "Host time/sleep APIs do not map to the RTOS tick/scheduler and can busy-wait or block tasks. For VeriGate's pts_us field, gettimeofday produces non-monotonic timestamps that break the temporal chain (evidence family D).",
    fix: "Use RTOS time primitives: vTaskDelay() for sleep, xTaskGetTickCount() for timestamps. Scale to microseconds: pts_us = ((uint64_t)xTaskGetTickCount() * 1000000ULL) / configTICK_RATE_HZ.",
  },
  {
    category: "non-reentrant",
    label: "Non-reentrant libc call",
    severity: "concern",
    pattern: /\b(strtok|rand|srand|asctime|ctime|gmtime|localtime|getenv|setlocale)\s*\(/,
    why: "These keep hidden static state and are unsafe under preemptive multitasking. strtok() in abcodec_decompress() lets two concurrent tasks corrupt each other's parse pointer. rand() in codebook construction produces non-deterministic output (breaks US20250291485A1 reproducibility).",
    fix: "Use reentrant variants: strtok_r(buf, \":\", &save_ptr). For deterministic codebook init, replace rand() with a deterministic hash of the input probability array.",
  },
  {
    category: "heavy-stdlib",
    label: "Heap/exception-heavy STL header",
    severity: "note",
    pattern: /#\s*include\s*<(iostream|fstream|sstream|vector|string|map|unordered_map|set|list|deque|memory|functional|regex|thread|mutex|filesystem|chrono)>/,
    why: "Many STL containers allocate on the heap and assume exceptions/RTTI — implicitly pulling in the concerns above.",
    fix: "Prefer fixed-capacity containers (etl, static_vector) or plain arrays in the portable core; keep STL to the host side.",
    oncePerFile: true,
  },
  {
    category: "floating-point",
    label: "Floating-point usage",
    severity: "note",
    pattern: /\b(float|double)\b/,
    why: "On FPU-less MCUs floating point is emulated in software (large, slow); it can also break hard-real-time budgets. Codebook weights are float — confirm the target MCU has an FPU (Cortex-M4F/M7 does; M0/M0+ does not).",
    fix: "Confirm the target has an FPU and compile with -mfpu=fpv4-sp-d16 -mfloat-abi=hard. For FPU-less targets, convert codebook weights to fixed-point Q15 or Q31.",
    oncePerFile: true,
  },

  // ── Patent-specific presence rules (new) ───────────────────────────────────
  {
    category: "frame-counter-race",
    label: "Unguarded frame counter increment",
    severity: "concern",
    pattern: /\b(frame_index|frames_processed|frame_count|seq_num|sequence_number)\s*\+\+|\+\+\s*(frame_index|frames_processed|frame_count|seq_num)/,
    why: "A monotonic frame counter incremented without a mutex guard is a race condition under preemptive FreeRTOS. VeriGate's CRTA chain uses frame_index as the sequence number — concurrent encoder tasks produce duplicate or out-of-order values that cause REJECTED verdicts. US11232076B2 §claim 1 requires monotonically ordered codeword sequences.",
    fix: "Protect with xSemaphoreTake(g_frame_mutex, pdMS_TO_TICKS(10)) before increment; xSemaphoreGive immediately after. Declare g_frame_mutex as a static SemaphoreHandle_t and create it in the init function with xSemaphoreCreateMutex().",
    patents: ["US11232076B2"],
  },
  {
    category: "codebook-nondeterminism",
    label: "Time-seeded PRNG — non-deterministic codebook initialization",
    severity: "concern",
    pattern: /\bsrand\s*\(\s*(time|clock|rand)\s*\(/,
    why: "srand(time(...)) seeds the PRNG from wall-clock time, producing a different codebook on every run from the same probability input. US20250291485A1 §claim 1 requires deterministic sorted-probability construction — identical inputs MUST always produce identical codebook structures and the same version fingerprint. Non-determinism breaks VeriGate codebook version matching.",
    fix: "Remove srand(time(...)). For codebook initialization, derive any needed seed deterministically from the input probability array: e.g. uint64_t seed = bitcast<uint64_t>(probs[0]) ^ (uint64_t)n. Better: use no PRNG at all — the sorted-probability property (US20250291485A1) makes Huffman tree construction fully deterministic without random state.",
    patents: ["US20250291485A1"],
  },
  {
    category: "verigate-pts-source",
    label: "Host clock used for VeriGate timestamp",
    severity: "concern",
    pattern: /\b(pts_us|pts|timestamp)\s*=[^;]*\b(gettimeofday|clock_gettime|time\s*\(NULL\)|time\s*\(0\)|clock\s*\()/,
    why: "pts_us in AbRtosAttestation must come from the RTOS tick — not the host wall clock. gettimeofday() is unavailable bare-metal and produces non-monotonic timestamps when the host clock is adjusted. VeriGate's evidence family D rejects frames with non-monotonic pts_us values.",
    fix: "pts_us = ((uint64_t)xTaskGetTickCount() * 1000000ULL) / configTICK_RATE_HZ; — this gives microsecond-resolution timestamps monotonic from device boot. Resolution is 1000µs at configTICK_RATE_HZ=1000. Document the resolution in the attestation.",
  },
  {
    category: "sha256-timing",
    label: "SHA-256 computed after codec call — should be before",
    severity: "blocker",
    pattern: /abcodec_compress\s*\(.*\)[\s\S]{0,200}sha256|sha256[\s\S]{0,200}abcodec_decompress/,
    why: "VeriGate L3 requires SHA-256 of the UNCOMPRESSED raw bytes computed BEFORE abcodec_compress(). If sha256_hex() is called on the compressed output (after), the hash no longer anchors the original content — the gateway's content anchor check will reject every frame (sha256 mismatch). US11700013B2 §claim 4: the encoder produces a verifiable content anchor from the raw source, not the compressed artifact.",
    fix: "Reorder: sha256_hex(raw, raw_len, att->raw_sha256) FIRST, then abcodec_compress(raw, raw_len, out, out_len). Verify: att->raw_sha256 must hash the same bytes that the gateway will decode and hash independently.",
    patents: ["US11700013B2"],
  },
  {
    category: "dual-codebook-missing",
    label: "Single codebook only — dual codebook (US12566548B2) not implemented",
    severity: "note",
    pattern: /\bcodebook\b/i,
    why: "US12566548B2 §claim 1 requires a behavior codebook (structural pattern model) separate from a data codebook (residuals). A single codebook can reach VeriGate L2 but loses the dual-version attestation capability. The gateway cannot distinguish which codebook encoded which part of a frame.",
    fix: "Add a second codebook: behavior_codebook for structural patterns, data_codebook for residuals. Version each independently with sha256 of their respective weight arrays. Combine for AbRtosAttestation: sha256(behavior_ver || data_ver) → codebook_version.",
    patents: ["US12566548B2"],
    oncePerFile: true,
  },
];

// ─── Absence rules (patent requirements) ──────────────────────────────────────
// Fire when a required pattern is NOT found anywhere in the file set.
// Only active when the file set looks like a codec SDK.

interface AbsenceRule {
  category: string;
  label: string;
  severity: RtosSeverity;
  /** Finding suppressed if ANY of these match anywhere in the combined source. */
  presentIfAny: RegExp[];
  why: string;
  fix: string;
  patents?: string[];
}

const PATENT_ABSENCE_RULES: AbsenceRule[] = [
  {
    category: "patent-req-sha256",
    label: "Patent requirement: SHA-256 implementation absent",
    severity: "blocker",
    presentIfAny: [/\b(sha256|SHA256|SHA_256|SHA256_Final|mbedtls_sha256|wolfssl_sha256|abgate_sha256)\b/],
    why: "VeriGate L3 (evidence family C) requires a SHA-256 hash of the uncompressed raw bytes computed BEFORE abcodec_compress(). US11700013B2 §claim 4: the encoder node must produce a verifiable content anchor — the hash binds content identity without revealing the raw data. Without SHA-256, the gateway's content anchor check fails and every frame is REJECTED.",
    fix: "Add sha256_hex(raw, raw_len, att->raw_sha256) before calling abcodec_compress(). Include mbedtls/sha256.h (mbedTLS, ~10 KB flash) or wolfssl/sha256.h (wolfSSL, ~6 KB). Alternatively use a freestanding SHA-256 (abgate_sha256). Declare static mbedtls_sha256_context g_sha_ctx to avoid stack overflow.",
    patents: ["US11700013B2", "US11232076B2"],
  },
  {
    category: "patent-req-sequence",
    label: "Patent requirement: monotonic frame sequence counter absent",
    severity: "concern",
    presentIfAny: [/\b(frame_index|frame_count|seq_num|sequence_number|frame_seq|codeword_seq)\b/],
    why: "US11232076B2 §claim 1: codeword sequences must be monotonically ordered to form a verifiable chain. VeriGate's CRTA chain uses frame_index as the sequence number — missing or non-monotonic values break the chain. The gateway rejects any frame whose sequence number is not exactly prev+1.",
    fix: "Add uint32_t frame_index to AbRtosAttestation. Initialize to 0 at device boot. Increment under xSemaphoreTake(g_frame_mutex, pdMS_TO_TICKS(10)) before each abcodec_compress() call. Reset ONLY when stream_id also resets (device restart).",
    patents: ["US11232076B2"],
  },
  {
    category: "patent-req-codebook-version",
    label: "Patent requirement: codebook version tracking absent",
    severity: "concern",
    presentIfAny: [/\bcodebook_ver(sion)?\b|\bcb_ver\b|\bcodebookVer(sion)?\b/i],
    why: "US11700013B2, US12566548B2, US11422978B2: the codebook (model weights) must carry a version identifier that changes deterministically whenever the weights are updated. Without it, the gateway cannot detect codebook substitution attacks (different codebook claims same version) or correlate which codebook produced a frame with mismatch errors.",
    fix: "Add char codebook_version[65] to AbRtosAttestation. Compute once at device init: sha256_hex((uint8_t*)model_weights, weight_count * sizeof(float), codebook_version). After any retrain (US11422978B2), recompute under xSemaphoreTake(g_frame_mutex, portMAX_DELAY) and set g_version_dirty = true.",
    patents: ["US11700013B2", "US12566548B2", "US11422978B2"],
  },
  {
    category: "patent-req-roundtrip",
    label: "Patent requirement: round-trip decompression verification absent",
    severity: "concern",
    presentIfAny: [/\b(abcodec_decompress|decompress)\s*\(|memcmp\s*\(/],
    why: "US11700013B2 §claim 4: encoder and decoder colocated on the same node guarantees round-trip fidelity. VeriGate's lossless gate requires att.roundtrip = true. Without a decompress+memcmp call after abcodec_compress(), the roundtrip field cannot be set and the gateway cannot issue a VERIFIED verdict — only CAVEATED at best.",
    fix: "After abcodec_compress(): call abcodec_decompress(out, *out_len, check_buf, &check_len), then att->roundtrip = (check_len == raw_len) && (memcmp(raw, check_buf, raw_len) == 0). Use a static uint8_t g_roundtrip_buf[AB_MAX_FRAME_BYTES] to avoid stack overflow. Cost: one extra decompress per frame (~0.5ms on Cortex-M4 at 168MHz).",
    patents: ["US11700013B2"],
  },
  {
    category: "patent-req-mismatch",
    label: "Patent requirement: mismatch codeword tracking absent",
    severity: "concern",
    presentIfAny: [/\bmismatch/i],
    why: "US11687241B2 §claim 2: mismatch codewords are inserted (not errors) when a sourceblock has no close codebook match. VeriGate maps mismatch_ratio > 0 to CAVEATED automatically — this is by design, not a failure. Without mismatch tracking, the gateway cannot distinguish a clean encode (all symbols matched, VERIFIED) from a degraded one (some mismatches, CAVEATED), conflating both into the same verdict.",
    fix: "Add uint32_t mismatch_count and uint32_t total_symbols to AbRtosAttestation. After abcodec_compress(), call abcodec_get_mismatch_stats(&ms) and copy ms.mismatch_count, ms.total_symbols. Gateway maps: mismatch_ratio == 0 → VERIFIED eligible; 0 < ratio ≤ 0.5 → CAVEATED; ratio > 0.5 → REJECTED.",
    patents: ["US11687241B2"],
  },
  {
    category: "patent-req-stream-id",
    label: "VeriGate requirement: stream_id session identifier absent",
    severity: "concern",
    presentIfAny: [/\bstream_id\b|\bstreamId\b|\bsession_id\b/],
    why: "VeriGate's PayloadEnvelope requires a stream_id UUID to correlate frames within a session and detect device restarts. When the FreeRTOS device restarts, g_prev_phash resets to 0 — the first real phash produces a Hamming distance > 45 bits → REJECTED. A new stream_id signals the gateway that a new session started, preventing false REJECTED verdicts.",
    fix: "Add char stream_id[37] to AbRtosAttestation. Generate a new UUID v4 at device init using a hardware RNG (Cortex-M: TRNG peripheral or mbedtls_ctr_drbg). Regenerate AND reset g_prev_phash = 0 simultaneously on every device restart or supervised reset.",
    patents: ["US11700013B2"],
  },
  {
    category: "patent-req-phash",
    label: "VeriGate requirement: perceptual hash (pHash) absent",
    severity: "concern",
    presentIfAny: [/\b(phash|p_hash|dHash|dhash|perceptual_hash|pHash|phash_compute|ab_phash)\b/i],
    why: "VeriGate L5 (evidence family D) requires a 64-bit perceptual hash (dHash) of each raw frame computed BEFORE abcodec_compress(). The gateway computes Hamming distance between consecutive frames: 0–25 bits → VERIFIED, 26–45 → CAVEATED, > 45 → REJECTED. Without phash, the entire temporal chain evidence family is absent — the gateway cannot assess frame-to-frame continuity at all.",
    fix: "Compute a 64-bit dHash of the raw frame before abcodec_compress(): uint64_t phash = phash_compute(raw, raw_len). Store att->phash = phash and att->phash_prev = g_prev_phash (static across calls). Update g_prev_phash = phash after compress. The gateway converts these to 16-char hex strings for VideoFrameAnchorV1.phash.",
    patents: ["US11232076B2", "US11700013B2"],
  },
  {
    category: "patent-req-attestation",
    label: "VeriGate requirement: attestation data structure absent",
    severity: "blocker",
    presentIfAny: [/[Aa]ttestation|AbRtosAttestation|AbAttestation|attest_t/],
    why: "VeriGate requires a structured attestation payload transmitted alongside each compressed frame. Without an attestation struct, none of the patent-required fields (raw_sha256, frame_index, codebook_version, phash, mismatch_count, roundtrip) can be populated or transmitted. The gateway cannot process unattested frames — it rejects them before running any evidence check.",
    fix: "Define AbRtosAttestation as a #pragma pack(push,1) C struct containing: stream_id[37], source_node[33], frame_id[37], frame_index (uint32), pts_us (uint64), raw_sha256[65], phash (uint64), phash_prev (uint64), codebook_version[65], raw_byte_len (uint32), mismatch_count (uint32), total_symbols (uint32), roundtrip (bool). Transmit after every abcodec_compress() call.",
    patents: ["US11232076B2", "US11700013B2", "US12566548B2", "US11687241B2"],
  },
  {
    category: "patent-req-mutex",
    label: "FreeRTOS mutex for frame synchronisation absent",
    severity: "concern",
    presentIfAny: [/\b(xSemaphoreCreateMutex|xSemaphoreCreateBinary|xSemaphoreTake|osMutexNew)\b/],
    why: "Multiple patent claims (US11232076B2, US11422978B2) require concurrent encoder tasks to maintain sequence integrity and version consistency. Under FreeRTOS preemptive scheduling, shared state (frame_index, codebook_version, phash_prev) accessed from multiple tasks without a mutex produces data races. The resulting corruption breaks the CRTA chain and triggers REJECTED verdicts on the gateway.",
    fix: "Create a global frame mutex: static SemaphoreHandle_t g_frame_mutex; in init: g_frame_mutex = xSemaphoreCreateMutex(). Take before every access to frame_index, codebook_version, phash_prev; give immediately after. Check the return value — if xSemaphoreTake returns pdFALSE, return AB_ERR_TIMEOUT and let the caller retry.",
    patents: ["US11232076B2", "US11422978B2"],
  },
];

// ─── Codec SDK detection ───────────────────────────────────────────────────────
// Absence rules only fire when we're confident the SDK is codec-related.

const CODEC_DETECT_PATTERNS: RegExp[] = [
  // No leading boundary — 'abcodec' appears in identifiers like abcodec_compress
  /abcodec/i,
  // Trailing boundary — matches compress( or compress\n but NOT compressed_data
  /compress\b/i,
  /decompress\b/i,
  // Substring — codebook_init, g_codebook, etc.
  /codebook/i,
  /\bencoder\b|\bdecoder\b/i,
  /\bcodec\b/i,
  /sourceblock\b/i,
  /codeword\b/i,
];

function looksLikeCodecSdk(blankedFiles: { path: string; blanked: string }[]): boolean {
  let hits = 0;
  for (const f of blankedFiles) {
    for (const pat of CODEC_DETECT_PATTERNS) {
      if (pat.test(f.blanked)) {
        hits += 1;
        if (hits >= 2) return true; // require 2+ signals to avoid false positives
      }
    }
  }
  return false;
}

// ─── Absence scanner ──────────────────────────────────────────────────────────

function scanAbsenceRules(
  blankedFiles: { path: string; blanked: string }[],
): RtosFinding[] {
  if (!looksLikeCodecSdk(blankedFiles)) return [];

  // Combine all blanked source for global pattern matching.
  const allBlanked = blankedFiles.map((f) => f.blanked).join("\n");

  const findings: RtosFinding[] = [];
  for (const rule of PATENT_ABSENCE_RULES) {
    const isPresent = rule.presentIfAny.some((pat) => pat.test(allBlanked));
    if (!isPresent) {
      findings.push({
        category: rule.category,
        label: rule.label,
        severity: rule.severity,
        file: "(all files)",
        line: 0,
        snippet: "— required pattern not found in any uploaded file —",
        why: rule.why,
        fix: rule.fix,
        patents: rule.patents,
        isAbsence: true,
      });
    }
  }
  return findings;
}

// ─── Main scanner ─────────────────────────────────────────────────────────────

const MAX_PER_CATEGORY_PER_FILE = 5;
const MAX_TOTAL_FINDINGS = 300;

/**
 * Blank out // line comments, block comments, and string/char literals while
 * preserving newlines (and therefore line numbers). Returns a string the same
 * length structure as the input for line-aligned matching.
 */
export function blankCommentsAndStrings(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  type Mode = "code" | "line" | "block" | "string" | "char";
  let mode: Mode = "code";

  while (i < n) {
    const c = src[i];
    const next = i + 1 < n ? src[i + 1] : "";

    if (mode === "code") {
      if (c === "/" && next === "/") {
        mode = "line";
        out += "  ";
        i += 2;
      } else if (c === "/" && next === "*") {
        mode = "block";
        out += "  ";
        i += 2;
      } else if (c === '"') {
        mode = "string";
        out += " ";
        i += 1;
      } else if (c === "'") {
        mode = "char";
        out += " ";
        i += 1;
      } else {
        out += c;
        i += 1;
      }
    } else if (mode === "line") {
      if (c === "\n") {
        mode = "code";
        out += "\n";
      } else {
        out += " ";
      }
      i += 1;
    } else if (mode === "block") {
      if (c === "*" && next === "/") {
        mode = "code";
        out += "  ";
        i += 2;
      } else {
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
    } else if (mode === "string") {
      if (c === "\\") {
        out += "  ";
        i += 2;
      } else if (c === '"') {
        mode = "code";
        out += " ";
        i += 1;
      } else {
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
    } else {
      // char literal
      if (c === "\\") {
        out += "  ";
        i += 2;
      } else if (c === "'") {
        mode = "code";
        out += " ";
        i += 1;
      } else {
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
    }
  }
  return out;
}

function emptySeverity(): Record<RtosSeverity, number> {
  return { blocker: 0, concern: 0, note: 0 };
}

/**
 * Run the deterministic scan over a set of files. Pure function — same input
 * always yields the same output.
 */
export function scanRtosPortability(files: RtosScanFile[]): RtosScanResult {
  const findings: RtosFinding[] = [];
  const byCategory: Record<string, number> = {};
  const bySeverity = emptySeverity();
  const skippedFiles: string[] = [];
  let filesScanned = 0;
  let linesScanned = 0;
  let truncated = false;

  // Pre-blank all files once (used by both presence scan and absence scan).
  const blankedFiles: { path: string; blanked: string }[] = [];

  for (const f of files) {
    if (typeof f?.content !== "string" || typeof f?.path !== "string") {
      skippedFiles.push(String(f?.path ?? "(unnamed)"));
      continue;
    }
    filesScanned += 1;
    const rawLines = f.content.split(/\r?\n/);
    const blanked = blankCommentsAndStrings(f.content);
    blankedFiles.push({ path: f.path, blanked });
    const codeLines = blanked.split(/\r?\n/);
    linesScanned += codeLines.length;

    const perCategoryCount: Record<string, number> = {};
    const firedOnceFile = new Set<string>();

    for (let li = 0; li < codeLines.length; li++) {
      if (findings.length >= MAX_TOTAL_FINDINGS) {
        truncated = true;
        break;
      }
      const code = codeLines[li];
      if (!code.trim()) continue;

      for (const rule of RULES) {
        if (rule.oncePerFile && firedOnceFile.has(rule.category)) continue;
        if (!rule.pattern.test(code)) continue;

        const catKey = `${f.path}::${rule.category}`;
        const count = perCategoryCount[catKey] ?? 0;
        if (!rule.oncePerFile && count >= MAX_PER_CATEGORY_PER_FILE) {
          truncated = true;
          continue;
        }
        perCategoryCount[catKey] = count + 1;
        if (rule.oncePerFile) firedOnceFile.add(rule.category);

        const snippet = (rawLines[li] ?? "").trim().slice(0, 200);
        findings.push({
          category: rule.category,
          label: rule.label,
          severity: rule.severity,
          file: f.path,
          line: li + 1,
          snippet,
          why: rule.why,
          fix: rule.fix,
          patents: rule.patents,
        });
        byCategory[rule.category] = (byCategory[rule.category] ?? 0) + 1;
        bySeverity[rule.severity] += 1;
      }
    }
    if (findings.length >= MAX_TOTAL_FINDINGS) truncated = true;
  }

  // Absence scan (patent requirements) — only runs on codec-like file sets.
  const isCodecSdk = looksLikeCodecSdk(blankedFiles);
  if (isCodecSdk) {
    const absenceFindings = scanAbsenceRules(blankedFiles);
    for (const af of absenceFindings) {
      findings.push(af);
      byCategory[af.category] = (byCategory[af.category] ?? 0) + 1;
      bySeverity[af.severity] += 1;
    }
  }

  return {
    filesScanned,
    linesScanned,
    findings,
    byCategory,
    bySeverity,
    skippedFiles,
    truncated,
    isCodecSdk,
  };
}
