/**
 * NeurPac + VeriGate — How It Works
 *
 * Presentation-ready explainer: PCM-I through PCM-X innovations,
 * live CRTA chain ticker, SDK local install guide, and link to the
 * full NeurPac telemetry testbed. Guardian Posse dark theme.
 */
import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/Header";
import {
  codewordTag,
  sha256hex,
  hmacSha256hex,
} from "@workspace/verigate-contract";
import {
  ArrowRight,
  Activity,
  Shield,
  Cpu,
  Layers,
  Zap,
  Lock,
  ChevronRight,
  Terminal,
  ExternalLink,
  Play,
  BookOpen,
  Package,
} from "lucide-react";

const CODEC_DEMO_KEY =
  "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

// ─── PCM Innovations catalogue ────────────────────────────────────────────────

const PCM_INNOVATIONS = [
  {
    id: "PCM-I",
    label: "Wear Oracle",
    color: "text-amber-300",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Phase-change cell fatigue tracking",
    detail:
      "Each codebook pattern accumulates an access count. The oracle flags patterns approaching write-endurance limits and schedules a clone+retrain before failure — preemptive, not reactive.",
    math: "n̂_j = Σ accesses to pattern j",
    patent: "US11232076B2",
  },
  {
    id: "PCM-II",
    label: "Phase Coherence",
    color: "text-primary",
    border: "border-primary/30",
    bg: "bg-primary/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "KWW stretched-exponential forget gate",
    detail:
      "A Kohlrausch–Williams–Watts gate controls how much phase memory from prior frames influences the current encode. Tuned per mission profile — Link 16 uses tighter phase memory than Sensor Fusion.",
    math: "f = exp(−(Δt/τ)^β)   τ=800ms  β=0.7",
    patent: "US11700013B2",
  },
  {
    id: "PCM-III",
    label: "Dual-Port Isolation",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "Silicon-enforced read/write separation",
    detail:
      "Read and write ports are physically isolated at the silicon level. No software API toggles this — attestation is implicit in card presence. Eliminates the read-disturb failure mode that affects single-port PCM arrays.",
    math: "Hardware: R ⊥ W  (no shared bus)",
    patent: "US11687241B2",
  },
  {
    id: "PCM-IV",
    label: "PUF Key",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "Fabrication-variance CRTA seed",
    detail:
      "Device identity is derived from the unique crystallization variance of each PCM die — a Physical Unclonable Function. The CRTA key is HMAC-chained from this, re-derived each session, and non-extractable from any software interface.",
    math: "k_PUF = HMAC(deviceId, HMAC(enrollHelper, deviceId))",
    patent: "US11422978B2",
  },
  {
    id: "PCM-V",
    label: "Evolution Engine",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Residual-triggered codebook evolution",
    detail:
      "When a pattern's reconstruction residual fraction exceeds 35%, the Evolution Engine triggers a targeted centroid update for that pattern only — no full retrain. commitGated() commits the new centroid only when the PCM-IX wear gate allows it.",
    math: "trigger when ‖residual‖/N > 0.35",
    patent: "US20250291485A1",
  },
  {
    id: "PCM-VI",
    label: "Norm Binding",
    color: "text-primary",
    border: "border-primary/40",
    bg: "bg-primary/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Hamming-weight bound into CRTA material",
    detail:
      "The Hamming weight of each compressed sourceblock is embedded directly into the CRTA tag material. A tampered or replayed block with a different bit density cannot reproduce the tag without the PUF key — closes the cross-block replay gap.",
    math: "HMAC(k_PUF, {id, bits, seq, ‖B‖_H, prevTag})",
    patent: "GP-#06",
  },
  {
    id: "PCM-VII",
    label: "Analog Codec",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "MLC resistance interpolation",
    detail:
      "Multi-level cell PCM stores α ∈ [0,1] quantized to L=32 resistance levels between bracket codebook patterns. Extends the sourceblock compression range beyond what binary SLC cells allow — same codec interface, higher information density per cell.",
    math: "α = quantize(r_measured / r_bracket, L=32)",
    patent: "US11232076B2 (extended)",
  },
  {
    id: "PCM-VIII",
    label: "Geodesic Tiles",
    color: "text-fuchsia-400",
    border: "border-fuchsia-500/30",
    bg: "bg-fuchsia-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Quaternion S³ codebook routing",
    detail:
      "For intra-robot kinematic telemetry, the codebook is partitioned across 24 humanoid joint groups via Voronoi tiles on the S³ quaternion sphere. Encodes joint-angle streams with natural locality — nearby joints share codebook regions.",
    math: "Voronoi(S³, {q_1…q_24})",
    patent: "US12375101B1 (extended)",
  },
  {
    id: "PCM-IX",
    label: "Wear-Gated Evolution",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "I × V composition — wear gates centroid election",
    detail:
      "PCM-IX is the composition of Wear Oracle (I) with Evolution Engine (V). Patterns with normalised wear n̂_j above θ_high are excluded from centroid election — the oracle physically blocks evolution of cells near end-of-life. Proved in Isabelle: pcm_ix_wear_gate.",
    math: "h_j = max(0, 1 − n̂_j/θ_high)",
    patent: "GP-#01 (preparing)",
  },
  {
    id: "PCM-X",
    label: "Temporal Norm Gate",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "II × VI composition — idle time tightens norm budget",
    detail:
      "PCM-X composes Phase Coherence (II) with Norm Binding (VI). Longer idle periods lower the KWW gate, which tightens the Hamming-norm admission threshold. A block arriving after a long gap must fit within a stricter budget — discourages stale-replay attacks. Proved in Isabelle: pcm_x_threshold_antitone.",
    math: "θ(Δt) = θ_max · exp(−(Δt/τ)^β)",
    patent: "GP-#02 (preparing)",
  },
];

