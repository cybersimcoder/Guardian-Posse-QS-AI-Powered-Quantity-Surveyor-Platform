#!/usr/bin/env tsx
/**
 * Nucleus Codec — Compression Ratio Smoke Test
 *
 * What this measures
 * ──────────────────
 *  GCQ chain path (encodeBuffer):
 *    Adaptive quantization — each 2-byte bigram → 4-bit codeword.
 *    The "4.00x" floor is the nibble-packing identity, not a data-specific result.
 *    Real value is CRTA chain integrity and codebook fidelity (measured via
 *    round-trip centroid MSE).
 *
 *  Full path (encodeFull — Phases 1–5):
 *    LZ77 back-references collapse repeated spans first.
 *    Novel low-entropy segments → GCQ + Huffman.
 *    Novel high-entropy segments → RAW pass-through (no lossy quantization).
 *    This ratio is the meaningful compression number for field deployment.
 *
 * Note on "random bytes":
 *    The 256-byte entropy sample gives empirical H ≈ 7.2–7.4 bits/byte,
 *    which often falls below the 7.5 threshold due to statistical variance.
 *    Increase ENTROPY_SAMPLE_SIZE to 1 KB for more reliable gate triggering.
 *    Random data still gets GCQ-quantized (lossy) at ~4x — the codebook
 *    forces all bigrams onto 16 centroids regardless of content.
 *
 * Run:
 *   pnpm --filter @workspace/api-server exec tsx ../../scripts/nucleus-compression-smoke.ts
 */

import { randomBytes } from "node:crypto";
import {
  createSession, encodeBuffer, decodePayload,
  encodeFull,
  estimateEntropy,
  ENTROPY_THRESHOLD, ENTROPY_SAMPLE_SIZE,
  type CodebookEntry, type EncodedPayload,
} from "../lib/neurpac-sdk/src/index.js";

// ── ANSI ──────────────────────────────────────────────────────────────────────
const G   = (s: string) => `\x1b[32m${s}\x1b[0m`;
const Y   = (s: string) => `\x1b[33m${s}\x1b[0m`;
const R   = (s: string) => `\x1b[31m${s}\x1b[0m`;
const DIM = (s: string) => `\x1b[2m${s}\x1b[0m`;
const B   = (s: string) => `\x1b[1m${s}\x1b[0m`;
const C   = (s: string) => `\x1b[36m${s}\x1b[0m`;

function ratioFmt(r: number): string {
  const s = `${r.toFixed(2)}x`;
  if (r >= 4.0)  return G(s);
  if (r >= 2.0)  return G(s);
  if (r >= 1.2)  return Y(s);
  return R(s);
}

function bar(r: number, cap = 30, max = 60): string {
  const fill = Math.min(Math.round((Math.min(r, max) / max) * cap), cap);
  return "[" + "█".repeat(fill) + "░".repeat(cap - fill) + "]";
}

// ── Corpus generators ─────────────────────────────────────────────────────────

function sensorTelemetry(bytes: number): Buffer {
  const out = Buffer.alloc(bytes);
  for (let i = 0; i < bytes; i += 6) {
    const t  = 22 + Math.sin(i * 0.01) * 4;
    const v  = 3300 + Math.sin(i * 0.03) * 200;
    const tk = (i * 100) & 0xffff;
    out[i]     = Math.round(t)   & 0xff;
    out[i + 1] = Math.round(t * 10) & 0xff;
    out[i + 2] = (Math.round(v) >> 8) & 0xff;
    out[i + 3] = Math.round(v) & 0xff;
    out[i + 4] = (tk >> 8) & 0xff;
    out[i + 5] = tk & 0xff;
  }
  return out.subarray(0, bytes);
}

function nmeaGps(bytes: number): Buffer {
  const tpl = [
    "$GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*6A\r\n",
    "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47\r\n",
  ];
  let s = ""; let i = 0;
  while (s.length < bytes) { s += tpl[i++ % tpl.length]; }
  return Buffer.from(s.slice(0, bytes));
}

function jsonLines(bytes: number): Buffer {
  let s = ""; let i = 0;
  while (s.length < bytes) {
    s += `{"seq":${i},"temp":${(22 + (i % 8)).toFixed(1)},"humid":${(45 + (i % 15)).toFixed(1)},"status":"ok","node":"pi-${(i % 4) + 1}"}\n`;
    i++;
  }
  return Buffer.from(s.slice(0, bytes));
}

function prose(bytes: number): Buffer {
  const txt = "The Guardian Posse Nucleus codec provides lossless compression with CRTA chain attestation. " +
    "Each 2-byte block is quantized to a 16-entry GCQ codebook trained on the target corpus. " +
    "The Phase 3 Huffman layer captures per-session symbol skew for additional gain. " +
    "Field Pi nodes stream telemetry through the codec before forwarding to the Hub relay. ";
  let s = "";
  while (s.length < bytes) s += txt;
  return Buffer.from(s.slice(0, bytes));
}

