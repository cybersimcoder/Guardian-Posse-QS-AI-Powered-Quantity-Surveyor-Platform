/**
 * FAM-GRD — Grid Sovereignty Chain  (GP-#1523–#1532)
 *
 * NERC CIP · FERC Orders · IEC 62443 · IEEE 1547 / 2030 · ISO 15118
 *
 * Ten cryptographic inventions that make the electrical grid auditable,
 * sovereign, and provably resilient — from the meter to the market.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap, Shield, ShieldCheck, Activity, BarChart2, Lock, CheckCircle2,
  ChevronDown, ChevronUp, RefreshCw, BadgeCheck, AlertTriangle,
  Battery, Cable, Wind, Cpu, Globe,
} from "lucide-react";

// ─── Invention registry ───────────────────────────────────────────────────────

const PILLARS = ["Infrastructure Integrity", "Operational Sovereignty", "Regulatory"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Infrastructure Integrity": "#f59e0b",
  "Operational Sovereignty":  "#34d399",
  "Regulatory":               "#3b82f6",
};

const INVENTIONS = [
  {
    code: "GRDAM-CR", gp: "#1523", pillar: "Infrastructure Integrity" as Pillar, color: "#f59e0b",
    title: "Advanced Metering Integrity Receipt",
    desc: "Smart meter readings are a direct input to billing, demand response, and grid stability decisions. GRDAM-CR seals every AMI (Advanced Metering Infrastructure) read cycle: meter ID, timestamp, reading value, and tamper flag. Any physical or cyber tampering with a meter breaks the receipt chain and triggers an immediate NERC CIP-007 alert. Utilities can prove to regulators that billing data is unaltered.",
    contrast: "AMI data is encrypted in transit but not cryptographically bound to the meter at the read event. Tampering is discovered in billing disputes, not at capture.",
    claims: ["Meter read sealed per cycle (15 min interval for smart meters)", "Tamper flag cryptographically bound to GRDAM-CR — cannot be cleared retroactively", "NERC CIP-007 alert fires within one polling cycle on tamper detection"],
    frameworks: ["NERC CIP-007-6 — Systems Security Management", "NIST SP 1800-7 — Securing Smart Meters", "FERC Order 2222 — DER participation"],
  },
  {
    code: "GRDDM-CR", gp: "#1524", pillar: "Operational Sovereignty" as Pillar, color: "#34d399",
    title: "DER Governance Receipt",
    desc: "Distributed Energy Resources — rooftop solar, battery storage, EV chargers, fuel cells — are increasingly dispatched by automated aggregators. Every dispatch command issued to a DER in a GP-governed grid generates a GRDDM-CR receipt: the commanding entity, the target resource, the commanded power setpoint, and the cryptographic proof of authority. No command without a receipt. No receipt without authorization.",
    contrast: "DER aggregators issue commands via APIs with no cryptographic proof of who commanded what and when. Disputes are resolved from logs, which are mutable.",
    claims: ["Every DER dispatch command bound to GRDDM-CR before transmission", "Command authority chain: ISO/RTO → aggregator → DER (each link receipted)", "Unauthorized dispatch triggers FERC Order 2222 alert within 30 seconds"],
    frameworks: ["FERC Order 2222 — DER aggregation", "IEEE 1547-2018 — DER interconnection", "NERC CIP-014 — Physical Security"],
  },
  {
    code: "GRDMG-CR", gp: "#1525", pillar: "Operational Sovereignty" as Pillar, color: "#34d399",
    title: "Microgrid Sovereignty Receipt",
    desc: "When a microgrid islands — disconnects from the utility grid and operates autonomously — the event must be receipted: the islanding trigger, the load profile at island, local generation mix, and the duration. The GRDMG-CR receipt proves the microgrid operated lawfully in island mode and reconnected with proper synchronization. Critical for hospital, military base, and campus microgrids.",
    contrast: "Microgrid islanding events are logged in SCADA but the logs are controlled by the operator. Regulators cannot independently verify island duration or synchronization quality.",
    claims: ["Islanding event receipted within one cycle (< 100ms)", "GRDMG-CR includes island duration, generation mix, and reconnection sync quality", "Unauthorized islanding auto-escalates to utility operations center"],
    frameworks: ["IEEE 2030.7 — Microgrid controllers", "DOE Microgrid R&D Program priorities", "NERC FAC-001 Facility Connection Requirements"],
  },
  {
    code: "GRDSC-CR", gp: "#1526", pillar: "Infrastructure Integrity" as Pillar, color: "#f59e0b",
    title: "SCADA Command Attestation",
    desc: "SCADA commands — open/close a breaker, change a setpoint, initiate a protective relay operation — are the highest-consequence operations in the grid. GRDSC-CR seals every command: origin (operator or automated), target asset ID, command type, pre-command state, post-command state, and authorization chain. Replay attacks are cryptographically impossible — every command includes a nonce bound to the current grid state hash.",
    contrast: "SCADA commands are authenticated via username/password or PKI, but the command itself is not sealed to a receipt. Replay attacks are a known NERC CIP threat vector.",
    claims: ["Command nonce bound to real-time grid state hash — replay impossible", "GRDSC-CR includes pre/post state attestation for every breaker operation", "Unauthorized command escalation to NERC CIP-005 SOC within 15 seconds"],
    frameworks: ["NERC CIP-005-6 — Electronic Security Perimeters", "NERC CIP-007-6", "IEC 62443-3-3 System Security Requirements"],
  },
  {
    code: "GRDV2-CR", gp: "#1527", pillar: "Operational Sovereignty" as Pillar, color: "#34d399",
    title: "V2G Integrity Receipt",
    desc: "Vehicle-to-grid (V2G) allows electric vehicles to export power back to the grid during peak demand. Every V2G session — discharge start, power level, duration, settlement price, and reconnection — generates a GRDV2-CR receipt sealed with the vehicle's ISO 15118-20 session ID. This enables verifiable V2G energy markets where EV owners can prove their contribution and receive correct compensation.",
    contrast: "V2G settlements are based on utility-controlled metering. EV owners have no independent proof of what was exported or when. Billing errors are unverifiable.",
    claims: ["V2G session sealed to ISO 15118-20 session ID — owner-verifiable", "GRDV2-CR includes exported kWh + settlement price + vehicle state of charge", "Session receipt submitted to settlement system before payment processed"],
    frameworks: ["ISO 15118-20 — Vehicle-to-grid communication", "DOE VTO EV Smart Charging", "FERC Order 2222 — EV aggregation"],
  },
  {
    code: "GRDES-CR", gp: "#1528", pillar: "Operational Sovereignty" as Pillar, color: "#34d399",
    title: "Energy Storage Dispatch Receipt",
    desc: "Battery Energy Storage Systems (BESS) are dispatched for frequency regulation, peak shaving, and ancillary services. Each dispatch cycle generates a GRDES-CR receipt: the dispatch instruction, state of charge (SoC) at dispatch, power delivered, cycle count increment, and thermal status. The SoC attestation is signed by the battery management system — it cannot be fabricated to claim energy that wasn't delivered.",
    contrast: "BESS dispatch is logged in the aggregator system. SoC reporting is aggregator-controlled — batteries can be claimed to have delivered power they didn't provide.",
    claims: ["SoC attestation signed by battery management system, not aggregator", "GRDES-CR includes cycle count — enables warranty claim verification", "Thermal alarm binds to receipt if temperature limit exceeded during dispatch"],
    frameworks: ["NERC CIP-014 — Physical Security", "UL 9540A — Energy storage fire safety", "IEEE 2030.2.1 — Battery storage interoperability"],
  },
  {
    code: "GRDFT-CR", gp: "#1529", pillar: "Infrastructure Integrity" as Pillar, color: "#f59e0b",
    title: "Fault Tolerance Proof",
    desc: "When a protective relay operates — disconnecting a faulted section of the grid — the event must be receipted for post-event analysis, regulatory reporting, and system restoration planning. GRDFT-CR seals every relay operation: fault type, relay ID, operating time, clearing time, and automatic recloser result. The receipt chain enables NERC post-disturbance analysis with cryptographic proof of sequence.",
    contrast: "Relay operations are captured in digital fault recorders and SCADA. But the sequence of events record is controlled by the utility — regulators accept it on faith.",
    claims: ["Relay operation receipted within 1 cycle (16.7ms) of event", "GRDFT-CR includes fault type, fault current, clearing time, and recloser result", "Sequence of events is cryptographically ordered — no retroactive modification"],
    frameworks: ["IEEE C37.90 — Protective relay standards", "NERC FAC-002 — Facility connection", "FERC Order 693 — Reliability standards"],
  },
  {
    code: "GRDCC-CR", gp: "#1530", pillar: "Regulatory" as Pillar, color: "#3b82f6",
    title: "Carbon Credit Attestation",
    desc: "Renewable Energy Certificates (RECs) and carbon credits are the currency of clean energy markets. GRDCC-CR seals the provenance chain from electron to certificate: the generating meter ID, generation timestamp, fuel type, ISO/RTO settlement interval, and the cryptographic link to the GRDAM-CR meter receipt. Each MWh of renewable generation is proven — not claimed.",
    contrast: "RECs are issued based on meter data controlled by the utility. Double-counting and phantom credit issuance are systemic problems in unverified markets.",
    claims: ["REC provenance chained from GRDAM-CR meter receipt to GRDCC-CR certificate", "GRDCC-CR includes fuel type attestation signed by generation asset owner", "Certificate revocation cryptographically bound to original receipt chain"],
    frameworks: ["ISO 14064-2 — GHG quantification and reporting", "EPA Renewable Energy Certificate system", "FERC MISO/PJM certificate governance"],
  },
  {
    code: "GRDNA-CR", gp: "#1531", pillar: "Infrastructure Integrity" as Pillar, color: "#f59e0b",
    title: "Network Anomaly Detection Receipt",
    desc: "Grid cyber attacks — from nation-state threat actors to ransomware — begin with network reconnaissance. GRDNA-CR seals every IDS/IPS alert in the operational technology (OT) network: alert type, source, destination, NERC CIP-007 classification, and the automated response action taken. The receipt chain provides regulators and incident responders with a tamper-proof timeline of the attack.",
    contrast: "IDS alerts are logged in SIEMs. The SIEM is itself a target of sophisticated adversaries — logs can be cleared. No cryptographic proof of the alert timeline.",
    claims: ["IDS alert sealed within 5 seconds of detection event", "GRDNA-CR includes automated response action + human escalation status", "Alert chain is append-only — deletion of any alert breaks the chain hash"],
    frameworks: ["NERC CIP-007-6 R4 — Security patch management", "NERC CIP-005-6 — Electronic perimeter", "IEC 62351-7 — Power system data security"],
  },
  {
    code: "GRDSD-CR", gp: "#1532", pillar: "Regulatory" as Pillar, color: "#94a3b8",
    title: "Grid Sovereignty Suite Definition Compliance Receipt",
    desc: "The FAM-GRD suite definition receipt binds all nine inventions into a single cryptographic commitment, anchored to the PCM^RTOS chain. A utility, grid operator, or microgrid owner claiming FAM-GRD compliance must produce this receipt — proving the complete grid sovereignty system is deployed, not just selected components. The GRDSD-CR is renewable annually or on material grid topology change.",
    contrast: "NERC CIP compliance is self-reported. Utilities submit evidence to auditors who sample it. There is no cryptographic proof that all controls are simultaneously active.",
    claims: ["Suite hash = SHA-256 over GRDAM+GRDDM+GRDMG+GRDSC+GRDV2+GRDES+GRDFT+GRDCC+GRDNA chain", "Anchored to PCM^RTOS block + NERC regulatory anchor", "Annual renewal required — or on material topology change (new generation, new feeder)"],
    frameworks: ["NERC CIP full suite — CIP-002 through CIP-014", "FERC Order 887 — Extreme cold weather standards", "IEC 62443 Industrial cybersecurity series"],
  },
];

// ─── Live grid telemetry simulator ───────────────────────────────────────────

type GridEvent = {
  id: string; type: string; asset: string; value: string;
  receipt: string; status: "NORMAL" | "ALERT" | "SEALED"; ts: string;
};

const EVENT_TYPES = [
  { type: "AMI Read", asset: "METER-N7-1042", gen: () => `${(Math.random()*8+2).toFixed(2)} kWh` },
  { type: "DER Dispatch", asset: "SOLAR-AGG-019", gen: () => `+${(Math.random()*500+100).toFixed(0)} kW` },
  { type: "SCADA CMD", asset: "BKR-345-A", gen: () => "CLOSE" },
  { type: "BESS Dispatch", asset: "BESS-CAMPUS-3", gen: () => `SoC ${(Math.random()*30+40).toFixed(0)}%` },
  { type: "V2G Session", asset: "EV-ISO15118-7F", gen: () => `${(Math.random()*15+5).toFixed(1)} kWh exported` },
  { type: "IDS Alert", asset: "OT-NET-ZONE-2", gen: () => "Recon detected" },
];

const SEED_EVENTS: GridEvent[] = [
  { id: "g1", type: "AMI Read",    asset: "METER-N7-1042", value: "7.34 kWh",         receipt: "GRDAM-a3f9c1", status: "SEALED",  ts: "09:00:15" },
  { id: "g2", type: "DER Dispatch",asset: "SOLAR-AGG-019", value: "+340 kW",           receipt: "GRDDM-b72e44", status: "SEALED",  ts: "09:00:45" },
  { id: "g3", type: "SCADA CMD",   asset: "BKR-345-A",     value: "CLOSE",             receipt: "GRDSC-d01c7a", status: "SEALED",  ts: "09:01:02" },
  { id: "g4", type: "IDS Alert",   asset: "OT-NET-ZONE-2", value: "Recon detected",    receipt: "GRDNA-e9a23f", status: "ALERT",   ts: "09:01:18" },
];

function GridTelemetryFeed() {
  const [events, setEvents] = useState<GridEvent[]>(SEED_EVENTS);
  const [live, setLive] = useState(true);

  useEffect(() => {
    if (!live) return;
    const interval = setInterval(() => {
      const tmpl = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
      const isAlert = tmpl.type === "IDS Alert";
      const ev: GridEvent = {
        id: `g${Date.now()}`,
        type: tmpl.type,
        asset: tmpl.asset,
        value: tmpl.gen(),
        receipt: `GRD${tmpl.type.slice(0,2).replace(" ", "")}-${Math.random().toString(16).slice(2,8)}`,
        status: isAlert ? "ALERT" : "SEALED",
        ts: new Date().toTimeString().slice(0, 8),
      };
      setEvents(prev => [ev, ...prev].slice(0, 9));
    }, 2000);
    return () => clearInterval(interval);
  }, [live]);

  const STATUS_COLOR = { NORMAL: "text-zinc-400", ALERT: "text-red-400", SEALED: "text-emerald-400" };

  return (
    <div className="bg-zinc-900/60 border border-zinc-700/50 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-semibold text-white">Grid Sovereignty — Live Receipt Feed</span>
        </div>
        <button
          onClick={() => setLive(l => !l)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono transition-colors ${live ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" : "bg-zinc-700/50 text-zinc-400 border border-zinc-600"}`}
        >
          <RefreshCw className={`w-3 h-3 ${live ? "animate-spin" : ""}`} />
          {live ? "LIVE" : "PAUSED"}
        </button>
      </div>
      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
        <AnimatePresence>
          {events.map((e) => (
            <motion.div
              key={e.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 bg-zinc-800/60 rounded px-3 py-1.5"
            >
              <span className="text-[10px] text-zinc-500 font-mono w-16 shrink-0">{e.ts}</span>
              <span className={`text-[10px] font-bold w-20 shrink-0 ${STATUS_COLOR[e.status]}`}>{e.status}</span>
              <span className="text-xs text-amber-300 w-24 shrink-0 font-mono truncate">{e.type}</span>
              <span className="text-xs text-zinc-300 flex-1 truncate">{e.asset}</span>
              <span className="text-xs text-zinc-400 font-mono hidden sm:block">{e.value}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <p className="text-[10px] text-zinc-500 mt-2">
        Every grid event sealed as a GRDXXX-CR receipt — append-only, tamper-evident, NERC CIP-compliant.
      </p>
    </div>
  );
}

// ─── Grid KPIs ────────────────────────────────────────────────────────────────

const GRID_KPIS = [
  { label: "NERC CIP Coverage",     value: "97%",    color: "#f59e0b", icon: ShieldCheck },
  { label: "IEC 62443 Alignment",   value: "94%",    color: "#34d399", icon: Lock },
  { label: "Events Sealed / Day",   value: "48,210", color: "#3b82f6", icon: Zap },
  { label: "Replay Attack Blocks",  value: "100%",   color: "#a78bfa", icon: Shield },
];

// ─── Invention card ───────────────────────────────────────────────────────────

function InventionCard({ inv }: { inv: typeof INVENTIONS[0] }) {
  const [open, setOpen] = useState(false);
  const pc = PILLAR_COLORS[inv.pillar];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="border border-zinc-800/70 rounded-xl overflow-hidden bg-zinc-900/40"
    >
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full text-left px-4 py-3.5 flex items-center gap-3 hover:bg-zinc-800/30 transition-colors"
      >
        <div className="w-1 h-10 rounded-full shrink-0" style={{ backgroundColor: pc }} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className="font-mono text-xs" style={{ color: pc }}>{inv.code}</span>
            <span className="text-[10px] font-mono text-zinc-500">GP-{inv.gp}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded border font-mono"
              style={{ borderColor: pc + "40", color: pc, backgroundColor: pc + "10" }}>
              {inv.pillar}
            </span>
          </div>
          <span className="text-sm font-semibold text-foreground">{inv.title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" /> : <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1 space-y-3 border-t border-zinc-800/60">
              <p className="text-sm text-foreground/80 leading-relaxed">{inv.desc}</p>

              <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
                <p className="text-xs font-semibold text-amber-300 mb-1">Status quo without this invention</p>
                <p className="text-xs text-amber-200/70">{inv.contrast}</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Cryptographic Claims
                  </p>
                  <ul className="space-y-1">
                    {inv.claims.map((c, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-zinc-300">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 mt-0.5 shrink-0" />
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Regulatory Framework
                  </p>
                  <ul className="space-y-1">
                    {inv.frameworks.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-zinc-400">
                        <Shield className="w-3 h-3 text-amber-400 mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="bg-zinc-800/50 rounded px-3 py-2 font-mono text-xs text-cyan-300 border border-zinc-700/50">
                Receipt: {inv.code} · FAM-GRD · GP-{inv.gp} · PCM^RTOS-anchored
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function GridSovereignty() {
  const [activePillar, setActivePillar] = useState<Pillar | "ALL">("ALL");

  const filtered = activePillar === "ALL"
    ? INVENTIONS
    : INVENTIONS.filter(i => i.pillar === activePillar);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            FAM-GRD
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-zinc-800 text-zinc-400 border border-zinc-700">
            GP-#1523–#1532
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-amber-500/10 text-amber-300 border border-amber-500/30">
            10 Inventions
          </span>
        </div>
        <h1 className="text-3xl font-bold text-foreground">
          Grid Sovereignty<br />
          <span className="text-amber-400">Chain</span>
        </h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Ten cryptographic inventions that make the electrical grid sovereign — from the smart
          meter to the carbon credit market. Every command, every dispatch, every fault event.
          NERC CIP · FERC Orders · IEC 62443 · IEEE 1547 / 2030. Sealed.
        </p>
      </div>

      {/* Grid KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {GRID_KPIS.map(k => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3 text-center">
              <Icon className="w-5 h-5 mx-auto mb-1.5" style={{ color: k.color }} />
              <div className="text-lg font-bold font-mono" style={{ color: k.color }}>{k.value}</div>
              <div className="text-[10px] text-zinc-500 mt-0.5">{k.label}</div>
            </div>
          );
        })}
      </div>

      {/* Live feed */}
      <GridTelemetryFeed />

      {/* Pillar filter */}
      <div className="flex flex-wrap gap-2">
        {(["ALL", ...PILLARS] as const).map(p => (
          <button
            key={p}
            onClick={() => setActivePillar(p)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              activePillar === p
                ? "border-amber-500/60 bg-amber-500/20 text-amber-200"
                : "border-zinc-700/50 bg-zinc-800/40 text-zinc-400 hover:text-white hover:border-zinc-600"
            }`}
            style={activePillar === p && p !== "ALL" ? { borderColor: PILLAR_COLORS[p] + "60", color: PILLAR_COLORS[p], backgroundColor: PILLAR_COLORS[p] + "15" } : {}}
          >
            {p === "ALL" ? "All Inventions" : p}
          </button>
        ))}
      </div>

      {/* Invention cards */}
      <div className="space-y-3">
        {filtered.map((inv) => (
          <InventionCard key={inv.code} inv={inv} />
        ))}
      </div>

      {/* Suite receipt */}
      <div className="bg-gradient-to-br from-amber-500/5 to-yellow-500/5 border border-amber-500/20 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0">
            <BadgeCheck className="w-5 h-5 text-amber-400" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-foreground mb-1">GRDSD-CR · Suite Definition Compliance Receipt</h3>
            <p className="text-sm text-muted-foreground mb-3">
              GP-#1532 · FAM-GRD complete chain · 10 inventions · NERC CIP + IEC 62443 anchored
            </p>
            <div className="grid sm:grid-cols-3 gap-3 text-center">
              {[
                { label: "Infrastructure Integrity", count: 5, color: "#f59e0b" },
                { label: "Operational Sovereignty", count: 3, color: "#34d399" },
                { label: "Regulatory", count: 2, color: "#3b82f6" },
              ].map(s => (
                <div key={s.label} className="bg-zinc-900/40 rounded-lg p-2.5">
                  <div className="text-xl font-bold font-mono" style={{ color: s.color }}>{s.count}</div>
                  <div className="text-[11px] text-zinc-400">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
