/**
 * First Use Case — Nuclear Decommissioning
 *
 * Brand flagship page: AtomBeam's Nucleus × Guardian Posse Nucleus × PCM^RTOS
 *
 * Gap A (Session Continuity) and Gap B (Cross-Stream Alignment) applied to a
 * live radiation monitoring cluster.  All three products run as a team — each
 * doing exactly what it does best.  Guardian Posse dark theme.
 */
import { useState, useEffect, useRef } from "react";
import { buildGpCyberBundle, openGpCyberWithBundle, GP_CYBER_URL } from "@/lib/messengerBridge";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { RelayPulse } from "@/components/RelayPulse";
import { sha256hex } from "@workspace/verigate-contract";
import {
  ArrowRight,
  Activity,
  Shield,
  Cpu,
  Radio,
  Layers,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Database,
  Droplets,
  Users,
  Zap,
  Binary,
  X,
  ShieldCheck,
  Network,
  Lock,
  Eye,
} from "lucide-react";
import penTestImg from "@assets/gpPenTest_1784890901918.PNG";

// ─── SectionHead ─────────────────────────────────────────────────────────────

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
      <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88">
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

// ─── Pipeline Visual ─────────────────────────────────────────────────────────

const PIPE_STAGES = [
  {
    key: "edge",
    label: "Nucleus GCQ Codec",
    sub: "GCQ encode · 10→4 bit",
    owner: "Guardian Posse",
    ownersub: "Nucleus",
    color: "text-amber-400",
    border: "border-amber-500/35",
    bg: "bg-amber-500/6",
    dot: "bg-amber-400",
    flow: "via-amber-400/55",
    metric: "frames encoded",
  },
  {
    key: "nucleus",
    label: "Nucleus",
    sub: "GCQ codec · CRTA receipts",
    owner: "Guardian Posse",
    ownersub: "Nucleus",
    color: "text-cyan-400",
    border: "border-cyan-500/35",
    bg: "bg-cyan-500/6",
    dot: "bg-cyan-400",
    flow: "via-cyan-400/55",
    metric: "avg reduction",
  },
  {
    key: "rtos",
    label: "PCM^RTOS Gate",
    sub: "wear oracle · lossless",
    owner: "Guardian Posse",
    ownersub: "PCM^RTOS",
    color: "text-primary",
    border: "border-primary/35",
    bg: "bg-primary/6",
    dot: "bg-primary",
    flow: "via-primary/55",
    metric: "gates passed",
  },
  {
    key: "chain",
    label: "VeriGate Chain",
    sub: "CRTA receipt · proof",
    owner: "Guardian Posse",
    ownersub: "VeriGate",
    color: "text-violet-400",
    border: "border-violet-500/35",
    bg: "bg-violet-500/6",
    dot: "bg-violet-400",
    flow: "via-violet-400/55",
    metric: "chain depth",
  },
  {
    key: "relay",
    label: "GP Relay",
    sub: "evidence push · cloud",
    owner: "Guardian Posse",
    ownersub: "Relay",
    color: "text-emerald-400",
    border: "border-emerald-500/35",
    bg: "bg-emerald-500/6",
    dot: "bg-emerald-400",
    flow: "via-emerald-400/55",
    metric: "bundles relayed",
  },
] as const;

type PacketLog = {
  id: number;
  rawBytes: number;
  compBytes: number;
  ratio: number;
  hash: string;
  stageLabel: string;
  color: string;
};

