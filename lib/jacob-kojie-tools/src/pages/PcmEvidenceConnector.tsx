/**
 * /pcm-evidence-connector — PCM Evidence Chain Connector
 * Kojie.Works / Guardian Posse, LLC
 *
 * Shows engineers how their calculations feed directly into
 * the PCM HMAC evidence chain — the bridge between engineering
 * work and tamper-evident compliance evidence.
 */

import { ExternalLink, Shield, ShieldCheck, Network, Brain, Lock, ArrowRight, CheckCircle2, Settings, Siren, Globe, RotateCcw, RefreshCw, GitBranch, ShieldAlert, Activity, Layers, Cpu, Scale, RotateCw } from "lucide-react";

// ─── Tool groups ──────────────────────────────────────────────────────────

const NUCLEUS_BRIDGE_GROUPS = [
  {
    family: "FAM-FC · Full Chain Audit Bridge",
    gp: "GP-#465–#472 · FAM-FC1 (FCGR/EGDV/HWID) + FAM-FC2 (DCGR/DCDD/PHYD)",
    icon: <Layers className="w-5 h-5" />,
    color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/5",
    tagColor: "border-cyan-500/40 text-cyan-400",
    link: "/guardianposse-grid/nucleus-full-chain-core",
    desc: "Full chain audit is the primary receipt family for AU-domain CMMC L2 practices — audit record generation, protection, review, and reporting. These tools establish the baselines and posture inputs that feed FCGR-CR, EGDV-CR, HWID-CR, DCGR-CR, DCDD-CR, and PHYD-CR.",
    tools: [
      { label: "NIST 800-171 Tracker",       path: "/nist-800-171",           receipt: "FCGR-CR", why: "110 control posture snapshot → full-chain audit governance root; AU practices map directly to FCGR-CR posture input" },
      { label: "10 CFR 73.54 CDA Screener",  path: "/nuclear-cyber-screener", receipt: "FCGR-CR", why: "CDA determination record → FCGR-CR operational governance root for safety-system audit evidence chains" },
      { label: "NERC CIP-002 Classifier",    path: "/nerc-cip-classifier",    receipt: "EGDV-CR", why: "BES asset impact classification → EGDV-CR evidence-gap detection baseline (expected-vs-actual audit record scope)" },
      { label: "IEC 62443 SL Assessor",      path: "/iec62443-sl-assessor",   receipt: "HWID-CR", why: "Achieved SL per zone → HWID-CR hardware identity baseline (which physical components are in scope for audit)" },
      { label: "CVSS v3.1 Calculator",       path: "/cvss-calculator",        receipt: "DCDD-CR", why: "Vulnerability severity score → DCDD-CR data-center drift detection (patch gap quantification per asset)" },
      { label: "Hash Generator (SHA)",       path: "/hash-generator",         receipt: "PHYD-CR", why: "In-browser SHA-256/512 of config artifacts → PHYD-CR physical-device integrity anchor for air-gap environments" },
    ],
  },
  {
    family: "FAM-CC2 · Change Control Bridge",
    gp: "GP-#473–#476 · CCGR/CCDV/CCIV/CC2SD",
    icon: <RotateCw className="w-5 h-5" />,
    color: "text-blue-400 border-blue-500/30 bg-blue-500/5",
    tagColor: "border-blue-500/40 text-blue-400",
    link: "/guardianposse-grid/nucleus-change-control",
    desc: "Change control receipts seal every authorized configuration change — the CM-domain foundation of CMMC L2. These tools supply the scope, deviation, and integrity verification inputs that CCGR-CR, CCDV-CR, and CCIV-CR chain.",
    tools: [
      { label: "NIST CSF 2.0 Assessor",     path: "/nist-csf-assessment",     receipt: "CCGR-CR", why: "PR.IP configuration management tier → CCGR-CR change governance root; CSF tier drives approval quorum policy" },
      { label: "IEC 62443 SL Assessor",     path: "/iec62443-sl-assessor",    receipt: "CCDV-CR", why: "Achieved vs Target SL delta → CCDV-CR change deviation (gap between authorized baseline and current SL)" },
      { label: "NIST 800-171 Tracker",      path: "/nist-800-171",            receipt: "CCIV-CR", why: "CM-practice compliance posture → CCIV-CR change integrity verification (was change within authorized scope?)" },
      { label: "Crypto-Agility Scorecard",  path: "/crypto-agility-scorecard",receipt: "CCGR-CR", why: "PQC readiness maturity drives crypto change authorization policy — CCGR-CR binds algorithm transition approvals" },
      { label: "HTTP Security Headers",     path: "/http-security-headers",   receipt: "CCIV-CR", why: "Server config headers baseline → CCIV-CR verifies security header configuration unchanged after deployment" },
      { label: "NERC CIP-002 Classifier",   path: "/nerc-cip-classifier",     receipt: "CCGR-CR", why: "BES impact tier drives CIP-010 change management rigor — High BES = strictest CCGR-CR approval requirements" },
    ],
  },
  {
    family: "FAM-IRM2 · Incident Response Mgmt Bridge",
    gp: "GP-#477–#480 · IMGR/IMDV/IMRV/IM2SD",
    icon: <Siren className="w-5 h-5" />,
    color: "text-orange-400 border-orange-500/30 bg-orange-500/5",
    tagColor: "border-orange-500/40 text-orange-400",
    link: "/guardianposse-grid/nucleus-incident-mgmt",
    desc: "IR-domain CMMC L2 practices (IR.L2-3.6.1–3.6.3) require an operational capability, tracked events, and tested response. IMGR-CR chains every incident governance event — detection, containment, verification — into a tamper-evident record that pre-loads your IR posture for C3PAO assessors.",
    tools: [
      { label: "10 CFR 73.54 CDA Screener",  path: "/nuclear-cyber-screener", receipt: "IMGR-CR", why: "CDA determination triggers incident scope — IMGR-CR seals which systems are in scope for IR-L2-3.6.x reporting" },
      { label: "NIST CSF 2.0 Assessor",      path: "/nist-csf-assessment",    receipt: "IMGR-CR", why: "RS.RP / RC.RP function maturity → IMGR-CR governance root (response + recovery plan existence evidence)" },
      { label: "CVSS v3.1 Calculator",        path: "/cvss-calculator",       receipt: "IMDV-CR", why: "CVSS severity → IMDV-CR incident deviation severity classification (Critical/High triggers escalated response path)" },
      { label: "IEC 62443 SL Assessor",       path: "/iec62443-sl-assessor",  receipt: "IMRV-CR", why: "Post-incident zone SL re-assessment → IMRV-CR incident resolution verification (SL restored to pre-incident baseline)" },
      { label: "NIST 800-171 Tracker",        path: "/nist-800-171",          receipt: "IMGR-CR", why: "IR-practice posture → IMGR-CR policy existence evidence (IR.L1-3.6.1 requires written incident handling capability)" },
      { label: "Port Risk Reference",          path: "/port-risk",             receipt: "IMDV-CR", why: "Unexpected open port detected → IMDV-CR incident deviation (unauthorized service = candidate IR event)" },
    ],
  },
  {
    family: "FAM-AG2 · AI Governance Chain Bridge",
    gp: "GP-#481–#484 · AGGR/AGDV/AGRV/AG2SD",
    icon: <Brain className="w-5 h-5" />,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/5",
    tagColor: "border-violet-500/40 text-violet-400",
    link: "/guardianposse-grid/nucleus-ai-gov-chain",
    desc: "Every Kojie AI inference is governed by AGGR-CR — binding the model, input hash, output hash, and agent vote record into a tamper-evident chain. These tools supply the governance posture and risk inputs that AGGR-CR, AGDV-CR, and AGRV-CR seal.",
    tools: [
      { label: "NIST AI RMF Governance Scorer", path: "/nist-ai-rmf",           receipt: "AGGR-CR", why: "GOVERN/MAP/MEASURE/MANAGE tier → AGGR-CR AI governance root (implementation tier feeds policy predicate hash)" },
      { label: "NIST CSF 2.0 Assessor",         path: "/nist-csf-assessment",   receipt: "AGGR-CR", why: "GV.OC Govern function score → AGGR-CR organizational context binding for AI deployment authorization" },
      { label: "HNDL Adversary Cost Model",      path: "/hndl-adversary-cost",   receipt: "AGDV-CR", why: "Quantum risk score for AI inference encryption → AGDV-CR deviation (HNDL threshold breach triggers governance review)" },
      { label: "CFR Part 11 Assessor",           path: "/cfr-part11-assessor",   receipt: "AGRV-CR", why: "21 CFR Part 11 audit trail compliance → AGRV-CR resolution verification (AI output electronic-record compliance)" },
      { label: "PQC Inventory & Math-Map",       path: "/pqc-inventory",         receipt: "AGGR-CR", why: "AI inference TLS crypto inventory → AGGR-CR governance root (cipher suite and key lifecycle policy binding)" },
      { label: "JWT Decoder",                    path: "/jwt-decoder",           receipt: "AGGR-CR", why: "AI API bearer token inspection → AGGR-CR identity binding (which actor authorized the AI inference call)" },
    ],
  },
  {
    family: "FAM-DRG · Drone & UAS Governance Bridge",
    gp: "GP-#485–#488 · DRGR/DRBT/DRSW/DRSD",
    icon: <ShieldAlert className="w-5 h-5" />,
    color: "text-red-400 border-red-500/30 bg-red-500/5",
    tagColor: "border-red-500/40 text-red-400",
    link: "/guardianposse-grid/nucleus-drone-isr-gov",
    desc: "Drone and UAS deployment at nuclear or industrial facilities must chain a governance record for every flight authorization. These tools establish the cyber posture, bandwidth profile, and physical risk baseline that DRGR-CR, DRBT-CR, and DRSW-CR seal.",
    tools: [
      { label: "10 CFR 73.54 CDA Screener",    path: "/nuclear-cyber-screener", receipt: "DRGR-CR", why: "Drone GCS and flight control systems are candidate CDAs — DRGR-CR governance root requires CDA determination first" },
      { label: "NIST CSF 2.0 Assessor",         path: "/nist-csf-assessment",   receipt: "DRGR-CR", why: "DE.CM detect function → DRGR-CR (monitoring for unauthorized UAS activity at perimeter)" },
      { label: "IEC 62443 SL Assessor",          path: "/iec62443-sl-assessor",  receipt: "DRBT-CR", why: "Zone/conduit SL for drone RF communication channels → DRBT-CR baseline threat posture for UAS flight operations" },
      { label: "CVSS v3.1 Calculator",           path: "/cvss-calculator",       receipt: "DRBT-CR", why: "GCS firmware vulnerability severity → DRBT-CR baseline threat (unpatched drone controller = elevated DRBT score)" },
      { label: "PQC Bandwidth & Latency",        path: "/pqc-bandwidth",         receipt: "DRSW-CR", why: "ML-DSA signature overhead on drone telemetry link → DRSW-CR software integrity (PQC-signed firmware) feasibility" },
      { label: "HNDL Adversary Cost Model",      path: "/hndl-adversary-cost",   receipt: "DRSW-CR", why: "RF command-link HNDL risk → DRSW-CR drone software governance (quantum-secure C2 link requirement threshold)" },
    ],
  },
  {
    family: "FAM-XD · Cross-Domain Sovereignty",
    gp: "GP-#501–#504 · XDGR/XDBT/XDAS/XDSD",
    icon: <Globe className="w-5 h-5" />,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/5",
    tagColor: "border-emerald-500/40 text-emerald-400",
    link: "/guardianposse-grid/nucleus-cross-domain-ops",
    desc: "FAM-XD is the sovereignty root over all four operational domain roots (Drone, Maritime, VR, ISR). These tools supply the cross-domain posture and operational sovereignty inputs that XDGR-CR, XDBT-CR, XDAS-CR, and XDSD-CR seal annually.",
    tools: [
      { label: "NIST CSF 2.0 Assessor",       path: "/nist-csf-assessment",    receipt: "XDGR-CR", why: "GV.OC / GV.RM governance + risk maturity → XDGR-CR cross-domain operational governance root" },
      { label: "IEC 62443 SL Assessor",        path: "/iec62443-sl-assessor",   receipt: "XDBT-CR", why: "Cross-domain conduit SL → XDBT-CR baseline threat (weakest conduit across all operational domains)" },
      { label: "PQC Migration Roadmap",         path: "/pqc-migration-roadmap",  receipt: "XDAS-CR", why: "CNSA 2.0 migration timeline across all domains → XDAS-CR cross-domain authorization status (algorithm transition audit)" },
      { label: "Crypto-Agility Scorecard",      path: "/crypto-agility-scorecard",receipt: "XDAS-CR", why: "12-dimension PQC maturity across all systems → XDAS-CR (lowest maturity score drives sovereignty authorization level)" },
      { label: "NIST 800-171 Tracker",          path: "/nist-800-171",           receipt: "XDGR-CR", why: "Cross-domain SC + IA practice posture → XDGR-CR (inter-domain identity and communications protection baseline)" },
      { label: "HNDL Adversary Cost Model",     path: "/hndl-adversary-cost",    receipt: "XDBT-CR", why: "Cross-domain HNDL exposure → XDBT-CR baseline threat (adversary cost model for worst-case cross-domain exfil)" },
    ],
  },
  {
    family: "FAM-OC · OT-AI Command Provenance",
    gp: "GP-#516–#519 · AICP/AIBP/AIRS/AIPH",
    icon: <Activity className="w-5 h-5" />,
    color: "text-orange-400 border-orange-500/30 bg-orange-500/5",
    tagColor: "border-orange-500/40 text-orange-400",
    link: "/guardianposse-grid/nucleus-ot-ai-command",
    desc: "FAM-OC creates the first tamper-evident chain binding an AI inference to a physical actuator command in critical infrastructure. These tools supply the cyber posture, AI governance, and regulatory compliance inputs that AICP-CR, AIBP-CR, AIRS-CR, and AIPH-CR seal.",
    tools: [
      { label: "10 CFR 73.54 CDA Screener",      path: "/nuclear-cyber-screener",  receipt: "AICP-CR", why: "CDA determination identifies which AI-assisted control systems require AICP-CR command provenance receipts — CDA status IS the AICP-CR scope input" },
      { label: "NIST AI RMF Governance Scorer",   path: "/nist-ai-rmf",             receipt: "AICP-CR", why: "GOVERN 1.3 accountability tier → AICP-CR governance root (AI system accountability predicate bound to command provenance chain)" },
      { label: "IEC 62443 SL Assessor",           path: "/iec62443-sl-assessor",    receipt: "AIBP-CR", why: "Zone/conduit SL for safety function → AIBP-CR bypass authorization basis (higher SL = stricter bypass technical specification requirements)" },
      { label: "NIST CSF 2.0 Assessor",           path: "/nist-csf-assessment",     receipt: "AIRS-CR", why: "PR.MA maintenance function maturity → AIRS-CR return-to-service governance root (maintenance tier drives restoration authorization requirements)" },
      { label: "NERC CIP-002 Classifier",         path: "/nerc-cip-classifier",     receipt: "AIPH-CR", why: "BES asset High/Medium impact tier → AIPH-CR consequence boundary classification (High BES = safety-significant consequence class)" },
      { label: "CVSS v3.1 Calculator",            path: "/cvss-calculator",         receipt: "AIPH-CR", why: "AI control system vulnerability severity → AIPH-CR consequence risk rating (Critical CVSS = irreversible consequence class override)" },
    ],
  },
  {
    family: "FAM-WG · Watchdog Governance Oracle",
    gp: "GP-#520–#523 · WDGR/WDFI/WDRC/WDAG",
    icon: <RefreshCw className="w-5 h-5" />,
    color: "text-yellow-400 border-yellow-500/30 bg-yellow-500/5",
    tagColor: "border-yellow-500/40 text-yellow-400",
    link: "/guardianposse-grid/nucleus-watchdog-gov",
    desc: "FAM-WG turns the RTOS hardware watchdog timer into a governance oracle. WDGR-CR makes every WDT tick a liveness proof. WDFI-CR forensically captures the failure inception state. WDRC-CR receipts recovery milestones. These tools supply the posture and scope inputs that anchor the watchdog governance chain.",
    tools: [
      { label: "IEC 62443 SL Assessor",           path: "/iec62443-sl-assessor",    receipt: "WDGR-CR", why: "OT zone SL for RTOS control system → WDGR-CR watchdog governance root (SL 3/4 systems require continuous liveness receipting)" },
      { label: "NIST CSF 2.0 Assessor",           path: "/nist-csf-assessment",     receipt: "WDGR-CR", why: "DE.CM detect function maturity → WDGR-CR (continuous monitoring tier drives watchdog CRTA chain frequency policy)" },
      { label: "NERC CIP-002 Classifier",         path: "/nerc-cip-classifier",     receipt: "WDFI-CR", why: "BES impact tier → WDFI-CR failure inception scope (High BES = complete task state snapshot required, not just reset timestamp)" },
      { label: "10 CFR 73.54 CDA Screener",       path: "/nuclear-cyber-screener",  receipt: "WDFI-CR", why: "CDA-qualified RTOS watchdog reset = security event requiring WDFI-CR failure inception receipt under NRC RG 5.71 §4" },
      { label: "NIST 800-171 Tracker",            path: "/nist-800-171",            receipt: "WDRC-CR", why: "MA maintenance practice posture → WDRC-CR recovery governance root (maintenance tier drives recovery milestone receipting requirements)" },
      { label: "CVSS v3.1 Calculator",            path: "/cvss-calculator",         receipt: "WDAG-CR", why: "Vulnerability in RTOS watchdog subsystem → WDAG-CR audit genesis (CVE on WDT service path = critical audit spine entry)" },
    ],
  },
  {
    family: "FAM-PI · Physics-Informed AI Receipt",
    gp: "GP-#524–#527 · PFAI/CLAW/PIAI/PDAI",
    icon: <Layers className="w-5 h-5" />,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/5",
    tagColor: "border-violet-500/40 text-violet-400",
    link: "/guardianposse-grid/nucleus-physics-ai",
    desc: "FAM-PI binds first-principles physics constraints to AI inference receipts. PFAI-CR runs a physics model in parallel and seals the residual. CLAW-CR checks conservation laws before inference. PIAI-CR enforces engineering hard limits. PDAI-CR detects drift. These tools supply the AI governance posture and constraint inputs.",
    tools: [
      { label: "NIST AI RMF Governance Scorer",   path: "/nist-ai-rmf",             receipt: "PFAI-CR", why: "MEASURE 2.5 AI monitoring maturity → PFAI-CR physics residual gate policy (monitoring tier determines residual threshold and logging frequency)" },
      { label: "IEC 62443 SL Assessor",           path: "/iec62443-sl-assessor",    receipt: "CLAW-CR", why: "Zone SL for AI-instrumented OT process → CLAW-CR (SL 3+ = conservation law witness required before AI inference reaches actuator)" },
      { label: "10 CFR 73.54 CDA Screener",       path: "/nuclear-cyber-screener",  receipt: "PIAI-CR", why: "CDA-qualified AI system → PIAI-CR invariant set scope (safety-function AI requires engineering hard limits as formal predicates)" },
      { label: "NERC CIP-002 Classifier",         path: "/nerc-cip-classifier",     receipt: "PIAI-CR", why: "High BES asset under AI control → PIAI-CR invariant set includes voltage/frequency hard limits defined in applicable reliability standards" },
      { label: "Crypto-Agility Scorecard",        path: "/crypto-agility-scorecard", receipt: "PDAI-CR", why: "AI model cipher suite change → PDAI-CR drift trigger (algorithm transition can shift inference distribution, driving physics-drift review)" },
      { label: "NIST 800-171 Tracker",            path: "/nist-800-171",            receipt: "PDAI-CR", why: "SC-practice AI data integrity posture → PDAI-CR drift receipt policy (SI practices set the AI drift monitoring cadence)" },
    ],
  },
];