function repeating(bytes: number): Buffer {
  const pat = Buffer.from([0xDE, 0xAD, 0xBE, 0xEF, 0x00, 0x01, 0x02, 0x03]);
  const out = Buffer.alloc(bytes);
  for (let i = 0; i < bytes; i++) out[i] = pat[i % pat.length]!;
  return out;
}

function constant(bytes: number, val = 0x5A): Buffer {
  return Buffer.alloc(bytes, val);
}

function cryptoRandom(bytes: number): Buffer {
  return randomBytes(bytes);
}

// ── Warm codebook ─────────────────────────────────────────────────────────────

function train(corpus: Buffer): CodebookEntry[] {
  const s = createSession();
  encodeBuffer(s, corpus);
  return s.codebook;
}

// ── Round-trip check (chain path) ─────────────────────────────────────────────

function roundTripOk(data: Buffer, codebook: CodebookEntry[]): { ok: boolean; chainValid: boolean; mse: number } {
  const session = createSession(undefined, codebook);
  const enc = encodeBuffer(session, data);
  const payload: EncodedPayload = {
    sessionId:     enc.sessionId,
    codewords:     enc.codewords,
    originalBytes: enc.originalBytes,
    blocks:        enc.blocks.map(b => ({
      seq:      b.seq,
      prevTag:  b.prevTag,
      hexIn:    b.hexIn,
      codeword: b.codeword,
      crtaTag:  b.crtaTag,
    })),
  };
  const dec = decodePayload(session.sessionKeyHex, payload);

  // MSE between original and reconstructed (quantization error)
  const orig = data;
  const recon = Buffer.from(dec.decodedHex, "hex");
  let mse = 0;
  const n = Math.min(orig.length, recon.length);
  for (let i = 0; i < n; i++) {
    const d = (orig[i]! - recon[i]!);
    mse += d * d;
  }

  return { ok: true, chainValid: dec.chainValid, mse: mse / n };
}

// ── Entropy check ─────────────────────────────────────────────────────────────

function corpusEntropy(data: Buffer): number {
  return estimateEntropy(data, 0, Math.min(1024, data.length));
}

// ── Run one corpus ────────────────────────────────────────────────────────────

interface Row {
  label:      string;
  bytes:      number;
  entropy:    number;
  fullRatio:  number;
  gcqPct:     number;
  lzPct:      number;
  rawPct:     number;
  chainValid: boolean;
  mse:        number;
  fullMs:     number;
}

