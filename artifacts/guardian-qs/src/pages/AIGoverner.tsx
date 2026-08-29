/**
 * AI Governer · Guardian QS
 *
 * Nuclear decommissioning AI governance hub — eight specialised agents
 * covering the full D&D lifecycle, anchored to PCM^RTOS patent chain
 * GP-#1141–#1150 and bridged to SpiderClaw, CMMC, and SIEM.
 */
import { Link } from "wouter";
import { useGovernanceFeed } from "@/hooks/use-quadradisic";
import {
  Brain, Shield, ShieldCheck, ShieldAlert, Zap, Activity, Network,
  Cpu, Database, Radio, GitMerge, ArrowRight, CheckCircle2, Clock,
  FileText, BarChart3, Layers, ExternalLink, TrendingUp, Lock,
  FlaskConical, Radiation, BookOpen, AlertTriangle, Heart, Loader2
} from "lucide-react";

// ── Agent definitions ─────────────────────────────────────────────────────────

const AGENTS = [
  {
    id: "alara",
    name: "ALARA Monitor",
    role: "Radiation Protection",
    description:
      "Real-time dose budget tracking and ALARA goal compliance against NRC RG 8.10 investigation levels. Monitors collective dose variance and flags individuals approaching quarterly thresholds.",
    standard: "NRC RG 8.10 · 10 CFR 20.1101",
    status: "active" as const,
    color: "emerald",
    icon: Radiation,
    link: "/occupational-dose",
  },
  {
    id: "survey",
    name: "Survey Intelligence",
    role: "MARSSIM & FSS Planning",
    description:
      "Scan grid optimisation, statistical test advisor (WRS / Sign Test), and data quality objective review per MARSSIM NUREG-1575. Flags survey unit exceedances before they reach the NRC.",
    standard: "MARSSIM NUREG-1575 · 10 CFR 20.1402",
    status: "active" as const,
    color: "sky",
    icon: Brain,
    link: "/site-intelligence",
  },
  {
    id: "nrc",
    name: "NRC Filing Agent",
    role: "License Termination Documentation",
    description:
      "Automated PSDAR, LTP, and 50.82 certification chain. Cross-references all regulatory citations, flags missing 10 CFR 50 appendix items, and receipts every document submission.",
    standard: "10 CFR 50.82 · NUREG-1700 Rev 2",
    status: "active" as const,
    color: "orange",
    icon: FileText,
    link: "/psdar-builder",
  },
  {
    id: "waste",
    name: "Waste Classifier",
    role: "LLW Classification & Manifest Chain",
    description:
      "LLW classification per 10 CFR 61.55 Tables 1 & 2, LLRW manifest generation, and Bateman ingrowth tracking for Pu-241 → Am-241. Every classification is receipted to the PCM^RTOS chain.",
    standard: "10 CFR 61.55 · NUREG/CR-3474 · IAEA SRS-44",
    status: "active" as const,
    color: "amber",
    icon: FlaskConical,
    link: "/projects",
  },
  {
    id: "pcm",
    name: "PCM Chain Verifier",
    role: "Receipt Integrity & CMII Bridge",
    description:
      "Continuous audit of PCM^RTOS receipt continuity across project milestones. Verifies CMII change-control receipts, flags chain gaps, and exports OSCAL-compatible evidence packages.",
    standard: "PCM^RTOS GP-#1141–#1150 · NIST SP 800-53 AU-10",
    status: "active" as const,
    color: "sky",
    icon: GitMerge,
    link: "/chain-builder",
  },
  {
    id: "spiderclaw",
    name: "Alignment Bridge",
    role: "AI Governance through Alignment",
    description:
      "On-premise AI inference and FAM-CTF character alignment gate. Routes regulatory queries to locally-hosted models, enforces CTFVA-CR / CTFCA-CR receipts before inference is actioned, and bridges character-aligned results into the PCM^RTOS chain. Not agreeable. Aligned.",
    standard: "NIST AI RMF GOVERN 1.1 · FAM-CTF GP-#1211–#1218 · CMMC L2 CM.2.061",
    status: "ready" as const,
    color: "emerald",
    icon: Cpu,
    link: "/spiderclaw-agent-hub",
  },
  {
    id: "schedule",
    name: "Schedule Intelligence",
    role: "Decommissioning EVM & Risk",
    description:
      "S-curve monitoring, earned value management, and Monte Carlo schedule risk for the full D&D programme. Surfaces critical-path variance before it becomes a regulatory delay.",
    standard: "ANSI/EIA-748 EVM · NRC NUREG-1821",
    status: "active" as const,
    color: "sky",
    icon: BarChart3,
    link: "/program",
  },
  {
    id: "cyber",
    name: "Cyber Sentinel",
    role: "OT/IT Cybersecurity Posture",
    description:
      "CMMC L2 compliance monitoring, SIEM receipt bridge, KEV catalog cross-check, and SpiderClaw platform gap analysis for nuclear OT environments. Feeds directly into NERC CIP evidence packages.",
    standard: "CMMC L2 · NIST SP 800-82 Rev 3 · NERC CIP-005",
    status: "active" as const,
    color: "rose",
    icon: ShieldAlert,
    link: "/zeroclaw-compliance",
  },
];