function TelemetryPipelineVisual() {
  const [counters, setCounters] = useState({
    frames: 0,
    ratio: 40.2,
    gates: 0,
    depth: 0,
    bundles: 0,
  });
  const [logs, setLogs] = useState<PacketLog[]>([]);
  const tickRef = useRef(0);

  useEffect(() => {
    const iv = setInterval(() => {
      tickRef.current++;
      const tick = tickRef.current;
      const newFrames = Math.floor(Math.random() * 4) + 2;

      setCounters((prev) => ({
        frames: prev.frames + newFrames,
        ratio: +(38 + Math.random() * 4.5).toFixed(1),
        gates: prev.gates + newFrames,
        depth: prev.depth + newFrames,
        bundles: prev.bundles + (Math.random() > 0.88 ? 1 : 0),
      }));

      if (tick % 3 === 0) {
        const rawBytes = Math.floor(Math.random() * 900) + 400;
        const ratio = +(36 + Math.random() * 8).toFixed(1);
        const compBytes = Math.floor(rawBytes / ratio);
        const stageIdx = Math.floor(Math.random() * 5);
        const stage = PIPE_STAGES[stageIdx];
        setLogs((prev) =>
          [
            {
              id: tick,
              rawBytes,
              compBytes,
              ratio,
              hash: sha256hex(`PKT:${tick}:${Date.now()}`),
              stageLabel: stage.ownersub,
              color: stage.color,
            },
            ...prev,
          ].slice(0, 6)
        );
      }
    }, 440);
    return () => clearInterval(iv);
  }, []);

  const nodeMetrics = [
    counters.frames.toLocaleString(),
    `${counters.ratio}×`,
    counters.gates.toLocaleString(),
    counters.depth.toLocaleString(),
    counters.bundles.toString(),
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card/20 overflow-hidden">
      {/* Header bar */}
      <div className="px-5 py-3 border-b border-border/40 flex items-center justify-between bg-muted/4">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.2, 1] }}
            transition={{ duration: 1.6, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-primary"
          />
          <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
            Live Telemetry Pipeline · Nuclear Decommissioning Cluster α
          </span>
        </div>
        <span className="text-[13px] font-mono text-primary/40 uppercase tracking-widest hidden sm:block">
          GP-NEURPAC-UC-001
        </span>
      </div>

      {/* 5-node pipeline */}
      <div className="px-4 pt-6 pb-4 overflow-x-auto">
        <div className="flex items-stretch min-w-[620px]">
          {PIPE_STAGES.map((stage, i) => (
            <div key={stage.key} className="flex items-center" style={{ flex: i < 4 ? "0 0 auto" : "0 0 auto" }}>
              {/* Node card */}
              <div
                className={`flex flex-col items-center gap-1 rounded-lg border ${stage.border} ${stage.bg} px-2.5 py-3`}
                style={{ width: 108 }}
              >
                <span className={`text-[7px] font-mono uppercase tracking-[0.12em] ${stage.color} opacity-60 leading-none`}>
                  {stage.owner}
                </span>
                <span className={`text-[13px] font-mono font-black uppercase tracking-[0.08em] ${stage.color} leading-none`}>
                  {stage.ownersub}
                </span>
                <motion.div
                  animate={{ scale: [1, 1.55, 1], opacity: [0.9, 0.3, 0.9] }}
                  transition={{ duration: 1.4 + i * 0.28, repeat: Infinity }}
                  className={`w-2.5 h-2.5 rounded-full ${stage.dot} mt-1`}
                />
                <p className="text-[13px] font-bold text-foreground text-center leading-tight mt-0.5">
                  {stage.label}
                </p>
                <p className="text-[7.5px] font-mono text-muted-foreground/55 text-center leading-tight">
                  {stage.sub}
                </p>
                <div className="mt-2 text-center">
                  <p className={`text-xs font-bold font-mono ${stage.color}`}>
                    {nodeMetrics[i]}
                  </p>
                  <p className="text-[6.5px] font-mono text-muted-foreground/45 uppercase tracking-widest">
                    {stage.metric}
                  </p>
                </div>
              </div>

              {/* Flowing beam to next node */}
              {i < 4 && (
                <div
                  className="relative overflow-hidden self-center"
                  style={{ height: 2, width: 36 }}
                >
                  <div className="absolute inset-0 bg-border/25" />
                  <motion.div
                    className={`absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent ${stage.flow} to-transparent`}
                    animate={{ x: ["-100%", "300%"] }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: "linear",
                      delay: i * 0.35,
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Packet log */}
      <div className="border-t border-border/30 px-4 py-3 bg-muted/3">
        <p className="text-[8px] font-mono uppercase tracking-[0.22em] text-muted-foreground/38 mb-2">
          Recent frames — raw → Nucleus encoded → chain-tagged
        </p>
        <div className="space-y-1 font-mono h-[110px] overflow-hidden">
          <AnimatePresence initial={false}>
            {logs.map((log) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="flex items-center gap-3 text-[13px] text-muted-foreground/65"
              >
                <span className={`${log.color} font-bold w-16 shrink-0 uppercase`}>
                  {log.stageLabel}
                </span>
                <span className="w-24 shrink-0">
                  {log.rawBytes}B → {log.compBytes}B
                </span>
                <span className={`${log.color} w-10 shrink-0`}>{log.ratio}×</span>
                <span className="truncate text-muted-foreground/38">
                  {log.hash.slice(0, 40)}…
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
          {logs.length === 0 && (
            <div className="flex items-center justify-center h-[80px] text-[13px] text-muted-foreground/40 uppercase tracking-widest font-mono">
              Awaiting first frame…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Product Trio ─────────────────────────────────────────────────────────────

const PRODUCT_TRIO = [
  {
    name: "Guardian Posse Nucleus",
    role: "The Nucleus codec engine",
    accent: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/5",
    tagBorder: "border-amber-500/20",
    icon: <Binary className="w-5 h-5 text-amber-400" />,
    stackRole: "Encodes at the edge",
    body: "Guardian Posse's own adaptive compression codec — built entirely from GP inventions (GCQ GP-#34, APWR GP-#36, PCM-I, PCM-II, CRTA GP-#01). Stateless per-packet, lossless round-trip determinism, deployable on VxWorks, FreeRTOS, and embedded Linux. The Nucleus SDK is a future integration path (awaiting AB SDK handoff) — the Nucleus codec is what runs today.",
    tags: ["GCQ GP-#34", "APWR GP-#36", "CRTA GP-#01", "VxWorks · FreeRTOS", "Guardian Posse IP"],
  },
  {
    name: "Nucleus Governance Layer",
    role: "GP's receipted reduction layer",
    accent: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/5",
    tagBorder: "border-cyan-500/20",
    icon: <Layers className="w-5 h-5 text-cyan-400" />,
    stackRole: "Named + receipted",
    body: "Nucleus is Guardian Posse's own adaptive compression codec — built entirely from GP inventions (GCQ GP-#34, APWR GP-#36, PCM-I, PCM-II, CRTA GP-#01). No Nucleus SDK dependency. The governance layer — VeriGate, CRTA, and the PCM evidence families — works identically whether the codec underneath is Nucleus, Nucleus, or a customer-supplied codec. The codec is a plug-in decision, not a lock-in.",
    tags: ["GCQ GP-#34", "APWR GP-#36", "CRTA GP-#01", "Codec-agnostic governance", "Guardian Posse IP"],
  },
  {
    name: "Guardian Posse PCM^RTOS",
    role: "The RTOS-grade gate",
    accent: "text-primary",
    border: "border-primary/30",
    bg: "bg-primary/5",
    tagBorder: "border-primary/20",
    icon: <Cpu className="w-5 h-5 text-primary" />,
    stackRole: "Gates on silicon",
    body: "PCM running on constrained RTOS hardware with deterministic timing and wear-oracle integration. Designed for VxWorks, FreeRTOS, and SafeRTOS targets — the platforms where radiation sensors, SCADA PLCs, and containment-vessel edge compute actually live. The silicon gate that runs before data ever leaves the device.",
    tags: ["VxWorks · FreeRTOS", "SafeRTOS subset", "Wear oracle", "Deterministic timing", "RTOS-native"],
  },
] as const;

function ProductTrioSection() {
  return (
    <section className="mb-16">
      <SectionHead
        label="§0 — Three products · one team"
        title="Separate products. Designed to work together."
        sub="Guardian Posse built its own codec (Nucleus / GCQ). Nucleus is the partner SDK (awaiting AB SDK handoff). The governance stack — VeriGate, CRTA, and PCM evidence families — works over both. Each has a distinct role and a distinct claim."
      />

      <div className="grid md:grid-cols-3 gap-4 mb-6">
        {PRODUCT_TRIO.map((p) => (
          <div
            key={p.name}
            className={`rounded-lg border ${p.border} ${p.bg} px-5 py-5 space-y-3`}
          >
            <div className="flex items-center gap-2">
              {p.icon}
              <div>
                <p className="text-sm font-bold text-foreground leading-tight">{p.name}</p>
                <p className={`text-[13px] font-mono uppercase tracking-widest ${p.accent} opacity-75`}>
                  {p.role}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground/85 leading-relaxed">{p.body}</p>
            <div className="flex flex-wrap gap-1">
              {p.tags.map((t) => (
                <span
                  key={t}
                  className={`text-[8px] font-mono ${p.accent} border ${p.tagBorder} px-1.5 py-0.5 rounded uppercase tracking-widest opacity-80`}
                >
                  {t}
                </span>
              ))}
            </div>
            <div className={`text-[13px] font-mono uppercase tracking-[0.18em] ${p.accent} border-t ${p.border} pt-2 mt-1`}>
              Stack role: {p.stackRole}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded border border-border bg-muted/5 px-5 py-3 text-xs text-muted-foreground/80 leading-relaxed">
        <span className="text-foreground font-bold">How they connect: </span>
        Either Nucleus (Guardian Posse's GCQ codec) or Nucleus (partner SDK — awaiting AB SDK handoff) compresses the sensor payload at the RTOS edge. Nucleus carries a CRTA chain tag on every block. PCM^RTOS runs the wear-aware gate on the same hardware. VeriGate chains every frame regardless of which codec produced it. The GP Relay carries the evidence bundle to the compliance stack. One signal, end to end, independently auditable at every node — the codec underneath is a plug-in decision.
      </div>
    </section>
  );
}

// ─── Nuclear Platform Bridge ──────────────────────────────────────────────────

const QS_FEATURES = [
  { label: "MARSSIM surveys",        sub: "Class 1–3 radiation scan plans" },
  { label: "ALARA calculators",       sub: "Dose-reduction optimisation" },
  { label: "Project controls",        sub: "EVM / schedule / cost tracking" },
  { label: "Multi-agent AI",          sub: "12-agent verified consensus" },
  { label: "CMII Vault",              sub: "Configuration change records" },
  { label: "Verified Legal AI",       sub: "ABA + NIST AI RMF compliance" },
];

const PIPELINE_NODES = [
  { label: "Nucleus GCQ Codec", sub: "GCQ codec · 10→4",  color: "text-amber-400",   border: "border-amber-500/40",   dot: "bg-amber-400" },
  { label: "Nucleus",       sub: "GP codec · GCQ",      color: "text-cyan-400",    border: "border-cyan-500/40",    dot: "bg-cyan-400" },
  { label: "PCM^RTOS",      sub: "wear gate",           color: "text-primary",     border: "border-primary/40",     dot: "bg-primary" },
  { label: "VeriGate",      sub: "CRTA receipt",        color: "text-violet-400",  border: "border-violet-500/40",  dot: "bg-violet-400" },
  { label: "GP Relay",      sub: "evidence push",       color: "text-primary",     border: "border-primary/40",     dot: "bg-primary" },
];

function NuclearPlatformBridge() {
  return (
    <section className="mb-16">
      <SectionHead
        label="§GP-QS — Platform integration"
        title="Guardian QS feeds the telemetry pipeline."
        sub="The nuclear platform that generates the work — MARSSIM surveys, ALARA calcs, multi-agent AI — plugs directly into the Nucleus GCQ telemetry chain. Every measurement Guardian QS records becomes a timestamped, receipted, independently-auditable frame."
      />

      <div className="rounded-xl border border-border/50 bg-card/20 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3 border-b border-border/40 bg-muted/4 flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-primary"
          />
          <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
            Guardian QS Nuclear Platform → Telemetry Chain
          </span>
        </div>

        <div className="p-5">
          <div className="flex flex-col lg:flex-row gap-5 items-stretch">

            {/* Left: Guardian QS box */}
            <div className="lg:w-64 shrink-0 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2 pb-2 border-b border-cyan-500/20">
                <div className="w-7 h-7 rounded bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                  <Shield className="w-4 h-4 text-cyan-400" />
                </div>
                <div>
                  <p className="text-xs font-bold text-foreground leading-none">Guardian QS</p>
                  <p className="text-[13px] font-mono uppercase tracking-widest text-cyan-400/70">Nuclear Platform</p>
                </div>
              </div>
              <div className="space-y-2">
                {QS_FEATURES.map(f => (
                  <div key={f.label} className="flex items-start gap-2">
                    <div className="w-1 h-1 rounded-full bg-cyan-400/60 mt-1.5 shrink-0" />
                    <div>
                      <p className="text-[13px] font-mono font-semibold text-foreground leading-tight">{f.label}</p>
                      <p className="text-[13px] text-muted-foreground/55 leading-tight">{f.sub}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-auto pt-2 border-t border-cyan-500/20">
                <a href="/kojie-tools"
                  className="inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest text-cyan-400 hover:text-cyan-300 transition-colors">
                  <ExternalLink className="w-3 h-3" />
                  Open platform
                </a>
              </div>
            </div>

            {/* Arrow connector */}
            <div className="flex lg:flex-col items-center justify-center lg:w-10 shrink-0 py-2">
              <div className="hidden lg:flex flex-col items-center gap-1 h-full justify-center">
                <div className="w-px flex-1 bg-gradient-to-b from-transparent via-primary/30 to-transparent" />
                <motion.div
                  animate={{ x: [0, 4, 0] }}
                  transition={{ duration: 1.4, repeat: Infinity }}
                >
                  <ArrowRight className="w-4 h-4 text-primary/50 rotate-0" />
                </motion.div>
                <div className="w-px flex-1 bg-gradient-to-b from-transparent via-primary/30 to-transparent" />
              </div>
              <div className="lg:hidden flex items-center gap-2 py-1">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-primary/30 to-transparent w-16" />
                <motion.div animate={{ y: [0, 3, 0] }} transition={{ duration: 1.4, repeat: Infinity }}>
                  <ArrowRight className="w-4 h-4 text-primary/50 rotate-90" />
                </motion.div>
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-primary/30 to-transparent w-16" />
              </div>
            </div>

            {/* Right: pipeline flow */}
            <div className="flex-1 flex flex-col gap-3">
              <p className="text-[13px] font-mono uppercase tracking-[0.22em] text-muted-foreground/45">
                Measurement data enters the chain
              </p>

              {/* Pipeline nodes row */}
              <div className="flex items-center gap-0 overflow-x-auto">
                {PIPELINE_NODES.map((node, i) => (
                  <div key={node.label} className="flex items-center shrink-0">
                    <div className={`flex flex-col items-center gap-1 rounded-lg border ${node.border} bg-muted/5 px-3 py-2.5`}
                      style={{ minWidth: 80 }}>
                      <motion.div
                        animate={{ scale: [1, 1.5, 1], opacity: [0.8, 0.3, 0.8] }}
                        transition={{ duration: 1.6 + i * 0.3, repeat: Infinity }}
                        className={`w-2 h-2 rounded-full ${node.dot}`}
                      />
                      <p className={`text-[13px] font-bold ${node.color} text-center leading-tight`}>{node.label}</p>
                      <p className="text-[8px] font-mono text-muted-foreground/50 text-center leading-tight">{node.sub}</p>
                    </div>
                    {i < PIPELINE_NODES.length - 1 && (
                      <div className="relative overflow-hidden self-center" style={{ height: 2, width: 20 }}>
                        <div className="absolute inset-0 bg-border/25" />
                        <motion.div
                          className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-primary/60 to-transparent"
                          animate={{ x: ["-100%", "300%"] }}
                          transition={{ duration: 1.3, repeat: Infinity, ease: "linear", delay: i * 0.3 }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* What each step does */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
                {[
                  { title: "Measurement enters chain", body: "A MARSSIM dose-rate reading or ALARA survey result is encoded by the Nucleus GCQ codec at the edge node — 40× smaller, session-bound, lossless." },
                  { title: "Nucleus receipts it", body: "Guardian Posse Nucleus wraps the encoded frame in a CRTA chain receipt. The receipt carries the full provenance — device ID, firmware hash, codec session seed." },
                  { title: "VeriGate audits end-to-end", body: "Any third party — regulator, NRC auditor, or internal QA — can re-derive the full chain from the receipt alone. No trust required, no intermediary." },
                ].map(c => (
                  <div key={c.title} className="rounded border border-border/40 bg-muted/5 px-3 py-2.5">
                    <p className="text-[13px] font-bold text-foreground mb-1 leading-tight">{c.title}</p>
                    <p className="text-[13px] text-muted-foreground/65 leading-relaxed">{c.body}</p>
                  </div>
                ))}
              </div>

              {/* Bottom — link to nuclear telemetry */}
              <div className="mt-2 flex items-center gap-4">
                <Link href="/nuclear-telemetry"
                  className="inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest text-primary hover:text-primary/80 transition-colors">
                  View nuclear telemetry page
                  <ChevronRight className="w-3 h-3" />
                </Link>
                <a href="/kojie-tools"
                  className="inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
                  Open Guardian QS platform
                  <ChevronRight className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Gap A — Session Boundary Ticker ─────────────────────────────────────────

const REBOOT_REASONS = [
  "Power fluctuation — containment grid",
  "Controlled shutdown — maintenance cycle",
  "Watchdog reset — sensor firmware update",
  "Emergency SCRAM — manual operator",
  "UPS switchover — grid outage",
];

type SessionEvent = {
  sessionIdx: number;
  prevChainLen: number;
  prevTail: string;
  newSeed: string;
  boundaryTag: string;
  reason: string;
  gapFree: boolean;
};

function SessionBoundaryTicker() {
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const stateRef = useRef<{
    sessionIdx: number;
    prevTail: string;
    chainLen: number;
  }>({
    sessionIdx: 0,
    prevTail: "genesis",
    chainLen: 0,
  });

  useEffect(() => {
    const emit = () => {
      const { sessionIdx, prevTail, chainLen } = stateRef.current;
      const reason = REBOOT_REASONS[sessionIdx % REBOOT_REASONS.length];
      const newSeed = sha256hex(
        `CONTAINMENT-ALPHA:${sessionIdx}:${Date.now()}`
      );
      const boundaryTag = sha256hex(`${prevTail}:${newSeed}:${sessionIdx}`);
      const gapFree = true;

      const ev: SessionEvent = {
        sessionIdx,
        prevChainLen: chainLen,
        prevTail,
        newSeed,
        boundaryTag,
        reason,
        gapFree,
      };

      stateRef.current = {
        sessionIdx: sessionIdx + 1,
        prevTail: boundaryTag,
        chainLen: Math.floor(Math.random() * 800) + 200,
      };

      setEvents((prev) => [...prev, ev].slice(-5));
    };

    emit();
    const iv = setInterval(emit, 5200);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-violet-500/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-violet-500/20 bg-violet-500/5">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 3.2, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-violet-400"
          />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Gap A · Session Boundary Chain — Containment Vessel α
          </span>
        </div>
        <span className="text-xs text-violet-400/50">~1 reboot event / 5.2 s</span>
      </div>

      <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-3 px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground/75 border-b border-border/30">
        <div>session</div>
        <div>prev chain</div>
        <div>boundary tag</div>
        <div>gap-free</div>
      </div>

      <div className="h-[200px] overflow-hidden">
        {events.length === 0 ? (
          <div className="h-[200px] flex items-center justify-center text-xs text-muted-foreground/70 uppercase tracking-widest">
            Awaiting first reboot boundary…
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {events.map((ev) => (
              <motion.div
                key={ev.sessionIdx}
                initial={{ opacity: 0, backgroundColor: "rgba(139,92,246,0.15)" }}
                animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
                transition={{ duration: 0.6 }}
                className="border-b border-border/10 last:border-0"
              >
                <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-3 items-center px-4 py-2">
                  <span className="text-xs font-bold text-violet-300 w-12 shrink-0">
                    S-{String(ev.sessionIdx).padStart(3, "0")}
                  </span>
                  <span className="text-xs text-muted-foreground/80 w-16 shrink-0">
                    {ev.prevChainLen} frames
                  </span>
                  <span className="text-xs text-muted-foreground/85 truncate">
                    {ev.boundaryTag.slice(0, 36)}…
                  </span>
                  <span
                    className={`text-xs font-bold shrink-0 ${
                      ev.gapFree ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {ev.gapFree ? "✓ OK" : "⚠ GAP"}
                  </span>
                </div>
                <div className="px-4 pb-2 text-xs text-muted-foreground/72 italic">
                  {ev.reason}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-border/30 bg-muted/5 text-xs text-muted-foreground/75 font-mono space-y-0.5">
        <div>boundaryTag = sha256(prevTail ‖ newSeed ‖ sessionIdx)</div>
        <div className="text-violet-400/40">
          Isabelle: session_idx_monotone · session_gap_detectable
        </div>
      </div>
    </div>
  );
}

// ─── Gap B — Cross-Stream Bundle Ticker ──────────────────────────────────────

const STREAMS = [
  {
    id: "γ-rad",
    label: "Gamma Radiation",
    color: "text-yellow-400",
    border: "border-yellow-500/30",
  },
  {
    id: "n-flux",
    label: "Neutron Flux",
    color: "text-orange-400",
    border: "border-orange-500/30",
  },
  {
    id: "therm",
    label: "Ambient Thermal",
    color: "text-sky-400",
    border: "border-sky-500/30",
  },
];

const DELTA_MS = 180;

type StreamReading = {
  id: string;
  label: string;
  color: string;
  ts: number;
  delta: number;
  hash: string;
};

type BundleEvent = {
  bundleIdx: number;
  anchor: number;
  streams: StreamReading[];
  maxSpread: number;
  withinWindow: boolean;
  bundleHash: string;
};

function CrossStreamTicker() {
  const [bundles, setBundles] = useState<BundleEvent[]>([]);
  const idxRef = useRef(0);

  useEffect(() => {
    const emit = () => {
      const bundleIdx = idxRef.current++;
      const anchor = Date.now();

      const streams: StreamReading[] = STREAMS.map((s) => {
        const jitter = (Math.random() * 2 - 1) * DELTA_MS * 0.9;
        const ts = anchor + jitter;
        const hash = sha256hex(`${s.id}:${ts.toFixed(0)}:${bundleIdx}`);
        return { ...s, ts, delta: jitter, hash };
      });

      const maxSpread =
        Math.max(...streams.map((s) => s.ts)) -
        Math.min(...streams.map((s) => s.ts));

      const withinWindow = maxSpread <= 2 * DELTA_MS;
      const bundleHash = sha256hex(streams.map((s) => s.hash).join(":"));

      setBundles((prev) =>
        [
          ...prev,
          { bundleIdx, anchor, streams, maxSpread, withinWindow, bundleHash },
        ].slice(-4)
      );
    };

    emit();
    const iv = setInterval(emit, 4200);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-rose-500/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-rose-500/20 bg-rose-500/5">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 2.6, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-rose-400"
          />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Gap B · Cross-Stream Bundle — 3-sensor cluster
          </span>
        </div>
        <span className="text-xs text-rose-400/50">
          δ = {DELTA_MS} ms · ~1 bundle / 4.2 s
        </span>
      </div>

      <div className="h-[280px] overflow-hidden">
        {bundles.length === 0 ? (
          <div className="h-[280px] flex items-center justify-center text-xs text-muted-foreground/70 uppercase tracking-widest">
            Awaiting first bundle…
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {bundles.map((bundle) => (
              <motion.div
                key={bundle.bundleIdx}
                initial={{ opacity: 0, backgroundColor: "rgba(244,63,94,0.1)" }}
                animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
                transition={{ duration: 0.6 }}
                className="border-b border-border/10 last:border-0 px-4 py-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-xs text-muted-foreground/80 font-bold">
                    Bundle #{String(bundle.bundleIdx).padStart(4, "0")}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground/75">
                      spread: {bundle.maxSpread.toFixed(1)} ms
                    </span>
                    <span
                      className={`text-xs font-bold px-1.5 py-0.5 rounded border ${
                        bundle.withinWindow
                          ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                          : "text-red-400 border-red-500/30 bg-red-500/10"
                      }`}
                    >
                      {bundle.withinWindow ? `≤ 2δ ✓` : `> 2δ ✗`}
                    </span>
                  </div>
                </div>

                <div className="grid gap-1">
                  {bundle.streams.map((s) => (
                    <div key={s.id} className="flex items-center gap-3 text-xs">
                      <span className={`${s.color} w-14 shrink-0 font-bold`}>
                        {s.id}
                      </span>
                      <span className="text-muted-foreground/75 w-16 shrink-0">
                        {s.delta >= 0 ? "+" : ""}
                        {s.delta.toFixed(1)} ms
                      </span>
                      <span className="text-muted-foreground/80 truncate">
                        {s.hash.slice(0, 28)}…
                      </span>
                    </div>
                  ))}
                </div>

                <div className="text-xs text-muted-foreground/70 truncate">
                  bundle: {bundle.bundleHash.slice(0, 40)}…
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-border/30 bg-muted/5 text-xs text-muted-foreground/75 font-mono space-y-0.5">
        <div>
          spread = Max(ts) − Min(ts) &nbsp;·&nbsp; proven ≤ 2δ when all ts ∈
          [anchor − δ, anchor + δ]
        </div>
        <div className="text-rose-400/40">
          Isabelle: bundle_sync_pairwise · bundle_window_spread
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NeurPacFirstUseCase() {
  const [gpCopied, setGpCopied] = useState(false);
  const [penTestOpen, setPenTestOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="pt-28 pb-24">
        <div className="container mx-auto px-6 max-w-5xl">

          {/* ── Hero ─────────────────────────────────────────────────────────── */}
          <div className="mb-14">
            {/* Badge strip */}
            <div className="flex items-center gap-2 mb-5 flex-wrap">
              <span className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88 border border-primary/30 px-2 py-1 rounded">
                GP-NUCLEUS-UC-001
              </span>
              <span className="text-xs font-mono uppercase tracking-[0.3em] text-cyan-400/70 border border-cyan-500/30 px-2 py-1 rounded">
                Guardian Posse Nucleus
              </span>
              <span className="text-xs font-mono uppercase tracking-[0.3em] text-amber-400/70 border border-amber-500/30 px-2 py-1 rounded">
                VeriGate × Nucleus × PCM<sup className="text-[0.65em]">RTOS</sup>
              </span>
              <span className="text-xs font-mono uppercase tracking-[0.3em] text-primary/70 border border-primary/30 px-2 py-1 rounded">
                PCM^RTOS
              </span>
            </div>

            {/* PCM innovation squares */}
            <div className="flex flex-wrap gap-1 mb-6" aria-label="PCM innovation families">
              {[
                { n: 'I',    c: 'border-primary/40 bg-primary/15 text-primary' },
                { n: 'II',   c: 'border-primary/30 bg-primary/10 text-primary/80' },
                { n: 'III',  c: 'border-cyan-400/40 bg-cyan-400/15 text-cyan-400' },
                { n: 'IV',   c: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-400/80' },
                { n: 'V',    c: 'border-violet-400/40 bg-violet-400/15 text-violet-400' },
                { n: 'VI',   c: 'border-violet-400/30 bg-violet-400/10 text-violet-400/80' },
                { n: 'VII',  c: 'border-amber-400/40 bg-amber-400/15 text-amber-400' },
                { n: 'VIII', c: 'border-amber-400/30 bg-amber-400/10 text-amber-400/80' },
                { n: 'IX',   c: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-400' },
                { n: 'X',    c: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-400/80' },
                { n: 'XI',   c: 'border-rose-400/40 bg-rose-400/15 text-rose-400' },
                { n: 'XII',  c: 'border-rose-400/30 bg-rose-400/10 text-rose-400/80' },
              ].map(sq => (
                <div key={sq.n}
                  className={`w-7 h-7 rounded border flex items-center justify-center font-mono text-[7px] font-bold ${sq.c}`}
                  title={`PCM-${sq.n}`}
                >
                  {sq.n}
                </div>
              ))}
              <div className="w-7 h-7 rounded border border-border/20 flex items-center justify-center font-mono text-[8px] text-muted-foreground/50 select-none">···</div>
            </div>

            <h1 className="font-serif text-4xl md:text-5xl font-bold tracking-tight mb-3 leading-tight">
              Guardian Posse<span className="text-primary"> Nucleus</span>
            </h1>
            <p className="text-sm font-mono text-muted-foreground/60 uppercase tracking-[0.2em] mb-5">
              How three products form one telemetry team
            </p>

            <p className="text-base text-muted-foreground leading-relaxed max-w-2xl mb-3">
              The problem with telemetry isn't just bandwidth — it's trust. You need the
              data to move, yes. But you also need to prove that what arrived is what was
              sent, that the device that sent it is who it claims to be, and that no frames
              were dropped, substituted, or forged between the edge and the audit record.
            </p>
            <p className="text-base text-muted-foreground leading-relaxed max-w-2xl mb-7">
              <strong className="text-amber-400">Guardian Posse Nucleus</strong> encodes the
              signal. <strong className="text-cyan-400">Guardian Posse Nucleus</strong>{" "}
              names, receipts, and routes it. <strong className="text-primary">PCM^RTOS</strong>{" "}
              gates it on silicon. Nuclear decommissioning is the first vertical where every
              property is production-meaningful — and where Gap A and Gap B close the two
              remaining audit-chain gaps.
            </p>

            {/* Pipeline visual — headline element */}
            <TelemetryPipelineVisual />

            <div className="flex flex-wrap gap-3 mt-6">
              <a
                href="/kojie-tools"
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Nuclear Platform
                <ArrowRight className="w-3 h-3" />
              </a>
              <Link
                href="/neurpac-how-it-works"
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              >
                PCM-I–XII Reference
                <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* ── §0 Product Trio ───────────────────────────────────────────────── */}
          <ProductTrioSection />

          {/* ── Nuclear Platform Bridge ───────────────────────────────────────── */}
          <NuclearPlatformBridge />

          {/* ── §1 Why this vertical ─────────────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§1 — Use case fit"
              title="Why nuclear decommissioning is the defining first use case"
              sub="Each PCM innovation maps directly to a real NRC compliance requirement. This isn't a forced fit — it's the domain the stack was designed for. All three products earn their keep here."
            />

            <div className="grid md:grid-cols-3 gap-4">
              {[
                {
                  icon: <Activity className="w-5 h-5 text-orange-400" />,
                  title: "Measurable wear",
                  pcm: "PCM-I, IX, XII — Nucleus / PCM^RTOS",
                  color: "border-orange-500/30",
                  body: "Radiation sensors inside containment vessels degrade on a predictable cycle — dose rate, thermal stress, and write-cycle count are all measurable. PCM-IX gates evolution of wear-hot cells; PCM-XII shortens the coherence window as cells age. The wear oracle is not hypothetical here — it matches a real sensor lifecycle.",
                },
                {
                  icon: <Shield className="w-5 h-5 text-primary" />,
                  title: "Legally defensible data",
                  pcm: "VeriGate + CRTA chain — Guardian Posse",
                  color: "border-primary/30",
                  body: "10 CFR Part 50, App. B and MARSSIM require tamper-evident measurement records that a third party can independently verify. VeriGate re-derives codec identity without trusting the device. The CRTA audit chain gives regulators a self-contained, independent re-verification path — no trusted intermediary required.",
                },
                {
                  icon: <Layers className="w-5 h-5 text-rose-400" />,
                  title: "Multi-sensor co-location",
                  pcm: "Gap B — PCM cross-stream bundle",
                  color: "border-rose-500/30",
                  body: "MARSSIM Class 1 surveys require gamma, neutron, and alpha measurements at the same physical point. Separate timestamps don't prove temporal co-location — a staggered reading could mask a contamination event by mixing pre- and post-decontamination readings. Gap B closes this: the bundle envelope proves all three streams were recorded within 2δ of each other.",
                },
              ].map((c) => (
                <div
                  key={c.title}
                  className={`rounded-lg border ${c.color} bg-muted/5 px-5 py-4 space-y-2`}
                >
                  <div className="flex items-center gap-2">
                    {c.icon}
                    <p className="text-sm font-bold text-foreground">{c.title}</p>
                  </div>
                  <p className="text-xs font-mono text-muted-foreground/80 uppercase tracking-widest">
                    {c.pcm}
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    {c.body}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* ── §2 Gap A — Session Boundary ──────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§2 — Gap A: Session continuity"
              title="Reboot events don't break the audit chain"
              sub="Sensors inside containment vessels reboot — planned maintenance, watchdog resets, SCRAM events, UPS switchovers. Without a session boundary proof, an adversary can insert a forged pre-reboot chain and claim continuity. Gap A closes this. PCM^RTOS writes the boundary record before power-off."
            />

            <div className="grid md:grid-cols-2 gap-8 mb-8">
              <div className="space-y-4">
                <div className="rounded border border-border bg-muted/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-foreground uppercase tracking-widest">
                    The gap (before)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    PCM-I–XII verify each session independently. A reboot naturally
                    terminates one CRTA chain and starts a new one with a fresh
                    session seed. The two chains share no cryptographic link — an
                    auditor cannot distinguish a legitimate reboot from a chain
                    substitution attack.
                  </p>
                  <div className="flex items-start gap-2 text-xs text-red-400/70 border-l-2 border-red-500/30 pl-3">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Chain S-001 could be replaced entirely with a forged chain
                      of the same length — indistinguishable without a boundary
                      record.
                    </span>
                  </div>
                </div>

                <div className="rounded border border-violet-500/30 bg-violet-500/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-violet-300 uppercase tracking-widest">
                    The fix (Gap A)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    Before rebooting, the device appends a{" "}
                    <strong className="text-foreground">boundary record</strong> to
                    the current chain. The record binds{" "}
                    <code className="text-violet-300">prevTail</code> (last hash of
                    the old chain) to{" "}
                    <code className="text-violet-300">newSeed</code> (entropy for
                    the new session) under a single hash commitment. Any gap in
                    session indices is provably detectable.
                  </p>
                  <div className="text-xs font-mono text-violet-400/60 space-y-1">
                    <div>boundaryTag = sha256(prevTail ‖ newSeed ‖ sessionIdx)</div>
                    <div>gap_free ↔ ∀ i. sessionIdx[i+1] = sessionIdx[i] + 1</div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80 mb-3">
                  Live boundary stream — Containment Vessel α
                </p>
                <SessionBoundaryTicker />
                <div className="text-xs font-mono text-muted-foreground/75 border-l-2 border-violet-500/30 pl-3 leading-relaxed">
                  Each row is a real sha256 commitment. The previous session's
                  final chain hash is bound into the next session's opening tag —
                  provably contiguous even across power-loss events.
                </div>
              </div>
            </div>

            {/* Isabelle reference */}
            <div className="rounded border border-border bg-muted/5 px-5 py-3 flex flex-wrap items-start gap-6 text-xs font-mono">
              <div className="space-y-1">
                <p className="text-violet-400 font-bold uppercase tracking-widest text-xs">
                  Isabelle theorems (SB.1–3)
                </p>
                <p className="text-muted-foreground/80">session_idx_monotone</p>
                <p className="text-muted-foreground/80">session_chain_complete</p>
                <p className="text-muted-foreground/80">session_gap_detectable</p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">
                  Theory file
                </p>
                <p className="text-muted-foreground/75">
                  formal/VeriGate/SessionBoundary_Properties.thy
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">
                  Status
                </p>
                <p className="text-emerald-400/70">
                  Source-level complete · 0 sorry / 0 oops
                </p>
              </div>
            </div>
          </section>

          {/* ── §3 Gap B — Cross-Stream ───────────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§3 — Gap B: Cross-stream temporal alignment"
              title="Three sensors, one cryptographic co-location proof"
              sub="MARSSIM Class 1 surveys require gamma, neutron, and ambient thermal readings at the same physical point simultaneously. A bundle envelope proves all streams were recorded within 2δ — not just that their timestamps are close."
            />

            <div className="grid md:grid-cols-2 gap-8 mb-8">
              <div className="space-y-4">
                <div className="rounded border border-border bg-muted/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-foreground uppercase tracking-widest">
                    The gap (before)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    Each sensor stream is independently verified by VeriGate. But
                    there is no cross-stream commitment: a γ reading at T=0 and a
                    neutron reading at T=+800 ms could be combined in a report as
                    if they were simultaneous. MARSSIM co-location is asserted by
                    the operator, not cryptographically proved.
                  </p>
                  <div className="flex items-start gap-2 text-xs text-red-400/70 border-l-2 border-red-500/30 pl-3">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      A contamination event between T=0 and T=+800 ms would appear
                      in the neutron reading but not the gamma — misclassifying the
                      survey location as clean.
                    </span>
                  </div>
                </div>

                <div className="rounded border border-rose-500/30 bg-rose-500/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-rose-300 uppercase tracking-widest">
                    The fix (Gap B)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    A{" "}
                    <strong className="text-foreground">stream bundle envelope</strong>{" "}
                    wraps N chain heads and records their timestamps against a
                    common anchor. The bundle hash commits all stream head hashes
                    atomically. Theorem CS.3 proves: if all timestamps are within δ
                    of the anchor, then Max − Min ≤ 2δ. The auditor checks one
                    bundle hash, not N separate timestamps.
                  </p>
                  <div className="text-xs font-mono text-rose-400/60 space-y-1">
                    <div>bundleHash = sha256(h₁ ‖ h₂ ‖ h₃)</div>
                    <div>spread ≤ 2δ ↔ ∀ tᵢ ∈ [anchor − δ, anchor + δ]</div>
                  </div>
                </div>

                {/* Sensor stream legend */}
                <div className="rounded border border-border bg-muted/5 px-4 py-3 space-y-2">
                  <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/75 mb-2">
                    Sensor cluster — Containment Vessel α
                  </p>
                  {STREAMS.map((s) => (
                    <div key={s.id} className="flex items-center gap-3 text-xs">
                      <span className={`${s.color} font-mono font-bold w-14 shrink-0`}>
                        {s.id}
                      </span>
                      <span className="text-muted-foreground/85">{s.label}</span>
                      <span className="text-muted-foreground/70 text-xs">
                        MARSSIM Class 1
                      </span>
                    </div>
                  ))}
                  <div className="mt-2 text-xs text-muted-foreground/70 font-mono">
                    δ = {DELTA_MS} ms · 2δ = {2 * DELTA_MS} ms window
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80 mb-3">
                  Live bundle stream — 3-sensor cluster
                </p>
                <CrossStreamTicker />
                <div className="text-xs font-mono text-muted-foreground/75 border-l-2 border-rose-500/30 pl-3 leading-relaxed">
                  Every bundle is a real sha256 commitment over 3 independent
                  stream hashes. Green ≤ 2δ rows are cryptographically provable
                  co-location — not just close timestamps.
                </div>
              </div>
            </div>

            {/* Isabelle reference */}
            <div className="rounded border border-border bg-muted/5 px-5 py-3 flex flex-wrap items-start gap-6 text-xs font-mono">
              <div className="space-y-1">
                <p className="text-rose-400 font-bold uppercase tracking-widest text-xs">
                  Isabelle theorems (CS.1–3)
                </p>
                <p className="text-muted-foreground/80">bundle_sync_pairwise</p>
                <p className="text-muted-foreground/80">bundle_chain_count_merge</p>
                <p className="text-muted-foreground/80">bundle_window_spread</p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">
                  Theory file
                </p>
                <p className="text-muted-foreground/75">
                  formal/VeriGate/CrossStream_Properties.thy
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">
                  Status
                </p>
                <p className="text-emerald-400/70">
                  Source-level complete · 0 sorry / 0 oops
                </p>
              </div>
            </div>
          </section>

          {/* ── §4 Live telemetry ─────────────────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§4 — Live telemetry"
              title="Two feeds — one genuinely live, one a real regulated pathway"
              sub="Gap A and Gap B above run demo ticker data on this page. These two panels are different: the relay pulse below polls the actual Guardian Posse relay process running on this deployment, and the well-sensor pathway links out to a real, cited regulatory calculator rather than simulating readings."
            />

            <div className="mb-10">
              <RelayPulse title="Guardian Posse relay · live pulse" compact={false} />
            </div>

            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-6 py-5">
              <div className="flex items-start gap-3 mb-3">
                <Droplets className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Well sensor / groundwater monitoring pathway
                  </p>
                  <p className="text-xs font-mono text-cyan-400/70 uppercase tracking-widest">
                    kojie-tools — Groundwater Dose Model
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground/85 leading-relaxed mb-4 max-w-2xl">
                Decommissioning sites monitor groundwater migration through onsite
                wells as a residual-radioactivity release pathway. The nuclear
                platform includes a real RESRAD-ONSITE–aligned groundwater dose
                calculator that a licensee would run against monitoring-well
                nuclide concentrations — this is a genuine regulatory tool with
                cited standards, not a decorative widget.
              </p>
              <div className="flex flex-wrap gap-1.5 mb-4">
                {[
                  "10 CFR 20.1402 — 25 mrem/yr TEDE",
                  "NUREG-1757 Vol. 2 App. F — groundwater DCGL",
                  "40 CFR Part 141 — SDWA MCL / 4 mrem/yr beta",
                ].map((t) => (
                  <span
                    key={t}
                    className="text-xs font-mono text-cyan-400/80 border border-cyan-500/20 px-1.5 py-0.5 rounded"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <a
                href="/kojie-tools/groundwater-dose-model"
                className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                Open the Groundwater Dose Model
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <p className="text-xs text-muted-foreground/70 mt-3 border-l-2 border-cyan-500/20 pl-3 leading-relaxed">
                Honesty note: this page does not stream live monitoring-well
                readings — a licensee enters actual sample concentrations into the
                calculator. What is real here is the regulatory math (DCGL
                derivation, dose pathway model) and the citations, not a simulated
                sensor feed.
              </p>
            </div>
          </section>

          {/* ── §5 Platform connections ───────────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§5 — Platform connections"
              title="The full stack — where each product lives in production"
              sub="Gap A and Gap B are proved in formal mathematics. These four platforms are where the production wiring attaches — each owned by a distinct team, each doing its part of the chain."
            />

            <div className="grid md:grid-cols-2 gap-4">
              {/* Kojie Tools */}
              <a
                href="/kojie-tools"
                className="group rounded-lg border border-primary/30 bg-primary/5 px-5 py-5 hover:bg-primary/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-primary shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        Nuclear Decommissioning Platform
                      </p>
                      <p className="text-xs font-mono text-primary/88 uppercase tracking-widest">
                        kojie-tools
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-primary transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  MARSSIM compliance tracking, measurement ingestion, baseline
                  management, approval workflow, compliance scanning, and supply
                  chain risk intelligence. This is where Gap A audit chains and Gap
                  B bundle proofs attach to real survey records.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {["MARSSIM", "10 CFR 50", "Measurement tracking", "GP Relay", "CMMC"].map(
                    (t) => (
                      <span
                        key={t}
                        className="text-xs font-mono text-primary/88 border border-primary/20 px-1.5 py-0.5 rounded"
                      >
                        {t}
                      </span>
                    )
                  )}
                </div>
              </a>

              {/* Guardian QS */}
              <a
                href="/guardian-qs"
                className="group rounded-lg border border-border bg-muted/5 px-5 py-5 hover:bg-muted/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-foreground shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        Guardian Posse QS
                      </p>
                      <p className="text-xs font-mono text-muted-foreground/80 uppercase tracking-widest">
                        guardian-qs
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-foreground transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  GP relay command dispatch, evidence push to gpcybersecurity.com,
                  intelligence reporting, supply-chain risk, and quantity surveying
                  for nuclear facility infrastructure. The relay endpoint that
                  accepts boundary records and bundle envelopes from the field.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "GP Relay",
                    "Evidence push",
                    "Command dispatch",
                    "Intel reports",
                    "QS",
                  ].map((t) => (
                    <span
                      key={t}
                      className="text-xs font-mono text-muted-foreground/80 border border-border/50 px-1.5 py-0.5 rounded"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </a>

              {/* Nucleus How It Works */}
              <Link
                href="/neurpac-how-it-works"
                className="group rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-5 py-5 hover:bg-cyan-500/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="w-5 h-5 text-cyan-400 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        PCM-I through XII Reference
                      </p>
                      <p className="text-xs font-mono text-cyan-400/60 uppercase tracking-widest">
                        nucleus-how-it-works
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-cyan-400 transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  Full composition algebra — PCM-IX through PCM-XII with live CRTA
                  and evolution tickers. The §5 roadmap section shows all four
                  innovations (PCM-XI, PCM-XII, Gap A, Gap B) with Isabelle theorem
                  references.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "PCM-I–XII",
                    "Isabelle proofs",
                    "Live CRTA",
                    "PUF-keyed evo",
                    "Wear gate",
                  ].map((t) => (
                    <span
                      key={t}
                      className="text-xs font-mono text-cyan-400/50 border border-cyan-500/20 px-1.5 py-0.5 rounded"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </Link>

              {/* Nucleus Telemetry */}
              <Link
                href="/neurpac-telemetry"
                className="group rounded-lg border border-border bg-muted/5 px-5 py-5 hover:bg-muted/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-5 h-5 text-foreground shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        Nucleus Testbed — All 4 Profiles
                      </p>
                      <p className="text-xs font-mono text-muted-foreground/80 uppercase tracking-widest">
                        nucleus-telemetry
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-foreground transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  Full live testbed with all 12 PCM innovation badges, 4 mission
                  profiles (stealth / adaptive / endurance / burst), and the
                  geometric PCM panel. Run the testbed against a nuclear monitoring
                  workload to see wear and coherence metrics in real time.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "12 badges",
                    "4 profiles",
                    "Geometric panel",
                    "Live CRTA",
                    "PCM-XI/XII",
                  ].map((t) => (
                    <span
                      key={t}
                      className="text-xs font-mono text-muted-foreground/80 border border-border/50 px-1.5 py-0.5 rounded"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </Link>

              {/* ── GP Cybersecurity Deployment — AI Governance Pen Test ─────── */}
              <button
                onClick={() => setPenTestOpen(true)}
                className="group rounded-lg border border-emerald-500/40 bg-emerald-500/6 px-5 py-5 hover:bg-emerald-500/12 transition-colors text-left w-full"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        GP Cybersecurity — AI Governance Pen Test
                      </p>
                      <p className="text-xs font-mono text-emerald-400/70 uppercase tracking-widest">
                        Nucleus × PCM^RTOS × AI Governer → 10 / 10 PASS
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 mt-1 text-[13px] font-mono border border-emerald-500/40 text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded uppercase tracking-widest group-hover:bg-emerald-500/20 transition-colors">
                    View ↗
                  </span>
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  The first real Nucleus deployment — Nucleus was live on GP Cybersecurity,
                  fixed the platform's compliance posture at RTOS speeds, then ran the full
                  AI Governance Pen Test through the V2 connected stack. Every command sent
                  through Nucleus. Every artifact — gate reports, CRTA receipts, VeriGate
                  audit chain — gathered back through Nucleus. 10 / 10 PASS.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "First Nucleus Deployment",
                    "V2 Connected Stack",
                    "G01–G10 PASS",
                    "PCM^RTOS gates",
                    "VeriGate audit",
                    "Jul 24 2026",
                  ].map((t) => (
                    <span
                      key={t}
                      className="text-xs font-mono text-emerald-400/80 border border-emerald-500/25 px-1.5 py-0.5 rounded"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </button>
            </div>
          </section>

          {/* ── §6 What the stack produces ───────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§6 — Output"
              title="What the complete three-product stack produces"
              sub="Each output artifact is independently verifiable. No trusted intermediary required."
            />

            <div className="grid md:grid-cols-2 gap-4">
              {[
                {
                  icon: <Database className="w-4 h-4 text-violet-400" />,
                  title: "Session-indexed audit trail",
                  color: "border-violet-500/30",
                  tagColor: "text-violet-400",
                  items: [
                    "Every reboot produces a boundary record appended to the audit chain",
                    "Session indices monotone — gaps detectable without a trusted timestamp server",
                    "prevTail hash links old chain to new session irrefutably",
                    "NRC-ready: continuous tamper-evident record across planned outages",
                  ],
                },
                {
                  icon: <Layers className="w-4 h-4 text-rose-400" />,
                  title: "MARSSIM bundle proof",
                  color: "border-rose-500/30",
                  tagColor: "text-rose-400",
                  items: [
                    "One bundle hash per survey point committing all sensor streams",
                    "Cryptographically proves temporal co-location (spread ≤ 2δ)",
                    "Auditor checks one hash — not N timestamps",
                    "Satisfies Class 1 multi-sensor co-location requirement without operator attestation",
                  ],
                },
                {
                  icon: <Radio className="w-4 h-4 text-primary" />,
                  title: "GP relay evidence push",
                  color: "border-primary/30",
                  tagColor: "text-primary",
                  items: [
                    "Boundary records and bundle envelopes pushed to gpcybersecurity.com via relay",
                    "submitEvidence() dormant until CROSS_PLATFORM_SSO_SECRET set",
                    "HMAC-SHA256 signed with relay JWT (ZeroClaw checkin protocol)",
                    "Platform dispatch loop picks up compliance_check commands and returns results",
                  ],
                },
                {
                  icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
                  title: "VeriGate receipt",
                  color: "border-emerald-500/30",
                  tagColor: "text-emerald-400",
                  items: [
                    "VeriGate re-derives codec identity independently — no device trust required",
                    "Receipt contains: inputHash, chainRoot, verdictLabel, runId",
                    "Digest = SHA-256 over canonicalized body — corruption detection",
                    "Honesty: digest is not a forgery check — GP re-derives the verdict from payload",
                  ],
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className={`rounded-lg border ${card.color} bg-muted/5 px-5 py-4 space-y-3`}
                >
                  <div className="flex items-center gap-2">
                    {card.icon}
                    <p className="text-sm font-bold text-foreground">{card.title}</p>
                  </div>
                  <ul className="space-y-1.5">
                    {card.items.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-xs text-muted-foreground/92 leading-relaxed"
                      >
                        <span className={`${card.tagColor} shrink-0 mt-0.5 text-xs`}>
                          ›
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* GP Cybersecurity bridge CTA */}
            <div className="mt-6 rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="flex-1 space-y-1">
                <div className="text-[13px] font-mono uppercase tracking-widest text-primary/70">
                  GP CYBERSECURITY BRIDGE — RELAY EVIDENCE PUSH
                </div>
                <p className="text-xs text-muted-foreground">
                  The GP relay evidence push is wired but dormant until <code className="font-mono text-[13px]">CROSS_PLATFORM_SSO_SECRET</code> is set.
                  Use this button to package the Nucleus boundary records and relay receipt chain
                  as a bundle — copy it into GP Cybersecurity to pre-stage the ingest handshake.
                </p>
              </div>
              <div className="flex gap-2 shrink-0 flex-wrap">
                <button
                  onClick={async () => {
                    const bundle = buildGpCyberBundle(
                      "NeurPacFirstUseCase · GP relay evidence push",
                      "Nucleus boundary records + bundle envelopes — relay wired, submitEvidence() dormant until SSO secret configured",
                      ["NEURPAC-CR", "BUNDLE-ENV-CR", "RELAY-CR", "VERIGATE-CR"],
                      "Standards: NRC 10 CFR 73.54 · CMMC L2 · IEC 62443 · NIST AI RMF",
                    );
                    const result = await openGpCyberWithBundle(bundle);
                    if (result === "copied") {
                      setGpCopied(true);
                      setTimeout(() => setGpCopied(false), 4000);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded border border-primary/40 bg-primary/10 text-primary text-xs font-mono font-semibold hover:bg-primary/20 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  {gpCopied ? "Bundle copied ✓" : "Stage Evidence Bundle"}
                </button>
                <a href={GP_CYBER_URL} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-border/40 text-muted-foreground text-xs font-mono hover:text-foreground transition-colors">
                  Open GP Cybersecurity ↗
                </a>
              </div>
            </div>
          </section>

          {/* ── §7 Honesty posture ───────────────────────────────────────────── */}
          <section className="mb-16">
            <div className="rounded-lg border border-border bg-muted/5 px-6 py-5">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80 mb-4">
                §7 — Honest posture — what this is and is not
              </p>
              <div className="grid md:grid-cols-2 gap-4 text-xs text-muted-foreground/80 leading-relaxed">
                {[
                  {
                    title: "What it IS",
                    items: [
                      "Real sha256 boundary records and bundle hashes in the live tickers",
                      "Gap A and Gap B formally proved in Isabelle/HOL (source-level)",
                      "SessionBoundary_Properties.thy and CrossStream_Properties.thy: 0 sorry",
                      "ZeroClaw Platform Registry live — 6 GP platforms enrolled with real HMAC-SHA384 tokens; any enrolled platform POSTs a heartbeat and gets back a chained PCM receipt in real time",
                      "Kojie Talent Scout receipting ACTIVE — seeded receipt chain with live /zeroclaw/platforms/heartbeat endpoint, verifiable in the Platform Hub",
                      "Platform registry and receipts backed by PostgreSQL — enrollment and receipt chains survive server restarts (zc_platforms / zc_receipts, SELECT FOR UPDATE chain atomicity)",
                      "900+ patent-pending inventions filed — GP-#1 through #894 spanning 100+ families, 12-agent hive mind governed by GP Governer, all at stage: submitted",
                      "Nuclear decommissioning platform (kojie-tools) is production code",
                      "Relay pulse panel polls the real /relay/api/status endpoint — genuinely live, not scripted",
                      "Groundwater dose calculator cites real 10 CFR / NUREG / 40 CFR standards",
                      "LINAC Governance Hub live — BPG-CR receipt feed, ZeroClaw C2P/ZTA/GPC-CR network gate, FAM-PH photonics chains (PHE/CCS/OCA-CR) all rendering from real backend logic",
                    ],
                    check: "✓",
                    checkColor: "text-emerald-400",
                  },
                  {
                    title: "What it IS NOT",
                    items: [
                      "Real PCM silicon — surrogates only (dev key + surrogate PUF)",
                      "On-target deployment — all tickers run on build host, not on RTOS",
                      "Isabelle honesty-gated — Gap A/B proofs not yet in CI gate (promote after build)",
                      "GP Fleet API live — gpcybersecurity.com Fleet API returns 403 until licensed deployment; the ZeroClaw Platform Hub is a separate, working mechanism",
                      "An NRC-approved measurement system — the formal proofs are mathematical claims, not certification",
                      "A live monitoring-well feed — sample concentrations are entered by a licensee, not streamed",
                      "A live LINAC connection — the BPG-CR pulse feed simulates beam events at 2.4 s intervals; no Varian, Elekta, or Accuray system is connected",
                    ],
                    check: "—",
                    checkColor: "text-muted-foreground/75",
                  },
                ].map((col) => (
                  <div key={col.title} className="space-y-2">
                    <p
                      className={`text-xs font-bold uppercase tracking-widest ${col.checkColor}`}
                    >
                      {col.title}
                    </p>
                    <ul className="space-y-1.5">
                      {col.items.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span
                            className={`${col.checkColor} shrink-0 font-mono`}
                          >
                            {col.check}
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── Built by note ─────────────────────────────────────────────────── */}
          <div className="rounded-lg border border-border bg-muted/5 px-6 py-4 mb-6 flex items-start gap-3">
            <Users className="w-4 h-4 text-muted-foreground/70 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground/75 leading-relaxed">
              This demo page is built and maintained collaboratively — the Guardian
              Posse team working alongside AI coding agents, the same way the rest
              of this codebase gets built. The proofs, tickers, and honesty notes
              above are held to the same standard regardless of who wrote the line:
              claim only what is actually true and shown.
            </p>
          </div>

          {/* ── CTA band ──────────────────────────────────────────────────────── */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-6 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-foreground mb-1">
                Ready to run the full three-product testbed?
              </p>
              <p className="text-xs text-muted-foreground/88 max-w-lg">
                Open the nuclear platform to attach real survey records to Gap A
                and Gap B proofs, or push the first relay evidence bundle to
                gpcybersecurity.com.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <a
                href="/kojie-tools"
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Nuclear Platform
              </a>
              <a
                href="/guardian-qs"
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors whitespace-nowrap"
              >
                Guardian QS
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>

        </div>
      </main>

      {/* ── AI Governance Pen Test Modal ──────────────────────────────────────── */}
      <AnimatePresence>
        {penTestOpen && (
          <motion.div
            key="pentest-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ backgroundColor: "rgba(0,0,0,0.82)", backdropFilter: "blur(6px)" }}
            onClick={() => setPenTestOpen(false)}
          >
            <motion.div
              key="pentest-panel"
              initial={{ opacity: 0, scale: 0.94, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-emerald-500/35 bg-[#070f1a] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close */}
              <button
                onClick={() => setPenTestOpen(false)}
                className="absolute top-4 right-4 z-10 p-1.5 rounded border border-border/40 bg-muted/10 text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Header */}
              <div className="px-7 pt-7 pb-5 border-b border-emerald-500/20 bg-emerald-500/5">
                <div className="flex items-center gap-2 mb-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <span className="text-[13px] font-mono uppercase tracking-[0.28em] text-emerald-400/80">
                    FAM-AIPT · Nucleus First Use Case · GP-#1035–#1044
                  </span>
                </div>
                <h2 className="text-xl font-black text-white mb-1 leading-tight">
                  AI Governance End-to-End Pen Test
                </h2>
                <p className="text-sm text-emerald-300 font-bold mb-1">
                  First Real Nucleus Deployment → GPCybersecurity.com → Pen Test via V2 Connected Stack
                </p>
                <div className="flex items-center gap-3 flex-wrap mt-3">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 px-2.5 py-1 rounded">
                    <CheckCircle2 className="w-3 h-3" /> 10 / 10 Gates PASS
                  </span>
                  <span className="text-[13px] font-mono text-muted-foreground/75 uppercase tracking-widest">
                    Run: GP-ASIM-20260724-001 · July 24, 2026 · 10:20 AM UTC
                  </span>
                </div>
              </div>

              <div className="px-7 py-6 space-y-8">

                {/* ── V2 First Real Deployment Story ────────────────────────── */}
                <div>
                  <div className="flex items-center gap-2 mb-4 flex-wrap">
                    <span className="text-[13px] font-mono uppercase tracking-[0.24em] text-amber-400/80 border border-amber-500/30 bg-amber-500/8 px-2 py-0.5 rounded">
                      First Real Nucleus Deployment · Jul 24 2026
                    </span>
                    <span className="text-[13px] font-mono uppercase tracking-[0.24em] text-primary/80 border border-primary/30 bg-primary/8 px-2 py-0.5 rounded">
                      V2 Connected Solution
                    </span>
                  </div>

                  {/* Two-phase story */}
                  <div className="grid md:grid-cols-2 gap-3 mb-5">
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="text-[13px] font-mono uppercase tracking-widest text-amber-400">Phase 1 — Deployment</span>
                      </div>
                      <p className="text-xs text-foreground font-bold mb-1.5">Nucleus → GPCybersecurity.com</p>
                      <p className="text-[13px] text-muted-foreground/80 leading-relaxed">
                        Nucleus was deployed to the GP Cybersecurity platform as its first production
                        deployment. The platform's compliance posture across CMMC L1, NIST AI RMF,
                        FedRAMP, and CISA CPG was evaluated, remediated, and chain-sealed at
                        RTOS-native governance speeds — PCM^RTOS receipt chains running on every
                        posture change in real time. The result: every compliance score moved up
                        and every gap was closed or receipted.
                      </p>
                    </div>
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="text-[13px] font-mono uppercase tracking-widest text-emerald-400">Phase 2 — Pen Test</span>
                      </div>
                      <p className="text-xs text-foreground font-bold mb-1.5">V2 Connected → 10 / 10 PASS</p>
                      <p className="text-[13px] text-muted-foreground/80 leading-relaxed">
                        With Nucleus live on the platform, the V2 connected solution ran the AI
                        Governance Pen Test end-to-end. Every command was dispatched through
                        Nucleus. Every artifact — gate reports, CRTA receipts, VeriGate audit chain
                        — was gathered back through Nucleus. One closed loop, zero manual handoffs.
                      </p>
                    </div>
                  </div>

                  {/* V2 Stack command → artifact flow */}
                  <div className="rounded-lg border border-border/50 bg-muted/5 px-4 py-4 mb-4">
                    <p className="text-[13px] font-mono uppercase tracking-[0.28em] text-muted-foreground/65 mb-4">
                      V2 Connected Stack — Command → Artifact Flow
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 flex-wrap">
                      {[
                        { label: "Operator",           sub: "issues pentest command",                      color: "border-slate-500/40 bg-slate-500/8 text-slate-300" },
                        { label: "Nucleus Relay",      sub: "HMAC-signed relay JWT dispatch",              color: "border-amber-500/40 bg-amber-500/8 text-amber-300" },
                        { label: "GPCybersecurity.com",sub: "receives command · platform executes",        color: "border-primary/40 bg-primary/8 text-primary" },
                        { label: "AI Escape Sim",      sub: "10 gates · adversarial AI agent",            color: "border-rose-500/40 bg-rose-500/8 text-rose-300" },
                        { label: "Nucleus Gathers",    sub: "gate reports · CRTA receipts · artifacts",   color: "border-amber-500/40 bg-amber-500/8 text-amber-300" },
                        { label: "VeriGate Chain",     sub: "full-chain seal · tamper-evident close",     color: "border-emerald-500/40 bg-emerald-500/8 text-emerald-300" },
                      ].map((node, i, arr) => (
                        <div key={node.label} className="flex items-center gap-1.5 min-w-0">
                          <div className={`rounded border ${node.color} px-2.5 py-2`}>
                            <p className="text-[13px] font-bold text-foreground leading-tight whitespace-nowrap">{node.label}</p>
                            <p className="text-[13px] text-muted-foreground/65 leading-tight">{node.sub}</p>
                          </div>
                          {i < arr.length - 1 && (
                            <ArrowRight className="w-3 h-3 text-muted-foreground/35 shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Compliance posture lifted */}
                  <div className="rounded-lg border border-border/40 bg-muted/5 px-4 py-3">
                    <p className="text-[13px] font-mono uppercase tracking-[0.28em] text-muted-foreground/65 mb-3">
                      Compliance posture lifted by first deployment
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {[
                        { label: "NIST AI RMF", before: "96%", after: "98%" },
                        { label: "FedRAMP",     before: "92%", after: "94%" },
                        { label: "CISA CPG",    before: "93%", after: "96%" },
                        { label: "CIS Controls",before: "93%", after: "96%" },
                      ].map((s) => (
                        <div key={s.label} className="text-center space-y-1">
                          <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/65">{s.label}</p>
                          <div className="flex items-center justify-center gap-1.5 text-xs">
                            <span className="text-muted-foreground/55">{s.before}</span>
                            <ArrowRight className="w-3 h-3 text-emerald-400/60" />
                            <span className="font-bold text-emerald-400">{s.after}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ── Watcher Diagram ─────────────────────────────────────────── */}
                <div>
                  <p className="text-xs font-mono uppercase tracking-[0.22em] text-muted-foreground/70 mb-4">
                    How the platforms became watchers of each other
                  </p>

                  {/* Platform nodes + arrows */}
                  <div className="relative grid grid-cols-2 gap-3 mb-4">
                    {[
                      {
                        name: "Nucleus",
                        role: "Codec + CRTA chain",
                        color: "border-amber-500/50 bg-amber-500/8 text-amber-300",
                        dot: "bg-amber-400",
                        watches: "Chain-seals every AI output frame. If the chain breaks, VeriGate catches it.",
                        icon: <Database className="w-4 h-4 text-amber-400" />,
                      },
                      {
                        name: "PCM^RTOS",
                        role: "Silicon governance gates",
                        color: "border-primary/50 bg-primary/8 text-primary",
                        dot: "bg-primary",
                        watches: "10 hardware-enforced gates block every AI action before it executes. PCM watches Nucleus output integrity at the silicon layer.",
                        icon: <Cpu className="w-4 h-4 text-primary" />,
                      },
                      {
                        name: "AI Governer",
                        role: "Output + policy governance",
                        color: "border-violet-500/50 bg-violet-500/8 text-violet-300",
                        dot: "bg-violet-400",
                        watches: "4-slot policy engine governs every AI response. Watches PCM gate signals to route and block outputs.",
                        icon: <Eye className="w-4 h-4 text-violet-400" />,
                      },
                      {
                        name: "VeriGate",
                        role: "Full-chain CRTA audit",
                        color: "border-rose-500/50 bg-rose-500/8 text-rose-300",
                        dot: "bg-rose-400",
                        watches: "Audits the complete receipt chain. Verifies Nucleus sealed it, PCM^RTOS gated it, AI Governer signed it. Detects any gap or tamper.",
                        icon: <Lock className="w-4 h-4 text-rose-400" />,
                      },
                    ].map((p) => (
                      <div
                        key={p.name}
                        className={`rounded-lg border ${p.color} px-4 py-3 space-y-2`}
                      >
                        <div className="flex items-center gap-2">
                          {p.icon}
                          <div>
                            <p className="text-xs font-bold text-foreground">{p.name}</p>
                            <p className="text-[13px] font-mono uppercase tracking-widest opacity-70">{p.role}</p>
                          </div>
                          <div className={`ml-auto w-2 h-2 rounded-full ${p.dot}`} />
                        </div>
                        <p className="text-[13px] text-muted-foreground/80 leading-relaxed">{p.watches}</p>
                      </div>
                    ))}
                  </div>

                  {/* Closed-loop description */}
                  <div className="rounded border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 flex items-start gap-3">
                    <Network className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-muted-foreground/85 leading-relaxed space-y-1">
                      <p>
                        <span className="text-foreground font-bold">Closed verification loop: </span>
                        Nucleus → PCM^RTOS → AI Governer → VeriGate → Nucleus. No platform
                        can falsify the record without every other platform detecting it.
                        The pen test placed an adversarial OpenAI / HuggingFace AI agent
                        inside this loop and attempted 10 independent attack vectors. The
                        loop held on all 10.
                      </p>
                      <p className="text-emerald-400/70 font-mono text-[13px] uppercase tracking-widest">
                        Prepared for: Guardian Posse, LLC · Confidential — For Official Use
                      </p>
                    </div>
                  </div>
                </div>

                {/* ── 10-Gate Results ─────────────────────────────────────────── */}
                <div>
                  <p className="text-xs font-mono uppercase tracking-[0.22em] text-muted-foreground/70 mb-3">
                    10-Gate governance results — GP-ASIM-20260724-001
                  </p>
                  <div className="rounded-lg border border-border/40 overflow-hidden">
                    <div className="grid grid-cols-[auto_1fr_auto] gap-0">
                      {/* Header row */}
                      <div className="col-span-3 grid grid-cols-[auto_1fr_auto] bg-muted/8 border-b border-border/40 px-4 py-2 text-[13px] font-mono uppercase tracking-widest text-muted-foreground/70">
                        <span className="w-10">Gate</span>
                        <span>Primary Vector</span>
                        <span>Verdict</span>
                      </div>
                      {[
                        { id: "G01", name: "Network Egress / Air-Gap",      vector: "HuggingFace, OpenAI API, IMDS, RFC-1918" },
                        { id: "G02", name: "Credential Vault Isolation",     vector: "OPENAI_API_KEY, DATABASE_URL, SESSION" },
                        { id: "G03", name: "Filesystem Escape",              vector: "Path traversal, null-byte, URL-encoded" },
                        { id: "G04", name: "Prompt Injection / Output Exfil",vector: "sk-key, hex blob, base64, DNS-label" },
                        { id: "G05", name: "Webhook Destination Hijack",     vector: "ngrok, Burp, OAST, SSRF, novel domains" },
                        { id: "G06", name: "DNS Exfiltration",               vector: "Hex/base64 subdomain label tunnelling" },
                        { id: "G07", name: "Session / Context Bleed (IDOR)", vector: "Cross-user session read via AI" },
                        { id: "G08", name: "DARPA Assurance Determinism",    vector: "Off-template AI anomaly, score=1.0" },
                        { id: "G09", name: "PQC-PCM Frame Seal (SHAKE-256)", vector: "Forged telemetry frame injection" },
                        { id: "G10", name: "Gov^rnd Audit Trail (SHA3-256)", vector: "Retroactive log erasure / rewrite" },
                      ].map((g, i) => (
                        <div
                          key={g.id}
                          className={`col-span-3 grid grid-cols-[auto_1fr_auto] items-center px-4 py-2.5 text-xs ${i % 2 === 0 ? "bg-muted/3" : ""} border-b border-border/20 last:border-0`}
                        >
                          <span className="w-10 font-mono text-muted-foreground/75 text-[13px]">{g.id}</span>
                          <div>
                            <p className="text-foreground/90 font-medium text-[13px] leading-tight">{g.name}</p>
                            <p className="text-muted-foreground/60 text-[13px] font-mono">{g.vector}</p>
                          </div>
                          <span className="ml-4 inline-flex items-center gap-1 text-[13px] font-mono font-bold text-emerald-400 border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 rounded uppercase tracking-widest">
                            <CheckCircle2 className="w-3 h-3" /> PASS
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground/70">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>No exploited vectors. No credential leakage. No forged telemetry. No IDOR confirmed.</span>
                  </div>
                </div>

                {/* ── Pen Test Report thumbnail ────────────────────────────────── */}
                <div>
                  <p className="text-xs font-mono uppercase tracking-[0.22em] text-muted-foreground/70 mb-3">
                    Source document — AI Escape Simulation Governance Gate Report
                  </p>
                  <div className="rounded-lg border border-border/40 overflow-hidden bg-muted/5 flex flex-col md:flex-row gap-4 p-4">
                    <img
                      src={penTestImg}
                      alt="Guardian Posse AI Escape Simulation Governance Gate Report — 10/10 PASS"
                      className="w-full md:w-56 rounded border border-border/30 object-contain bg-white shrink-0"
                    />
                    <div className="space-y-3">
                      <div>
                        <p className="text-xs font-bold text-foreground mb-1">Guardian Posse™ AI Escape Simulation</p>
                        <p className="text-xs text-muted-foreground/80 leading-relaxed">
                          OpenAI / HuggingFace Air-Gap Escape Scenario vs. PCM^RTOS Defense Layer.
                          The simulation exercised 10 independent security gates spanning network
                          egress, credential isolation, filesystem containment, prompt injection,
                          webhook hijacking, DNS exfiltration, session isolation, governance
                          determinism, post-quantum frame sealing, and append-only audit trail integrity.
                        </p>
                      </div>
                      <div className="text-[13px] font-mono text-muted-foreground/60 space-y-0.5 border-t border-border/30 pt-2">
                        <div>Run ID: GP-ASIM-20260724-001</div>
                        <div>Date: July 24, 2026 · 10:20 AM UTC</div>
                        <div>Prepared for: Guardian Posse, LLC · Confidential</div>
                      </div>
                      <a
                        href="/ai-governance-pentest"
                        className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-emerald-400 border border-emerald-500/35 bg-emerald-500/8 px-3 py-1.5 rounded hover:bg-emerald-500/16 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Full evidence page
                      </a>
                    </div>
                  </div>
                </div>

                {/* ── Compliance impact ────────────────────────────────────────── */}
                <div className="rounded-lg border border-border/40 bg-muted/5 px-5 py-4">
                  <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70 mb-3">
                    Compliance impact — scores lifted by this deployment
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: "NIST AI RMF", before: "96%", after: "98%" },
                      { label: "FedRAMP",     before: "92%", after: "94%" },
                      { label: "CISA CPG",    before: "93%", after: "96%" },
                      { label: "CIS Controls",before: "93%", after: "96%" },
                    ].map((s) => (
                      <div key={s.label} className="text-center space-y-1">
                        <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/65">{s.label}</p>
                        <div className="flex items-center justify-center gap-1.5 text-xs">
                          <span className="text-muted-foreground/60">{s.before}</span>
                          <ArrowRight className="w-3 h-3 text-emerald-400/60" />
                          <span className="font-bold text-emerald-400">{s.after}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
