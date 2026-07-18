/**
 * NucleusGcq.tsx — GCQ Technology: Geometric Centroid Quantization
 *
 * Deep-dive on Guardian Posse's GCQ invention (GP-#34) — the codebook
 * construction algorithm at the heart of Nucleus Codec.
 *
 * Tone: technically precise, friendly to NeurPac/AtomBeam partnership,
 * clear on codec-agnostic governance posture.
 */

import { useState } from "react";
import { motion } from "framer-motion";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Layers, GitBranch, ShieldCheck, Cpu, CheckCircle2,
  ArrowRight, Lock, Zap, Globe, Info,
} from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider border ${color}`}>
      {label}
    </span>
  );
}

function SectionHead({ title, icon }: { title: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className="p-2 bg-cyan-500/10 border border-cyan-500/30 rounded-lg">
        {icon}
      </div>
      <h2 className="text-lg font-bold text-white">{title}</h2>
    </div>
  );
}

// ── Architecture comparison data ──────────────────────────────────────────────

const COMPARISON = [
  {
    dim: "Codebook construction",
    gcq:    "Geometric centroid clustering — k-means-style online EMA over input bigrams. Deterministic, reproducible, no training data.",
    neural: "Neural network (transformer / VQ-VAE) trained offline on domain data. Requires training pipeline and labelled corpus.",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "Codebook adaptation",
    gcq:    "Online EMA update per encode call. Centroids drift toward real input distribution. No retraining step.",
    neural: "Periodic offline retraining when distribution drift exceeds a threshold. Requires model checkpoint swap.",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "Codeword assignment",
    gcq:    "Nearest centroid (min Hamming distance) with APWR wear-penalty routing. Purely arithmetic — no matrix multiply.",
    neural: "Embedding lookup through learned weight matrix. Requires floating-point inference.",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "Wear awareness",
    gcq:    "First-class: APWR (GP-#36) routes blocks away from worn centroids. PCM-I Wear Oracle tracks every entry.",
    neural: "Not a design goal — neural codecs target compression ratio, not write endurance.",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "Temporal gating",
    gcq:    "KWW stretched-exponential phase coherence gate (PCM-II). Flags inter-block Hamming norm outliers.",
    neural: "Sequence model attends over prior context. Rich but requires sequential inference.",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "Attestation",
    gcq:    "CRTA (GP-#01): keyed HMAC-SHA256 chain tag per block — proprietary tuple binding codeword identity, codebook version, and prior chain state.",
    neural: "None by default — must be added externally (e.g., via Guardian Posse's VeriGate layer).",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "RTOS deployability",
    gcq:    "Pure fixed-point arithmetic. No heap, no printf, no pthreads. Runs on FreeRTOS, SafeRTOS, VxWorks, bare-metal.",
    neural: "Requires FPU, heap allocator, and OS scheduler. Embedded port is non-trivial.",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "Air-gap capability",
    gcq:    "Fully air-gappable. Codebook is deterministic from session seed. No network dependency.",
    neural: "Codebook checkpoint must be provisioned. Inference is local but checkpoint delivery requires connectivity.",
    gcqColor: "text-cyan-300",
  },
  {
    dim: "Compression ratio",
    gcq:    "Demo: fixed 4:1 structural ratio (4-bit codewords, 2-byte blocks). Production: adaptive widths push above 4:1 for repetitive data.",
    neural: "Typically higher for trained domains (>10:1 for telemetry). Lower for out-of-distribution data.",
    gcqColor: "text-muted-foreground",
  },
  {
    dim: "IP owner",
    gcq:    "Guardian Posse (GP-#34, GP-#36, PCM-I, PCM-II, GP-#01). Filed 2026-07-07.",
    neural: "AtomBeam / NeurPac (separate company, separate patent portfolio). Excellent codec — just a different tool.",
    gcqColor: "text-cyan-300",
  },
];

// ── GCQ algorithm steps ───────────────────────────────────────────────────────

const GCQ_STEPS = [
  {
    n: "01",
    title: "Block partitioning",
    body: "Input byte stream is partitioned into fixed-width blocks (default: 2 bytes = bigrams). Block width is a compile-time constant — no dynamic allocation.",
    patent: "GP-#34",
  },
  {
    n: "02",
    title: "Centroid initialisation",
    body: "K=16 centroids initialised to evenly-spaced values across the input space (0×00 to 0×FF per byte). First K unique blocks seen during the session seed their respective centroids.",
    patent: "GP-#34",
  },
  {
    n: "03",
    title: "APWR nearest-centroid search",
    body: "For each block, the nearest centroid by Hamming distance is found. APWR (GP-#36) adds a wear penalty to worn centroids — effectively routing blocks toward fresher entries without changing the distance metric.",
    patent: "GP-#34 · GP-#36",
  },
  {
    n: "04",
    title: "Online EMA centroid update",
    body: "The assigned centroid shifts toward the new block via exponential moving average — a proprietary α value controls how sticky centroids are relative to new input. No retraining batch required.",
    patent: "GP-#34",
  },
  {
    n: "05",
    title: "PCM-I wear oracle update",
    body: "The assigned centroid's use counter increments. Entries that exceed calibrated absolute and relative wear thresholds are flagged as worn. Worn entries trigger APWR penalty on the next encode. PCM-I is always active — no configuration flag.",
    patent: "PCM-I",
  },
  {
    n: "06",
    title: "KWW phase-coherence gate",
    body: "Inter-block Hamming weight of the input block is checked against a phase-coherent threshold derived from the KWW stretched-exponential gate (PCM-II). Blocks exceeding the threshold are flagged (not dropped). Gate sharpens over time as the stream stabilises.",
    patent: "PCM-II",
  },
  {
    n: "07",
    title: "CRTA attestation",
    body: "The 4-bit codeword is committed via HMAC-SHA256 over a proprietary tuple binding the codeword, codebook identity, sequence position, and prior chain tag. The codebook version is SHA-256 of all centroid bytes — any centroid drift changes the version and breaks the chain forward.",
    patent: "GP-#01",
  },
];

// ── Codec-agnostic governance table ──────────────────────────────────────────

const CODEC_AGNOSTIC = [
  { codec: "Nucleus (GCQ)", owner: "Guardian Posse", status: "Live — runs in browser, no SDK", color: "text-cyan-300" },
  { codec: "NeurPac (neural VQ)", owner: "AtomBeam", status: "Partner — SDK pending handoff", color: "text-violet-300" },
  { codec: "Any custom codec", owner: "Customer", status: "Supported — CRTA wraps at codeword boundary", color: "text-foreground/80" },
  { codec: "Legacy codec (lossless)", owner: "Any", status: "Supported — VeriGate codec allowlist (GP VeriGate)", color: "text-foreground/80" },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NucleusGcq() {
  const [compRow, setCompRow] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 relative overflow-hidden"><PcmCellGrid maxHeight={340} />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <div className="border-b border-border bg-card/60 px-6 py-10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-cyan-500/10 border border-cyan-500/30 rounded-lg shrink-0">
              <GitBranch className="w-7 h-7 text-cyan-400" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h1 className="text-3xl font-black text-white tracking-tight">
                  GCQ Technology
                </h1>
                <Badge label="GUARDIAN POSSE IP" color="bg-cyan-500/20 text-cyan-300 border-cyan-500/30" />
                <Badge label="GP-#34 FILED 2026-07-07" color="bg-muted/40 text-foreground/80 border-border/60" />
              </div>
              <p className="text-lg text-foreground/80 font-medium mb-1">
                Geometric Centroid Quantization — the codebook engine inside Nucleus Codec.
              </p>
              <p className="text-muted-foreground/70 text-sm max-w-2xl leading-relaxed">
                A deterministic, wear-aware, RTOS-native compression primitive built entirely
                from Guardian Posse inventions. Architecturally distinct from neural VQ codecs.
                Works alongside any partner codec — including NeurPac — under the same
                VeriGate governance layer.
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                <Badge label="GCQ GP-#34" color="bg-violet-500/20 text-violet-300 border-violet-500/30" />
                <Badge label="APWR GP-#36" color="bg-emerald-500/20 text-emerald-300 border-emerald-500/30" />
                <Badge label="PCM-I Wear Oracle" color="bg-amber-500/20 text-amber-300 border-amber-500/30" />
                <Badge label="PCM-II KWW Gate" color="bg-blue-500/20 text-blue-300 border-blue-500/30" />
                <Badge label="CRTA GP-#01" color="bg-rose-500/20 text-rose-300 border-rose-500/30" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 mt-10 space-y-14">

        {/* ── Partnership note ──────────────────────────────────────────────── */}
        <div className="bg-card border border-cyan-500/20 rounded-xl p-6 flex gap-4">
          <Info className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">
            <p>
              <strong className="text-foreground">We genuinely like NeurPac.</strong>{" "}
              AtomBeam's neural codec is excellent for trained domains — it achieves compression
              ratios that deterministic codecs cannot match when the model is well-trained on the
              target data. Guardian Posse is a proud platform partner and we are waiting on their SDK.
            </p>
            <p>
              GCQ exists for a different reason: <strong className="text-foreground/90">edge deployments
              that cannot run a neural codec</strong> — bare-metal RTOS, air-gapped systems, safety-critical
              environments requiring WCET guarantees, and hardware where Guardian Posse needs a
              governance-native codec with no external IP dependency.
            </p>
            <p>
              The governance layer — VeriGate, CRTA, and the PCM evidence families —
              <strong className="text-foreground/90"> works identically over both</strong>. The codec
              underneath is a plug-in decision, not a lock-in.
            </p>
          </div>
        </div>

        {/* ── How GCQ works ─────────────────────────────────────────────────── */}
        <div>
          <SectionHead title="How GCQ Works — 7 Steps" icon={<Cpu className="w-5 h-5 text-cyan-400" />} />
          <div className="space-y-3">
            {GCQ_STEPS.map((step, i) => (
              <motion.div
                key={step.n}
                initial={{ opacity: 0, x: -8 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="flex gap-4 bg-card border border-border rounded-xl p-5"
              >
                <div className="shrink-0 w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center font-mono text-xs font-bold text-cyan-400">
                  {step.n}
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="font-semibold text-white">{step.title}</span>
                    <Badge label={step.patent} color="bg-muted/30 text-muted-foreground border-border/70" />
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.body}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* ── Codec-agnostic governance ─────────────────────────────────────── */}
        <div>
          <SectionHead
            title="Codec-Agnostic Governance"
            icon={<Globe className="w-5 h-5 text-cyan-400" />}
          />
          <div className="bg-card border border-border rounded-xl overflow-hidden mb-6">
            <div className="px-5 py-4 border-b border-border text-sm text-muted-foreground">
              VeriGate and CRTA attest at the <strong className="text-foreground/90">codeword boundary</strong>.
              They make no assumption about which algorithm produced the codewords. Any codec that
              delivers a codeword and a codebook identifier can be wrapped.
            </div>
            <div className="divide-y divide-zinc-800">
              {CODEC_AGNOSTIC.map(row => (
                <div key={row.codec} className="flex items-center gap-4 px-5 py-3 text-sm">
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
                  <span className={`font-mono font-semibold w-44 shrink-0 ${row.color}`}>{row.codec}</span>
                  <span className="text-muted-foreground/70 w-32 shrink-0">{row.owner}</span>
                  <span className="text-muted-foreground">{row.status}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Stack diagram */}
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="text-xs text-muted-foreground/70 uppercase tracking-wider mb-5 font-semibold">
              Guardian Posse governance stack — codec is a plug-in layer
            </div>
            <div className="space-y-2 max-w-xl">
              {[
                { label: "VeriGate chain-of-custody + audit log",   owner: "Guardian Posse",   color: "border-cyan-500/40 bg-cyan-950/30" },
                { label: "CRTA keyed attestation per block",         owner: "Guardian Posse",   color: "border-cyan-500/40 bg-cyan-950/30" },
                { label: "PCM evidence families (I–LX+)",           owner: "Guardian Posse",   color: "border-cyan-500/40 bg-cyan-950/30" },
                { label: "╔══ CODEC BOUNDARY (codewords out) ═══╗", owner: "",                 color: "border-border/60 bg-muted/30" },
                { label: "Nucleus (GCQ)  or  NeurPac  or  Custom", owner: "plug-in",           color: "border-violet-500/30 bg-violet-950/20" },
                { label: "Raw data in",                              owner: "",                  color: "border-border/70 bg-card" },
              ].map(row => (
                <div key={row.label} className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${row.color}`}>
                  <span className={row.label.includes("BOUNDARY") ? "font-mono text-xs text-muted-foreground/70" : "text-foreground/90"}>
                    {row.label}
                  </span>
                  {row.owner && (
                    <span className="text-[10px] font-mono text-muted-foreground/70 ml-2 shrink-0">{row.owner}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Comparison table ──────────────────────────────────────────────── */}
        <div>
          <SectionHead
            title="GCQ vs. Neural VQ — Architectural Comparison"
            icon={<Layers className="w-5 h-5 text-cyan-400" />}
          />
          <p className="text-sm text-muted-foreground/70 mb-5 -mt-2">
            Not a performance benchmark. These are architectural distinctions — different
            tools for different constraints. NeurPac wins on compression ratio for trained
            domains. GCQ wins on determinism, wear-awareness, and RTOS deployability.
          </p>
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="grid grid-cols-3 text-[11px] uppercase tracking-widest font-semibold border-b border-border">
              <div className="px-4 py-3 text-muted-foreground/70">Dimension</div>
              <div className="px-4 py-3 text-cyan-400 border-l border-border">GCQ / Nucleus (Guardian Posse)</div>
              <div className="px-4 py-3 text-violet-400 border-l border-border">Neural VQ / NeurPac (AtomBeam)</div>
            </div>
            {COMPARISON.map((row, i) => (
              <motion.div
                key={row.dim}
                className={`grid grid-cols-3 border-b border-border/50 cursor-default transition-colors ${
                  compRow === i ? "bg-muted/30/60" : "hover:bg-muted/30/30"
                }`}
                onMouseEnter={() => setCompRow(i)}
                onMouseLeave={() => setCompRow(null)}
              >
                <div className="px-4 py-3 text-xs font-semibold text-muted-foreground">{row.dim}</div>
                <div className={`px-4 py-3 text-xs leading-relaxed border-l border-border/50 ${row.gcqColor}`}>
                  {row.gcq}
                </div>
                <div className="px-4 py-3 text-xs leading-relaxed text-muted-foreground/70 border-l border-border/50">
                  {row.neural}
                </div>
              </motion.div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground/50 mt-3 text-right">
            Compression ratio row marked neutral — different tools, different targets.
          </p>
        </div>

        {/* ── Why deterministic matters ─────────────────────────────────────── */}
        <div>
          <SectionHead
            title="Why Determinism Matters for Critical Infrastructure"
            icon={<ShieldCheck className="w-5 h-5 text-cyan-400" />}
          />
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              {
                title: "WCET guarantees",
                body: "Fixed-point centroid search with K=16 runs in deterministic time — no data-dependent branching. Required for hard real-time RTOS tasks.",
                icon: <Zap className="w-4 h-4 text-amber-400" />,
              },
              {
                title: "Air-gapped deployment",
                body: "No model file, no checkpoint, no network. Codebook re-derives from session seed. Suitable for DOE, NRC, and SCIF deployments.",
                icon: <Lock className="w-4 h-4 text-cyan-400" />,
              },
              {
                title: "Audit reproducibility",
                body: "Given the same input and session seed, GCQ produces bit-identical output every time. The CRTA chain can be independently re-derived by any auditor.",
                icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
              },
              {
                title: "No training IP dependency",
                body: "GCQ does not depend on training data, model weights, or a third-party ML pipeline. All IP is Guardian Posse's. No licensing risk, no SDK handoff dependency.",
                icon: <ShieldCheck className="w-4 h-4 text-violet-400" />,
              },
              {
                title: "Static allocation",
                body: "The codebook is a fixed-size array. No heap allocations after init. Compatible with SafeRTOS subset-gate and configSUPPORT_DYNAMIC_ALLOCATION=0.",
                icon: <Cpu className="w-4 h-4 text-rose-400" />,
              },
              {
                title: "CRTA chain self-sealing",
                body: "Any centroid drift changes the codebook version hash, which breaks every subsequent CRTA tag. Tampering is cryptographically detectable without trusting the device.",
                icon: <Lock className="w-4 h-4 text-cyan-400" />,
              },
            ].map(({ title, body, icon }) => (
              <div key={title} className="bg-card border border-border rounded-xl p-5 flex gap-4">
                <div className="shrink-0 mt-0.5">{icon}</div>
                <div>
                  <div className="font-semibold text-sm text-foreground mb-1">{title}</div>
                  <p className="text-xs text-muted-foreground/70 leading-relaxed">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Patent + honest scope ─────────────────────────────────────────── */}
        <div className="grid sm:grid-cols-2 gap-5">
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="text-[10px] text-muted-foreground/70 uppercase tracking-widest font-semibold mb-3">
              Patent Record
            </div>
            <div className="space-y-2 text-xs">
              {[
                ["GP-#34", "GCQ — Geometric Centroid Quantization", "submitted"],
                ["GP-#36", "APWR — Write-Rotation Wear Leveling", "submitted"],
                ["GP-#35", "QVQ — Quaternion VQ-VAE (orientation streams)", "submitted"],
                ["PCM-I",  "Wear Oracle (codebook usage tracking)", "submitted"],
                ["PCM-II", "KWW Phase-Coherence Gate", "submitted"],
                ["GP-#01", "CRTA — Codeword Round-Trip Attestation", "submitted"],
              ].map(([id, title, stage]) => (
                <div key={id} className="flex items-start gap-2">
                  <span className="font-mono text-cyan-400 shrink-0 w-14">{id}</span>
                  <span className="text-muted-foreground flex-1">{title}</span>
                  <span className="font-mono text-[10px] text-emerald-400 shrink-0">{stage}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 text-[10px] text-muted-foreground/50">All filed 2026-07-07 · Kojie Collins / Guardian Posse, LLC</div>
          </div>

          <div className="bg-card/60 border border-amber-500/20 rounded-xl p-5">
            <div className="text-[10px] text-amber-400 uppercase tracking-widest font-semibold mb-3">
              Honest Scope
            </div>
            <div className="space-y-2 text-xs text-muted-foreground/70 leading-relaxed">
              <p>GCQ demo uses K=16 centroids and 2-byte blocks. Production would use larger codebooks and adaptive bit widths.</p>
              <p>Online EMA centroid update is GCQ-lite — full GCQ includes batch k-means initialisation (roadmap).</p>
              <p>CRTA demo key is public and non-secret. Production key management requires a FIPS 140-3 HSM or enclave.</p>
              <p>APWR models write wear in software — real PCM wear simulation requires hardware telemetry.</p>
              <p>GCQ is not a replacement for NeurPac in high-compression domains. It is a different tool for different constraints.</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
