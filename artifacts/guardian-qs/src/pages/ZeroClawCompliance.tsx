import { useState } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, Radio, Lock, Zap, GitMerge, Activity, ArrowRight, BookOpen, Download, Loader2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { ZeroClawComplianceWidget } from "@/components/ZeroClawComplianceWidget";
import { ZeroClawComplianceScorecard } from "@/components/ZeroClawComplianceScorecard";
import { TrainZeroClawModal } from "@/components/TrainZeroClawModal";

const reveal = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.5, ease: "easeOut" },
} as const;

const CHAINS = [
  {
    acronym: "C2P-CR",
    name: "Command & Control Provenance",
    gp: "#138",
    icon: Radio,
    color: "#00E5FF",
    desc: "Seals every C2 command with sender identity, timestamp, and chain binding. No command enters the system without an immutable receipt proving who authorized it, when, and under what mission context.",
    standards: ["NIST SP 800-172", "CMMC AC.3.012", "DoD IL5"],
  },
  {
    acronym: "ZCR-SR",
    name: "SpiderClaw Receipt",
    gp: "#139",
    icon: ShieldCheck,
    color: "#00E5FF",
    desc: "The core SpiderClaw governance receipt — every sealed event is chained to the previous, forming a tamper-evident, hash-linked log that cannot be silently altered or reordered.",
    standards: ["NIST AU-9", "CMMC AU.3.045", "ICS-CERT"],
  },
  {
    acronym: "TIA-CR",
    name: "Threat Intelligence Attestation",
    gp: "#140",
    icon: Activity,
    color: "#F59E0B",
    desc: "Attests threat intelligence ingestion — what was received, from which feed, when, and how it changed the system's threat posture. Every TIA event is receipted before it affects any downstream decision.",
    standards: ["STIX/TAXII", "MITRE ATT&CK", "CMMC IR.3.098"],
  },
  {
    acronym: "RoE-BR",
    name: "Rules of Engagement Binding Receipt",
    gp: "#141",
    icon: Lock,
    color: "#F59E0B",
    desc: "Binds approved rules of engagement to every autonomous or semi-autonomous action. Proves that the action was within the authorized parameters at the moment of execution — the RoE was not overridden or bypassed.",
    standards: ["CJCS 3121.01B", "LOAC", "DoD Directive 3000.09"],
  },
  {
    acronym: "ZTA-SR",
    name: "Zero Trust Architecture",
    gp: "#142",
    icon: Zap,
    color: "#8B5CF6",
    desc: "Receipts every identity verification and access decision. Continuous zero-trust evidence — each authentication event, each policy evaluation, and each access grant or denial is sealed into the chain.",
    standards: ["NIST SP 800-207", "CISA ZTA", "CMMC IA.3.083"],
  },
  {
    acronym: "GPC-CR",
    name: "Guardian Posse Compliance",
    gp: "#143",
    icon: GitMerge,
    color: "#8B5CF6",
    desc: "The compliance spine that bridges FAM-NW (nuclear water governance), FAM-ZC (SpiderClaw), and VeriGate into a single unified receipt. GPC-CR closes the loop across all three chains with a single cross-chain integrity proof.",
    standards: ["VeriGate v1", "FAM-NW", "FAM-ZC"],
  },
];