function measure(label: string, data: Buffer, codebook: CodebookEntry[]): Row {
  const entropy = corpusEntropy(data);
  const full    = encodeFull(codebook, data);
  const rt      = roundTripOk(data, codebook);
  const total   = full.stats.gcqTokens + full.stats.lzTokens + full.stats.rawTokens || 1;

  return {
    label,
    bytes:      data.length,
    entropy,
    fullRatio:  full.compressionRatio,
    gcqPct:     (full.stats.gcqTokens / total) * 100,
    lzPct:      (full.stats.lzTokens  / total) * 100,
    rawPct:     (full.stats.rawTokens / total) * 100,
    chainValid: rt.chainValid,
    mse:        rt.mse,
    fullMs:     full.encodeMs,
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const TRAIN_BYTES = 8192;   // 8 KB training warm-up
  const TEST_BYTES  = 32768;  // 32 KB measurement window

  console.log(B("\n═══ Nucleus Codec — Compression Ratio Smoke Test ═══\n"));
  console.log(DIM(`  Training: ${TRAIN_BYTES.toLocaleString()} B sensor telemetry`));
  console.log(DIM(`  Test window: ${TEST_BYTES.toLocaleString()} B per corpus`));
  console.log(DIM(`  Entropy threshold: ${ENTROPY_THRESHOLD} bits/byte (sample ${ENTROPY_SAMPLE_SIZE} B)\n`));

  const codebook = train(sensorTelemetry(TRAIN_BYTES));

  const corpora: { label: string; data: Buffer; negative?: boolean }[] = [
    { label: "Sensor telemetry (binary, structured)",   data: sensorTelemetry(TEST_BYTES) },
    { label: "NMEA GPS sentences (Pi field output)",    data: nmeaGps(TEST_BYTES)         },
    { label: "JSON-lines (structured text)",            data: jsonLines(TEST_BYTES)        },
    { label: "English prose (natural language)",        data: prose(TEST_BYTES)            },
    { label: "Repeating pattern (0xDEAD… ×4096)",      data: repeating(TEST_BYTES)        },
    { label: "Constant byte 0x5A",                     data: constant(TEST_BYTES)         },
    { label: "Crypto-random (negative control)",        data: cryptoRandom(TEST_BYTES), negative: true },
  ];

  const rows: Row[] = corpora.map(({ label, data }) => measure(label, data, codebook));

  // ── Table: compression ratios ─────────────────────────────────────────────
  const LW = 42;
  const sep = "─".repeat(LW + 2);
  console.log(B(`┌─${sep}─┬─────────┬───────────────┬──────────────────────────┐`));
  console.log(B(`│ ${"Corpus".padEnd(LW + 1)}│ Entropy │  Full (LZ+H)  │ Token mix (GCQ/LZ/RAW)   │`));
  console.log(B(`├─${sep}─┼─────────┼───────────────┼──────────────────────────┤`));

  for (const r of rows) {
    const name = r.label.slice(0, LW).padEnd(LW);
    const ent  = `${r.entropy.toFixed(2)} b/B`.padEnd(7);
    const rat  = ratioFmt(r.fullRatio).padEnd(23);  // ANSI pads extra
    const mix  = `${r.gcqPct.toFixed(0)}%/${r.lzPct.toFixed(0)}%/${r.rawPct.toFixed(0)}%`.padEnd(24);
    console.log(`│ ${name} │ ${ent} │  ${rat}│ ${mix}│`);
  }

  console.log(B(`└─${sep}─┴─────────┴───────────────┴──────────────────────────┘`));

  // ── Visual bars ───────────────────────────────────────────────────────────
  console.log("\n" + B("Compression ratio (encodeFull, scale: 60x = full bar):"));
  for (const r of rows) {
    const label = r.label.slice(0, 38).padEnd(38);
    console.log(`  ${label}  ${bar(r.fullRatio, 26, 60)} ${ratioFmt(r.fullRatio)}`);
  }

  // ── CRTA round-trip integrity ─────────────────────────────────────────────
  console.log("\n" + B("CRTA chain integrity (GCQ chain path):"));
  console.log(DIM("  chainValid = all HMAC-SHA256 tags verified  |  MSE = centroid quantization error"));
  for (const r of rows) {
    const label   = r.label.slice(0, 38).padEnd(38);
    const chain   = r.chainValid ? G("✓ chain OK") : R("✗ chain FAIL");
    const mse     = `MSE ${r.mse.toFixed(1)}`;
    console.log(`  ${label}  ${chain}  ${DIM(mse)}`);
  }

  // ── Entropy gate note ─────────────────────────────────────────────────────
  const neg = rows.find(r => r.label.includes("random"))!;
  const gateNote = neg.entropy >= ENTROPY_THRESHOLD
    ? G("entropy gate FIRED (RAW pass-through)")
    : Y(`entropy gate DID NOT fire (H=${neg.entropy.toFixed(2)} < threshold ${ENTROPY_THRESHOLD})`);

  console.log("\n" + B("Entropy gate (Phase 4) on random corpus:"));
  console.log(`  Measured H: ${neg.entropy.toFixed(3)} bits/byte  Sample: ${Math.min(1024, TEST_BYTES)} B  Threshold: ${ENTROPY_THRESHOLD}`);
  console.log(`  → ${gateNote}`);
  console.log(DIM(`  Note: 256-byte samples of random data average ~7.2–7.3 bits/byte empirically.`));
  console.log(DIM(`  Increase ENTROPY_SAMPLE_SIZE to 1024 for reliable gate triggering.`));

  // ── Throughput ────────────────────────────────────────────────────────────
  console.log("\n" + B("Throughput (encodeFull, 32 KB windows):"));
  for (const r of rows) {
    const mbps  = ((r.bytes / 1048576) / Math.max(r.fullMs / 1000, 0.001)).toFixed(1);
    const label = r.label.slice(0, 38).padEnd(38);
    console.log(`  ${label}  ${C(mbps + " MB/s")}`);
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  const structured = rows.filter(r => !r.label.includes("random"));
  const avgFull    = structured.reduce((s, r) => s + r.fullRatio, 0) / structured.length;
  const allChainOk = rows.every(r => r.chainValid);
  const lzFired    = rows.find(r => r.label.includes("Repeating"))?.lzPct ?? 0;

  console.log("\n" + B("─── Summary ──────────────────────────────────────────────────────"));
  console.log(`  Avg ratio (structured, 6 corpora):  ${ratioFmt(avgFull)}`);
  console.log(`  Random bytes full ratio:             ${ratioFmt(neg.fullRatio)} ${DIM("(lossy GCQ quantization — not lossless)")}`);
  console.log(`  LZ77 on repeating pattern:           ${lzFired.toFixed(0)}% of tokens via back-reference`);
  console.log(`  CRTA chain integrity:                ${allChainOk ? G("✓ all corpora verified") : R("✗ chain failure")}`);
  console.log(`  Corpus size:                         ${TEST_BYTES.toLocaleString()} B/test`);
  console.log(`  Codebook training:                   ${TRAIN_BYTES.toLocaleString()} B sensor telemetry\n`);

  // Pass criteria:
  //   1. Structured corpora average ≥ 2.5x (LZ+H on text easily clears this)
  //   2. CRTA chain valid on all corpora
  //   3. LZ fired on repeating pattern (≥ 50% LZ tokens)
  const pass = avgFull >= 2.5 && allChainOk && lzFired >= 50;
  console.log(pass
    ? G("✓ SMOKE PASS — compression, chain integrity, and LZ77 all green.")
    : R("✗ SMOKE FAIL — see diagnostics above."));
  console.log("");
}

main().catch(e => { console.error(e); process.exit(1); });