// ── Posture scores ────────────────────────────────────────────────────────────

const POSTURE = [
  { label: "CMMC L2 Readiness",     value: 96, target: 98,  color: "primary",   icon: ShieldCheck },
  { label: "NRC 10 CFR Compliance", value: 96, target: 98,  color: "emerald",   icon: Shield },
  { label: "NIST AI RMF",           value: 98, target: 99,  color: "sky",       icon: Brain },
  { label: "PCM^RTOS Chain",        value: 99, target: 99,  color: "secondary", icon: GitMerge },
  { label: "Character Alignment",   value: 100, target: 100, color: "rose",     icon: Heart },
];

// ── Patent chain ──────────────────────────────────────────────────────────────

const PATENTS = [
  { id: "GP-#1141", code: "QPCM1", title: "Governed D&D Project Control Matrix" },
  { id: "GP-#1142", code: "QPCM2", title: "ALARA PCM Real-Time Monitor" },
  { id: "GP-#1143", code: "QPCM3", title: "MARSSIM Survey Verification Chain" },
  { id: "GP-#1144", code: "QPCM4", title: "NRC License Termination PCM Gate" },
  { id: "GP-#1145", code: "QPCM5", title: "Decom Schedule RTOS Spine" },
  { id: "GP-#1146", code: "QPCM6", title: "Waste Classification Proof Chain" },
  { id: "GP-#1147", code: "QPCM7", title: "AI Governor Nuclear Safety Monitor" },
  { id: "GP-#1148", code: "QPCM8", title: "SpiderClaw-PCM Intelligence Bridge" },
  { id: "GP-#1149", code: "QPCM9", title: "Site Intelligence PCM Seal" },
  { id: "GP-#1150", code: "QPCMSD-CR", title: "FAM-QPCM Chain Receipt" },
];

// ── Quick-access links ────────────────────────────────────────────────────────

