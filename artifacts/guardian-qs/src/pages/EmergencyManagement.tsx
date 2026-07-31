/**
 * FAM-EMG — Emergency Management / FEMA ICS Sovereignty  (GP-#1543–#1552)
 *
 * FEMA Incident Command System — cryptographically governed.
 * ICS command structure, operational periods, resource accountability,
 * multi-agency coordination, and public alert dissemination — all chain-sealed.
 *
 * From wildfire Type 1 incidents to urban mass-casualty events, every
 * assignment, SitRep, and unified-command handoff is a GP receipt.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Siren, Shield, ShieldCheck, Radio, Users, Map, AlertTriangle,
  ChevronDown, ChevronUp, RefreshCw, BadgeCheck, FileCheck2, Hash,
  Activity, Layers, Network, Building2, MessageSquare, Megaphone,
  ClipboardList, BarChart3, Zap, CheckCircle2, Clock, Globe,
} from "lucide-react";

// ─── Invention registry ───────────────────────────────────────────────────────

const PILLARS = ["Command Structure", "Operations", "Resources", "Communications"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Command Structure": "#ef4444",
  "Operations":        "#f97316",
  "Resources":         "#3b82f6",
  "Communications":    "#a78bfa",
};

const INVENTIONS = [
  {
    code: "EMGIC-CR", gp: "#1543", pillar: "Command Structure" as Pillar, color: "#ef4444",
    title: "ICS Command Structure Receipt",
    desc: "FEMA ICS establishes a scalable command structure from a single Incident Commander to a full General Staff across five sections. The EMGIC-CR receipt cryptographically binds every position appointment: who was designated IC, at what time, under what authority, and which span-of-control limits apply. Unified Command is governed by the same receipt — each agency's IC signs into a shared command structure whose composition is chain-sealed. Position transfers are not a handshake; they are a signed handoff receipt.",
    contrast: "ICS command positions are filled by writing a name on a whiteboard. There is no cryptographic proof of who held command, when authority transferred, or what orders were active at time of a critical decision.",
    claims: [
      "EMGIC-CR seals: Incident Commander identity, appointing authority, activation time, ICS form 201 hash",
      "Unified Command generates a composite receipt — each member agency signs; quorum logic enforced",
      "Command transfer triggers a new EMGIC-CR — previous receipt becomes irrevocable precedent",
    ],
    frameworks: ["FEMA ICS 100/200/300/400 — Incident Command System", "NIMS 2017 — National Incident Management System", "DHS NIPP — National Infrastructure Protection Plan"],
  },
  {
    code: "EMGOP-CR", gp: "#1544", pillar: "Operations" as Pillar, color: "#f97316",
    title: "Operations Section Receipt",
    desc: "The Operations Section executes the Incident Action Plan. EMGOP-CR binds every IAP operational period: the tactical objectives, the resources assigned to each division/group, the geographic boundary, and the supervisor of record. When a Strike Team is reassigned mid-period, a new EMGOP-CR is generated — not a radio call. When a resource is released, its release receipt references the EMGOP-CR under which it operated. The IAP is not a PDF on a table; it is a chain of signed operational receipts.",
    contrast: "ICS 202/204 forms are printed, filled in pencil, and stored in a binder. After an incident, reconstructing who was assigned where during a fatality investigation requires interviewing survivors.",
    claims: [
      "Each Operational Period generates an EMGOP-CR: IAP hash + division/group assignments + supervisor IDs",
      "Resource reassignment mid-period: delta EMGOP-CR referencing original + amendment authority",
      "IAP export: cryptographically provable reconstruction of every operational period, in sequence",
    ],
    frameworks: ["FEMA ICS 202 — Incident Objectives", "FEMA ICS 204 — Assignment List", "NIMS Resource Management Mutual Aid"],
  },
  {
    code: "EMGRS-CR", gp: "#1545", pillar: "Resources" as Pillar, color: "#3b82f6",
    title: "Resource Staging Receipt",
    desc: "FEMA resource typing classifies every asset — from a Type 1 Helicopter to a single-engine tanker to a 20-person Search & Rescue team — by capability, minimum staffing, and equipment. EMGRS-CR binds resource typing classification to the physical asset at check-in: ICS 211 data, resource type confirmation, assigned supervisor, and staging location. When a resource moves from staging to an active assignment, the staging receipt is parent to the assignment receipt. Resource accountability is a chain from arrival to demobilization.",
    contrast: "ICS 211 is a paper check-in form. Resources are tracked on a magnetic status board. Accountability for a missing resource after an incident relies on handwritten logs that may or may not exist.",
    claims: [
      "EMGRS-CR at check-in: FEMA resource type + ID + crew manifest + ICS 211 hash + check-in timestamp",
      "Staging-to-assignment: assignment receipt parent = EMGRS-CR (full chain from arrival to mission)",
      "Demobilization: EMGRS-CR closure receipt — resource released, departure time, condition report",
    ],
    frameworks: ["FEMA NIMS Resource Typing Library", "ICS 211 — Incident Check-In/Check-Out Record", "FEMA Mutual Aid Agreements — Compact resource accountability"],
  },
  {
    code: "EMGCA-CR", gp: "#1546", pillar: "Communications" as Pillar, color: "#a78bfa",
    title: "Communications Architecture Receipt",
    desc: "The ICS Communications Plan (ICS 205) assigns tactical, command, and support frequencies to every functional group. EMGCA-CR seals the approved comms plan: each frequency allocation, its authorized users, its encryption status, and its designated dispatcher. When a frequency is reassigned, a delta EMGCA-CR is issued — no verbal reassignment is recognized without a signed receipt. Encrypted relay channels are attested separately: the relay node's public key is included in the receipt, so every transmission can be traced to an authorized relay.",
    contrast: "ICS 205 is a paper form updated by hand. Frequency conflicts — a leading cause of communications breakdown during disasters — are resolved verbally with no record.",
    claims: [
      "EMGCA-CR: ICS 205 hash + frequency-to-group mapping + dispatcher IDs + encryption attestation",
      "Frequency reassignment: delta EMGCA-CR with amendment authority + original plan reference",
      "Relay node attestation: public key hash bound to channel — unauthorized relay breaks chain",
    ],
    frameworks: ["FEMA ICS 205 — Communications Plan", "SAFECOM Interoperability Standards", "FCC Emergency Communications — 47 CFR Part 90"],
  },
  {
    code: "EMGSIT-CR", gp: "#1547", pillar: "Command Structure" as Pillar, color: "#ef4444",
    title: "Situation Status Receipt",
    desc: "The Incident Status Summary (ICS 209) is the primary situational awareness document — submitted every operational period to the MAC Group, state EOC, and FEMA. EMGSIT-CR Nucleus-hashes every ICS 209: the incident trajectory, containment percentage, threats to life-safety, resource utilization, and projected timeline. SitReps form a chain: each EMGSIT-CR references its predecessor, making incident evolution provable. A retrospective inquiry about what the IC knew at any moment has a cryptographic answer.",
    contrast: "ICS 209 forms are emailed as PDFs. There is no chain between SitReps. Incident reconstructions require assembling emails, asking who sent what, and hoping nothing was lost.",
    claims: [
      "Every ICS 209 generates an EMGSIT-CR: previous-SitRep hash + period number + IC signature",
      "SitRep chain: complete incident timeline reconstructable from first EMGSIT-CR to final",
      "Real-time stream: EMGSIT-CR generated on every update — not only per operational period",
    ],
    frameworks: ["FEMA ICS 209 — Incident Status Summary", "NWS Storm Prediction Center — SitRep formats", "FEMA NRCC — National Response Coordination Center reporting"],
  },
  {
    code: "EMGMU-CR", gp: "#1548", pillar: "Command Structure" as Pillar, color: "#ef4444",
    title: "Multi-Agency Coordination Receipt",
    desc: "Large incidents activate a Multi-Agency Coordination (MAC) Group — senior policy officials from multiple jurisdictions who coordinate resource prioritization above the incident level. EMGMU-CR governs MAC Group composition (who is a designated member, from which agency, with what authority), resource priority decisions (which incident gets the next available Type 1 team), and EOC-to-EOC coordination agreements. Unified Command handoffs between jurisdictions — when a wildfire crosses a county line — generate a chain-sealed authority transfer.",
    contrast: "MAC Group decisions are made in conference calls documented by minutes that may not be approved for days. Resource priority conflicts between incidents have no cryptographic record of the decision or the decision-maker.",
    claims: [
      "EMGMU-CR: MAC Group member list + agency authority + resource prioritization decisions + meeting hash",
      "EOC-to-EOC coordination: bilateral signed receipt — both EOCs co-sign resource commitment",
      "Unified Command jurisdictional transfer: irrevocable receipt with new IC designation chain",
    ],
    frameworks: ["NIMS Unified Command", "FEMA MAC Group Policy", "Emergency Support Functions — ESF Annex coordination"],
  },
  {
    code: "EMGDM-CR", gp: "#1549", pillar: "Resources" as Pillar, color: "#3b82f6",
    title: "Damage Assessment Receipt",
    desc: "A Presidential Major Disaster Declaration requires a Preliminary Damage Assessment (PDA) — field surveys of damaged structures, infrastructure, and businesses that justify federal assistance thresholds. EMGDM-CR cryptographically binds each PDA data point: GPS coordinates, structure classification (residential/commercial/critical infrastructure), damage severity (affected/minor/major/destroyed), inspector identity, and timestamp. When state and FEMA officials disagree on a damage count, the chain is the arbitration record — not a conflicting spreadsheet.",
    contrast: "PDA data is collected on paper forms and entered into NEMIS (National Emergency Management Information System) hours or days later. Data entry errors and disagreements between field inspectors and state officials have delayed declarations.",
    claims: [
      "EMGDM-CR per structure: GPS + type + severity + inspector ID + timestamp — GPS hash prevents coordinate forgery",
      "PDA aggregate receipt: sum of individual assessments with inspector coverage percentage",
      "Stafford Act §401 threshold gate: cryptographic confirmation damage total meets Major Disaster threshold",
    ],
    frameworks: ["FEMA Preliminary Damage Assessment Guide", "Stafford Act §401 — Major Disaster Declaration", "FEMA NEMIS — National Emergency Management Information System"],
  },
  {
    code: "EMGPD-CR", gp: "#1550", pillar: "Communications" as Pillar, color: "#a78bfa",
    title: "Public Alert Dissemination Receipt",
    desc: "Life-safety alerts transmitted over the Emergency Alert System (EAS), Wireless Emergency Alerts (WEA), and FEMA's IPAWS must be issued by authorized originators, contain accurate geographic targeting, and be retractable when false alarms occur. EMGPD-CR governs the alert lifecycle: originator authentication (IPAWS credentials chain), alert content hash, geographic polygon signed by the issuing authority, dissemination timestamps across EAS/WEA/CAP feeds, and retraction receipts. The 2018 Hawaii missile alert false alarm had no chain — no one could prove who sent it for 38 minutes.",
    contrast: "IPAWS alerts are issued through web interfaces with username/password authentication. A false alert generates a retraction that cannot prove the original sender, the exact content as transmitted, or whether all receiving systems processed the retraction.",
    claims: [
      "EMGPD-CR: IPAWS originator credential hash + alert content hash + CAP polygon + issue timestamp",
      "Dissemination chain: EAS/WEA/cap-feed acknowledgment receipts referenced to EMGPD-CR",
      "Retraction receipt: references original EMGPD-CR — proves retraction sender = original sender",
    ],
    frameworks: ["FCC EAS Rules — 47 CFR Part 11", "FEMA IPAWS — Integrated Public Alert & Warning System", "OASIS CAP v1.2 — Common Alerting Protocol"],
  },
  {
    code: "EMGCR-CR", gp: "#1551", pillar: "Operations" as Pillar, color: "#f97316",
    title: "Continuity of Operations Receipt",
    desc: "Federal Continuity Directive 1 (FCD-1) requires every federal agency to activate its COOP plan within 12 hours of a disrupting event — reconstituting essential functions at an alternate facility with a minimum viable staff. EMGCR-CR governs COOP activation: the triggering event hash, the essential functions transferred (with their statutory authorities), the alternate facility coordinates, the succession order activated, and the restoration timeline. Essential function transfer is not a phone call — it is a signed, chain-sealed receipt that survives the disruption itself.",
    contrast: "COOP plans are PDFs in binders and SharePoint folders. Activation is a verbal notification. After a disruption, proving that essential functions were legally transferred — and by whom, under what authority — requires reconstructing a series of phone calls.",
    claims: [
      "EMGCR-CR: triggering event hash + essential functions list + alternate facility + succession activation",
      "Function transfer: each EF generates a sub-receipt — statutory authority + responsible official + transfer time",
      "Restoration: EMGCR-CR closure receipt closes the COOP activation with primary facility restoration time",
    ],
    frameworks: ["FCD-1 — Federal Continuity Directive 1", "NIST SP 800-34 — Contingency Planning Guide", "FEMA Continuity Programs Division — COOP requirements"],
  },
  {
    code: "EMGSD-CR", gp: "#1552", pillar: "Command Structure" as Pillar, color: "#ef4444",
    title: "Suite Definition Compliance Receipt",
    desc: "EMGSD-CR is the Guardian Posse chain-seal for the FAM-EMG family. It references all nine upstream receipts (EMGIC through EMGCR), confirms their sequential integrity, and produces a single verifiable declaration: this emergency management posture is governed by a cryptographic chain from command structure to public alert. Every FEMA ICS component — command, operations, resources, communications, situation awareness, multi-agency coordination, damage assessment, public alerting, continuity — is receipted, chained, and auditable without paper.",
    contrast: "Emergency management documentation exists in binders, forms, and email threads. Incident after-action reviews require weeks of document collection. There is no chain connecting command decisions to outcomes.",
    claims: [
      "References EMGIC + EMGOP + EMGRS + EMGCA + EMGSIT + EMGMU + EMGDM + EMGPD + EMGCR",
      "Sequential integrity check: each receipt's hash is parent to the next in chain order",
      "Suite receipt exports as a single verifiable package — FEMA, DHS, and state EOC auditable",
    ],
    frameworks: ["FEMA ICS 100–400 — Full Incident Command System", "NIMS 2017 — Unified national standard", "DHS FEMA Emergency Management Accreditation Program (EMAP)"],
  },
];

// ─── UI helpers ───────────────────────────────────────────────────────────────

const pillarIcon: Record<Pillar, React.ElementType> = {
  "Command Structure": Siren,
  "Operations":        ClipboardList,
  "Resources":         Layers,
  "Communications":    Radio,
};

function ChainBadge({ code, gp }: { code: string; gp: string }) {
  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-xs font-mono text-white/70">
      <Hash className="w-3 h-3" />
      <span>{code}</span>
      <span className="text-white/30">·</span>
      <span className="text-emerald-400">GP{gp}</span>
    </div>
  );
}

function InventionCard({ inv, idx }: { inv: typeof INVENTIONS[0]; idx: number }) {
  const [open, setOpen] = useState(false);
  const Icon = pillarIcon[inv.pillar];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.05, duration: 0.35 }}
      className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden"
    >
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full text-left p-5 flex items-start gap-4 hover:bg-white/[0.04] transition-colors"
      >
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
          style={{ backgroundColor: inv.color + "22", border: `1px solid ${inv.color}44` }}>
          <Icon className="w-5 h-5" style={{ color: inv.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <ChainBadge code={inv.code} gp={inv.gp} />
            <span className="text-xs px-2 py-0.5 rounded-full font-medium"
              style={{ backgroundColor: inv.color + "22", color: inv.color }}>
              {inv.pillar}
            </span>
          </div>
          <div className="text-sm font-semibold text-white leading-snug">{inv.title}</div>
          <div className="text-xs text-white/50 mt-1 leading-relaxed line-clamp-2">{inv.desc}</div>
        </div>
        <div className="shrink-0 mt-1">
          {open ? <ChevronUp className="w-4 h-4 text-white/30" /> : <ChevronDown className="w-4 h-4 text-white/30" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 space-y-4 border-t border-white/[0.06] pt-4">
              {/* Full description */}
              <p className="text-sm text-white/70 leading-relaxed">{inv.desc}</p>

              {/* Contrast */}
              <div className="rounded-xl p-4 bg-amber-500/8 border border-amber-500/20">
                <div className="text-xs font-semibold text-amber-400 uppercase tracking-wide mb-1.5">Problem this solves</div>
                <p className="text-xs text-white/60 leading-relaxed">{inv.contrast}</p>
              </div>

              {/* Claims */}
              <div>
                <div className="text-xs font-semibold text-white/40 uppercase tracking-wide mb-2">Invention Claims</div>
                <ul className="space-y-1.5">
                  {inv.claims.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-white/65 leading-relaxed">
                      <BadgeCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: inv.color }} />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Frameworks */}
              <div>
                <div className="text-xs font-semibold text-white/40 uppercase tracking-wide mb-2">Regulatory Frameworks</div>
                <div className="flex flex-wrap gap-1.5">
                  {inv.frameworks.map((f, i) => (
                    <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-white/[0.06] text-white/50 border border-white/[0.08]">{f}</span>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Chain status panel ────────────────────────────────────────────────────────

function ChainStatus() {
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 4200); return () => clearInterval(t); }, []);

  const phases = [
    { label: "Command Activated", code: "EMGIC-CR", time: "T+00:00", color: "#ef4444" },
    { label: "IAP Operational", code: "EMGOP-CR", time: "T+00:45", color: "#f97316" },
    { label: "Resources Staged", code: "EMGRS-CR", time: "T+01:20", color: "#3b82f6" },
    { label: "Comms Architecture", code: "EMGCA-CR", time: "T+01:35", color: "#a78bfa" },
    { label: "SitRep Chain Live", code: "EMGSIT-CR", time: "T+02:00", color: "#ef4444" },
    { label: "MAC Coordinated", code: "EMGMU-CR", time: "T+06:00", color: "#ef4444" },
    { label: "PDA Submitted", code: "EMGDM-CR", time: "T+24:00", color: "#3b82f6" },
    { label: "Alert Disseminated", code: "EMGPD-CR", time: "T+00:08", color: "#a78bfa" },
    { label: "COOP Activated", code: "EMGCR-CR", time: "T+12:00", color: "#f97316" },
    { label: "Suite Sealed", code: "EMGSD-CR", time: "T+∞", color: "#10b981" },
  ];

  const active = tick % phases.length;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-red-400" />
          <span className="text-sm font-semibold text-white">Live Incident Chain</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          GP Chain Active
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {phases.map((p, i) => (
          <div key={p.code}
            className={`flex items-center gap-2 p-2.5 rounded-lg border transition-all duration-500 ${i === active ? "border-white/20 bg-white/[0.07]" : "border-white/[0.06] bg-transparent"}`}>
            <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: i <= active ? p.color : "#ffffff22" }} />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-white/80 truncate">{p.label}</div>
              <div className="text-xs text-white/30 font-mono">{p.code} · {p.time}</div>
            </div>
            {i < active && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
            {i === active && <RefreshCw className="w-3.5 h-3.5 text-white/50 animate-spin shrink-0" />}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Pillar summary ────────────────────────────────────────────────────────────

function PillarCard({ pillar, count }: { pillar: Pillar; count: number }) {
  const Icon = pillarIcon[pillar];
  const color = PILLAR_COLORS[pillar];
  return (
    <div className="rounded-xl p-4 border border-white/[0.08]" style={{ backgroundColor: color + "0d" }}>
      <div className="flex items-center gap-2.5 mb-2">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: color + "22" }}>
          <Icon className="w-4 h-4" style={{ color }} />
        </div>
        <span className="text-sm font-semibold text-white">{pillar}</span>
      </div>
      <div className="text-xs text-white/50">{count} GP receipt{count > 1 ? "s" : ""}</div>
      <div className="mt-2 h-1 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full rounded-full" style={{ backgroundColor: color, width: `${(count / 4) * 100}%` }} />
      </div>
    </div>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function EmergencyManagement() {
  const [filter, setFilter] = useState<Pillar | "All">("All");

  const filtered = filter === "All" ? INVENTIONS : INVENTIONS.filter(i => i.pillar === filter);
  const counts = PILLARS.reduce((acc, p) => ({ ...acc, [p]: INVENTIONS.filter(i => i.pillar === p).length }), {} as Record<Pillar, number>);

  return (
    <div className="min-h-screen bg-[#0a0f1a] text-white">
      {/* Header */}
      <div className="border-b border-white/[0.06] bg-gradient-to-r from-red-500/8 via-orange-500/5 to-transparent">
        <div className="max-w-6xl mx-auto px-6 py-10">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/30 flex items-center justify-center">
                  <Siren className="w-5 h-5 text-red-400" />
                </div>
                <div>
                  <div className="text-xs font-mono text-white/40 uppercase tracking-widest">FAM-EMG · GP-#1543–#1552</div>
                  <div className="text-xs text-red-400 font-medium">Emergency Management Sovereignty</div>
                </div>
              </div>
              <h1 className="text-3xl font-bold text-white tracking-tight mb-2">
                FEMA ICS<span className="text-red-400"> Sovereignty Chain</span>
              </h1>
              <p className="text-white/55 max-w-xl leading-relaxed text-sm">
                Every command appointment, operational period, resource assignment, SitRep, multi-agency handoff,
                damage assessment, public alert, and continuity activation — cryptographically receipted and chain-sealed.
                ICS without paper. Emergency management with proof.
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <div className="text-xs text-white/30 font-mono">10 GP Receipts · NIMS 2017</div>
              <div className="flex flex-wrap gap-1.5 justify-end">
                {["FEMA ICS", "NIMS", "EAS/WEA", "Stafford Act", "FCD-1"].map(t => (
                  <span key={t} className="text-xs px-2.5 py-1 rounded-full bg-white/[0.06] text-white/45 border border-white/[0.08]">{t}</span>
                ))}
              </div>
            </div>
          </div>

          {/* Pillar summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-8">
            {PILLARS.map(p => <PillarCard key={p} pillar={p} count={counts[p]} />)}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: inventions */}
        <div className="lg:col-span-2 space-y-5">
          {/* Filter */}
          <div className="flex flex-wrap gap-2">
            {(["All", ...PILLARS] as const).map(p => (
              <button key={p} onClick={() => setFilter(p)}
                className={`text-xs px-3.5 py-1.5 rounded-full font-medium transition-colors ${filter === p ? "bg-white/15 text-white" : "bg-white/[0.05] text-white/45 hover:bg-white/[0.08] hover:text-white/70"}`}
                style={filter === p && p !== "All" ? { backgroundColor: PILLAR_COLORS[p] + "33", color: PILLAR_COLORS[p] } : {}}>
                {p} {p !== "All" ? `(${counts[p as Pillar]})` : `(${INVENTIONS.length})`}
              </button>
            ))}
          </div>

          {/* Cards */}
          <div className="space-y-3">
            {filtered.map((inv, idx) => <InventionCard key={inv.code} inv={inv} idx={idx} />)}
          </div>
        </div>

        {/* Right: chain status + meta */}
        <div className="space-y-5">
          <ChainStatus />

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "GP Receipts", value: "10", icon: FileCheck2, color: "#ef4444" },
              { label: "ICS Forms Governed", value: "6", icon: ClipboardList, color: "#f97316" },
              { label: "Frameworks", value: "12+", icon: ShieldCheck, color: "#3b82f6" },
              { label: "Chain Depth", value: "∞", icon: Layers, color: "#a78bfa" },
            ].map(s => (
              <div key={s.label} className="rounded-xl p-3.5 border border-white/[0.08] bg-white/[0.02]">
                <s.icon className="w-4 h-4 mb-2" style={{ color: s.color }} />
                <div className="text-lg font-bold text-white">{s.value}</div>
                <div className="text-xs text-white/40">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Scale */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="text-xs font-semibold text-white/40 uppercase tracking-wide mb-3">Incident Scale</div>
            {[
              { type: "Type 5 — Local", desc: "Single ICS, < 6h, < 6 personnel", color: "#f97316" },
              { type: "Type 3 — Extended", desc: "Multi-day, 200–500 personnel", color: "#ef4444" },
              { type: "Type 1 — National", desc: "Unified Command, 500–1000+", color: "#dc2626" },
              { type: "ESF Activation", desc: "MAC Group, full federal response", color: "#991b1b" },
            ].map(s => (
              <div key={s.type} className="flex items-start gap-3 py-2.5 border-b border-white/[0.05] last:border-0">
                <div className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ backgroundColor: s.color }} />
                <div>
                  <div className="text-xs font-semibold text-white/80">{s.type}</div>
                  <div className="text-xs text-white/40">{s.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* NIMS mandate */}
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5">
            <div className="flex items-center gap-2 mb-2">
              <Globe className="w-4 h-4 text-red-400" />
              <span className="text-xs font-semibold text-red-400 uppercase tracking-wide">NIMS Mandate</span>
            </div>
            <p className="text-xs text-white/55 leading-relaxed">
              Presidential Policy Directive 8 (PPD-8) requires all federal, state, tribal, and local agencies
              receiving federal preparedness grants to implement NIMS. FAM-EMG makes NIMS compliance a
              cryptographic fact — not a self-attestation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
