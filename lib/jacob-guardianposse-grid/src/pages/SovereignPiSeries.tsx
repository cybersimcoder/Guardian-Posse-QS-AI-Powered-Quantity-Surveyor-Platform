/**
 * /sovereignpi-series
 * SovereignPi Hardware Series (GP-#1847–#1853)
 *
 * Seven purpose-built Raspberry Pi node types for the sovereign field fleet.
 * Each node identity is bound at first-boot via first-boot-register.sh —
 * making the hardware itself a provenance artifact in the CRTA chain.
 * Patent application: GP-NP-95 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Cpu, Server, Shield, Lock, Zap, Activity,
  ChevronRight, HardDrive, Network, Radio,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

// ── The 7 SovereignPi node types ──────────────────────────────────────────────
const NODES = [
  {
    abbrev: "FPEH", gp: "GP-#1847", receipt: "FPEH-CR",
    icon: <Zap className="w-5 h-5" />, color: "primary",
    title: "Field-Programmable Evidence Hub",
    role: "Multi-port FPGA hub — high-throughput edge anchoring",
    why: "Burst traffic from a large fleet cannot overwhelm the receipt chain",
    desc: "The FPEH node runs FPGA-accelerated HMAC computation to keep up with high-throughput receipt ingestion from a large Pi fleet. FPEH-CR seals the ingestion manifest — source count, receipt count, throughput, FPGA firmware hash — proving audit continuity even under burst conditions. A regulator asking \"were all receipts captured during the surge?\" receives a single FPEH-CR answer.",
    seal: "FPEH-n = HMAC(K, hubId ∥ sourceCount ∥ receiptCount ∥ throughputKbps ∥ fpgaFirmwareHash ∥ issuedAt ∥ prevFpehTag)",
    standard: "NIST SP 800-53 AU-9",
  },
  {
    abbrev: "GHUB", gp: "GP-#1848", receipt: "GHUB-CR",
    icon: <Network className="w-5 h-5" />, color: "cyan",
    title: "Governance Hub Node",
    role: "Central fleet broker — regulation sync + attestation dispatch",
    why: "Every Pi in the fleet proves it received up-to-date regulation corpus",
    desc: "The GHUB node is the governance broker for the SovereignPi fleet. It dispatches regulation corpus updates, training pack installs, and playbook revisions to every field Pi. GHUB-CR seals each dispatch cycle with the fleet size, packs dispatched, and corpus version — so every downstream Pi can prove it received an authoritative update before its next governance scan.",
    seal: "GHUB-n = HMAC(K, hubId ∥ dispatchCycleId ∥ fleetSize ∥ packsDispatched ∥ corpusVersion ∥ issuedAt ∥ prevGhubTag)",
    standard: "NIST SP 800-137 — Continuous Monitoring",
  },
  {
    abbrev: "MNTX", gp: "GP-#1849", receipt: "MNTX-CR",
    icon: <HardDrive className="w-5 h-5" />, color: "emerald",
    title: "Maintenance Node Extension",
    role: "Tamper-evident maintenance log — no separate CMMS needed",
    why: "Device history is legally provable without a centralised maintenance system",
    desc: "MNTX seals every work-order action — component replacement, firmware flash, calibration — with a technician identity hash and a parts-replaced hash. The MNTX-CR chain is the device's complete maintenance record. A DOE or NRC inspector can verify the device was properly maintained at every point in its operational life from a single receipt bundle.",
    seal: "MNTX-n = HMAC(K, nodeId ∥ workOrderId ∥ actionType ∥ technicianHash ∥ partsReplacedHash ∥ completedAt ∥ issuedAt ∥ prevMntxTag)",
    standard: "10 CFR 50 Appendix B / DOE Order 413.3B",
  },
  {
    abbrev: "PTEX", gp: "GP-#1850", receipt: "PTEX-CR",
    icon: <Shield className="w-5 h-5" />, color: "red",
    title: "Pen Test Execution Node",
    role: "Air-gapped scan node — FAM-PTH tool chain, in-scope only",
    why: "Scope creep and tool-version ambiguity are sealed out of the assessment record",
    desc: "The PTEX node is purpose-isolated for penetration testing: a dedicated network interface restricted to in-scope targets, the FAM-PTH tool chain pre-loaded, and no external connectivity. PTEX-CR seals the scope boundary hash, tool version, finding count, and result summary — so any post-assessment claim that \"more systems were in scope\" or \"a different tool version was used\" is immediately refutable.",
    seal: "PTEX-n = HMAC(K, nodeId ∥ scanJobId ∥ scopeBoundaryHash ∥ toolVersionHash ∥ findingCount ∥ criticalCount ∥ resultHash ∥ issuedAt ∥ prevPtexTag)",
    standard: "CMMC L2 CA.2 / NIST SP 800-115",
  },
  {
    abbrev: "PCMS", gp: "GP-#1851", receipt: "PCMS-CR",
    icon: <Cpu className="w-5 h-5" />, color: "violet",
    title: "PCM Sovereign Node",
    role: "Dedicated PCM^RTOS encoder/decoder — Nucleus KISS codec on-chip",
    why: "Compression ratio and WCET are sealed into every encode/decode cycle",
    desc: "The PCMS node runs PCM^RTOS compression and decompression with the Nucleus KISS codec at field-edge speed. PCMS-CR seals each session with input size, output size, compression ratio, codec version, and worst-case execution time — proving the codec operated within its certified WCET bound on every cycle. An OT operator claiming a packet arrived corrupted can be answered with the sealed compressionRatio from the originating session.",
    seal: "PCMS-n = HMAC(K, nodeId ∥ sessionId ∥ codecVersionHash ∥ inputSizeBytes ∥ outputSizeBytes ∥ compressionRatio ∥ wcetUs ∥ issuedAt ∥ prevPcmsTag)",
    standard: "IEC 61508 SIL-2 / ANSI/EIA-748",
  },
  {
    abbrev: "PQPI", gp: "GP-#1852", receipt: "PQPI-CR",
    icon: <Lock className="w-5 h-5" />, color: "amber",
    title: "Post-Quantum Pi Node",
    role: "ML-KEM-768 vault + ML-DSA-65 signing — CNSA 2.0 at the edge",
    why: "Post-quantum operations at field nodes are provable without exposing key material",
    desc: "PQPI implements ML-KEM-768 key encapsulation (NIST FIPS 203) and ML-DSA-65 signing (NIST FIPS 204) on a dedicated Pi node. PQPI-CR seals each key-encapsulation event with the algorithm, ciphertext digest, and session epoch — proving CNSA 2.0 compliance without ever exposing a private key. NSA CNSS Policy 15 compliance for classified-adjacent OT environments is demonstrable from a receipt chain alone.",
    seal: "PQPI-n = HMAC(K, nodeId ∥ sessionId ∥ kemAlgorithm ∥ ciphertextDigest ∥ sessionEpoch ∥ issuedAt ∥ prevPqpiTag)",
    standard: "NIST FIPS 203/204 · CNSA 2.0 · NSA CNSS Policy 15",
  },
  {
    abbrev: "CCPI", gp: "GP-#1853", receipt: "CCPI-CR",
    icon: <Activity className="w-5 h-5" />, color: "teal",
    title: "Compliance Chain Pi Node",
    role: "Dedicated RMF/STIG/AGP processor — fully air-gapped compliance",
    why: "NIST RMF continuous monitoring runs on-device with no cloud dependency",
    desc: "The CCPI node runs the FAM-RMF, FAM-STG, and FAM-AGP workflow chains on-device. Each compliance workflow run produces a CCPI-CR sealing the regulatory framework, controls evaluated, satisfied count, failed count, and pass/fail verdict. A CCPI-CR chain from a Pi in a nuclear DMZ is a complete continuous-monitoring record that satisfies FISMA without any data leaving the facility.",
    seal: "CCPI-n = HMAC(K, nodeId ∥ runId ∥ framework ∥ controlsEvaluated ∥ satisfiedCount ∥ failedCount ∥ verdict ∥ issuedAt ∥ prevCcpiTag)",
    standard: "NIST SP 800-137 / FISMA / NRC 10 CFR 73",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400" },
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
};

export default function SovereignPiSeries() {
  const [active, setActive] = useState<string | null>(null);
  const activeNode = NODES.find((n) => n.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="SovereignPi Hardware Series — Guardian Posse"
        description="Seven purpose-built Pi node types for the sovereign field fleet. First-boot receipt binding makes each device a provenance artifact in the CRTA chain."
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-orange-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-orange-500/50 text-orange-400 rounded px-2 py-0.5">7 NODE TYPES</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1847–#1853</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-95 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">FIRST-BOOT CRTA BINDING</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            SovereignPi<br />
            <span className="text-orange-400">Hardware Series</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Seven purpose-built Raspberry Pi node types, each designed for a specific role in the
            sovereign field fleet. Every node's identity is sealed at first boot — the hardware
            itself becomes a provenance artifact in the CRTA receipt chain.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "7", sub: "node types", label: "FPEH/GHUB/MNTX/PTEX/PCMS/PQPI/CCPI" },
              { val: "1", sub: "patent filing", label: "GP-NP-95 · § 119(e) priority" },
              { val: "0", sub: "cloud required", label: "fully air-gappable fleet" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-4 min-w-[130px] text-center">
                <p className="text-3xl font-black text-orange-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Node grid */}
      <section className="max-w-5xl mx-auto px-6 py-14">
        <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
          Select a node type to expand its receipt specification →
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {NODES.map((node, i) => {
            const c = COLOR_MAP[node.color];
            const isActive = active === node.abbrev;
            return (
              <motion.button
                key={node.abbrev}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setActive(isActive ? null : node.abbrev)}
                className={`rounded-xl border p-4 text-left transition-all ${c.border} ${c.bg} ${isActive ? "ring-2 ring-current" : "hover:brightness-110"}`}
              >
                <div className={`w-9 h-9 rounded-lg border flex items-center justify-center mb-3 ${c.icon}`}>
                  {node.icon}
                </div>
                <div className={`font-mono text-[10px] font-bold uppercase tracking-wider mb-1 ${c.badge}`}>
                  {node.abbrev} · {node.gp}
                </div>
                <div className="text-sm font-bold text-foreground leading-tight">{node.title}</div>
                <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{node.role}</div>
              </motion.button>
            );
          })}
        </div>

        {/* Expanded detail */}
        {activeNode && (() => {
          const c = COLOR_MAP[activeNode.color];
          return (
            <motion.div
              key={activeNode.abbrev}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mt-6 rounded-xl border p-6 ${c.border} ${c.bg}`}
            >
              <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${c.badge}`}>
                {activeNode.receipt} · {activeNode.gp}
              </div>
              <h2 className="text-xl font-black text-foreground mb-1">{activeNode.title}</h2>
              <p className={`text-sm font-semibold mb-3 ${c.badge}`}>{activeNode.why}</p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{activeNode.desc}</p>
              <div className="rounded-lg bg-black/30 border border-border/20 px-4 py-3 mb-4">
                <p className="font-mono text-[10px] text-muted-foreground/60 mb-1">RECEIPT CONSTRUCTION</p>
                <code className="font-mono text-[11px] text-emerald-400 break-all">{activeNode.seal}</code>
              </div>
              <p className="font-mono text-[10px] text-muted-foreground/60">
                REGULATORY ANCHOR: <span className="text-foreground/60">{activeNode.standard}</span>
              </p>
            </motion.div>
          );
        })()}
      </section>

      {/* Architecture note */}
      <section className="max-w-5xl mx-auto px-6 pb-14">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-6 space-y-3">
          <h3 className="font-bold text-foreground flex items-center gap-2">
            <Server className="w-4 h-4 text-orange-400" />
            First-Boot Identity Binding
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Every SovereignPi node runs <code className="text-cyan-400 font-mono text-[11px]">first-boot-register.sh</code> on
            initial power-up. The script generates a permanent node UUID, reads the hardware serial, and POSTs a signed
            registration receipt to both the local API and the fleet hub. From that moment, the node's identity is sealed —
            any hardware swap without re-registration is detectable from the receipt chain.
          </p>
          <div className="grid gap-3 sm:grid-cols-3 mt-2">
            {[
              { label: "Step 1", desc: "Generate node UUID (hardware-seeded)" },
              { label: "Step 2", desc: "POST registration to local API + hub" },
              { label: "Step 3", desc: "CRTA-sealed node-identity receipt issued" },
            ].map((step) => (
              <div key={step.label} className="rounded-lg border border-border/30 bg-card/40 p-3">
                <div className="font-mono text-[10px] font-bold text-orange-400 mb-1">{step.label}</div>
                <div className="text-[12px] text-muted-foreground">{step.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Nav */}
      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> IP Moat
          </a>
        </Link>
        <Link href="/log-aggregation-suite">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-LAG Log Aggregation <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/sovereign-detection-response">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-SDR Detection & Response <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/personal-hub-networking">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-PHN Personal Hub Networking <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
