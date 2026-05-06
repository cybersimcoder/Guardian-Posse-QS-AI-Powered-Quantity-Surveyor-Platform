import { useState, useRef, useEffect } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  BookOpen,
  SendHorizonal,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Wrench,
  ChevronRight,
  RotateCcw,
  Sparkles,
  FileText,
  Zap,
  Clock,
  Layers,
  Copy,
  Check,
  MessageCircle,
  Construction,
} from "lucide-react";

const API_BASE = getApiBase();

interface Citation {
  citation: string;
  title: string;
  keyRequirement: string;
  platformCoverage: "covered" | "partial" | "gap";
  coverageNote: string;
}

interface RelatedTool {
  name: string;
  path: string;
  product: "kojie-tools" | "guardian-qs" | "autospec";
  relevance: string;
}

interface RegAnswer {
  summary: string;
  citations: Citation[];
  relatedTools: RelatedTool[];
  guidance: string;
  gaps: string[];
  _question?: string;
}

interface HistoryEntry {
  question: string;
  answer: RegAnswer;
  ts: number;
}

const QUICK_CHIPS: { label: string; q: string; category: string }[] = [
  // Nuclear / NRC
  { label: "10 CFR 20.1402", q: "What does 10 CFR 20.1402 require for unrestricted release, and how does the platform support compliance?", category: "NRC" },
  { label: "10 CFR 20.1201 Dose Limits", q: "What are the occupational dose limits under 10 CFR 20.1201 and how does ALARA apply?", category: "NRC" },
  { label: "NRC RG 1.86", q: "What are the NRC Regulatory Guide 1.86 residual radioactivity limits and how do they relate to MARSSIM FSS criteria?", category: "NRC" },
  { label: "NRC RG 8.8 ALARA", q: "What does NRC Regulatory Guide 8.8 require for ALARA implementation and how does the platform support it?", category: "NRC" },
  { label: "10 CFR 35.75 Patient Release", q: "What are the patient release criteria under 10 CFR 35.75 and what does the platform provide?", category: "NRC" },
  // MARSSIM
  { label: "MARSSIM WRS Test", q: "When is the Wilcoxon Rank Sum test required under MARSSIM and what are the statistical criteria?", category: "MARSSIM" },
  { label: "MARSSIM Sign Test", q: "When is the Sign Test used instead of the WRS test under MARSSIM, and what does the platform provide?", category: "MARSSIM" },
  { label: "EMC Hotspot Rule", q: "What is the Elevated Measurement Comparison rule in MARSSIM and when does it trigger a non-conformance?", category: "MARSSIM" },
  { label: "MARSSIM Class 1 Scan", q: "What are the 100% scan coverage requirements for Class 1 areas under MARSSIM?", category: "MARSSIM" },
  { label: "MARSSIM Reference Area", q: "What are the MARSSIM requirements for reference area selection and how does background comparison affect FSS results?", category: "MARSSIM" },
  // NUREG
  { label: "NUREG-1757 H-3 LSC", q: "What does NUREG-1757 require for tritium (H-3) measurement methods during decommissioning?", category: "NUREG" },
  { label: "NUREG-1757 Instrument Cal", q: "What are the calibration record requirements for survey instruments under NUREG-1757?", category: "NUREG" },
  { label: "NUREG/CR-5512 DCF Tables", q: "When should NUREG/CR-5512 be used instead of NUREG-1757 for dose conversion factor selection?", category: "NUREG" },
  // LLW & Transport
  { label: "10 CFR 61.55 LLW Class", q: "How does 10 CFR 61.55 classify low-level radioactive waste and what does the platform's LLW calculator provide?", category: "LLW" },
  { label: "DOT 49 CFR 172 RAM Labels", q: "What does 49 CFR 172 require for radioactive material shipping labels (White-I, Yellow-II, Yellow-III) and Transport Index?", category: "Transport" },
  { label: "DOT 49 CFR 173 A1/A2 Limits", q: "What are the DOT A1 and A2 activity limits for radioactive material packages and how are they used for Type A vs Type B packages?", category: "Transport" },
  // DOE / EPA / State
  { label: "DOE-STD-1098 Air Sampling", q: "What does DOE-STD-1098-2008 require for air sample field count reports and DAC-hour tracking?", category: "DOE" },
  { label: "ANSI N13.1 Air Sampling", q: "What does ANSI N13.1-2011 require for airborne radioactivity sampling at nuclear facilities?", category: "DOE" },
  { label: "40 CFR 61 Subpart H NESHAP", q: "What does 40 CFR Part 61 Subpart H require for airborne radionuclide emissions from NRC-licensed facilities?", category: "EPA" },
  { label: "Kansas KDHE K.A.R. 28-35", q: "How does Kansas Agreement State K.A.R. 28-35 differ from NRC requirements for decommissioning?", category: "Kansas" },
  // OSHA
  { label: "OSHA HAZWOPER 1910.120", q: "What does OSHA 29 CFR 1910.120 HAZWOPER require for workers at nuclear D&D sites and what are the training requirements?", category: "OSHA" },
  { label: "OSHA Respiratory 1910.134", q: "When is respiratory protection required under OSHA 1910.134 and how does air concentration data trigger it?", category: "OSHA" },
  { label: "OSHA LOTO 1910.147", q: "What does OSHA 1910.147 Lockout/Tagout require for energy control during maintenance, and when does it apply to pipefitters and machinists?", category: "OSHA" },
  { label: "OSHA Machine Guarding 1910.212", q: "What does OSHA 29 CFR 1910.212 require for machine guarding, and what are the common violations for CNC and machining operations?", category: "OSHA" },
  { label: "OSHA Fall Protection 1926.502", q: "What fall protection systems does OSHA 29 CFR 1926.502 require for construction, and when does each system apply for carpenters and iron workers?", category: "OSHA" },
  { label: "OSHA Scaffolding 1926.451", q: "What are the OSHA 29 CFR 1926.451 load capacity and access requirements for scaffolding used in construction?", category: "OSHA" },
  { label: "OSHA PSM 1910.119", q: "What does OSHA 1910.119 Process Safety Management require for facilities with highly hazardous chemicals, and what triggers the threshold quantity?", category: "OSHA" },
  { label: "OSHA Confined Space 1910.146", q: "What does OSHA 1910.146 require for permit-required confined space entry, and what are the atmospheric testing requirements?", category: "OSHA" },
  { label: "OSHA Noise 1910.95", q: "What does OSHA 1910.95 require for noise exposure monitoring, audiometric testing, and hearing conservation programs in manufacturing?", category: "OSHA" },
  // Electrical
  { label: "NFPA 70E Arc Flash", q: "What does NFPA 70E require for arc flash hazard analysis and PPE selection before working on energized electrical equipment?", category: "Electrical" },
  { label: "NEC 430 Motor Circuits", q: "What does NEC 430 require for motor branch circuit conductor sizing and overcurrent protection?", category: "Electrical" },
  { label: "IEEE 519 Harmonics", q: "What are the IEEE 519 harmonic distortion limits at the point of common coupling?", category: "Electrical" },
  { label: "NFPA 72 Fire Alarm", q: "What does NFPA 72 require for fire alarm system design, detector placement, and occupant notification coverage?", category: "Electrical" },
  { label: "NFPA 101 Life Safety", q: "What does NFPA 101 require for means of egress, exit signage, and occupancy load in industrial and commercial buildings?", category: "Electrical" },
  { label: "UL 508A Control Panels", q: "What does UL 508A require for industrial control panel construction, wiring methods, and short-circuit current ratings?", category: "Electrical" },
  { label: "IEEE 80 Grounding Grid", q: "What does IEEE 80-2013 require for substation grounding grid design, Sverak resistance formula, and step/touch voltage limits? What does the Grounding System Design Calculator provide?", category: "Electrical" },
  { label: "IEEE 1584-2018 Arc Flash Method", q: "How does IEEE 1584-2018 differ from the 2002 edition for incident energy calculation? What are the 5 electrode configurations and what does the Arc Flash Calculator provide?", category: "Electrical" },
  { label: "NEC 430.7(B) Motor Starting LRA", q: "How does NEC 430.7(B) use NEMA code letters to determine locked-rotor current, and how does the Motor Starting Analysis Calculator compare the 7 starting methods?", category: "Electrical" },
  { label: "NEC 220 Panel Schedule", q: "What does NEC 220 require for branch-circuit load calculation, phase balance, and demand factors? What does the Panel Schedule Builder provide?", category: "Electrical" },
  // HVAC
  { label: "ASHRAE 62.1 Ventilation", q: "What ventilation rates does ASHRAE 62.1 require for acceptable indoor air quality in commercial and industrial occupancies?", category: "HVAC" },
  { label: "ASHRAE 90.1 Energy", q: "What HVAC equipment efficiency minimums does ASHRAE 90.1 require, and how does it affect duct insulation and controls?", category: "HVAC" },
  { label: "ASHRAE 15 Refrigerants", q: "What does ASHRAE Standard 15 require for refrigerant detector placement, room ventilation, and relief valve discharge in mechanical rooms?", category: "HVAC" },
  { label: "IMC Duct Construction", q: "What does the International Mechanical Code require for duct construction materials, sealing, and support spacing?", category: "HVAC" },
  { label: "SMACNA Duct Standards", q: "What SMACNA standards govern ductwork gauge selection, joint sealing, and pressure class ratings for HVAC systems?", category: "HVAC" },
  { label: "NFPA 90A Air-Conditioning", q: "What does NFPA 90A require for fire and smoke damper placement, duct penetrations, and plenums used as return air pathways?", category: "HVAC" },
  { label: "ACCA Manual J Load Calc", q: "How does ACCA Manual J define residential heating and cooling load calculation and what inputs drive the design day conditions?", category: "HVAC" },
  { label: "ACCA Manual D Duct Design", q: "What duct design methodology does ACCA Manual D specify, and how does friction rate affect duct sizing for balanced airflow?", category: "HVAC" },
  // Construction / Carpentry
  { label: "IBC Chapter 23 Wood", q: "What does IBC Chapter 23 require for allowable stress design and structural performance of wood framing in commercial construction?", category: "Construction" },
  { label: "NDS Wood Construction", q: "What does the National Design Specification for Wood Construction require for connection design, notching limits, and bearing lengths?", category: "Construction" },
  { label: "AWC Span Tables", q: "How do AWC span tables for floor joists and rafters account for species, size, spacing, and dead vs. live load combinations?", category: "Construction" },
  { label: "ACI 318 Concrete Code", q: "What does ACI 318 require for reinforced concrete beam and column design, including cover, bar spacing, and splice lengths?", category: "Construction" },
  { label: "AISC 360 Steel Design", q: "How does AISC 360 specify available strength for steel beams in flexure and shear, including LRFD vs ASD approaches?", category: "Construction" },
  { label: "AWS D1.1 Welding Code", q: "What prequalified joint details, procedure qualification, and welder certification does AWS D1.1 require for structural steel welding?", category: "Construction" },
  { label: "OSHA Construction 1926", q: "What are the general safety and health requirements under OSHA 29 CFR 1926 Subpart C that apply to all construction sites?", category: "Construction" },
  // Piping & Plumbing
  { label: "ASME B31.1 Power Piping", q: "What pressure rating, support spacing, and weld examination requirements does ASME B31.1 impose on power plant steam piping systems?", category: "Piping" },
  { label: "ASME B31.3 Process Piping", q: "How does ASME B31.3 categorize fluid service and what examination and testing requirements apply to Category M and high-pressure piping?", category: "Piping" },
  { label: "ASME B31.9 Building Piping", q: "What pressure and temperature limits does ASME B31.9 set for building services piping including HVAC hydronic and steam systems?", category: "Piping" },
  { label: "ASME BPVC Section VIII", q: "What design and inspection requirements does ASME BPVC Section VIII Division 1 impose on unfired pressure vessels?", category: "Piping" },
  { label: "IPC Plumbing Code", q: "What does the International Plumbing Code require for water supply pipe sizing, drainage fixture units, and venting requirements?", category: "Piping" },
  { label: "API 650 Storage Tanks", q: "What design requirements does API 650 impose on welded atmospheric storage tanks, including shell thickness, nozzle design, and testing?", category: "Piping" },
  { label: "ASME B16.5 Pipe Flanges", q: "How does ASME B16.5 define pressure-temperature ratings for pipe flanges and what class selection applies to steam and chemical service?", category: "Piping" },
  { label: "ASME B31.1 Steam Pipe Sizing", q: "What velocity limits, allowable stresses, and Darcy-Weisbach pressure drop methodology does ASME B31.1 specify for steam pipe sizing, and what does the Kojie Tools calculator provide?", category: "Piping" },
  { label: "Pipe Thermal Expansion ASME B31.1", q: "How does ASME B31.1 govern thermal expansion loop design for steam and hot-water piping, and how does the Pipe Expansion Loop calculator size L-bend and U-loop configurations?", category: "Piping" },
  // Machining & Manufacturing
  { label: "OSHA 1910.212 Machine Guard", q: "What point-of-operation guarding, nip point, and flywheel requirements does OSHA 1910.212 impose on machining and manufacturing equipment?", category: "Manufacturing" },
  { label: "ANSI B11 Machine Safety", q: "What risk assessment and safeguarding requirements does the ANSI B11 series impose on machine tools from design through integration?", category: "Manufacturing" },
  { label: "ISO 9001 Quality Mgmt", q: "What documented information, process control, and corrective action requirements does ISO 9001:2015 impose on a manufacturing quality management system?", category: "Manufacturing" },
  { label: "ASME Y14.5 GD&T", q: "What does ASME Y14.5 define for geometric dimensioning and tolerancing, and how do feature control frames specify form, orientation, and position?", category: "Manufacturing" },
  // Process / Structural / Cyber / Shielding
  { label: "API 520 Relief Valve Sizing", q: "How does API 520 Part I specify relief valve orifice sizing and what correction factors apply for back-pressure service?", category: "Process" },
  { label: "ASME PTC 25 Safety Valves", q: "What test and certification requirements does ASME PTC 25 impose on pressure relief devices including spring-loaded and pilot-operated valves?", category: "Process" },
  { label: "ASCE 7-22 Seismic", q: "How does ASCE 7-22 define seismic design categories and what are the key parameters needed?", category: "Structural" },
  { label: "ASCE 7-22 Wind Loads", q: "How does ASCE 7-22 Chapter 27 determine MWFRS wind pressure for buildings using the directional procedure?", category: "Structural" },
  { label: "AISC 360-22 Column Buckling", q: "How does AISC 360-22 Chapter E determine critical buckling stress Fcr, available compressive strength φcPn, and slenderness KL/r limits? What does the Column Buckling Calculator provide?", category: "Structural" },
  { label: "IBC 2021 Foundation Settlement", q: "What geotechnical requirements does IBC 2021 §1806 impose on foundation design, and how does the Foundation Settlement Calculator compute Terzaghi consolidation, t50, and t90?", category: "Structural" },
  { label: "IEC 62443 ICS Cybersecurity", q: "What does IEC 62443 require for cybersecurity of industrial control systems at nuclear facilities and what does Guardian QS provide?", category: "Cyber" },
  { label: "NIST CSF 2.0", q: "What are the six core functions of the NIST Cybersecurity Framework 2.0 and how do they apply to OT/ICS environments?", category: "Cyber" },
  { label: "NCRP 147 Shielding", q: "How does NCRP Report 147 define primary and secondary barrier thickness calculations for medical X-ray facilities?", category: "Shielding" },
  { label: "NCRP 160 Background Dose", q: "What does NCRP Report 160 say about average US background dose and how does the platform use this data?", category: "Shielding" },
  // ── GP Guardian Posse Internal Standards ─────────────────────────────────
  { label: "GP-CYBER-001: Relay Auth & SSO", q: "What does GP-CYBER-001 require for cross-platform relay authentication? Explain the CROSS_PLATFORM_SSO_SECRET protocol, relay registration flow, and how Guardian QS implements it.", category: "GP-Cyber" },
  { label: "GP-CYBER-002: Encryption at Rest & Transit", q: "What encryption requirements does GP-CYBER-002 impose for data at rest and in transit? Cover database encryption, TLS enforcement, key management, and platform-specific implementations.", category: "GP-Cyber" },
  { label: "GP-CYBER-003: Nuclear Doc Classification", q: "What document classification controls does GP-CYBER-003 require for nuclear D&D records? Cover sensitivity tiers, access controls, audit trails, and how Guardian QS enforces classification.", category: "GP-Cyber" },
  { label: "GP-CYBER-004: Multi-Agent Consensus Integrity", q: "What does GP-CYBER-004 require to protect the integrity of multi-agent AI consensus decisions? Explain Sovereign-144 hash chains, tamper detection, and why each agent vote is cryptographically anchored.", category: "GP-Cyber" },
  { label: "GP-CYBER-005: Audit Trail Requirements", q: "What does GP-CYBER-005 specify for immutable audit logging? Cover required fields, log coverage, tamper prevention, retention, and how the qs_audit_logs table meets this standard.", category: "GP-Cyber" },
  { label: "GP-CYBER-006: Access Control for RAM Data", q: "How does GP-CYBER-006 govern access control for radioactive material data? Explain role-based access, PaywallGate enforcement, session validation, and principle of least privilege.", category: "GP-Cyber" },
  { label: "GP-CYBER-007: API Rate Limiting & DDoS", q: "What does GP-CYBER-007 require for API rate limiting and DDoS protection? Cover per-endpoint limits, IP-based throttling, burst controls, and how the platform implements these.", category: "GP-Cyber" },
  { label: "GP-CYBER-008: Baseline Version Integrity", q: "What does GP-CYBER-008 require to protect the integrity of locked project baselines? Explain tamper detection for frozen baseline records, what it means to lock a baseline, and why this matters for NRC audit readiness.", category: "GP-Cyber" },
  { label: "GP-CYBER-009: Approval Chain Documentation", q: "What does GP-CYBER-009 specify for human-in-the-middle approval workflows? Cover required rationale fields, calendar-event linkage, who can approve, and how rejected decisions are handled and documented.", category: "GP-Cyber" },
  { label: "GP-CYBER-010: Cross-Platform Data Integrity", q: "What does GP-CYBER-010 require for relay result verification when data crosses platforms between kojie.works and gpcybersecurity.com? Explain dispatch IDs, result reconciliation, and integrity checking.", category: "GP-Cyber" },
];

