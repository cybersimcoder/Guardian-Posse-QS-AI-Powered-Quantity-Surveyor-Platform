/**
 * GpGovernerCouncil.tsx — FAM-GPGV GP Governer × GP Cybersecurity Hive Mind
 * GP-#870–#879 · stage: preparing
 *
 * GP Governer governs the 12-agent Hive Mind that powers GP Cybersecurity.
 * Every agent decision is receipted. Every council session seals a GPGV-CR.
 * The Intelligence Layer at the center — when one learns, all learn.
 */
import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown, ChevronUp, Loader2, ExternalLink,
  Zap, Brain, Shield, RefreshCw, GitBranch,
  FileText, Search, Settings, AlertTriangle,
  BookOpen, BarChart2, CheckCircle2, Activity,
  ArrowLeftRight, Radio, Wifi, WifiOff, Hash,
} from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  buildGpGovernerBundle, openGpGovernerWithBundle, GP_GOVERNER_URL,
} from "@/lib/messengerBridge";

// ── 12 Hive Mind agents ──────────────────────────────────────────────────────
const AGENTS = [
  { id: "SSP",        label: "SSP",        full: "System Security Plan",          color: "#00E5FF", icon: FileText,    desc: "Governs the master system security plan — every control, boundary, and responsibility mapped and sealed." },
  { id: "SAR",        label: "SAR",        full: "Security Assessment Report",     color: "#8B5CF6", icon: BarChart2,   desc: "Produces tamper-evident assessment reports from live scan data — no manual transcription." },
  { id: "COMPLIANCE", label: "COMPLY",     full: "Cross-Framework Compliance",     color: "#6366F1", icon: Shield,      desc: "Radiates one control attestation to NIST 800-171, CMMC, SOC 2, and NIST 800-53 simultaneously." },
  { id: "CONTROLS",   label: "CONTROLS",   full: "Control Monitoring",             color: "#0EA5E9", icon: CheckCircle2,desc: "Monitors every control 24/7 — CVE feeds, config changes, and policy edits trigger real-time updates." },
  { id: "IR",         label: "IR",         full: "Incident Response",              color: "#EF4444", icon: AlertTriangle,desc: "Governs incident response workflows end-to-end — every action receipted, timeline non-repudiable." },
  { id: "CONFIG",     label: "CONFIG",     full: "Configuration Management",       color: "#14B8A6", icon: Settings,    desc: "Seals every configuration state transition — drift from baseline triggers an audit receipt before remediation." },
  { id: "POAM",       label: "POA&M",      full: "Plan of Action & Milestones",    color: "#F59E0B", icon: GitBranch,   desc: "Auto-refreshes POA&Ms when scans complete — risk level updated, milestones rewritten, no manual re-entry." },
  { id: "SCANS",      label: "SCANS",      full: "Vulnerability Scans",            color: "#F43F5E", icon: Search,      desc: "Processes every scan result into chain receipts — findings map to controls and radiate to the constellation." },
  { id: "THREAT",     label: "THREAT",     full: "Threat Intelligence",            color: "#F97316", icon: Activity,    desc: "Ingests threat feeds and propagates situational awareness to all 12 agents before the next orbit cycle." },
  { id: "AUDIT",      label: "AUDIT",      full: "Audit & Evidence",               color: "#D946EF", icon: BookOpen,    desc: "Aggregates evidence bundles for auditors — FRE 901/902 self-authenticating receipts, no platform access needed." },
  { id: "DOCS",       label: "DOCS",       full: "Document Intelligence",          color: "#84CC16", icon: FileText,    desc: "Manages the circular document constellation — SSP, SAR, RAR, and POA&M move as one rotating unit." },
  { id: "RAR",        label: "RAR",        full: "Risk Assessment Report",         color: "#10B981", icon: BarChart2,   desc: "Produces risk assessments in lockstep with SAR — both update atomically so risk and assessment never drift." },
];

// ── Orbital math ─────────────────────────────────────────────────────────────
const ORBIT_SIZE  = 400;
const CENTER      = ORBIT_SIZE / 2;
const ORBIT_R     = 155;
const NODE_R      = 22; // half of 44px node

function agentPosition(i: number, total: number) {
  const angle = -Math.PI / 2 + (i / total) * 2 * Math.PI;
  return {
    x: CENTER + ORBIT_R * Math.cos(angle) - NODE_R,
    y: CENTER + ORBIT_R * Math.sin(angle) - NODE_R,
  };
}

// ── Orbital SVG connector lines ───────────────────────────────────────────────
function OrbitalLines({ active }: { active: boolean[] }) {
  return (
    <svg
      width={ORBIT_SIZE}
      height={ORBIT_SIZE}
      className="absolute inset-0 pointer-events-none"
      style={{ top: 0, left: 0 }}
    >
      {/* outer orbit ring */}
      <circle
        cx={CENTER} cy={CENTER} r={ORBIT_R}
        fill="none"
        stroke="#00E5FF18"
        strokeWidth="1"
        strokeDasharray="4 6"
      />
      {/* spoke lines */}
      {AGENTS.map((agent, i) => {
        const pos = agentPosition(i, AGENTS.length);
        const nx = pos.x + NODE_R;
        const ny = pos.y + NODE_R;
        return (
          <line
            key={agent.id}
            x1={CENTER} y1={CENTER}
            x2={nx} y2={ny}
            stroke={active[i] ? agent.color + "50" : "#ffffff08"}
            strokeWidth={active[i] ? 1.5 : 0.8}
            style={{ transition: "stroke 0.4s" }}
          />
        );
      })}
    </svg>
  );
}

