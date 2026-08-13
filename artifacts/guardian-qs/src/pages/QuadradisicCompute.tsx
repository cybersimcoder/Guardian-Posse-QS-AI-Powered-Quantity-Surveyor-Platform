// QuadradisicCompute.tsx
// FAM-QGX — Quadradisic Governance eXecution Chain
// GP-#1573–#1582 · PCM-DCCCCIII–DCCCCXII · 10 Inventions
// One CRTA chain. Every chip. Raspberry Pi to exaflop supercomputer silicon.

import { useState } from "react";
import {
  Cpu, Zap, GitMerge, CheckCircle2, ChevronRight, Lock,
  Activity, BarChart3, Shield, Layers, Radio, Network,
  AlertTriangle, Globe, BatteryCharging, Package,
} from "lucide-react";

const BG    = "#070711";
const CARD  = "#0d0f1f";
const EDGE  = "#1e2240";

// ── Compute tier colours ─────────────────────────────────────────────────────
const PI_COLOR   = "#f59e0b";   // amber — edge / Pi
const HPC_COLOR  = "#06b6d4";   // cyan  — supercomputer
const FUSE_COLOR = "#8b5cf6";   // violet — fusion
const NV_COLOR   = "#4ade80";   // green  — NVIDIA
const AMD_COLOR  = "#f97316";   // orange — AMD
const INTEL_COLOR= "#3b82f6";   // blue   — Intel Gaudi

// ── Silicon execution paths ──────────────────────────────────────────────────
const EXEC_PATHS = [
  {
    id: "pi-arm",
    chip: "Raspberry Pi / ARM Cortex-A",
    arch: "ARMv8-A · NEON SIMD",
    color: PI_COLOR,
    icon: Radio,
    tier: "Edge",
    flops: "≈ 13.5 GFLOPS",
    power: "3–7 W",
    crta: "QGXAR-CR",
    gp: "GP-#1573",
    path: "NEON-vectorised HMAC · 64-byte SHA-256 blocks · 4-lane parallel",
    latency: "~180 µs per receipt",
    useCase: "Sensor attestation, field governance, offline CRTA at the node",
    optimizations: [
      "ARM NEON 128-bit SIMD lanes — 4 SHA-256 states in parallel",
      "Cache-line-aligned key ring — no TLB misses on hot path",
      "Battery governor: drops to 2-lane mode when SoC temp > 70°C",
      "GPIO interrupt hooks — receipt issued on hardware event, not poll",
    ],
  },
  {
    id: "cuda",
    chip: "NVIDIA H100 / A100",
    arch: "CUDA · Tensor Cores · NVLink",
    color: NV_COLOR,
    icon: Cpu,
    tier: "HPC / AI",
    flops: "3.9 PFLOPS (FP8 H100)",
    power: "350–700 W",
    crta: "QGXCU-CR",
    gp: "GP-#1574",
    path: "Tensor-parallel HMAC · 1024 CUDA threads/block · warp-level reduction",
    latency: "~4 µs per receipt (batch 64k)",
    useCase: "AI inference attestation, model training governance, datacenter CRTA",
    optimizations: [
      "Warp-level SHA-256 — 32 independent chains per warp, coalesced memory",
      "Tensor Core GEMM reuse: codec compression matrix pinned to shared mem",
      "NVLink peer attestation — multi-GPU chain head synchronised in <1 µs",
      "CUDA Graph capture: governance kernel replays at zero launch overhead",
    ],
  },
  {
    id: "rocm",
    chip: "AMD MI300X / RX 7900",
    arch: "ROCm · HIP · CDNA3",
    color: AMD_COLOR,
    icon: Zap,
    tier: "HPC / AI",
    flops: "5.3 PFLOPS (FP8 MI300X)",
    power: "750 W",
    crta: "QGXRO-CR",
    gp: "GP-#1575",
    path: "HIP kernel HMAC · wave64 execution · LDS-cached key ring",
    latency: "~3.8 µs per receipt (batch 64k)",
    useCase: "Sovereign AI training runs, open-source HPC governance, DOE lab compliance",
    optimizations: [
      "Wave64 HMAC: 64 independent chains per wavefront, full occupancy",
      "Unified Memory (HBM3): key ring resident in L2 cache across all CUs",
      "Infinity Fabric peer attestation: multi-GPU CRTA fusion sub-µs",
      "ROCm runtime hook: governance receipt on every kernel dispatch",
    ],
  },
  {
    id: "gaudi",
    chip: "Intel Gaudi 3 / Gaudi 2",
    arch: "HPU · GEMM Engine · RDMAoE",
    color: INTEL_COLOR,
    icon: Layers,
    tier: "HPC / AI",
    flops: "2.0 PFLOPS (BF16 Gaudi 3)",
    power: "900 W",
    crta: "QGXGA-CR",
    gp: "GP-#1576",
    path: "Habana TPC kernel HMAC · MME-pinned key ring · RDMAoE fabric sync",
    latency: "~5 µs per receipt (batch 64k)",
    useCase: "FedRAMP AI governance, sovereign LLM training, Intel vPro ecosystem",
    optimizations: [
      "TPC (Tensor Processor Core) HMAC: software-programmable crypto pipeline",
      "MME co-scheduling: governance runs in parallel with matrix multiply",
      "RDMAoE receipt sync: chain heads distributed across host nodes < 2 µs",
      "Gaudi SynapseAI hook: attestation injected at graph compilation",
    ],
  },
];

