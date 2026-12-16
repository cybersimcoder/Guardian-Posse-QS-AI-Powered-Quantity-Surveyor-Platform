/**
 * NucleusCodec.tsx — Guardian Posse's Own Adaptive Compression Codec
 *
 * Live interactive demo running the full Nucleus codec stack:
 *   GCQ  (GP-#34) — Geometric Centroid Quantization
 *   APWR (GP-#36) — Write-Rotation Wear Leveling
 *   PCM-I         — Wear Oracle
 *   PCM-II (KWW)  — Phase-Coherence Temporal Gate
 *   CRTA (GP-#01) — Keyed Round-Trip Attestation
 *
 * No Nucleus SDK. No AI. Pure deterministic codec, runs in the browser.
 */

import { useState, useCallback, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Cpu, ShieldCheck, Zap, RefreshCw, GitBranch, BarChart3,
  AlertTriangle, CheckCircle2, ChevronRight, Lock, Copy,
  FileText, Activity, Layers,
} from "lucide-react";
import {
  NucleusCodec,
  NUCLEUS_K,
  NUCLEUS_CODEBOOK_ID,
  type NucleusBlock,
  type NucleusEntry,
} from "@/lib/nucleusCodec";
import {
  runIntegratedNucleusPipeline,
  type CapabilityStatus,
  type IntegratedNucleusReceipt,
} from "@/lib/integratedNucleusPipeline";

// ── Helpers ───────────────────────────────────────────────────────────────────

const SAMPLES = [
  "Guardian Posse Nucleus Codec — built on GCQ, APWR, and CRTA.",
  "Critical infrastructure telemetry compressed at the edge.",
  "00101101 10011010 01110110 11001001",
  "AABBCCDDAABBCCDDAABBCCDDAABBCCDD",
];

