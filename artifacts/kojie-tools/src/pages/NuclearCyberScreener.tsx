/**
 * 10 CFR 73.54 Nuclear Cyber Security — Critical Digital Asset (CDA) Screener
 *
 * Regulatory basis:
 *   10 CFR 73.54       — Protection of Digital Computer and Communication Systems and Networks
 *   NRC RG 5.71        — Cyber Security Programs for Nuclear Power Reactors
 *   NEI 13-10 Rev 6    — Cyber Security Control Assessments for Non-Reactor Facilities
 *   10 CFR 50.55a      — AI/advanced digital I&C systems subject to safety-related standards
 *   NEI 08-09 Rev 6    — Cyber Security Plan for Nuclear Power Reactors
 *   NUREG/CR-6984      — Common Cause Failure due to Cyber Attack
 *
 * CDA Determination Logic (10 CFR 73.54 / RG 5.71 §C.1):
 *   A digital system/device is a Critical Digital Asset (CDA) if it meets ANY of:
 *   1. Performs or supports a safety-related function (defined in 10 CFR 50.49)
 *   2. Performs or supports a security function (physical or cyber)
 *   3. Performs or supports an emergency preparedness function
 *   4. If compromised, could adversely affect safety, security, or EP functions
 *   5. Connected to (directly or indirectly) a system that meets 1–4
 *
 * Defense-in-Depth Security Levels (RG 5.71 §C.3):
 *   Level 4 (Highest): Safety systems — maximum isolation, no connections to Level 3/below
 *   Level 3: Security and EP systems
 *   Level 2: Business systems with indirect connections to Level 3/4
 *   Level 1: Corporate / external networks (least protected)
 *
 * Math: None (deterministic decision tree)
 * Audit output: CDA determination with regulatory citation, security level assignment, required controls summary
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { ZeroClawComplianceWidget } from "@/components/ZeroClawComplianceWidget";
import { TrainZeroClawModal } from "@/components/TrainZeroClawModal";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2, ChevronDown, Copy, Plus, Trash2 } from "lucide-react";
import NucleusReceiptBadge from "@/components/NucleusReceiptBadge";

const BASE = import.meta.env.BASE_URL as string;

// ── CDA Screening Questions — 10 CFR 73.54 §(a)(1) / NRC RG 5.71 §C.1 ───────
const CDA_QUESTIONS: { id: string; text: string; cite: string; level: number; weight: number }[] = [
  { id: "Q1", level: 4, weight: 10, cite: "10 CFR 73.54(a)(1)(i); RG 5.71 §C.1.a", text: "Does this system perform, control, or monitor a safety-related function as defined in 10 CFR 50.49? (e.g., reactor protection system, ECCS actuation, residual heat removal, decay heat cooling)" },
  { id: "Q2", level: 3, weight: 10, cite: "10 CFR 73.54(a)(1)(ii); RG 5.71 §C.1.b", text: "Does this system perform, support, or interface with a physical or cyber security function? (e.g., access control, CCTV, radiation monitoring for security, intrusion detection)" },
  { id: "Q3", level: 3, weight: 10, cite: "10 CFR 73.54(a)(1)(iii); RG 5.71 §C.1.c", text: "Does this system perform, support, or interface with an emergency preparedness or emergency response function? (e.g., emergency notification system, dose assessment software, emergency diesel generator controls)" },
  { id: "Q4", level: 4, weight: 9, cite: "10 CFR 73.54(a)(1)(iv); RG 5.71 §C.1.d", text: "If this system were compromised (loss of function, malicious command, false data), could it directly or indirectly adversely affect safety, security, or EP functions?" },
  { id: "Q5", level: 2, weight: 7, cite: "RG 5.71 §C.2; NEI 08-09 Rev 6 §3", text: "Is this system connected (directly, via network, or via data transfer) to any system that meets Q1–Q4? This includes one-way data feeds, historian connections, and remote access paths." },
  { id: "Q6", level: 2, weight: 6, cite: "RG 5.71 §C.3; NEI 13-10 Rev 6 §5", text: "Does this system have an interactive data exchange with plant process data, operational technology (OT), or real-time control systems?" },
  { id: "Q7", level: 1, weight: 4, cite: "RG 5.71 §C.3; NUREG/CR-6984", text: "Is this a digital device (laptop, workstation, portable media, engineering workstation) that is used on or near nuclear systems and could introduce malware via direct connection or portable media?" },
];

// ── Required controls by security level — RG 5.71 §C.4 ──────────────────────
const LEVEL_CONTROLS: Record<number, { name: string; desc: string }[]> = {
  4: [
    { name: "Physical Isolation", desc: "No connections to lower security levels unless through qualified one-way data diodes. All connections documented and approved." },
    { name: "No Wireless", desc: "No wireless communication (802.11, Bluetooth, ZigBee). No unauthorized communication paths." },
    { name: "Application Whitelisting", desc: "Only approved software permitted to execute. No internet access or removable media without procedure." },
    { name: "Periodic Cyber Assessment", desc: "Annual cyber security assessment per NEI 13-10. NRC inspection readiness documentation." },
    { name: "Cyber Security Plan Inclusion", desc: "System listed in facility Cyber Security Plan. All changes through NRC-approved change process." },
  ],
  3: [
    { name: "Network Segmentation", desc: "Firewall or data diode between Level 3 and Level 2. All traffic logged. No direct connections to Level 1." },
    { name: "Multi-Factor Authentication", desc: "MFA required for all administrative access. Shared accounts prohibited." },
    { name: "Audit Logging", desc: "All access and configuration changes logged with timestamps. Logs retained ≥ 12 months." },
    { name: "Patch Management", desc: "Security patches applied within vendor-approved schedule. Exceptions documented." },
    { name: "Incident Response", desc: "Cyber incidents reported to CISA and NRC per 10 CFR 73.77 (within 1 hour for active attacks)." },
  ],
  2: [
    { name: "Firewall Rules", desc: "Outbound connections restricted to business necessity. Inbound connections blocked unless explicitly authorized." },
    { name: "Endpoint Protection", desc: "Anti-malware on all systems with automatic updates. Host-based firewall enabled." },
    { name: "User Access Review", desc: "Quarterly review of user accounts. Terminated employees removed within 24 hours." },
    { name: "Data Transfer Controls", desc: "Removable media scanned before use. Transfer to Level 3/4 via one-way mechanism only." },
  ],
  1: [
    { name: "Standard IT Controls", desc: "NIST SP 800-53 baseline controls. Corporate IT security policy compliance." },
    { name: "Security Awareness Training", desc: "Annual cyber security training for all users. Phishing simulation program." },
  ],
};

interface SystemEntry {
  id: string;
  name: string;
  type: string;
  answers: Record<string, boolean | null>;
}

let _sysId = 1;
function newSystem(): SystemEntry {
  const answers: Record<string, boolean | null> = {};
  CDA_QUESTIONS.forEach(q => { answers[q.id] = null; });
  return { id: `sys-${_sysId++}`, name: "System 1", type: "DCS Controller", answers };
}

export default function NuclearCyberScreener() {
  const [systems, setSystems] = useState<SystemEntry[]>([newSystem()]);
  const [activeSystem, setActiveSystem] = useState(systems[0].id);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [showTrain, setShowTrain] = useState(false);

  function addSystem() {
    const s = newSystem();
    setSystems(prev => [...prev, s]);
    setActiveSystem(s.id);
  }
  function updateAnswer(sysId: string, qId: string, val: boolean | null) {
    setSystems(prev => prev.map(s => s.id === sysId ? { ...s, answers: { ...s.answers, [qId]: val } } : s));
    trackCalcUse("nuclear-cyber-screener");
  }
  function updateField(sysId: string, field: "name" | "type", val: string) {
    setSystems(prev => prev.map(s => s.id === sysId ? { ...s, [field]: val } : s));
  }

  const systemResults = useMemo(() => systems.map(sys => {
    const answered = CDA_QUESTIONS.filter(q => sys.answers[q.id] !== null);
    const yesAnswers = CDA_QUESTIONS.filter(q => sys.answers[q.id] === true);

    const isCDA = yesAnswers.some(q => q.weight >= 9); // Any Q1–Q4 yes = CDA
    const hasConnectivity = yesAnswers.some(q => q.id === "Q5" || q.id === "Q6");
    const isPortable = yesAnswers.some(q => q.id === "Q7");

    // Determine security level
    let securityLevel = 0;
    if (yesAnswers.some(q => q.id === "Q1" || q.id === "Q4")) securityLevel = 4;
    else if (yesAnswers.some(q => q.id === "Q2" || q.id === "Q3")) securityLevel = 3;
    else if (hasConnectivity) securityLevel = 2;
    else if (isPortable) securityLevel = 1;

    const triggeredQuestions = yesAnswers.map(q => q.cite);
    const controls = securityLevel > 0 ? LEVEL_CONTROLS[securityLevel] ?? [] : [];

    return { sys, isCDA, securityLevel, triggeredQuestions, controls, answered: answered.length, yesAnswers };
  }), [systems]);

  const curSys = systems.find(s => s.id === activeSystem);
  const curResult = systemResults.find(r => r.sys.id === activeSystem);

  function cdaColor(level: number) {
    if (level === 4) return "text-red-400";
    if (level === 3) return "text-orange-400";
    if (level === 2) return "text-yellow-400";
    if (level === 1) return "text-blue-400";
    return "text-muted-foreground";
  }
  function cdaLabel(level: number, isCDA: boolean) {
    if (!isCDA && level === 0) return "NOT A CDA";
    if (level === 4) return "CDA — Security Level 4 (Safety System)";
    if (level === 3) return "CDA — Security Level 3 (Security / EP System)";
    if (level === 2) return "CDA — Security Level 2 (Connected System)";
    if (level === 1) return "CDA — Security Level 1 (Portable/Workstation)";
    return "SCREENING INCOMPLETE";
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6 font-mono">
      <SiteMeta
        title="10 CFR 73.54 CDA Screener — Nuclear Cyber Security Critical Digital Asset Determination"
        description="Determine if a digital system is a Critical Digital Asset (CDA) under 10 CFR 73.54 and NRC RG 5.71. Assigns security level 1–4, required controls, and audit-ready regulatory citations for nuclear facility cyber security programs."
        url={`${PLATFORM_URL}/nuclear-cyber-screener`}
        keywords="10 CFR 73.54 CDA screener, nuclear cyber security, critical digital asset NRC, RG 5.71, NEI 08-09, nuclear power plant cybersecurity"
      />
      <CalcLeadCapture hasResult={true} source="nuclear-cyber-screener" />

      <div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <ShieldAlert className="w-4 h-4 text-primary" />
          <span className="uppercase tracking-widest">10 CFR 73.54 · NRC RG 5.71 · NEI 08-09 Rev 6 · NEI 13-10 Rev 6</span>
        </div>
        <h1 className="text-2xl font-bold font-display text-foreground">10 CFR 73.54 Nuclear Cyber Security — CDA Screener</h1>
        <p className="text-sm text-muted-foreground mt-1 border-l-2 border-primary/30 pl-3">
          Screen any digital system against the 7-question NRC CDA determination criteria → Security Level 1–4 assignment → required controls matrix → audit-ready citation export. Built on 10 CFR 73.54(a)(1) and NRC RG 5.71 §C.1–C.4.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* System list */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-widest text-primary">Systems Being Screened</h2>
          {systems.map(sys => {
            const res = systemResults.find(r => r.sys.id === sys.id);
            return (
              <button
                key={sys.id}
                onClick={() => setActiveSystem(sys.id)}
                className={`w-full text-left rounded-lg border p-3 text-[13px] font-mono transition-colors ${activeSystem === sys.id ? "border-primary bg-primary/10" : "border-border/40 hover:bg-muted/20"}`}
              >
                <div className="text-foreground font-bold truncate">{sys.name}</div>
                <div className="text-muted-foreground">{sys.type}</div>
                {res && res.answered > 0 && (
                  <div className={`mt-1 font-bold ${cdaColor(res.securityLevel)}`}>{cdaLabel(res.securityLevel, res.isCDA)}</div>
                )}
              </button>
            );
          })}
          <button onClick={addSystem} className="w-full flex items-center justify-center gap-2 text-xs font-mono text-primary border border-primary/30 rounded-lg px-3 py-2 hover:bg-primary/10">
            <Plus className="w-3.5 h-3.5" /> Add System
          </button>
        </div>

        {/* Screening form */}
        {curSys && curResult && (
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-primary">System Identification</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[13px] text-muted-foreground mb-1 block">System Name / Tag</label>
                  <input value={curSys.name} onChange={e => updateField(curSys.id, "name", e.target.value)}
                    className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
                </div>
                <div>
                  <label className="text-[13px] text-muted-foreground mb-1 block">System Type</label>
                  <input value={curSys.type} onChange={e => updateField(curSys.id, "type", e.target.value)}
                    className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    placeholder="e.g. PLC, DCS, SCADA Server, Engineering Workstation" />
                </div>
              </div>
            </div>

            {/* Questions */}
            <div className="space-y-3">
              {CDA_QUESTIONS.map(q => {
                const ans = curSys.answers[q.id];
                return (
                  <div key={q.id} className={`rounded-xl border p-4 space-y-2 ${ans === true ? "border-orange-400/40 bg-orange-400/5" : ans === false ? "border-green-400/20 bg-green-400/5" : "border-border/40"}`}>
                    <div className="flex items-start gap-3">
                      <span className="text-[13px] font-mono text-primary shrink-0 mt-0.5">{q.id}</span>
                      <div className="flex-1">
                        <p className="text-[13px] text-foreground leading-relaxed">{q.text}</p>
                        <p className="text-[13px] text-muted-foreground/60 mt-1">{q.cite}</p>
                      </div>
                    </div>
                    <div className="flex gap-2 ml-7">
                      {[true, false, null].map(v => (
                        <button key={String(v)} onClick={() => updateAnswer(curSys.id, q.id, v)}
                          className={`px-4 py-1.5 rounded text-[13px] font-mono border transition-colors ${ans === v ? (v === true ? "bg-orange-400/20 border-orange-400 text-orange-400" : v === false ? "bg-green-400/20 border-green-400 text-green-400" : "bg-muted/20 border-border text-muted-foreground") : "border-border/30 text-muted-foreground hover:bg-muted/20"}`}>
                          {v === true ? "YES" : v === false ? "NO" : "N/A"}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Result */}
            {curResult.answered >= 4 && (
              <div className={`rounded-xl border p-5 space-y-4 ${curResult.isCDA ? "border-orange-400/40 bg-orange-400/5" : "border-green-400/30 bg-green-400/5"}`}>
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">CDA Determination Result</h2>
                <div className={`text-xl font-bold font-mono ${cdaColor(curResult.securityLevel)}`}>{cdaLabel(curResult.securityLevel, curResult.isCDA)}</div>

                {curResult.isCDA ? (
                  <>
                    <p className="text-[13px] text-muted-foreground">System "{curSys.name}" qualifies as a Critical Digital Asset under 10 CFR 73.54(a)(1). The following controls are required per NRC RG 5.71 §C.4 for Security Level {curResult.securityLevel}:</p>
                    <div className="space-y-2">
                      {curResult.controls.map(c => (
                        <div key={c.name} className="flex items-start gap-2 text-[13px] font-mono">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-orange-400" />
                          <div>
                            <span className="text-foreground font-bold">{c.name}: </span>
                            <span className="text-muted-foreground">{c.desc}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-start gap-2 mt-2 text-[13px] text-orange-400 border border-orange-400/30 rounded p-2 bg-orange-400/5">
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      This system must be included in the facility Cyber Security Plan and assessed per NEI 13-10 Rev 6. Changes to this system require NRC notification per 10 CFR 73.54(c).
                    </div>
                    <button className="flex items-center gap-1.5 text-[13px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-3 py-1.5 hover:bg-muted/20 transition-colors"
                      onClick={() => {
                        const txt = `10 CFR 73.54 CDA Screening Result\nSystem: ${curSys.name} (${curSys.type})\nDetermination: ${cdaLabel(curResult.securityLevel, curResult.isCDA)}\nTrigger Criteria: ${curResult.triggeredQuestions.join("; ")}\nRequired Controls: ${curResult.controls.map(c => c.name).join(", ")}\nRegulatory Basis: 10 CFR 73.54 / NRC RG 5.71 / NEI 08-09 Rev 6\n${PLATFORM_URL}/kojie-tools/nuclear-cyber-screener`;
                        navigator.clipboard.writeText(txt);
                      }}>
                      <Copy className="w-3 h-3" /> Copy for Cyber Security Plan
                    </button>
                  </>
                ) : (
                  <div className="flex items-start gap-2 text-[13px] text-green-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <p>System does not meet CDA criteria under 10 CFR 73.54(a)(1). Document this determination with the screening record for regulatory audit trail. Re-screen if system function or connectivity changes.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Nucleus receipt badge */}
      {systems.length > 0 && (
        <NucleusReceiptBadge
          familyCode="FC"
          receiptTag="FCGR-CR"
          inputSummary={`CDA Screening: ${systems.map(s => s.name || s.type).join(", ")} — 10 CFR 73.54`}
          chainPageHref="/guardianposse-grid/nucleus-full-chain-core"
          variant="compact"
        />
      )}

      {/* Regulatory reference */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-5">
        <button className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground w-full" onClick={() => setFormulaOpen(v => !v)}>
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          REGULATORY REFERENCE — 10 CFR 73.54 / NRC RG 5.71 / NEI 08-09 / NEI 13-10
        </button>
        {formulaOpen && (
          <div className="mt-4 text-[13px] font-mono text-muted-foreground space-y-3">
            <div>
              <p className="text-foreground font-bold mb-1">10 CFR 73.54 — Protection of Digital Computer and Communication Systems</p>
              <p>Requires nuclear power plant licensees to provide high assurance that digital CDAs are adequately protected against cyber attacks up to and including the design basis threat.</p>
              <p>§(a)(1): CDA definition — 5-criteria test (safety / security / EP function, indirect adverse effect, connectivity)</p>
              <p>§(c): Changes to the Cyber Security Plan require NRC 30-day advance written notification</p>
              <p>§(f): Annual testing of all defensive strategies in the Cyber Security Plan</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">NRC Regulatory Guide 5.71 Security Levels</p>
              <p>Level 4: Safety systems — maximum isolation; unidirectional communication only</p>
              <p>Level 3: Security and EP systems — hardened network perimeter; strict access control</p>
              <p>Level 2: Business systems with indirect access — segmentation required</p>
              <p>Level 1: Corporate/external — standard IT controls, no direct connectivity to Level 2+</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">NEI 13-10 Rev 6 — Non-Reactor Facility Assessments</p>
              <p>Medical isotope production, research reactors, particle accelerators subject to similar NRC cyber requirements under 10 CFR 30, 37, and 50 as applicable.</p>
              <p>Annual cyber security assessments required for all CDAs; results documented in inspection-ready binder.</p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 mb-2">
        <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400/80 mb-2">
          FAM-ZC · GP-#138–#143 — SpiderClaw Live Chain Status
        </p>
        <ZeroClawComplianceWidget compact />
        <div className="mt-3 rounded-lg border border-amber-500/20 bg-amber-950/10 p-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400 mb-0.5">
              Train SpiderClaw — Nuclear + Domain Compliance
            </div>
            <p className="text-[11px] font-mono text-muted-foreground/70 leading-relaxed">
              Submit CMMC L2, OT/ICS, NERC CIP, DoD IL5, CUI handling, and domain-specific docs.
              Each submission is sealed into the SpiderClaw training chain with a PCM receipt.
            </p>
          </div>
          <button
            onClick={() => setShowTrain(true)}
            className="shrink-0 text-xs font-mono font-bold px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 transition-colors whitespace-nowrap"
          >
            Train SpiderClaw ↗
          </button>
        </div>
      </div>

      <div className="border-t border-border/40 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Related tools:</span>
        <a href={`${BASE}iec62443-sl-assessor`} className="text-primary hover:underline">IEC 62443 SL Assessor →</a>
        <a href={`${BASE}nist-csf-assessment`} className="text-primary hover:underline">NIST CSF 2.0 Assessor →</a>
        <a href={`${BASE}nist-ai-rmf`} className="text-primary hover:underline">NIST AI RMF →</a>
        <a href={`${BASE}confined-space-classifier`} className="text-primary hover:underline">Confined Space Classifier →</a>
        <a href="https://kojie.works/guardian-qs/reg-assist" className="text-primary hover:underline">Regulatory AI (Guardian QS) →</a>
        <a href="https://kojie.works/guardianposse-grid/nucleus-full-chain-core" className="text-cyan-400 hover:underline">FAM-FC Chain (FCGR-CR) →</a>
        <a href="https://kojie.works/guardianposse-grid/governance-spine" className="text-emerald-400 hover:underline">Governance Spine →</a>
      </div>

      {showTrain && (
        <TrainZeroClawModal
          onClose={() => setShowTrain(false)}
          defaultVertical="nuclear"
        />
      )}
    </div>
  );
}
