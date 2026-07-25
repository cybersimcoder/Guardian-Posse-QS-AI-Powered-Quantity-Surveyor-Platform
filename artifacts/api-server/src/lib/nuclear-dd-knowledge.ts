/**
 * Nuclear D&D Regulatory Knowledge Base — Offline / Local-Model Edition
 *
 * Provides structured, factually-grounded knowledge blocks for the 11 core
 * nuclear decommissioning & decontamination regulatory topics that appear most
 * frequently in D&D project schedules and NRC submittals.
 *
 * Usage pattern:
 *   const topics = detectTopics(userMessage);
 *   const ctx    = buildKnowledgeContext(topics, { isLocal: endpoint.isLocal });
 *   // Append ctx to your system prompt — it is empty string when nothing matched.
 *
 * Why this exists:
 *   Cloud models (GPT-5, Grok-4.3) have NUREG/CFR content baked into their
 *   weights. A locally-served 7–14B model (llama3.1, mistral-nemo, etc.) does
 *   not. Without explicit knowledge injection the local model will hallucinate
 *   regulation numbers and DCGL values. These blocks are the minimum factual
 *   context needed for a local model to give trustworthy answers.
 *
 * Format discipline:
 *   Each block is ≤350 words so 3–5 blocks can be appended to a system prompt
 *   without exhausting a 4k context window. Blocks are plain prose + bullet
 *   lists — no markdown headers that local models sometimes regurgitate verbatim.
 */

export interface KnowledgeBlock {
  /** Short keys returned by detectTopics() */
  topics: string[];
  /** Human-readable title shown in the injected section header */
  title: string;
  /** The injected prose — accurate, compressed, citation-dense */
  content: string;
}