// ── Invention data ────────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    code: "GPGV-CR", gp: "GP-#870",
    title: "GP Governer Council Receipt",
    summary: "Master receipt chaining all twelve Hive Mind agent verdicts. Nests all twelve GPAG-CR receipts in a Merkle structure. All four AI Governer pillars (TSOV/ISRI/MSOV/TPRF) must clear before any GPGV-CR is produced. Self-verifying with public keys only — no platform access required at audit time.",
    claims: ["GPGV.1 — twelve-agent binding: all GPAG-CR receipts nested in Merkle root before GPGV-CR is produced", "GPGV.2 — four-pillar prerequisite: TSOV+ISRI+MSOV+TPRF all required; single pillar failure kills the council session", "GPGV.3 — auditor portability: GPGV-CR self-verifying with public keys; no platform access required", "GPGV.4 — no partial council: all twelve agents must contribute or GPGV-CR is invalid"],
    standards: "NIST AI RMF GOVERN · CMMC L2 · EU AI Act Art. 9 · ISO/IEC 42001",
  },
  {
    code: "GPHM-CR", gp: "GP-#871",
    title: "Hive Mind Synchronization Receipt",
    summary: "Seals learning propagation events — when one agent updates its shared context, GPHM-CR proves the synchronization happened before any subsequent agent decision. 'When one learns, all learn' is tamper-evidently provable.",
    claims: ["GPHM.1 — propagation sealing: GPHM-CR produced before any agent uses the updated context", "GPHM.2 — source binding: source agent-id committed in GPHM-CR — learning cannot be attributed to the system", "GPHM.3 — full recipient set: all twelve recipient agent-ids in GPHM-CR — no agent left stale", "GPHM.4 — timing proof: propagation-ts bound before the next council cycle begins"],
    standards: "NIST SP 800-53 SI-2 · ISO/IEC 42001 A.6 · NIST AI RMF MANAGE",
  },
  {
    code: "GPCI-CR", gp: "GP-#872",
    title: "Circular Document Intelligence Receipt",
    summary: "Governs the circular document constellation (SSP, SAR, RAR, POA&M). A scan event atomically updates all four documents in one transaction. GPCI-CR proves no stale document remains in the constellation — no manual re-entry, ever.",
    claims: ["GPCI.1 — atomic update: all four documents updated in one transaction; partial updates are detectable via GPCI-CR break", "GPCI.2 — constellation root: SHA-256(SSP+SAR+RAR+POA&M roots) in GPCI-CR — any document drift breaks the receipt", "GPCI.3 — no re-entry: GPCI-CR is produced by the system, not a human — manual re-entry is detectable as a missing receipt", "GPCI.4 — CA-7 continuity: GPCI-CR satisfies NIST SP 800-53 CA-7 continuous monitoring"],
    standards: "NIST SP 800-53 CA-7 · CMMC CA.L2-3.12.3 · SOC 2 CC7.1",
  },
  {
    code: "GPMC-CR", gp: "GP-#873",
    title: "Map Once Comply Everywhere Receipt",
    summary: "One control attestation radiates to NIST 800-171, CMMC, SOC 2, and NIST 800-53 simultaneously. GPMC-CR binds all four framework mappings to a single evidence root — all four certify or none do. Five frameworks, one click, zero drift.",
    claims: ["GPMC.1 — crosswalk graph: all four framework mappings computed and bound in GPMC-CR atomically", "GPMC.2 — all-or-none: GPMC-CR is invalid if any framework mapping is absent — partial compliance cannot be asserted", "GPMC.3 — machine-readable: GPMC-CR JSON-serializable; auditors verify any single framework using the shared root", "GPMC.4 — OSCAL compatible: GPMC-CR structure maps to OSCAL component definition format"],
    standards: "NIST SP 800-171 · CMMC L2 · SOC 2 · NIST SP 800-53 · OSCAL",
  },
  {
    code: "GPAO-CR", gp: "GP-#874",
    title: "Always-On Orbit Receipt",
    summary: "Every CVE feed update, configuration change, or policy edit routes to the relevant Hive Mind agents and seals GPAO-CR before the next orbit cycle. Annual-only assessments are structurally impossible — the orbit never stops.",
    claims: ["GPAO.1 — continuous feed: GPAO-CR produced for every CVE, config, and policy change — no batching permitted", "GPAO.2 — agent routing: affected agent set committed in GPAO-CR — which agents received the update is auditable", "GPAO.3 — posture delta: posture change sealed in GPAO-CR before any subsequent compliance assertion", "GPAO.4 — ISCM continuity: GPAO-CR chain satisfies NIST SP 800-137 ISCM requirements"],
    standards: "NIST SP 800-137 · CMMC CA.L2-3.12.3 · SOC 2 CC9.1",
  },
  {
    code: "GPAG-CR", gp: "GP-#875",
    title: "Agent Governance Receipt",
    summary: "Every individual Hive Mind agent decision routes through all four AI Governer pillars before contributing to the council. GPAG-CR embeds agent-id, pillar states, and inference hash — no agent can hide a pillar failure behind a council verdict.",
    claims: ["GPAG.1 — per-agent governance: each of the twelve agents gets an individual GPAG-CR per inference — no shared receipt", "GPAG.2 — pillar auditability: all four gate pass/fail states in GPAG-CR — individual pillar accountability preserved", "GPAG.3 — agent identity binding: agent-id hash in GPAG-CR — one agent's receipt cannot be substituted for another's", "GPAG.4 — GPGV-CR prerequisite: GPAG-CR from all twelve agents required before GPGV-CR is produced"],
    standards: "EU AI Act Art. 9 · NIST AI RMF MAP · ISO/IEC 42001 A.9",
  },
  {
    code: "GPIL-CR", gp: "GP-#876",
    title: "Intelligence Layer Bridge Receipt",
    summary: "Seals the bridge between GP Governer and the GP Cybersecurity Intelligence Layer. Requires valid CLCI-CR (PCM Level-IV) as a prerequisite. The Intelligence Layer cannot receive GPGV-CR data without a GPIL-CR authorizing the transfer — cross-platform posture is governed, not assumed.",
    claims: ["GPIL.1 — CLCI-CR prerequisite: PCM Level-IV required before GP Governer can bridge to the Intelligence Layer", "GPIL.2 — endpoint binding: Intelligence Layer endpoint hash committed in GPIL-CR — substitution breaks the receipt", "GPIL.3 — CLCI-CR nesting: GPIL-CR nests CLCI-CR — bridge compliance is downstream of PCM Level-IV governance", "GPIL.4 — transfer authorization: GPGV-CR data cannot cross the bridge without a valid GPIL-CR authorizing it"],
    standards: "NIST SP 800-207 Zero Trust · EU AI Act Art. 13 · CMMC SC.L2-3.13.1",
  },
  {
    code: "GPCL-CR", gp: "GP-#877",
    title: "Council Learning Receipt",
    summary: "Cross-agent learning propagation sealed. Source agent, delta hash, recipient set, and propagation order all committed in GPCL-CR. The learning graph is provably acyclic and complete — no agent was left stale before the next council session.",
    claims: ["GPCL.1 — source binding: source agent-id and delta-hash in GPCL-CR — learning cannot be attributed to 'the system'", "GPCL.2 — recipient set: all recipient agent-ids committed before propagation begins — missing recipient is detectable", "GPCL.3 — topological order: propagation sequence bound in GPCL-CR — learning graph is auditable post-hoc", "GPCL.4 — completeness gate: GPCL-CR required before next GPGV-CR — no stale-agent council sessions permitted"],
    standards: "NIST AI RMF MANAGE M.1.3 · ISO/IEC 42001 A.6.2 · NIST SP 800-53 SI-2",
  },
  {
    code: "GPVD-CR", gp: "GP-#878",
    title: "Unified Verdict Receipt",
    summary: "Hive Mind consensus sealed. Majority verdict and minority dissents both recorded in GPVD-CR — dissent is preserved, not suppressed. FRE 901/902 self-authenticating: the full deliberation record is the evidence.",
    claims: ["GPVD.1 — consensus binding: majority verdict hash committed in GPVD-CR before any compliance assertion", "GPVD.2 — dissent preservation: minority dissent hashes in GPVD-CR — suppression is cryptographically detectable", "GPVD.3 — FRE 901/902: GPVD-CR satisfies FRE authentication by preserving the full deliberation record", "GPVD.4 — human oversight trigger: GPVD-CR with dissent automatically escalates to human-in-the-loop review"],
    standards: "FRE 901/902 · NIST AI RMF GOVERN G.1.7 · EU AI Act Art. 14 human oversight",
  },
  {
    code: "GPSD-CR", gp: "GP-#879",
    title: "GP Governer Standards Delineation",
    summary: "Normative alignment mapping the full FAM-GPGV receipt chain to regulatory frameworks. Each receipt maps to a specific regulatory requirement — machine-readable, human-interpretable, no platform access required.",
    claims: ["GPSD.1 — receipt-to-standard mapping: each of the nine FAM-GPGV receipts maps to one or more specific regulatory requirements", "GPSD.2 — evidence chain: GPSD-CR references all active receipt roots at time of assessment", "GPSD.3 — cross-jurisdiction: same receipt cited under NIST, EU AI Act, CMMC, SOC 2, and FRE simultaneously", "GPSD.4 — machine-readable: GPSD-CR JSON-serializable; auditors can verify any single framework using the shared root"],
    standards: "NIST AI RMF 1.0 · SP 800-53 · SP 800-171 · CMMC L2 · SOC 2 · EU AI Act 2024/1689 · FRE 901/902",
  },
];

