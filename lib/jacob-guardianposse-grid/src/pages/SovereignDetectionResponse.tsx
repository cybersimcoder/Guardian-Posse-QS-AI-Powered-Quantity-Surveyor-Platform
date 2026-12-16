/**
 * /sovereign-detection-response
 * FAM-SDR — Sovereign Detection & Response Suite (GP-#1884–#1893)
 *
 * 10-receipt chain closing the loop on FAM-LAG: once logs are aggregated,
 * SDR detects anomalies, dispatches playbooks, quarantines compromised nodes,
 * packages evidence for regulators, and publishes the threat feed fleet-wide —
 * all CRTA-sealed, all offline-capable.
 * Patent application: GP-NP-97 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  ShieldAlert, Activity, Network, Lock, Radio, FileText,
  ChevronRight, Zap, BarChart3, AlertTriangle,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

// ── The 10 SDR inventions ─────────────────────────────────────────────────────
const INVENTIONS = [
  {
    abbrev: "SDRA", gp: "GP-#1884", num: "SDR-I",
    icon: <ShieldAlert className="w-5 h-5" />, color: "red",
    title: "Detection Root Anchor",
    why: "Every threat event is immutably sealed before any response is dispatched",
    desc: "SDRA-CR is the anchor for every downstream response action. It seals the anomaly type, confidence score, and the originating LGCA-CR tag before any playbook is triggered. A response team asking \"was this threat detection legitimate?\" can verify the SDRA-CR independently from the log chain — without trusting the SOC operator who triggered the response.",
    seal: "SDRA-n = HMAC(K, detectionId ∥ anomalyType ∥ confidenceScore ∥ lgcaTag ∥ sourceNodeId ∥ detectedAt ∥ issuedAt ∥ prevSdraTag)",
    standard: "CMMC IR.2 · NIST IR-6",
  },
  {
    abbrev: "SDRB", gp: "GP-#1885", num: "SDR-II",
    icon: <Activity className="w-5 h-5" />, color: "amber",
    title: "Behavioral Baseline Engine",
    why: "Anomaly detection rooted in a sealed, verifiable baseline — not operator judgment",
    desc: "SDRB-CR seals the per-node rolling behavioral baseline: the metric category (EPS, CPU, network throughput), the baseline window, the mean and standard deviation, and the z-score at detection time. An ANOMALY verdict can only be issued with a sealed z-score that exceeds the threshold. No operator can declare an anomaly without the math being in the receipt.",
    seal: "SDRB-n = HMAC(K, nodeId ∥ metricCategory ∥ baselineWindowHours ∥ meanEps ∥ stddevEps ∥ observedEps ∥ zScore ∥ verdict ∥ issuedAt ∥ prevSdrbTag)",
    standard: "NIST SP 800-137 § 3.5 · IEC 62443 SR 6.1",
  },
  {
    abbrev: "SDRC", gp: "GP-#1886", num: "SDR-III",
    icon: <Network className="w-5 h-5" />, color: "cyan",
    title: "Correlation Engine Receipt",
    why: "Coordinated multi-node attacks produce a single sealed correlation record",
    desc: "SDRC-CR joins LGSR + LGES + LGNE streams across all participating nodes on a configurable time window. A coordinated brute-force across three field Pis produces one SDRC-CR linking all three node chain heads — a forensic artifact that proves the attacks were simultaneous and coordinated, not coincidental. Pattern match hash seals which signature was matched.",
    seal: "SDRC-n = HMAC(K, correlationId ∥ windowSeconds ∥ nodeCount ∥ streamCount ∥ participatingNodeChainHeadsHash ∥ patternMatchedHash ∥ issuedAt ∥ prevSdrcTag)",
    standard: "NIST SP 800-94 · CMMC AU.3.045",
  },
  {
    abbrev: "SDRS", gp: "GP-#1887", num: "SDR-IV",
    icon: <Zap className="w-5 h-5" />, color: "violet",
    title: "Sovereign Signature Store",
    why: "Offline detection capability with a provable signature currency date",
    desc: "SDRS-CR seals each signature-set update pushed from the hub via LGSP-CR. Every Pi can prove its detection engine was running signature version N at the time of a scan. An adversary claiming \"the Pi's signatures were outdated\" can be refuted by producing the SDRS-CR from the scan session. The full signature update history is a sealed chain from first install.",
    seal: "SDRS-n = HMAC(K, sigSetId ∥ sigSetVersion ∥ sigCount ∥ sigSetHash ∥ previousSigSetHash ∥ syncedAt ∥ issuedAt ∥ prevSdrsTag)",
    standard: "NIST SP 800-83 · CISA KEV alignment",
  },
  {
    abbrev: "SDRP", gp: "GP-#1888", num: "SDR-V",
    icon: <ShieldAlert className="w-5 h-5" />, color: "primary",
    title: "Playbook Dispatch Receipt",
    why: "Automated response steps are sealed before execution — not reconstructed after",
    desc: "SDRP-CR seals the playbook version, the SDRA-CR trigger, and the steps dispatched vs completed. Each playbook step (isolate / notify / capture / report) produces a child receipt chained under SDRP-CR. An incident responder can prove exactly which steps were automated and which required human approval — without relying on SOC notes or chat logs.",
    seal: "SDRP-n = HMAC(K, playbookId ∥ playbookVersion ∥ triggerId ∥ sdraTag ∥ stepsDispatched ∥ stepsCompleted ∥ issuedAt ∥ prevSdrpTag)",
    standard: "CMMC IR.3 · NIST SP 800-61 Rev. 2",
  },
  {
    abbrev: "SDRI", gp: "GP-#1889", num: "SDR-VI",
    icon: <FileText className="w-5 h-5" />, color: "emerald",
    title: "Incident Record Receipt",
    why: "The incident lifecycle — detection to close — is one unbroken sealed chain",
    desc: "SDRI-CR seals the full incident: SDRA-CR tag (detection), SDRP-CR tag (response), severity, affected node IDs, whether regulatory notification was required, and the closed timestamp. CMMC IR.2 requires incident reporting to CISA within 72 hours. SDRI-CR contains the notification timestamp in the sealed record — proving the obligation was met.",
    seal: "SDRI-n = HMAC(K, incidentId ∥ sdraTag ∥ sdrpTag ∥ severity ∥ affectedNodeIds ∥ regulatoryNotificationRequired ∥ closedAt ∥ issuedAt ∥ prevSdriTag)",
    standard: "CMMC IR.2 · NRC 10 CFR 73.77 · FISMA",
  },
  {
    abbrev: "SDRQ", gp: "GP-#1890", num: "SDR-VII",
    icon: <Lock className="w-5 h-5" />, color: "red",
    title: "Sovereign Quarantine Receipt",
    why: "Network isolation of a compromised Pi is sealed — and so is the rollback",
    desc: "SDRQ-CR seals the iptables rule hash applied to the target node, the authorising identity, the time applied, and the scheduled rollback time. When the quarantine is lifted, a second SDRQ-CR seals the rollback. An auditor asking \"was node Pi-07 properly isolated and properly restored?\" receives two receipts, not a network log.",
    seal: "SDRQ-n = HMAC(K, quarantineId ∥ targetNodeId ∥ iptablesRuleHash ∥ authorizedByHash ∥ appliedAt ∥ rollbackScheduledAt ∥ issuedAt ∥ prevSdrqTag)",
    standard: "NIST SP 800-61 § 3.3 · IEC 62443 SR 6.2",
  },
  {
    abbrev: "SDRE", gp: "GP-#1891", num: "SDR-VIII",
    icon: <FileText className="w-5 h-5" />, color: "teal",
    title: "Evidence Package Receipt",
    why: "The incident evidence ZIP is sealed like a court exhibit — before it leaves the node",
    desc: "SDRE-CR seals the evidence package: incident ID, SDRI-CR tag, file count, total size, checksum manifest hash, recipient identity, and submission deadline. The package is sealed before it is transmitted — any modification in transit is detectable. A regulator receiving the ZIP and verifying the SDRE-CR checksum manifest has court-admissible proof of package integrity.",
    seal: "SDRE-n = HMAC(K, packageId ∥ incidentId ∥ sdriTag ∥ fileCount ∥ totalSizeBytes ∥ manifestHash ∥ recipientHash ∥ submissionDeadline ∥ issuedAt ∥ prevSdreTag)",
    standard: "CMMC CA.3 · FRE Rule 901 · DOE O 226.1B",
  },
  {
    abbrev: "SDRF", gp: "GP-#1892", num: "SDR-IX",
    icon: <Radio className="w-5 h-5" />, color: "amber",
    title: "Fleet Threat Broadcast",
    why: "Every Pi in the fleet proves it received the updated threat signatures",
    desc: "SDRF-CR seals each hub broadcast with the signature set version, the playbook version, fleet size, acked count, failed count, and delta size. When a new threat is discovered, the hub pushes the signature update and SDRF-CR records which nodes acknowledged. An adversary targeting a Pi that \"missed the update\" can be checked against the SDRF-CR acked-node list.",
    seal: "SDRF-n = HMAC(K, broadcastId ∥ sigSetVersion ∥ playbookVersion ∥ fleetSize ∥ ackedCount ∥ failedCount ∥ deltaSizeBytes ∥ issuedAt ∥ prevSdrfTag)",
    standard: "NIST SP 800-40 Rev. 4 · CMMC SI.2",
  },
  {
    abbrev: "SDRD", gp: "GP-#1893", num: "SDR-X",
    icon: <BarChart3 className="w-5 h-5" />, color: "primary",
    title: "Executive Detection Dashboard",
    why: "Ops posture — MTTD, MTTR, open incidents, CMMC IR status — is a sealed audit record",
    desc: "SDRD-CR is the terminal receipt of the FAM-SDR family. It seals the periodic detection posture report: anomaly counts by category and severity, open incidents, mean time to detect (MTTD), mean time to respond (MTTR), and CMMC IR compliance status. A CISO presenting the board dashboard can prove the numbers come directly from the sealed chain — not from a manually edited spreadsheet.",
    seal: "SDRD-n = HMAC(K, reportId ∥ periodStart ∥ periodEnd ∥ anomalyCount ∥ openIncidents ∥ mttdSeconds ∥ mttrSeconds ∥ cmmc_ir_status ∥ issuedAt ∥ prevSdrdTag)",
    standard: "CMMC IR.2/IR.3/IR.6 · NIST SP 800-61",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400" },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
};

export default function SovereignDetectionResponse() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-SDR — Sovereign Detection & Response — Guardian Posse"
        description="10-receipt chain: CRTA-sealed threat detection, behavioral baseline, playbook dispatch, quarantine, evidence packaging, and fleet broadcast. Fully offline-capable."
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-red-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-red-500/50 text-red-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1884–#1893</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-97 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">CLOSES THE FAM-LAG LOOP</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-SDR<br />
            <span className="text-red-400">Sovereign Detection &<br />Response Suite</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ten CRTA-sealed receipts that close the loop on log aggregation: detect anomalies from
            sealed baselines, dispatch playbooks, quarantine compromised nodes, package evidence for
            regulators, and broadcast threat signatures across the fleet — all fully offline-capable.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "10", sub: "receipts", label: "SDRA → SDRD full chain" },
              { val: "72h", sub: "CMMC IR.2", label: "reporting SLA provable from SDRI-CR" },
              { val: "0", sub: "cloud required", label: "fully air-gappable detection" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 min-w-[130px] text-center">
                <p className="text-3xl font-black text-red-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Invention grid */}
      <section className="max-w-5xl mx-auto px-6 py-14">
        <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
          Select a receipt to expand its specification →
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {INVENTIONS.map((inv, i) => {
            const c = COLOR_MAP[inv.color];
            const isActive = active === inv.abbrev;
            return (
              <motion.button
                key={inv.abbrev}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setActive(isActive ? null : inv.abbrev)}
                className={`rounded-xl border p-4 text-left transition-all ${c.border} ${c.bg} ${isActive ? "ring-2 ring-current" : "hover:brightness-110"}`}
              >
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-2.5 ${c.icon}`}>
                  {inv.icon}
                </div>
                <div className={`font-mono text-[9px] font-bold uppercase tracking-wider mb-0.5 ${c.badge}`}>
                  {inv.num}
                </div>
                <div className="text-sm font-bold text-foreground leading-tight">{inv.abbrev}-CR</div>
                <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{inv.title}</div>
              </motion.button>
            );
          })}
        </div>

        {/* Expanded detail */}
        {activeInv && (() => {
          const c = COLOR_MAP[activeInv.color];
          return (
            <motion.div
              key={activeInv.abbrev}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mt-6 rounded-xl border p-6 ${c.border} ${c.bg}`}
            >
              <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${c.badge}`}>
                {activeInv.abbrev}-CR · {activeInv.gp} · {activeInv.num}
              </div>
              <h2 className="text-xl font-black text-foreground mb-1">{activeInv.title}</h2>
              <p className={`text-sm font-semibold mb-3 ${c.badge}`}>{activeInv.why}</p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{activeInv.desc}</p>
              <div className="rounded-lg bg-black/30 border border-border/20 px-4 py-3 mb-4">
                <p className="font-mono text-[10px] text-muted-foreground/60 mb-1">RECEIPT CONSTRUCTION</p>
                <code className="font-mono text-[11px] text-emerald-400 break-all">{activeInv.seal}</code>
              </div>
              <p className="font-mono text-[10px] text-muted-foreground/60">
                REGULATORY ANCHOR: <span className="text-foreground/60">{activeInv.standard}</span>
              </p>
            </motion.div>
          );
        })()}
      </section>

      {/* Detection → Response → Evidence flow */}
      <section className="max-w-5xl mx-auto px-6 pb-14">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-6 space-y-4">
          <h3 className="font-bold text-foreground">Complete Detection-to-Evidence Chain</h3>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {["LGCA-CR", "→", "SDRA-CR", "→", "SDRB-CR", "→", "SDRC-CR", "→", "SDRP-CR", "→", "SDRQ-CR", "→", "SDRI-CR", "→", "SDRE-CR"].map((s, i) => (
              <span key={i} className={s === "→" ? "text-muted-foreground/40" : "rounded bg-card border border-border/30 px-2 py-0.5 text-foreground/70"}>
                {s}
              </span>
            ))}
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            The chain starts at LGCA-CR (FAM-LAG top-of-chain anchor), flows through detection and
            correlation, dispatches playbook actions, optionally quarantines the target node, seals
            the incident record, and packages the evidence ZIP before it leaves the network.
            Every link is independently verifiable — a regulator needs only the receipt chain and the
            public CRTA root to verify the entire incident lifecycle.
          </p>
        </div>
      </section>

      {/* Nav */}
      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/log-aggregation-suite">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-LAG Log Aggregation
          </a>
        </Link>
        <Link href="/sovereignpi-series">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            SovereignPi Hardware Series <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            Full IP Moat <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