const GROUPS = [
  {
    family: "FAM-ND · OT Network Defense",
    gp: "GP-#218–#221",
    icon: <Network className="w-5 h-5" />,
    color: "text-red-400 border-red-500/30 bg-red-500/5",
    tagColor: "border-red-500/40 text-red-400",
    link: "/guardianposse-grid/ot-network-defense",
    desc: "Your automation & controls calculations establish the normal baseline. NDR-CR, DMZ-CR, EWT-CR, and ZEF-CR chain evidence when that baseline is violated.",
    tools: [
      { label: "SCADA Tag Register",     path: "/scada-tag-register",     receipt: "NDR-CR",  why: "Tag inventory gives the baseline function-code allowlist per instrument — what FC is normal for each loop" },
      { label: "SCADA Tag Bandwidth",    path: "/scada-tag-bandwidth",    receipt: "ZEF-CR",  why: "Protocol utilization baseline (Mbps/zone) sets the exfiltration fence threshold for ZEF-CR" },
      { label: "Modbus RTU Timing",      path: "/modbus-rtu-timing",      receipt: "NDR-CR",  why: "Scan cycle timing defines what inter-packet gaps are normal — anomalous bursts trigger NDR-CR" },
      { label: "Industrial Ethernet",    path: "/industrial-ethernet",    receipt: "EWT-CR",  why: "Approved east-west flows from PROFINET/EtherNet/IP device map become the EWT-CR pair matrix" },
      { label: "RS-485 Bus Design",      path: "/rs485-bus-design",       receipt: "NDR-CR",  why: "Physical-layer segment topology determines which node addresses are valid — unauthorized addresses trigger NDR-CR" },
      { label: "IEC 62443 SL Assessor",  path: "/iec62443-sl-assessor",   receipt: "FAM-ND",  why: "Security Level assessment maps to the correct NDR/DMZ/EWT/ZEF controls required per zone" },
    ],
  },
  {
    family: "FAM-AC · Authority Continuity",
    gp: "GP-#214–#217",
    icon: <Lock className="w-5 h-5" />,
    color: "text-green-400 border-green-500/30 bg-green-500/5",
    tagColor: "border-green-500/40 text-green-400",
    link: "/guardianposse-grid/pcm-authority-continuity",
    desc: "Compliance assessments and safety system calculations feed the authority chain — policy predicate, delegation scope, and evidence freshness all need engineering inputs.",
    tools: [
      { label: "SIL / PFD Calculator",    path: "/sil-pfd",               receipt: "PAC-CR",  why: "SIL 2/3 determination drives the policy predicate hash — policy change requires SIL re-analysis" },
      { label: "LOPA Calculator",         path: "/lopa",                   receipt: "PAC-CR",  why: "IPL credits define the required SIL — changes to LOPA invalidate the active policy hash" },
      { label: "Alarm Rationalization",   path: "/alarm-rationalization",  receipt: "EEB-CR",  why: "Alarm priority assignments have a required review cycle — EEB-CR seals the freshness window" },
      { label: "PLC I/O Sizing & BOM",    path: "/plc-io-sizing",          receipt: "DSB-CR",  why: "I/O counts determine delegation scope for each controller — scope shrinkage is detected by DSB-CR" },
      { label: "Loop Datasheets",         path: "/loop-datasheets",        receipt: "DSB-CR",  why: "ISA 5.1 loop documentation defines the authorized measurement scope per instrument" },
      { label: "Crypto-Agility Scorecard",path: "/crypto-agility-scorecard",receipt: "ACM-BR", why: "PQC readiness maturity feeds the governance bridge hash for ACM-BR external chain binding" },
    ],
  },
  {
    family: "FAM-AG · AI Governance Evidence",
    gp: "GP-#222–#225",
    icon: <Brain className="w-5 h-5" />,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/5",
    tagColor: "border-violet-500/40 text-violet-400",
    link: "/guardianposse-grid/ai-governance-evidence",
    desc: "AI governance tools provide the regulatory posture inputs that get chained into RDP-CR — closing the gap between AI inference and documented governance compliance.",
    tools: [
      { label: "NIST AI RMF Assessor",     path: "/nist-ai-rmf",              receipt: "RDP-CR",  why: "NIST AI RMF implementation tier feeds directly into the RDP-CR regulatory posture hash" },
      { label: "NIST CSF 2.0 Assessor",    path: "/nist-csf-assessment",      receipt: "MIA-CR",  why: "CSF Govern function maturity validates the model deployment and change management controls for MIA-CR" },
      { label: "PQC Inventory & Math-Map", path: "/pqc-inventory",            receipt: "MIA-CR",  why: "AI inference encryption (TLS) crypto posture is part of the deployment config bound in MIA-CR" },
      { label: "PQC Migration Roadmap",    path: "/pqc-migration-roadmap",    receipt: "RDP-CR",  why: "CNSA 2.0 migration timeline feeds the governance posture hash — plan changes shift the RDP-CR tag" },
      { label: "HNDL Adversary Cost",      path: "/hndl-adversary-cost",      receipt: "RDP-CR",  why: "HNDL risk quantification for AI-generated legal/technical output — feeds governance risk tier" },
      { label: "CFR Part 11 Assessor",     path: "/cfr-part11-assessor",      receipt: "IAR-CR",  why: "21 CFR Part 11 electronic records compliance maps directly to the IAR-CR inference audit requirement" },
    ],
  },
  {
    family: "FAM-R · OT Compliance L2",
    gp: "PCM-OT-III (CNTA)",
    icon: <ShieldCheck className="w-5 h-5" />,
    color: "text-primary border-primary/30 bg-primary/5",
    tagColor: "border-primary/40 text-primary",
    link: "/guardianposse-grid/ot-compliance-l2",
    desc: "The Level 2 segmentation review anchors all OT evidence chains. These tools build the compliance baseline that the PCM chain seals.",
    tools: [
      { label: "IEC 62443 SL Assessor",    path: "/iec62443-sl-assessor",    receipt: "CNTA",    why: "Zone/conduit SL assessment drives the L2 network segmentation baseline sealed by the CNTA receipt" },
      { label: "NIST CSF 2.0 Assessor",    path: "/nist-csf-assessment",     receipt: "CNTA",    why: "Protect/Detect function scores feed the topology compliance posture in the CNTA hash" },
      { label: "Control Valve Cv Sizing",  path: "/control-valve-cv",        receipt: "CNTA",    why: "Control valve assets are L1 field devices — their I/O connections define L1↔L2 firewall scope" },
      { label: "PID Tuning Calculator",    path: "/autospec/pid-tuning",     receipt: "CNTA",    why: "PID loop parameters determine normal process setpoint range — deviations signal control interference" },
      { label: "SIL / PFD Calculator",     path: "/sil-pfd",                 receipt: "CNTA",    why: "SIS layers at L2 boundary must be documented in the zone topology — SIL 2 needs separate SIS network" },
      { label: "SCADA Tag Bandwidth",      path: "/scada-tag-bandwidth",     receipt: "CNTA",    why: "Protocol utilization must fit within approved firewall rule bandwidth — oversizing triggers CNTA drift" },
    ],
  },
  {
    family: "FAM-SP · Special Access Program Evidence",
    gp: "GP-#270–#273",
    icon: <ShieldAlert className="w-5 h-5" />,
    color: "text-red-400 border-red-500/30 bg-red-500/5",
    tagColor: "border-red-500/40 text-red-400",
    link: "/guardianposse-grid/special-access-programs",
    desc: "DoD 5205.07 SAP lifecycle evidence for TS-cleared weapons squadron deployments. FIPS 140-3 gap: browser WebCrypto is non-CMVP — operational deployment requires FIPS-validated module in an accredited SCIF. These tools feed into the PAR-CR access window, NTK-CR purpose binding, and DEB-CR termination requirements.",
    tools: [
      { label: "IEC 62443 SL Assessor",       path: "/iec62443-sl-assessor",   receipt: "PAR-CR", why: "SL requirement maps to SAP program type — SL 3/4 acquisition programs require Vol 3 PAR; intelligence programs require Vol 2 scope" },
      { label: "RTOS SDK Validator",          path: "/rtos-sdk-validator",     receipt: "PAR-CR", why: "RTOS platform classification boundary — whether Nucleus codec runs on a SAP-accredited system determines the PAR program type" },
      { label: "MTBF / MTTR / Availability",  path: "/mtbf-calculator",        receipt: "NTK-CR", why: "Access window duration calibrated to mission MTTR — NTK.5 purpose binding requires specific mission identification" },
      { label: "SCADA Tag Bandwidth",         path: "/scada-tag-bandwidth",    receipt: "NTK-CR", why: "SAP system bandwidth within SCIF — NTK-CR access window aligned to classified Nucleus codec session parameters" },
      { label: "Industrial Ethernet",         path: "/industrial-ethernet",    receipt: "DEB-CR", why: "SCIF network topology at termination — DEB.4 requires all NTK windows closed before debriefing" },
      { label: "Loop Performance Log",        path: "/loop-performance-log",   receipt: "IND-CR", why: "Pre-indoctrination performance baseline — IND.3 program elements include codec performance parameters" },
    ],
  },
  {
    family: "FAM-PQ · Post-Quantum Migration Evidence",
    gp: "GP-#266–#269",
    icon: <Lock className="w-5 h-5" />,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/5",
    tagColor: "border-violet-500/40 text-violet-400",
    link: "/guardianposse-grid/pqc-migration-evidence",
    desc: "NSA CNSA 2.0 migration is coming. These tools define the site-level parameters that feed into the KRT-CR key rotation, EPO-CR epoch transition, ALG-CR fleet completion check, and PQV-CR operational verification receipts.",
    tools: [
      { label: "IEC 62443 SL Assessor",      path: "/iec62443-sl-assessor",   receipt: "KRT-CR", why: "SL requirement drives key rotation authorization policy — SL 3 requires dual-person integrity for KRT-CR issuance" },
      { label: "RTOS SDK Validator",          path: "/rtos-sdk-validator",     receipt: "PQV-CR", why: "RTOS platform ML-DSA-65 library compatibility — determines which platforms can run PQV-CR natively vs. structural proxy" },
      { label: "MTBF / MTTR / Availability",  path: "/mtbf-calculator",        receipt: "EPO-CR", why: "Maintenance window baseline caps epoch transition gap — EPO.3 tolerance derived from site MTTR" },
      { label: "Industrial Ethernet",         path: "/industrial-ethernet",    receipt: "ALG-CR", why: "Fleet topology drives ALG-CR site coverage — unreachable sites during migration window are expected-absent" },
      { label: "SCADA Tag Bandwidth",         path: "/scada-tag-bandwidth",    receipt: "PQV-CR", why: "ML-DSA-65 signature sizes vs. SCADA link bandwidth — PQV-CR challenge-response timing per scan cycle" },
      { label: "Modbus RTU Timing",           path: "/modbus-rtu-timing",      receipt: "EPO-CR", why: "RTU scan cycle timing — EPO-CR epoch transition must be scheduled in a maintenance window between scan cycles" },
    ],
  },
  {
    family: "FAM-SC · Software Supply Chain Evidence",
    gp: "GP-#262–#265",
    icon: <GitBranch className="w-5 h-5" />,
    color: "text-rose-400 border-rose-500/30 bg-rose-500/5",
    tagColor: "border-rose-500/40 text-rose-400",
    link: "/guardianposse-grid/supply-chain-evidence",
    desc: "FAM-NP INS-CR proves the binary arrived intact at the site. These tools define the build parameters that feed upstream into SBM-CR, BLD-CR, SIG-CR, and DEL-CR — sealing the supply chain before the binary reaches the site.",
    tools: [
      { label: "RTOS SDK Validator",         path: "/rtos-sdk-validator",     receipt: "SBM-CR", why: "SDK compatibility matrix feeds the SBOM manifest — RTOS platform libraries are the primary supply chain surface for Nucleus codec" },
      { label: "IEC 62443 SL Assessor",      path: "/iec62443-sl-assessor",   receipt: "SIG-CR", why: "SL requirement drives signing quorum policy — SL 3 requires multi-party signing (minimum 2 required signers in SIG.3)" },
      { label: "Industrial Ethernet",        path: "/industrial-ethernet",    receipt: "DEL-CR", why: "Fleet delivery network topology — DEL-CR registry hop chain maps to the actual delivery path per network segment" },
      { label: "SCADA Tag Bandwidth",        path: "/scada-tag-bandwidth",    receipt: "DEL-CR", why: "Link bandwidth at delivery time — large codebook package delivery timing constraint for DEL-CR window" },
      { label: "MTBF / MTTR / Availability", path: "/mtbf-calculator",        receipt: "BLD-CR", why: "Release cadence driven by MTBF — codebook refresh frequency determines build pipeline trigger rate for BLD-CR" },
      { label: "Modbus RTU Timing",          path: "/modbus-rtu-timing",      receipt: "DEL-CR", why: "Delivery must complete between RTU scan cycles — DEL-CR delivery endpoint timestamp constrained by scan rate" },
    ],
  },
  {
    family: "FAM-AU · Autonomous Update Evidence",
    gp: "GP-#258–#261",
    icon: <RefreshCw className="w-5 h-5" />,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/5",
    tagColor: "border-emerald-500/40 text-emerald-400",
    link: "/guardianposse-grid/autonomous-update",
    desc: "FAM-OP CBK.3 flags stale codebooks. These tools define the update pipeline parameters — package timing, staged rollout topology, validation thresholds, and rollback targets — that feed into UPD-CR, DPU-CR, VAL-CR, and RBK-CR.",
    tools: [
      { label: "MTBF / MTTR / Availability",  path: "/mtbf-calculator",        receipt: "UPD-CR", why: "Codebook refresh interval = f(MTBF) — the CBK-CR stale trigger that initiates the UPD-CR package receipt" },
      { label: "SCADA Tag Bandwidth",          path: "/scada-tag-bandwidth",    receipt: "DPU-CR", why: "Bandwidth headroom during deployment window — DPU-CR staged rollout timing driven by link capacity" },
      { label: "Industrial Ethernet",          path: "/industrial-ethernet",    receipt: "DPU-CR", why: "Fleet network topology — site reachability drives DPU-CR canary deployment sequencing order" },
      { label: "Loop Performance Log",         path: "/loop-performance-log",   receipt: "VAL-CR", why: "Post-update loop baseline comparison — VAL-CR expected update profile includes process performance metrics" },
      { label: "IEC 62443 SL Assessor",        path: "/iec62443-sl-assessor",   receipt: "VAL-CR", why: "SL requirement drives VAL-CR validation strictness — SL 3 requires functional verification, not just version match" },
      { label: "Modbus RTU Timing",            path: "/modbus-rtu-timing",      receipt: "RBK-CR", why: "RTU scan timing alignment — rollback must restore original timestampAlignMs binding in ENC-CR" },
    ],
  },
  {
    family: "FAM-RV · Recovery Verification Evidence",
    gp: "GP-#254–#257",
    icon: <RotateCcw className="w-5 h-5" />,
    color: "text-amber-400 border-amber-500/30 bg-amber-500/5",
    tagColor: "border-amber-500/40 text-amber-400",
    link: "/guardianposse-grid/recovery-verification",
    desc: "FAM-IR declared the incident. These tools define the recovery baselines — remediation verification, restoration profile, gap duration tolerance, and fleet re-convergence thresholds — that feed into REM-CR, RST-CR, CHK-CR, and RCV-CR.",
    tools: [
      { label: "IEC 62443 SL Assessor",       path: "/iec62443-sl-assessor",   receipt: "REM-CR", why: "SL requirement drives approved remediation action types — SL 3 requires engineering change, not just reconfig" },
      { label: "Loop Performance Log",         path: "/loop-performance-log",   receipt: "RST-CR", why: "Post-restoration loop baseline — verifies restored codec is back at pre-incident process performance profile" },
      { label: "SCADA Tag Bandwidth",          path: "/scada-tag-bandwidth",    receipt: "RST-CR", why: "Post-restoration bandwidth profile — verifies network utilization matches DPL-CR deployment baseline" },
      { label: "MTBF / MTTR / Availability",   path: "/mtbf-calculator",        receipt: "CHK-CR", why: "MTTR baseline calibrates expected gap duration — CHK.4 gap exceeding 2×MTTR triggers escalated audit" },
      { label: "Modbus RTU Timing",             path: "/modbus-rtu-timing",      receipt: "RCV-CR", why: "Fleet scan timing alignment — verifies each site's encoder is re-synchronized post-recovery" },
      { label: "Industrial Ethernet",           path: "/industrial-ethernet",    receipt: "RCV-CR", why: "Fleet topology verifies every site that could reach the collector reported its post-recovery state hash" },
    ],
  },
  {
    family: "FAM-OP · Nucleus Codec Operational Evidence",
    gp: "GP-#250–#253",
    icon: <Activity className="w-5 h-5" />,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/5",
    tagColor: "border-emerald-500/40 text-emerald-400",
    link: "/guardianposse-grid/pcm-operational",
    desc: "Nucleus codec is deployed. These tools define the operational baselines — CR profile, codebook refresh schedule, fleet consistency thresholds — that FAM-OP continuously re-seals after every encode window.",
    tools: [
      { label: "SCADA Tag Bandwidth",        path: "/scada-tag-bandwidth",      receipt: "CRD-CR", why: "Historian tag rate and data density → baseline CR profile; compression ratio range for CRD-CR drift bounds" },
      { label: "Loop Performance Log",       path: "/loop-performance-log",     receipt: "CRD-CR", why: "Per-tag process baseline variance → CRD-CR sigma bounds (high-variance process = wider expected CR sigma)" },
      { label: "MTBF / MTTR / Availability", path: "/mtbf-calculator",          receipt: "CBK-CR", why: "Equipment replacement cycle → codebook refresh policy max hours (CBK.3 age-policy binding)" },
      { label: "Modbus RTU Timing",          path: "/modbus-rtu-timing",        receipt: "ENC-CR", why: "Scan cycle timing → ENC-CR timestampAlignMs parameter (codec timestamp alignment to RTU scan rate)" },
      { label: "IEC 62443 SL Assessor",      path: "/iec62443-sl-assessor",     receipt: "FLT-CR", why: "Per-site zone SL requirement → FLT-CR fleet sigma threshold (SL 3 = tighter outlier detection bound)" },
      { label: "Industrial Ethernet",        path: "/industrial-ethernet",      receipt: "FLT-CR", why: "Fleet network topology → FLT-CR site coverage map for expected-present vs. outlier site classification" },
    ],
  },
  {
    family: "FAM-NP · Nucleus Codec Deployment Evidence",
    gp: "GP-#242–#249",
    icon: <Shield className="w-5 h-5" />,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/5",
    tagColor: "border-violet-500/40 text-violet-400",
    link: "/guardianposse-grid/pcm-deployment",
    desc: "Installing Nucleus codec/VeriGate at each distributed OT site. These tools size the telemetry channel, assess the key provisioning algorithm, and calculate the health attestation interval that FAM-NP seals.",
    tools: [
      { label: "SCADA Tag Bandwidth",     path: "/scada-tag-bandwidth",      receipt: "BDL-CR", why: "PCM bundle size and delivery interval → BDL-CR sequenceNumber cadence and MTL-CR session load sizing" },
      { label: "PQC Inventory",           path: "/pqc-inventory",            receipt: "PRV-CR", why: "Post-quantum algorithm readiness → PRV-CR key provisioning algorithm (HMAC-SHA-384 vs ML-DSA-65)" },
      { label: "MTBF / MTTR / Availability",path: "/mtbf-calculator",        receipt: "HLT-CR", why: "Expected instance uptime → HLT-CR attestation interval and health threshold parameters for each site" },
      { label: "Industrial Ethernet",     path: "/industrial-ethernet",      receipt: "MTL-CR", why: "Site-to-collector topology → MTL-CR session entry point and authorized network segment" },
      { label: "HNDL Adversary Cost",     path: "/hndl-adversary-cost",      receipt: "PRV-CR", why: "Harvest Now Decrypt Later cost for site-provisioned keys → PRV-CR key material quantum risk posture" },
      { label: "IEC 62443 SL Assessor",   path: "/iec62443-sl-assessor",     receipt: "MTL-CR", why: "Telemetry conduit SL requirement → MTL-CR cipher suite minimum (SL 3 requires TLS-1.3 + AES-256-GCM)" },
    ],
  },
  {
    family: "FAM-IT · IT/OT Bridge Evidence",
    gp: "GP-#234–#237",
    icon: <Network className="w-5 h-5" />,
    color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/5",
    tagColor: "border-cyan-500/40 text-cyan-400",
    link: "/guardianposse-grid/it-ot-bridge",
    desc: "The IT/OT boundary is the initial-access vector for 70% of OT incidents. These tools build the DMZ posture, identity cross-boundary assessment, and data flow analysis that FAM-IT seals.",
    tools: [
      { label: "IEC 62443 SL Assessor",    path: "/iec62443-sl-assessor",    receipt: "DMZ-CR", why: "L3.5 conduit SL requirement — Target SL vs Achieved SL for the IT/OT boundary conduit sealed by DMZ-CR" },
      { label: "NIST CSF 2.0 Assessor",    path: "/nist-csf-assessment",     receipt: "IAM-CR", why: "PR.AC identity + PR.PT network integrity → IT/OT identity posture score fed into IAM-CR hash" },
      { label: "PQC Inventory & Math-Map", path: "/pqc-inventory",           receipt: "IAM-CR", why: "IT/OT VPN + TLS encryption quantum risk — AD credential HNDL exposure → IAM-CR governance input" },
      { label: "HNDL Adversary Cost",      path: "/hndl-adversary-cost",      receipt: "IAM-CR", why: "Harvest Now Decrypt Later cost for credentials crossing the DMZ — quantum credential risk in IAM-CR posture" },
      { label: "SCADA Tag Bandwidth",      path: "/scada-tag-bandwidth",      receipt: "DXF-CR", why: "Historian replication bandwidth per site → DXF-CR volumeConstraintMbps data exchange fence threshold" },
      { label: "CFR Part 11 Assessor",     path: "/cfr-part11-assessor",      receipt: "DXF-CR", why: "Electronic records crossing IT/OT boundary — 21 CFR Part 11 audit trail requirement for DXF-CR data flows" },
    ],
  },
  {
    family: "FAM-DA · Distributed Architecture",
    gp: "GP-#238–#241",
    icon: <Globe className="w-5 h-5" />,
    color: "text-green-400 border-green-500/30 bg-green-500/5",
    tagColor: "border-green-500/40 text-green-400",
    link: "/guardianposse-grid/distributed-arch",
    desc: "A multi-site OT attack looks like isolated anomalies without cross-site evidence. These tools build the bandwidth, availability, and topology inputs that FAM-DA seals across every site.",
    tools: [
      { label: "SCADA Tag Bandwidth",        path: "/scada-tag-bandwidth",      receipt: "WAN-CR", why: "Historian replication bandwidth per site → WAN-CR maxLatencyMs and circuit capacity bounds" },
      { label: "MTBF / MTTR / Availability", path: "/mtbf-calculator",          receipt: "SIT-CR", why: "Per-site availability target → SIT-CR site criticality tier and distributed failover design input" },
      { label: "Industrial Ethernet",        path: "/industrial-ethernet",       receipt: "WAN-CR", why: "Inter-site EtherNet/IP topology → WAN-CR approved inter-site rules and device topology hash" },
      { label: "IEC 62443 SL Assessor",      path: "/iec62443-sl-assessor",     receipt: "WAN-CR", why: "Per-site zone/conduit SL → WAN conduit SL requirement for MPLS/SD-WAN inter-site links" },
      { label: "Loop Performance Log",       path: "/loop-performance-log",      receipt: "REP-CR", why: "Per-site PID performance baseline — cross-site comparison requires REP-CR to confirm unmodified replication" },
      { label: "Modbus RTU Timing",          path: "/modbus-rtu-timing",         receipt: "SYN-CR", why: "Scan cycle timing requires NTP accuracy within IEEE 1588 PTP bounds → SYN-CR maxDriftMs input" },
    ],
  },
  {
    family: "FAM-CM · Configuration Management",
    gp: "GP-#226–#229",
    icon: <Settings className="w-5 h-5" />,
    color: "text-blue-400 border-blue-500/30 bg-blue-500/5",
    tagColor: "border-blue-500/40 text-blue-400",
    link: "/guardianposse-grid/config-mgmt-evidence",
    desc: "Every authorized change to the approved OT baseline is chained as a receipt. These tools build the configuration snapshot that CFG-CR seals and the performance history that DFT-CR compares against.",
    tools: [
      { label: "Loop Datasheets",        path: "/loop-datasheets",      receipt: "CFG-CR", why: "ISA 5.1 loop documentation — tag number, range, calibration → approved instrument configuration snapshot" },
      { label: "SCADA Tag Register",     path: "/scada-tag-register",   receipt: "CFG-CR", why: "I/O address, protocol, engineering range — the approved tag assignment table that CFG-CR configHash covers" },
      { label: "PLC I/O Sizing & BOM",   path: "/plc-io-sizing",        receipt: "CFG-CR", why: "Rack count, card BOM, ISA-5.4 spare % — hardware configuration baseline committed at approval tick" },
      { label: "Motor & Drive Assets",   path: "/motor-drive-assets",   receipt: "CFG-CR", why: "Motor nameplate, FLA, VFD, PM schedule — drive asset configuration baseline sealed by CFG-CR" },
      { label: "Loop Performance Log",   path: "/loop-performance-log", receipt: "DFT-CR", why: "PID loop check history — SP vs PV, IAE, oscillation flag → drift signal before next NERC CIP-010 scan" },
      { label: "Industrial Ethernet",    path: "/industrial-ethernet",  receipt: "CFG-CR", why: "EtherNet/IP · PROFINET device topology — network switch configuration baseline for CHG-CR delta tracking" },
    ],
  },
  {
    family: "FAM-IR · Incident Response",
    gp: "GP-#230–#233",
    icon: <Siren className="w-5 h-5" />,
    color: "text-orange-400 border-orange-500/30 bg-orange-500/5",
    tagColor: "border-orange-500/40 text-orange-400",
    link: "/guardianposse-grid/incident-response-evidence",
    desc: "From detection tick to RCA closure — each IR phase receipted. These tools feed severity classification, containment scope, and root cause methodology into the INC-CR / CTN-CR / RCA-CR chain.",
    tools: [
      { label: "MTBF / MTTR / Availability", path: "/mtbf-calculator",        receipt: "INC-CR", why: "Component MTBF drives SEV tier — SIL 2 boundary component failure → SEV-1-CRITICAL classification input" },
      { label: "OEE Dashboard",              path: "/oee-dashboard",           receipt: "INC-CR", why: "Availability × Performance × Quality deviation → early process abnormality signal for INC-CR detection method" },
      { label: "HAZOP Worksheet",            path: "/hazop-worksheet",         receipt: "RCA-CR", why: "IEC 61882 guideword analysis → structured contributing factor enumeration committed in RCA-CR hash" },
      { label: "Bow-Tie Risk Analyzer",      path: "/bow-tie-analyzer",        receipt: "RCA-CR", why: "Threat → top event → consequence causal chain → root cause narrative for RCA-CR root cause hash" },
      { label: "Alarm Rationalization",      path: "/alarm-rationalization",   receipt: "RCA-CR", why: "ISA-18.2 alarm worksheet — was the detection alarm correctly configured? → RCA-CR contributing factor" },
      { label: "PLC I/O Sizing & BOM",       path: "/plc-io-sizing",           receipt: "CTN-CR", why: "Rack/card inventory → exact I/O isolation scope for CTN-CR target asset hash (no over-containment)" },
    ],
  },
];

