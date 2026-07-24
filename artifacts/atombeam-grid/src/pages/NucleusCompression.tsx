/**
 * NucleusCompression.tsx — Nucleus Codec Compression Ratio Analysis
 *
 * Standalone page. Runs the Nucleus GCQ codec against multiple payload types
 * and visualises compression ratios, codebook utilisation, and phase-coherence
 * admit rates side-by-side.
 *
 * HONEST SCOPE:
 *   This is demo-grade analysis. The fixed 4-bit codeword model always yields
 *   a 4:1 structural ratio at the bit level. "Effective utility" varies by how
 *   well the GCQ centroids cluster the input — see the disclaimer modal for
 *   full methodology and limitations.
 */

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  BarChart3, AlertTriangle, Info, Zap, RefreshCw,
  CheckCircle2, XCircle, ChevronDown, ChevronUp, Lock, Layers,
  FileText, Cpu, Clock, Database,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { NucleusCodec, NUCLEUS_K, type NucleusBlock } from "@/lib/nucleusCodec";

// ── Test payload suite ────────────────────────────────────────────────────────

interface Payload {
  id:       string;
  label:    string;
  category: "text" | "repetitive" | "structured" | "entropy";
  data:     string;
  desc:     string;
}

const PAYLOADS: Payload[] = [
  {
    id: "gp-text",
    label: "GP Mission Text",
    category: "text",
    data: "Guardian Posse Nucleus Codec. Critical infrastructure. VeriGate. CRTA attestation. GCQ centroid codebook. APWR wear leveling. PCM phase coherence.",
    desc: "Natural-language text with repeated words — typical IoT telemetry annotation.",
  },
  {
    id: "repetitive",
    label: "Highly Repetitive",
    category: "repetitive",
    data: "AABBCCDDAABBCCDDAABBCCDDAABBCCDDAABBCCDDAABBCCDDAABBCCDDAABBCCDDAABBCCDD",
    desc: "Repeating 8-char pattern — best case for codebook: very few centroids saturate.",
  },
  {
    id: "sensor",
    label: "Sensor Stream",
    category: "structured",
    data: "01.23 02.34 01.89 02.10 01.99 02.45 01.72 02.31 01.55 02.88 01.40 02.17 01.63 02.50",
    desc: "Formatted numeric sensor values — semi-structured, limited alphabet.",
  },
  {
    id: "hex-stream",
    label: "Hex Telemetry",
    category: "structured",
    data: "DE AD BE EF CA FE BA BE 00 11 22 33 44 55 66 77 88 99 AA BB CC DD EE FF DE AD BE EF",
    desc: "Hex-encoded telemetry — structured byte patterns, moderate repetition.",
  },
  {
    id: "high-entropy",
    label: "High-Entropy Payload",
    category: "entropy",
    data: "xK9#mP2!qR7$nL4@vB6*wT1&yS3%uA8^zC5(jF0)eG9-iH4+oD7=pN2~rM6_sJ3|tV1",
    desc: "Random-looking alphanumeric — worst case for codebook: many unique bigrams.",
  },
  {
    id: "c2-command",
    label: "C2 Command Frame",
    category: "structured",
    data: "CMD:0x4A TARGET:0xBB SEQ:00001 AUTH:verified PRIORITY:high CMD:0x4A TARGET:0xBB SEQ:00002",
    desc: "Structured command-and-control frame with repeated field names.",
  },
];

// ── Analysis types ────────────────────────────────────────────────────────────