export default function ZeroClawCompliance() {
  const [showTrain,   setShowTrain]   = useState(false);
  const [trainDefault, setTrainDefault] = useState<{ vertical?: string; category?: string }>({});
  const [scoreKey,   setScoreKey]   = useState(0);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  const openTrain = (vertical?: string, category?: string) => {
    setTrainDefault({ vertical, category });
    setShowTrain(true);
  };

  const downloadScorecardPdf = async () => {
    setPdfGenerating(true);
    try {
      const [{ pdf }, { ScorecardPdf }, React] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/lib/cmmc-scorecard-pdf"),
        import("react"),
      ]);
      const blob = await pdf(React.default.createElement(ScorecardPdf)).toBlob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `gp-cmmc-l2-scorecard-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setPdfGenerating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-16">
      <SiteMeta
        title="SpiderClaw Compliance — GP-#138–#143"
        description="Live SpiderClaw FAM-ZC compliance chain status. Six chains: C2P / ZCR / TIA / RoE / ZTA / GPC — all live."
      />

      {/* Hero */}
      <motion.div {...reveal} className="space-y-3 pt-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-cyan-400" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">
            FAM-ZC · GP-#138–#143
          </span>
        </div>
        <h1 className="text-3xl font-black tracking-tight">SpiderClaw Compliance</h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Six live receipt chains that seal command provenance, threat intelligence, rules of engagement,
          zero-trust access decisions, and cross-domain compliance into a single tamper-evident record.
          Every chain is live and rotating tags every 60 seconds.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href="/guardianposse-grid/zeroclaw"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/20 transition-colors text-sm font-mono font-bold"
          >
            <ArrowRight className="w-4 h-4" />
            View Full Chain Hub
          </a>
          <a
            href="/guardianposse-grid/nucleus-zeroclaw-gov"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-500/10 border border-violet-500/30 text-violet-400 hover:bg-violet-500/20 transition-colors text-sm font-mono font-bold"
          >
            <GitMerge className="w-4 h-4" />
            Nucleus Bridge
          </a>
          <button
            onClick={() => openTrain()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 transition-colors text-sm font-mono font-bold"
          >
            <BookOpen className="w-4 h-4" />
            Train SpiderClaw
          </button>
        </div>
      </motion.div>

      {/* Compliance Scorecard */}
      <motion.div {...reveal} transition={{ duration: 0.5, delay: 0.08 }}>
        <div className="mb-3 flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground">
              Compliance Scorecard — Goal: 100% All Verticals
            </h2>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Submit training documents to advance each vertical toward 100% compliance coverage.
              Each submission is sealed into the SpiderClaw training chain with a tamper-evident PCM receipt.
            </p>
          </div>
          <button
            onClick={downloadScorecardPdf}
            disabled={pdfGenerating}
            className="shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:bg-cyan-500/10"
            style={{ borderColor: "rgba(6,182,212,0.3)", color: "#22d3ee" }}
            title="Download CMMC L2 compliance scorecard as PDF"
          >
            {pdfGenerating
              ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Generating…</>
              : <><Download className="w-3.5 h-3.5" />Export PDF</>
            }
          </button>
        </div>
        <ZeroClawComplianceScorecard
          onTrainClick={(v, c) => openTrain(v, c)}
          refreshKey={scoreKey}
        />
      </motion.div>

      {/* Train SpiderClaw CTA */}
      <motion.div {...reveal} transition={{ duration: 0.5, delay: 0.1 }}>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/10 p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <BookOpen className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-mono font-bold text-emerald-400 uppercase tracking-widest">
                Train SpiderClaw — All Verticals
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Submit CUI handling procedures, CMMC controls, Legal AI regulations, Talent Scout compliance docs,
              and all domain-specific standards. Each submission creates a PCM receipt bound into the training chain.
              Goal: 100% coverage for all 7 verticals across 23 compliance categories.
            </p>
          </div>
          <button
            onClick={() => openTrain()}
            className="shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-mono font-bold text-sm hover:bg-emerald-500/25 active:scale-[0.99] transition-all"
          >
            <BookOpen className="w-4 h-4" />
            Open Training Hub
          </button>
        </div>
      </motion.div>

      {/* Live widget */}
      <motion.div {...reveal} transition={{ duration: 0.5, delay: 0.12 }}>
        <div className="mb-3">
          <h2 className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground">
            Live Chain Status
          </h2>
        </div>
        <ZeroClawComplianceWidget />
      </motion.div>

      {/* Chain detail cards */}
      <motion.div {...reveal} transition={{ duration: 0.5, delay: 0.15 }}>
        <h2 className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground mb-4">
          Chain Inventory
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CHAINS.map((chain, i) => {
            const Icon = chain.icon;
            return (
              <motion.div
                key={chain.acronym}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.07 }}
                className="rounded-xl border border-border/50 bg-card/50 p-4 space-y-3 hover:border-border transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: `${chain.color}15`, border: `1px solid ${chain.color}30` }}
                  >
                    <Icon className="w-4 h-4" style={{ color: chain.color }} />
                  </div>
                  <div>
                    <div
                      className="text-[10px] font-mono font-bold uppercase tracking-widest"
                      style={{ color: chain.color }}
                    >
                      {chain.acronym}
                    </div>
                    <div className="text-sm font-semibold leading-tight">{chain.name}</div>
                  </div>
                  <div className="ml-auto text-[9px] font-mono text-muted-foreground/50">
                    GP-{chain.gp}
                  </div>
                </div>
                <p className="text-[12px] text-muted-foreground leading-relaxed">{chain.desc}</p>
                <div className="flex flex-wrap gap-1.5">
                  {chain.standards.map(s => (
                    <span
                      key={s}
                      className="text-[9px] font-mono px-1.5 py-0.5 rounded border text-muted-foreground/60 border-border/50"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* Cross-platform note */}
      <motion.div {...reveal} transition={{ duration: 0.5, delay: 0.2 }}>
        <div className="rounded-xl border border-violet-500/20 bg-violet-950/10 p-5 space-y-2">
          <div className="flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-violet-400" />
            <span className="text-sm font-mono font-bold text-violet-400 uppercase tracking-widest">
              Cross-Platform Deployment
            </span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            SpiderClaw compliance chains are now deployed across Guardian QS, Kojie Tools (nuclear decommissioning),
            and Verified Legal AI. All three platforms share the same backend compliance endpoint —
            one chain head, multiple frontends, unified governance evidence.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { label: "Guardian QS", href: "/", color: "#00C8A0" },
              { label: "Kojie Tools", href: "/kojie-tools/", color: "#F59E0B" },
              { label: "Verified Legal AI", href: "/verified-legal-ai/", color: "#8B5CF6" },
              { label: "SpiderClaw Hub", href: "/guardianposse-grid/zeroclaw", color: "#00E5FF" },
            ].map(p => (
              <a
                key={p.label}
                href={p.href}
                className="text-[10px] font-mono font-bold px-2.5 py-1 rounded border transition-colors hover:opacity-80"
                style={{ color: p.color, borderColor: `${p.color}40` }}
              >
                {p.label} ↗
              </a>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Train modal */}
      {showTrain && (
        <TrainZeroClawModal
          onClose={() => setShowTrain(false)}
          defaultVertical={trainDefault.vertical}
          defaultCategory={trainDefault.category}
          onScoreChange={() => setScoreKey(k => k + 1)}
        />
      )}
    </div>
  );
}
