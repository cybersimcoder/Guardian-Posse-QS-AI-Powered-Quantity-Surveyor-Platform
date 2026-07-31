/**
 * FAM-WSM — Workstation Sovereign Mesh  (GP-#1533–#1542)
 *
 * The Pi mesh, reimagined for every terminal in a building.
 * One white-label hub. Unlimited nodes. OS-agnostic (Windows · macOS · Linux).
 * Every workstation gets a cryptographic role receipt. Every data flow is chained.
 *
 * Hospital (100+ terminals) → SMB (receptionist + floor) — same system, same chain.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Monitor, Server, Wifi, Shield, ShieldCheck, Lock, CheckCircle2,
  AlertTriangle, ChevronDown, ChevronUp, RefreshCw, BadgeCheck,
  Users, Building2, Activity, Database, Layers, Cpu, Network,
  FileCheck2, Zap, Download, Globe, Hash,
} from "lucide-react";

// ─── Invention registry ───────────────────────────────────────────────────────

const PILLARS = ["Hub Architecture", "Node Identity", "Data Sovereignty", "Intelligence"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Hub Architecture": "#3b82f6",
  "Node Identity":    "#a78bfa",
  "Data Sovereignty": "#34d399",
  "Intelligence":     "#f59e0b",
};

const INVENTIONS = [
  {
    code: "WSMHI-CR", gp: "#1533", pillar: "Hub Architecture" as Pillar, color: "#3b82f6",
    title: "Hub Image Bootstrap Receipt",
    desc: "The Guardian Posse white-label hub is a single installable image — .ISO, .OVA, .WIM, or .PKG — that transforms any Windows, macOS, or Linux machine into a sovereign mesh controller. The hub image includes the GP node registry, role policy engine, Nucleus chain engine, and the audit trail database. First-boot setup takes under five minutes: name your mesh, assign your first admin, and every node that joins inherits the chain.",
    contrast: "Enterprise software hubs require dedicated server hardware, complex licensing, and IT specialists to install. Small businesses cannot afford them.",
    claims: ["Hub image installs in < 5 minutes on commodity hardware (4GB RAM minimum)", "WSMHI-CR receipt seals the hub's software hash + install timestamp", "Hub image supports white-labeling: logo, colors, domain — chain integrity unchanged"],
    frameworks: ["NIST SP 800-46 — Remote access security", "HIPAA 45 CFR 164.312 — Technical safeguards", "SOC2 CC6.6 — Logical access security"],
  },
  {
    code: "WSMNR-CR", gp: "#1534", pillar: "Node Identity" as Pillar, color: "#a78bfa",
    title: "Node Role Registration Receipt",
    desc: "Every workstation that joins the mesh receives a WSMNR-CR receipt: a cryptographic role assignment that defines what data classes it can access, what operations it can perform, and what hours it is authorized to operate. Roles are business-specific — RECEPTION, BILLING, LAB_RESULTS, RADIOLOGY, MANAGER, WAREHOUSE, KIOSK — and are configured by the hub admin. A terminal cannot access anything until its role receipt is signed.",
    contrast: "Active Directory assigns permissions via group membership — text files that can be edited. No cryptographic proof of who had what access at what time.",
    claims: ["Role receipt includes hardware fingerprint + OS identity + assigned role + valid window", "WSMNR-CR signed by hub admin key — cannot be self-issued by node", "Role change generates a new receipt — old receipt is cryptographically invalidated"],
    frameworks: ["NIST SP 800-63B — Digital identity guidelines", "HIPAA minimum necessary rule", "CMMC AC.1.001 — Authorized access control"],
  },
  {
    code: "WSMDB-CR", gp: "#1535", pillar: "Data Sovereignty" as Pillar, color: "#34d399",
    title: "Data Boundary Enforcement Receipt",
    desc: "Role receipts are enforced at the data layer — not at the application layer. A RECEPTION terminal physically cannot retrieve lab results, not because a UI hides the button, but because the hub's data boundary engine rejects the query and generates a WSMDB-CR denial receipt. Every access attempt — successful or denied — is sealed. The boundary is cryptographic, not cosmetic.",
    contrast: "Application-layer access control: a developer can disable a UI check. A SQL injection bypasses it entirely. No receipt of what was denied.",
    claims: ["Data boundary enforced at query router — not UI, not application logic", "Denied access generates WSMDB-CR denial receipt (who, what, when, why)", "Boundary policy is hub-signed — nodes cannot modify their own data class permissions"],
    frameworks: ["HIPAA minimum necessary — role-based data access", "NIST SP 800-162 — Attribute-based access control", "CMMC AC.2.005 — Separation of duties"],
  },
  {
    code: "WSMDC-CR", gp: "#1536", pillar: "Data Sovereignty" as Pillar, color: "#34d399",
    title: "Data Chain Intelligence Receipt",
    desc: "All data flowing between hub and nodes is chained with Nucleus hashes — exactly as in the Pi mesh. A lab result arriving at a lab terminal carries a WSMDC-CR receipt: the data source (EHR system, local database, upstream API), the Nucleus hash of the payload, the receiving terminal's role receipt reference, and the delivery timestamp. The chain means data cannot be altered in transit without breaking the receipt.",
    contrast: "TLS encrypts data in transit but does not prove what arrived at the endpoint, when, or whether it was altered after decryption.",
    claims: ["Nucleus hash computed at origin, sealed into WSMDC-CR before transmission", "Receiving terminal verifies hash before presenting data to user", "Chain break (tampered payload) auto-quarantines data + alerts hub admin"],
    frameworks: ["HIPAA 164.312(e)(2)(ii) — Encryption and decryption", "NIST SP 800-111 — Storage encryption", "CMMC SC.3.177 — Protection of CUI at rest"],
  },
  {
    code: "WSMOF-CR", gp: "#1537", pillar: "Hub Architecture" as Pillar, color: "#3b82f6",
    title: "Offline Node Sovereignty Receipt",
    desc: "When a node loses hub connectivity — network outage, hub maintenance, remote location — it continues operating within its last-known role boundary. Actions performed offline are queued as WSMOF-CR offline receipts. When connectivity restores, the queue is replayed into the chain in timestamp order. No data is lost. No action is unrecorded. Identical pattern to the Pi mesh offline queue.",
    contrast: "Most enterprise systems either fully fail offline (no hub = no access) or fully ignore offline actions (no record of what happened disconnected).",
    claims: ["Offline queue: timestamped, signed by node key, sealed as WSMOF-CR", "Reconnect replay: chronological, duplicate-detection, chain-consistent", "Hub detects offline events that post-date an expected reconnect — raises alert"],
    frameworks: ["HIPAA continuity — access during system unavailability", "NIST SP 800-34 — Contingency planning", "CMMC CA.2.157 — Plan of action"],
  },
  {
    code: "WSMAU-CR", gp: "#1538", pillar: "Intelligence" as Pillar, color: "#f59e0b",
    title: "Sovereign Audit Trail Receipt",
    desc: "Every data access across every terminal — viewed, edited, printed, exported, denied — generates a WSMAU-CR receipt: terminal ID, role receipt reference, data class accessed, operation type, and outcome. The audit trail is the entire building's data access history, cryptographically sealed and query-able. For a hospital: HIPAA audit in one command. For a business: SOC2 evidence in one export. For a government site: CMMC access log proof without screenshots.",
    contrast: "HIPAA audit logs are text files in application databases — mutable, format-inconsistent, and require manual correlation across systems.",
    claims: ["Every access generates WSMAU-CR within 100ms — not batched, not sampled", "Audit query API: filter by terminal, role, data class, time window — O(log n)", "Audit trail is append-only — deletion of any receipt breaks the chain hash"],
    frameworks: ["HIPAA 45 CFR 164.312(b) — Audit controls", "SOC2 CC7.2 — System monitoring", "CMMC AU.2.041 — Audit record review"],
  },
  {
    code: "WSMWL-CR", gp: "#1539", pillar: "Hub Architecture" as Pillar, color: "#3b82f6",
    title: "White-Label Image Integrity Receipt",
    desc: "The hub image can carry any enterprise brand — hospital name and logo, SMB colors and domain, government agency seal — without affecting the cryptographic chain. The WSMWL-CR receipt binds the white-label configuration (logo hash, color tokens, custom domain) to the GP chain root. Customers see their brand. Auditors see GP chain receipts. The two co-exist under a single Nucleus anchor.",
    contrast: "White-labeling traditionally means forking the software — the customer's version diverges from the secure base and stops receiving security updates.",
    claims: ["Brand config is a sealed layer on top of GP chain — zero code divergence", "WSMWL-CR includes logo hash + theme tokens + domain — provably unmodified base", "Security updates to GP base apply automatically — white-label is configuration, not a fork"],
    frameworks: ["SOC2 CC8.1 — Change management", "NIST SP 800-128 — Configuration management", "ISO 27001 A.14.2 — Security in development"],
  },
  {
    code: "WSMAI-CR", gp: "#1540", pillar: "Intelligence" as Pillar, color: "#f59e0b",
    title: "Adaptive Intelligence Receipt",
    desc: "The hub AI monitors access patterns across all terminals and generates WSMAI-CR receipts when anomalies are detected: a BILLING terminal accessing records at 3 AM, a RECEPTION terminal querying 400 records in 5 minutes, a LAB terminal exporting data to an external drive. The intelligence layer distinguishes routine access from exfiltration, insider threat, and compromised credentials — with a cryptographic receipt for every signal.",
    contrast: "SIEM systems flag anomalies based on rules. Rules are reactive and static. No cryptographic receipt of the anomaly signal — only a log entry.",
    claims: ["Baseline built per terminal per role per hour-of-day within 7 days of deployment", "WSMAI-CR includes: anomaly score, triggering pattern, peer comparison, recommended action", "Anomaly receipt triggers hub alert + optional terminal lockout pending admin review"],
    frameworks: ["NIST SP 800-137 — Continuous monitoring", "HIPAA 164.308(a)(5)(ii)(C) — Log-in monitoring", "CMMC AU.3.045 — Review and update logged events"],
  },
  {
    code: "WSMZT-CR", gp: "#1541", pillar: "Node Identity" as Pillar, color: "#a78bfa",
    title: "Zero-Trust Node Handshake Receipt",
    desc: "No terminal receives data based on network location. Every node must prove its identity — hardware fingerprint, OS hash, role receipt signature, and a time-bounded session token — before the hub releases any data. The WSMZT-CR handshake receipt is generated at session start and must be renewed every configurable interval. A node that moves to a different network segment still authenticates the same way. Network trust is irrelevant.",
    contrast: "Traditional VPN-based access: once inside the network perimeter, lateral movement is trivial. Compromised terminal = compromised building.",
    claims: ["Handshake: hardware fingerprint + OS hash + role receipt + time-bound token", "Session token renewal: configurable 15–480 minutes; shorter for high-sensitivity roles", "WSMZT-CR is per-session — a terminal cannot reuse a previous session across reboots"],
    frameworks: ["NIST SP 800-207 — Zero Trust Architecture", "CISA Zero Trust Maturity Model", "CMMC IA.3.083 — Multifactor authentication"],
  },
  {
    code: "WSMSD-CR", gp: "#1542", pillar: "Hub Architecture" as Pillar, color: "#94a3b8",
    title: "Workstation Sovereign Mesh Suite Definition Receipt",
    desc: "The FAM-WSM suite definition receipt binds all nine inventions into a single cryptographic commitment: hub image, node roles, data boundaries, chain intelligence, offline sovereignty, audit trail, white-label integrity, adaptive intelligence, and zero-trust handshake. An enterprise claiming FAM-WSM compliance must produce this receipt — proving every layer of the mesh is active, not just the UI. Renewable annually or on material topology change (new hub, new role class, new OS).",
    contrast: "Enterprise security certifications describe architectures that partially exist. No cryptographic proof that all controls are simultaneously deployed.",
    claims: ["Suite hash = SHA-256 over WSMHI+WSMNR+WSMDB+WSMDC+WSMOF+WSMAU+WSMWL+WSMAI+WSMZT chain", "Anchored to PCM^RTOS block + hub admin co-signature", "Annual renewal required or on: new hub image, new role class, OS upgrade, network topology change"],
    frameworks: ["HIPAA Security Rule full compliance", "SOC2 Type II readiness", "CMMC Level 2 — 72 practices covered by FAM-WSM"],
  },
];

// ─── Node roles for the architecture diagram ──────────────────────────────────

type NodeRole = {
  role: string; label: string; color: string; icon: React.ElementType;
  scenario: "hospital" | "smb" | "both";
};

const NODE_ROLES: NodeRole[] = [
  { role: "RECEPTION",    label: "Reception",       color: "#3b82f6", icon: Users,        scenario: "both" },
  { role: "BILLING",      label: "Billing",         color: "#a78bfa", icon: FileCheck2,   scenario: "both" },
  { role: "LAB_RESULTS",  label: "Lab Results",     color: "#34d399", icon: Activity,     scenario: "hospital" },
  { role: "RADIOLOGY",    label: "Radiology",       color: "#f59e0b", icon: Cpu,          scenario: "hospital" },
  { role: "PHARMACY",     label: "Pharmacy",        color: "#ec4899", icon: Database,     scenario: "hospital" },
  { role: "NURSING",      label: "Nurse Station",   color: "#06b6d4", icon: ShieldCheck,  scenario: "hospital" },
  { role: "MANAGER",      label: "Manager",         color: "#f97316", icon: Shield,       scenario: "both" },
  { role: "WAREHOUSE",    label: "Warehouse",       color: "#84cc16", icon: Layers,       scenario: "smb" },
  { role: "KIOSK",        label: "Patient Kiosk",   color: "#6366f1", icon: Monitor,      scenario: "hospital" },
  { role: "ADMIN",        label: "IT Admin",        color: "#ef4444", icon: Lock,         scenario: "both" },
];

// ─── Live node registration feed ─────────────────────────────────────────────

type NodeEvent = {
  id: string; terminal: string; role: string; event: string;
  receipt: string; status: "REGISTERED" | "DATA" | "DENIED" | "ALERT"; ts: string;
};

const SEED_EVENTS: NodeEvent[] = [
  { id: "n1", terminal: "TERMINAL-004", role: "RECEPTION",   event: "Session handshake",              receipt: "WSMZT-a3f9c1", status: "REGISTERED", ts: "08:01:12" },
  { id: "n2", terminal: "TERMINAL-022", role: "LAB_RESULTS", event: "CBC result delivered",            receipt: "WSMDC-b72e44", status: "DATA",       ts: "08:01:34" },
  { id: "n3", terminal: "TERMINAL-011", role: "BILLING",     event: "Insurance query — authorized",   receipt: "WSMAU-d01c7a", status: "DATA",       ts: "08:01:55" },
  { id: "n4", terminal: "TERMINAL-004", role: "RECEPTION",   event: "Lab result query — denied",      receipt: "WSMDB-e9a23f", status: "DENIED",     ts: "08:02:08" },
  { id: "n5", terminal: "TERMINAL-077", role: "RADIOLOGY",   event: "DICOM image chain sealed",       receipt: "WSMDC-f3b811", status: "DATA",       ts: "08:02:41" },
];

const EVENT_TEMPLATES = [
  { role: "RECEPTION",   event: "Patient check-in",          status: "DATA" as const },
  { role: "LAB_RESULTS", event: "Lab panel delivered",       status: "DATA" as const },
  { role: "BILLING",     event: "Claim submission",          status: "DATA" as const },
  { role: "PHARMACY",    event: "Prescription fill sealed",  status: "DATA" as const },
  { role: "NURSING",     event: "Vitals chain anchored",     status: "DATA" as const },
  { role: "RADIOLOGY",   event: "DICOM image receipt",       status: "DATA" as const },
  { role: "RECEPTION",   event: "Billing access — denied",   status: "DENIED" as const },
  { role: "BILLING",     event: "Patient record — denied",   status: "DENIED" as const },
  { role: "MANAGER",     event: "Anomaly pattern detected",  status: "ALERT" as const },
];

function NodeFeed() {
  const [events, setEvents] = useState<NodeEvent[]>(SEED_EVENTS);
  const [live, setLive] = useState(true);

  useEffect(() => {
    if (!live) return;
    const interval = setInterval(() => {
      const tmpl = EVENT_TEMPLATES[Math.floor(Math.random() * EVENT_TEMPLATES.length)];
      const termNum = String(Math.floor(Math.random() * 100) + 1).padStart(3, "0");
      const ev: NodeEvent = {
        id: `n${Date.now()}`,
        terminal: `TERMINAL-${termNum}`,
        role: tmpl.role,
        event: tmpl.event,
        receipt: `WSM${tmpl.status === "DATA" ? "DC" : tmpl.status === "DENIED" ? "DB" : "AI"}-${Math.random().toString(16).slice(2, 8)}`,
        status: tmpl.status,
        ts: new Date().toTimeString().slice(0, 8),
      };
      setEvents(prev => [ev, ...prev].slice(0, 10));
    }, 1800);
    return () => clearInterval(interval);
  }, [live]);

  const STATUS_COLOR = {
    REGISTERED: "text-blue-400",
    DATA:       "text-emerald-400",
    DENIED:     "text-red-400",
    ALERT:      "text-amber-400",
  };

  return (
    <div className="bg-zinc-900/60 border border-zinc-700/50 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-blue-400" />
          <span className="text-sm font-semibold text-white">Sovereign Mesh — Live Node Feed</span>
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
              <span className="text-xs text-blue-300 font-mono w-24 shrink-0 truncate">{e.terminal}</span>
              <span className="text-[10px] text-zinc-400 w-20 shrink-0 truncate">[{e.role}]</span>
              <span className="text-xs text-zinc-300 flex-1 truncate">{e.event}</span>
              <span className="text-[10px] text-zinc-500 font-mono hidden lg:block">{e.receipt}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <p className="text-[10px] text-zinc-500 mt-2">
        Every access — authorized or denied — generates a cryptographic receipt. HIPAA audit in one query.
      </p>
    </div>
  );
}

// ─── Architecture diagram ─────────────────────────────────────────────────────

function ArchDiagram({ scenario }: { scenario: "hospital" | "smb" }) {
  const roles = NODE_ROLES.filter(r => r.scenario === scenario || r.scenario === "both");

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4">
      <div className="flex flex-col items-center gap-4">
        {/* Hub */}
        <div className="flex items-center gap-3 bg-blue-500/10 border border-blue-500/30 rounded-xl px-5 py-3">
          <Server className="w-6 h-6 text-blue-400" />
          <div>
            <p className="text-xs font-bold text-blue-300">GP Sovereign Hub</p>
            <p className="text-[10px] text-zinc-400">White-label · Windows / macOS / Linux</p>
          </div>
          <div className="flex flex-col gap-0.5 ml-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          </div>
        </div>

        {/* Connector lines */}
        <div className="flex items-center gap-1 text-zinc-600">
          <div className="w-24 sm:w-48 h-px bg-zinc-700" />
          <Wifi className="w-3 h-3 text-zinc-500" />
          <div className="w-24 sm:w-48 h-px bg-zinc-700" />
        </div>

        {/* Nodes */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 w-full">
          {roles.map(r => {
            const Icon = r.icon;
            return (
              <motion.div
                key={r.role}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 border text-left"
                style={{ borderColor: r.color + "30", backgroundColor: r.color + "08" }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: r.color }} />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold truncate" style={{ color: r.color }}>{r.label}</p>
                  <p className="text-[9px] text-zinc-500 font-mono truncate">{r.role}</p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
      <p className="text-[10px] text-zinc-500 text-center mt-3">
        {scenario === "hospital"
          ? "Hospital deployment — 100+ terminals, 9 role classes, HIPAA audit trail per node"
          : "SMB deployment — 4–20 terminals, 4 role classes, SOC2-ready from day one"}
      </p>
    </div>
  );
}

// ─── Scale stats ──────────────────────────────────────────────────────────────

const SCALE_STATS = [
  { label: "Min deployment",   value: "2 nodes",   color: "#3b82f6", note: "Hub + 1 terminal" },
  { label: "SMB sweet spot",   value: "5–20",      color: "#a78bfa", note: "Receptionist + floor" },
  { label: "Mid-market",       value: "20–200",    color: "#34d399", note: "Department-level roles" },
  { label: "Hospital / campus",value: "200–1000+", color: "#f59e0b", note: "Full clinical role set" },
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
                <p className="text-xs font-semibold text-amber-300 mb-1">Without this invention</p>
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
                        <Shield className="w-3 h-3 text-blue-400 mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="bg-zinc-800/50 rounded px-3 py-2 font-mono text-xs text-cyan-300 border border-zinc-700/50">
                Receipt: {inv.code} · FAM-WSM · GP-{inv.gp} · PCM^RTOS-anchored
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function WorkstationMesh() {
  const [activePillar, setActivePillar] = useState<Pillar | "ALL">("ALL");
  const [scenario, setScenario] = useState<"hospital" | "smb">("hospital");

  const filtered = activePillar === "ALL"
    ? INVENTIONS
    : INVENTIONS.filter(i => i.pillar === activePillar);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
            FAM-WSM
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-zinc-800 text-zinc-400 border border-zinc-700">
            GP-#1533–#1542
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-blue-500/10 text-blue-300 border border-blue-500/30">
            10 Inventions
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
            Windows · macOS · Linux
          </span>
        </div>
        <h1 className="text-3xl font-bold text-foreground">
          Workstation<br />
          <span className="text-blue-400">Sovereign Mesh</span>
        </h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          The Pi mesh, reimagined for every terminal in a building. One white-label hub image.
          Unlimited OS-agnostic nodes. Cryptographic role receipts per workstation. Every data flow
          Nucleus-chained. From a 2-terminal SMB reception desk to a 1,000-node hospital campus — same system, same chain.
        </p>
      </div>

      {/* Scale */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {SCALE_STATS.map(s => (
          <div key={s.label} className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3 text-center">
            <div className="text-sm font-bold font-mono mb-0.5" style={{ color: s.color }}>{s.value}</div>
            <div className="text-[10px] font-semibold text-foreground/70 mb-0.5">{s.label}</div>
            <div className="text-[9px] text-zinc-500">{s.note}</div>
          </div>
        ))}
      </div>

      {/* Architecture diagram */}
      <div>
        <div className="flex gap-2 mb-3">
          {(["hospital", "smb"] as const).map(s => (
            <button
              key={s}
              onClick={() => setScenario(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                scenario === s
                  ? "border-blue-500/60 bg-blue-500/20 text-blue-200"
                  : "border-zinc-700/50 bg-zinc-800/40 text-zinc-400 hover:text-white"
              }`}
            >
              {s === "hospital" ? <Building2 className="w-3 h-3" /> : <Monitor className="w-3 h-3" />}
              {s === "hospital" ? "Hospital / Enterprise" : "Small Business"}
            </button>
          ))}
        </div>
        <ArchDiagram scenario={scenario} />
      </div>

      {/* Live feed */}
      <NodeFeed />

      {/* System image callout */}
      <div className="bg-gradient-to-r from-blue-500/5 to-violet-500/5 border border-blue-500/20 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center shrink-0">
            <Download className="w-5 h-5 text-blue-400" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-foreground mb-1">System Image — One Install to Rule the Mesh</h3>
            <p className="text-sm text-muted-foreground">
              Hub: <span className="text-blue-300 font-mono">.ISO</span> /
              <span className="text-blue-300 font-mono"> .OVA</span> /
              <span className="text-blue-300 font-mono"> .WIM</span> /
              <span className="text-blue-300 font-mono"> .PKG</span> — any OS, any hardware.
              Node: a 12MB installer that joins the mesh in under 60 seconds.
              White-label: your logo, your domain, your colors — GP chain underneath.
            </p>
          </div>
          <div className="flex flex-col gap-1 text-right shrink-0">
            <span className="text-[10px] text-zinc-400 font-mono">WSMHI-CR + WSMWL-CR</span>
            <span className="text-[10px] text-zinc-500">Hub integrity sealed at install</span>
          </div>
        </div>
      </div>

      {/* Pillar filter */}
      <div className="flex flex-wrap gap-2">
        {(["ALL", ...PILLARS] as const).map(p => (
          <button
            key={p}
            onClick={() => setActivePillar(p)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              activePillar === p && p === "ALL"
                ? "border-blue-500/60 bg-blue-500/20 text-blue-200"
                : activePillar === p
                ? "border-zinc-500/60 text-white"
                : "border-zinc-700/50 bg-zinc-800/40 text-zinc-400 hover:text-white"
            }`}
            style={activePillar === p && p !== "ALL" ? {
              borderColor: PILLAR_COLORS[p] + "60", color: PILLAR_COLORS[p],
              backgroundColor: PILLAR_COLORS[p] + "15",
            } : {}}
          >
            {p === "ALL" ? "All Inventions" : p}
          </button>
        ))}
      </div>

      {/* Invention cards */}
      <div className="space-y-3">
        {filtered.map(inv => <InventionCard key={inv.code} inv={inv} />)}
      </div>

      {/* Suite receipt */}
      <div className="bg-gradient-to-br from-blue-500/5 to-violet-500/5 border border-blue-500/20 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center shrink-0">
            <BadgeCheck className="w-5 h-5 text-blue-400" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-foreground mb-1">WSMSD-CR · Suite Definition Compliance Receipt</h3>
            <p className="text-sm text-muted-foreground mb-3">
              GP-#1542 · FAM-WSM complete chain · 10 inventions · HIPAA + SOC2 + CMMC L2 anchored
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                { label: "Hub Architecture", count: 4, color: "#3b82f6" },
                { label: "Node Identity",    count: 2, color: "#a78bfa" },
                { label: "Data Sovereignty", count: 2, color: "#34d399" },
                { label: "Intelligence",     count: 2, color: "#f59e0b" },
              ].map(s => (
                <div key={s.label} className="bg-zinc-900/40 rounded-lg p-2.5">
                  <div className="text-xl font-bold font-mono" style={{ color: s.color }}>{s.count}</div>
                  <div className="text-[10px] text-zinc-400">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