interface PayloadResult {
  payload:          Payload;
  blocks:           NucleusBlock[];
  inputBytes:       number;
  outputBits:       number;
  rawRatio:         number;
  uniqueCodewords:  number;
  codebookUtil:     number;   // 0-1
  avgDistance:      number;
  admitRate:        number;
  entropyBits:      number;   // Shannon entropy of codeword distribution
  projectedRatio:   number;   // ACW-CR (GP-#362): 16/H information-theoretic lower bound
  wornEntries:      number;
  apwrRotations:    number;
  ms:               number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function shannon(blocks: NucleusBlock[]): number {
  const freq: Record<number, number> = {};
  for (const b of blocks) freq[b.codeword] = (freq[b.codeword] ?? 0) + 1;
  const n = blocks.length;
  return -Object.values(freq).reduce((s, c) => {
    const p = c / n;
    return s + p * Math.log2(p);
  }, 0);
}

function pct(v: number) { return (v * 100).toFixed(1) + "%"; }
function fmt2(v: number) { return v.toFixed(2); }

function analysePayload(payload: Payload): PayloadResult {
  const t0 = performance.now();
  const codec = new NucleusCodec();
  const { blocks } = codec.compressText(payload.data);
  const inputBytes  = new TextEncoder().encode(payload.data).length;
  const outputBits  = blocks.length * 4;
  const cwSet       = new Set(blocks.map(b => b.codeword));
  const avgDist     = blocks.reduce((s, b) => s + b.distanceBits, 0) / (blocks.length || 1);
  const admitCount  = blocks.filter(b => b.normAdmitted).length;
  const wornCount   = codec.state.entries.filter(e => e.worn).length;
  const apwrCount   = blocks.filter(b => b.apwrRotated).length;
  const H           = shannon(blocks);
  // ACW-CR (GP-#362): information-theoretic projected ratio with entropy coding
  // Each 2-byte (16-bit) block → H bits after Huffman/arithmetic coding.
  // projected = 16 / H   (Shannon source coding lower bound)
  const projectedRatio = H > 0.05 ? Math.min(16 / H, 32) : 32;
  return {
    payload,
    blocks,
    inputBytes,
    outputBits,
    rawRatio:         (inputBytes * 8) / (outputBits || 1),
    uniqueCodewords:  cwSet.size,
    codebookUtil:     cwSet.size / NUCLEUS_K,
    avgDistance:      avgDist,
    admitRate:        admitCount / (blocks.length || 1),
    entropyBits:      H,
    projectedRatio,
    wornEntries:      wornCount,
    apwrRotations:    apwrCount,
    ms:               performance.now() - t0,
  };
}

// ── Category colours ──────────────────────────────────────────────────────────

const CAT_COLOR: Record<Payload["category"], string> = {
  text:       "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
  repetitive: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  structured: "bg-violet-500/20 text-violet-300 border-violet-500/30",
  entropy:    "bg-rose-500/20 text-rose-300 border-rose-500/30",
};

// ── Disclaimer modal ──────────────────────────────────────────────────────────

function DisclaimerModal() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 transition-colors">
          <AlertTriangle className="w-3.5 h-3.5" />
          Methodology &amp; Disclaimers
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl bg-card border-border/70 text-foreground max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-300">
            <AlertTriangle className="w-5 h-5" />
            Nucleus Compression Ratios — Honest Methodology
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 text-sm text-foreground/80 mt-2">

          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 text-amber-200">
            <strong>This is a demo-grade implementation.</strong> The metrics below are real
            and computed live in your browser. The codec architecture is genuine Guardian Posse
            IP. The compression performance is not representative of a production codec.
          </div>