const INDUSTRY_GROUPS: { label: string; categories: string[]; color: string; desc: string }[] = [
  { label: "GP Internal Standards",  categories: ["GP-Cyber"],                       color: "text-primary",     desc: "GP-CYBER-001-010: Relay Auth, Encryption, Audit, Access Control, Baseline Integrity, Approvals" },
  { label: "Nuclear & Radiation",   categories: ["NRC", "MARSSIM", "NUREG", "LLW", "Transport", "DOE", "EPA", "Kansas", "Shielding"], color: "text-teal-400",    desc: "10 CFR 20, MARSSIM, NUREGs, LLW, Transport, DOE-STD" },
  { label: "Safety & OSHA",         categories: ["OSHA"],                      color: "text-green-400",   desc: "HAZWOPER, LOTO, Fall Protection, PSM, Confined Space, Noise" },
  { label: "Electrical & Controls", categories: ["Electrical", "Cyber"],        color: "text-yellow-400",  desc: "NEC, NFPA 70E, IEEE 519, UL 508A, IEC 62443, NIST CSF" },
  { label: "HVAC & Mechanical",     categories: ["HVAC"],                      color: "text-sky-400",     desc: "ASHRAE 62.1/90.1/15, SMACNA, IMC, NFPA 90A, Manual J/D" },
  { label: "Construction & Wood",   categories: ["Construction"],              color: "text-amber-400",   desc: "IBC, NDS, AWC, ACI 318, AISC 360, AWS D1.1, OSHA 1926" },
  { label: "Piping & Plumbing",     categories: ["Piping"],                    color: "text-blue-400",    desc: "ASME B31.1/B31.3/B31.9, BPVC Sec VIII, IPC, API 650" },
  { label: "Machining & Mfg",       categories: ["Manufacturing"],             color: "text-orange-400",  desc: "OSHA 1910.212, ANSI B11, ISO 9001, ASME Y14.5 GD&T" },
  { label: "Structural & Process",  categories: ["Structural", "Process"],     color: "text-stone-400",   desc: "ASCE 7, ACI 318, AISC 360, API 520, Column Buckling, Foundation Settlement" },
];

