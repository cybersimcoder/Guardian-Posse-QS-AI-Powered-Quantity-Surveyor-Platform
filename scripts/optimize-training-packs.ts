#!/usr/bin/env tsx
/**
 * GP Training Pack Optimizer
 * GP-#2358 FAM-SCS SCSO-CR — Sovereign Codec-Optimized Training Pipeline
 *
 * Reads every JSONL training pack, applies three cleaning passes, then
 * compresses the result with the embedded NC2-LZ77 codec to show how much
 * more compliance/regulatory signal fits in the same token budget.
 *
 * Passes:
 *   1. Near-duplicate removal   — Jaccard token overlap > DEDUP_THRESHOLD
 *   2. Boilerplate condensation — strip repeated GP receipt suffixes that add
 *      no training signal (the model learns nothing new from the 40th identical
 *      "PCM^RTOS generates an NDPRA-CR receipt" clause)
 *   3. NC2 compression preview  — original → cleaned → compressed sizes + ratio
 *
 * Usage:
 *   pnpm --filter @workspace/scripts exec tsx scripts/optimize-training-packs.ts
 *   pnpm --filter @workspace/scripts exec tsx scripts/optimize-training-packs.ts --write
 *   pnpm --filter @workspace/scripts exec tsx scripts/optimize-training-packs.ts --pack nuclear-dnd
 *
 * With --write the optimized .jsonl files are written back in-place and the
 * compressed .nc2 cache files are written to training-packs/.cache/
 */

import * as fs     from "node:fs";
import * as path   from "node:path";
import * as crypto from "node:crypto";

// ── Config ────────────────────────────────────────────────────────────────────

const DEDUP_THRESHOLD = 0.72;
const MIN_TOKENS      = 8;
const BOILERPLATE_PATTERNS: RegExp[] = [
  /\s*PCM\^RTOS generates (a|an) [A-Z]{3,8}-CR receipt[^.]*\./g,
  /\s*The Guardian Posse (Pi|platform|system) generates (a|an) [A-Z]{3,8}-CR receipt[^.]*\./g,
  /\s*A [A-Z]{3,8}-CR receipt is (minted|generated|issued)[^.]*\./g,
  /\s*Guardian Posse (Pi|platform) generates (a|an) [A-Z]{3,8}-CR (receipt|gate)[^.]*\./g,
];

// ── Types ─────────────────────────────────────────────────────────────────────

interface TrainingRow {
  instruction: string;
  input:       string;
  output:      string;
}

interface PackStats {
  domain:           string;
  originalLines:    number;
  afterDedup:       number;
  afterCondense:    number;
  originalBytes:    number;
  cleanedBytes:     number;
  compressedBytes:  number;
  ratio:            number;
  dupGroups:        number;
  boilerplateBytes: number;
}

// ── NC2-LZ77 v2 — inline encoder (same algorithm as embeddedCodec.ts) ─────────

const WINDOW_SIZE = 32768;
const MAX_MATCH   = 255;
const MIN_MATCH   = 3;

function nc2Compress(input: string): Buffer {
  const src = Buffer.from(input, "utf8");
  const n   = src.length;
  const out: number[] = [];

  if (n > 0) {
    const HEAD  = new Int32Array(65536).fill(-1);
    const CHAIN = new Int32Array(n).fill(-1);
    let i = 0;
    while (i < n) {
      if (i + MIN_MATCH - 1 >= n) {
        const b = src[i]!;
        out.push(b === 0xfe ? 0xfe : b, ...(b === 0xfe ? [0x00, 0x00] : []));
        i++;
        continue;
      }
      const h = ((src[i]! << 8) ^ (src[i + 1]! << 4) ^ src[i + 2]!) & 0xffff;
      let bestLen = 0, bestOff = 0;
      let pos = HEAD[h] ?? -1;
      for (let hops = 0; pos !== -1 && hops < 64; hops++) {
        const off = i - pos;
        if (off > WINDOW_SIZE) break;
        let len = 0;
        while (len < MAX_MATCH && i + len < n && src[pos + len] === src[i + len]) len++;
        if (len > bestLen) { bestLen = len; bestOff = off; }
        pos = CHAIN[pos] ?? -1;
      }
      CHAIN[i] = HEAD[h] ?? -1;
      HEAD[h]  = i;
      if (bestLen >= MIN_MATCH) {
        out.push(0xfe, (bestOff >> 8) & 0xff, bestOff & 0xff, bestLen);
        i += bestLen;
      } else {
        const b = src[i]!;
        out.push(b === 0xfe ? 0xfe : b, ...(b === 0xfe ? [0x00, 0x00] : []));
        i++;
      }
    }
  }
  return Buffer.from(out);
}