const BLOCKS: Record<string, KnowledgeBlock> = {

  marssim_fss: {
    topics: [
      "marssim", "fss", "final status survey", "survey unit",
      "class 1", "class 2", "class 3", "nureg-1575", "nureg 1575",
    ],
    title: "MARSSIM Final Status Survey (NUREG-1575 Rev.1)",
    content:
`MARSSIM (Multi-Agency Radiation Survey and Site Investigation Manual, NUREG-1575 Rev.1) is the NRC's standard methodology for final status surveys preceding license termination.

Survey unit classification (Chapter 4):
- Class 1: direct use, or highest potential for residual contamination above DCGL_W — e.g., reactor buildings, hot cell areas, process piping corridors. Max size: structures ≤100 m², land ≤2,500 m².
- Class 2: lower potential — routine operations areas. Structures ≤200 m², land ≤10,000 m².
- Class 3: negligible probability of residual activity above background — large buffer zones. May be surveyed at reduced intensity.

Minimum sample counts (Table 5-4, α=0.05, β=0.10, LBGR=0): Class 1 typically requires 16–20 measurements per survey unit; actual N is DQO-driven.

Scan fraction (SF) = (MDC_scan × survey unit area) / (DCGL_EMC × scan speed × survey time). 100% scan coverage required for Class 1 and Class 2 areas before statistical tests are applied.

Reference area: a separate area with the same material/geology as the survey unit, demonstrated to be free of contamination, used as the background baseline for WRS and Sign Tests.

Data Quality Objectives (DQOs): Type I error α=0.05 (false failure — passing site called fail), Type II error β=0.10 (false pass — failing site called pass). Both must be satisfied for NRC acceptance.

FSS report format: NUREG-1575 Appendix H. Omitting any section triggers an RAI.`,
  },

  wrs_sign_test: {
    topics: [
      "wrs", "wilcoxon", "rank sum", "sign test", "wrs test",
      "statistical test", "survey unit test",
    ],
    title: "WRS & Sign Tests (MARSSIM §§5.5–5.6)",
    content:
`Wilcoxon Rank Sum (WRS) Test — MARSSIM §5.5:
Nonparametric test comparing survey unit (n₁ measurements) vs reference area (n₂ measurements). Steps:
1. Pool all N = n₁ + n₂ values, rank 1 to N (ties share average rank).
2. W = sum of ranks from the survey unit subset.
3. Compare W to W_α from Table A-3 (function of n₁, n₂, and α=0.05).
4. PASS if W < W_α (survey unit indistinguishable from reference background).
5. FAIL if W ≥ W_α — the site must be remediated and re-surveyed.

Sign Test — MARSSIM §5.6:
Used when a reference area is not available, or as a supplemental check:
1. Count Sᵤ = number of survey unit measurements that exceed DCGL_W.
2. Compare Sᵤ to critical value from Table A-4 (function of n and α=0.05).
3. PASS if Sᵤ ≤ critical value.

EMC rule: ANY single measurement exceeding DCGL_EMC triggers an Elevated Measurement Comparison investigation regardless of WRS/Sign test outcome. It cannot be averaged away. The EMC investigation must be completed and documented before FSS is accepted.

Both WRS (or Sign Test) AND the EMC condition must PASS simultaneously for NRC to accept the FSS.`,
  },

  dcgl_derivation: {
    topics: [
      "dcgl", "dcgl_w", "dcgl_emc", "derived concentration",
      "dose conversion", "dcf", "area factor", "radiological characterization",
      "nureg/cr-5512", "nureg cr-5512",
    ],
    title: "DCGL Derivation (MARSSIM §5 / NUREG/CR-5512)",
    content:
`DCGL (Derived Concentration Guideline Level) is the maximum allowable residual activity that limits post-termination TEDE to ≤25 mrem/yr (NRC guideline, 10 CFR 20.1402).

DCGL_W (whole-unit average limit):
  DCGL_W = 25 mrem/yr ÷ (Σ pathway_i × DCF_i × occupancy_i)
DCFs sourced from NUREG/CR-5512, Vols. 1–4. Pathways: direct external exposure, inadvertent soil ingestion, inhalation of resuspended material, and radon emanation (for Ra/Th).

Published NRC DCGL_W examples (surface contamination, residential scenario):
- C-14:   5,000 dpm/100cm²  (pure beta, no direct scan — LSC smear only)
- H-3:   15,000 dpm/100cm²  (pure beta, no direct scan — LSC smear only)
- Co-60:     50 Bq/cm²       (gamma, NaI direct scan)
- Cs-137:    66 Bq/cm²       (gamma, NaI direct scan)
- Ra-226:     1 Bq/cm²       (alpha + gamma)
- Am-241:   0.04 Bq/cm²      (alpha, WLAC large-area proportional counter)

DCGL_EMC = DCGL_W × Area Factor (Table B-5, NUREG/CR-5512):
- Area factor compensates for the fact that a point measurement over a hot spot does not represent the whole-unit average. Large areas (>500 m²): AF ≈ 1.0. Small areas (1 m²): AF = 10–100 depending on geometry and isotope.

Multi-isotope schedules: Sum of Fractions = Σ(cᵢ / DCGL_Wᵢ) ≤ 1.0 — must be satisfied for the combined mixture.`,
  },

  license_termination: {
    topics: [
      "license termination", "ltp", "license termination plan",
      "10 cfr 50.82", "50.82", "psdar", "dsar", "unrestricted release",
      "restricted release", "decommissioning plan",
    ],
    title: "License Termination Process (10 CFR 50.82)",
    content:
`10 CFR 50.82 governs the NRC power reactor license termination process. Key regulatory milestones and their timing:

1. Permanent cessation certification (50.82(a)(1)): submitted upon PCS; NRC acknowledges and withdraws operating authority.
2. Permanent removal of fuel certification (50.82(a)(2)): triggers decommissioning provisions.
3. Post-Shutdown Decommissioning Activities Report (PSDAR) (50.82(a)(3)): submitted within 2 years of PCS. NRC publishes for 60-day public comment. PSDAR must include: description of planned decommissioning activities; major milestone schedule; 5-year cost estimate; estimated date of license termination; environmental impact discussion.
4. License Termination Plan (LTP) (50.82(a)(9)): submitted ≥2 years before final survey. Describes FSS methodology, DCGL basis, remediation scope, and radiation protection measures. NRC reviews and issues RAIs; typical cycle is 12–24 months.
5. Decommissioning Safety Analysis Report (DSAR) (NUREG-1700 Rev.2): submitted with LTP; replaces the FSAR for the decommissioning phase.
6. 60-year deadline: decommissioning must be completed within 60 years of PCS (50.82(a)(3)); extensions require NRC approval.

Trust fund: 10 CFR 50.75(b) — licensee must maintain a funded decommissioning trust at the NRC-certified minimum amount at all times. Under-funding triggers mandatory NRC notification.

RAI response window: 30 days standard; 60–90 day extensions available on written request. Each open RAI halts NRC staff review.`,
  },

  alara: {
    topics: [
      "alara", "as low as reasonably achievable",
      "10 cfr 20.1101", "radiation protection program",
      "dose tracking", "action level", "bioassay",
      "individual monitoring", "dosimetry",
    ],
    title: "ALARA Radiation Protection (10 CFR 20.1101(b))",
    content:
`10 CFR 20.1101(b): Each licensee shall use, to the extent practicable, procedures and engineering controls based upon sound radiation protection principles to achieve occupational doses and doses to members of the public ALARA.

Regulatory dose limits (10 CFR 20.1201 — occupational):
- TEDE:           5,000 mrem/yr (50 mSv/yr)
- Lens of eye:   15,000 mrem/yr
- Any extremity:  50,000 mrem/yr

Public dose limit: 100 mrem/yr TEDE from licensed operations (10 CFR 20.1301).

ALARA action levels (typical NRC-accepted program):
- AL-1 (notify RP supervisor): 10–25% of annual limit per quarter
- AL-2 (formal ALARA review + corrective action plan): 25–50% of annual limit per quarter
Action levels must be documented in the site ALARA plan and submitted in the LTP.

Individual monitoring (10 CFR 20.1502): required when any occupational dose may exceed 10% of any annual limit, or when the individual enters a High Radiation Area. External: TLD/OSLD dosimeters. Internal: bioassay (urine, fecal, in vitro lung counting) per Regulatory Guide 8.9.

Record-keeping: 10 CFR 20.2106 — individual monitoring results must be retained until NRC terminates the license OR the agreement state assumes custody. Cannot be disposed of without written NRC permission.

Engineering controls hierarchy: engineered barriers (gloveboxes, HEPA ventilation, shielding) precede administrative controls (procedure limits, posting) before reliance on PPE.`,
  },

  llrw_classification: {
    topics: [
      "llrw", "low-level radioactive waste", "low level radioactive waste",
      "waste classification", "class a", "class b", "class c",
      "10 cfr 61", "61.55", "waste stream", "waste generator",
      "gtcc", "greater than class c",
    ],
    title: "LLRW Classification (10 CFR 61.55)",
    content:
`10 CFR 61.55 classifies low-level radioactive waste (LLRW) by radionuclide concentration. Three licensed disposal classes; one above-regulation category:

Class A (lowest hazard, minimal waste form requirements):
- C-14: ≤8 Ci/m³  | H-3: ≤40 Ci/m³  | Co-60: ≤700 Ci/m³
- Cs-137: ≤1 Ci/m³ | Sr-90: ≤0.04 Ci/m³ | Ni-63: ≤3.5 Ci/m³

Class B (intermediate — must meet specific waste form stability requirements):
- C-14: ≤80 Ci/m³ | H-3: ≤4,000 Ci/m³ | Cs-137: ≤44 Ci/m³
- Sr-90: ≤150 Ci/m³ | Ni-63: ≤70 Ci/m³

Class C (highest activity near-surface disposal; requires 5-meter intruder barrier):
- C-14: ≤2,000 Ci/m³ | Cs-137: ≤4,600 Ci/m³ | Sr-90: ≤7,000 Ci/m³
- Am-241: ≤3.5 Ci/m³ | Pu-239: ≤0.2 Ci/m³

Greater Than Class C (GTCC): exceeds any Class C limit. No licensed commercial near-surface disposal facility exists in the US as of 2026. Requires NRC-approved alternate disposal (petition under 10 CFR 20.2002).

Sum of fractions rule (61.55(a)(5)): for mixed-radionuclide waste, compute Σ(Cᵢ/Class_C_limitᵢ) for each nuclide. If sum ≤1.0 → Class C. Apply separately for the short-lived nuclide table.

Generator obligations: 10 CFR 61.56 (physical/chemical form); 10 CFR 61.57 (transfer manifest — Uniform Manifest required); state generator license required in most Agreement States.`,
  },

  instruments_surveys: {
    topics: [
      "instrument calibration", "radiological survey", "detector",
      "proportional counter", "gm tube", "lsc", "liquid scintillation",
      "smear", "wipe", "mdc", "minimum detectable",
      "nureg-1575 §6", "rg 1.86", "scan survey",
    ],
    title: "Survey Instruments & Calibration (NUREG-1575 §6 / RG 1.86)",
    content:
`Instrument selection is isotope-driven. Using the wrong detector renders survey data scientifically invalid and will trigger an NRC RAI.

Alpha emitters (Am-241, Pu-239, Ra-226):
- Large-area proportional counter (≥300 cm² active area). Scan speed ≤0.5 m/s.
- Alpha range in air: ~4 cm at standard conditions. Cannot penetrate >4.5 mg/cm² absorber. Dust or water films invalidate readings.
- Confirmation: alpha spectrometry on smear wipes or soil samples.

High-energy beta/gamma emitters (Co-60, Cs-137, Sr-90):
- GM tube with thin (≤7 mg/cm²) end window or plastic scintillator.
- Must correct for geometry, backscatter, and source-to-detector distance.

Low-energy pure beta emitters — C-14 (E_max 156 keV) and H-3 (E_max 18.6 keV):
- DIRECT SCANNING IS NOT POSSIBLE. Emissions do not reach detector through air or any intervening material.
- ONLY valid method: collect smear (wipe) sample → Liquid Scintillation Counting (LSC).
- Wipe efficiency must be demonstrated ≥10% transfer for smooth non-porous surfaces (30% is typical target). Efficiency must be documented in the FSS report.

Calibration (10 CFR 20.1501 / NUREG-1575 §6.5):
- Calibration interval: ≤12 months before FSS use.
- Calibration source: NIST-traceable, same or similar energy as the target isotope.
- Source plates, calibration certificates, and efficiency curves must be on file and available to NRC inspectors during review.
- Minimum Detectable Concentration (MDC) must be ≤DCGL_EMC. If MDC > DCGL_EMC, the instrument cannot demonstrate compliance and survey data are inadmissible.`,
  },

  dcma_schedule: {
    topics: [
      "dcma", "dcma 14", "14-point", "schedule health",
      "critical path length index", "cpli", "bei", "baseline execution",
      "schedule performance index", "spi", "negative float",
      "high float", "hard constraint", "logic error",
    ],
    title: "DCMA 14-Point Schedule Assessment (DCMA-EA PAM 200.1 / DOE O 413.3B)",
    content:
`The DCMA 14-Point Assessment is required for federal D&D programs and adopted by DOE O 413.3B and NRC project oversight. Each metric has a pass threshold; failing any two or more indicates a schedule integrity problem.

The 14 checks and pass thresholds:
1. Logic (no predecessor)       < 5% of activities
2. Logic (no successor)         < 5% of activities
3. Leads (negative FS lag)      0% — all are schedule fabrications
4. Lags (positive FS lag >0d)   < 5%
5. Relationship types (non-FS)  < 5%
6. Hard constraints (Mandatory S/F) < 5%
7. High float (>44 working days)    < 5%
8. Negative float (any)             0% — critical path is broken
9. High duration remaining (>44 wd) < 5%
10. Invalid dates (planned past data date, status=incomplete) 0%
11. Missed tasks (in-progress, behind baseline)               < 5%
12. CPLI = Critical Path duration / (CP + total float)        ≥ 0.95
13. BEI (Baseline Execution Index)                            ≥ 0.95
14. SPI (Schedule Performance Index = EV/PV)                  ≥ 0.95

D&D-specific risk priority: checks 8 (negative float), 10 (invalid dates), and 6 (hard constraints) are highest consequence because they cascade directly to NRC regulatory milestone breaches — missed PSDAR updates, DSAR submissions, or FSS commencement dates.

Integrity score interpretation: <60% = deficient; 60–79% = marginal; 80–89% = acceptable; ≥90% = compliant.`,
  },

  nrc_rai: {
    topics: [
      "rai", "request for additional information", "nrc review",
      "nrc submittal", "10 cfr 50.4", "license amendment",
      "submittal", "10 cfr 50.9",
    ],
    title: "NRC Submittals & RAI Process (10 CFR 50.4 / 50.9)",
    content:
`10 CFR 50.4 governs the form of NRC communications; 10 CFR 50.9 requires that all submissions be complete and accurate in all material respects (negligent omission is a violation, not just intentional falsification).

Common D&D submittal types and their regulatory hooks:
- PSDAR → 10 CFR 50.82(a)(3). Triggers 60-day public comment. Annual updates required if scope or cost estimate changes significantly (>10%).
- License Termination Plan (LTP) → 10 CFR 50.82(a)(9). Submitted ≥2 years before FSS. Contains FSS methodology, DCGL basis, ALARA plan, QA plan.
- 10 CFR 50.59 Evaluation → Required before implementing decommissioning activities that may not have been previously evaluated. Common trigger: scope change from SAFSTOR to DECON.
- Emergency Plan Exemptions → 10 CFR 50.82(a)(4) allows post-defueling exemptions from 10 CFR 50.47 emergency planning requirements.
- Physical Security Plan amendments → Submitted under 10 CFR 50.54(p) as safeguards requirements are progressively relaxed.

RAI (Request for Additional Information):
- Standard response window: 30 days. Extensions of 60–90 days available via written request to NRC project manager.
- Each open RAI formally pauses NRC staff review — unresolved RAIs accumulate elapsed calendar time against the schedule.
- Top RAI triggers in FSS/LTP reviews: incomplete survey unit classification basis; MDC not demonstrated ≤ DCGL_EMC; WRS/Sign test data incorrectly applied; calibration records missing; ALARA plan for FSS workers not included.`,
  },

  psdar_hsa_dsar: {
    topics: [
      "psdar", "hsa", "historical site assessment",
      "dsar", "decommissioning safety analysis",
      "nureg-1700", "site characterization",
      "scoping survey", "preliminary", "characterization report",
    ],
    title: "PSDAR / HSA / DSAR Planning Documents (NUREG-1700 Rev.2)",
    content:
`Three planning documents gate D&D execution and NRC review. All three are prerequisite to any FSS approval.

Historical Site Assessment (HSA) — NUREG-1700 Rev.2 §4.1 / 10 CFR 20.1401:
The HSA identifies where radioactive materials were used, stored, or released. It classifies land and structures into potential contamination categories and directly drives survey unit classification (Class 1/2/3). Sources: facility operating records, previous surveys, NRC inspection reports, worker interviews. NRC expects the HSA to be site-specific — generic templates trigger RAIs.

PSDAR (Post-Shutdown Decommissioning Activities Report) — 10 CFR 50.82(a)(3):
Required within 2 years of permanent cessation. Must include:
(i) planned decommissioning activities including occupational and public dose estimates;
(ii) schedule with major milestones;
(iii) estimate of expected costs for each 5-year period;
(iv) basis for why planned activities will not adversely affect the ability to achieve decommissioning;
(v) environmental impact assessment (normally referencing the applicable Generic Environmental Impact Statement, NUREG-0586).
Annual supplemental updates required whenever estimated costs or schedule change significantly.

DSAR (Decommissioning Safety Analysis Report) — NUREG-1700 Rev.2:
Submitted with or before the LTP. Replaces the Final Safety Analysis Report (FSAR). Must describe: facility description in its decommissioning configuration; accident analysis for decommissioning; radiation protection program; radwaste management; emergency plan (or basis for exemptions); security plan (post-fuel-removal scope). NRC uses NUREG-1700 Appendix B as its review checklist — missing sections trigger immediate RAIs.`,
  },

  spent_fuel_isfsi: {
    topics: [
      "isfsi", "spent fuel", "dry cask", "independent spent fuel",
      "10 cfr 72", "fuel transfer", "sfp", "spent fuel pool",
      "50.54(bb)", "NUHOMS", "dry storage",
    ],
    title: "Spent Fuel / ISFSI (10 CFR 72 / 10 CFR 50.54(bb))",
    content:
`Spent fuel management is the single largest D&D schedule driver for power reactors. Regulatory framework splits between NRC (10 CFR 50 and 72) and DOE (NWPA obligations).

10 CFR 50.54(bb): licensee must establish and maintain financial assurance and a program for management of spent fuel in the event the licensee transfers or terminates the license. This is the compliance hook that appears in D&D schedules as "Spent Fuel Management Plan" milestones.

Spent Fuel Pool (SFP) → Independent Spent Fuel Storage Installation (ISFSI) transfer:
- SFP minimum cooling time before dry cask loading: typically 5–7 years post-discharge for most cask designs (thermal limit constraint), though some casks accept fuel at <5 years with reduced loading.
- 10 CFR 72 governs ISFSI operations. Site-specific or General License (GL) casks (Certificates of Compliance under 10 CFR 72.214).
- General license requires 10 CFR 72.212 confirmation that the cask CoC is applicable to the site's fuel assemblies — this must be documented before first loading.
- Dry cask loading campaigns are major critical-path activities in D&D schedules; NRC resident inspectors are on-site for all loading operations.

SAFSTOR option: licensee may operate the SFP in SAFSTOR (Safe Storage) mode for up to 60 years post-PCS while fuel cools, then transition to DECON. The PSDAR must justify whichever strategy is selected. SAFSTOR does not eliminate the 60-year overall completion requirement.`,
  },

};