const CATEGORY_COLORS: Record<string, string> = {
  NRC:           "bg-teal-900/40 text-teal-300 border-teal-700/40 hover:bg-teal-800/50",
  MARSSIM:       "bg-blue-900/40 text-blue-300 border-blue-700/40 hover:bg-blue-800/50",
  NUREG:         "bg-purple-900/40 text-purple-300 border-purple-700/40 hover:bg-purple-800/50",
  Kansas:        "bg-amber-900/40 text-amber-300 border-amber-700/40 hover:bg-amber-800/50",
  DOE:           "bg-orange-900/40 text-orange-300 border-orange-700/40 hover:bg-orange-800/50",
  EPA:           "bg-green-900/40 text-green-300 border-green-700/40 hover:bg-green-800/50",
  OSHA:          "bg-green-900/40 text-green-300 border-green-700/40 hover:bg-green-800/50",
  LLW:           "bg-cyan-900/40 text-cyan-300 border-cyan-700/40 hover:bg-cyan-800/50",
  Transport:     "bg-indigo-900/40 text-indigo-300 border-indigo-700/40 hover:bg-indigo-800/50",
  Electrical:    "bg-yellow-900/40 text-yellow-300 border-yellow-700/40 hover:bg-yellow-800/50",
  Process:       "bg-lime-900/40 text-lime-300 border-lime-700/40 hover:bg-lime-800/50",
  Structural:    "bg-stone-700/40 text-stone-300 border-stone-600/40 hover:bg-stone-700/50",
  "GP-Cyber":    "bg-orange-900/40 text-orange-300 border-orange-700/40 hover:bg-orange-800/50",
  Cyber:         "bg-violet-900/40 text-violet-300 border-violet-700/40 hover:bg-violet-800/50",
  Shielding:     "bg-fuchsia-900/40 text-fuchsia-300 border-fuchsia-700/40 hover:bg-fuchsia-800/50",
  HVAC:          "bg-sky-900/40 text-sky-300 border-sky-700/40 hover:bg-sky-800/50",
  Construction:  "bg-amber-950/60 text-amber-200 border-amber-700/40 hover:bg-amber-900/50",
  Piping:        "bg-blue-950/60 text-blue-200 border-blue-700/40 hover:bg-blue-900/50",
  Manufacturing: "bg-orange-950/60 text-orange-200 border-orange-700/40 hover:bg-orange-900/50",
};