const QUICK_LINKS = [
  { label: "Alignment Hub",      href: "/spiderclaw-agent-hub",   icon: Cpu,        color: "text-emerald-400" },
  { label: "Gov Agent Chain",    href: "/gov-agent-chain",        icon: Network,    color: "text-violet-400" },
  { label: "SpiderClaw Posture",   href: "/zeroclaw-compliance",    icon: ShieldCheck,color: "text-primary" },
  { label: "CMMC Evidence",      href: "/cmmc-evidence",          icon: Shield,     color: "text-primary" },
  { label: "SIEM Bridge",        href: "/siem-bridge",            icon: Zap,        color: "text-secondary" },
  { label: "Chain Builder",      href: "/chain-builder",          icon: GitMerge,   color: "text-sky-400" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  ready:  "bg-primary/15    text-primary      border-primary/30",
  idle:   "bg-slate-500/15  text-slate-400    border-slate-500/30",
};

const AGENT_BORDER: Record<string, string> = {
  emerald: "border-emerald-500/25 hover:border-emerald-500/50",
  sky:     "border-primary/25    hover:border-primary/50",
  orange:  "border-orange-500/25 hover:border-orange-400/50",
  amber:   "border-secondary/25  hover:border-secondary/50",
  rose:    "border-rose-500/25   hover:border-rose-400/50",
};

const AGENT_ICON: Record<string, string> = {
  emerald: "text-emerald-400",
  sky:     "text-primary",
  orange:  "text-orange-400",
  amber:   "text-secondary",
  rose:    "text-rose-400",
};

const POSTURE_RING: Record<string, string> = {
  primary:   "stroke-primary",
  emerald:   "stroke-emerald-400",
  sky:       "stroke-sky-400",
  secondary: "stroke-secondary",
  rose:      "stroke-rose-400",
};

function PostureRing({ value, color }: { value: number; color: string }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - value / 100);
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
      <circle cx="28" cy="28" r={r} fill="none" stroke="currentColor"
        strokeWidth="4" className="text-white/8" />
      <circle cx="28" cy="28" r={r} fill="none"
        strokeWidth="4" strokeLinecap="round"
        strokeDasharray={circ} strokeDashoffset={offset}
        className={`transition-all duration-1000 ${POSTURE_RING[color]}`} />
    </svg>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function AIGoverner() {
  const { data: feedData, isLoading: feedLoading } = useGovernanceFeed();
  const quadradisicDecisions = feedData?.quadradisicDecisions ?? [];

  return (
    <div className="min-h-screen bg-background">
      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-b border-border/40 bg-card/60">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background:
            "radial-gradient(900px 500px at 5% -10%, rgba(0,229,255,0.06), transparent 65%)," +
            "radial-gradient(700px 400px at 95% 110%, rgba(255,184,0,0.04), transparent 65%)" }} />
        <div className="relative max-w-5xl mx-auto px-6 py-12">
          <div className="flex items-center gap-2 mb-4">
            <Brain className="w-5 h-5 text-primary" />
            <span className="text-sm text-primary font-medium italic tracking-wide">
              Guardian QS · PCM^RTOS Nuclear D&D Governance
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white mb-4 leading-tight">
            AI Governer
          </h1>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mb-6">
            Eight specialised AI agents govern the full nuclear decommissioning lifecycle —
            from ALARA dose compliance through NRC license termination. Every inference
            is receipted to the PCM^RTOS chain and independently auditable.
          </p>
          <div className="flex flex-wrap gap-3">
            <span className="px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/30 text-primary text-xs font-medium">
              GP-#1141–#1150 · FAM-QPCM
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
              NIST AI RMF · GOVERN 1.1
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-xs font-medium">
              CMMC L2 · AI.3.001
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
              FAM-CTF · GP-#1211–#1218 · Character Alignment
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">

        {/* ── Posture scores ───────────────────────────────────────────────── */}
        <section>
          <h2 className="text-xl font-display font-semibold text-white mb-6">
            Governance Posture
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {POSTURE.map(p => (
              <div key={p.label}
                className="relative rounded-2xl border border-border/60 bg-card/80 p-5 flex flex-col items-center gap-3 text-center">
                <div className="relative">
                  <PostureRing value={p.value} color={p.color} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-sm font-bold text-white">{p.value}%</span>
                  </div>
                </div>
                <div>
                  <p.icon className={`w-4 h-4 mx-auto mb-1 ${
                    p.color === "primary" ? "text-primary" :
                    p.color === "emerald" ? "text-emerald-400" :
                    p.color === "sky" ? "text-sky-400" :
                    p.color === "rose" ? "text-rose-400" : "text-secondary"}`} />
                  <p className="text-xs font-medium text-slate-300 leading-snug">{p.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Target {p.target}%</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Governance Feed ───────────────────────────────────────────────── */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-display font-semibold text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Live Governance Feed
            </h2>
            <Link href="/quadradisic-compute">
              <span className="text-sm text-primary hover:text-white transition-colors cursor-pointer font-medium flex items-center gap-1">
                Quadradisic Declaration <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          </div>
          <div className="rounded-2xl border border-border/60 bg-card/60 p-1">
            {feedLoading ? (
              <div className="p-8 flex items-center justify-center text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : quadradisicDecisions.length > 0 ? (
              <div className="divide-y divide-border/40">
                {quadradisicDecisions.slice(0, 5).map((item) => (
                  <div key={item.recordedAt} className="flex items-center gap-4 p-4 hover:bg-white/5 transition-colors" data-testid="row-qgx-decision">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-xs font-bold uppercase tracking-wider ${item.authorized ? "text-emerald-400" : "text-rose-400"}`}>
                          {item.authorized ? "AUTHORIZED" : "DENIED"}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 border border-slate-700 rounded px-1.5 py-0.5">QGX POLICY RECEIPT</span>
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        Governed declaration · {item.keyed ? "keyed evidence" : "unkeyed evidence"}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <div className="text-[10px] text-slate-500 uppercase font-bold">{item.quorum}/{item.requiredQuorum} QUORUM</div>
                      <div className="text-[10px] text-slate-500">{new Date(item.recordedAt).toLocaleTimeString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 flex items-center justify-center text-slate-500 text-sm">
                No governance receipts found in the active window.
              </div>
            )}
          </div>
        </section>

        {/* ── Agent grid ───────────────────────────────────────────────────── */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-display font-semibold text-white">
              Governance Agents
            </h2>
            <span className="text-sm text-slate-400 italic">
              {AGENTS.filter(a => a.status === "active").length} of {AGENTS.length} active
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {AGENTS.map(agent => {
              const Icon = agent.icon;
              return (
                <Link key={agent.id} href={agent.link}>
                  <div className={`rounded-2xl border bg-card/60 p-5 group cursor-pointer
                    transition-all duration-200 hover:bg-card
                    ${AGENT_BORDER[agent.color] ?? "border-border/60 hover:border-border"}`}>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl bg-card border border-border/60
                          flex items-center justify-center shrink-0`}>
                          <Icon className={`w-4 h-4 ${AGENT_ICON[agent.color] ?? "text-slate-400"}`} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white leading-snug">
                            {agent.name}
                          </p>
                          <p className="text-xs text-slate-500">{agent.role}</p>
                        </div>
                      </div>
                      <span className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded border
                        ${STATUS_STYLES[agent.status]}`}>
                        {agent.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed mb-3">
                      {agent.description}
                    </p>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 italic font-medium">
                        {agent.standard}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-primary
                        transition-colors shrink-0" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* ── Quick access ─────────────────────────────────────────────────── */}
        <section>
          <h2 className="text-xl font-display font-semibold text-white mb-5">
            Quick Access
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {QUICK_LINKS.map(link => {
              const Icon = link.icon;
              return (
                <Link key={link.href} href={link.href}>
                  <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-border/50
                    bg-card/60 hover:bg-card hover:border-border transition-all group cursor-pointer">
                    <Icon className={`w-4 h-4 shrink-0 ${link.color}`} />
                    <span className="text-sm font-medium text-white/90 group-hover:text-white
                      transition-colors">{link.label}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* ── Gov^rnd Agent Chain cross-link ───────────────────────────────── */}
        <section>
          <Link href="/gov-agent-chain">
            <div className="rounded-2xl border border-violet-500/25 bg-violet-500/5 p-6 group cursor-pointer hover:border-violet-500/40 hover:bg-violet-500/8 transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="p-2.5 rounded-xl bg-violet-500/15 border border-violet-500/25 shrink-0">
                    <Network className="w-5 h-5 text-violet-400" />
                  </div>
                  <div>
                    <div className="font-mono text-[10px] text-violet-500 uppercase tracking-widest mb-1">
                      FAM-GGA · GP-#1195–#1202 · New
                    </div>
                    <h3 className="text-base font-semibold text-white mb-1.5">
                      Gov^rnd Agent Governance Attestation Chain
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
                      8 inventions. The first cryptographic receipt chain in which AI agents audit
                      each other — decision receipts, peer vetting, watchdog rings, memory integrity,
                      handoff governance, council verdicts, and platform attestation. Agents watching
                      agents' backs.
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {["GGAD","GGAV","GGAW","GGAM","GGAH","GGAC","GGAP","GGASD-CR"].map(c => (
                        <span key={c} className="font-mono text-[10px] px-1.5 py-0.5 rounded text-violet-300 bg-violet-500/10 border border-violet-500/20">{c}</span>
                      ))}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-violet-500 group-hover:translate-x-1 transition-transform shrink-0 mt-1" />
              </div>
            </div>
          </Link>
        </section>

        {/* ── FAM-CTF Character Alignment cross-link ───────────────────────── */}
        <section>
          <Link href="/spiderclaw-agent-hub">
            <div className="rounded-2xl border border-rose-500/25 bg-rose-500/4 p-6 group cursor-pointer hover:border-rose-500/40 hover:bg-rose-500/8 transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/25 shrink-0">
                    <Lock className="w-5 h-5 text-rose-400" />
                  </div>
                  <div>
                    <div className="font-mono text-[10px] text-rose-400 uppercase tracking-widest mb-1">
                      FAM-CTF · GP-#1211–#1218 · Character of True Friendship
                    </div>
                    <h3 className="text-base font-semibold text-white mb-1.5">
                      AI Governance through Alignment
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
                      8 inventions. The first governance patent family that receipts agent <em>values</em> — not just outputs.
                      CTFVA-CR seals values per epoch. CTFCA-CR distinguishes character-aligned consensus from instruction-compliant consensus.
                      CTFSD-CR feeds GGASD-CR — character alignment is the foundation agent governance is built on.{" "}
                      <span className="text-rose-300 font-semibold">Not agreeable. Aligned.</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {["CTFVA-CR","CTFPA-CR","CTFCA-CR","CTFWA-CR","CTFCS-CR","CTFRP-CR","CTFNA-CR","CTFSD-CR"].map(c => (
                        <span key={c} className="font-mono text-[10px] px-1.5 py-0.5 rounded text-rose-300 bg-rose-500/10 border border-rose-500/20">{c}</span>
                      ))}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-rose-400 group-hover:translate-x-1 transition-transform shrink-0 mt-1" />
              </div>
            </div>
          </Link>
        </section>

        {/* ── PCM^RTOS patent chain ─────────────────────────────────────────── */}
        <section>
          <div className="rounded-2xl border border-border/60 bg-card/60 p-6">
            <div className="flex items-center gap-3 mb-6">
              <Layers className="w-5 h-5 text-primary" />
              <div>
                <h2 className="text-lg font-display font-semibold text-white">
                  PCM^RTOS Patent Chain — FAM-QPCM
                </h2>
                <p className="text-sm text-slate-400 mt-0.5 italic">
                  GP-#1141–#1150 · Guardian QS Nuclear D&D Governance Suite
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {PATENTS.map((p, i) => (
                <div key={p.id}
                  className="flex items-center gap-4 px-4 py-2.5 rounded-lg bg-background/60
                    border border-border/40 hover:border-primary/30 transition-colors">
                  <span className="text-[11px] font-mono text-primary/60 w-24 shrink-0">
                    {p.id}
                  </span>
                  <span className="text-xs font-medium text-primary/80 w-20 shrink-0 italic">
                    {p.code}
                  </span>
                  <span className="text-sm text-slate-300 flex-1">{p.title}</span>
                  <span className="text-[10px] text-slate-600 shrink-0 px-2 py-0.5 rounded
                    border border-slate-700/50 bg-slate-800/30">
                    preparing
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500 italic mt-4 leading-relaxed">
              All inventions filed as provisional patent applications. "Preparing" = pre-filing
              disclosure stage. Standards mapped: NIST SP 800-53 rev5 · CMMC L2 · FedRAMP
              Moderate · NIST AI RMF · IEC 62443-3-3 · 10 CFR 50 · NUREG-1575.
            </p>
          </div>
        </section>

      </div>
    </div>
  );
}
