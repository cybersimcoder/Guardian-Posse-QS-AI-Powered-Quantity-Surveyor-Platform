// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Regulatory Composition Score (RCS)
//
//  The BEM scoring layer measures WHETHER a candidate has the right keywords.
//  RCS measures HOW DEEPLY their experience chains through the regulatory
//  requirement tree for their target discipline.
//
//  Inspiration: the PCM (Patent-Composition Map) model applied to human
//  capital. A candidate whose background composes IEC 62443-2-1 →
//  IEC 62443-3-3 → NERC CIP-007 → CMMC L2 is qualitatively different from
//  one with only "IEC 62443" as a keyword — they bridge across the standard
//  hierarchy, which is the profile of an implementer, not just a reader.
//
//  Algorithm (deterministic, no LLM):
//   1. For each node in the discipline's regulatory tree, check if any of
//      its `tokens` appear as substrings of the candidate's tag set.
//   2. Matched nodes contribute their `weight` to the base score.
//   3. For each parent-child pair where BOTH are matched → chain bonus
//      (child weight × CHAIN_MULTIPLIER extra credit).
//   4. Normalize raw score against the maximum possible weight → 0-100.
//   5. Assign depth tier based on normalized score.
//   6. Return: score, depth, covered IDs, bridged chains, top gaps.
//
//  Pure module — no DB, no I/O, no LLMs. Deterministic and cheap.
// ─────────────────────────────────────────────────────────────────────────────

export interface RegulatoryNode {
  id: string;
  label: string;
  /** Lowercase substrings to match against candidate tags. */
  tokens: string[];
  /** Parent node ID — undefined for roots. */
  parent?: string;
  /** Relative importance weight (1–5). Used for gap prioritization. */
  weight: number;
}

export type RegDepthTier = "none" | "surface" | "practitioner" | "expert" | "authority";

export interface RegChainResult {
  name: string;
  covered: number;
  total: number;
  complete: boolean;
  coveredLabels: string[];
}

export interface RegulatoryResult {
  /** 0–100 normalized score. */
  score: number;
  depth: RegDepthTier;
  /** Node IDs that matched. */
  covered: string[];
  /** Chain names where parent + ≥1 child were both covered. */
  bridged: string[];
  /** Top uncovered nodes sorted by weight desc. Max 5 returned. */
  gaps: Array<{ id: string; label: string; weight: number }>;
  /** Per-chain summary. */
  chains: RegChainResult[];
}

// Bonus multiplier applied to a child node's weight when its parent is also
// covered. Rewards demonstrated depth, not just breadth.
const CHAIN_MULTIPLIER = 0.4;

// Depth thresholds as fractions of max possible score (after chain bonuses).
const DEPTH_THRESHOLDS: Array<{ min: number; tier: RegDepthTier }> = [
  { min: 70, tier: "authority" },
  { min: 50, tier: "expert" },
  { min: 30, tier: "practitioner" },
  { min: 12, tier: "surface" },
  { min: 0,  tier: "none" },
];

// ── Regulatory trees per discipline ──────────────────────────────────────────