// ── Token helpers ─────────────────────────────────────────────────────────────

function tokenize(s: string): Set<string> {
  return new Set(s.toLowerCase().split(/\W+/).filter(t => t.length >= 3));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  const intersection = [...a].filter(t => b.has(t)).length;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

// ── Boilerplate condensation ──────────────────────────────────────────────────

function condenseBoilerplate(text: string): { cleaned: string; strippedBytes: number } {
  let cleaned = text;
  for (const pat of BOILERPLATE_PATTERNS) {
    cleaned = cleaned.replace(pat, "");
  }
  cleaned = cleaned.replace(/\s{2,}/g, " ").trim();
  return { cleaned, strippedBytes: Math.max(0, text.length - cleaned.length) };
}

// ── Per-pack processing ───────────────────────────────────────────────────────

function processPack(domain: string, filePath: string): {
  stats: PackStats;
  optimized: TrainingRow[];
} {
  const raw = fs.readFileSync(filePath, "utf8");
  const rows: TrainingRow[] = raw
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean)
    .flatMap(l => { try { return [JSON.parse(l) as TrainingRow]; } catch { return []; } });

  const originalLines = rows.length;
  const originalBytes = Buffer.byteLength(raw, "utf8");

  // Pass 1: near-duplicate removal
  const kept: TrainingRow[]        = [];
  const keptTokens: Set<string>[]  = [];
  let dupGroups = 0;

  for (const row of rows) {
    const instTokens = tokenize(row.instruction);
    if (instTokens.size < MIN_TOKENS) {
      kept.push(row);
      keptTokens.push(instTokens);
      continue;
    }
    const isDup = keptTokens.some(kt => jaccard(instTokens, kt) >= DEDUP_THRESHOLD);
    if (isDup) { dupGroups++; }
    else { kept.push(row); keptTokens.push(instTokens); }
  }

  // Pass 2: boilerplate condensation
  let totalBoilerplateBytes = 0;
  const condensed: TrainingRow[] = kept.map(row => {
    const { cleaned: output, strippedBytes }  = condenseBoilerplate(row.output);
    const { cleaned: instruction }             = condenseBoilerplate(row.instruction);
    totalBoilerplateBytes += strippedBytes;
    return { ...row, instruction, output };
  });

  // Pass 3: compression preview
  const cleanedJsonl  = condensed.map(r => JSON.stringify(r)).join("\n");
  const cleanedBytes  = Buffer.byteLength(cleanedJsonl, "utf8");
  const compressed    = nc2Compress(cleanedJsonl);
  const ratio         = cleanedBytes > 0 ? compressed.length / cleanedBytes : 1;

  return {
    stats: {
      domain,
      originalLines,
      afterDedup:       kept.length,
      afterCondense:    condensed.length,
      originalBytes,
      cleanedBytes,
      compressedBytes:  compressed.length,
      ratio,
      dupGroups,
      boilerplateBytes: totalBoilerplateBytes,
    },
    optimized: condensed,
  };
}

// ── Formatting helpers ────────────────────────────────────────────────────────