function pct(n: number, d: number) {
  if (!d) return "0%";
  return ((n / d) * 100).toFixed(1) + "%";
}

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold tracking-wider ${color}`}>
      {label}
    </span>
  );
}

const STATUS_COLOR: Record<CapabilityStatus, string> = {
  LIVE: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30",
  ADVISORY: "bg-amber-500/20 text-amber-300 border border-amber-500/30",
  UNAVAILABLE: "bg-slate-500/20 text-slate-300 border border-slate-500/30",
};

function WearBar({ uses, worn }: { uses: number; worn: boolean }) {
  const capped = Math.min(uses, 20);
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-16 h-1.5 bg-muted/40 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${worn ? "bg-amber-400" : "bg-cyan-500"}`}
          style={{ width: pct(capped, 20) }}
        />
      </div>
      <span className={`text-[13px] font-mono ${worn ? "text-amber-400" : "text-muted-foreground"}`}>
        {uses}{worn ? " ⚡" : ""}
      </span>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NucleusCodecPage() {
  const codecRef = useRef(new NucleusCodec());
  const [inputText, setInputText] = useState(SAMPLES[0]!);
  const [compressedHex, setCompressedHex] = useState("");
  const [blocks, setBlocks] = useState<NucleusBlock[]>([]);
  const [entries, setEntries] = useState<NucleusEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<NucleusBlock | null>(null);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [integratedReceipt, setIntegratedReceipt] = useState<IntegratedNucleusReceipt | null>(null);
  const [integratedError, setIntegratedError] = useState("");

  const run = useCallback(async () => {
    if (!inputText.trim()) return;
    setRunning(true);
    setBlocks([]);
    setCompressedHex("");
    setSelectedBlock(null);

    const codec = codecRef.current;
    codec.reset();

    // Stream blocks with a small delay for animation
    const bytes = Array.from(new TextEncoder().encode(inputText));
    if (bytes.length % 2 !== 0) bytes.push(0);

    const newBlocks: NucleusBlock[] = [];
    for (let i = 0; i < bytes.length; i += 2) {
      const chunk = bytes.slice(i, i + 2);
      const block = codec.encode(chunk);
      newBlocks.push(block);
      // Update state incrementally for live feel
      setBlocks([...newBlocks]);
      setEntries(codec.state.entries.map(e => ({ ...e, centroid: [...e.centroid] })));
      await new Promise(r => setTimeout(r, 18));
    }

    // Pack codewords
    const nibbles = newBlocks.map(b => b.codeword);
    const packed: string[] = [];
    for (let i = 0; i < nibbles.length; i += 2) {
      const hi = nibbles[i] ?? 0;
      const lo = nibbles[i + 1] ?? 0;
      packed.push(((hi << 4) | lo).toString(16).padStart(2, "0"));
    }
    setCompressedHex(packed.join(""));
    setRunning(false);
  }, [inputText]);

  const reset = useCallback(() => {
    codecRef.current.reset();
    setBlocks([]);
    setCompressedHex("");
    setSelectedBlock(null);
    setEntries([]);
    setIntegratedReceipt(null);
    setIntegratedError("");
  }, []);

  const runIntegrated = useCallback(() => {
    try {
      setIntegratedError("");
      setIntegratedReceipt(runIntegratedNucleusPipeline(inputText));
    } catch (error) {
      setIntegratedReceipt(null);
      setIntegratedError(error instanceof Error ? error.message : "Integrated run failed.");
    }
  }, [inputText]);

  const copyOutput = () => {
    navigator.clipboard.writeText(compressedHex);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const codec = codecRef.current;
  const ratio  = blocks.length > 0 ? (blocks.length * 2 * 8) / (blocks.length * 4) : 0;
  const admitRate = blocks.length > 0
    ? blocks.filter(b => b.normAdmitted).length / blocks.length
    : 0;
  const apwrRotations = blocks.filter(b => b.apwrRotated).length;
  const wornCount = entries.filter(e => e.worn).length;

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 relative overflow-hidden"><PcmCellGrid maxHeight={340} />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <div className="border-b border-border bg-card/60 px-6 py-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-cyan-500/10 border border-cyan-500/30 rounded-lg">
              <Layers className="w-7 h-7 text-cyan-400" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  Nucleus Codec
                </h1>
                <Badge label="GUARDIAN POSSE IP" color="bg-cyan-500/20 text-cyan-300 border border-cyan-500/30" />
                <Badge label="GP-#01 · GP-#34 · GP-#36" color="bg-muted/40 text-foreground/80" />
              </div>
              <p className="text-muted-foreground text-sm max-w-2xl">
                Guardian Posse's own adaptive compression codec. Built entirely from our own
                inventions — no Nucleus SDK dependency. GCQ centroid codebook · APWR wear
                leveling · KWW temporal gate · CRTA keyed attestation on every block.
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                <Badge label="GCQ GP-#34" color="bg-violet-500/20 text-violet-300" />
                <Badge label="APWR GP-#36" color="bg-emerald-500/20 text-emerald-300" />
                <Badge label="PCM-I Wear Oracle" color="bg-amber-500/20 text-amber-300" />
                <Badge label="PCM-II KWW Gate" color="bg-blue-500/20 text-blue-300" />
                <Badge label="CRTA GP-#01" color="bg-rose-500/20 text-rose-300" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <section className="max-w-6xl mx-auto px-6 mt-8" aria-labelledby="integrated-proof-title">
        <div className="bg-card border border-cyan-500/30 rounded-xl p-5">
          <div className="flex flex-col md:flex-row md:items-start gap-4 justify-between">
            <div>
              <div className="flex flex-wrap gap-2 items-center">
                <h2 id="integrated-proof-title" className="text-lg font-bold text-white">
                  Governed Adaptive Telemetry — Integrated 34–40 Proof
                </h2>
                <Badge label="ENGINEERING DEMO" color="bg-cyan-500/20 text-cyan-300 border border-cyan-500/30" />
              </div>
              <p className="text-sm text-muted-foreground mt-2 max-w-3xl">
                Runs the current fixture through the actual browser-safe QVQ, GCQ, APWR,
                Rotor CRTA, temporal residual, perceptual-quality, and rate-quality modules.
                Every stage reports its evidence boundary instead of converting simulator output
                into a hardware or legal conclusion.
              </p>
            </div>
            <button
              onClick={runIntegrated}
              disabled={!inputText.trim()}
              className="shrink-0 inline-flex items-center justify-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:bg-muted/40 disabled:text-muted-foreground text-white text-sm font-semibold rounded-lg px-4 py-2 transition-colors"
            >
              <GitBranch className="w-4 h-4" /> Run Integrated Proof
            </button>
          </div>

          {integratedError && (
            <div role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              {integratedError}
            </div>
          )}

          {integratedReceipt && (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[13px] font-mono">
                {[
                  ["Run", integratedReceipt.runId],
                  ["Codebook", integratedReceipt.codebookVersion.slice(0, 16)],
                  ["Input bytes", integratedReceipt.originalBytes],
                  ["Padded bytes", integratedReceipt.paddedBytes],
                  ["Input SHA-256", integratedReceipt.fixtureHash],
                  ["Padded SHA-256", integratedReceipt.paddedFixtureHash],
                  ["Reconstruction", integratedReceipt.reconstruction.byteIdentical ? "BYTE-IDENTICAL" : "MEASURED-LOSSY"],
                  ["Stage chain", integratedReceipt.chainContinuity ? "INTACT" : "REJECTED"],
                  ["Admission", integratedReceipt.admitted ? "ADMITTED" : "CAVEATED"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-muted/30 p-2.5">
                    <div className="uppercase tracking-wider text-muted-foreground/70">{label}</div>
                    <div className="mt-1 text-cyan-300 break-all">{value}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {integratedReceipt.stages.map(stage => (
                  <div key={stage.id} className="rounded-lg border border-border bg-muted/20 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-cyan-300">{stage.id}</span>
                      <span className="text-[13px] text-muted-foreground">{stage.invention}</span>
                      <Badge label={stage.status} color={STATUS_COLOR[stage.status]} />
                      <span className="ml-auto text-[13px] font-mono text-foreground/80">{stage.verdict}</span>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                      {Object.entries(stage.committedFields).map(([key, value]) => (
                        <div key={key} className="contents">
                          <dt className="text-muted-foreground/70">{key}</dt>
                          <dd className="font-mono text-foreground/80 break-all text-right">{String(value)}</dd>
                        </div>
                      ))}
                      <div className="contents">
                        <dt className="text-muted-foreground/70">previousStageTag</dt>
                        <dd className="font-mono text-foreground/80 break-all text-right">{stage.previousStageTag.slice(0, 16)}…</dd>
                      </div>
                      <div className="contents">
                        <dt className="text-muted-foreground/70">stageTag</dt>
                        <dd className="font-mono text-foreground/80 break-all text-right">{stage.stageTag.slice(0, 16)}…</dd>
                      </div>
                    </dl>
                    <p className="mt-3 border-t border-border/60 pt-2 text-[13px] leading-relaxed text-muted-foreground">
                      {stage.boundary}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg bg-muted/30 p-3 text-[13px] font-mono">
                <div className="text-muted-foreground/70 uppercase tracking-wider">Final governed receipt tag</div>
                <div className="mt-1 text-violet-300 break-all">{integratedReceipt.finalTag}</div>
                <div className="mt-2 text-amber-300 font-sans">{integratedReceipt.legalBoundary}</div>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-6 mt-8 grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* ── Left column: Input + Stats ────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-5">

          {/* Input */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-foreground/90 flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" /> Input Payload
              </h2>
              <div className="flex gap-1">
                {SAMPLES.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => { setInputText(s); setSampleIdx(i); }}
                    className={`text-[13px] px-2 py-0.5 rounded font-mono transition-colors ${
                      sampleIdx === i
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                        : "bg-muted/30 text-muted-foreground/70 hover:text-foreground/80"
                    }`}
                  >
                    S{i + 1}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              rows={4}
              className="w-full bg-muted/30 text-foreground text-sm font-mono border border-border/70 rounded-lg px-3 py-2 resize-none focus:outline-none focus:border-cyan-500/50"
              placeholder="Paste any text to compress…"
            />
            <div className="flex gap-2 mt-3">
              <button
                onClick={run}
                disabled={running || !inputText.trim()}
                className="flex-1 flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-muted/40 disabled:text-muted-foreground/70 text-white text-sm font-semibold rounded-lg px-4 py-2 transition-colors"
              >
                {running ? (
                  <><RefreshCw className="w-4 h-4 animate-spin" /> Encoding…</>
                ) : (
                  <><Zap className="w-4 h-4" /> Compress</>
                )}
              </button>
              <button
                onClick={reset}
                className="px-3 py-2 bg-muted/30 hover:bg-muted/40 rounded-lg text-muted-foreground hover:text-foreground/90 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Output */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-foreground/90 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" /> Compressed Output
              </h2>
              {compressedHex && (
                <button
                  onClick={copyOutput}
                  className="flex items-center gap-1 text-[13px] text-muted-foreground hover:text-cyan-400 transition-colors"
                >
                  <Copy className="w-3 h-3" /> {copied ? "Copied!" : "Copy"}
                </button>
              )}
            </div>
            {compressedHex ? (
              <div className="bg-muted/30 rounded-lg p-3 font-mono text-xs text-cyan-300 break-all leading-5">
                {compressedHex}
              </div>
            ) : (
              <div className="text-muted-foreground/50 text-sm text-center py-4">
                Run compression to see output
              </div>
            )}
            {blocks.length > 0 && (
              <div className="mt-3 text-[13px] text-muted-foreground/70 font-mono">
                {blocks.length * 2} bytes in → {Math.ceil(blocks.length / 2)} bytes out
                <span className="text-cyan-400 ml-2">{ratio.toFixed(2)}× ratio</span>
                <span className="text-muted-foreground/70 ml-2">(4-bit codewords)</span>
              </div>
            )}
          </div>

          {/* Stats */}
          {blocks.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-4">
              <h2 className="text-sm font-semibold text-foreground/90 flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-cyan-400" /> Session Stats
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Blocks", val: blocks.length },
                  { label: "Compression", val: `${ratio.toFixed(2)}×` },
                  { label: "Norm Admit", val: pct(blocks.filter(b => b.normAdmitted).length, blocks.length) },
                  { label: "APWR Rotations", val: apwrRotations },
                  { label: "Worn Entries", val: `${wornCount} / ${NUCLEUS_K}` },
                  { label: "Codebook ID", val: NUCLEUS_CODEBOOK_ID.replace("nucleus-", "") },
                ].map(({ label, val }) => (
                  <div key={label} className="bg-muted/30 rounded-lg p-2.5">
                    <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider">{label}</div>
                    <div className="text-sm font-mono text-cyan-300 mt-0.5">{val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Honest scope */}
          <div className="bg-card/60 border border-amber-500/20 rounded-xl p-4 text-xs text-muted-foreground/70 space-y-1">
            <div className="text-amber-400 font-semibold text-[13px] uppercase tracking-wider mb-2">
              Honest Scope
            </div>
            <p>Nucleus is Guardian Posse's own codec and does not relabel third-party codec IP.</p>
            <p>GCQ centroids use exponential moving average (demo-grade, not full k-means).</p>
            <p>APWR adds distance penalty to worn centroids; real PCM wear is hardware-level.</p>
            <p>CRTA tags are real HMAC-SHA256 (pure-JS). Demo key is not secret.</p>
            <p>4-bit codewords yield fixed 4:1 ratio. A production codec would use adaptive bit widths.</p>
          </div>
        </div>

        {/* ── Right column: Block stream + Codebook ─────────────────────── */}
        <div className="lg:col-span-3 space-y-5">

          {/* Block stream */}
          <div className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground/90 flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-cyan-400" /> Encoded Blocks
              {running && <span className="text-[13px] text-cyan-400 animate-pulse">● live</span>}
            </h2>

            {blocks.length === 0 ? (
              <div className="text-muted-foreground/50 text-sm text-center py-8">
                Compress something to see the block stream
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
                <AnimatePresence initial={false}>
                  {blocks.slice(-60).map(b => (
                    <motion.button
                      key={b.seq}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.12 }}
                      onClick={() => setSelectedBlock(b)}
                      className={`w-full flex items-center gap-3 px-3 py-1.5 rounded-lg text-left text-[13px] font-mono transition-colors ${
                        selectedBlock?.seq === b.seq
                          ? "bg-cyan-500/20 border border-cyan-500/40"
                          : "bg-muted/30 hover:bg-muted/40"
                      }`}
                    >
                      <span className="text-muted-foreground/70 w-6">{b.seq}</span>
                      <span className="text-foreground/80 w-8">{b.hexIn}</span>
                      <ChevronRight className="w-3 h-3 text-muted-foreground/50" />
                      <span className="text-cyan-400 w-4">{b.codeword.toString(16)}</span>
                      <span className={`w-12 ${b.normAdmitted ? "text-emerald-400" : "text-amber-400"}`}>
                        {b.normAdmitted ? "✓ PASS" : "⚡ GATE"}
                      </span>
                      {b.apwrRotated && <span className="text-violet-400">APWR</span>}
                      <span className="text-muted-foreground/50 ml-auto truncate w-20 text-right">
                        {b.crtaTag.slice(0, 8)}…
                      </span>
                    </motion.button>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Selected block receipt */}
          <AnimatePresence>
            {selectedBlock && (
              <motion.div
                key={selectedBlock.seq}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-card border border-cyan-500/30 rounded-xl p-4 overflow-hidden"
              >
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" /> CRTA Receipt — Block #{selectedBlock.seq}
                  </h2>
                  <Badge label={selectedBlock.normAdmitted ? "ADMITTED" : "GATED"} color={
                    selectedBlock.normAdmitted ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
                  } />
                </div>
                <div className="grid grid-cols-2 gap-2 text-[13px] font-mono">
                  {[
                    ["Input bytes",      selectedBlock.hexIn],
                    ["Codeword",         selectedBlock.codeword.toString(16).toUpperCase() + ` (${selectedBlock.codeword})`],
                    ["Centroid",         selectedBlock.centroidHex],
                    ["Distance (bits)",  selectedBlock.distanceBits],
                    ["Hamming weight",   selectedBlock.hammingNorm],
                    ["Norm threshold",   selectedBlock.normThreshold.toFixed(1)],
                    ["KWW gate f(Δt)",   selectedBlock.forgetGate.toFixed(4)],
                    ["APWR rotated",     selectedBlock.apwrRotated ? "YES ← APWR" : "No"],
                    ["Codebook version", selectedBlock.codebookVersion],
                    ["prevTag",          selectedBlock.prevTag.slice(0, 16) + "…"],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="bg-muted/30 rounded p-2">
                      <div className="text-muted-foreground/70 text-[13px] uppercase tracking-wider">{k}</div>
                      <div className="text-cyan-300 mt-0.5 break-all">{String(v)}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 bg-muted/30 rounded-lg p-3">
                  <div className="text-[13px] text-muted-foreground/70 uppercase tracking-wider mb-1 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> CRTA Tag (HMAC-SHA256)
                  </div>
                  <div className="font-mono text-[13px] text-cyan-300 break-all">{selectedBlock.crtaTag}</div>
                  <div className="mt-2 text-[13px] text-muted-foreground/50">
                    HMAC-SHA256 over block identity, codebook version, compressed bits, sequence,
                    and prior tag — engineering field layout shown without a legal-status assertion
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Codebook viewer */}
          <div className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground/90 flex items-center gap-2 mb-3">
              <GitBranch className="w-4 h-4 text-cyan-400" /> GCQ Codebook — {NUCLEUS_K} Centroids
              {entries.length > 0 && (
                <span className="text-[13px] text-muted-foreground/70 ml-auto font-normal">
                  click a block above to see CRTA receipt
                </span>
              )}
            </h2>

            {entries.length === 0 ? (
              <div className="text-muted-foreground/50 text-sm text-center py-4">
                Codebook initializes on first compression
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5">
                {entries.map(e => (
                  <motion.div
                    key={e.idx}
                    layout
                    className={`rounded-lg p-2 border text-[13px] font-mono ${
                      e.worn
                        ? "bg-amber-950/30 border-amber-500/30"
                        : e.uses > 0
                          ? "bg-muted/30 border-border/70"
                          : "bg-card border-border opacity-50"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-muted-foreground">#{e.idx.toString(16).toUpperCase()}</span>
                      {e.worn && <AlertTriangle className="w-3 h-3 text-amber-400" />}
                      {!e.worn && e.uses > 0 && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                    </div>
                    <div className="text-cyan-300">
                      {e.centroid.map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}
                    </div>
                    <WearBar uses={e.uses} worn={e.worn} />
                  </motion.div>
                ))}
              </div>
            )}

            {entries.length > 0 && (
              <div className="mt-3 flex gap-4 text-[13px] text-muted-foreground/70">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-cyan-500 inline-block" /> Fresh
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> Worn (APWR routes away)
                </span>
                <span className="ml-auto text-muted-foreground/50">
                  codebook-ver: {entries.length > 0 ? codec.codebookVersion() : "—"}
                </span>
              </div>
            )}
          </div>

          {/* How it works */}
          <div className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground/90 mb-3">How Nucleus Works</h2>
            <div className="space-y-2 text-[14px] text-muted-foreground">
              {[
                ["GCQ (GP-#34)", "Codebook entries are geometric centroids, updated by online EMA when a block is assigned. Centroids drift toward the actual data distribution."],
                ["APWR (GP-#36)", "Worn centroids accrue a distance penalty so new blocks are routed toward fresher entries — distributing wear evenly across the codebook."],
                ["PCM-I Wear Oracle", "Each entry tracks use count against a wear threshold — entries approaching end-of-life are flagged. APWR activates only for worn entries."],
                ["PCM-II KWW Gate", "Inter-block Hamming weight is checked against a phase-coherent threshold derived from elapsed time. Outlier blocks are flagged."],
                ["CRTA (GP-#01)", "Every block gets an HMAC-SHA256 chain tag binding block identity, codebook version, and sequence — chained so a tampered block breaks every subsequent tag. This demo does not assert legal filing status."],
              ].map(([title, desc]) => (
                <div key={String(title)} className="flex gap-3">
                  <div className="text-cyan-400 font-semibold whitespace-nowrap text-[13px] w-36 shrink-0">{title}</div>
                  <div className="leading-relaxed">{desc}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Patent Portfolio */}
          <div className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground/90 mb-4">Nucleus Patent Portfolio</h2>
            <div className="space-y-4">

              {/* Core Primitives */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  Core Primitives
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#01", id: "CRTA", title: "Chain Receipt Tag Architecture", stage: "submitted" },
                    { gp: "GP-#34", id: "GCQ",  title: "Geometric Centroid Quantization", stage: "submitted" },
                    { gp: "GP-#36", id: "APWR", title: "Adaptive Phase Write Rotation",   stage: "submitted" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-12 shrink-0">{p.gp}</span>
                      <span className="font-mono text-cyan-300 w-10 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-violet-400 border border-violet-500/30 bg-violet-500/8 rounded px-1 py-0.5 text-[13px]">SUBMITTED</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* FAM-NC */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-NC — Nucleus Compression (#361–364)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#361", id: "CBR-CR", title: "Codebook Batch Refinement Receipt",       pcm: "PCM-CCXLVIII" },
                    { gp: "GP-#362", id: "ACW-CR", title: "Adaptive Codeword Width Receipt",         pcm: "PCM-CCXLIX" },
                    { gp: "GP-#363", id: "SBE-CR", title: "Streaming Block Encoder Receipt",         pcm: "PCM-CCL" },
                    { gp: "GP-#364", id: "WHL-CR", title: "Wear History Ledger Receipt",             pcm: "PCM-CCLI" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className="font-mono text-cyan-300 w-16 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* FAM-LG */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-LG — LLM Governance Chain (#365–368)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#365", id: "KVAC-CR", title: "KV-Cache Attestation Chain",          pcm: "PCM-CCLII" },
                    { gp: "GP-#366", id: "PSF-CR",  title: "Prompt Semantic Fence Receipt",       pcm: "PCM-CCLIII" },
                    { gp: "GP-#367", id: "SDA-CR",  title: "Speculative Decode Attestation",      pcm: "PCM-CCLIV" },
                    { gp: "GP-#368", id: "FAIR-CR", title: "FedRAMP-Aligned Inference Receipt",   pcm: "PCM-CCLV" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className="font-mono text-cyan-300 w-16 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-llm-governance" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View LLM Governance Chain page →
                  </Link>
                </div>
              </div>

              {/* FAM-AI */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-AI — AI Integrity Chain (#369–372)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#369", id: "CWPR-CR", title: "Context Window Provenance Receipt",   pcm: "PCM-CCLVI" },
                    { gp: "GP-#370", id: "TCIR-CR", title: "Tool-Call Integrity Receipt",         pcm: "PCM-CCLVII" },
                    { gp: "GP-#371", id: "MDA-CR",  title: "Model Drift Attestation Receipt",    pcm: "PCM-CCLVIII" },
                    { gp: "GP-#372", id: "HBR-CR",  title: "Hallucination Boundary Receipt",     pcm: "PCM-CCLIX" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className="font-mono text-cyan-300 w-16 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-ai-integrity" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View AI Integrity Chain page →
                  </Link>
                </div>
              </div>

              {/* FAM-MC */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-MC — Multi-Cognitive Chain (#373–376)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#373", id: "MAOR-CR", title: "Multi-Agent Orchestration Receipt",    pcm: "PCM-CCLX" },
                    { gp: "GP-#374", id: "PIDC-CR", title: "Prompt Injection Detection Chain",     pcm: "PCM-CCLXI" },
                    { gp: "GP-#375", id: "RPAC-CR", title: "RLHF Preference Audit Chain",          pcm: "PCM-CCLXII" },
                    { gp: "GP-#376", id: "STDP-CR", title: "Synthetic Training Data Provenance",   pcm: "PCM-CCLXIII" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className="font-mono text-cyan-300 w-16 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-multi-agent" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View Multi-Cognitive Chain page →
                  </Link>
                </div>
              </div>

              {/* FAM-LA */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-LA — Local Agent Governance (#377–380)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#377", id: "LMGW-CR", title: "Local Model Governance Wrapper Receipt",  pcm: "PCM-CCLXIV" },
                    { gp: "GP-#378", id: "GGUF-PR",  title: "GGUF Model Provenance Receipt",          pcm: "PCM-CCLXV" },
                    { gp: "GP-#379", id: "OLES-CR",  title: "Offline Local Edge Session Receipt",     pcm: "PCM-CCLXVI" },
                    { gp: "GP-#380", id: "AICE-CR",  title: "Agentic Inline Compliance Envelope",     pcm: "PCM-CCLXVII" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className="font-mono text-amber-300 w-16 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-local-agent" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View Local Agent Governance page →
                  </Link>
                </div>
              </div>

              {/* FAM-RA */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-RA — Retroactive Governance (#381–384)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#381", id: "RPID-CR",  title: "Retroactive Provenance Ingestion Descriptor", pcm: "PCM-CCLXVIII" },
                    { gp: "GP-#382", id: "FRWD-CR",  title: "Forward Governance Insertion Receipt",         pcm: "PCM-CCLXIX" },
                    { gp: "GP-#383", id: "TDPA-CR",  title: "Third-Party Deployment Audit Receipt",         pcm: "PCM-CCLXX" },
                    { gp: "GP-#384", id: "GCERT-CR", title: "Governance Certification Receipt",              pcm: "PCM-CCLXXI" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className="font-mono text-orange-300 w-16 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-retro-gov" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View Retroactive Governance page →
                  </Link>
                </div>
              </div>

              {/* FAM-CG */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-CG — Continuous Governance (#385–388)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#385", id: "BDRFT-CR", title: "Behavioral Drift Receipt",           pcm: "PCM-CCLXXII" },
                    { gp: "GP-#386", id: "ALGN-CR",  title: "Alignment Continuity Receipt",       pcm: "PCM-CCLXXIII" },
                    { gp: "GP-#387", id: "EMRG-CR",  title: "Emergent Behavior Envelope Receipt", pcm: "PCM-CCLXXIV" },
                    { gp: "GP-#388", id: "LONG-CR",  title: "Longitudinal Governance Receipt",    pcm: "PCM-CCLXXV" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className="font-mono text-primary w-16 shrink-0">{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-continuous-gov" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View Continuous Governance page →
                  </Link>
                </div>
              </div>

              {/* FAM-MS */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-MS — Model Supply Chain (#389–392)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#389", id: "MFST-CR", title: "Model File System Trust Receipt",    pcm: "PCM-CCLXXVI",  color: "text-primary" },
                    { gp: "GP-#390", id: "FTPR-CR", title: "Fine-Tuning Provenance Receipt",      pcm: "PCM-CCLXXVII", color: "text-violet-400" },
                    { gp: "GP-#391", id: "ALGD-CR", title: "Alignment Data Chain Receipt",        pcm: "PCM-CCLXXVIII",color: "text-amber-300" },
                    { gp: "GP-#392", id: "MXFR-CR", title: "Model Transfer Receipt",              pcm: "PCM-CCLXXIX",  color: "text-cyan-300" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className={`font-mono w-16 shrink-0 ${p.color}`}>{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-supply-chain" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View Model Supply Chain page →
                  </Link>
                </div>
              </div>

              {/* FAM-QG */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-QG — Post-Quantum Governance (#393–396)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#393", id: "MLKG-CR", title: "ML-DSA Key Governance Receipt",          pcm: "PCM-CCLXXX",    color: "text-primary" },
                    { gp: "GP-#394", id: "PQMF-CR", title: "Post-Quantum Model Filesystem Receipt",  pcm: "PCM-CCLXXXI",   color: "text-violet-400" },
                    { gp: "GP-#395", id: "HPQC-CR", title: "Hybrid PQC Migration Receipt",           pcm: "PCM-CCLXXXII",  color: "text-cyan-300" },
                    { gp: "GP-#396", id: "PQLR-CR", title: "Post-Quantum Longitudinal Receipt",      pcm: "PCM-CCLXXXIII", color: "text-green-400" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className={`font-mono w-16 shrink-0 ${p.color}`}>{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-post-quantum" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">
                    View Post-Quantum Chain page →
                  </Link>
                </div>
              </div>

              {/* FAM-VC */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-VC — Video Codec Governance · foundation (#38–43 submitted) + bridge (#409–412)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#38",  id: "TRP",     title: "Temporal Residual PCM",                       pcm: "PCM-XVIII",    color: "text-primary",     stage: "submitted" },
                    { gp: "GP-#39",  id: "PQA",     title: "Perceptual Quality Attestation",               pcm: "PCM-XIX",      color: "text-cyan-300",    stage: "submitted" },
                    { gp: "GP-#40",  id: "RQA",     title: "Rate-Quality Attestation",                     pcm: "PCM-XX",       color: "text-green-400",   stage: "submitted" },
                    { gp: "GP-#41",  id: "GBC",     title: "GOP Boundary Commitment",                      pcm: "PCM-XXI",      color: "text-amber-300",   stage: "submitted" },
                    { gp: "GP-#42",  id: "TPR",     title: "Transcoding Provenance Receipt",               pcm: "PCM-XXII",     color: "text-violet-400",  stage: "submitted" },
                    { gp: "GP-#43",  id: "CSTB",    title: "Cross-Stream Temporal Binding",                pcm: "PCM-XXIII",    color: "text-orange-400",  stage: "submitted" },
                    { gp: "GP-#409", id: "VCGR-CR", title: "Video Codec Governance Receipt",               pcm: "PCM-CCXCVI",   color: "text-primary",     stage: "preparing" },
                    { gp: "GP-#410", id: "VSTL-CR", title: "Video Stream Telemetry Link",                  pcm: "PCM-CCXCVII",  color: "text-cyan-300",    stage: "preparing" },
                    { gp: "GP-#411", id: "VQDR-CR", title: "Video Quality Drift Receipt",                  pcm: "PCM-CCXCVIII", color: "text-amber-300",   stage: "preparing" },
                    { gp: "GP-#412", id: "VTPR-CR", title: "Video Transcoding Provenance Governance Receipt", pcm: "PCM-CCXCIX", color: "text-violet-400",  stage: "preparing" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className={`font-mono w-16 shrink-0 ${p.color}`}>{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className={`font-mono border rounded px-1 py-0.5 text-[13px] shrink-0 ${p.stage === "submitted" ? "text-green-400 border-green-500/20 bg-green-500/5" : "text-primary/50 border-primary/15 bg-primary/4"}`}>{p.stage.toUpperCase()}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-video-codec" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">View Video Codec Governance page →</Link>
                </div>
              </div>

              {/* FAM-DP */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-DP — Deployment Authorization (#397–400)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#397", id: "AUTH-CR", title: "AI Deployment Authorization Receipt", pcm: "PCM-CCLXXXIV", color: "text-primary" },
                    { gp: "GP-#398", id: "COND-CR", title: "Conditional Authorization Receipt",   pcm: "PCM-CCLXXXV",  color: "text-amber-300" },
                    { gp: "GP-#399", id: "REVK-CR", title: "Authorization Revocation Receipt",    pcm: "PCM-CCLXXXVI", color: "text-red-400" },
                    { gp: "GP-#400", id: "INSP-CR", title: "Inspection Receipt",                  pcm: "PCM-CCLXXXVII",color: "text-green-400" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className={`font-mono w-16 shrink-0 ${p.color}`}>{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-deployment-auth" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">View Deployment Authorization page →</Link>
                </div>
              </div>

              {/* FAM-FG */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-FG — Federated Governance (#401–404)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#401", id: "FGOV-CR", title: "Federated Governance Root",    pcm: "PCM-CCLXXXVIII", color: "text-primary" },
                    { gp: "GP-#402", id: "PEER-CR", title: "Peer Governance Receipt",       pcm: "PCM-CCLXXXIX",   color: "text-violet-400" },
                    { gp: "GP-#403", id: "SYNC-CR", title: "Governance Sync Receipt",       pcm: "PCM-CCXC",       color: "text-amber-300" },
                    { gp: "GP-#404", id: "XORG-CR", title: "Cross-Org Audit Receipt",       pcm: "PCM-CCXCI",      color: "text-cyan-300" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className={`font-mono w-16 shrink-0 ${p.color}`}>{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-federated-gov" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">View Federated Governance page →</Link>
                </div>
              </div>

              {/* FAM-ZK */}
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
                  <span className="h-px bg-border/50 flex-1" />
                  FAM-ZK — Zero-Knowledge Governance Proofs (#405–408)
                  <span className="h-px bg-border/50 flex-1" />
                </div>
                <div className="space-y-1">
                  {[
                    { gp: "GP-#405", id: "ZKRC-CR", title: "Zero-Knowledge Receipt Commitment", pcm: "PCM-CCXCII",  color: "text-primary" },
                    { gp: "GP-#406", id: "ZKID-CR", title: "Zero-Knowledge Identity Receipt",   pcm: "PCM-CCXCIII", color: "text-violet-400" },
                    { gp: "GP-#407", id: "ZKDR-CR", title: "Zero-Knowledge Drift Receipt",      pcm: "PCM-CCXCIV",  color: "text-cyan-300" },
                    { gp: "GP-#408", id: "ZKAG-CR", title: "Zero-Knowledge Audit Gate Receipt", pcm: "PCM-CCXCV",   color: "text-green-400" },
                  ].map(p => (
                    <div key={p.gp} className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-primary/60 w-16 shrink-0">{p.gp}</span>
                      <span className={`font-mono w-16 shrink-0 ${p.color}`}>{p.id}</span>
                      <span className="text-foreground/70 flex-1">{p.title}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px]">{p.pcm}</span>
                      <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px]">PREPARING</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Link href="/nucleus-zk-proofs" className="text-[13px] font-mono text-primary/60 hover:text-primary transition-colors">View Zero-Knowledge Proofs page →</Link>
                </div>
              </div>

              <div className="pt-1 border-t border-border/30 flex items-center justify-between text-[13px] font-mono text-muted-foreground/50">
                <span>143 total Nucleus-family patents · 3 core + 140 applied · next free GP-#505</span>
                <Link href="/pcm-how-it-works" className="text-primary/50 hover:text-primary transition-colors">Full PCM portfolio →</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