const TREES: Record<string, RegulatoryNode[]> = {

  "nuclear-dd": [
    { id: "10cfr20",     label: "10 CFR Part 20",       weight: 5, tokens: ["10cfr20","10 cfr 20","10cfr part 20","cfr 20","radiation protection"] },
    { id: "alara",       label: "ALARA",                 weight: 4, tokens: ["alara","as low as reasonably achievable"], parent: "10cfr20" },
    { id: "marssim",     label: "MARSSIM",               weight: 5, tokens: ["marssim","multi-agency radiation survey"], parent: "10cfr20" },
    { id: "dcgl",        label: "DCGL",                  weight: 4, tokens: ["dcgl","derived concentration guideline","derived guideline"], parent: "marssim" },
    { id: "fss",         label: "Final Status Survey",   weight: 4, tokens: ["fss","final status survey","fss planning","final survey"], parent: "marssim" },
    { id: "nureg1757",   label: "NUREG-1757",            weight: 4, tokens: ["nureg-1757","nureg 1757","1757"], parent: "10cfr20" },
    { id: "ltp",         label: "License Termination",   weight: 3, tokens: ["ltp","license termination plan","license termination"], parent: "nureg1757" },
    { id: "10cfr50dd",   label: "10 CFR 50.82",          weight: 4, tokens: ["10cfr50.82","10 cfr 50.82","50.82","decommission"], parent: "10cfr20" },
    { id: "cercla",      label: "CERCLA",                weight: 3, tokens: ["cercla","superfund","comprehensive environmental"] },
    { id: "rcra",        label: "RCRA",                  weight: 3, tokens: ["rcra","resource conservation"], parent: "cercla" },
    { id: "doe413",      label: "DOE O 413.3B",          weight: 3, tokens: ["doe o 413","413.3b","413.3","doe order 413"] },
    { id: "hazwoper",    label: "HAZWOPER",              weight: 3, tokens: ["hazwoper","osha 1910.120","hazardous waste operations"] },
    { id: "10cfr835",    label: "10 CFR Part 835",       weight: 3, tokens: ["10cfr835","10 cfr 835","cfr 835","doe radiation protection"] },
    { id: "doestd1098",  label: "DOE-STD-1098",          weight: 3, tokens: ["doe-std-1098","doestd1098","doe std 1098","radiological control manual"], parent: "10cfr835" },
  ],

  "reactor-engineering": [
    { id: "10cfr50",     label: "10 CFR Part 50",        weight: 5, tokens: ["10cfr50","10 cfr 50","cfr part 50","reactor licensing","10 cfr part 50"] },
    { id: "10cfr50a",    label: "10 CFR 50 App A (GDC)", weight: 4, tokens: ["gdc","general design criteria","appendix a","app a"], parent: "10cfr50" },
    { id: "10cfr50b",    label: "10 CFR 50 App B (QA)",  weight: 4, tokens: ["appendix b","app b","10 cfr 50 app b","quality assurance criteria"], parent: "10cfr50" },
    { id: "nqa1",        label: "NQA-1",                 weight: 4, tokens: ["nqa-1","nqa1","ansi/ans-3.9","nuclear quality assurance"], parent: "10cfr50b" },
    { id: "rg1200",      label: "NRC Reg Guide 1.200",   weight: 3, tokens: ["rg 1.200","reg guide 1.200","1.200","code of record"], parent: "10cfr50" },
    { id: "ieee603",     label: "IEEE 603",              weight: 4, tokens: ["ieee 603","ieee-603","ieee603","safety systems criteria"] },
    { id: "ansiAns",     label: "ANSI/ANS Standards",    weight: 3, tokens: ["ansi/ans","ansi ans","ans 51","ans 54","ans 57"] },
    { id: "10cfr50dot59", label: "10 CFR 50.59",         weight: 3, tokens: ["50.59","10cfr50.59","ufsar","final safety analysis"], parent: "10cfr50" },
    { id: "fsar",        label: "FSAR / Updated UFSAR",  weight: 3, tokens: ["fsar","ufsar","safety analysis report","design basis"], parent: "10cfr50.59" },
    { id: "asme",        label: "ASME NQA / Section III",weight: 3, tokens: ["asme nqa","asme section iii","asme iii","asme code","asme nuca"] },
  ],

  "instrumentation-controls": [
    { id: "iec61511",    label: "IEC 61511 (Process SIS)",weight: 5, tokens: ["iec 61511","iec-61511","iec61511","process safety","functional safety process"] },
    { id: "isa84",       label: "ISA-84 (SIS)",           weight: 4, tokens: ["isa-84","isa84","isa 84","safety instrumented system","sis design"], parent: "iec61511" },
    { id: "sil",         label: "SIL Assessment",         weight: 4, tokens: ["sil","safety integrity level","sil verification","sil assessment","silcalc"], parent: "iec61511" },
    { id: "hazop",       label: "HAZOP",                  weight: 4, tokens: ["hazop","hazard and operability","hazard operability"], parent: "iec61511" },
    { id: "lopa",        label: "LOPA",                   weight: 3, tokens: ["lopa","layer of protection","protection layer analysis"], parent: "iec61511" },
    { id: "ieee603",     label: "IEEE 603 (Nuclear I&C)", weight: 4, tokens: ["ieee 603","ieee-603","nuclear i&c","nuclear safety systems"] },
    { id: "nureg6303",   label: "NUREG-6303",             weight: 3, tokens: ["nureg-6303","nureg 6303","i&c upgrade"], parent: "ieee603" },
    { id: "isa51",       label: "ISA-51.1",               weight: 3, tokens: ["isa-51","isa 51","isa51","process instrumentation symbols"] },
    { id: "iec61508",    label: "IEC 61508 (Root FS)",    weight: 4, tokens: ["iec 61508","iec-61508","iec61508","functional safety management"] },
    { id: "dicsc",       label: "DCS / SCADA Standards",  weight: 3, tokens: ["dcs","distributed control","scada","plc safety","eddl","hart"] },
  ],

  "radiation-protection": [
    { id: "10cfr20",     label: "10 CFR Part 20",         weight: 5, tokens: ["10cfr20","10 cfr 20","cfr 20","occupational dose"] },
    { id: "10cfr835",    label: "10 CFR Part 835",        weight: 4, tokens: ["10cfr835","10 cfr 835","cfr 835","doe radiation"], parent: "10cfr20" },
    { id: "doestd1098",  label: "DOE-STD-1098",           weight: 4, tokens: ["doe-std-1098","doestd1098","doe std 1098","rcm manual"], parent: "10cfr835" },
    { id: "alara",       label: "ALARA Programme",        weight: 4, tokens: ["alara","as low as reasonably achievable","radiation as low"] },
    { id: "icrp103",     label: "ICRP 103",               weight: 3, tokens: ["icrp","icrp 103","icrp103","effective dose limit","equivalent dose"] },
    { id: "nuppHPS",     label: "ANSI/HPS N13 Series",    weight: 3, tokens: ["ansi/hps","hps n13","n13.","ansi n13","health physics society"] },
    { id: "hpgea",       label: "HPGE / Gamma Spec",      weight: 3, tokens: ["hpge","hpgea","gamma spec","gamma spectrometry","germanium detector"] },
    { id: "lsc",         label: "LSC / Liquid Scint.",    weight: 2, tokens: ["lsc","liquid scintillation","beckman"] },
    { id: "dosimetry",   label: "Dosimetry Systems",      weight: 3, tokens: ["dosimetry","tld","osld","electronic dosimeter","dosimetry system"] },
    { id: "radcon",      label: "RadCon / HP Tech",       weight: 3, tokens: ["radcon","rad-con","hp tech","health physics tech","radiological control tech"] },
  ],

  "ics-cybersecurity": [
    { id: "iec62443",    label: "IEC 62443 Series",       weight: 5, tokens: ["iec 62443","iec-62443","iec62443","isa/iec 62443","iec62443"] },
    { id: "iec62443-2-1",label: "IEC 62443-2-1 (CSMS)",  weight: 4, tokens: ["62443-2-1","62443 2-1","csms","cyber security management system","62443-2"], parent: "iec62443" },
    { id: "iec62443-3-3",label: "IEC 62443-3-3 (SR)",    weight: 5, tokens: ["62443-3-3","62443 3-3","security requirements sr","sl-2","sl-3","security level 2"], parent: "iec62443-2-1" },
    { id: "iec62443-4-2",label: "IEC 62443-4-2 (CR)",    weight: 3, tokens: ["62443-4-2","62443 4-2","component requirements cr","edsa"], parent: "iec62443-3-3" },
    { id: "nistcsf",     label: "NIST CSF 2.0",           weight: 4, tokens: ["nist csf","nist framework","cybersecurity framework","csf 2.0","csf 1.1"] },
    { id: "sp80082",     label: "NIST SP 800-82",         weight: 4, tokens: ["sp 800-82","sp800-82","800-82","ics security guide","ot security guide"], parent: "nistcsf" },
    { id: "sp80053",     label: "NIST SP 800-53",         weight: 3, tokens: ["sp 800-53","sp800-53","800-53","security controls catalog"], parent: "nistcsf" },
    { id: "nerccip",     label: "NERC CIP",               weight: 4, tokens: ["nerc cip","nerc-cip","nerccip","bulk electric system"] },
    { id: "nerccip007",  label: "NERC CIP-007",           weight: 3, tokens: ["cip-007","cip 007","cip007","systems security management"], parent: "nerccip" },
    { id: "nerccip010",  label: "NERC CIP-010",           weight: 3, tokens: ["cip-010","cip 010","cip010","configuration management"], parent: "nerccip" },
    { id: "nerccip013",  label: "NERC CIP-013",           weight: 3, tokens: ["cip-013","cip 013","cip013","supply chain cyber"], parent: "nerccip" },
    { id: "10cfr7354",   label: "10 CFR 73.54",           weight: 4, tokens: ["73.54","10cfr73.54","10 cfr 73.54","nuclear cyber","reactor cyber","cyber security program"] },
    { id: "cmmc",        label: "CMMC L2",                weight: 3, tokens: ["cmmc","cybersecurity maturity model","cmmc level 2","cmmc l2","cmmc 2.0"] },
    { id: "purduemodel", label: "Purdue Model / ISA-95",  weight: 3, tokens: ["purdue","isa-95","isa 95","isa95","ot network architecture","level 0","level 1"] },
  ],

  "project-controls": [
    { id: "ansieia748",  label: "ANSI/EIA-748 (EVMS)",    weight: 5, tokens: ["ansi/eia-748","eia-748","eia 748","evms","earned value management system"] },
    { id: "evms",        label: "Earned Value Mgt",       weight: 5, tokens: ["earned value","evm","evms","cpi","spi","acwp","bcwp","bcws"], parent: "ansieia748" },
    { id: "p6",          label: "Primavera P6",           weight: 4, tokens: ["primavera","p6","oracle p6","p6 professional","primavera p6"] },
    { id: "aace",        label: "AACE International",     weight: 4, tokens: ["aace","association for advancement","aace international","aace certified"] },
    { id: "aace18r",     label: "AACE 18R-97 Estimate",   weight: 3, tokens: ["18r-97","18r97","class 1","class 2","class 3","class 4","cost estimate class"], parent: "aace" },
    { id: "doe413",      label: "DOE O 413.3B (CD gates)",weight: 4, tokens: ["doe o 413","413.3b","413.3","cd-0","cd-1","cd-2","critical decision"] },
    { id: "pmp",         label: "PMP / PMI Standards",    weight: 3, tokens: ["pmp","pmi","pmbok","project management professional","pmbok guide"] },
    { id: "idc",         label: "IDC / IMS",              weight: 3, tokens: ["integrated master schedule","ims","integrated baseline review","ibr","idc"] },
    { id: "costEngr",    label: "Cost Engineering / WBS", weight: 3, tokens: ["cost engineering","wbs","work breakdown structure","cost estimating","parametric cost"] },
    { id: "riskMgmt",    label: "Risk Management",        weight: 3, tokens: ["risk register","risk matrix","monte carlo","risk quantification","contingency reserve"] },
  ],

  "embedded-rtos": [
    { id: "do178c",      label: "DO-178C",                weight: 5, tokens: ["do-178c","do 178c","do178c","airborne software","avionics software"] },
    { id: "do330",       label: "DO-330 (Tool Qual.)",    weight: 3, tokens: ["do-330","do 330","do330","tool qualification"], parent: "do178c" },
    { id: "do278a",      label: "DO-278A (Ground)",       weight: 3, tokens: ["do-278a","do 278a","do278a","ground-based software"], parent: "do178c" },
    { id: "iec61508",    label: "IEC 61508 (FS Root)",    weight: 5, tokens: ["iec 61508","iec-61508","iec61508","functional safety","fs management"] },
    { id: "iso26262",    label: "ISO 26262 (Automotive)", weight: 3, tokens: ["iso 26262","iso26262","iso-26262","asil","automotive safety"], parent: "iec61508" },
    { id: "iec62061",    label: "IEC 62061 (Machinery)",  weight: 3, tokens: ["iec 62061","iec-62061","iec62061","machinery safety"], parent: "iec61508" },
    { id: "milstd882",   label: "MIL-STD-882",            weight: 4, tokens: ["mil-std-882","mil std 882","milstd882","system safety","mishap risk"] },
    { id: "misra",       label: "MISRA C / C++",          weight: 4, tokens: ["misra","misra-c","misra c","misra c++","misra 2012"] },
    { id: "fips140",     label: "FIPS 140-3",             weight: 3, tokens: ["fips 140","fips-140","fips140","cmvp","cryptographic module"] },
    { id: "cnsa20",      label: "CNSA 2.0",               weight: 2, tokens: ["cnsa 2.0","cnsa2.0","cnsa","post-quantum","pqc"], parent: "fips140" },
    { id: "dod8570",     label: "DoD 8570 / 8140",        weight: 3, tokens: ["dod 8570","dod-8570","8570","dod 8140","iat","iam level"] },
    { id: "secboot",     label: "Secure Boot / Trust",    weight: 3, tokens: ["secure boot","measured boot","root of trust","tpm","attestation"] },
  ],

  // ── Cloud & Information Security ─────────────────────────────────────────
  // ISO/IEC 27002:2022 completely replaced the 2013 edition (Feb 2022):
  //   114 controls in 14 domains → 93 controls in 4 themes, 11 net new.
  // SOC 2 TSC alignment: CC6↔5.15–5.18 (access), CC7↔8.15–8.16 (monitoring),
  // CC8↔8.32 (change mgmt), A1↔5.30 (ICT continuity), PI1↔8.9 (config mgmt).
  "cloud-infosec": [
    { id: "iso27001-2022", label: "ISO/IEC 27001:2022 (ISMS)",  weight: 5, tokens: ["iso 27001","iso/iec 27001","27001","information security management","isms","isms scope","statement of applicability","soa"] },
    { id: "iso27002-2022", label: "ISO/IEC 27002:2022",          weight: 5, tokens: ["iso 27002","iso/iec 27002","27002","information security controls","code of practice","27002:2022","iso27002"], parent: "iso27001-2022" },
    { id: "27002-5-23",    label: "27002 §5.23 Cloud Services",  weight: 5, tokens: ["5.23","cloud services security","cloud isms","cloud information security","shared responsibility","cloud exit","cloud residency"], parent: "iso27002-2022" },
    { id: "27002-5-7",     label: "27002 §5.7 Threat Intel",     weight: 3, tokens: ["5.7","threat intelligence","threat intel","threat analysis","threat feeds"], parent: "iso27002-2022" },
    { id: "27002-5-30",    label: "27002 §5.30 ICT Continuity",  weight: 3, tokens: ["5.30","ict readiness","ict continuity","business continuity ict","bcp ict"], parent: "iso27002-2022" },
    { id: "27002-8-12",    label: "27002 §8.12 DLP",             weight: 3, tokens: ["8.12","data leakage","dlp","data loss prevention","sensitive data egress"], parent: "iso27002-2022" },
    { id: "27002-8-28",    label: "27002 §8.28 Secure Coding",   weight: 3, tokens: ["8.28","secure coding","secure development","owasp top 10","vulnerability scanning","sast"], parent: "iso27002-2022" },
    { id: "soc2-tsc",      label: "SOC 2 Type II (TSC)",         weight: 5, tokens: ["soc 2","soc2","aicpa","trust services criteria","tsc","type ii","soc 2 report","service organization"] },
    { id: "soc2-cc6",      label: "SOC 2 CC6 Logical Access",    weight: 4, tokens: ["cc6","cc6.1","cc6.2","cc6.3","logical access","least privilege","access provisioning"], parent: "soc2-tsc" },
    { id: "soc2-cc7",      label: "SOC 2 CC7 System Ops",        weight: 4, tokens: ["cc7","cc7.1","cc7.2","cc7.3","cc7.4","cc7.5","system operations","incident response soc","anomaly detection"], parent: "soc2-tsc" },
    { id: "soc2-cc8",      label: "SOC 2 CC8 Change Mgmt",       weight: 3, tokens: ["cc8","cc8.1","change management","change control soc2","deployment approvals"], parent: "soc2-tsc" },
    { id: "soc2-a1",       label: "SOC 2 A1 Availability",       weight: 3, tokens: ["a1","a1.1","a1.2","a1.3","availability criterion","uptime sla","redundancy"], parent: "soc2-tsc" },
    { id: "csa-ccm",       label: "CSA Cloud Controls Matrix",   weight: 3, tokens: ["csa ccm","cloud controls matrix","cloud security alliance","ccm 4.0","cloud assurance"] },
    { id: "fedramp-mod",   label: "FedRAMP Moderate",            weight: 4, tokens: ["fedramp","fedramp moderate","fedramp authorized","ato fedramp","federal risk authorization management"] },
    { id: "nistcsf-gov",   label: "NIST CSF 2.0 (GOVERN)",       weight: 3, tokens: ["nist csf","csf 2.0","csf govern","cybersecurity framework","csf 1.1","csf identify","csf protect","csf detect"], parent: "soc2-tsc" },
    { id: "gdpr-art32",    label: "GDPR Art. 32 (Security)",     weight: 3, tokens: ["gdpr","art 32","article 32","security of processing","gdpr security","technical organisational measures","tom"] },
  ],

  "satellite-leo": [
    { id: "milstd1553",  label: "MIL-STD-1553",           weight: 4, tokens: ["mil-std-1553","mil std 1553","1553","avionics data bus"] },
    { id: "ecss",        label: "ECSS Standards",         weight: 3, tokens: ["ecss","european cooperation","ecss-e","ecss-q"] },
    { id: "nasastd7009", label: "NASA-STD-7009",          weight: 3, tokens: ["nasa-std-7009","nasa std 7009","7009","models and simulations"] },
    { id: "cmmc",        label: "CMMC L2 (Government)",   weight: 4, tokens: ["cmmc","cybersecurity maturity model","cmmc l2","cmmc 2.0","cmmc level 2"] },
    { id: "do178c",      label: "DO-178C (Space/Defense)",weight: 4, tokens: ["do-178c","do 178c","do178c","airborne software","space software"] },
    { id: "iturR",       label: "ITU-R (Radio Freq.)",    weight: 3, tokens: ["itu-r","itu r","itur","radio frequency","spectrum coordination","spectrum"] },
    { id: "ttc",         label: "TT&C / Link Budget",     weight: 4, tokens: ["tt&c","ttc","link budget","ground station","telemetry command","tracking"] },
    { id: "gnc",         label: "GNC / AOCS",             weight: 4, tokens: ["gnc","aocs","attitude control","guidance navigation","orbit determination"] },
    { id: "starlinkClass",label: "CMMC L3 (Classified)", weight: 3, tokens: ["cmmc level 3","cmmc l3","controlled unclassified","starshield","cui"], parent: "cmmc" },
    { id: "nasanss1740", label: "NASA NSS 1740",          weight: 2, tokens: ["nss 1740","nss1740","orbital debris mitigation","space debris"] },
    { id: "smad",        label: "SMAD / SMAP",            weight: 3, tokens: ["smad","space mission analysis","smap","smallsat","cubesat","6u","12u"] },
  ],
};

