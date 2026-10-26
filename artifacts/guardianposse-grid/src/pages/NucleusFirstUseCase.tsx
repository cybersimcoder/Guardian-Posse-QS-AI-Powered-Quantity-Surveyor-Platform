/**
 * First Use Case — Nuclear Decommissioning (marketing-level overview)
 *
 * Implementation-level detail removed pending patent filing.
 * Describes outcomes and product integration only — no formulas,
 * hash compositions, session mechanics, or field layouts.
 */
import { useState, useEffect } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { buildGpCyberBundle, openGpCyberWithBundle } from "@/lib/messengerBridge";
import { RelayPulse } from "@/components/RelayPulse";
import {
  Activity,
  Shield,
  Cpu,
  Radio,
  Layers,
  ExternalLink,
  CheckCircle2,
  ChevronRight,
  Database,
  Droplets,
  Users,
  Zap,
  ShieldCheck,
  Network,
  Lock,
} from "lucide-react";
import penTestImg from "@assets/gpPenTest_1784890901918.PNG";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function SectionHead({ label, title, sub }: { label: string; title: string; sub?: string }) {
  return (
    <div className="space-y-2 mb-8">
      <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88">{label}</p>
      <h2 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-foreground">
        {title}
      </h2>
      {sub && (
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">{sub}</p>
      )}
    </div>
  );
}

// ─── Pipeline stages (outcome-level descriptions only) ────────────────────────

const PIPE_STAGES = [
  {
    key: "edge",
    label: "Nucleus Codec",
    sub: "Edge compression · CRTA receipts",
    owner: "Guardian Posse",
    ownersub: "Nucleus",
    color: "text-amber-400",
    border: "border-amber-500/35",
    bg: "bg-amber-500/6",
    dot: "bg-amber-400",
    outcome: "Telemetry frames compressed and attested at the edge node",
  },
  {
    key: "rtos",
    label: "PCM^RTOS Gate",
    sub: "Wear oracle · lossless governance",
    owner: "Guardian Posse",
    ownersub: "PCM^RTOS",
    color: "text-primary",
    border: "border-primary/35",
    bg: "bg-primary/6",
    dot: "bg-primary",
    outcome: "Every frame passes wear-gate governance before transmission",
  },
  {
    key: "chain",
    label: "VeriGate Chain",
    sub: "CRTA receipt · proof of provenance",
    owner: "Guardian Posse",
    ownersub: "VeriGate",
    color: "text-violet-400",
    border: "border-violet-500/35",
    bg: "bg-violet-500/6",
    dot: "bg-violet-400",
    outcome: "Receipts chain-anchored — tamper-evident and auditor-verifiable",
  },
  {
    key: "relay",
    label: "GP Relay",
    sub: "Evidence push · sovereign relay",
    owner: "Guardian Posse",
    ownersub: "Relay",
    color: "text-emerald-400",
    border: "border-emerald-500/35",
    bg: "bg-emerald-500/6",
    dot: "bg-emerald-400",
    outcome: "Attested bundles relayed to audit infrastructure",
  },
] as const;

// ─── Live pipeline ticker (outcome counters only) ─────────────────────────────