// ─── Integration seam diagram ──────────────────────────────────────────────

const SEAM_STEPS = [
  { step: "1", label: "Engineer runs calc",        desc: "Baseline parameters established — SIL level, tag bandwidth, approved east-west pairs, NIST AI RMF tier.", color: "bg-muted-foreground" },
  { step: "2", label: "Parameters feed PCM input", desc: "Calc output becomes the MIA/IAR/NDR/ZEF receipt input — allowlist, threshold, policy hash, posture hash.", color: "bg-primary" },
  { step: "3", label: "HMAC receipt issued",       desc: "WebCrypto HMAC-SHA-256 chains the evidence — tamper-evident, runs in browser, no server required.", color: "bg-primary" },
  { step: "4", label: "Chain anchored",            desc: "Receipt tag chains to prevTag — any post-hoc modification diverges the entire downstream chain.", color: "bg-primary" },
  { step: "5", label: "ACM-BR bridge",             desc: "Final receipt binds to Authority Continuity bridge hash — external SOC or governance layer connects here.", color: "bg-green-500" },
];

// ─── Page ──────────────────────────────────────────────────────────────────

export default function PcmEvidenceConnector() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            PCM Evidence Chain · Guardian Posse, LLC
          </span>
          <a href="/guardianposse-grid" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">
            Guardian Posse Platform →
          </a>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-14">

        {/* Hero */}
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
              Engineering Calculations → PCM Evidence Chain
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            PCM Evidence<br />
            <span className="text-primary">Connector</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl leading-relaxed italic font-serif mb-6">
            Your engineering calculations are the evidence inputs. The PCM chain receipts seal them — tamper-evident, timestamped, and unchainable from any previous clean state.
          </p>
          <div className="border border-border/60 rounded-lg p-5 bg-background/40 max-w-2xl">
            <p className="text-sm text-foreground leading-relaxed">
              Every PCM receipt family on the Guardian Posse platform starts with an engineering baseline.
              This page maps the Kojie-Tools calculators to the specific receipt that chains their output —
              so the engineering work and the compliance evidence stay in lockstep.
            </p>
          </div>
        </div>

        {/* Integration seam */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">How the connection works</p>
          <div className="flex flex-col md:flex-row gap-0">
            {SEAM_STEPS.map((s, i) => (
              <div key={s.step} className="flex md:flex-col items-center md:items-start flex-1 gap-3 md:gap-2">
                <div className="flex items-center gap-3 md:gap-0 md:flex-col md:items-start">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-mono font-bold text-background shrink-0 ${s.color}`}>{s.step}</div>
                  {i < SEAM_STEPS.length - 1 && (
                    <div className="hidden md:block w-full h-px border-t border-dashed border-border/60 mt-4 mx-2" />
                  )}
                </div>
                <div className="flex-1 md:mt-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-foreground font-bold mb-1">{s.label}</div>
                  <div className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s.desc}</div>
                </div>
                {i < SEAM_STEPS.length - 1 && <ArrowRight className="w-4 h-4 text-border shrink-0 hidden md:block rotate-0 mt-4" />}
              </div>
            ))}
          </div>
        </section>

        {/* Nucleus Bridge Families — new section */}
        <section className="mb-14">
          <div className="flex items-center gap-3 mb-6 pb-3 border-b border-primary/20">
            <div className="w-2 h-2 rounded-full bg-primary" />
            <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-primary">
              Nucleus Bridge Families — Full Stack (GP-#465–#504)
            </p>
          </div>
          <div className="space-y-10">
            {NUCLEUS_BRIDGE_GROUPS.map(g => (
              <div key={g.family}>
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <div className="flex items-center gap-3">
                    <div className={`${g.color} border rounded p-1.5`}>{g.icon}</div>
                    <div>
                      <div className="text-sm font-mono uppercase tracking-widest font-bold text-foreground">{g.family}</div>
                      <div className="text-[10px] font-mono text-muted-foreground">{g.gp}</div>
                    </div>
                  </div>
                  <a href={g.link} className={`text-[10px] font-mono uppercase tracking-widest border rounded px-3 py-1.5 hover:bg-primary/10 transition-colors ${g.tagColor}`}>
                    View chain page <ExternalLink className="w-3 h-3 inline ml-1" />
                  </a>
                </div>
                <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{g.desc}</p>
                <div className="grid md:grid-cols-2 gap-3">
                  {g.tools.map(t => (
                    <a key={t.path} href={t.path}
                      className="group border border-border/60 rounded-lg p-4 hover:border-primary/40 hover:bg-primary/5 transition-all block">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{t.label}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[9px] font-mono border rounded px-1.5 py-0.5 ${g.tagColor}`}>{t.receipt}</span>
                          <ExternalLink className="w-3 h-3 text-muted-foreground" />
                        </div>
                      </div>
                      <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.why}</p>
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Legacy PCM Evidence Families */}
        <section className="space-y-10 mb-14">
          <div className="flex items-center gap-3 mb-2 pb-3 border-b border-border/40">
            <div className="w-2 h-2 rounded-full bg-muted-foreground/40" />
            <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/70">
              Core PCM Evidence Families — Nucleus Codec & OT Stack
            </p>
          </div>
          {GROUPS.map(g => (
            <div key={g.family}>
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <div className={`${g.color} border rounded p-1.5`}>{g.icon}</div>
                  <div>
                    <div className="text-sm font-mono uppercase tracking-widest font-bold text-foreground">{g.family}</div>
                    <div className="text-[10px] font-mono text-muted-foreground">{g.gp}</div>
                  </div>
                </div>
                <a href={g.link} className={`text-[10px] font-mono uppercase tracking-widest border rounded px-3 py-1.5 hover:bg-primary/10 transition-colors ${g.tagColor}`}>
                  View chain page <ExternalLink className="w-3 h-3 inline ml-1" />
                </a>
              </div>

              <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{g.desc}</p>

              <div className="grid md:grid-cols-2 gap-3">
                {g.tools.map(t => (
                  <a key={t.path} href={t.path}
                    className="group border border-border/60 rounded-lg p-4 hover:border-primary/40 hover:bg-primary/5 transition-all block">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{t.label}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-[9px] font-mono border rounded px-1.5 py-0.5 ${g.tagColor}`}>{t.receipt}</span>
                        <ExternalLink className="w-3 h-3 text-muted-foreground" />
                      </div>
                    </div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.why}</p>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* Footer CTA */}
        <section className="border-t border-border/60 pt-8">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Start with a chain page</p>
          <div className="flex flex-wrap gap-3">
            {[
              { label: "OT Network Defense",    href: "/guardianposse-grid/ot-network-defense",    color: "border-red-500/40 text-red-400" },
              { label: "OT Compliance L2",      href: "/guardianposse-grid/ot-compliance-l2",      color: "border-primary/40 text-primary" },
              { label: "Authority Continuity",   href: "/guardianposse-grid/pcm-authority-continuity", color: "border-green-500/40 text-green-400" },
              { label: "AI Governance Evidence", href: "/guardianposse-grid/ai-governance-evidence",   color: "border-violet-500/40 text-violet-400" },
              { label: "Guardian Posse QS",      href: "/guardian-qs",                         color: "border-border text-muted-foreground" },
            ].map(c => (
              <a key={c.href} href={c.href}
                className={`border rounded px-4 py-2 font-mono uppercase tracking-widest text-[10px] hover:bg-primary/5 transition-colors ${c.color}`}>
                {c.label} →
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