// ── Core scoring function ─────────────────────────────────────────────────────

/**
 * Compute the Regulatory Composition Score for a candidate.
 *
 * @param candidateTags  Lowercased tag set already extracted from the candidate's profile.
 * @param disciplineId   One of the TREES keys (e.g. "ics-cybersecurity").
 * @returns              RegulatoryResult or null if discipline has no tree defined.
 */
export function computeRegulatoryComposition(
  candidateTags: readonly string[],
  disciplineId: string,
): RegulatoryResult | null {
  const tree = TREES[disciplineId];
  if (!tree || tree.length === 0) return null;

  const tagHaystack = candidateTags.join(" ");

  // ── Step 1: match each node ────────────────────────────────────────────────
  const matched = new Set<string>();
  for (const node of tree) {
    for (const token of node.tokens) {
      if (tagHaystack.includes(token)) {
        matched.add(node.id);
        break;
      }
    }
  }

  // ── Step 2: base score = sum of matched weights ───────────────────────────
  let rawScore = 0;
  let maxPossible = 0;
  for (const node of tree) {
    maxPossible += node.weight;
    if (matched.has(node.id)) rawScore += node.weight;
  }

  // ── Step 3: chain bonus ───────────────────────────────────────────────────
  const bridged: string[] = [];
  for (const node of tree) {
    if (!node.parent) continue;
    if (matched.has(node.id) && matched.has(node.parent)) {
      rawScore += node.weight * CHAIN_MULTIPLIER;
      // Track bridge label as "parent → child"
      const parent = tree.find((n) => n.id === node.parent);
      const bridgeLabel = `${parent?.label ?? node.parent} → ${node.label}`;
      if (!bridged.includes(bridgeLabel)) bridged.push(bridgeLabel);
    }
  }
  // Max possible also inflated by chain bonus potential (use same adjustment
  // so score stays within [0,100]).
  for (const node of tree) {
    if (node.parent) maxPossible += node.weight * CHAIN_MULTIPLIER;
  }

  // ── Step 4: normalize ──────────────────────────────────────────────────────
  const score = maxPossible > 0
    ? Math.min(100, Math.round((rawScore / maxPossible) * 100))
    : 0;

  // ── Step 5: depth tier ────────────────────────────────────────────────────
  let depth: RegDepthTier = "none";
  for (const { min, tier } of DEPTH_THRESHOLDS) {
    if (score >= min) { depth = tier; break; }
  }

  // ── Step 6: gaps — top 5 uncovered by weight desc ────────────────────────
  const gaps = tree
    .filter((n) => !matched.has(n.id))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5)
    .map((n) => ({ id: n.id, label: n.label, weight: n.weight }));

  // ── Step 7: chain summaries ───────────────────────────────────────────────
  // Group nodes into root-anchored chains for UI display.
  // A "chain" is a root node + all its transitive descendants.
  const chainMap = new Map<string, string[]>();
  for (const node of tree) {
    if (!node.parent) {
      // root
      chainMap.set(node.id, [node.id]);
    } else {
      // find the root ancestor
      let root = node.parent;
      let safety = 0;
      while (true) {
        const parentNode = tree.find((n) => n.id === root);
        if (!parentNode?.parent || ++safety > 10) break;
        root = parentNode.parent;
      }
      const chain = chainMap.get(root);
      if (chain) chain.push(node.id);
      else chainMap.set(root, [node.id]);
    }
  }

  const chains: RegChainResult[] = [];
  for (const [rootId, memberIds] of chainMap.entries()) {
    const rootNode = tree.find((n) => n.id === rootId);
    const coveredIds = memberIds.filter((id) => matched.has(id));
    chains.push({
      name: rootNode?.label ?? rootId,
      covered: coveredIds.length,
      total: memberIds.length,
      complete: coveredIds.length === memberIds.length,
      coveredLabels: coveredIds.map((id) => tree.find((n) => n.id === id)?.label ?? id),
    });
  }

  return {
    score,
    depth,
    covered: [...matched],
    bridged,
    gaps,
    chains,
  };
}

/**
 * Returns the list of discipline IDs that have a defined regulatory tree.
 */
export function getDefinedDisciplines(): string[] {
  return Object.keys(TREES);
}

/**
 * Returns the regulatory tree for a discipline (for brief generation / UI display).
 */
export function getTree(disciplineId: string): RegulatoryNode[] | null {
  return TREES[disciplineId] ?? null;
}

/**
 * Returns a depth tier label suitable for UI badges.
 */
export function depthLabel(depth: RegDepthTier): string {
  const map: Record<RegDepthTier, string> = {
    none:         "No regulatory depth",
    surface:      "Surface exposure",
    practitioner: "Practitioner",
    expert:       "Expert",
    authority:    "Regulatory authority",
  };
  return map[depth];
}