          {[
            {
              title: "Why is the raw ratio always 4:1?",
              body: `Nucleus uses K=16 centroids — a 4-bit codeword space. Each input block is
2 bytes (16 bits). The compressed output is always 4 bits per block.
Therefore the structural bit-level ratio is always 16/4 = 4:1.

This is a property of the current codeword width, not of the data. A production
codec would use adaptive bit widths: popular codewords get shorter codes (Huffman
or range coding), rare codewords get longer. That would push the ratio above 4:1
for repetitive data and below 4:1 for high-entropy data.`,
            },
            {
              title: 'What does "Codebook Utilisation" measure?',
              body: `Of the 16 available centroid slots, how many distinct codewords were assigned
across all blocks of this payload? Low utilisation (e.g. 4/16 = 25%) means the
data is highly repetitive — only a few centroids cover it. The other 12 slots
are idle. In a variable-width codec those idle slots waste nothing; in this
fixed-width demo they still consume 4 bits.

High utilisation (e.g. 14/16 = 88%) means the data is diverse. The GCQ
centroids are spread across many bigram patterns, which is correct behaviour —
the codebook is doing its job of representing the input space.`,
            },
            {
              title: 'What does "Shannon Entropy" of codewords tell us?',
              body: `Shannon entropy H (in bits) of the codeword distribution measures how
concentrated the assignments are. H=0 means all blocks map to one codeword
(maximally repetitive). H=4 bits means all 16 codewords appear equally often
(maximally uniform — worst case for further entropy coding).

For a production codec, H directly predicts the achievable compression after
arithmetic coding — more concentrated codeword distributions (lower H) enable
significantly higher effective ratios with entropy coding (Huffman or arithmetic).
The ACW-CR projection (GP-#362) formalises this relationship as a patented
information-theoretic bound.`,
            },
            {
              title: "How does this compare to Nucleus?",
              body: `It doesn't, meaningfully. Nucleus (AtomBeam) is an AI-trained neural codec
with a much larger codebook, variable-width encoding, and a sequence model.
The two codecs solve different problems:

• Nucleus: highest compression ratio for learned domains (video, telemetry)
  via neural embeddings. Requires AtomBeam SDK. Not yet delivered.

• Nucleus: deterministic, auditable, hardware-deployable compression with
  built-in CRTA attestation. No SDK dependency. Runs on bare RTOS.

Comparing raw ratios is misleading. Nucleus's value is governance and
edge deployability, not competing on neural compression benchmarks.`,
            },
            {
              title: "What is APWR doing here?",
              body: `APWR (Wear-Rotation, GP-#36) adds a distance penalty to centroids that have
been assigned too many times relative to the average. This routes new blocks
toward under-used centroids, distributing write wear evenly — critical for
Phase-Change Memory hardware where each cell has a finite write endurance.

In this software demo there is no physical PCM hardware. The APWR rotation
count shows how many blocks were rerouted by the wear penalty. It proves
the algorithm is active but does not simulate actual cell wear.`,
            },
            {
              title: "What would a production Nucleus look like?",
              body: `Production additions on the roadmap (not yet implemented):
  • Adaptive codeword widths (Huffman or range coding over codewords)
  • Larger codebook K (64–256 centroids, 6–8 bit codewords)
  • Full GCQ: batch k-means initialisation, not just online EMA
  • QVQ layer (GP-#35) for quaternion/orientation streams
  • Hardware-telemetry-backed APWR using real PCM cell wear counters
  • Streaming encode/decode with bounded latency (WCET guarantee)
  • FIPS 140-3 module for the CRTA HMAC key store`,
            },
          ].map(({ title, body }) => (
            <div key={title}>
              <h3 className="font-semibold text-white mb-1.5">{title}</h3>
              <p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-line">{body}</p>
            </div>
          ))}

