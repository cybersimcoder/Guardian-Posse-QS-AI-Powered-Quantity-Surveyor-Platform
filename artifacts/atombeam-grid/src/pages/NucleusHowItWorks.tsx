/**
 * Nucleus + VeriGate — How It Works (marketing-level overview)
 *
 * Implementation-level detail removed pending patent filing.
 * This page describes outcomes and capabilities only.
 */
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Activity,
  Shield,
  Cpu,
  Layers,
  Zap,
  Lock,
  ChevronRight,
  BookOpen,
  Package,
  Anchor,
  Network,
} from "lucide-react";

// ─── PCM Innovations — names and taglines only ─────────────────────────────
const PCM_INNOVATIONS = [
  { id: "PCM-I",    label: "Wear Oracle",                    icon: <Activity className="w-4 h-4" />, color: "text-amber-300",   border: "border-amber-500/30",   bg: "bg-amber-500/10",   tagline: "Phase-change cell fatigue tracking" },
  { id: "PCM-II",   label: "Phase Coherence",                icon: <Zap className="w-4 h-4" />,      color: "text-primary",     border: "border-primary/30",     bg: "bg-primary/10",     tagline: "Stretched-exponential coherence gate" },
  { id: "PCM-III",  label: "Dual-Port Isolation",            icon: <Shield className="w-4 h-4" />,   color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/10", tagline: "Silicon-enforced read/write separation" },
  { id: "PCM-IV",   label: "PUF Key",                        icon: <Lock className="w-4 h-4" />,     color: "text-violet-400",  border: "border-violet-500/30",  bg: "bg-violet-500/10",  tagline: "Fabrication-variance CRTA seed" },
  { id: "PCM-V",    label: "Evolution Engine",               icon: <Layers className="w-4 h-4" />,   color: "text-rose-400",    border: "border-rose-500/30",    bg: "bg-rose-500/10",    tagline: "Residual-triggered codebook evolution" },
  { id: "PCM-VI",   label: "Norm Binding",                   icon: <Activity className="w-4 h-4" />, color: "text-primary",     border: "border-primary/40",     bg: "bg-primary/10",     tagline: "Bit-density bound into attestation material" },
  { id: "PCM-VII",  label: "Analog Codec",                   icon: <Cpu className="w-4 h-4" />,      color: "text-sky-400",     border: "border-sky-500/30",     bg: "bg-sky-500/10",     tagline: "MLC resistance-level compression" },
  { id: "PCM-VIII", label: "Geodesic Tiles",                 icon: <Layers className="w-4 h-4" />,   color: "text-fuchsia-400", border: "border-fuchsia-500/30", bg: "bg-fuchsia-500/10", tagline: "Quaternion manifold codebook routing" },
  { id: "PCM-IX",   label: "Wear-Gated Evolution",           icon: <Shield className="w-4 h-4" />,   color: "text-orange-400",  border: "border-orange-500/30",  bg: "bg-orange-500/10",  tagline: "Wear oracle gates centroid election" },
  { id: "PCM-X",    label: "Temporal Norm Gate",             icon: <Zap className="w-4 h-4" />,      color: "text-teal-400",    border: "border-teal-500/30",    bg: "bg-teal-500/10",    tagline: "Idle time tightens admission budget" },
  { id: "PCM-XI",   label: "PUF-Keyed Evolution",            icon: <Lock className="w-4 h-4" />,     color: "text-cyan-400",    border: "border-cyan-500/30",    bg: "bg-cyan-500/10",    tagline: "Codebook changes non-repudiable under device key" },
  { id: "PCM-XII",  label: "Wear-Coherent Phase Gate",       icon: <Activity className="w-4 h-4" />, color: "text-lime-400",    border: "border-lime-500/30",    bg: "bg-lime-500/10",    tagline: "Cell wear narrows coherence window" },
  { id: "PCM-XIII", label: "Chain-Anchored Codebook",        icon: <Anchor className="w-4 h-4" />,   color: "text-amber-400",   border: "border-amber-500/30",   bg: "bg-amber-500/10",   tagline: "Codebook version anchored in attestation chain" },
  { id: "PCM-XIV",  label: "Sovereign Codec Boundary",       icon: <Shield className="w-4 h-4" />,   color: "text-violet-400",  border: "border-violet-500/30",  bg: "bg-violet-500/10",  tagline: "Cryptographic isolation of encode/decode trust domains" },
  { id: "PCM-XV",   label: "Geometric Centroid Quantization",icon: <Cpu className="w-4 h-4" />,      color: "text-violet-400",  border: "border-violet-500/30",  bg: "bg-violet-500/10",  tagline: "Lattice-constrained codebook design" },
  { id: "PCM-XVI",  label: "Quaternion VQ-VAE",              icon: <Layers className="w-4 h-4" />,   color: "text-sky-400",     border: "border-sky-500/30",     bg: "bg-sky-500/10",     tagline: "Riemannian VQ-VAE on the unit quaternion manifold" },
  { id: "PCM-XVII", label: "Automorphism Write Rotation",    icon: <Shield className="w-4 h-4" />,   color: "text-rose-400",    border: "border-rose-500/30",    bg: "bg-rose-500/10",    tagline: "Geometric wear-leveling via tree automorphisms" },
  { id: "PCM-XVIII",label: "Temporal Residual PCM",          icon: <Activity className="w-4 h-4" />, color: "text-orange-400",  border: "border-orange-500/30",  bg: "bg-orange-500/10",  tagline: "Coherence-gated inter-frame residual codec" },
  { id: "PCM-XIX",  label: "Adaptive Bitrate Control",       icon: <Zap className="w-4 h-4" />,      color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/10", tagline: "Channel-aware rate governance" },
  { id: "PCM-XX",   label: "Federated Codec Authority",      icon: <Network className="w-4 h-4" />,  color: "text-cyan-400",    border: "border-cyan-500/30",    bg: "bg-cyan-500/10",    tagline: "Multi-node codebook consensus with attestation" },
  { id: "PCM-XL",   label: "Full Suite",                     icon: <BookOpen className="w-4 h-4" />, color: "text-primary",     border: "border-primary/30",     bg: "bg-primary/10",     tagline: "40-invention PCM sovereignty stack — contact for details" },
];

const CAPABILITIES = [
  {
    icon: <Cpu className="w-5 h-5" />,
    title: "Wear-Aware Compression",
    desc: "Every encode operation is governed by a real-time oracle tracking cell-level fatigue across the PCM array. Patterns approaching write-endurance limits are automatically migrated before failure.",
    color: "text-amber-400",
    border: "border-amber-500/25",
  },
  {
    icon: <Shield className="w-5 h-5" />,
    title: "Cryptographic Attestation",
    desc: "Each compressed block produces a CRTA receipt — a chain-anchored, tamper-evident attestation of what was encoded, when, and under which codebook version. Not a log entry; a cryptographic proof.",
    color: "text-violet-400",
    border: "border-violet-500/25",
  },
  {
    icon: <Network className="w-5 h-5" />,
    title: "RTOS-Native Portability",
    desc: "The codec runs deterministically on FreeRTOS, VxWorks, QNX, Zephyr, and bare-metal targets. Static allocation, bounded WCET, and no dynamic memory — designed for safety-critical environments.",
    color: "text-primary",
    border: "border-primary/25",
  },
  {
    icon: <Anchor className="w-5 h-5" />,
    title: "Chain-Anchored Codebook",
    desc: "Codebook evolution events are cryptographically anchored — each version change is provably distinct from its predecessor and irrevocably bound to the session that produced it.",
    color: "text-emerald-400",
    border: "border-emerald-500/25",
  },
  {
    icon: <Lock className="w-5 h-5" />,
    title: "Physical Unclonable Identity",
    desc: "Device identity derives from fabrication-variance properties unique to each silicon die — a Physical Unclonable Function. The attestation key cannot be extracted through any software interface.",
    color: "text-rose-400",
    border: "border-rose-500/25",
  },
  {
    icon: <Layers className="w-5 h-5" />,
    title: "Formal Proof Coverage",
    desc: "Core correctness properties are machine-verified. The codec does not depend on empirical testing alone — monotonicity, convergence, and gate interaction theorems are provably true.",
    color: "text-sky-400",
    border: "border-sky-500/25",
  },
];

export default function NucleusHowItWorks() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Hero */}
      <div className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="max-w-5xl mx-auto px-6 py-16 space-y-4">
          <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/70">
            Guardian Posse · PCM^RTOS
          </p>
          <h1 className="font-serif text-3xl md:text-4xl font-bold tracking-tight">
            How PCM^RTOS Works
          </h1>
          <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed">
            A 40-invention sovereignty stack for wear-aware, attestation-complete
            compression on phase-change memory. Every encode produces a
            chain-anchored proof — not a claim, a receipt.
          </p>
          <div className="flex gap-3 pt-2">
            <Link
              href="/pcm-testbed"
              className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
            >
              Open Testbed <ChevronRight className="w-4 h-4" />
            </Link>
            <Link
              href="/verigate-first-use-case"
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              First Use Case <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-12 space-y-16">
        {/* Core capabilities */}
        <section className="space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/60">Capabilities</p>
            <h2 className="text-xl font-semibold">What PCM^RTOS delivers</h2>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {CAPABILITIES.map((cap) => (
              <motion.div
                key={cap.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35 }}
                className={`rounded-xl border ${cap.border} bg-card p-5 space-y-3`}
              >
                <div className={`${cap.color}`}>{cap.icon}</div>
                <h3 className="font-semibold text-sm">{cap.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{cap.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* PCM innovation registry */}
        <section className="space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/60">Innovation Registry</p>
            <h2 className="text-xl font-semibold">PCM invention suite</h2>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Each PCM-N designates a distinct, filed invention within the sovereignty stack.
              Algorithmic detail is withheld pending patent processing.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PCM_INNOVATIONS.map((inv, i) => (
              <motion.div
                key={inv.id}
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.25, delay: i * 0.03 }}
                className={`rounded-lg border ${inv.border} ${inv.bg} px-4 py-3 flex gap-3 items-start`}
              >
                <span className={`mt-0.5 ${inv.color}`}>{inv.icon}</span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-mono font-semibold ${inv.color}`}>{inv.id}</span>
                    <span className="text-xs font-medium text-foreground truncate">{inv.label}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{inv.tagline}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* SDK section */}
        <section className="rounded-xl border border-border/50 bg-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-primary" />
            <h2 className="font-semibold">SDK &amp; Integration</h2>
          </div>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            PCM^RTOS ships as a self-contained C library with a thin TypeScript
            bridge for the Nucleus governance layer. Installation is offline-capable
            — no external dependencies at runtime.
          </p>
          <div className="grid sm:grid-cols-3 gap-3 pt-2">
            {[
              { label: "Platform targets", val: "FreeRTOS · VxWorks · QNX · Zephyr · bare-metal" },
              { label: "Memory model", val: "Static allocation · no heap · bounded WCET" },
              { label: "Attestation", val: "CRTA receipt per encode · chain-anchored · offline-verifiable" },
            ].map((row) => (
              <div key={row.label} className="rounded-lg bg-muted/40 p-3 space-y-1">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wide">{row.label}</p>
                <p className="text-xs text-foreground leading-snug">{row.val}</p>
              </div>
            ))}
          </div>
          <div className="pt-2">
            <Link
              href="/pcm-telemetry"
              className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary/80 font-medium transition-colors"
            >
              View live telemetry <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* CTA */}
        <section className="text-center space-y-4 py-8">
          <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/60">Next steps</p>
          <h2 className="text-xl font-semibold">Ready to evaluate?</h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
            Contact the Guardian Posse team for licensing terms, integration
            support, and access to technical specifications under NDA.
          </p>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground text-sm font-medium px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
          >
            Get in touch <ChevronRight className="w-4 h-4" />
          </Link>
        </section>
      </div>
    </div>
  );
}