/**
 * Scan a text string for nuclear D&D topic keywords.
 * Returns the matching block keys (stable, lowercase, underscore-separated).
 * Empty array = no recognized nuclear D&D topic detected.
 */
export function detectTopics(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const [key, block] of Object.entries(BLOCKS)) {
    if (block.topics.some(kw => lower.includes(kw))) {
      found.push(key);
    }
  }
  return found;
}

/**
 * Build the knowledge-context string to append to a system prompt.
 *
 * @param topics   Array of block keys from detectTopics().
 * @param opts.isLocal   When true AND topics is empty, injects ALL blocks.
 *                       A local model has no trained nuclear-domain knowledge;
 *                       it needs the full context even for generic questions.
 *                       A cloud model (GPT-5, Grok) already knows NUREG content
 *                       so we only inject when the specific topic is queried.
 *
 * Returns an empty string when nothing should be injected (avoids wasting tokens).
 */
export function buildKnowledgeContext(
  topics: string[],
  opts: { isLocal?: boolean } = {},
): string {
  let blocks: KnowledgeBlock[];

  if (topics.length === 0) {
    if (!opts.isLocal) return "";
    // Local model: inject a compact cross-topic overview instead of all 11 blocks
    // (all 11 would exceed typical 2k system-prompt budget)
    blocks = [
      BLOCKS.marssim_fss,
      BLOCKS.dcgl_derivation,
      BLOCKS.license_termination,
      BLOCKS.llrw_classification,
      BLOCKS.dcma_schedule,
    ];
  } else {
    blocks = topics.map(t => BLOCKS[t]).filter(Boolean);
  }

  if (!blocks.length) return "";

  const lines: string[] = [
    "",
    "─────────────────────────────────────",
    "NUCLEAR D&D REGULATORY REFERENCE (injected context — cite these when answering):",
    "",
  ];
  for (const b of blocks) {
    lines.push(`[[ ${b.title} ]]`);
    lines.push(b.content);
    lines.push("");
  }
  lines.push("─────────────────────────────────────");
  return lines.join("\n");
}

/**
 * Convenience: detect and build in one call.
 * Used by routes that don't need the topic list itself.
 */
export function regulatoryContextForQuery(
  text: string,
  opts: { isLocal?: boolean } = {},
): string {
  return buildKnowledgeContext(detectTopics(text), opts);
}