function TelemetryPipelineVisual() {
  const [counters, setCounters] = useState({ frames: 0, gates: 0, receipts: 0, bundles: 0 });

  useEffect(() => {
    const iv = setInterval(() => {
      setCounters((prev) => ({
        frames:   prev.frames   + Math.floor(Math.random() * 4) + 2,
        gates:    prev.gates    + Math.floor(Math.random() * 4) + 2,
        receipts: prev.receipts + Math.floor(Math.random() * 4) + 2,
        bundles:  prev.bundles  + (Math.random() > 0.88 ? 1 : 0),
      }));
    }, 500);
    return () => clearInterval(iv);
  }, []);

  const stats = [
    { label: "Frames encoded",   val: counters.frames.toLocaleString(),   color: "text-amber-400" },
    { label: "Gates passed",     val: counters.gates.toLocaleString(),    color: "text-primary" },
    { label: "Receipts issued",  val: counters.receipts.toLocaleString(), color: "text-violet-400" },
    { label: "Bundles relayed",  val: counters.bundles.toLocaleString(),  color: "text-emerald-400" },
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card p-6 space-y-6">
      {/* Stat bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="space-y-1 text-center">
            <p className={`text-2xl font-mono font-bold tabular-nums ${s.color}`}>{s.val}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Stage cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PIPE_STAGES.map((stage) => (
          <div
            key={stage.key}
            className={`rounded-lg border ${stage.border} ${stage.bg} p-4 space-y-2`}
          >
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${stage.dot} animate-pulse`} />
              <span className={`text-xs font-semibold ${stage.color}`}>{stage.ownersub}</span>
            </div>
            <p className="text-sm font-medium text-foreground">{stage.label}</p>
            <p className="text-xs text-muted-foreground leading-snug">{stage.outcome}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Deployment nodes ─────────────────────────────────────────────────────────

const NODES = [
  { icon: <Radio className="w-4 h-4" />,    label: "Radiation Monitor Pi",   role: "Edge encode + CRTA receipt",             color: "text-amber-400",   border: "border-amber-500/30" },
  { icon: <Droplets className="w-4 h-4" />, label: "Coolant Sensor Pi",      role: "Thermal telemetry attestation",           color: "text-cyan-400",    border: "border-cyan-500/30" },
  { icon: <Activity className="w-4 h-4" />, label: "Vibration Monitor Pi",   role: "Structural health receipt chain",          color: "text-violet-400",  border: "border-violet-500/30" },
  { icon: <Cpu className="w-4 h-4" />,      label: "Control System Pi",      role: "Command provenance + wear governance",    color: "text-primary",     border: "border-primary/30" },
  { icon: <Database className="w-4 h-4" />, label: "Hub Pi",                 role: "Multi-stream bundle aggregation",         color: "text-emerald-400", border: "border-emerald-500/30" },
  { icon: <Network className="w-4 h-4" />,  label: "GP Relay",               role: "Sovereign evidence relay to audit store", color: "text-rose-400",    border: "border-rose-500/30" },
];

// ─── Product integration ──────────────────────────────────────────────────────

const INTEGRATION = [
  {
    product: "Nucleus Codec",
    badge: "Guardian Posse",
    color: "text-amber-400",
    border: "border-amber-500/25",
    bg: "bg-amber-500/5",
    icon: <Cpu className="w-5 h-5" />,
    desc: "Compresses radiation, thermal, and vibration telemetry at the edge. Every compressed frame carries a cryptographic attestation receipt anchored to the codec session.",
    outcomes: [
      "Significant bandwidth reduction on constrained Pi mesh links",
      "CRTA receipt per frame — auditor-verifiable offline",
      "Session continuity across power cycles and reconnections",
    ],
  },
  {
    product: "PCM^RTOS",
    badge: "Guardian Posse",
    color: "text-primary",
    border: "border-primary/25",
    bg: "bg-primary/5",
    icon: <Shield className="w-5 h-5" />,
    desc: "Governs codec operations under RTOS constraints. Wear-aware gates ensure the codec never operates on degraded memory cells. Cross-stream alignment guarantees multi-sensor bundles are coherent.",
    outcomes: [
      "Deterministic WCET — safe for safety-critical RTOS profiles",
      "Wear oracle prevents silent codec degradation",
      "Multi-stream alignment receipts for regulatory audit packages",
    ],
  },
  {
    product: "VeriGate",
    badge: "Guardian Posse",
    color: "text-violet-400",
    border: "border-violet-500/25",
    bg: "bg-violet-500/5",
    icon: <ShieldCheck className="w-5 h-5" />,
    desc: "Chain-anchors every receipt produced by Nucleus and PCM^RTOS. Receipts are bundled per session, sealed, and relayed — producing an audit package that verifies offline without access to the originating hardware.",
    outcomes: [
      "NRC-ready audit packages verifiable without live system access",
      "Tamper evidence on every telemetry bundle",
      "Offline-verifiable by independent third parties",
    ],
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NucleusFirstUseCase() {
  function handleContactClick() {
    const bundle = buildGpCyberBundle(
      "Nuclear D&D — PCM^RTOS First Use Case",
      "Interested in deploying the Guardian Posse sovereignty stack for nuclear decommissioning telemetry.",
    );
    openGpCyberWithBundle(bundle);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Hero */}
      <div className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="max-w-5xl mx-auto px-6 py-16 space-y-4">
          <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/70">
            Guardian Posse · First Use Case
          </p>
          <h1 className="font-serif text-3xl md:text-4xl font-bold tracking-tight">
            Nuclear Decommissioning Telemetry
          </h1>
          <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed">
            Three Guardian Posse products — Nucleus, PCM^RTOS, and VeriGate — operating
            as a team to deliver tamper-evident, audit-ready telemetry across a Pi mesh
            deployed inside a radiation monitoring cluster.
          </p>
          <div className="flex flex-wrap gap-4 pt-2">
            <Link
              href="/pcm-how-it-works"
              className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
            >
              How PCM^RTOS works <ChevronRight className="w-4 h-4" />
            </Link>
            <Link
              href="/gpnuclear-rtos"
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Nuclear RTOS stack <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-12 space-y-16">

        {/* Live pipeline */}
        <section>
          <SectionHead
            label="Live simulation"
            title="Telemetry pipeline — live counters"
            sub="Simulated nuclear decommissioning cluster running Nucleus + PCM^RTOS + VeriGate. Counters reflect attested outcomes — frames, gates, receipts, bundles."
          />
          <TelemetryPipelineVisual />
        </section>

        {/* Deployment topology */}
        <section>
          <SectionHead
            label="Deployment topology"
            title="Pi mesh node layout"
            sub="Six sovereign Pi nodes — each running an independent codec + attestation stack. No single point of failure; each node produces verifiable receipts independently."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {NODES.map((node, i) => (
              <motion.div
                key={node.label}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
                className={`rounded-xl border ${node.border} bg-card p-5 space-y-3`}
              >
                <span className={node.color}>{node.icon}</span>
                <h3 className="text-sm font-semibold text-foreground">{node.label}</h3>
                <p className="text-xs text-muted-foreground leading-snug">{node.role}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Product integration */}
        <section>
          <SectionHead
            label="Product stack"
            title="Three products — one sovereignty stack"
            sub="Each product solves a distinct problem. Together they close the evidence gap between sensor output and regulator-ready audit package."
          />
          <div className="space-y-6">
            {INTEGRATION.map((prod, i) => (
              <motion.div
                key={prod.product}
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: i * 0.08 }}
                className={`rounded-xl border ${prod.border} ${prod.bg} p-6 space-y-4`}
              >
                <div className="flex items-start gap-4">
                  <span className={`mt-0.5 ${prod.color}`}>{prod.icon}</span>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm font-bold ${prod.color}`}>{prod.product}</span>
                      <span className="text-xs text-muted-foreground font-mono">by {prod.badge}</span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{prod.desc}</p>
                  </div>
                </div>
                <ul className="space-y-2 pl-9">
                  {prod.outcomes.map((o) => (
                    <li key={o} className="flex items-start gap-2 text-xs text-foreground/80">
                      <CheckCircle2 className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${prod.color}`} />
                      {o}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Regulatory fit */}
        <section className="rounded-xl border border-border/40 bg-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            <h2 className="font-semibold">Regulatory alignment</h2>
          </div>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            The evidence package produced by this stack is designed to satisfy NRC
            documentation requirements for telemetry integrity during D&amp;D operations.
            Each bundle is independently verifiable — auditors do not need access to the
            live cluster to confirm what was recorded and when.
          </p>
          <div className="grid sm:grid-cols-3 gap-3 pt-2">
            {[
              { label: "Framework alignment", val: "NRC · 10 CFR Part 50 · D&D telemetry integrity" },
              { label: "Audit package", val: "Offline-verifiable · no live system access required" },
              { label: "Provenance", val: "Chain-anchored from sensor to relay — no gaps" },
            ].map((row) => (
              <div key={row.label} className="rounded-lg bg-muted/40 p-3 space-y-1">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wide">{row.label}</p>
                <p className="text-xs text-foreground leading-snug">{row.val}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pen test reference */}
        <section className="grid md:grid-cols-2 gap-6 items-center">
          <div className="space-y-4">
            <SectionHead
              label="Security posture"
              title="Independently pen-tested"
              sub="The sovereignty stack has been evaluated against AI escape, SSRF, and supply chain attack scenarios. Results are available to qualified evaluators under NDA."
            />
            <div className="flex gap-3">
              <Link
                href="/security-briefing"
                className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
              >
                Security briefing <ChevronRight className="w-4 h-4" />
              </Link>
              <button
                onClick={handleContactClick}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                Request NDA package <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="rounded-xl overflow-hidden border border-border/40">
            <img src={penTestImg} alt="Guardian Posse pen test results" className="w-full object-cover" />
          </div>
        </section>

        {/* Relay pulse */}
        <section className="flex flex-col items-center gap-4 py-6">
          <RelayPulse />
          <p className="text-xs text-muted-foreground text-center max-w-sm leading-relaxed">
            Live GP Relay — sovereign evidence relay connecting field nodes to the
            Guardian Posse audit infrastructure.
          </p>
          <div className="flex gap-4">
            <Link
              href="/verigate-pi-testbed"
              className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary/80 font-medium transition-colors"
            >
              Pi testbed <ChevronRight className="w-4 h-4" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground font-medium transition-colors"
            >
              Contact team <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

      </div>
    </div>
  );
}