function kb(n: number): string { return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`; }
function pct(a: number, b: number): string { return b === 0 ? "—" : `${Math.round(a / b * 100)}%`; }
function tokenGain(orig: number, comp: number): string {
  return comp === 0 ? "∞" : (orig / comp).toFixed(2);
}

function printPackReport(s: PackStats): void {
  const dupLabel = s.dupGroups > 0 ? ` removed ${s.dupGroups} near-dups` : " no duplicates found";
  console.log(`  ── ${s.domain} ──`);
  console.log(`     Rows       : ${s.originalLines} → ${s.afterCondense} (${dupLabel})`);
  console.log(`     Boilerplate: −${s.boilerplateBytes.toLocaleString()} bytes stripped`);
  console.log(`     Size       : ${kb(s.originalBytes)} → ${kb(s.cleanedBytes)} → ${kb(s.compressedBytes)} compressed`);
  console.log(`     Ratio      : ${(s.ratio * 100).toFixed(1)}% of cleaned (${pct(s.compressedBytes, s.originalBytes)} of raw)`);
}

// ── Main ──────────────────────────────────────────────────────────────────────

const args        = process.argv.slice(2);
const doWrite     = args.includes("--write");
const packFilter  = args.includes("--pack") ? args[args.indexOf("--pack") + 1] : null;
const PACK_DIR    = path.resolve(__dirname, "../artifacts/api-server/src/data/training-packs");
const CACHE_DIR   = path.join(PACK_DIR, ".cache");

if (doWrite && !fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

const packFiles = fs.readdirSync(PACK_DIR)
  .filter(f => f.endsWith(".jsonl") && (!packFilter || f.startsWith(packFilter)));

if (!packFiles.length) {
  console.error("No matching training packs found in", PACK_DIR);
  process.exit(1);
}

console.log("\n╔══════════════════════════════════════════════════════════════════╗");
console.log(  "║  GP Training Pack Optimizer — FAM-SCS GP-#2358 SCSO-CR           ║");
console.log(  "╚══════════════════════════════════════════════════════════════════╝\n");
console.log(`  DEDUP threshold  : ${DEDUP_THRESHOLD} Jaccard similarity`);
console.log(`  Boilerplate rules: ${BOILERPLATE_PATTERNS.length} patterns`);
console.log(`  Write mode       : ${doWrite ? "ON — files will be updated" : "OFF — dry run"}`);
console.log(`  Packs found      : ${packFiles.length}\n`);

const allStats: PackStats[] = [];

for (const file of packFiles) {
  const domain   = file.replace(".jsonl", "");
  const filePath = path.join(PACK_DIR, file);

  let result: ReturnType<typeof processPack>;
  try {
    result = processPack(domain, filePath);
  } catch (err) {
    console.error(`  [ERROR] ${domain}:`, err);
    continue;
  }

  const { stats, optimized } = result;
  allStats.push(stats);
  printPackReport(stats);

  if (doWrite) {
    const cleanedJsonl = optimized.map(r => JSON.stringify(r)).join("\n");
    fs.writeFileSync(filePath, cleanedJsonl + "\n", "utf8");

    const compressed = nc2Compress(cleanedJsonl);
    const manifest   = {
      domain,
      originalLines:   stats.originalLines,
      cleanedLines:    stats.afterCondense,
      originalBytes:   stats.originalBytes,
      cleanedBytes:    stats.cleanedBytes,
      compressedBytes: stats.compressedBytes,
      ratio:           stats.ratio,
      compressedAt:    new Date().toISOString(),
      algorithm:       "nc2-lz77-v2",
      manifestHash:    crypto.createHash("sha256").update(compressed).digest("hex"),
    };
    fs.writeFileSync(path.join(CACHE_DIR, `${domain}.nc2`),              compressed);
    fs.writeFileSync(path.join(CACHE_DIR, `${domain}.manifest.json`),    JSON.stringify(manifest, null, 2));
    console.log(`  ✓ Written: training-packs/${file} (${stats.afterCondense} rows)`);
    console.log(`  ✓ Cache  : training-packs/.cache/${domain}.nc2 (${stats.compressedBytes} bytes)`);
  }
  console.log();
}

// Summary
const totOrig  = allStats.reduce((s, x) => s + x.originalBytes,    0);
const totClean = allStats.reduce((s, x) => s + x.cleanedBytes,     0);
const totComp  = allStats.reduce((s, x) => s + x.compressedBytes,  0);
const totLines = allStats.reduce((s, x) => s + x.originalLines,    0);
const totKept  = allStats.reduce((s, x) => s + x.afterCondense,    0);
const totDups  = allStats.reduce((s, x) => s + x.dupGroups,        0);
const totBlrp  = allStats.reduce((s, x) => s + x.boilerplateBytes, 0);

console.log("╔══════════════════════════════════════════════════════════════════╗");
console.log(  "║  AGGREGATE SUMMARY                                               ║");
console.log(  "╚══════════════════════════════════════════════════════════════════╝");
console.log(`  Total rows (original) : ${totLines}`);
console.log(`  After dedup+condense  : ${totKept}  (removed ${totDups} near-duplicates)`);
console.log(`  Boilerplate stripped  : ${totBlrp.toLocaleString()} bytes`);
console.log(`  Size: original        : ${kb(totOrig)}`);
console.log(`  Size: cleaned         : ${kb(totClean)}  (${pct(totClean, totOrig)} of original)`);
console.log(`  Size: NC2 compressed  : ${kb(totComp)}  (${pct(totComp, totClean)} of cleaned)`);
console.log(`  Effective token gain  : ${tokenGain(totOrig, totComp)}x more compliance signal per byte`);
console.log();

if (!doWrite) {
  console.log("  ▶  Run with --write to apply optimizations and write compressed caches.\n");
}