// ── 10 QGX Inventions ────────────────────────────────────────────────────────
const QGX_INVENTIONS = [
  { code: "QGXAR-CR", gp: "GP-#1573", pcm: "PCM-DCCCCIII",  title: "ARM/Pi Governance Receipt",        color: PI_COLOR   },
  { code: "QGXCU-CR", gp: "GP-#1574", pcm: "PCM-DCCCCIV",   title: "CUDA/GPU Governance Receipt",      color: NV_COLOR   },
  { code: "QGXRO-CR", gp: "GP-#1575", pcm: "PCM-DCCCCV",    title: "ROCm/AMD Governance Receipt",      color: AMD_COLOR  },
  { code: "QGXGA-CR", gp: "GP-#1576", pcm: "PCM-DCCCCVI",   title: "Intel Gaudi Governance Receipt",   color: INTEL_COLOR},
  { code: "QGXSI-CR", gp: "GP-#1577", pcm: "PCM-DCCCCVII",  title: "Silicon Invariance Receipt",       color: FUSE_COLOR },
  { code: "QGXRM-CR", gp: "GP-#1578", pcm: "PCM-DCCCCVIII", title: "Resource-Managed Attestation",     color: HPC_COLOR  },
  { code: "QGXMP-CR", gp: "GP-#1579", pcm: "PCM-DCCCCIX",   title: "MPI-Parallel Governance",          color: NV_COLOR   },
  { code: "QGXTB-CR", gp: "GP-#1580", pcm: "PCM-DCCCCX",    title: "Training-Bound Attestation",       color: AMD_COLOR  },
  { code: "QGXGF-CR", gp: "GP-#1581", pcm: "PCM-DCCCCXI",   title: "Cross-Silicon Governance Fusion",  color: FUSE_COLOR },
  { code: "QGXSD-CR", gp: "GP-#1582", pcm: "PCM-DCCCCXII",  title: "Quadradisic Execution Declaration",color: FUSE_COLOR },
];

// ── Use-case matrix ──────────────────────────────────────────────────────────
const USE_CASES = [
  {
    title: "Nuclear D&D Sensor Mesh + AI Inference",
    pi: "Pi sensors attest radiation readings (QGXAR-CR) at the node — no cloud required",
    hpc: "GPU cluster runs MARSSIM dose-rate AI models; each inference governed by QGXCU-CR",
    fusion: "QGXGF-CR fuses sensor + inference receipts → NRC-submittable chain",
    regs: ["NRC 10 CFR 50", "DOE O 471.3", "NIST SP 800-82"],
    color: PI_COLOR,
  },
  {
    title: "CMMC L2 Edge Posture + LLM Training Run",
    pi: "Pi agents on contractor workstations emit CMMC evidence receipts (QGXAR-CR) offline",
    hpc: "Secure LLM fine-tune on MI300X cluster; QGXRO-CR + QGXTB-CR govern every epoch",
    fusion: "QGXGF-CR merges edge posture + training receipts → FedRAMP continuous ATO evidence",
    regs: ["CMMC 2.0 L2/L3", "FedRAMP High", "NIST 800-171"],
    color: FUSE_COLOR,
  },
  {
    title: "Grid SCADA Mesh + AI Fault Prediction",
    pi: "Pi telemetry nodes on substations attest NERC CIP sensor reads (QGXAR-CR)",
    hpc: "Gaudi 3 cluster runs fault-prediction transformer; QGXGA-CR governs inference",
    fusion: "QGXGF-CR binds SCADA receipts + AI prediction receipts → FERC-ready audit chain",
    regs: ["NERC CIP v7", "FERC Orders", "IEC 62443-3-3"],
    color: HPC_COLOR,
  },
  {
    title: "Maritime AIS + Port Surveillance AI",
    pi: "Pi nodes on vessel AIS receivers attest AITB identity-transition receipts",
    hpc: "GPU cluster runs vessel-behavior anomaly detection; QGXCU-CR governs each alert",
    fusion: "QGXGF-CR chains AIS attestation + anomaly receipt → USCG NVIC evidence",
    regs: ["MTSA 33 CFR 105", "IMO ISPS Code", "AIS ITU-R M.1371"],
    color: AMD_COLOR,
  },
];