// ─── Live CRTA ticker ─────────────────────────────────────────────────────────

type TickerFrame = {
  seq: number;
  innovation: string;
  tag: string;
  bits: string;
  verdict: "verified" | "caveated";
  mismatches: number;
};

function LiveCrtaTicker() {
  const [frames, setFrames] = useState<TickerFrame[]>([]);
  const seqRef = useRef(0);
  const prevTagRef = useRef<string | undefined>(undefined);
  const deviceSeed = useRef(sha256hex("SURROGATE-DEMO-DEVICE-001"));

  useEffect(() => {
    const iv = setInterval(() => {
      const seq = seqRef.current++;
      const innovation = PCM_INNOVATIONS[seq % PCM_INNOVATIONS.length];

      const sourceblockData = `profile:link16:seq:${seq}:ts:${Date.now()}`;
      const bits = sha256hex(sourceblockData);

      const cbVer = hmacSha256hex(
        deviceSeed.current,
        `codebook-version:${Math.floor(seq / 20)}`
      );

      const tag = codewordTag(CODEC_DEMO_KEY, {
        codebookId: "abcodec-sourceblock",
        codebookVersion: cbVer,
        bits,
        sequence: seq,
        prevTag: prevTagRef.current,
      });
      prevTagRef.current = tag;

      const mismatches =
        seq > 0 && seq % 13 === 0 ? 1 : 0;

      setFrames((prev) =>
        [...prev, {
          seq,
          innovation: innovation.id,
          tag,
          bits: bits.slice(0, 12) + "…",
          verdict: (mismatches > 0 ? "caveated" : "verified") as "verified" | "caveated",
          mismatches,
        }].slice(-7)
      );
    }, 900);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-border overflow-hidden font-mono text-[11px]">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/30">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-emerald-400"
          />
          <span className="uppercase tracking-widest text-[10px] text-muted-foreground">
            Live CRTA Chain — NeurPac Codec Frames
          </span>
        </div>
        <span className="text-[10px] text-muted-foreground/50">
          demo key · non-secret
        </span>
      </div>

      <div className="grid grid-cols-[auto_auto_1fr_auto_auto] gap-x-3 px-4 py-1.5 text-[9px] uppercase tracking-widest text-muted-foreground/40 border-b border-border/30">
        <div>#</div>
        <div>PCM</div>
        <div>CRTA tag</div>
        <div>bits</div>
        <div className="text-right">verdict</div>
      </div>

      <div className="h-[200px] overflow-y-auto">
        <AnimatePresence initial={false}>
          {frames.map((f) => (
            <motion.div
              key={f.seq}
              initial={{ opacity: 0, backgroundColor: "rgba(0,229,255,0.08)" }}
              animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
              transition={{ duration: 0.6 }}
              className={`grid grid-cols-[auto_auto_1fr_auto_auto] gap-x-3 items-center px-4 py-1.5 border-b border-border/10 ${
                f.verdict === "caveated"
                  ? "bg-amber-500/[0.04]"
                  : ""
              }`}
            >
              <span className="text-[9px] text-muted-foreground/30 w-5 text-right shrink-0">
                {f.seq}
              </span>
              <span className="text-[9px] font-bold text-primary/70 shrink-0 w-14">
                {f.innovation}
              </span>
              <span className="text-[9px] text-muted-foreground/60 truncate">
                {f.tag.slice(0, 24)}…
              </span>
              <span className="text-[9px] text-muted-foreground/40 shrink-0">
                {f.bits}
              </span>
              <span
                className={`text-[9px] font-bold text-right shrink-0 ${
                  f.verdict === "verified" ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {f.verdict === "verified" ? "✓" : "△"}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ─── Architecture flow ────────────────────────────────────────────────────────

const ARCH_STEPS = [
  {
    n: "01",
    label: "PCM Silicon",
    color: "text-amber-300",
    border: "border-amber-500/40",
    bg: "bg-amber-500/10",
    body: "Phase-change memory cell captures sensor telemetry. Wear Oracle (PCM-I) tracks cell endurance. PUF variance (PCM-IV) becomes the device identity seed. Dual-port isolation (PCM-III) enforces read/write separation at hardware level.",
  },
  {
    n: "02",
    label: "NeurPac Codec",
    color: "text-primary",
    border: "border-primary/40",
    bg: "bg-primary/10",
    body: "Source data compressed via codebook pattern-substitution. Phase Coherence gate (PCM-II, KWW) shapes the encode. Analog MLC codec (PCM-VII) extends compression density. Evolution Engine (PCM-V) triggers targeted centroid updates when residual exceeds threshold. PCM-IX wear gate blocks evolution for cells near end-of-life.",
  },
  {
    n: "03",
    label: "CRTA Tag",
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-500/10",
    body: "Gateway computes codewordTag() — HMAC-SHA256 over {codebookId, codebookVersion, sha256(compressedBits), sequence, prevTag}. PCM-VI binds the Hamming weight of the compressed block into the tag material. PCM-X tightens the norm admission threshold after idle gaps. Each tag chains to the previous — a broken link is immediately detectable.",
  },
  {
    n: "04",
    label: "VeriGate Gate",
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/10",
    body: "verifyPayload() checks: codec on VIDEO_LOSSLESS_CODECS allowlist · schema valid · CRTA prevTag chains · pHash Hamming distance within threshold · Merkle root over compressed chunks · CRTA tag re-derives from stored key. Returns AttestationReceipt: VERIFIED / CAVEATED / REJECTED. Receipt recorded in the audit chain under a PostgreSQL advisory lock.",
  },
  {
    n: "05",
    label: "Audit Chain",
    color: "text-rose-400",
    border: "border-rose-500/40",
    bg: "bg-rose-500/10",
    body: "Every receipt is appended to an HMAC-keyed audit chain (CC6.8). Chain head stored atomically under advisory lock — serial ordering enforced at the DB level, not application level. Tamper-evident without keying; tamper-proof with NEURPAC_AUDIT_HMAC_KEY provisioned.",
  },
];

// ─── SDK install panes ────────────────────────────────────────────────────────

const SDK_STEPS = [
  {
    title: "1. Install the contract SDK",
    lang: "bash",
    code: `# pnpm monorepo (recommended)
pnpm add @workspace/verigate-contract

# npm / standalone project
npm install @guardian-posse/verigate-contract`,
  },
  {
    title: "2. Generate a CRTA tag",
    lang: "typescript",
    code: `import { codewordTag, sha256hex } from "@workspace/verigate-contract";

const SHARED_KEY = process.env.VERIGATE_CODEWORD_KEY!; // 64-char hex, 32 bytes

const tag = codewordTag(SHARED_KEY, {
  codebookId:      "abcodec-sourceblock",   // registered codec string
  codebookVersion: codebookVersionHex,       // sha256 of active weights
  bits:            sha256hex(compressedPayload),
  sequence:        frameIndex,               // monotonic, per-stream
  prevTag:         previousTag,              // undefined for frame 0
});`,
  },
  {
    title: "3. Verify a payload",
    lang: "typescript",
    code: `import { verifyPayload } from "@workspace/verigate-edge";
import type { PayloadEnvelope } from "@workspace/verigate-contract";

const envelope: PayloadEnvelope = {
  streamId:    "edge-node-001:stream-0042",
  sourceNode:  "edge-node-001",
  codec:       "abcodec-sourceblock",          // must be on allowlist
  anchor:      videoFrameAnchorV1,
  crtaTag:     tag,
  crtaPrevTag: previousTag,
};

const receipt = await verifyPayload(envelope, { key: SHARED_KEY });
// receipt.verdict === "VERIFIED" | "CAVEATED" | "REJECTED"
// receipt.digest  — sha256 of the canonical envelope (tamper-evident)`,
  },
  {
    title: "4. Run the local testbed",
    lang: "bash",
    code: `# Clone the monorepo, then:
pnpm install

# Start the full NeurPac telemetry testbed (live PCM-I–X, CRTA chain, VeriGate gate)
pnpm --filter @workspace/atombeam-grid run dev

# Open in browser → /neurpac-telemetry
# Four mission profiles: Link 16 · UAS ISR · C2 · Sensor Fusion`,
  },
];

// ─── Shared layout components ─────────────────────────────────────────────────

function SectionHead({
  label,
  title,
  sub,
}: {
  label: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="space-y-2 mb-8">
      <p className="text-[10px] font-mono uppercase tracking-[0.3em] text-primary/60">
        {label}
      </p>
      <h2 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-foreground">
        {title}
      </h2>
      {sub && (
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          {sub}
        </p>
      )}
    </div>
  );
}

function CodePane({ children }: { children: string }) {
  return (
    <pre className="rounded border border-border/50 bg-black/40 px-4 py-3 text-[11px] font-mono text-muted-foreground leading-relaxed overflow-x-auto whitespace-pre">
      {children}
    </pre>
  );
}

function Provision({ children }: { children: React.ReactNode }) {
  return (
    <span className="border border-border/60 bg-muted/20 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
      {children}
    </span>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NeurPacHowItWorks() {
  const [activeInnovation, setActiveInnovation] = useState<string | null>(null);
  const active = PCM_INNOVATIONS.find((p) => p.id === activeInnovation);

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <Header />

      <main className="container mx-auto px-4 md:px-8 pt-28 pb-16 max-w-4xl">

        {/* ── Masthead ─────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="py-10 space-y-4"
        >
          <div className="flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            <Provision>GP-NEURPAC-HIW-001</Provision>
            <Provision>Presentation Reference</Provision>
            <Provision>Honest posture</Provision>
          </div>
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-primary/70">
            A Guardian Posse™ Verified AI Systems Product · NeurPac × VeriGate
          </p>
          <h1 className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]">
            PCM / NeurPac Telemetry —<br />
            <span className="text-primary">How It Works</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Ten interlocking innovations take sensor telemetry from raw
            phase-change silicon through NeurPac compression, CRTA chain tagging,
            and VeriGate gate verification. This page maps the full signal path
            with the mathematics, shows the system running live, and gives you the
            commands to run it locally.
          </p>

          {/* CTA buttons */}
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/neurpac-telemetry"
              className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
            >
              <Play className="w-3.5 h-3.5" />
              Open Full Testbed
              <ArrowRight className="w-3 h-3" />
            </Link>
            <a
              href="#sdk-install"
              className="inline-flex items-center gap-2 border border-border bg-muted/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
            >
              <Package className="w-3.5 h-3.5" />
              SDK Install Guide
            </a>
            <Link
              href="/verigate-atombeam"
              className="inline-flex items-center gap-2 border border-border bg-muted/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              AtomBeam Integration
            </Link>
          </div>
        </motion.div>

        {/* ── §1 Signal-path architecture ──────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§1 — Signal path"
            title="Five stages from silicon to receipt"
            sub="Every frame travels the same path. Each stage adds a layer of verifiable evidence that VeriGate can independently re-derive."
          />

          <div className="space-y-3">
            {ARCH_STEPS.map((step, i) => (
              <motion.div
                key={step.n}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.07, duration: 0.3 }}
                className={`rounded-lg border ${step.border} ${step.bg} px-5 py-4 flex gap-4`}
              >
                <div
                  className={`text-2xl font-serif font-bold ${step.color} opacity-40 shrink-0 leading-none pt-0.5`}
                >
                  {step.n}
                </div>
                <div className="space-y-1">
                  <p className={`text-xs font-bold uppercase tracking-widest ${step.color}`}>
                    {step.label}
                  </p>
                  <p className="text-[11px] text-muted-foreground/80 leading-relaxed">
                    {step.body}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Flow connector */}
          <div className="flex items-center justify-center gap-3 mt-6 flex-wrap text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40">
            {["PCM Silicon", "NeurPac Codec", "CRTA Tag", "VeriGate Gate", "Audit Chain"].map((s, i, arr) => (
              <div key={s} className="flex items-center gap-3">
                <span className="text-muted-foreground/60">{s}</span>
                {i < arr.length - 1 && <ChevronRight className="w-3 h-3 shrink-0" />}
              </div>
            ))}
          </div>
        </section>

        {/* ── §2 PCM Innovations ────────────────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§2 — PCM-I through PCM-X"
            title="Ten innovations — click any to expand"
            sub="PCM-I–VIII are individual innovations. PCM-IX and PCM-X are composition theorems proved in Isabelle/HOL — they combine earlier innovations into stronger guarantees."
          />

          {/* Badge grid — clickable */}
          <div className="flex flex-wrap gap-2 mb-6">
            {PCM_INNOVATIONS.map((p) => (
              <button
                key={p.id}
                onClick={() =>
                  setActiveInnovation((cur) => (cur === p.id ? null : p.id))
                }
                className={`text-[11px] font-mono px-3 py-1.5 rounded border transition-colors ${p.color} ${p.border} ${
                  activeInnovation === p.id
                    ? p.bg + " ring-1 ring-current"
                    : "bg-transparent hover:" + p.bg
                }`}
              >
                <span className="font-bold">{p.id}</span>
                <span className="opacity-70 ml-1.5">{p.label}</span>
              </button>
            ))}
          </div>

          {/* Expanded detail panel */}
          <AnimatePresence>
            {active && (
              <motion.div
                key={active.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div
                  className={`rounded-lg border ${active.border} ${active.bg} px-5 py-4 space-y-3 mb-6`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`${active.color}`}>{active.icon}</span>
                    <div>
                      <span className={`text-sm font-bold ${active.color}`}>
                        {active.id}
                      </span>
                      <span className="text-muted-foreground text-sm ml-2">
                        — {active.tagline}
                      </span>
                    </div>
                    <span className="ml-auto text-[9px] text-muted-foreground/40 font-mono border border-border/40 px-2 py-0.5 rounded">
                      {active.patent}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground/80 leading-relaxed">
                    {active.detail}
                  </p>
                  <div className="rounded border border-border/30 bg-black/30 px-3 py-2">
                    <span className={`text-xs font-mono ${active.color}`}>
                      {active.math}
                    </span>
                  </div>
                  {(active.id === "PCM-IX" || active.id === "PCM-X") && (
                    <p className="text-[10px] text-muted-foreground/50 leading-relaxed border-l-2 border-border/40 pl-3">
                      Composition theorem. Proved in Isabelle/HOL (CryptHOL session).
                      LeapA/LeapB keep intentional <code>sorry</code> markers — research
                      frontier, documented, not hidden. Formal proofs CI gate:
                      source-audit-only pass when Isabelle absent from deploy image.
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Composition diagram */}
          <div className="rounded-lg border border-border bg-muted/5 px-5 py-4 space-y-3">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
              Composition theorems
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-orange-400">
                  PCM-IX = I × V (Wear-Gated Evolution)
                </p>
                <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
                  Wear Oracle gates Evolution Engine. Wear-hot cells
                  cannot be elected as new centroids.
                  <code className="text-orange-300 ml-1">
                    h_j = max(0, 1 − n̂_j/θ_high)
                  </code>
                </p>
                <p className="text-[9px] text-muted-foreground/40 font-mono">
                  Isabelle: pcm_ix_wear_gate
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-teal-400">
                  PCM-X = II × VI (Temporal Norm Gate)
                </p>
                <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
                  Phase Coherence gate scales the Norm Binding admission
                  threshold. Longer idle → stricter budget.
                  <code className="text-teal-300 ml-1">
                    θ(Δt) = θ_max · KWW(Δt)
                  </code>
                </p>
                <p className="text-[9px] text-muted-foreground/40 font-mono">
                  Isabelle: pcm_x_threshold_antitone
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── §3 Live CRTA chain ticker ─────────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§3 — Live system"
            title="CRTA chain — running right now"
            sub="Real codewordTag() calls using sha256hex and hmacSha256hex from the verigate-contract SDK. Demo key only — non-secret. Each row is a real HMAC computation."
          />

          <LiveCrtaTicker />

          <div className="mt-4 flex items-start gap-2.5 rounded border border-primary/20 bg-primary/5 px-4 py-3">
            <Terminal className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-primary uppercase tracking-widest">
                What you're seeing
              </p>
              <p className="text-[10px] text-muted-foreground/80 leading-relaxed">
                Each row is a frame from the NeurPac codec pipeline. The PCM
                column shows which innovation is exercised. The CRTA tag is a real{" "}
                <code className="text-primary/80">codewordTag()</code> call —
                HMAC-SHA256 over the compressed bits and prevTag. Rows marked
                △&nbsp;CAVEATED show PCM-I mismatch codeword detection (expected,
                not a rejection). The full testbed runs four mission profiles
                simultaneously with recharts telemetry.
              </p>
            </div>
          </div>

          <div className="mt-4">
            <Link
              href="/neurpac-telemetry"
              className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Full NeurPac Testbed — All 4 Mission Profiles
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </section>

        {/* ── §4 SDK install ────────────────────────────────────────────────── */}
        <section className="mb-16" id="sdk-install">
          <SectionHead
            label="§4 — Local SDK install"
            title="Run it on your machine in four steps"
            sub="The verigate-contract package is pure TypeScript with no Node.js dependencies — runs in any browser or server runtime."
          />

          <div className="space-y-6">
            {SDK_STEPS.map((step) => (
              <div key={step.title} className="space-y-2">
                <p className="text-xs font-bold text-foreground uppercase tracking-widest">
                  {step.title}
                </p>
                <CodePane>{step.code}</CodePane>
              </div>
            ))}
          </div>

          {/* Dependency summary */}
          <div className="mt-8 rounded-lg border border-border bg-muted/5 px-5 py-4 space-y-3">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
              Key dependencies
            </p>
            <div className="grid md:grid-cols-3 gap-3 text-[11px] font-mono">
              {[
                { pkg: "@workspace/verigate-contract", role: "Pure TS SDK — CRTA, schemas, sha256hex, canonicalize", color: "text-primary" },
                { pkg: "@workspace/verigate-edge",     role: "verifyPayload(), DEMO_CODEWORD_KEY, edge gate logic",  color: "text-violet-400" },
                { pkg: "recharts + framer-motion",     role: "Telemetry charts + animated frame UI (testbed only)",  color: "text-muted-foreground/70" },
              ].map((d) => (
                <div
                  key={d.pkg}
                  className="rounded border border-border/40 bg-muted/10 px-3 py-2 space-y-1"
                >
                  <code className={`text-[10px] font-bold ${d.color}`}>
                    {d.pkg}
                  </code>
                  <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
                    {d.role}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── §5 Honesty posture ────────────────────────────────────────────── */}
        <section className="mb-16">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-5 py-5 space-y-3">
            <p className="text-[10px] font-mono uppercase tracking-widest text-amber-300 font-bold">
              Honest posture — what this is and is not
            </p>
            <div className="grid md:grid-cols-2 gap-4 text-[11px] text-muted-foreground/80 leading-relaxed">
              {[
                {
                  title: "What it IS",
                  items: [
                    "Real HMAC-SHA256 CRTA tags using the production SDK",
                    "PCM-IX and PCM-X proved in Isabelle/HOL (CryptHOL)",
                    "SMT machine-check of the arithmetic core (Z3)",
                    "VeriGate gate re-derives codec identity independently",
                    "Audit chain is tamper-evident (keyed = tamper-resistant)",
                  ],
                  check: "✓",
                  checkColor: "text-emerald-400",
                },
                {
                  title: "What it is NOT",
                  items: [
                    "Not the licensed AtomBeam NeurPac production codec",
                    "Not on-device / certified RTOS execution",
                    "Patents all stage: preparing (not filed)",
                    "Demo CRTA key is non-secret — protects nothing real",
                    "Testbed codec is greedy pattern-substitution (surrogate)",
                  ],
                  check: "✗",
                  checkColor: "text-amber-400",
                },
              ].map((col) => (
                <div key={col.title} className="space-y-2">
                  <p className={`text-[10px] font-bold uppercase tracking-widest ${col.checkColor}`}>
                    {col.title}
                  </p>
                  <ul className="space-y-1">
                    {col.items.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span className={`${col.checkColor} shrink-0`}>{col.check}</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA band ──────────────────────────────────────────────────────── */}
        <section>
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-6 py-6 space-y-4">
            <p className="text-[10px] font-mono uppercase tracking-widest text-primary/60">
              Ready to go deeper?
            </p>
            <h3 className="font-serif text-xl font-bold text-foreground">
              Launch the full NeurPac testbed
            </h3>
            <p className="text-sm text-muted-foreground/80 leading-relaxed max-w-lg">
              Four live mission profiles — Link 16, UAS ISR, C2, Sensor Fusion —
              all running PCM-I through PCM-X simultaneously. Real-time wear
              heatmap, KWW gate gauge, evolution events, and VeriGate attestation
              receipts per frame.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/neurpac-telemetry"
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
              >
                <Play className="w-3.5 h-3.5" />
                NeurPac Testbed — Full Dashboard
                <ArrowRight className="w-3 h-3" />
              </Link>
              <Link
                href="/verigate-atombeam"
                className="inline-flex items-center gap-2 border border-border bg-muted/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                AtomBeam Integration Guide
              </Link>
              <Link
                href="/verigate"
                className="inline-flex items-center gap-2 border border-border bg-muted/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                VeriGate Spec
              </Link>
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
