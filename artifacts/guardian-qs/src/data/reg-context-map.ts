/**
 * Regulatory Context Map
 *
 * Pre-mapped regulation sets for each Guardian QS page type.
 * These load automatically — no user query needed.
 * Coverage status and platform notes are kept in sync with the REG_MATRIX
 * in the legal page.
 */

export type CoverageStatus = "covered" | "partial" | "gap";

export interface ContextReg {
  citation: string;
  title: string;
  keyRequirement: string;
  coverage: CoverageStatus;
  platformNote: string;
  askQ: string;
  toolLink?: { label: string; href: string };
  blogLink?: { label: string; href: string };
}

export type PageContext =
  | "photos"
  | "documents"
  | "marssim"
  | "alara"
  | "air-sample"
  | "measurements"
  | "claims"
  | "risk"
  | "report"
  | "timeline"
  | "general";

export const REG_CONTEXT_MAP: Record<PageContext, ContextReg[]> = {

  // ── Photos / Photo Evidence ───────────────────────────────────────────────
  photos: [
    {
      citation: "NUREG-1757 Vol. 1 §4.3",
      title: "Chain of Custody",
      keyRequirement: "All samples and survey data collected in restricted zones must have documented chain of custody from collection to lab analysis — surveyor name, instrument serial number, timestamp.",
      coverage: "partial",
      platformNote: "Surveyor name and instrument SN recorded per scan/smear entry. Formal CoC form and signature workflow not yet implemented.",
      askQ: "What does NUREG-1757 require for chain of custody documentation of survey evidence?",
    },
    {
      citation: "NUREG-1757 Vol. 2 §5.1",
      title: "Instrument Calibration Records",
      keyRequirement: "All survey instruments must be calibrated at intervals not exceeding 12 months. Calibration records must be maintained and traceable to each measurement.",
      coverage: "partial",
      platformNote: "Calibration date stored per scan/smear entry. No automatic alert for instruments approaching or past 12-month cal expiry.",
      askQ: "What are the calibration record requirements for survey instruments under NUREG-1757 Vol. 2 §5.1?",
    },
    {
      citation: "MARSSIM Ch. 5 §5.5.2",
      title: "100% Scan Coverage — Class 1",
      keyRequirement: "Class 1 structures require 100% scanning of all surfaces — floor, walls, and ceiling. No surface may be omitted from the documented scan record.",
      coverage: "partial",
      platformNote: "Scan entries record surface type and area covered. 100% coverage not automatically verified against room floor plan sqft.",
      askQ: "What are the 100% scan coverage requirements for Class 1 areas under MARSSIM and how is it documented?",
    },
    {
      citation: "10 CFR 20.2003",
      title: "Survey Records Retention",
      keyRequirement: "Survey records must be retained for at least 3 years after the date of the survey. Records must be accessible for NRC inspection.",
      coverage: "partial",
      platformNote: "All survey data persisted in PostgreSQL with timestamp and surveyor attribution. Auto-archive at 3-year mark not yet enforced.",
      askQ: "How long must survey records be retained under 10 CFR 20.2003?",
    },
    {
      citation: "10 CFR 20.1501",
      title: "Surveys Required",
      keyRequirement: "Licensee must make all surveys necessary to comply with 10 CFR 20. All occupied areas must be surveyed.",
      coverage: "covered",
      platformNote: "Guardian QS MARSSIM Survey module records direct scans, smear surveys, and hot zone entries with room-level assignment.",
      askQ: "What survey requirements does 10 CFR 20.1501 impose on NRC licensees?",
    },
    {
      citation: "K.A.R. 28-35-282",
      title: "Kansas Survey Classification Basis",
      keyRequirement: "Survey plans must document the classification basis for all areas. Corridors connecting Class 1 areas require explicit classification justification.",
      coverage: "covered",
      platformNote: "Auto-classify engine cites K.A.R. 28-35-282 in corridor classification notes. Classification basis documented per survey unit.",
      askQ: "What does Kansas K.A.R. 28-35-282 require for survey area classification documentation?",
    },
  ],

  // ── Documents / Record-Keeping ────────────────────────────────────────────
  documents: [
    {
      citation: "10 CFR 20.2003",
      title: "Survey Records — 3-Year Retention",
      keyRequirement: "Retain all survey records for a minimum of 3 years from the date of the survey.",
      coverage: "partial",
      platformNote: "All survey data persisted with timestamp. Automated 3-year retention schedule enforcement not yet implemented.",
      askQ: "What are the retention requirements for survey records under 10 CFR 20.2003?",
    },
    {
      citation: "10 CFR 50.75(g)",
      title: "Decommissioning Records — 10-Year Retention",
      keyRequirement: "Records of information important to decommissioning must be retained for 10 years after termination of license.",
      coverage: "covered",
      platformNote: "Platform retention policy stores all records for 10 years. Enforced at infrastructure level.",
      askQ: "What does 10 CFR 50.75(g) require for decommissioning record retention?",
    },
    {
      citation: "NUREG-1757 Vol. 1 §4.2",
      title: "Decommissioning Site Assessment Report (DSAR)",
      keyRequirement: "A DSAR must be submitted to the NRC before decommissioning activities begin. Includes site description, radionuclides, dose model, and DCGL derivation.",
      coverage: "partial",
      platformNote: "Site characterization data (survey units, COPC radionuclides, DCGL_W derivations) captured in MARSSIM module and Project Data Hub. PSDAR and LTP document builders available. Formal DSAR auto-draft template combining all site data into a single NRC-ready document not yet generated.",
      askQ: "What must be included in a Decommissioning Site Assessment Report under NUREG-1757 Vol. 1 §4.2?",
    },
    {
      citation: "10 CFR 30.36",
      title: "License Termination — Notification",
      keyRequirement: "Licensee must notify NRC within 60 days of deciding to decommission. Must submit a Post-Shutdown Decommissioning Activities Report (PSDAR) or decommissioning plan.",
      coverage: "partial",
      platformNote: "Guardian QS Timeline provides decommissioning context. Formal PSDAR checklist and NRC submission tracker not yet built.",
      askQ: "What notifications and documents does 10 CFR 30.36 require when terminating an NRC license?",
    },
    {
      citation: "10 CFR 20.2104",
      title: "Records of Prior Occupational Dose",
      keyRequirement: "Maintain records of occupational radiation dose for all monitored workers. Provide annual dose statements to workers.",
      coverage: "partial",
      platformNote: "Kojie ALARA Estimator projects annual effective dose per work zone and task, comparing against 10 CFR 20 occupational limits (5,000 mrem/yr). ALARA investigation and action levels auto-flagged. Formal individual worker TLD badge-dose records, dosimetry tracking log, and annual dose statement generation not yet implemented.",
      askQ: "What worker dose record requirements does 10 CFR 20.2104 impose on licensees?",
      toolLink: { label: "ALARA Estimator", href: "/kojie-tools/alara-calculator" },
    },
    {
      citation: "NUREG-1757 Vol. 1 §4.3",
      title: "Chain of Custody Records",
      keyRequirement: "All samples from restricted zones must have documented chain of custody from collection through lab analysis.",
      coverage: "partial",
      platformNote: "Instrument SN and surveyor recorded per entry. Formal CoC form not implemented.",
      askQ: "What chain of custody documentation does NUREG-1757 require for decommissioning samples?",
    },
  ],

  // ── MARSSIM Survey Module ─────────────────────────────────────────────────
  marssim: [
    {
      citation: "MARSSIM Ch. 4",
      title: "Site Classification — Class 1 / 2 / 3",
      keyRequirement: "All areas must be classified Class 1, 2, or 3 based on historical use and screening surveys before Final Status Survey. Class 1 = known/suspected contamination above DCGL; Class 2 = less likely; Class 3 = no reasonable potential.",
      coverage: "covered",
      platformNote: "Auto-classify engine assigns Class 1/2/3 based on room name, adjacency, and type. Minimum sample counts shown per class.",
      askQ: "How does MARSSIM Chapter 4 define Class 1, 2, and 3 survey units and what are the criteria?",
    },
    {
      citation: "MARSSIM Ch. 5 Table 5.3",
      title: "Minimum Sample Sizes",
      keyRequirement: "Class 1: n ≥ 7 wipe samples. Class 2: n ≥ 5. Class 3: n ≥ 4. Determined by DQO process.",
      coverage: "partial",
      platformNote: "Minimum sample counts shown in auto-classify output (minWipes, minSamples). Not automatically enforced against actual data collected.",
      askQ: "What are the MARSSIM minimum sample size requirements for Class 1, 2, and 3 survey units?",
      toolLink: { label: "Sample Size Calculator", href: "/kojie-tools/sample-size-calculator" },
      blogLink: { label: "N_min Sample Size Guide", href: "/kojie-tools/blog/marssim-sample-size-nmin-calculator" },
    },
    {
      citation: "MARSSIM Ch. 9 — WRS Test",
      title: "Wilcoxon Rank Sum (Class 1 FSS)",
      keyRequirement: "WRS test at α = 0.05, β = 0.10 required for Class 1 FSS clearance. Requires background reference area measurements taken concurrently.",
      coverage: "covered",
      platformNote: "WRS Calculator live on Kojie Tools. Computes W_s, W_critical, Z-score, and p-value with automatic PASS/FAIL at α = 0.05.",
      askQ: "What are the statistical requirements for the Wilcoxon Rank Sum test under MARSSIM Chapter 9?",
      toolLink: { label: "WRS Calculator", href: "/kojie-tools/wrs-calculator" },
      blogLink: { label: "WRS Field Guide", href: "/kojie-tools/blog/marssim-wilcoxon-rank-sum-test" },
    },
    {
      citation: "MARSSIM Ch. 9 — Sign Test",
      title: "Sign Test (Class 2 & 3 FSS)",
      keyRequirement: "Sign Test required for Class 2 and 3 FSS clearance. Tests whether survey unit median is below DCGL_W.",
      coverage: "covered",
      platformNote: "Sign Test Calculator live on Kojie Tools. Computes S⁻, Z-score, p-value with PASS/FAIL at α = 0.05. EMC violations auto-detected.",
      askQ: "When is the Sign Test used under MARSSIM and what are the criteria for Class 2 and 3 clearance?",
      toolLink: { label: "Sign Test Calculator", href: "/kojie-tools/sign-test-calculator" },
      blogLink: { label: "Sign Test vs WRS Guide", href: "/kojie-tools/blog/marssim-sign-test-vs-wrs" },
    },
    {
      citation: "MARSSIM Ch. 9 — EMC",
      title: "Elevated Measurement Comparison",
      keyRequirement: "Any measurement ≥ DCGL_EMC (= 3 × DCGL_W) requires individual investigation and NCR, independent of the WRS or Sign Test result.",
      coverage: "partial",
      platformNote: "DCGL_EMC exceedances flagged in hot zone entries and Sign Test calculator. Formal NCR workflow not yet integrated.",
      askQ: "What does MARSSIM require when a measurement exceeds DCGL_EMC?",
    },
    {
      citation: "10 CFR 20.1402",
      title: "Unrestricted Release Criterion",
      keyRequirement: "≤ 25 mrem/yr TEDE to the average member of the critical group for unrestricted release.",
      coverage: "covered",
      platformNote: "DCGL Calculator shows measured activity vs. DCGL_W and residual mrem/yr dose projection via NUREG-1757 residential scenario DCF.",
      askQ: "What does 10 CFR 20.1402 require for unrestricted release and how is DCGL_W derived?",
      toolLink: { label: "DCGL Calculator", href: "/kojie-tools/dcgl-calculator" },
      blogLink: { label: "DCGL_W Derivation Guide", href: "/kojie-tools/blog/dcgl-calculator-guide" },
    },
    {
      citation: "NRC RG 1.86",
      title: "Residual Activity — Interim Operational Release",
      keyRequirement: "Table 1: ≤ 5,000 dpm/100 cm² beta-gamma (total), ≤ 500 dpm/100 cm² alpha (removable). Still used for interim operational and removable contamination surveys alongside MARSSIM.",
      coverage: "covered",
      platformNote: "MARSSIM module tracks scan readings against these thresholds in addition to DCGL_W.",
      askQ: "How do NRC Regulatory Guide 1.86 limits relate to MARSSIM FSS criteria and when do they apply?",
    },
  ],

  // ── ALARA Dose Tracking ───────────────────────────────────────────────────
  alara: [
    {
      citation: "10 CFR 20.1101(b)",
      title: "ALARA Requirement",
      keyRequirement: "Each licensee must use procedures and engineering controls to achieve occupational doses that are ALARA.",
      coverage: "covered",
      platformNote: "ALARA Dashboard tracks dose projections per work area. Dose-dominant task identification and TDS recommendations built in.",
      askQ: "What does 10 CFR 20.1101(b) require for ALARA implementation at licensed facilities?",
      toolLink: { label: "ALARA Estimator", href: "/kojie-tools/alara-calculator" },
      blogLink: { label: "ALARA Field Guide", href: "/kojie-tools/blog/alara-nuclear-decommissioning" },
    },
    {
      citation: "10 CFR 20.1201",
      title: "Occupational Dose Limits",
      keyRequirement: "TEDE ≤ 5 rem/yr · Skin/extremity ≤ 50 rem/yr · Eye ≤ 15 rem/yr.",
      coverage: "partial",
      platformNote: "Dose Rate & Stay Time Calculator projects annual dose from stay time at measured dose rates. No cumulative badge-dose tracking.",
      askQ: "What are the occupational dose limits under 10 CFR 20.1201 and how are they applied to D&D workers?",
      toolLink: { label: "ALARA Estimator", href: "/kojie-tools/alara-calculator" },
    },
    {
      citation: "NRC RG 8.8",
      title: "ALARA at Nuclear Power Stations",
      keyRequirement: "ALARA programs should include dose tracking, job planning, exposure optimization reviews, and root-cause analysis for doses exceeding investigation levels.",
      coverage: "partial",
      platformNote: "Guardian QS ALARA module tracks dose per project task. No formal investigation-level alert or root-cause tracking.",
      askQ: "What ALARA program elements does NRC Regulatory Guide 8.8 recommend?",
    },
    {
      citation: "10 CFR 835.209(c)",
      title: "DAC-Hours Tracking",
      keyRequirement: "≤ 2,000 DAC-hours = 1 ALI. Workers accumulating DAC-hours must be monitored. Records required.",
      coverage: "covered",
      platformNote: "Air Sample Calculator outputs DAC-hours per sample period. ALARA Estimator cross-references air concentration to DAC fraction.",
      askQ: "What does 10 CFR 835.209(c) require for DAC-hours tracking and when does monitoring become mandatory?",
      toolLink: { label: "DAC Calculator", href: "/kojie-tools/dac-calculator" },
    },
    {
      citation: "NCRP Report 160",
      title: "Background Dose Reference",
      keyRequirement: "US average background dose: ~3.1 mSv/yr (310 mrem/yr) effective dose. Used as ALARA baseline context. ~1.5 mSv/yr cosmic + terrestrial; ~1.6 mSv/yr radon.",
      coverage: "covered",
      platformNote: "Live NCRP-160 state background doses pulled from RadNet API and pre-filled into ALARA Estimator and Air Sample Calculator.",
      askQ: "What background dose values does NCRP Report 160 provide and how are they used in ALARA calculations?",
    },
  ],

  // ── Air Sample / DAC-Hours ────────────────────────────────────────────────
  "air-sample": [
    {
      citation: "DOE-STD-1098-2008",
      title: "Air Sample Field Count Procedures",
      keyRequirement: "Specifies flow rate × time = sample volume, net CPM calculation, activity determination, air concentration, DAC fraction, and DAC-hours accumulation methodology.",
      coverage: "covered",
      platformNote: "Air Sample Field Count Report (Kojie Tools) implements DOE-STD-1098 methodology end-to-end.",
      askQ: "What calculation methodology does DOE-STD-1098-2008 specify for air sample field count reports?",
      toolLink: { label: "Air Sample Calculator", href: "/kojie-tools/air-sample-calculator" },
    },
    {
      citation: "ANSI N13.1-2011",
      title: "Air Sampling for Radioactivity",
      keyRequirement: "Defines minimum detectable activity (MDA), collection efficiency, representative sampling locations, and sample volume requirements for nuclear facility air sampling.",
      coverage: "covered",
      platformNote: "Air Sample Calculator applies N13.1 flow rate × time = sample volume; MDA concept embedded in output.",
      askQ: "What does ANSI N13.1-2011 require for airborne radioactivity sampling at nuclear facilities?",
      toolLink: { label: "Air Sample Calculator", href: "/kojie-tools/air-sample-calculator" },
    },
    {
      citation: "40 CFR Part 61 Subpart H",
      title: "NESHAPs — Radionuclide Air Emissions",
      keyRequirement: "10 mrem/yr EDE limit to the public from airborne radionuclide releases from NRC-licensed facilities. Annual compliance demonstration via CAP-88 or COMPLY computer codes required.",
      coverage: "partial",
      platformNote: "Air Sample Calculator computes field air concentration, DAC fractions, and DAC-hours — the upstream inputs required for a 40 CFR 61 compliance demonstration. Atmospheric dispersion modeling (CAP-88/COMPLY stack pathway) for public dose is not yet integrated.",
      askQ: "What does 40 CFR Part 61 Subpart H require for radionuclide air emission compliance at licensed facilities?",
      toolLink: { label: "Air Sample Calculator", href: "/kojie-tools/air-sample-calculator" },
    },
    {
      citation: "10 CFR 835.209(c)",
      title: "DAC-Hours — ALI Fraction",
      keyRequirement: "2,000 DAC-hours = 1 ALI. Workers must be monitored when potential intake exceeds 10% of an ALI (200 DAC-hours).",
      coverage: "covered",
      platformNote: "Air Sample Calculator outputs cumulative DAC-hours. Monitoring trigger (200 DAC-hrs) flagged in output.",
      askQ: "When does 10 CFR 835.209(c) require worker monitoring based on DAC-hours accumulation?",
      toolLink: { label: "DAC Calculator", href: "/kojie-tools/dac-calculator" },
    },
    {
      citation: "OSHA 29 CFR 1910.134",
      title: "Respiratory Protection Trigger",
      keyRequirement: "When air concentration exceeds the action level, respiratory protection (APF ≥ 10 for half-face, APF ≥ 1,000 for PAPR) is required. Fit-test mandatory before use.",
      coverage: "partial",
      platformNote: "Air Sample Calculator displays field air concentration vs. DAC fraction and flags the 10% DAC action level — the primary trigger for respiratory protection. Automated RPP program documentation, APF selection workflow, and cartridge changeout calculator not yet integrated.",
      askQ: "What air concentration levels trigger respiratory protection requirements under OSHA 29 CFR 1910.134?",
      toolLink: { label: "Air Sample Calculator", href: "/kojie-tools/air-sample-calculator" },
    },
  ],

  // ── Measurements / BOQ ───────────────────────────────────────────────────
  measurements: [
    {
      citation: "10 CFR 20.1501",
      title: "Surveys Required",
      keyRequirement: "Licensee must make all surveys necessary to comply with 10 CFR 20. Includes area surveys, instrument surveys, and contamination surveys.",
      coverage: "covered",
      platformNote: "Measurement & BOQ module records survey readings, sample counts, and quantity entries per survey unit.",
      askQ: "What survey requirements does 10 CFR 20.1501 impose and how are they documented?",
    },
    {
      citation: "MARSSIM Ch. 5 Table 5.3",
      title: "Minimum Sample Counts",
      keyRequirement: "Class 1: n ≥ 7 · Class 2: n ≥ 5 · Class 3: n ≥ 4. All survey units must meet minimum counts before FSS statistical test.",
      coverage: "partial",
      platformNote: "Auto-classify shows minWipes/minSamples. Enforcement against actual sample counts not automated.",
      askQ: "What minimum sample sizes does MARSSIM require for each survey unit class before the FSS test?",
      toolLink: { label: "Sample Size Calculator", href: "/kojie-tools/sample-size-calculator" },
    },
    {
      citation: "NUREG-1757 Vol. 2 §3.4",
      title: "H-3 (Tritium) LSC Only",
      keyRequirement: "H-3 cannot be detected by direct scanning. All H-3 measurements must use Liquid Scintillation Counting (LSC) of wipe samples only.",
      coverage: "covered",
      platformNote: "DCGL Calculator enforces LSC-only for H-3. Non-LSC methods flagged invalid. H-3 warning displayed throughout the platform.",
      askQ: "Why does NUREG-1757 restrict tritium measurements to LSC only and what are the implications?",
      toolLink: { label: "DCGL Calculator", href: "/kojie-tools/dcgl-calculator" },
    },
  ],

  // ── Progress Claims / EVM ────────────────────────────────────────────────
  claims: [
    {
      citation: "10 CFR 30.35(g)",
      title: "Financial Assurance for Decommissioning",
      keyRequirement: "Licensees must provide and maintain financial assurance (surety bond, prepayment, or insurance) equal to their decommissioning cost estimate.",
      coverage: "partial",
      platformNote: "Guardian QS BOQ and EVM module generate itemized decommissioning cost estimates — the basis required to size and justify financial assurance instruments. Formal FA mechanism tracking (surety bond status, prepayment accounts, insurance policy) not yet implemented.",
      askQ: "What financial assurance requirements does 10 CFR 30.35(g) impose on NRC licensees?",
      toolLink: { label: "EVM Calculator", href: "/kojie-tools/evm-calculator" },
    },
    {
      citation: "NUREG-1757 Vol. 3",
      title: "Decommissioning Cost Estimation",
      keyRequirement: "Cost estimates must cover all phases: characterization, remediation, waste management, final survey, license termination, and contingency (typically 25%).",
      coverage: "partial",
      platformNote: "Guardian QS BOQ and EVM track costs vs. budget with CPI/SPI. Formal NUREG-1757 Vol. 3 cost structure not yet templated.",
      askQ: "What cost categories does NUREG-1757 Vol. 3 require in a decommissioning cost estimate?",
      toolLink: { label: "EVM Dashboard", href: "/kojie-tools/evm-dashboard" },
    },
  ],

  // ── Risk Register ─────────────────────────────────────────────────────────
  risk: [
    {
      citation: "OSHA 29 CFR 1910.120",
      title: "HAZWOPER Site Safety Plan",
      keyRequirement: "D&D sites at CERCLA/RCRA facilities require a formal Site Safety and Health Plan (SSHP). 40-hour training + annual 8-hr refresher for all affected workers.",
      coverage: "partial",
      platformNote: "Guardian QS Risk Register captures and scores site hazards, action owners, and mitigation status — forming the content backbone of an SSHP. Formal SSHP document template and worker training hour tracker not yet integrated.",
      askQ: "What does OSHA 29 CFR 1910.120 HAZWOPER require for nuclear D&D site safety plans?",
    },
    {
      citation: "10 CFR 30.36",
      title: "Decommissioning Timeline",
      keyRequirement: "Decommissioning must be completed within 60 years of license termination notice, or a shorter period if practicable.",
      coverage: "partial",
      platformNote: "Guardian QS Project Timeline and Program Dashboard track decommissioning schedule. NRC 60-year limit not enforced as a hard deadline.",
      askQ: "What timeline constraints does 10 CFR 30.36 impose on license termination and decommissioning completion?",
    },
    {
      citation: "NFPA 70E",
      title: "Arc Flash Risk — Energized Electrical",
      keyRequirement: "Before any energized electrical work during D&D, arc flash hazard analysis (IEEE 1584) is required. PPE category determined by incident energy at working distance.",
      coverage: "covered",
      platformNote: "Kojie Tools Arc Flash Calculator implements the full IEEE 1584-2018 empirical model — computes incident energy (cal/cm²), PPE category, arc flash boundary, and limited/restricted approach distances for 208V–13.8kV systems across all electrode configurations.",
      askQ: "What does NFPA 70E require for arc flash hazard analysis before decommissioning energized electrical equipment?",
      toolLink: { label: "Arc Flash Calculator", href: "/kojie-tools/arc-flash-calculator" },
    },
  ],

  // ── Project Report / FSS ─────────────────────────────────────────────────
  report: [
    {
      citation: "10 CFR 20.1402",
      title: "Unrestricted Release — 25 mrem/yr",
      keyRequirement: "Final Status Survey report must demonstrate that residual activity will not result in a TEDE >25 mrem/yr to the average member of the critical group.",
      coverage: "covered",
      platformNote: "Project Report pulls MARSSIM FSS data including WRS/Sign Test results, DCGL comparisons, and residual dose projections.",
      askQ: "What must the Final Status Survey report demonstrate under 10 CFR 20.1402?",
      toolLink: { label: "DCGL Calculator", href: "/kojie-tools/dcgl-calculator" },
    },
    {
      citation: "NUREG-1757 Vol. 1 §4.2",
      title: "Decommissioning Site Assessment Report",
      keyRequirement: "DSAR must document site description, list of radionuclides, dose model used, DCGL derivation, and Final Status Survey design before work begins.",
      coverage: "partial",
      platformNote: "DCGL Calculator derives dose-model-based DCGLs; MARSSIM module documents radionuclides, survey units, and FSS design; PSDAR/LTP builders capture site description. A single auto-assembled pre-work DSAR template drawing all elements together is not yet implemented.",
      askQ: "What must be included in a Decommissioning Site Assessment Report under NUREG-1757 Vol. 1 §4.2?",
      toolLink: { label: "DCGL Calculator", href: "/kojie-tools/dcgl-calculator" },
    },
    {
      citation: "MARSSIM Ch. 8",
      title: "Data Quality Assessment",
      keyRequirement: "DQA must confirm survey data meet the Data Quality Objectives: completeness, representativeness, comparability, and accuracy.",
      coverage: "partial",
      platformNote: "Guardian QS tracks survey completeness (sample counts vs. MARSSIM minimums) and flags survey units below n-min. Formal DQA checklist mapping data to all four DQO criteria (completeness, representativeness, comparability, accuracy) is not yet automated.",
      askQ: "What does MARSSIM Chapter 8 require for Data Quality Assessment before an FSS report is submitted?",
      toolLink: { label: "WRS Calculator", href: "/kojie-tools/wrs-calculator" },
    },
    {
      citation: "K.A.R. 28-35-214",
      title: "Kansas Decommissioning Notification",
      keyRequirement: "Notify KDHE in addition to NRC. Kansas adopts NRC 10 CFR 30.35/30.36 requirements with KDHE as the additional regulatory authority.",
      coverage: "covered",
      platformNote: "Platform documents Kansas Agreement State status throughout. KDHE submission address included in regulatory guidance.",
      askQ: "What additional notification requirements does Kansas K.A.R. 28-35-214 impose beyond NRC requirements?",
    },
  ],

  // ── Project Timeline ─────────────────────────────────────────────────────
  timeline: [
    {
      citation: "10 CFR 30.36",
      title: "License Termination — 60-Year Limit",
      keyRequirement: "Decommissioning must be completed within 60 years of cessation of principal activities. Shorter period required if radiation hazards persist.",
      coverage: "partial",
      platformNote: "Timeline tracks project milestones and schedule. NRC 60-year decommissioning deadline not automated as a hard constraint.",
      askQ: "What does 10 CFR 30.36 require for decommissioning timeline and when must activities be completed?",
    },
    {
      citation: "10 CFR 30.35(g)",
      title: "Financial Assurance Updates",
      keyRequirement: "Decommissioning cost estimates and financial assurance must be updated annually (or when significant cost changes occur).",
      coverage: "partial",
      platformNote: "Guardian QS EVM module tracks cost performance (CPI/SPI) over time against baseline — providing the audit trail for annual cost estimate review. Formal FA update workflow, year-over-year cost delta reporting, and instrument amendment tracking not yet implemented.",
      askQ: "How often must decommissioning financial assurance be updated under 10 CFR 30.35(g)?",
      toolLink: { label: "EVM Calculator", href: "/kojie-tools/evm-calculator" },
    },
  ],

  // ── General / Fallback ───────────────────────────────────────────────────
  general: [
    {
      citation: "10 CFR 20.1402",
      title: "Unrestricted Release — 25 mrem/yr",
      keyRequirement: "≤ 25 mrem/yr TEDE to the average member of the critical group.",
      coverage: "covered",
      platformNote: "DCGL Calculator compares measured activity against DCGL_W derived from 25 mrem/yr dose constraint.",
      askQ: "What does 10 CFR 20.1402 require for unrestricted release and how is it demonstrated?",
      toolLink: { label: "DCGL Calculator", href: "/kojie-tools/dcgl-calculator" },
    },
    {
      citation: "MARSSIM Ch. 9",
      title: "Final Status Survey Tests",
      keyRequirement: "WRS test (Class 1) and Sign Test (Class 2 & 3) at α = 0.05. EMC check required for all classes.",
      coverage: "covered",
      platformNote: "WRS and Sign Test calculators live on Kojie Tools. EMC flagging in Guardian QS MARSSIM module.",
      askQ: "What statistical tests does MARSSIM require for Final Status Survey clearance?",
      toolLink: { label: "WRS Calculator", href: "/kojie-tools/wrs-calculator" },
    },
    {
      citation: "K.A.R. 28-35",
      title: "Kansas Agreement State",
      keyRequirement: "Kansas KDHE is the regulatory authority for Agreement State licensees. Notification requirements are dual: both NRC and KDHE.",
      coverage: "covered",
      platformNote: "Kansas Agreement State status and dual-notification requirement documented throughout the platform.",
      askQ: "How do Kansas Agreement State requirements differ from direct NRC requirements for decommissioning?",
    },
  ],
};