// ── Compute budget selector ──────────────────────────────────────────────────
const BUDGETS = [
  { label: "Ultra-edge (< 5 W)",     path: "QGXAR-CR only · ARM NEON · Pi Zero / CM4",         color: PI_COLOR   },
  { label: "Edge server (< 25 W)",   path: "QGXAR-CR + QGXRM-CR · Cortex-A78 · Pi 5 cluster", color: PI_COLOR   },
  { label: "Workstation GPU (< 350 W)", path: "QGXCU-CR · RTX 4090 · local inference governance", color: NV_COLOR   },
  { label: "HPC node (< 700 W)",     path: "QGXCU-CR + QGXMP-CR · H100 SXM · datacenter CRTA", color: NV_COLOR   },
  { label: "HPC cluster (kW+)",      path: "QGXGF-CR + QGXMP-CR + QGXTB-CR · full multi-node fusion", color: FUSE_COLOR },
];

export default function QuadradisicCompute() {
  const [activePath, setActivePath]   = useState<string | null>(null);
  const [activeBudget, setActiveBudget] = useState<number | null>(null);

  const path = EXEC_PATHS.find(p => p.id === activePath) ?? null;

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0", fontFamily: "system-ui, sans-serif", overflowX: "hidden" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem 4rem" }}>

        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <div className="mb-8">
          <div className="flex flex-wrap gap-2 mb-4">
            {[
              ["FAM-QGX", FUSE_COLOR],
              ["GP-#1573–#1582", null],
              ["PCM-DCCCCIII–DCCCCXII", null],
              ["10 INVENTIONS", null],
              ["ZERO THIRD-PARTY IP", "#4ade80"],
            ].map(([label, color]) => (
              <span key={label as string} className="text-xs font-mono px-2 py-1 rounded border"
                style={{ borderColor: (color as string) ?? EDGE, color: (color as string) ?? "#94a3b8", background: color ? `${color}10` : "transparent" }}>
                {label as string}
              </span>
            ))}
          </div>

          <h1 className="text-4xl font-black mb-3" style={{ letterSpacing: "-0.02em" }}>
            Quadradisic <span style={{ color: FUSE_COLOR }}>Compute</span> Governor™
          </h1>
          <p className="text-lg text-gray-400 max-w-2xl">
            The same PCM^RTOS codec governance chain — <span style={{ color: PI_COLOR }}>NEON-optimised for a Raspberry Pi at 5 W</span> and{" "}
            <span style={{ color: HPC_COLOR }}>tensor-parallel on an H100 cluster at 700 W</span>.
            One CRTA anchor. Every chip. The Quadradisic Governor picks the execution path; your auditor sees one receipt.
          </p>
        </div>

        {/* ── Grandma Strip ────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-px mb-10 rounded-xl overflow-hidden"
          style={{ border: `1px solid ${EDGE}` }}>
          {[
            { n: "1", icon: Cpu,      title: "Governance writes to the chip",  body: "Whether it's a Pi NEON lane or a CUDA warp, the CRTA attestation is computed natively on the silicon that did the work — not reported after the fact." },
            { n: "2", icon: GitMerge, title: "Receipt chains up the tiers",    body: "Pi receipts and HPC receipts are independent but chained. QGXGF-CR fuses them into one head — same math as CRTA #01, extended across silicon." },
            { n: "3", icon: Shield,   title: "One audit. Every chip.",          body: "Auditors call QGXSD-CR once. It proves the entire compute stack — from the field sensor to the datacenter inference — without touching the hardware." },
          ].map(s => (
            <div key={s.n} style={{ background: CARD, padding: "1.5rem" }}>
              <div className="flex items-center gap-3 mb-2">
                <span className="text-2xl font-black" style={{ color: FUSE_COLOR }}>{s.n}</span>
                <s.icon size={18} style={{ color: FUSE_COLOR }} />
                <span className="font-bold text-sm">{s.title}</span>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>

        {/* ── Silicon Execution Paths ───────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: FUSE_COLOR }}>01</span> &nbsp; Silicon Execution Paths — select a chip
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          {EXEC_PATHS.map(p => {
            const Icon = p.icon;
            const sel  = activePath === p.id;
            return (
              <button key={p.id} onClick={() => setActivePath(sel ? null : p.id)}
                className="text-left rounded-xl p-4 border transition-all duration-300"
                style={{ background: sel ? `${p.color}12` : CARD, borderColor: sel ? p.color : EDGE, boxShadow: sel ? `0 0 20px ${p.color}28` : "none" }}>
                <div className="flex items-center gap-2 mb-2">
                  <Icon size={14} style={{ color: p.color }} />
                  <span className="text-xs font-mono font-bold" style={{ color: p.color }}>{p.tier}</span>
                  {sel && <CheckCircle2 size={12} className="ml-auto" style={{ color: p.color }} />}
                </div>
                <div className="font-bold text-sm mb-1">{p.chip}</div>
                <div className="text-xs text-gray-500 font-mono mb-2">{p.arch}</div>
                <div className="flex justify-between text-xs">
                  <span style={{ color: p.color }}>{p.flops}</span>
                  <span className="text-slate-400">{p.power}</span>
                </div>
                <div className="mt-2 text-xs font-mono px-2 py-0.5 rounded inline-block"
                  style={{ background: `${p.color}18`, color: p.color }}>{p.crta}</div>
              </button>
            );
          })}
        </div>

        {/* ── Path Detail ──────────────────────────────────────────────── */}
        {path && (
          <div className="rounded-2xl border mb-10 overflow-hidden transition-all duration-500"
            style={{ borderColor: `${path.color}50`, background: CARD }}>
            <div className="flex items-center gap-3 px-6 py-4 border-b"
              style={{ borderColor: `${path.color}25`, background: `${path.color}0a` }}>
              <path.icon size={18} style={{ color: path.color }} />
              <h3 className="font-bold">{path.chip} — Governance Execution Detail</h3>
              <span className="ml-auto text-xs font-mono" style={{ color: path.color }}>{path.gp} · {path.crta}</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 divide-y lg:divide-y-0 lg:divide-x" style={{ borderColor: EDGE }}>
              {/* Optimizations */}
              <div className="p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Zap size={13} style={{ color: path.color }} />
                  <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">Silicon Optimizations</span>
                </div>
                <div className="space-y-3">
                  {path.optimizations.map((opt, i) => (
                    <div key={i} className="flex gap-2 text-xs">
                      <CheckCircle2 size={11} style={{ color: path.color, flexShrink: 0, marginTop: 1 }} />
                      <span className="text-gray-300">{opt}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Execution path + stats */}
              <div className="p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Activity size={13} style={{ color: path.color }} />
                  <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">Execution Profile</span>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-gray-500 mb-1">CRTA execution path</div>
                    <div className="font-mono text-gray-300 leading-relaxed px-3 py-2 rounded" style={{ background: BG, border: `1px solid ${EDGE}` }}>{path.path}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="px-3 py-2 rounded" style={{ background: BG, border: `1px solid ${EDGE}` }}>
                      <div className="text-gray-500 mb-1">Receipt latency</div>
                      <div className="font-bold font-mono" style={{ color: path.color }}>{path.latency}</div>
                    </div>
                    <div className="px-3 py-2 rounded" style={{ background: BG, border: `1px solid ${EDGE}` }}>
                      <div className="text-gray-500 mb-1">TDP envelope</div>
                      <div className="font-bold font-mono" style={{ color: path.color }}>{path.power}</div>
                    </div>
                  </div>
                  <div>
                    <div className="text-gray-500 mb-1">Primary use case</div>
                    <div className="text-gray-300">{path.useCase}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Cross-Silicon Fusion (QGXGF-CR) ──────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: FUSE_COLOR }}>02</span> &nbsp; Cross-Silicon Governance Fusion — QGXGF-CR
        </h2>
        <div className="rounded-2xl border mb-10 overflow-hidden" style={{ borderColor: EDGE, background: CARD }}>
          <div className="px-6 py-4 border-b" style={{ borderColor: EDGE }}>
            <p className="text-sm text-gray-400 max-w-2xl">
              Pi receipts and HPC receipts are computationally independent — each optimised for its silicon.
              <strong className="text-white"> QGXGF-CR</strong> binds all active chip-tier τ_n heads into one
              Quadradisic fusion anchor. Silicon invariance (<strong className="text-white">QGXSI-CR</strong>) proves the
              codec compression ratio is identical across tiers — same governance semantics, different physics.
            </p>
          </div>

          {/* Flow */}
          <div className="px-6 py-8">
            <div className="flex flex-wrap gap-4 justify-center items-end mb-6">
              {[
                { label: "Pi NEON",     receipt: "QGXAR-CR", color: PI_COLOR,    latency: "180 µs" },
                { label: "CUDA H100",   receipt: "QGXCU-CR", color: NV_COLOR,    latency: "4 µs" },
                { label: "ROCm MI300X", receipt: "QGXRO-CR", color: AMD_COLOR,   latency: "3.8 µs" },
                { label: "Gaudi 3",     receipt: "QGXGA-CR", color: INTEL_COLOR, latency: "5 µs" },
              ].map(t => (
                <div key={t.label} className="flex flex-col items-center gap-2">
                  <div className="text-xs font-mono text-gray-500">{t.latency} / receipt</div>
                  <div className="px-3 py-2 rounded-lg text-xs font-mono font-bold"
                    style={{ background: `${t.color}18`, color: t.color, border: `1px solid ${t.color}40` }}>
                    {t.label}
                  </div>
                  <div className="text-xs font-mono" style={{ color: t.color }}>{t.receipt}</div>
                  <div className="w-px h-8" style={{ background: `${t.color}60` }} />
                  <div className="text-xs font-mono text-gray-500">τₙ</div>
                </div>
              ))}
            </div>

            {/* QGXSI bridge */}
            <div className="flex justify-center mb-2">
              <div className="text-xs font-mono text-slate-400 px-3 py-1 rounded border" style={{ borderColor: EDGE }}>
                QGXSI-CR · Silicon Invariance — codec ratio identical across all tiers
              </div>
            </div>

            <div className="flex justify-center mb-4">
              <div className="flex items-center gap-2 text-xs font-mono max-w-full">
                <span className="hidden sm:flex items-center gap-2">
                  {["——", "——", "——"].map((d, i) => <span key={i} style={{ color: EDGE }}>{d}</span>)}
                </span>
                <span className="px-4 py-2 rounded-xl font-bold mx-2 text-center"
                  style={{ background: `${FUSE_COLOR}20`, color: FUSE_COLOR, border: `1px solid ${FUSE_COLOR}60` }}>
                  QGXGF-CR · Cross-Silicon Fusion
                </span>
                <span className="hidden sm:flex items-center gap-2">
                  {["——", "——", "——"].map((d, i) => <span key={i} style={{ color: EDGE }}>{d}</span>)}
                </span>
              </div>
            </div>

            <div className="flex justify-center">
              <div className="flex flex-col items-center gap-2">
                <div className="text-xs font-mono text-gray-500">↓</div>
                <div className="px-6 py-3 rounded-xl font-bold font-mono text-sm"
                  style={{ background: `${FUSE_COLOR}15`, color: FUSE_COLOR, border: `1px solid ${FUSE_COLOR}` }}>
                  QGXSD-CR — Quadradisic Execution Declaration
                </div>
                <div className="text-xs font-mono text-gray-500 mt-1">
                  H(QGXGF) = HMAC(site-key, canon({"{QGXAR.τ, QGXCU.τ, QGXRO.τ, QGXGA.τ, QGXSI}"}))
                </div>
              </div>
            </div>
          </div>

          <div className="border-t px-6 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs" style={{ borderColor: EDGE }}>
            {[
              { icon: Lock,  title: "Silicon-agnostic audit",    body: "Auditors call QGXSD-CR regardless of which chips ran. The receipt is valid whether the site has one Pi or a 1000-GPU cluster." },
              { icon: BarChart3, title: "Compute-elastic governance", body: "Add a GPU node; QGXGF-CR automatically incorporates its QGXCU-CR receipts. Remove it; the chain narrows. No re-architecture." },
              { icon: AlertTriangle, title: "Cross-tier tamper detection", body: "If the Pi data and the HPC inference diverge (data substitution attack), QGXGF-CR fails to verify — the fusion chain detects the split." },
            ].map(s => (
              <div key={s.title} className="flex gap-3">
                <s.icon size={13} style={{ color: FUSE_COLOR, flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div className="font-bold text-gray-300 mb-1">{s.title}</div>
                  <div className="text-gray-500 leading-relaxed">{s.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Use-Case Matrix ───────────────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: FUSE_COLOR }}>03</span> &nbsp; Vertical Use-Case Matrix
        </h2>
        <div className="space-y-4 mb-10">
          {USE_CASES.map(uc => (
            <div key={uc.title} className="rounded-2xl border overflow-hidden" style={{ borderColor: `${uc.color}40`, background: CARD }}>
              <div className="flex items-center gap-2 px-5 py-3 border-b" style={{ borderColor: `${uc.color}25`, background: `${uc.color}08` }}>
                <div className="w-2 h-2 rounded-full" style={{ background: uc.color }} />
                <span className="font-bold text-sm">{uc.title}</span>
                <div className="ml-auto flex flex-wrap gap-1">
                  {uc.regs.map(r => (
                    <span key={r} className="text-xs px-1.5 py-0.5 rounded font-mono"
                      style={{ background: `${uc.color}18`, color: uc.color }}>{r.split(" ")[0]}</span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-px" style={{ background: EDGE }}>
                {[
                  { label: "Pi / Edge", content: uc.pi, color: PI_COLOR },
                  { label: "HPC / Cloud", content: uc.hpc, color: HPC_COLOR },
                  { label: "QGXGF Fusion", content: uc.fusion, color: FUSE_COLOR },
                ].map(col => (
                  <div key={col.label} style={{ background: CARD, padding: "1rem" }}>
                    <div className="text-xs font-bold mb-2" style={{ color: col.color }}>{col.label}</div>
                    <div className="text-xs text-gray-400 leading-relaxed">{col.content}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* ── Compute Budget Selector ───────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: FUSE_COLOR }}>04</span> &nbsp; Compute Budget → Governance Path (QGXRM-CR)
        </h2>
        <div className="rounded-2xl border mb-10 overflow-hidden" style={{ borderColor: EDGE, background: CARD }}>
          <div className="px-6 py-4 border-b" style={{ borderColor: EDGE }}>
            <p className="text-sm text-gray-400">
              <strong className="text-white">QGXRM-CR</strong> (Resource-Managed Attestation) selects the optimal
              governance execution path for the available power and compute budget — automatically, at runtime.
            </p>
          </div>
          <div className="p-4 space-y-2">
            {BUDGETS.map((b, i) => (
              <button key={i} onClick={() => setActiveBudget(activeBudget === i ? null : i)}
                className="w-full text-left px-4 py-3 rounded-xl border transition-all"
                style={{ background: activeBudget === i ? `${b.color}12` : BG, borderColor: activeBudget === i ? b.color : EDGE }}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: b.color }} />
                  <span className="text-sm font-bold text-gray-300">{b.label}</span>
                  {activeBudget === i && (
                    <div className="w-full pl-5 text-xs font-mono break-words" style={{ color: b.color }}>{b.path}</div>
                  )}
                  {activeBudget !== i && (
                    <ChevronRight size={13} className="ml-auto text-slate-400" />
                  )}
                </div>
              </button>
            ))}
          </div>
          <div className="border-t px-6 py-3 text-xs text-gray-500" style={{ borderColor: EDGE }}>
            QGXRM-CR monitors FLOPS, wattage, and thermal headroom. If a GPU node drops out, governance
            automatically falls back to the next available tier — chain continuity is never broken.
          </div>
        </div>

        {/* ── API Reference: /api/qgx/compute-path ─────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: FUSE_COLOR }}>05</span> &nbsp; API Reference — <span className="font-mono" style={{ color: HPC_COLOR }}>POST /api/qgx/compute-path</span>
        </h2>
        <div className="rounded-2xl border mb-10 overflow-hidden" style={{ borderColor: `${HPC_COLOR}50`, background: CARD }}>
          {/* Header */}
          <div className="flex flex-wrap items-center gap-3 px-6 py-4 border-b"
            style={{ borderColor: `${HPC_COLOR}25`, background: `${HPC_COLOR}0a` }}>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded"
              style={{ background: `${HPC_COLOR}22`, color: HPC_COLOR }}>QGXRM-CR</span>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded"
              style={{ background: `${HPC_COLOR}22`, color: HPC_COLOR }}>GP-#1578</span>
            <span className="text-xs text-gray-400">
              Resource-Managed Attestation — query the optimal governance path from any pipeline
            </span>
            <span className="ml-auto text-xs px-2 py-0.5 rounded border font-mono"
              style={{ borderColor: EDGE, color: "#94a3b8" }}>Auth: X-Admin-Key or Clerk superAdmin JWT</span>
          </div>

          {/* Schema + curl examples */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 divide-y lg:divide-y-0 lg:divide-x"
            style={{ borderColor: EDGE }}>
            <div className="p-6">
              <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Request body</div>
              <pre className="text-xs font-mono rounded-lg p-4 leading-relaxed overflow-x-auto"
                style={{ background: BG, border: `1px solid ${EDGE}`, color: "#e2e8f0" }}>{`{
  "wattage":  number,          // positive, watts
  "chipArch": "arm"            // explicit ARM/Pi path
            | "cuda"           // NVIDIA CUDA path
            | "rocm"           // AMD ROCm path
            | "gaudi"          // Intel Gaudi path
            | "auto"           // QGXRM-CR selects by wattage
}`}</pre>

              <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 mt-5">Response</div>
              <pre className="text-xs font-mono rounded-lg p-4 leading-relaxed overflow-x-auto"
                style={{ background: BG, border: `1px solid ${EDGE}`, color: "#e2e8f0" }}>{`{
  "receipt":  "QGXAR-CR" | "QGXCU-CR"
            | "QGXRO-CR" | "QGXGA-CR",
  "fallback": string[],        // ranked fallback chain
  "rationale": string,         // human-readable path reason
  "qgxrm": {
    "receipt": "QGXRM-CR",
    "gp":      "GP-#1578",
    "pcm":     "PCM-DCCCCVIII",
    "wattage": number,
    "chipArch": string,
    "hmac":    string,         // HMAC-SHA256 of decision
    "ts":      string          // ISO-8601 timestamp
  }
}`}</pre>
            </div>

            {/* curl examples */}
            <div className="p-6">
              <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">curl examples</div>

              <div className="text-xs font-bold mb-2" style={{ color: PI_COLOR }}>Edge / Pi (auto-select, 7 W)</div>
              <pre className="text-xs font-mono rounded-lg p-3 mb-4 leading-relaxed overflow-x-auto"
                style={{ background: BG, border: `1px solid ${EDGE}`, color: "#e2e8f0" }}>{`curl -s -X POST https://your-domain/api/qgx/compute-path \\
  -H "Content-Type: application/json" \\
  -H "X-Admin-Key: $ADMIN_KEY" \\
  -d '{"wattage": 7, "chipArch": "auto"}' | jq .`}</pre>

              <div className="text-xs font-bold mb-2" style={{ color: NV_COLOR }}>HPC node (CUDA explicit, 700 W)</div>
              <pre className="text-xs font-mono rounded-lg p-3 mb-4 leading-relaxed overflow-x-auto"
                style={{ background: BG, border: `1px solid ${EDGE}`, color: "#e2e8f0" }}>{`curl -s -X POST https://your-domain/api/qgx/compute-path \\
  -H "Content-Type: application/json" \\
  -H "X-Admin-Key: $ADMIN_KEY" \\
  -d '{"wattage": 700, "chipArch": "cuda"}' | jq .`}</pre>

              <div className="text-xs font-bold mb-2" style={{ color: AMD_COLOR }}>Sovereign AI run (ROCm explicit, 750 W)</div>
              <pre className="text-xs font-mono rounded-lg p-3 leading-relaxed overflow-x-auto"
                style={{ background: BG, border: `1px solid ${EDGE}`, color: "#e2e8f0" }}>{`curl -s -X POST https://your-domain/api/qgx/compute-path \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $CLERK_TOKEN" \\
  -d '{"wattage": 750, "chipArch": "rocm"}' | jq .`}</pre>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t px-6 py-3 text-xs text-gray-500 flex flex-wrap gap-4" style={{ borderColor: EDGE }}>
            <span>
              <strong className="text-gray-300">CI/CD integration:</strong>{" "}
              call this endpoint before each HPC job submission to receive the authoritative receipt
              code to embed in your pipeline's governance manifest.
            </span>
            <span>
              <strong className="text-gray-300">Fallback semantics:</strong>{" "}
              if the primary receipt type is unavailable at runtime, QGXRM-CR automatically selects
              the next tier in the fallback array — chain continuity is never broken.
            </span>
          </div>
        </div>

        {/* ── MPI + Training governance ────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: FUSE_COLOR }}>06</span> &nbsp; MPI-Parallel + Training-Bound Governance
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-10">
          {/* QGXMP */}
          <div className="rounded-2xl border p-6" style={{ borderColor: `${NV_COLOR}40`, background: CARD }}>
            <div className="flex items-center gap-2 mb-3">
              <Network size={14} style={{ color: NV_COLOR }} />
              <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">QGXMP-CR — MPI-Parallel Governance</span>
            </div>
            <p className="text-xs text-gray-400 mb-4 leading-relaxed">
              Distributed CRTA across HPC nodes. Each MPI rank computes its shard receipt; the rank-0
              process runs QGXMP-CR to reduce all shard τ_n into one cluster-level head. Latency:
              dominated by MPI_Allreduce — typically &lt; 10 µs on InfiniBand.
            </p>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              {["Rank 0\nQGXCU-CR", "Rank 1\nQGXCU-CR", "Rank N\nQGXCU-CR"].map((r, i) => (
                <div key={i} className="px-2 py-2 rounded font-mono" style={{ background: BG, color: NV_COLOR, border: `1px solid ${NV_COLOR}30` }}>
                  {r.split("\n").map((l, j) => <div key={j}>{l}</div>)}
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-center gap-2 text-xs font-mono text-gray-500">
              <span>MPI_Allreduce</span>
              <ChevronRight size={10} />
              <span style={{ color: NV_COLOR }}>QGXMP-CR cluster τ</span>
            </div>
          </div>

          {/* QGXTB */}
          <div className="rounded-2xl border p-6" style={{ borderColor: `${AMD_COLOR}40`, background: CARD }}>
            <div className="flex items-center gap-2 mb-3">
              <BatteryCharging size={14} style={{ color: AMD_COLOR }} />
              <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">QGXTB-CR — Training-Bound Attestation</span>
            </div>
            <p className="text-xs text-gray-400 mb-4 leading-relaxed">
              AI model training runs are governed epoch-by-epoch. QGXTB-CR issues a receipt at each
              checkpoint: model weights hash + gradient norm + loss + epoch sequence, all HMAC-chained.
              The training run's provenance is cryptographically sealed before the model ships.
            </p>
            <div className="space-y-2 text-xs font-mono">
              {["Epoch 1 — loss=2.41 · weights H=0xa3f2…", "Epoch 2 — loss=1.87 · weights H=0xc914…", "Epoch N — loss=0.24 · QGXTB-CR final"].map((e, i) => (
                <div key={i} className="flex items-center gap-2 px-3 py-1.5 rounded" style={{ background: BG, border: `1px solid ${EDGE}` }}>
                  <CheckCircle2 size={9} style={{ color: AMD_COLOR }} />
                  <span className="text-gray-400">{e}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 text-xs text-gray-500">
              Compliant with NIST AI RMF 2.0 MEASURE 2.6 — model provenance documented before deployment.
            </div>
          </div>
        </div>

        {/* ── Invention Strip ───────────────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: FUSE_COLOR }}>07</span> &nbsp; FAM-QGX Patent Chain — 10 Inventions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
          {QGX_INVENTIONS.map(inv => (
            <div key={inv.code} className="rounded-xl p-4 border" style={{ background: BG, borderColor: `${inv.color}40` }}>
              <div className="text-xs font-mono font-bold mb-1" style={{ color: inv.color }}>{inv.code}</div>
              <div className="text-xs text-gray-300 font-medium mb-2 leading-snug">{inv.title}</div>
              <div className="text-xs font-mono text-slate-400">{inv.gp}</div>
              <div className="text-xs font-mono text-slate-400">{inv.pcm}</div>
              <div className="mt-2 flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#4ade80" }} />
                <span className="text-xs font-mono" style={{ color: "#4ade80" }}>submitted</span>
              </div>
            </div>
          ))}
        </div>

        {/* Terminal chain */}
        <div className="rounded-xl border px-5 py-4" style={{ background: CARD, borderColor: `${FUSE_COLOR}40` }}>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono mb-2">
            <span className="text-gray-500">Execution chain:</span>
            {QGX_INVENTIONS.map((inv, i) => (
              <span key={inv.code} className="flex items-center gap-1">
                <span className="px-2 py-0.5 rounded" style={{ background: `${inv.color}18`, color: inv.color }}>{inv.code}</span>
                {i < QGX_INVENTIONS.length - 1 && <ChevronRight size={9} style={{ color: "#374151" }} />}
              </span>
            ))}
          </div>
          <div className="text-xs text-gray-500">
            QGXSD-CR is the terminal receipt — every chip-tier τ_n is bound into its HMAC chain.
            Security reduces to HMAC-SHA256 pseudorandomness on every supported silicon target.
            Zero third-party IP: the NEON, CUDA, HIP, and TPC paths are all native implementations
            of the same RFC 2104 HMAC construction used in CRTA #01.
          </div>
        </div>

        {/* Integration note */}
        <div className="mt-6 rounded-xl border px-5 py-4 flex flex-wrap gap-4 items-center" style={{ background: CARD, borderColor: EDGE }}>
          <Globe size={14} style={{ color: FUSE_COLOR }} />
          <div className="text-xs text-gray-400">
            <strong className="text-white">Bridges to FAM-VSF:</strong> QGXSD-CR plugs into the Sovereign Site Composer
            as a compute-tier sub-receipt. A nuclear site with both Pi sensors and a GPU inference cluster
            routes through QGXGF-CR → VSFGF-CR → VSFSD-CR: one site declaration, every chip, every chain.
          </div>
          <a href="/sovereign-site-composer" className="ml-auto text-xs font-bold px-3 py-1.5 rounded-lg"
            style={{ background: `${FUSE_COLOR}20`, color: FUSE_COLOR, border: `1px solid ${FUSE_COLOR}60` }}>
            Open Site Composer →
          </a>
        </div>

      </div>
    </div>
  );
}