const PRODUCT_LABELS: Record<string, { label: string; color: string }> = {
  "kojie-tools": { label: "Kojie Tools", color: "text-orange-400" },
  "guardian-qs":  { label: "Guardian QS", color: "text-blue-400" },
  "autospec":     { label: "AutoSpec",    color: "text-amber-400" },
};

const COVERAGE_CONFIG = {
  covered: { icon: <CheckCircle2 className="w-3.5 h-3.5" />, label: "Covered",  color: "text-teal-400 border-teal-400/30 bg-teal-400/10" },
  partial:  { icon: <AlertTriangle className="w-3.5 h-3.5" />, label: "Partial", color: "text-orange-400 border-orange-400/30 bg-orange-400/10" },
  gap:      { icon: <Construction className="w-3.5 h-3.5" />,  label: "Roadmap", color: "text-amber-400 border-amber-400/30 bg-amber-400/10" },
};

export default function RegAssist() {
  const [question, setQuestion]         = useState("");
  const [loading, setLoading]           = useState(false);
  const [answer, setAnswer]             = useState<RegAnswer | null>(null);
  const [error, setError]               = useState<string | null>(null);
  const [history, setHistory]           = useState<HistoryEntry[]>([]);
  const [activeGroup, setActiveGroup]   = useState<string | null>(null);
  const [activeCat, setActiveCat]       = useState<string | null>(null);
  const [copied, setCopied]             = useState(false);
  const textareaRef                     = useRef<HTMLTextAreaElement>(null);
  const answerRef                       = useRef<HTMLDivElement>(null);

  const visibleChips = (() => {
    if (activeCat) return QUICK_CHIPS.filter(c => c.category === activeCat);
    if (activeGroup) {
      const grp = INDUSTRY_GROUPS.find(g => g.label === activeGroup);
      return grp ? QUICK_CHIPS.filter(c => grp.categories.includes(c.category)) : QUICK_CHIPS;
    }
    return QUICK_CHIPS;
  })();

  async function ask(q: string) {
    if (!q.trim() || loading) return;
    setLoading(true);
    setError(null);
    setAnswer(null);

    try {
      const res = await fetch(`${API_BASE}/api/reg-assist`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ question: q.trim() }),
      });

      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || `HTTP ${res.status}`);
      }

      const data: RegAnswer = await res.json();
      setAnswer(data);
      setHistory(prev => [{ question: q.trim(), answer: data, ts: Date.now() }, ...prev].slice(0, 10));
      setTimeout(() => answerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    } catch (err: any) {
      setError(err.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  function handleChip(q: string) { setQuestion(q); ask(q); }
  function handleSubmit() { ask(question); }
  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); }
  }

  function copyAnswer() {
    if (!answer) return;
    const lines: string[] = [];
    if (answer._question) lines.push(`Q: ${answer._question}\n`);
    lines.push(`Summary:\n${answer.summary}`);
    if (answer.citations?.length) {
      lines.push(`\nCitations:`);
      answer.citations.forEach(c => {
        lines.push(`  • ${c.citation} — ${c.title}`);
        lines.push(`    ${c.keyRequirement}`);
        lines.push(`    Coverage: ${c.platformCoverage}${c.coverageNote ? ` — ${c.coverageNote}` : ""}`);
      });
    }
    if (answer.guidance) lines.push(`\nCompliance Guidance:\n${answer.guidance}`);
    if (answer.gaps?.length) {
      lines.push(`\nPlatform Gaps:`);
      answer.gaps.forEach(g => lines.push(`  • ${g}`));
    }
    lines.push(`\n— Kojie.works Regulatory Intelligence (AI-generated — verify against official publications)`);
    navigator.clipboard.writeText(lines.join("\n")).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function groupChipCount(grp: typeof INDUSTRY_GROUPS[number]) {
    return QUICK_CHIPS.filter(c => grp.categories.includes(c.category)).length;
  }

  function selectGroup(label: string) {
    if (activeGroup === label) { setActiveGroup(null); setActiveCat(null); }
    else { setActiveGroup(label); setActiveCat(null); }
  }

  function selectCat(cat: string) {
    setActiveCat(prev => prev === cat ? null : cat);
  }

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  }, [question]);

  const activeGroupObj = INDUSTRY_GROUPS.find(g => g.label === activeGroup) ?? null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold text-foreground tracking-wide">
                Regulatory Intelligence
              </h1>
              <p className="text-xs text-muted-foreground">
                A Verified AI Systems Product &middot; Guardian Posse, LLC
              </p>
            </div>
            <div className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-primary/30 bg-primary/10">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span className="text-xs text-primary font-medium">AI Assisted</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Ask any compliance question in plain English or by citation number. Covers nuclear, electrical, HVAC, construction, piping, machining, OSHA, and more — mapped to the Kojie.works tool that handles it.
          </p>
        </div>

        {/* Industry Group Selector */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Layers className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Browse by Industry</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {INDUSTRY_GROUPS.map(grp => {
              const count = groupChipCount(grp);
              return (
                <button
                  key={grp.label}
                  onClick={() => selectGroup(grp.label)}
                  className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                    activeGroup === grp.label
                      ? "border-primary/50 bg-primary/10"
                      : "border-border/50 bg-card hover:border-primary/30 hover:bg-card/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <p className={`text-xs font-bold leading-tight ${activeGroup === grp.label ? "text-primary" : grp.color}`}>{grp.label}</p>
                    <span className="text-[9px] font-mono text-muted-foreground/50 bg-muted/30 px-1 py-0.5 rounded">{count}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground/70 leading-tight line-clamp-1">{grp.desc}</p>
                </button>
              );
            })}
          </div>

          {/* Sub-category chips */}
          {activeGroupObj && (
            <div className="flex flex-wrap gap-1.5 pt-1 animate-in fade-in duration-150">
              {activeGroupObj.categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => selectCat(cat)}
                  className={`px-2.5 py-1 text-[11px] rounded-full border font-mono transition-colors ${
                    activeCat === cat
                      ? "bg-primary/20 text-primary border-primary/40"
                      : "bg-card text-muted-foreground border-border/40 hover:border-primary/30 hover:text-foreground"
                  }`}
                >
                  {cat}
                </button>
              ))}
              <button
                onClick={() => { setActiveGroup(null); setActiveCat(null); }}
                className="px-2.5 py-1 text-[11px] rounded-full border font-mono text-muted-foreground/50 border-border/30 hover:text-muted-foreground hover:border-border/60 transition-colors"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Quick Chips */}
        <div className="space-y-2">
          <p className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-wider">
            {activeCat ? `${activeCat} regulations (${visibleChips.length})` : activeGroup ? `${activeGroup} — ${visibleChips.length} regulations` : `All regulations — ${visibleChips.length} chips`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {visibleChips.map(chip => (
              <button
                key={chip.label}
                onClick={() => handleChip(chip.q)}
                disabled={loading}
                className={`px-3 py-1.5 text-[11px] rounded-lg border transition-colors font-mono font-medium disabled:opacity-50 ${CATEGORY_COLORS[chip.category] ?? "bg-card text-muted-foreground border-border/40"}`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Input */}
        <div className="space-y-1.5">
          <div className="relative rounded-xl border border-border/60 bg-card overflow-hidden focus-within:border-primary/50 transition-colors">
            <textarea
              ref={textareaRef}
              value={question}
              onChange={e => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={'Ask a regulation question\u2026 e.g. \u201CWhat scan speed is required for Class 1 areas under MARSSIM?\u201D or \u201CHow does NEC 430.52 size motor OCPD?\u201D'}
              rows={2}
              maxLength={2000}
              className="w-full bg-transparent px-4 pt-4 pb-12 text-sm text-foreground placeholder:text-muted-foreground/60 resize-none focus:outline-none"
            />
            <div className="absolute bottom-3 right-3 flex items-center gap-2">
              {question.trim() && (
                <button onClick={() => setQuestion("")} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors">
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={handleSubmit}
                disabled={!question.trim() || loading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-background text-xs font-semibold disabled:opacity-50 hover:bg-primary/90 transition-colors"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <SendHorizonal className="w-3.5 h-3.5" />}
                {loading ? "Checking\u2026" : "Ask"}
              </button>
            </div>
            <p className="absolute bottom-3 left-4 text-[10px] text-muted-foreground/50">
              Enter to submit &middot; Shift+Enter for new line
            </p>
          </div>
          {question.length > 0 && (
            <p className={`text-[10px] text-right font-mono transition-colors ${question.length > 1800 ? "text-amber-400" : "text-muted-foreground/40"}`}>
              {question.length} / 2000
            </p>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10">
            <XCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-red-400">Could not fetch regulatory answer</p>
              <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* Answer Card */}
        {answer && (
          <div ref={answerRef} className="space-y-5 animate-in fade-in duration-300">

            {answer._question && (
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <ChevronRight className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                <span className="italic">{answer._question}</span>
              </div>
            )}

            <div className="p-5 rounded-xl border border-primary/20 bg-primary/5">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <span className="text-xs font-semibold text-primary uppercase tracking-widest">Regulatory Summary</span>
              </div>
              <p className="text-sm text-foreground leading-relaxed">{answer.summary}</p>
            </div>

            {answer.citations?.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5" /> Citations
                  </p>
                  <button
                    onClick={copyAnswer}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors border-border/50 text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5"
                  >
                    {copied ? <Check className="w-3 h-3 text-teal-400" /> : <Copy className="w-3 h-3" />}
                    {copied ? "Copied" : "Copy Answer"}
                  </button>
                </div>
                <div className="space-y-3">
                  {answer.citations.map((c, i) => {
                    const cov = COVERAGE_CONFIG[c.platformCoverage] ?? COVERAGE_CONFIG.gap;
                    return (
                      <div key={i} className="p-4 rounded-xl border border-border/50 bg-card space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold font-mono text-foreground">{c.citation}</p>
                            <p className="text-xs text-muted-foreground">{c.title}</p>
                          </div>
                          <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border flex-shrink-0 ${cov.color}`}>
                            {cov.icon} {cov.label}
                          </span>
                        </div>
                        <div className="rounded-lg bg-background/60 border border-border/30 px-3 py-2 space-y-1">
                          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Requirement</p>
                          <p className="text-xs text-foreground">{c.keyRequirement}</p>
                        </div>
                        {c.coverageNote && (
                          <div className="rounded-lg bg-primary/5 border border-primary/15 px-3 py-2 space-y-1">
                            <p className="text-[11px] font-semibold text-primary uppercase tracking-wide">Platform Coverage</p>
                            <p className="text-xs text-muted-foreground">{c.coverageNote}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {answer.relatedTools?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  <Wrench className="w-3.5 h-3.5" /> Platform Tools
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {answer.relatedTools.map((t, i) => {
                    const prod = PRODUCT_LABELS[t.product] ?? { label: t.product, color: "text-foreground" };
                    const base = import.meta.env.BASE_URL?.replace(/\/guardian-qs\/?$/, "") ?? "";
                    const href = t.product === "guardian-qs" ? t.path : `${base}${t.path}`;
                    const isExternal = t.product !== "guardian-qs";
                    return (
                      <a key={i} href={href} target={isExternal ? "_blank" : undefined} rel="noopener noreferrer"
                        className="flex items-start gap-3 p-3 rounded-xl border border-border/50 bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 group-hover:bg-primary/20 transition-colors">
                          <Zap className="w-4 h-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{t.name}</p>
                          <p className={`text-[10px] font-medium ${prod.color}`}>{prod.label}</p>
                          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{t.relevance}</p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {answer.guidance && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Compliance Guidance
                </p>
                <div className="p-4 rounded-xl border border-border/50 bg-card">
                  <p className="text-sm text-foreground leading-relaxed">{answer.guidance}</p>
                </div>
              </div>
            )}

            {answer.gaps?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  <Construction className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-amber-400">Platform Roadmap</span>
                </p>
                <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-3">
                  <div className="space-y-2">
                    {answer.gaps.map((g, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <Construction className="w-3.5 h-3.5 text-amber-400 mt-0.5 flex-shrink-0" />
                        <p className="text-xs text-muted-foreground">{g}</p>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-amber-500/15 flex items-center justify-between gap-3">
                    <p className="text-[10px] text-muted-foreground/60">
                      Help shape the roadmap — upvote or discuss gaps with the community.
                    </p>
                    <a
                      href="/community"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 transition-colors flex-shrink-0"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Discuss
                    </a>
                  </div>
                </div>
              </div>
            )}

            <p className="text-[10px] text-muted-foreground/50 text-right">
              Kojie.works Regulatory Intelligence &middot; AI-generated &middot; Not legal advice &middot; Always verify against current official publications
            </p>
          </div>
        )}

        {/* History */}
        {history.length > 1 && (
          <div className="space-y-2 pt-4 border-t border-border/30">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" /> Recent Questions
            </p>
            <div className="space-y-1">
              {history.slice(1, 6).map((h, i) => (
                <button key={i} onClick={() => { setQuestion(h.question); ask(h.question); }}
                  className="w-full text-left px-3 py-2 rounded-lg border border-border/30 bg-card hover:border-primary/30 hover:bg-primary/5 transition-colors group"
                >
                  <p className="text-xs text-muted-foreground group-hover:text-foreground transition-colors line-clamp-1">{h.question}</p>
                </button>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