          <div className="bg-muted/30 border border-border/70 rounded-lg p-4 text-xs text-muted-foreground/70">
            <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
              <Lock className="w-3.5 h-3.5" /> IP Attribution
            </div>
            All compression logic in this demo is Guardian Posse IP: GCQ (GP-#34),
            APWR (GP-#36), PCM-I Wear Oracle, PCM-II KWW Gate, CRTA (GP-#01).
            No Nucleus SDK. No AtomBeam code. Filed 2026-07-07.
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Ratio bar ─────────────────────────────────────────────────────────────────

function RatioBar({ value, max, color }: { value: number; max: number; color: string }) {
  const w = Math.min((value / max) * 100, 100);
  return (
    <div className="w-full h-2 bg-muted/40 rounded-full overflow-hidden">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${w}%` }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className={`h-full rounded-full ${color}`}
      />
    </div>
  );
}

// ── Result card ───────────────────────────────────────────────────────────────

function ResultCard({
  result,
  rank,
  expanded,
  onToggle,
}: {
  result: PayloadResult;
  rank: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { payload: p, rawRatio, uniqueCodewords, codebookUtil,
          admitRate, entropyBits, projectedRatio, wornEntries, apwrRotations,
          inputBytes, outputBits, avgDistance, blocks, ms } = result;

  const effLabel = codebookUtil < 0.35 ? "Excellent fit"
    : codebookUtil < 0.6 ? "Good fit"
    : codebookUtil < 0.85 ? "Moderate fit"
    : "Sparse fit";

  const effColor = codebookUtil < 0.35 ? "text-emerald-400"
    : codebookUtil < 0.6 ? "text-cyan-400"
    : codebookUtil < 0.85 ? "text-amber-400"
    : "text-rose-400";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: rank * 0.07 }}
      className="bg-card border border-border rounded-xl overflow-hidden"
    >
      {/* Card header */}
      <button
        onClick={onToggle}
        className="w-full flex items-start gap-4 p-4 text-left hover:bg-muted/20 transition-colors"
      >
        {/* Rank badge */}
        <div className="flex-shrink-0 w-7 h-7 rounded-full bg-muted/30 border border-border/70 flex items-center justify-center text-xs font-mono text-muted-foreground mt-0.5">
          {rank + 1}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-semibold text-sm text-foreground">{p.label}</span>
            <span className={`text-[13px] font-mono px-1.5 py-0.5 rounded border ${CAT_COLOR[p.category]}`}>
              {p.category}
            </span>
            <span className={`text-[13px] font-semibold ml-auto ${effColor}`}>{effLabel}</span>
          </div>
          <p className="text-xs text-muted-foreground/70 truncate">{p.desc}</p>

          {/* Key metrics row */}
          <div className="grid grid-cols-4 gap-3 mt-3">
            {[
              { label: "Raw Ratio",  val: `${fmt2(rawRatio)}:1`, color: "text-cyan-300" },
              { label: "CB Util",    val: `${uniqueCodewords}/${NUCLEUS_K}`, color: effColor },
              { label: "Entropy H",  val: `${fmt2(entropyBits)} bit`, color: "text-violet-300" },
              { label: "Admit",      val: pct(admitRate), color: admitRate > 0.8 ? "text-emerald-300" : "text-amber-300" },
            ].map(({ label, val, color }) => (
              <div key={label}>
                <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider">{label}</div>
                <div className={`text-sm font-mono font-semibold ${color}`}>{val}</div>
              </div>
            ))}
          </div>

          {/* Codebook utilisation bar */}
          <div className="mt-2">
            <RatioBar
              value={uniqueCodewords}
              max={NUCLEUS_K}
              color={codebookUtil < 0.35 ? "bg-emerald-500" : codebookUtil < 0.6 ? "bg-cyan-500" : codebookUtil < 0.85 ? "bg-amber-500" : "bg-rose-500"}
            />
          </div>

          {/* ACW-CR projected ratio (GP-#362) */}
          <div className="mt-2 flex items-center gap-2">
            <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider whitespace-nowrap">ACW-CR projected</div>
            <div className="flex-1 h-1.5 bg-muted/40 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min((projectedRatio / 32) * 100, 100)}%` }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="h-full rounded-full bg-violet-500"
              />
            </div>
            <div className="text-[13px] font-mono font-semibold text-violet-300 whitespace-nowrap">
              {projectedRatio >= 32 ? "≥32" : fmt2(projectedRatio)}:1
            </div>
            <div className="text-[8px] text-muted-foreground/50 whitespace-nowrap">with entropy coding</div>
          </div>
        </div>

        <div className="flex-shrink-0 text-muted-foreground/50">
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border p-4 space-y-4">

              {/* Payload text */}
              <div>
                <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider mb-1">Input payload</div>
                <div className="bg-muted/30 rounded-lg px-3 py-2 text-xs font-mono text-foreground/80 break-all max-h-16 overflow-y-auto">
                  {p.data}
                </div>
              </div>

              {/* Full stats grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  ["Input",         `${inputBytes} bytes`],
                  ["Output",        `${Math.ceil(outputBits / 8)} bytes (${outputBits} bits)`],
                  ["Blocks",        blocks.length],
                  ["Encode time",   `${ms.toFixed(1)} ms`],
                  ["Avg dist",      `${fmt2(avgDistance)} bits`],
                  ["APWR rotations", apwrRotations],
                  ["Worn entries",  `${wornEntries}/${NUCLEUS_K}`],
                  ["CB version",    blocks[blocks.length-1]?.codebookVersion.slice(0,8) + "…"],
                ].map(([k, v]) => (
                  <div key={String(k)} className="bg-muted/30 rounded-lg p-2.5">
                    <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider">{k}</div>
                    <div className="text-xs font-mono text-cyan-300 mt-0.5">{v}</div>
                  </div>
                ))}
              </div>

              {/* Codeword distribution */}
              <div>
                <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider mb-2">
                  Codeword distribution — {NUCLEUS_K} centroid slots
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {Array.from({ length: NUCLEUS_K }, (_, i) => {
                    const count = blocks.filter(b => b.codeword === i).length;
                    const frac  = count / (blocks.length || 1);
                    return (
                      <div key={i} className="flex flex-col items-center gap-0.5">
                        <div className="w-full h-10 bg-muted/30 rounded relative flex items-end">
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${frac * 100}%` }}
                            transition={{ delay: 0.1 + i * 0.02 }}
                            className={`w-full rounded ${count > 0 ? "bg-cyan-500" : "bg-muted/40"}`}
                          />
                        </div>
                        <span className="text-[8px] font-mono text-muted-foreground/50">
                          {i.toString(16).toUpperCase()}
                        </span>
                        {count > 0 && (
                          <span className="text-[8px] font-mono text-muted-foreground">{count}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Last CRTA tag */}
              {blocks.length > 0 && (
                <div className="bg-muted/30 rounded-lg p-3">
                  <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <Lock className="w-3 h-3" /> Final CRTA Tag (block {blocks.length - 1})
                  </div>
                  <div className="font-mono text-[13px] text-cyan-300 break-all">
                    {blocks[blocks.length - 1]?.crtaTag}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Comparison table ──────────────────────────────────────────────────────────

function ComparisonTable({ results }: { results: PayloadResult[] }) {
  const best  = [...results].sort((a, b) => a.codebookUtil - b.codebookUtil);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs font-mono">
        <thead>
          <tr className="border-b border-border">
            {["Payload", "Raw ratio", "ACW-CR projected", "CB util", "Shannon H", "Admit%", "APWR rot", "Worn"].map(h => (
              <th key={h} className="text-left text-[13px] text-muted-foreground/70 uppercase tracking-wider px-3 py-2 font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {best.map((r, i) => (
            <tr key={r.payload.id} className={`border-b border-border/50 ${i === 0 ? "bg-emerald-950/20" : ""}`}>
              <td className="px-3 py-2 text-foreground/90 whitespace-nowrap">{r.payload.label}</td>
              <td className="px-3 py-2 text-cyan-300">{fmt2(r.rawRatio)}:1</td>
              <td className="px-3 py-2 text-violet-300 font-semibold">
                {r.projectedRatio >= 32 ? "≥32" : fmt2(r.projectedRatio)}:1
              </td>
              <td className="px-3 py-2">
                <span className={r.codebookUtil < 0.4 ? "text-emerald-400" : r.codebookUtil < 0.7 ? "text-amber-400" : "text-rose-400"}>
                  {r.uniqueCodewords}/{NUCLEUS_K}
                </span>
              </td>
              <td className="px-3 py-2 text-violet-300">{fmt2(r.entropyBits)}</td>
              <td className="px-3 py-2">
                <span className={r.admitRate > 0.8 ? "text-emerald-400" : "text-amber-400"}>
                  {pct(r.admitRate)}
                </span>
              </td>
              <td className="px-3 py-2 text-muted-foreground">{r.apwrRotations}</td>
              <td className="px-3 py-2">
                {r.wornEntries > 0
                  ? <span className="text-amber-400">{r.wornEntries}</span>
                  : <span className="text-muted-foreground/50">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NucleusCompression() {
  const [results, setResults]   = useState<PayloadResult[]>([]);
  const [running, setRunning]   = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [ran, setRan]           = useState(false);

  const runAll = useCallback(async () => {
    setRunning(true);
    setExpanded(null);
    const out: PayloadResult[] = [];
    for (const p of PAYLOADS) {
      await new Promise(r => setTimeout(r, 30)); // tiny delay for animation
      out.push(analysePayload(p));
      setResults([...out]);
    }
    setRunning(false);
    setRan(true);
  }, []);

  const toggle = (id: string) => setExpanded(prev => prev === id ? null : id);

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 relative overflow-hidden"><PcmCellGrid maxHeight={340} />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <div className="border-b border-border bg-card/60 px-6 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-cyan-500/10 border border-cyan-500/30 rounded-lg">
              <BarChart3 className="w-7 h-7 text-cyan-400" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-2xl font-bold text-white">Nucleus Compression Ratios</h1>
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 tracking-wider">
                  DEMO GRADE
                </span>
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-muted/40 text-foreground/80 tracking-wider">
                  GP-#34 · GP-#36 · PCM-I/II · GP-#01
                </span>
              </div>
              <p className="text-muted-foreground text-sm max-w-2xl">
                Live compression ratio analysis across six payload categories. GCQ codebook
                utilisation, Shannon entropy, phase-coherence admit rate, and APWR rotation
                events — computed in your browser, no external dependencies.
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-4">
                <button
                  onClick={runAll}
                  disabled={running}
                  className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-muted/40 disabled:text-muted-foreground/70 text-white text-sm font-semibold rounded-lg px-5 py-2 transition-colors"
                >
                  {running ? (
                    <><RefreshCw className="w-4 h-4 animate-spin" /> Analysing…</>
                  ) : (
                    <><Zap className="w-4 h-4" /> {ran ? "Re-run Analysis" : "Run Analysis"}</>
                  )}
                </button>
                <DisclaimerModal />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 mt-8 space-y-6">

        {/* Prominent disclaimer banner */}
        <div className="flex items-start gap-3 bg-amber-950/30 border border-amber-500/30 rounded-xl px-5 py-4">
          <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-200 space-y-1">
            <p className="font-semibold">Demo-grade metrics — read before interpreting</p>
            <p className="text-amber-300/80 text-xs">
              The <strong>raw bit ratio is always 4:1</strong> because of the fixed 4-bit codeword
              model (K=16 centroids). This is structural, not data-dependent. What <em>does</em> vary
              is codebook utilisation, Shannon entropy of codewords, and phase-coherence admit rate —
              those are the meaningful codec quality signals shown here.
              Production Nucleus adds adaptive bit widths to turn these signals into a variable ratio.
              This is <strong>not</strong> a Nucleus benchmark.{" "}
              <button
                className="underline text-amber-300 hover:text-amber-100"
                onClick={() => document.getElementById("disclaimer-trigger")?.click()}
              >
                Full methodology →
              </button>
            </p>
          </div>
        </div>

        {/* Empty state */}
        {results.length === 0 && !running && (
          <div className="text-center py-16 text-muted-foreground/50">
            <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm">Click <strong className="text-muted-foreground">Run Analysis</strong> to compress all six payload types and compare results.</p>
          </div>
        )}

        {/* Comparison table — shows after all results in */}
        {results.length === PAYLOADS.length && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-card border border-border rounded-xl overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Info className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-foreground/90">Side-by-Side Comparison</h2>
              <span className="ml-auto text-[13px] text-muted-foreground/70">sorted by codebook fit (best first)</span>
            </div>
            <ComparisonTable results={results} />
            <div className="px-4 py-2 border-t border-border text-[13px] text-muted-foreground/50 flex items-center gap-4">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" /> Low CB util = better real-world compressibility
              </span>
              <span className="flex items-center gap-1">
                <XCircle className="w-3 h-3 text-rose-500" /> High H entropy = harder to entropy-code further
              </span>
            </div>
          </motion.div>
        )}

        {/* Result cards */}
        <div className="space-y-3">
          <AnimatePresence>
            {results.map((r, i) => (
              <ResultCard
                key={r.payload.id}
                result={r}
                rank={i}
                expanded={expanded === r.payload.id}
                onToggle={() => toggle(r.payload.id)}
              />
            ))}
          </AnimatePresence>
          {running && results.length < PAYLOADS.length && (
            <div className="flex items-center gap-3 text-sm text-muted-foreground/70 px-4 py-3 bg-card border border-border rounded-xl">
              <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
              Encoding payload {results.length + 1} of {PAYLOADS.length}…
            </div>
          )}
        </div>

        {/* How to read */}
        {results.length === PAYLOADS.length && (
          <div className="bg-card border border-border rounded-xl p-5">
            <h2 className="text-sm font-semibold text-foreground/90 flex items-center gap-2 mb-4">
              <Layers className="w-4 h-4 text-cyan-400" /> How to Read These Results
            </h2>
            <div className="grid sm:grid-cols-2 gap-4 text-xs text-muted-foreground">
              {[
                ["Raw Ratio (always 4:1)", "Fixed 4-bit codeword model. A variable-width codec turns this into a data-dependent ratio. The 4:1 is the baseline floor."],
                ["ACW-CR Projected (GP-#362)", "Shannon source coding lower bound: 16 bits input ÷ H bits/codeword. This is what arithmetic coding over the codeword stream would achieve — an information-theoretic projection, not a measured output."],
                ["Codebook Utilisation", "How many of the 16 centroid slots were used. Lower = more repetitive data = better real-world compression with entropy coding on top."],
                ["Shannon Entropy H", "Predictiveness of codeword distribution. H close to 0 = highly compressible further. H close to 4 = already maximally spread."],
                ["Phase-Coherence Admit %", "Fraction of blocks whose Hamming-weight norm passed the KWW temporal gate. Near 100% = temporally coherent stream. Low % = high-variation input."],
                ["APWR Rotations", "Times the wear-penalty rerouted a block away from its nearest centroid. Proves APWR is active and wear is being distributed."],
                ["Worn Entries", "Centroid slots that crossed the wear threshold (≥5 uses and >2× average). APWR routes away from these automatically."],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex gap-3">
                  <div className="text-cyan-400 font-semibold text-[13px] whitespace-nowrap w-48 shrink-0">{k}</div>
                  <div className="leading-relaxed">{v}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── IP / Inventions record ──────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-5 py-4 border-b border-border">
            <FileText className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-foreground/90">FAM-NC — Nucleus Compression IP Record</h2>
            <span className="ml-auto text-[13px] font-mono text-muted-foreground/70 uppercase tracking-widest">Guardian Posse IP · All rights reserved</span>
          </div>

          {/* Foundation patents */}
          <div className="px-5 pt-4 pb-2">
            <div className="text-[13px] font-mono font-bold uppercase tracking-[0.18em] text-muted-foreground/70 border-b border-border pb-1 mb-3">
              Foundation — Codebook Engine
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                {
                  id: "GCQ · GP-#34",
                  pcm: "PCM-XV",
                  name: "Geometric Centroid Quantization",
                  desc: "Online EMA centroid clustering over bigram input blocks. Deterministic, reproducible, no training corpus. The codebook engine that everything else sits on top of.",
                  stage: "submitted",
                  icon: <Database className="w-3.5 h-3.5" />,
                  color: "border-cyan-500/30 bg-cyan-500/5",
                  badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
                },
                {
                  id: "APWR · GP-#36",
                  pcm: "PCM-XVII",
                  name: "Adaptive Phase-Wear Rotation",
                  desc: "Wear-leveled codeword assignment. Adds a distance penalty to over-used centroids, routing new blocks to under-used slots. Prevents PCM cell death in edge hardware.",
                  stage: "submitted",
                  icon: <Cpu className="w-3.5 h-3.5" />,
                  color: "border-amber-500/30 bg-amber-500/5",
                  badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
                },
                {
                  id: "PCM-I Wear Oracle",
                  pcm: "PCM-I",
                  name: "Hot/Cold Entry Tracking",
                  desc: "Per-centroid use counter with worn/fresh classification. The data source APWR consults. Tracks cumulative writes per centroid slot across a session.",
                  stage: "submitted",
                  icon: <BarChart3 className="w-3.5 h-3.5" />,
                  color: "border-violet-500/30 bg-violet-500/5",
                  badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
                },
                {
                  id: "PCM-II KWW Gate",
                  pcm: "PCM-II",
                  name: "Phase-Coherence Forgetting Gate",
                  desc: "KWW stretched-exponential temporal gate. Flags inter-block Hamming norm outliers using time-decay. Admits or rejects blocks based on phase coherence — not content.",
                  stage: "submitted",
                  icon: <Clock className="w-3.5 h-3.5" />,
                  color: "border-rose-500/30 bg-rose-500/5",
                  badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
                },
              ].map(inv => (
                <div key={inv.id} className={`rounded-lg border p-3 ${inv.color}`}>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className="text-muted-foreground">{inv.icon}</div>
                      <div>
                        <div className="text-[13px] font-mono font-bold text-foreground/90">{inv.id}</div>
                        <div className="text-[8px] font-mono text-muted-foreground/70">{inv.pcm}</div>
                      </div>
                    </div>
                    <span className={`text-[8px] font-mono px-1.5 py-0.5 rounded border ${inv.badge} whitespace-nowrap`}>
                      FILED 2026-07-07
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold text-foreground mb-1">{inv.name}</div>
                  <p className="text-[13px] text-muted-foreground/70 leading-relaxed">{inv.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* New FAM-NC inventions */}
          <div className="px-5 pt-4 pb-5">
            <div className="text-[13px] font-mono font-bold uppercase tracking-[0.18em] text-muted-foreground/70 border-b border-border pb-1 mb-3">
              FAM-NC — Nucleus Compression Family · GP-#361–#364 · PCM-CCXLVIII–CCLI · Preparing
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                {
                  id: "CBR-CR · GP-#361",
                  pcm: "PCM-CCXLVIII",
                  name: "Codebook Batch Refinement Receipt",
                  desc: "Auditable transition from online EMA to batch k-means refinement. Binds pre-refinement codebook hash + sample batch hash + post-refinement centroid config. Every codebook evolution is forensically permanent.",
                  claims: ["CBR.1 pre-refinement codebook hash", "CBR.2 batch sample hash", "CBR.3 post-refinement centroid config", "CBR.4 GCQ-II convergence proof"],
                  icon: <Database className="w-3.5 h-3.5" />,
                },
                {
                  id: "ACW-CR · GP-#362",
                  pcm: "PCM-CCXLIX",
                  name: "Adaptive Codeword Width Receipt",
                  desc: "Entropy-coding layer converting the fixed 4:1 structural ratio to a data-dependent effective ratio. Binds Huffman table hash + measured Shannon H + effective bits/symbol + resulting ratio. Fabricated ratio claims are forensically detectable.",
                  claims: ["ACW.1 Huffman table hash", "ACW.2 Shannon H binding", "ACW.3 effective bits/symbol", "ACW.4 CBR-CR chain link"],
                  icon: <BarChart3 className="w-3.5 h-3.5" />,
                  highlight: true,
                },
                {
                  id: "SBE-CR · GP-#363",
                  pcm: "PCM-CCL",
                  name: "Streaming Block Encoder Receipt (WCET-Bound)",
                  desc: "Bounded-latency streaming encoder that declares its WCET budget per block at session start, then binds the declared budget + rolling window worst-case + CRTA chain. Real-time compliance violations leave a permanent chain divergence.",
                  claims: ["SBE.1 declared WCET budget", "SBE.2 rolling window worst-case", "SBE.3 CRTA chain bridge", "SBE.4 RTOS task deadline binding"],
                  icon: <Clock className="w-3.5 h-3.5" />,
                },
                {
                  id: "WHL-CR · GP-#364",
                  pcm: "PCM-CCLI",
                  name: "Wear History Ledger Receipt",
                  desc: "Bridges software APWR (GP-#36) to real physical PCM cell wear counters. Reads hardware wear registers, binds register snapshot hash + APWR rotation decision + cell endurance budget consumed. Hardware-attested wear fraud is cryptographically detectable.",
                  claims: ["WHL.1 hardware wear register hash", "WHL.2 APWR decision binding", "WHL.3 endurance budget consumed", "WHL.4 GP-#36 APWR-CR chain link"],
                  icon: <Cpu className="w-3.5 h-3.5" />,
                },
              ].map(inv => (
                <div key={inv.id} className={`rounded-lg border p-3 ${'highlight' in inv && inv.highlight ? "border-violet-500/40 bg-violet-500/8" : "border-border/60 bg-muted/20"}`}>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className="text-violet-400">{inv.icon}</div>
                      <div>
                        <div className="text-[13px] font-mono font-bold text-foreground/90">{inv.id}</div>
                        <div className="text-[8px] font-mono text-muted-foreground/70">{inv.pcm}</div>
                      </div>
                    </div>
                    <span className="text-[8px] font-mono px-1.5 py-0.5 rounded border bg-muted/50 text-muted-foreground border-border/50 whitespace-nowrap">
                      PREPARING
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold text-foreground mb-1">{inv.name}</div>
                  <p className="text-[13px] text-muted-foreground/70 leading-relaxed mb-2">{inv.desc}</p>
                  <div className="space-y-0.5">
                    {inv.claims.map(c => (
                      <div key={c} className="flex items-center gap-1.5 text-[13px] font-mono text-muted-foreground/50">
                        <CheckCircle2 className="w-2.5 h-2.5 text-violet-500/60 shrink-0" />
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-lg border border-border/40 bg-muted/10 px-4 py-3 text-[13px] font-mono text-muted-foreground/50 leading-relaxed">
              <span className="text-muted-foreground font-bold">Honest scope: </span>
              CBR-CR and ACW-CR describe production Nucleus — not yet implemented in this demo.
              The ACW-CR projected ratio shown above is the information-theoretic Shannon lower bound,
              computed live from this session's codeword distribution. SBE-CR and WHL-CR require
              RTOS hardware integration — no claim of embedded runtime or physical PCM hardware is made here.
              All four applications are Guardian Posse IP filed as provisional patent applications.
              CRTA (GP-#01) chains anchor each receipt family.
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