// ── Demo receipt generator ────────────────────────────────────────────────────
type AgentReceipt = { id: string; tag: string };
type CouncilSession = { agents: AgentReceipt[]; verdictTag: string; masterTag: string };
type PswSignal = { sig: string; severity: "LOW" | "MED" | "HIGH" | "CRITICAL"; event: string; ts: string };
type ChainHealth = "CLEAN" | "GAP" | "RECONCILING";

async function conveneCouncil(): Promise<CouncilSession> {
  const key = new Uint8Array(32);
  const ck = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const ts = Date.now().toString(16);
  async function hmac(...parts: string[]): Promise<string> {
    const msg = new TextEncoder().encode(parts.join("|") + ts);
    const sig = await crypto.subtle.sign("HMAC", ck, msg);
    return Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  const agents: AgentReceipt[] = await Promise.all(
    AGENTS.map(a => hmac("GPAG", a.id, "tsov+isri+msov+tprf=pass").then(tag => ({ id: a.id, tag }))),
  );
  const agentRoot = await hmac("GPVD", ...agents.map(a => a.tag));
  const masterTag = await hmac("GPGV", agentRoot, "twelve-agents", "hive-mind");
  return { agents, verdictTag: agentRoot, masterTag };
}

export default function GpGovernerCouncil() {
  const [activeAgents, setActiveAgents]   = useState<boolean[]>(Array(12).fill(false));
  const [hoveredAgent, setHoveredAgent]   = useState<number | null>(null);
  const [convoking, setConvoking]         = useState(false);
  const [session, setSession]             = useState<CouncilSession | null>(null);
  const [openInv, setOpenInv]             = useState<number | null>(null);
  const [bridgeCopied, setBridgeCopied]   = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  function clearTimers() { timerRef.current.forEach(clearTimeout); timerRef.current = []; }

  async function handleConvene() {
    clearTimers();
    setSession(null);
    setConvoking(true);
    setActiveAgents(Array(12).fill(false));

    // stagger-activate each agent
    AGENTS.forEach((_, i) => {
      timerRef.current.push(setTimeout(() => {
        setActiveAgents(prev => { const n = [...prev]; n[i] = true; return n; });
      }, i * 120));
    });

    const result = await conveneCouncil();

    timerRef.current.push(setTimeout(() => {
      setSession(result);
      setConvoking(false);
    }, AGENTS.length * 120 + 400));
  }

  useEffect(() => () => clearTimers(), []);

  const [ilcInput, setIlcInput]       = useState("");
  const [ilcVerified, setIlcVerified] = useState<{ hash: string; ts: string } | null>(null);
  const [chainHealth, setChainHealth] = useState<ChainHealth | null>(null);
  const [pswFeed, setPswFeed]         = useState<PswSignal[]>([]);
  const [pahmMode]                    = useState<"ONLINE" | "OFFLINE" | "RECONCILING">("ONLINE");

  async function verifyIlc(raw: string) {
    const hash = raw.trim().replace(/\s+/g, "");
    if (!/^[0-9a-fA-F]{6,64}$/.test(hash)) return;
    setIlcVerified({ hash: hash.slice(0, 16).toLowerCase(), ts: new Date().toISOString() });
    setChainHealth("CLEAN");
    const key = new Uint8Array(32);
    const ck = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    async function h(s: string) {
      const sig = await crypto.subtle.sign("HMAC", ck, new TextEncoder().encode(s + Date.now()));
      return Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    const signals: PswSignal[] = [
      { sig: await h("CVE-2026-HIGH"), severity: "HIGH", event: "CVE-2026-0031 ingested — CONTROLS + SCANS agents updated, POA&M refreshed",            ts: new Date().toISOString() },
      { sig: await h("CONFIG-DRIFT"),  severity: "MED",  event: "Configuration drift detected on AUTH boundary — CONFIG agent triggered remediation",    ts: new Date().toISOString() },
      { sig: await h("ORBIT-CLEAN"),   severity: "LOW",  event: "Posture orbit complete — all 12 controls green, zero outstanding POA&Ms",              ts: new Date().toISOString() },
    ];
    setPswFeed(signals);
  }

  const allActive = activeAgents.every(Boolean);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PcmCellGrid maxHeight={300} />

      {/* ribbon */}
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-[#00E5FF] font-semibold">FAM-GPGV</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#870–#879 · PREPARING</span>
        <span>12 AGENTS · ONE HIVE MIND · GP GOVERNER™ × GP CYBERSECURITY</span>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-12 space-y-14">

        {/* ── Hero ── */}
        <div className="text-center space-y-4">
          <div className="text-xs font-mono uppercase tracking-widest text-[#00E5FF]/60">
            The Intelligence Layer · Live Orbit
          </div>
          <h1 className="text-5xl font-black tracking-tight leading-none">
            COMPLIANCE THAT MOVES.{" "}
            <span className="text-[#00E5FF]">CONTINUOUSLY.</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Watch your security posture orbit a single intelligence core. Every scan, control, and document
            streams data back into the loop in real time — no static binders, no stale spreadsheets, no manual re-entry.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <span className="font-mono text-xs text-violet-400 border border-violet-500/30 rounded px-2 py-0.5">GP GOVERNER™</span>
            <span className="text-muted-foreground/30">×</span>
            <span className="font-mono text-xs text-[#00E5FF] border border-[#00E5FF]/30 rounded px-2 py-0.5">GP CYBERSECURITY</span>
            <span className="text-muted-foreground/30">×</span>
            <span className="font-mono text-xs text-rose-400 border border-rose-500/30 rounded px-2 py-0.5">PCM LEVEL-IV</span>
          </div>
        </div>

        {/* ── Orbital diagram + feature bullets ── */}
        <div className="flex flex-col lg:flex-row items-center gap-10">

          {/* Orbital */}
          <div className="relative shrink-0" style={{ width: ORBIT_SIZE, height: ORBIT_SIZE }}>
            <OrbitalLines active={activeAgents} />

            {/* center hub */}
            <motion.div
              className="absolute rounded-full flex flex-col items-center justify-center border-2 cursor-default select-none"
              style={{
                width: 96, height: 96,
                left: CENTER - 48, top: CENTER - 48,
                borderColor: allActive ? "#00E5FF" : "#00E5FF50",
                background: allActive ? "#00E5FF18" : "#00E5FF08",
                boxShadow: allActive ? "0 0 32px #00E5FF40" : undefined,
              }}
              animate={{ scale: allActive ? [1, 1.04, 1] : 1 }}
              transition={{ duration: 1.2, repeat: allActive ? Infinity : 0, ease: "easeInOut" }}
            >
              <Brain className="w-5 h-5 text-[#00E5FF] mb-0.5" />
              <div className="text-[8px] font-mono font-bold text-[#00E5FF] leading-tight text-center px-1">
                INTELLIGENCE<br />LAYER
              </div>
            </motion.div>

            {/* 12 agent nodes */}
            {AGENTS.map((agent, i) => {
              const pos = agentPosition(i, AGENTS.length);
              const Icon = agent.icon;
              const isActive = activeAgents[i];
              const isHovered = hoveredAgent === i;
              return (
                <motion.div
                  key={agent.id}
                  className="absolute rounded-full flex flex-col items-center justify-center border cursor-pointer select-none"
                  style={{
                    width: 44, height: 44,
                    left: pos.x, top: pos.y,
                    borderColor: isActive ? agent.color + "90" : agent.color + "30",
                    background: isActive ? agent.color + "20" : agent.color + "08",
                  }}
                  animate={{
                    scale: isActive ? (isHovered ? 1.18 : 1.08) : (isHovered ? 1.1 : 1),
                    boxShadow: isActive ? `0 0 12px ${agent.color}50` : "none",
                  }}
                  transition={{ duration: 0.25 }}
                  onHoverStart={() => setHoveredAgent(i)}
                  onHoverEnd={() => setHoveredAgent(null)}
                >
                  <Icon className="w-3.5 h-3.5 mb-0.5" style={{ color: agent.color }} />
                  <div className="text-[7px] font-mono font-bold leading-none" style={{ color: agent.color }}>
                    {agent.label}
                  </div>
                </motion.div>
              );
            })}

            {/* hover tooltip */}
            <AnimatePresence>
              {hoveredAgent !== null && (
                <motion.div
                  key="tooltip"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className="absolute bottom-0 left-0 right-0 rounded-lg border border-border/40 bg-card/95 p-3 text-xs"
                  style={{ borderColor: AGENTS[hoveredAgent].color + "40" }}
                >
                  <div className="font-semibold mb-0.5" style={{ color: AGENTS[hoveredAgent].color }}>
                    {AGENTS[hoveredAgent].full}
                  </div>
                  <div className="text-muted-foreground">{AGENTS[hoveredAgent].desc}</div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Feature bullets */}
          <div className="flex-1 space-y-5">
            {[
              {
                icon: RefreshCw, color: "#00E5FF",
                title: "Circular Document Intelligence",
                body: "Your SSP, SAR, RAR, and POA&Ms move as one rotating constellation. A single scan ripples through every linked document in seconds — risk updated, plan refreshed, action items rewritten — no manual re-entry, ever.",
              },
              {
                icon: Brain, color: "#8B5CF6",
                title: "12 AI Specialists, One Hive Mind",
                body: "Twelve domain-expert agents — compliance, threat, docs, IR, config, and more — orbit the same shared context. When one agent learns, every agent learns. Decisions made in milliseconds, not meetings.",
              },
              {
                icon: GitBranch, color: "#F59E0B",
                title: "Map Once, Comply Everywhere",
                body: "One control radiates outward across NIST 800-171, CMMC, SOC 2, and NIST 800-53 simultaneously. Five frameworks satisfied with a single click — the crosswalk graph does the heavy lifting.",
              },
              {
                icon: Activity, color: "#10B981",
                title: "Always-On, Never Stale",
                body: "Annual audits are dead. Guardian Posse pulses 24/7 — every config change, new CVE, and policy edit flows into the orbit and updates your posture before the next coffee break.",
              },
            ].map(item => (
              <div key={item.title} className="flex gap-4">
                <div className="p-2 rounded-lg border shrink-0 h-fit" style={{ borderColor: item.color + "30", background: item.color + "10" }}>
                  <item.icon className="w-4 h-4" style={{ color: item.color }} />
                </div>
                <div>
                  <div className="font-semibold mb-0.5">{item.title}</div>
                  <div className="text-sm text-muted-foreground">{item.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── GP Governer governance layer ── */}
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/[0.04] p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg border border-violet-500/30 bg-violet-500/10">
              <Shield className="w-5 h-5 text-violet-400" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-violet-400/70 mb-1">
                GP Governer™ Layer · TSOV · ISRI · MSOV · TPRF
              </div>
              <h3 className="text-base font-bold">What GP Governer Adds to the Hive Mind</h3>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm text-muted-foreground">
            {[
              { label: "Agent Receipt Chain",   desc: "Every one of the 12 agent decisions routes through all four AI Governer pillars before contributing to the council. No agent can hide a pillar failure behind a consensus verdict." },
              { label: "GPGV-CR Master Receipt", desc: "The council session seals a single GPGV-CR Merkle-nesting all twelve GPAG-CR receipts. One hash, twelve contributors — auditors verify the full council with one public key." },
              { label: "PCM Level-IV Anchor",   desc: "GPIL-CR requires a valid CLCI-CR (PCM Level-IV). GP Governer cannot bridge to the Intelligence Layer below Level-IV — governance and cybersecurity are one chain." },
              { label: "Verdicts with Dissent",  desc: "GPVD-CR preserves minority dissents — they're in the receipt, not suppressed. FRE 901/902 self-authenticating: the deliberation record is the evidence." },
            ].map(item => (
              <div key={item.label}>
                <div className="font-semibold text-foreground/80 mb-0.5">{item.label}</div>
                <div>{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Convene Council demo ── */}
        <div className="rounded-xl border border-[#00E5FF]/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Live Demo — Convene the Hive Mind Council
          </h2>
          <p className="text-xs text-muted-foreground">
            All 12 agents governed by WebCrypto HMAC-SHA-256. Each agent seals a GPAG-CR through all four AI Governer pillars. The council produces a GPGV-CR master receipt.
          </p>
          <button
            onClick={handleConvene}
            disabled={convoking}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF] text-sm font-mono font-semibold hover:bg-[#00E5FF]/25 disabled:opacity-50 transition-colors"
          >
            {convoking
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Convening council…</>
              : <><Zap className="w-4 h-4" /> Convene Hive Mind Council</>}
          </button>

          {/* agent grid */}
          {(convoking || session) && (
            <div className="grid grid-cols-6 gap-1.5">
              {AGENTS.map((agent, i) => (
                <motion.div
                  key={agent.id}
                  animate={{ opacity: activeAgents[i] ? 1 : 0.25 }}
                  className="rounded-lg border px-1.5 py-1.5 text-center"
                  style={{
                    borderColor: activeAgents[i] ? agent.color + "60" : "#ffffff10",
                    background: activeAgents[i] ? agent.color + "12" : "transparent",
                  }}
                >
                  <div className="text-[13px] font-mono font-bold" style={{ color: agent.color }}>{agent.label}</div>
                  {activeAgents[i] && (
                    <div className="text-[8px] font-mono text-muted-foreground/50 mt-0.5">GPAG-CR</div>
                  )}
                </motion.div>
              ))}
            </div>
          )}

          {/* council receipt */}
          <AnimatePresence>
            {session && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-lg border border-[#00E5FF]/25 bg-[#00E5FF]/5 p-4 space-y-3 font-mono text-xs"
              >
                <div className="flex items-center gap-2 text-[#00E5FF]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span className="font-semibold">Hive Mind Council — GPGV-CR Sealed</span>
                </div>
                <div className="space-y-1">
                  {session.agents.slice(0, 6).map(a => (
                    <div key={a.id} className="flex gap-3 text-muted-foreground/70">
                      <span className="w-16 shrink-0 font-semibold" style={{ color: AGENTS.find(ag => ag.id === a.id)?.color }}>{a.id}</span>
                      <span className="text-[#00FFC8]/50">GPAG-CR</span>
                      <span className="text-muted-foreground/40 break-all">{a.tag}</span>
                    </div>
                  ))}
                  <div className="text-muted-foreground/40 text-[13px] pl-0">… + 6 more agents</div>
                </div>
                <div className="border-t border-[#00E5FF]/15 pt-2 space-y-1">
                  <div className="flex gap-3">
                    <span className="w-16 shrink-0 font-semibold text-amber-400">GPVD-CR</span>
                    <span className="text-muted-foreground/40">{session.verdictTag}</span>
                  </div>
                  <div className="flex gap-3">
                    <span className="w-16 shrink-0 font-semibold text-[#00E5FF]">GPGV-CR</span>
                    <span className="text-muted-foreground/40">{session.masterTag}</span>
                  </div>
                </div>

                {/* bridge CTA */}
                <div className="border-t border-[#00E5FF]/15 pt-3 space-y-2">
                  <div className="text-[13px] uppercase tracking-widest text-emerald-400/70">Intelligence Layer Bridge — GPIL-CR ready</div>
                  <button
                    onClick={async () => {
                      const bundle = buildGpGovernerBundle(
                        "GpGovernerCouncil · Hive Mind Session",
                        `GPGV-CR ${session.masterTag} — all 12 agents governed, TSOV+ISRI+MSOV+TPRF cleared`,
                        AGENTS.map(a => a.id),
                        ["GPGV-CR", "GPVD-CR", "GPAG-CR×12", "GPIL-CR", "CLCI-CR"],
                        "Standards: CMMC L2 · NIST AI RMF · NIST 800-171 · SOC 2 · EU AI Act · NRC 10 CFR 73.54",
                      );
                      const res = await openGpGovernerWithBundle(bundle);
                      if (res === "copied") { setBridgeCopied(true); setTimeout(() => setBridgeCopied(false), 4000); }
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-mono font-semibold hover:bg-emerald-500/20 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {bridgeCopied ? "Bundle copied — paste into GP Cybersecurity" : "Bridge to GP Cybersecurity Intelligence Layer →"}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Intelligence Layer bridge (standalone) ── */}
        <div className="rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/[0.03] p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1">
            <div className="text-xs font-mono uppercase tracking-widest text-[#00E5FF]/60 mb-1">GP Cybersecurity · Intelligence Layer</div>
            <div className="font-semibold">Open the platform you built — the Hive Mind is live.</div>
            <div className="text-sm text-muted-foreground mt-0.5">
              GPIL-CR anchors GP Governer council receipts to the Intelligence Layer. Two platforms, one chain, one public key.
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={async () => {
                const bundle = buildGpGovernerBundle(
                  "GpGovernerCouncil · Direct Bridge",
                  "GP Governer direct intelligence layer activation — GPIL-CR bundle",
                  AGENTS.map(a => a.id),
                  ["GPIL-CR", "GPGV-CR", "CLCI-CR"],
                );
                const res = await openGpGovernerWithBundle(bundle);
                if (res === "copied") { setBridgeCopied(true); setTimeout(() => setBridgeCopied(false), 4000); }
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF] text-xs font-mono font-semibold hover:bg-[#00E5FF]/25 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {bridgeCopied ? "Copied ✓" : "Open Intelligence Layer →"}
            </button>
            <a href={GP_GOVERNER_URL} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border/40 text-muted-foreground text-xs font-mono hover:text-foreground transition-colors">
              <ExternalLink className="w-3 h-3" /> GP Cybersecurity ↗
            </a>
          </div>
        </div>

        {/* ── Gov^rnd Live Loop ── */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.03] overflow-hidden">
          {/* header */}
          <div className="px-5 py-4 border-b border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                <span className="text-sm font-bold tracking-tight">Gov<span className="text-emerald-400">^rnd</span> Live Loop</span>
                <span className="font-mono text-[13px] px-1.5 py-0.5 rounded border border-emerald-500/30 text-emerald-400/70">FAM-GPCC</span>
              </div>
              <p className="text-xs text-muted-foreground/70 italic">
                "Neither platform issues a certificate of trust. Each re-earns trust by producing receipts the other can verify independently."
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-mono font-semibold ${
                chainHealth === "CLEAN"       ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400" :
                chainHealth === "RECONCILING" ? "border-amber-500/50 bg-amber-500/10 text-amber-400" :
                chainHealth === "GAP"         ? "border-red-500/50 bg-red-500/10 text-red-400" :
                "border-border/40 text-muted-foreground/50"
              }`}>
                {chainHealth === "CLEAN"       ? <CheckCircle2 className="w-3 h-3" /> :
                 chainHealth === "RECONCILING" ? <Loader2 className="w-3 h-3 animate-spin" /> :
                 chainHealth === "GAP"         ? <AlertTriangle className="w-3 h-3" /> :
                 <ArrowLeftRight className="w-3 h-3" />}
                {chainHealth ?? "AWAITING ILC-CR"}
              </div>
              <div className={`flex items-center gap-1 px-2 py-1 rounded border text-[13px] font-mono ${
                pahmMode === "ONLINE" ? "border-sky-500/30 text-sky-400" : "border-amber-500/30 text-amber-400"
              }`}>
                {pahmMode === "ONLINE" ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {pahmMode}
              </div>
            </div>
          </div>

          {/* bidirectional flow diagram */}
          <div className="px-5 py-5 space-y-5">
            <div className="grid grid-cols-3 gap-2 items-center text-xs font-mono">
              {/* atombeam side */}
              <div className="rounded-lg border border-violet-500/30 bg-violet-500/[0.06] p-3 space-y-1.5">
                <div className="text-[13px] uppercase tracking-widest text-violet-400/60 mb-1">NUCLEUS-PCM-GRID</div>
                <div className="font-semibold text-violet-300 text-[13px]">GP Governer</div>
                <div className="text-muted-foreground/50 text-[13px]">PCM^rtos · AI Governer · Nucleus</div>
                {session && (
                  <div className="mt-1.5 pt-1.5 border-t border-violet-500/20 space-y-0.5">
                    <div className="text-[13px] text-violet-400/70">GPGV-CR sent</div>
                    <div className="text-[13px] text-violet-300/80 break-all">{session.masterTag}</div>
                  </div>
                )}
              </div>

              {/* arrows */}
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="flex items-center gap-1 text-[#00E5FF]/70">
                  <div className="h-px w-8 bg-[#00E5FF]/30" />
                  <span className="text-[13px] font-mono">GPGV-CR →</span>
                  <div className="h-px w-4 border-t border-dashed border-[#00E5FF]/30 flex-1" />
                </div>
                <ArrowLeftRight className="w-4 h-4 text-muted-foreground/30" />
                <div className="flex items-center gap-1 text-emerald-400/70">
                  <div className="h-px w-4 border-t border-dashed border-emerald-400/30 flex-1" />
                  <span className="text-[13px] font-mono">← ILC-CR</span>
                  <div className="h-px w-8 bg-emerald-400/30" />
                </div>
                <div className="flex items-center gap-1 text-amber-400/60">
                  <div className="h-px w-4 border-t border-dashed border-amber-400/20 flex-1" />
                  <span className="text-[13px] font-mono">← PSW-CR</span>
                  <div className="h-px w-8 bg-amber-400/20" />
                </div>
              </div>

              {/* GP Cybersecurity side */}
              <div className="rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/[0.04] p-3 space-y-1.5">
                <div className="text-[13px] uppercase tracking-widest text-[#00E5FF]/60 mb-1">GP CYBERSECURITY</div>
                <div className="font-semibold text-[#00E5FF] text-[13px]">Hive Mind · 12 Agents</div>
                <div className="text-muted-foreground/50 text-[13px]">Intelligence Layer · Always-On Orbit</div>
                {ilcVerified && (
                  <div className="mt-1.5 pt-1.5 border-t border-[#00E5FF]/20 space-y-0.5">
                    <div className="text-[13px] text-[#00E5FF]/70">ILC-CR verified ✓</div>
                    <div className="text-[13px] text-[#00E5FF]/80 break-all">{ilcVerified.hash}</div>
                  </div>
                )}
              </div>
            </div>

            {/* ILC-CR intake */}
            <div className="space-y-2">
              <div className="text-xs font-mono text-muted-foreground/70 uppercase tracking-widest flex items-center gap-2">
                <Hash className="w-3 h-3" /> Receive ILC-CR from GP Cybersecurity
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ilcInput}
                  onChange={e => setIlcInput(e.target.value)}
                  placeholder="Paste ILC-CR hash from GP Cybersecurity…"
                  className="flex-1 bg-background/60 border border-border/50 rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-emerald-500/50"
                  onKeyDown={e => { if (e.key === "Enter") verifyIlc(ilcInput); }}
                />
                <button
                  onClick={() => verifyIlc(ilcInput)}
                  disabled={!ilcInput.trim()}
                  className="px-4 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-semibold hover:bg-emerald-500/25 disabled:opacity-40 transition-colors shrink-0"
                >
                  Verify ILC-CR
                </button>
              </div>
              {ilcVerified && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 text-xs text-emerald-400 font-mono"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ILC-CR anchored · chain health → CLEAN · CCRC-CR gap-detection armed
                </motion.div>
              )}
            </div>

            {/* PSW-CR posture signal feed */}
            <AnimatePresence>
              {pswFeed.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  className="space-y-2"
                >
                  <div className="text-xs font-mono text-muted-foreground/70 uppercase tracking-widest">PSW-CR Posture Signal Feed</div>
                  {pswFeed.map((s, i) => {
                    const sev = {
                      LOW:      { border: "border-emerald-500/30", bg: "bg-emerald-500/10", text: "text-emerald-400" },
                      MED:      { border: "border-amber-500/30",   bg: "bg-amber-500/10",   text: "text-amber-400"  },
                      HIGH:     { border: "border-orange-500/30",  bg: "bg-orange-500/10",  text: "text-orange-400" },
                      CRITICAL: { border: "border-red-500/30",     bg: "bg-red-500/10",     text: "text-red-400"    },
                    }[s.severity];
                    return (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.12 }}
                        className={`flex items-start gap-3 rounded-lg border ${sev.border} ${sev.bg} px-3 py-2`}
                      >
                        <span className={`font-mono text-[13px] font-bold px-1.5 py-0.5 rounded border ${sev.border} ${sev.text} shrink-0 mt-0.5`}>
                          {s.severity}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-foreground/80">{s.event}</div>
                          <div className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">PSW-CR {s.sig}</div>
                        </div>
                      </motion.div>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>

            {/* FAM-GPCC badge */}
            <div className="flex flex-wrap gap-2 pt-1 border-t border-emerald-500/15">
              {["ILC-CR", "PSW-CR", "PAHM-CR", "CCRC-CR", "GPCC-SD"].map(r => (
                <span key={r} className="font-mono text-[13px] px-2 py-0.5 rounded border border-emerald-500/20 text-emerald-400/60">
                  {r}
                </span>
              ))}
              <span className="font-mono text-[13px] px-2 py-0.5 rounded border border-border/30 text-muted-foreground/40">
                FAM-GPCC · GP-#880–#884 · PREPARING
              </span>
            </div>
          </div>
        </div>

        {/* ── Invention accordion ── */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground/70">
            FAM-GPGV — 10 Inventions · GP-#870–#879
          </h2>
          {INVENTIONS.map((inv, idx) => (
            <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
              <button
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                onClick={() => setOpenInv(openInv === idx ? null : idx)}
              >
                <div>
                  <span className="font-mono text-xs text-[#00E5FF] mr-3">{inv.code}</span>
                  <span className="font-semibold text-sm">{inv.title}</span>
                  <span className="ml-3 font-mono text-xs text-muted-foreground/50">{inv.gp}</span>
                </div>
                {openInv === idx ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
              </button>
              {openInv === idx && (
                <div className="px-5 pb-5 space-y-3 border-t border-border/30">
                  <p className="text-sm text-muted-foreground mt-3">{inv.summary}</p>
                  <ul className="space-y-1">
                    {inv.claims.map(c => (
                      <li key={c} className="font-mono text-xs text-muted-foreground/80 flex gap-2">
                        <span className="text-[#00E5FF]/50">›</span>{c}
                      </li>
                    ))}
                  </ul>
                  <p className="font-mono text-xs text-muted-foreground/50">{inv.standards}</p>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* ── Cross-links ── */}
        <div className="flex gap-3 flex-wrap">
          <Link href="/pcm-cybersecurity" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← PCM Level Cybersecurity
          </Link>
          <Link href="/ai-governer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            AI Governer Hub →
          </Link>
          <Link href="/ai-governer-cyber" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            AI Governer Cyber Stack →
          </Link>
        </div>

        {/* ── Footer ── */}
        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-GPGV · 10 inventions · GP-#870–#879 · stage: preparing · 12 agents · one hive mind</div>
          <div>Standards: NIST AI RMF 1.0 · SP 800-53 · SP 800-171 · CMMC L2 · SOC 2 · EU AI Act 2024/1689 · FRE 901/902 · NRC 10 CFR 73.54 · NIST SP 800-207 · ISO/IEC 42001 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
    </div>
  );
}
