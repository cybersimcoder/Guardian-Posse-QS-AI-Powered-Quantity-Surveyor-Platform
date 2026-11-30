/**
 * /log-aggregation-suite
 * FAM-LAG — Sovereign Log Aggregation Suite (GP-#1854–#1883)
 *
 * 30-receipt chain covering the full lifecycle of sovereign log data:
 * source ingestion → edge sealing → fleet dispatch → AI triage →
 * OT streams → forensic sealing → compliance mapping → regulatory export.
 * Runs fully on-device across the SovereignPi fleet — no cloud SIEM required.
 * Patent application: GP-NP-96 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Database, Shield, Activity, Server, Radio, FileText,
  ChevronRight, Search, Lock, Cpu, Network, AlertTriangle,
  Zap, BarChart3,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

// ── 30 LAG inventions in 6 thematic groups ───────────────────────────────────
const GROUPS = [
  {
    id: "ingestion",
    label: "Ingestion & Edge Sealing",
    color: "primary",
    icon: <Database className="w-4 h-4" />,
    desc: "Source identification through edge sink sealing — the first three receipts that establish chain of custody before a log byte leaves the originating node.",
    inventions: [
      { abbrev: "LGSR", gp: "GP-#1854", title: "Log Source Receipt", desc: "Sealed source identification at the first log ingestion point. Retroactive log injection is detectable from a broken prevLgsrTag sequence." },
      { abbrev: "LGES", gp: "GP-#1855", title: "Edge Sink Receipt", desc: "Edge-node log sink with local CRTA seal before forwarding. Any truncation or modification in transit is detectable at the hub." },
      { abbrev: "LGBD", gp: "GP-#1856", title: "Bulk Dispatcher Receipt", desc: "Bulk log dispatch from Pi fleet to hub with delta compression. Compression ratio sealed; inflated replays are detectable." },
      { abbrev: "LGMR", gp: "GP-#1857", title: "Multi-Stream Router Receipt", desc: "Routes log streams by regulatory category and severity. Dropped-count sealed; silent drop attacks are detectable." },
      { abbrev: "LGSB", gp: "GP-#1858", title: "Sovereignty Boundary Receipt", desc: "Marks every log entry crossing a sovereignty boundary with the transfer policy hash in effect at crossing time." },
    ],
  },
  {
    id: "integrity",
    label: "Integrity & Tamper Detection",
    color: "red",
    icon: <Shield className="w-4 h-4" />,
    desc: "Gap detection, forensic sealing, volume spike detection, and multi-level security — the chain mechanisms that make log manipulation provably impossible.",
    inventions: [
      { abbrev: "LGTF", gp: "GP-#1859", title: "Tamper-Flag Receipt", desc: "Auto-injected when a sequence number gap is detected. A LGTF-CR is self-authenticating: its presence proves detection." },
      { abbrev: "LGFS", gp: "GP-#1860", title: "Forensic Seal Receipt", desc: "Seals a forensic snapshot of the aggregation state at an investigation trigger — chain heads from every active stream." },
      { abbrev: "LGVS", gp: "GP-#1861", title: "Volume Sentinel Receipt", desc: "Detects and seals sudden log volume spikes as DDoS/flood indicators. Spike ratio > 10× triggers LGAL-CR simultaneously." },
      { abbrev: "LGCX", gp: "GP-#1862", title: "Cross-Index Receipt", desc: "Cross-indexes log entries by activity ID for correlation queries across streams without a centralised SIEM." },
      { abbrev: "LGSH", gp: "GP-#1863", title: "Shard Handler Receipt", desc: "Handles sharded log storage across the Pi fleet. Missing shards are detectable from a shardManifestHash mismatch." },
    ],
  },
  {
    id: "intelligence",
    label: "AI Triage & Compliance Mapping",
    color: "emerald",
    icon: <Activity className="w-4 h-4" />,
    desc: "AI-driven classification and compliance-control mapping — sealing the model fingerprint and category distribution alongside the results.",
    inventions: [
      { abbrev: "LGAI", gp: "GP-#1864", title: "AI Triage Receipt", desc: "Classifies log entries by regulatory/threat category using the on-device Ollama model. Model fingerprint and category distribution sealed." },
      { abbrev: "LGCA", gp: "GP-#1865", title: "Chain Anchor Receipt", desc: "Top-of-chain anchor linking all sub-receipts. A single LGCA-CR can be submitted to a regulator as proof of full log integrity." },
      { abbrev: "LGIM", gp: "GP-#1866", title: "Integrity Manifest Receipt", desc: "Periodic hash-of-hashes spanning all active chains at a scheduled interval. Provides a timestamped integrity checkpoint." },
      { abbrev: "LGML", gp: "GP-#1867", title: "Multi-Level Security Receipt", desc: "Handles UNCLASSIFIED/CUI/CONTROLLED/SECRET markings. Every classification boundary crossing is sealed with authorisation hash." },
      { abbrev: "LGCM", gp: "GP-#1868", title: "Compliance Map Receipt", desc: "Maps log event codes to CMMC AU.3, NIST AU-2, and NRC 10 CFR 50.72 controls — generating a per-control coverage report." },
    ],
  },
  {
    id: "fleet",
    label: "Fleet Distribution & OT Streams",
    color: "amber",
    icon: <Radio className="w-4 h-4" />,
    desc: "Configuration push to the fleet, OT/ICS specialised receipts (Modbus, DNP3, PROFINET), cross-node chain linking, and format routing.",
    inventions: [
      { abbrev: "LGSP", gp: "GP-#1869", title: "Sovereign Push Receipt", desc: "Seals hub-to-Pi configuration pushes: retention rule updates, policy filter versions, schema changes broadcast to the fleet." },
      { abbrev: "LGOT", gp: "GP-#1870", title: "OT Stream Receipt", desc: "Specialised receipt for OT/ICS streams: Modbus, DNP3, PROFINET, EtherNet/IP. Setpoint tampering detectable across polling cycles." },
      { abbrev: "LGCL", gp: "GP-#1871", title: "Chain Link Receipt", desc: "Links log chains from adjacent Pi nodes into a fleet-wide log graph. Two nodes can prove they saw the same event version." },
      { abbrev: "LGFR", gp: "GP-#1872", title: "Format Router Receipt", desc: "Routes log entries to syslog, CEF, LEEF, OCSF, and native GP JSON. Format transformation is sealed; schema mutations are detectable." },
      { abbrev: "LGNE", gp: "GP-#1873", title: "Network Event Receipt", desc: "Specialised receipt for packet flows, session establishment, and protocol anomalies (Modbus, DNP3, TCP/UDP)." },
    ],
  },
  {
    id: "alerts",
    label: "Alerting & Absence Detection",
    color: "violet",
    icon: <AlertTriangle className="w-4 h-4" />,
    desc: "Alert escalation, absence-of-evidence sealing, webhook delivery, and threat signature scanning — closing every gap in the log coverage chain.",
    inventions: [
      { abbrev: "LGNR", gp: "GP-#1874", title: "Null-Rate Receipt", desc: "Seals periods of zero log activity — absence-of-evidence. Critical for regulated environments where silence may indicate suppression." },
      { abbrev: "LGAL", gp: "GP-#1875", title: "Alert Log Receipt", desc: "Seals alert-level log entries with escalation path and SOC notification receipt — proving dispatch within the required SLA window." },
      { abbrev: "LGWH", gp: "GP-#1876", title: "Webhook Delivery Receipt", desc: "Seals webhook delivery to external SIEM/SOC endpoints — proving delivery, not just dispatch. Failed deliveries produce DELIVERY_FAILED status." },
      { abbrev: "LGSC", gp: "GP-#1877", title: "Signature Check Receipt", desc: "Applies FAM-SDR threat signature scanning to log batches. A CLEAR receipt proves the batch was scanned against a known signature version." },
      { abbrev: "LGRE", gp: "GP-#1878", title: "Replay Engine Receipt", desc: "Sealed log replay for incident reconstruction. The replay manifest is sealed with the case ID — post-replay timeline modification is detectable." },
    ],
  },
  {
    id: "export",
    label: "Export, Retention & Fleet Verification",
    color: "cyan",
    icon: <FileText className="w-4 h-4" />,
    desc: "Regulatory export packaging, retention lifecycle tracking, and drift verification — the final assurance layer that proves the fleet-wide log corpus is consistent and complete.",
    inventions: [
      { abbrev: "LGEF", gp: "GP-#1879", title: "Evidence Formatter Receipt", desc: "Formats raw log entries into regulatory evidence packages aligned to CMMC AU.3, NIST SP 800-92, and NRC 10 CFR 50 Appendix B." },
      { abbrev: "LGPF", gp: "GP-#1880", title: "Policy Filter Receipt", desc: "Applies retention, redaction, and classification policy per log category. Entries-dropped count sealed; silent policy bypass is detectable." },
      { abbrev: "LGEX", gp: "GP-#1881", title: "Export Receipt", desc: "Seals log export bundles for regulatory submission with a checksum manifest over exported files and the cited regulatory standard." },
      { abbrev: "LGRT", gp: "GP-#1882", title: "Retention Tracker Receipt", desc: "Tracks and seals log retention expiry events — proving expired logs were purged on schedule, not early or late." },
      { abbrev: "LGDV", gp: "GP-#1883", title: "Drift Verifier Receipt", desc: "Terminal receipt. Verifies log schema consistency across all fleet nodes. A fleet with LGDV CONSISTENT can be submitted as a single evidence unit." },
    ],
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; iconBg: string }> = {
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", iconBg: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    iconBg: "bg-red-500/15 border-red-500/30 text-red-400"     },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",iconBg: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400" },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  iconBg: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", iconBg: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   iconBg: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
};

export default function LogAggregationSuite() {
  const [openGroup, setOpenGroup] = useState<string | null>("ingestion");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-LAG — Sovereign Log Aggregation Suite — Guardian Posse"
        description="30-receipt sovereign log chain from source ingestion through AI triage, OT streams, forensic sealing, and regulatory export. No cloud SIEM required."
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-emerald-500/50 text-emerald-400 rounded px-2 py-0.5">30 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1854–#1883</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-96 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">OFFLINE-FIRST · NO CLOUD SIEM</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-LAG<br />
            <span className="text-emerald-400">Sovereign Log Aggregation Suite</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            30 CRTA receipts covering the complete log lifecycle — from source identification at the
            field edge through AI triage, OT stream handling, forensic sealing, and regulatory export.
            Every stage is sealed, tamper-evident, and runs fully on-device across the SovereignPi fleet.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "30", sub: "receipts", label: "LGSR → LGDV full chain" },
              { val: "6", sub: "thematic groups", label: "ingestion to drift verification" },
              { val: "0", sub: "cloud dependencies", label: "fully air-gappable" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 min-w-[130px] text-center">
                <p className="text-3xl font-black text-emerald-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Groups */}
      <section className="max-w-5xl mx-auto px-6 py-14 space-y-4">
        {GROUPS.map((group, gi) => {
          const c = COLOR_MAP[group.color];
          const isOpen = openGroup === group.id;
          return (
            <motion.div
              key={group.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: gi * 0.07 }}
              className={`rounded-xl border ${c.border} ${c.bg} overflow-hidden`}
            >
              <button
                onClick={() => setOpenGroup(isOpen ? null : group.id)}
                className="w-full flex items-center justify-between gap-4 p-5 text-left"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${c.iconBg}`}>
                    {group.icon}
                  </div>
                  <div>
                    <div className={`font-mono text-[10px] font-bold uppercase tracking-wider ${c.badge}`}>
                      {group.inventions[0].gp} – {group.inventions[group.inventions.length - 1].gp}
                    </div>
                    <div className="font-bold text-foreground">{group.label}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className={`font-mono text-[10px] ${c.badge}`}>{group.inventions.length} receipts</span>
                  <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`} />
                </div>
              </button>

              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="border-t border-border/20 px-5 pb-5"
                >
                  <p className="text-sm text-muted-foreground leading-relaxed pt-4 pb-4">{group.desc}</p>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.inventions.map((inv) => (
                      <div key={inv.abbrev} className="rounded-lg border border-border/30 bg-card/40 p-3">
                        <div className={`font-mono text-[10px] font-bold mb-1 ${c.badge}`}>
                          {inv.abbrev}-CR · {inv.gp}
                        </div>
                        <div className="text-sm font-semibold text-foreground mb-1">{inv.title}</div>
                        <div className="text-[11px] text-muted-foreground leading-relaxed">{inv.desc}</div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </motion.div>
          );
        })}
      </section>

      {/* Architecture note */}
      <section className="max-w-5xl mx-auto px-6 pb-14">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-6 space-y-3">
          <h3 className="font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            Why 30 receipts instead of one?
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            A single log-integrity receipt proves the archive hasn't been tampered with. Thirty receipts prove
            <em> which specific mechanism</em> failed and at which point in the chain. LGSR proves the source.
            LGTF proves any gap was detected. LGFS proves forensic state was captured. LGEX proves the export
            matched the archive. Each receipt is a separate, independently-submittable claim — a regulator
            asking only about OT streams receives LGOT + LGNE without the full bundle.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 mt-2">
            <div className="rounded-lg border border-border/30 bg-card/40 p-3">
              <div className="font-mono text-[10px] font-bold text-emerald-400 mb-1">REGULATORY STANDARDS COVERED</div>
              <div className="text-[11px] text-muted-foreground space-y-0.5">
                <div>CMMC AU.3 · NIST SP 800-92 · NIST AU-2</div>
                <div>NRC 10 CFR 50 Appendix B / 50.72</div>
                <div>DOE Order 473.3 · IEC 62443 SR 6.2</div>
              </div>
            </div>
            <div className="rounded-lg border border-border/30 bg-card/40 p-3">
              <div className="font-mono text-[10px] font-bold text-emerald-400 mb-1">FEEDS INTO</div>
              <div className="text-[11px] text-muted-foreground space-y-0.5">
                <div>FAM-SDR Sovereign Detection & Response</div>
                <div>FAM-RMF Continuous Monitoring (CMRP-CR)</div>
                <div>FAM-STG STIG Compliance Chain (STGV-CR)</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Nav */}
      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/sovereignpi-series">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> SovereignPi Hardware Series
          </a>
        </Link>
        <Link href="/sovereign-detection-response">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-SDR Detection & Response <ChevronRight className="w-3.5 h-3.5" />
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
