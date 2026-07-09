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
  | "marsame"
  | "alara"
  | "air-sample"
  | "measurements"
  | "claims"
  | "risk"
  | "report"
  | "timeline"
  // ── PC / PM additions (Sweep 23 — DOE PC/PM regulatory coverage) ──────────
  | "controls"        // Project Controls / EVM dashboard
  | "monte-carlo"     // Monte Carlo confidence simulation
  | "oee"             // OEE Production Dashboard
  | "assets"          // Motor & Drive Assets register
  | "waste"           // Waste characterization & LLRW manifest
  | "cybersecurity"   // SCADA/ICS cybersecurity findings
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
    {
      citation: "DOE O 414.1D",
      title: "Quality Assurance — Document & Records Control",
      keyRequirement: "DOE contractors shall implement a documented Quality Assurance Program (10 criteria including document control, records, design control, procurement control, inspection, test control, nonconformance, corrective action). Documents (procedures, drawings, specs) shall be controlled for issue, review, and revision; records shall be identifiable, retrievable, and protected from loss or damage.",
      coverage: "covered",
      platformNote: "Submittals + RFI Log + DWP modules implement controlled review/issue workflows; Issue Log captures nonconformance and corrective action threads; Project Data Hub provides retrievable, time-stamped record storage. DOE O 414.1D 10-criterion compliance traceable.",
      askQ: "How does DOE O 414.1D structure document and records control on DOE capital projects?",
      blogLink: { label: "DOE O 414.1D Quality Assurance for Nuclear Programs", href: "/blog/doe-o-414-1d-quality-assurance-nuclear-programs" },
    },
    {
      citation: "NQA-1-2008 / 10 CFR 50 App B",
      title: "Nuclear Quality Assurance — Records",
      keyRequirement: "QA records (inspection reports, test results, calibration certs, NCRs, CARs, design verification, audit results) shall be specified, generated, authenticated, transmitted, and stored under controlled conditions for the life of the item or facility, or as specified by regulatory commitments. Records shall be protected against fire, theft, and environmental damage.",
      coverage: "partial",
      platformNote: "Submittals/RFI/DWP/Issue Log generate authenticated, timestamped records with audit trail in Project Data Hub; long-term storage redundancy is platform infrastructure. Formal NQA-1 / 10 CFR 50 App B compliance matrix pending.",
      askQ: "What does NQA-1 / 10 CFR 50 Appendix B require for QA records on nuclear programs?",
      blogLink: { label: "NQA-1-2008 Nuclear Quality Assurance", href: "/blog/nqa-1-2008-nuclear-quality-assurance-criteria" },
    },
    {
      citation: "DOE-STD-1098 §3.6",
      title: "Radiological Records Management",
      keyRequirement: "All radiological records (surveys, dosimetry, RWPs, contamination control records, instrument calibrations, ALARA reviews) shall be maintained per the DOE Radiological Control Standard and 10 CFR 835 record retention schedules — typically until license/permit termination plus statutory retention.",
      coverage: "partial",
      platformNote: "Survey, instrument calibration, and ALARA records all timestamped in Project Data Hub. Formal 10 CFR 835 / DOE-STD-1098 retention schedule enforcement (auto-archive, retention-clock dashboards) not yet implemented.",
      askQ: "What does DOE-STD-1098 require for radiological records management and retention?",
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
      blogLink: { label: "N_min Sample Size Guide", href: "/blog/marssim-sample-size-nmin-calculator" },
    },
    {
      citation: "MARSSIM Ch. 9 — WRS Test",
      title: "Wilcoxon Rank Sum (Class 1 FSS)",
      keyRequirement: "WRS test at α = 0.05, β = 0.10 required for Class 1 FSS clearance. Requires background reference area measurements taken concurrently.",
      coverage: "covered",
      platformNote: "WRS Calculator live on Kojie Tools. Computes W_s, W_critical, Z-score, and p-value with automatic PASS/FAIL at α = 0.05.",
      askQ: "What are the statistical requirements for the Wilcoxon Rank Sum test under MARSSIM Chapter 9?",
      toolLink: { label: "WRS Calculator", href: "/kojie-tools/wrs-calculator" },
      blogLink: { label: "WRS Field Guide", href: "/blog/marssim-wilcoxon-rank-sum-test" },
    },
    {
      citation: "MARSSIM Ch. 9 — Sign Test",
      title: "Sign Test (Class 2 & 3 FSS)",
      keyRequirement: "Sign Test required for Class 2 and 3 FSS clearance. Tests whether survey unit median is below DCGL_W.",
      coverage: "covered",
      platformNote: "Sign Test Calculator live on Kojie Tools. Computes S⁻, Z-score, p-value with PASS/FAIL at α = 0.05. EMC violations auto-detected.",
      askQ: "When is the Sign Test used under MARSSIM and what are the criteria for Class 2 and 3 clearance?",
      toolLink: { label: "Sign Test Calculator", href: "/kojie-tools/sign-test-calculator" },
      blogLink: { label: "Sign Test vs WRS Guide", href: "/blog/marssim-sign-test-vs-wrs" },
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
      blogLink: { label: "DCGL_W Derivation Guide", href: "/blog/dcgl-calculator-guide" },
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

  // ── MARSAME — Equipment & Materials Property Type ─────────────────────────
  marsame: [
    {
      citation: "NUREG-1575 Supp. 1 Ch. 1",
      title: "MARSAME Scope — Equipment & Materials",
      keyRequirement: "MARSAME (Multi-Agency Radiation Survey and Assessment of Materials and Equipment) is the companion to MARSSIM. It applies to the release of equipment, tools, scrap metal, and other property — not land, structures, or surfaces, which remain governed by MARSSIM.",
      coverage: "gap",
      platformNote: "Guardian QS survey units are modeled as rooms/structures (MARSSIM). No distinct equipment/materials property-type object exists yet — a scanned tool or crated component cannot currently be tracked through its own MARSAME lifecycle.",
      askQ: "What is the scope of MARSAME (NUREG-1575 Supplement 1) and how does it differ from MARSSIM?",
    },
    {
      citation: "MARSAME Ch. 2",
      title: "Impacted vs. Non-Impacted Property",
      keyRequirement: "Property must first be classified impacted (reasonable potential for residual radioactivity from licensed operations) or non-impacted before any release survey is designed.",
      coverage: "gap",
      platformNote: "Auto-classify engine only evaluates rooms (Class 1/2/3 by adjacency to hot cells). No impacted/non-impacted determination logic exists for discrete equipment or material lots.",
      askQ: "What criteria does MARSAME Chapter 2 use to classify property as impacted or non-impacted?",
    },
    {
      citation: "MARSAME Ch. 4 — Classification",
      title: "Class 1 / 2 / 3 Property Groups",
      keyRequirement: "Impacted property is classified Class 1, 2, or 3 based on likelihood and magnitude of residual contamination, mirroring MARSSIM survey-unit classification but applied to items or item populations rather than area.",
      coverage: "gap",
      platformNote: "No property-group classification workflow exists. MARSSIM Class 1/2/3 logic in this module is scoped to rooms, not equipment lots.",
      askQ: "How does MARSAME Chapter 4 classify equipment and materials into Class 1, 2, or 3 property groups?",
    },
    {
      citation: "MARSAME Ch. 5 — Survey Design",
      title: "Population Surveys for Item Groups",
      keyRequirement: "For groups of similar items (e.g. a lot of tools), MARSAME permits a statistical population survey design rather than surveying every individual item, provided the population is well-defined and homogeneous.",
      coverage: "gap",
      platformNote: "No item-population survey unit or sampling-plan generator exists. This module tracks individual scan/smear entries against fixed rooms only.",
      askQ: "When can a statistical population survey be used for equipment and materials under MARSAME Chapter 5?",
    },
    {
      citation: "MARSAME Ch. 6 — Surface & Volumetric Activity",
      title: "Surface vs. Volumetric Contamination",
      keyRequirement: "Equipment and materials must be evaluated for both surface (removable/fixed, dpm/100 cm²) and, where applicable, volumetric (activated or embedded) activity — unlike MARSSIM, which is primarily surface-focused for structures.",
      coverage: "partial",
      platformNote: "Direct scan and smear entries already record dpm/100 cm² beta-gamma and alpha values usable for equipment surface readings. Volumetric/activation assessment for bulk metal or components is not modeled.",
      askQ: "What is the difference between surface and volumetric activity assessment under MARSAME Chapter 6?",
    },
    {
      citation: "MARSAME Ch. 8 — Statistical Release Tests",
      title: "WRS / Sign Test Applied to Property",
      keyRequirement: "MARSAME uses the same nonparametric statistical tests as MARSSIM (Wilcoxon Rank Sum for Class 1, Sign Test for Class 2/3) to compare property survey results against the applicable DCGL.",
      coverage: "partial",
      platformNote: "The WRS and Sign Test calculators are statistically generic and can be run against equipment/material measurement sets today, but the platform does not yet label or store those runs as MARSAME property releases.",
      askQ: "How are the Wilcoxon Rank Sum and Sign Test applied to equipment and materials releases under MARSAME Chapter 8?",
      toolLink: { label: "WRS Calculator", href: "/kojie-tools/wrs-calculator" },
    },
    {
      citation: "10 CFR 20.1402 / NRC RG 1.86",
      title: "Unrestricted Release of Property",
      keyRequirement: "Equipment and materials released for unrestricted use must meet the same ≤25 mrem/yr TEDE criterion (10 CFR 20.1402) and, where used, NRC RG 1.86 surface contamination limits (≤5,000 dpm/100 cm² beta-gamma total, ≤500 dpm/100 cm² alpha removable).",
      coverage: "covered",
      platformNote: "DCGL Calculator and RG 1.86 threshold checks already apply the correct numeric limits regardless of whether the item being measured is a structure surface or a piece of equipment.",
      askQ: "Do the 10 CFR 20.1402 dose criterion and NRC RG 1.86 surface limits apply the same way to equipment as to structures?",
      toolLink: { label: "DCGL Calculator", href: "/kojie-tools/dcgl-calculator" },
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
      blogLink: { label: "ALARA Field Guide", href: "/blog/alara-nuclear-decommissioning" },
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
    {
      citation: "DOE G 413.3-10A",
      title: "EVMS Description Guide — Progress Claims",
      keyRequirement: "DOE capital projects ≥ $20M must use an EIA-748 compliant Earned Value Management System. Progress claims (invoices) shall be supported by BCWP (earned value), measured against an integrated Performance Measurement Baseline (PMB) with monthly variance analysis (CV, SV, CPI, SPI, EAC, VAC, TCPI).",
      coverage: "covered",
      platformNote: "Guardian QS Claims + EVM module compute earned value from BOQ progress, generate CPI/SPI, produce variance narratives, and tie progress claims to baseline performance — exactly the EIA-748 structure DOE G 413.3-10A requires.",
      askQ: "How does DOE G 413.3-10A apply EIA-748 EVMS to progress claim certification on capital projects?",
      toolLink: { label: "EVM Calculator", href: "/kojie-tools/evm-calculator" },
      blogLink: { label: "Project S-Curve & EVM Reporting", href: "/blog/project-s-curve-earned-value-management-reporting-guide" },
    },
    {
      citation: "DOE G 413.3-21",
      title: "Cost Estimating Guide — Claim Substantiation",
      keyRequirement: "Cost estimates and change-order claims shall be classified per AACE 18R-97 (Class 5 conceptual through Class 1 definitive) and supported by basis-of-estimate documentation, escalation factors, and contingency derivation. Claims for added cost require a defensible BoE traceable to the approved baseline.",
      coverage: "partial",
      platformNote: "BOQ + Claims module captures line-item BoE inputs and links claims to baselines; AACE class designation per claim line item not yet templated.",
      askQ: "What does DOE G 413.3-21 require for cost-estimate quality and basis-of-estimate when substantiating a project claim?",
      blogLink: { label: "AACE RP 18R-97 Cost Estimate Classification", href: "/blog/aace-rp-18r-97-cost-estimate-classification-system" },
    },
    {
      citation: "AACE RP 18R-97",
      title: "Cost Estimate Classification System",
      keyRequirement: "Five-class system (Class 1 definitive ±5–15%, Class 2 budget ±10–25%, Class 3 ±15–30%, Class 4 ±20–50%, Class 5 conceptual ±30–100%) tied to project maturity. The class governs the contingency that may legitimately be claimed and the variance threshold that triggers a change.",
      coverage: "partial",
      platformNote: "Guardian QS BOQ supports estimate revisions and contingency rollups. Per-line-item AACE class tagging and class-driven variance threshold flags are a planned bridge to the Risk and Contingency modules.",
      askQ: "How does AACE RP 18R-97 classify cost estimates and govern allowable contingency on each class?",
      blogLink: { label: "AACE RP 18R-97 Classification System", href: "/blog/aace-rp-18r-97-cost-estimate-classification-system" },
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
    {
      citation: "DOE G 413.3-7A",
      title: "Risk Management Guide — Quantitative Analysis",
      keyRequirement: "DOE capital-asset projects shall maintain a Risk Management Plan with a qualitative risk register (probability × consequence) and, at CD-2 and beyond, a quantitative cost/schedule risk analysis (Monte Carlo) producing P-50 and P-80 confidence levels. Contingency shall be derived from the quantitative analysis, not arbitrarily set.",
      coverage: "covered",
      platformNote: "Guardian QS Risk Register captures probability/impact scoring and mitigation; Monte Carlo Simulator runs project-level cost/schedule risk yielding P-50/P-80 outputs that feed Contingency Plan. End-to-end matches the DOE G 413.3-7A workflow.",
      askQ: "What does DOE G 413.3-7A require for project risk management, P-50/P-80 confidence analysis, and contingency derivation?",
      blogLink: { label: "AACE RP 40R-08 Contingency Determination", href: "/blog/aace-rp-40r-08-contingency-risk-determination" },
    },
    {
      citation: "AACE RP 40R-08",
      title: "Contingency Estimation — Risk Analysis Basis",
      keyRequirement: "Contingency on capital projects shall be determined from a risk-based analysis (expected-value or Monte Carlo) rather than a deterministic percentage. P-50 typically used for budgetary; P-80/P-90 for management reserve allocation.",
      coverage: "covered",
      platformNote: "Monte Carlo Risk Simulator outputs full P-distributions; Contingency Plan documents the AACE 40R-08 basis. EVM module surfaces contingency burndown across the project lifecycle.",
      askQ: "How does AACE RP 40R-08 require capital-project contingency to be determined from a quantitative risk analysis?",
      blogLink: { label: "AACE RP 40R-08 Contingency Determination", href: "/blog/aace-rp-40r-08-contingency-risk-determination" },
    },
    {
      citation: "ISO 31000:2018",
      title: "Risk Management — Principles & Framework",
      keyRequirement: "Establish risk context, identify, analyze, evaluate, treat, monitor, and communicate risks as an integrated framework. Risks shall be tied to organizational objectives with documented acceptance criteria and treatment plans.",
      coverage: "covered",
      platformNote: "Guardian QS Risk Register implements the ISO 31000 lifecycle (identify → analyze → evaluate → treat → monitor) with owner assignment and status tracking; risk acceptance criteria editable per project.",
      askQ: "How does ISO 31000:2018 structure the risk management framework for capital projects?",
      blogLink: { label: "ISO 31000:2018 Risk Management Framework", href: "/blog/iso-31000-2018-risk-management-framework-guide" },
    },
    {
      citation: "DOE O 440.1B",
      title: "Worker Safety & Health Program",
      keyRequirement: "DOE contractors shall maintain a Worker Safety and Health Program integrating hazard analysis, controls hierarchy (elimination → substitution → engineering → administrative → PPE), and continuous improvement. Hazard Site Assessments and Job Hazard Analyses are required pre-work products.",
      coverage: "partial",
      platformNote: "Hazard Site Assessment (HSA) page captures site hazards, HAZWOPER triggers, and control hierarchy. Formal JHA per work activity and 10 CFR 851 cross-mapping pending future build.",
      askQ: "What does DOE O 440.1B require for contractor worker safety and health programs and hazard analysis on D&D projects?",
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
    {
      citation: "DOE O 413.3B — CD-4 Project Final Report",
      title: "DOE Capital Project Closeout Reporting",
      keyRequirement: "At CD-4 (Approve Start of Operations or Project Completion), the project shall produce a Final Project Report documenting baseline-vs-actual cost and schedule performance, lessons learned, scope completion verification, and turnover of operating documentation. Monthly progress reports preceding CD-4 shall include CV/SV, CPI/SPI, EAC, VAC, and a forecast of CD-4 completion.",
      coverage: "covered",
      platformNote: "Monthly Project Report renders CPI/SPI, BAC/EAC/VAC, baseline-vs-actual cost curves, and a DOE-aligned narrative — directly usable as monthly DOE O 413.3B reporting and as the data spine for the CD-4 Final Project Report.",
      askQ: "What reporting does DOE O 413.3B require for monthly progress and CD-4 project closeout?",
      toolLink: { label: "EVM Calculator", href: "/kojie-tools/evm-calculator" },
      blogLink: { label: "DOE O 413.3B Capital Project Management", href: "/blog/doe-order-413-3b-capital-project-management-federal" },
    },
    {
      citation: "DOE G 413.3-10A — Monthly EVMS Reporting",
      title: "EVMS Format 1–5 Performance Reports",
      keyRequirement: "Monthly EVMS performance reports shall include Format 1 (WBS performance), Format 5 (variance narratives explaining drivers, impacts, corrective actions for any CV or SV exceeding thresholds), and an Estimate at Complete supported by trend analysis.",
      coverage: "partial",
      platformNote: "Monthly Report includes per-WBS earned value, variance narratives, and EAC. Formal Format 1 / Format 5 templated outputs to a DOE-acceptable layout pending future iteration.",
      askQ: "What monthly EVMS performance report formats does DOE G 413.3-10A require for capital projects?",
      toolLink: { label: "EVM Calculator", href: "/kojie-tools/evm-calculator" },
      blogLink: { label: "Project S-Curve & EVM Reporting", href: "/blog/project-s-curve-earned-value-management-reporting-guide" },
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
    {
      citation: "DOE O 413.3B",
      title: "Program & Project Management for the Acquisition of Capital Assets",
      keyRequirement: "DOE capital asset projects ≥ $50M follow the Critical Decision (CD-0 through CD-4) gated framework. Each CD requires a documented basis: mission need, alternatives analysis, performance baseline, and start of operations approval.",
      coverage: "covered",
      platformNote: "Project Controls dashboard tracks scope/cost/schedule baselines compatible with CD-2 baseline approval and CD-3 execution monitoring. Monte Carlo confidence simulator produces the 80th-percentile cost/schedule estimate that DOE-STD-1189 and DOE G 413.3-7A require for CD approvals.",
      askQ: "What does DOE O 413.3B require for the Critical Decision framework on capital asset projects?",
      blogLink: { label: "DOE O 413.3B Guide", href: "/blog/doe-order-413-3b-capital-project-management-federal" },
    },
    {
      citation: "DOE O 458.1",
      title: "Radiation Protection of the Public and the Environment",
      keyRequirement: "DOE sites must limit public dose to ≤ 100 mrem/yr from all DOE pathways combined, document a radiological clearance process, and maintain an Environmental Monitoring Plan.",
      coverage: "covered",
      platformNote: "DCGL Calculator and ALARA tools quantify dose from residual activity. Survey records and air-sample logs feed the documented clearance trail required for unrestricted release.",
      askQ: "What does DOE O 458.1 require for public dose limits and radiological clearance at DOE sites?",
      blogLink: { label: "DOE O 458.1 Guide", href: "/blog/doe-order-458-1-radiation-protection-doe-sites" },
    },
    {
      citation: "10 CFR 835",
      title: "Occupational Radiation Protection (DOE-Specific)",
      keyRequirement: "DOE-specific occupational dose limit: 5 rem/yr TEDE total. ALARA program required, internal-dose monitoring at ≥ 100 mrem/yr CEDE, external-dose monitoring at ≥ 100 mrem/yr deep-dose. Distinct from NRC's 10 CFR 20 — the two regimes apply to different licensee classes.",
      coverage: "partial",
      platformNote: "ALARA Estimator and DAC Calculator produce dose-rate, stay-time, and DAC-hour outputs aligned with 10 CFR 835.209(c) monitoring triggers. Worker-by-worker cumulative dose ledger and 10 CFR 835.401 monitoring threshold workflow not yet automated.",
      askQ: "How does 10 CFR 835 (DOE) differ from 10 CFR 20 (NRC) for occupational radiation protection?",
      toolLink: { label: "ALARA Estimator", href: "/kojie-tools/alara-calculator" },
    },
  ],

  // ── Project Controls / EVM (DOE O 413.3B + DOE G 413.3-10A) ──────────────
  controls: [
    {
      citation: "DOE O 413.3B §3.b",
      title: "Performance Baseline Management",
      keyRequirement: "Capital asset projects ≥ $50M must establish and maintain a Performance Baseline (scope, cost, schedule) at CD-2. Variance from baseline triggers Baseline Change Proposal (BCP) requiring federal approval per the CD-3 execution authority.",
      coverage: "covered",
      platformNote: "Project Controls dashboard maintains BOQ-derived scope baseline, EVM cost baseline (PV/EV/AC over time), and project-level schedule milestones. Baselines module captures the CD-2 snapshot and the Baseline Compare page shows variance against any prior baseline.",
      askQ: "What does DOE O 413.3B require for Performance Baseline establishment and change control?",
      blogLink: { label: "DOE O 413.3B Guide", href: "/blog/doe-order-413-3b-capital-project-management-federal" },
    },
    {
      citation: "DOE G 413.3-10A",
      title: "Earned Value Management System Description Guide",
      keyRequirement: "Projects ≥ $20M total project cost shall implement an EIA-748 compliant EVMS. Monthly reporting must include Cumulative-to-Date and Period values for PV, EV, AC, plus the 7 standard variances/indices: SV, CV, SPI, CPI, EAC, ETC, VAC.",
      coverage: "covered",
      platformNote: "EVM module computes PV/EV/AC per period and derives CPI, SPI, CV, SV from cumulative snapshots. Monte Carlo route uses CPI history (≥ 2 periods) to produce a probabilistic EAC consistent with DOE G 413.3-10A §4.4 forecasting guidance.",
      askQ: "What does DOE G 413.3-10A require for monthly EVM reporting on DOE capital projects?",
      toolLink: { label: "EVM Calculator", href: "/kojie-tools/evm-calculator" },
      blogLink: { label: "S-Curve & EVM Reporting", href: "/blog/project-s-curve-earned-value-management-reporting-guide" },
    },
    {
      citation: "DOE G 413.3-21",
      title: "Cost Estimating Guide",
      keyRequirement: "Cost estimates must be classified per AACE 18R-97 Class 1 through Class 5 with appropriate accuracy ranges. Class 1 (CD-3 baseline) accuracy: -10% / +15%. Class 2 (CD-2 baseline) accuracy: -15% / +20%. Risk-based contingency required per AACE 40R-08.",
      coverage: "partial",
      platformNote: "BOQ + EVM tracks the actual cost detail required for a Class 1/2 estimate. Monte Carlo simulator produces the risk-weighted contingency consistent with AACE 40R-08. Formal AACE classification metadata field per estimate is not yet captured.",
      askQ: "What does DOE G 413.3-21 require for AACE estimate classification and contingency on DOE projects?",
      blogLink: { label: "AACE 18R-97 Cost Estimate Class", href: "/blog/aace-rp-18r-97-cost-estimate-classification-system" },
    },
    {
      citation: "DCMA 14-Point Schedule Assessment",
      title: "Federal Schedule Quality Metrics",
      keyRequirement: "DOE adopts the DCMA 14-point assessment for federal project schedules: logic links, leads, lags, relationships, hard constraints, high float, negative float, high duration, invalid dates, resources, missed tasks, critical path test, CPLI, and BEI.",
      coverage: "partial",
      platformNote: "Project Controls module captures schedule milestones and EVM-derived SPI. A formal 14-point auto-assessment against the project schedule is not yet implemented (BEI and CPLI are surfaced in Monte Carlo schedule confidence).",
      askQ: "What is the DCMA 14-point schedule assessment and how does DOE apply it?",
      blogLink: { label: "DCMA 14-Point Guide", href: "/blog/dcma-14-point-schedule-assessment-guide" },
    },
    {
      citation: "GAO Schedule Assessment Guide (GAO-16-89G)",
      title: "Best Practices for Project Schedules",
      keyRequirement: "Federal schedules must be (1) comprehensive, (2) well-constructed, (3) credible, and (4) controlled. Each best-practice characteristic includes specific testable criteria — total of 30+ items the GAO uses for federal project oversight.",
      coverage: "partial",
      platformNote: "Project Controls and Baselines modules capture milestone-level schedule data and the baseline-vs-actual variance trail required for the 'controlled' characteristic. Full GAO-style auto-assessment is a planned future module.",
      askQ: "What does the GAO Schedule Assessment Guide require for federal project schedules?",
      blogLink: { label: "GAO Schedule Assessment", href: "/blog/gao-schedule-assessment-guide-2015" },
    },
    {
      citation: "DOE O 414.1D",
      title: "Quality Assurance",
      keyRequirement: "All DOE work, including capital asset acquisition, must be performed under a documented QA Program meeting the 10 management/performance/assessment criteria. Suspect/counterfeit items, supplier qualification, and corrective action are mandatory.",
      coverage: "partial",
      platformNote: "NCR module auto-creates events on DCGL breach (corrective action criterion). Supply Chain page tracks vendor risk (supplier qualification criterion). Formal documented QA Program per 10 CFR 830 Subpart A is a customer-side document, not auto-generated.",
      askQ: "What does DOE O 414.1D require for the QA program on DOE projects?",
      blogLink: { label: "DOE O 414.1D Guide", href: "/blog/doe-o-414-1d-quality-assurance-nuclear-programs" },
    },
  ],

  // ── Monte Carlo Confidence Simulation (DOE G 413.3-7A) ───────────────────
  "monte-carlo": [
    {
      citation: "DOE G 413.3-7A",
      title: "Risk Management Guide for DOE Capital Asset Projects",
      keyRequirement: "Risk management is mandatory at every Critical Decision. Quantitative risk analysis shall produce P-50 (most likely) and P-80 (high-confidence) cost and schedule outcomes. Contingency is set at the P-80 level for CD-2 baseline approval.",
      coverage: "covered",
      platformNote: "Monte Carlo simulator runs 10,000 iterations from real CPI history + risk-register events + pending-change probabilities and reports P-10/P-50/P-80/P-90 cost-at-completion and schedule-at-completion percentiles, exactly matching the DOE G 413.3-7A P-80 contingency-setting workflow.",
      askQ: "What does DOE G 413.3-7A require for quantitative risk analysis on DOE capital projects?",
    },
    {
      citation: "AACE RP 40R-08",
      title: "Contingency Estimating — Risk Analysis Approach",
      keyRequirement: "Project contingency shall be derived from quantitative analysis of identified risks using simulation (Monte Carlo or expected-value) rather than rule-of-thumb percentages. Contingency reported at the chosen confidence level (typically P-80 for capital projects).",
      coverage: "covered",
      platformNote: "Monte Carlo simulator implements exactly this — open risks from the Risk Register become discrete events with P × I draws over 10,000 iterations, producing a P-80 contingency consistent with AACE 40R-08.",
      askQ: "What does AACE RP 40R-08 require for risk-based contingency estimating?",
      blogLink: { label: "AACE 40R-08 Contingency", href: "/blog/aace-rp-40r-08-contingency-risk-determination" },
    },
    {
      citation: "AACE RP 52R-06",
      title: "Schedule Risk Analysis",
      keyRequirement: "Schedule risk analysis shall use probabilistic duration distributions (PERT, triangular) on activities and risk-register events to produce a probabilistic completion-date distribution. Reported at P-50 and P-80 minimum.",
      coverage: "covered",
      platformNote: "Monte Carlo simulator produces P-50 and P-80 schedule-at-completion percentiles from CPI-history-derived distributions and discrete risk events. Output is suitable for AACE 52R-06 reporting.",
      askQ: "What does AACE RP 52R-06 require for schedule risk analysis?",
      blogLink: { label: "AACE 52R-06 Schedule Risk", href: "/blog/aace-rp-52r-06-schedule-risk-analysis-guide" },
    },
    {
      citation: "ISO 31000:2018",
      title: "Risk Management — Principles & Guidelines",
      keyRequirement: "Risk management framework requires a documented risk-identification process, qualitative & quantitative analysis, treatment, monitoring, and communication. ISO 31000 is the international companion to DOE G 413.3-7A.",
      coverage: "partial",
      platformNote: "Risk Register captures identified risks with P × I scoring. Monte Carlo provides quantitative analysis. Formal ISO 31000 documented framework artifact (risk policy, governance) is a customer-side document.",
      askQ: "How does ISO 31000:2018 align with DOE G 413.3-7A for capital project risk management?",
      blogLink: { label: "ISO 31000 Risk Mgmt", href: "/blog/iso-31000-2018-risk-management-framework-guide" },
    },
    {
      citation: "DOE O 413.3B Appendix C",
      title: "Independent Cost Review (ICR) / Independent Cost Estimate (ICE)",
      keyRequirement: "Capital asset projects ≥ $100M require an independent cost review (ICR) at CD-2; projects ≥ $750M require an independent cost estimate (ICE). The federal ICR/ICE serves as the independent benchmark against the project's bottoms-up estimate.",
      coverage: "partial",
      platformNote: "Monte Carlo P-80 cost-at-completion provides the probabilistic bottoms-up estimate against which an ICR/ICE is compared. Formal ICR/ICE workflow (independent estimator, side-by-side variance report) is a federal-side activity, not platform-automated.",
      askQ: "When does DOE O 413.3B require an Independent Cost Review or Independent Cost Estimate?",
    },
  ],

  // ── OEE Production Dashboard (DOE O 433.1B + ISO 22400) ──────────────────
  oee: [
    {
      citation: "DOE O 433.1B",
      title: "Maintenance Management Program for DOE Nuclear Facilities",
      keyRequirement: "DOE nuclear facilities must implement a documented Maintenance Management Program covering work planning, equipment performance trending, post-maintenance testing, and root-cause analysis for repetitive failures. Equipment availability and reliability metrics required.",
      coverage: "partial",
      platformNote: "OEE Production Dashboard tracks shift-by-shift Availability, Performance, and Quality with line-level rollups — the equipment-performance trending data DOE O 433.1B requires. Asset Register captures maintenance status (active/standby/maintenance/failed) per motor. Formal post-maintenance test workflow and root-cause documentation not yet templated.",
      askQ: "What does DOE O 433.1B require for maintenance management at DOE nuclear facilities?",
      toolLink: { label: "OEE Calculator", href: "/kojie-tools/oee-calculator" },
    },
    {
      citation: "ISO 22400-2",
      title: "Manufacturing Operations Management — KPIs",
      keyRequirement: "OEE = Availability × Performance × Quality is the international standard KPI for manufacturing equipment effectiveness. World-class is ≥ 85%; typical industry 60-75%.",
      coverage: "covered",
      platformNote: "OEE Dashboard implements the canonical OEE = A × P × Q formula server-side (Sweep 21 BUG #8 fix derives composite from components, with optional ?strict=true validation Sweep 21 BATCH 5 item #2). Rolling-average gauges report OEE/A/P/Q across all logged shifts.",
      askQ: "What does ISO 22400-2 specify for OEE calculation and reporting?",
      toolLink: { label: "OEE Calculator", href: "/kojie-tools/oee-calculator" },
    },
    {
      citation: "DOE O 422.1",
      title: "Conduct of Operations Requirements",
      keyRequirement: "DOE facility operations require documented shift turnover, log-keeping, equipment status awareness, and abnormal-event response. Shift logs are a primary record for regulatory inspection.",
      coverage: "partial",
      platformNote: "OEE Dashboard's per-shift logging captures planned time, downtime causes, and quality data — the operational-record backbone Conduct of Operations requires. Formal shift-turnover sign-off workflow and abnormal-event alarm log not yet integrated.",
      askQ: "What does DOE O 422.1 require for shift operations at DOE facilities?",
    },
    {
      citation: "SLA / Uptime Best Practices",
      title: "Equipment Availability SLA Reporting",
      keyRequirement: "Service Level Agreements for facility operations typically specify ≥ 99% equipment uptime for safety-critical systems (≤ 87.6 hr/yr downtime). OEE Availability < 99% on safety-critical equipment requires written justification.",
      coverage: "covered",
      platformNote: "OEE Dashboard Availability column directly tracks shift-level availability percent. Cross-link to Asset Register surfaces which motors are in 'maintenance' or 'failed' status — the inputs that drive availability losses.",
      askQ: "What SLA uptime targets apply to safety-critical equipment in nuclear facilities?",
      blogLink: { label: "SLA Uptime Reference", href: "/blog/sla-uptime-what-does-99-9-mean" },
    },
  ],

  // ── Motor & Drive Assets (DOE O 433.1B + 10 CFR 50 Appendix B) ───────────
  assets: [
    {
      citation: "DOE O 433.1B §4.b",
      title: "Equipment Performance Trending",
      keyRequirement: "Maintenance Management Program shall trend equipment performance, identify degrading conditions before failure, and link maintenance work orders to equipment in a documented register. Asset register is the foundation.",
      coverage: "covered",
      platformNote: "Asset Register captures every motor/VFD with nameplate data (HP, voltage, frame, FLA, RPM), drive details (make, model, kVA), and current operational status. Vibration/alarm notes flag degrading conditions per asset for trending.",
      askQ: "What does DOE O 433.1B require for the equipment register and performance trending?",
    },
    {
      citation: "10 CFR 50 Appendix B",
      title: "Quality Assurance Criteria for Nuclear Power Plants",
      keyRequirement: "Criterion XII (Control of Measuring and Test Equipment) and Criterion XIV (Inspection, Test, and Operating Status) require documented identification of plant equipment and tracking of operational status. Applies to D&D as long as licensed material remains.",
      coverage: "partial",
      platformNote: "Asset Register provides the equipment identification and operational-status tracking 10 CFR 50 App B Criterion XIV requires. Calibration-due alerting per Criterion XII not yet automated for measurement instruments (only survey instruments via NUREG-1757 cal date).",
      askQ: "What does 10 CFR 50 Appendix B require for equipment identification and status tracking?",
      blogLink: { label: "10 CFR 50 App B Guide", href: "/blog/10-cfr-50-appendix-b-quality-assurance-nuclear-power" },
    },
    {
      citation: "NEC 430 (NFPA 70 Article 430)",
      title: "Motor Branch Circuit & Controller Sizing",
      keyRequirement: "Conductor ampacity, OCPD, motor controller, and disconnecting means sized per NEC 430.6/430.22/430.52/430.110. Locked-rotor code letter per NEC 430.7(B) for inrush analysis.",
      coverage: "covered",
      platformNote: "Asset Register stores FLA and starter type. Motor Circuit Calculator (Kojie Tools) computes NEC 430-compliant conductor AWG, OCPD, controller, and disconnect from Asset Register data. Motor Starting Analysis Calculator handles locked-rotor inrush.",
      askQ: "What does NEC 430 require for motor branch circuit and controller sizing?",
      toolLink: { label: "Motor Circuit Calculator", href: "/kojie-tools/motor-circuit-calculator" },
    },
    {
      citation: "NQA-1-2008",
      title: "Quality Assurance for Nuclear Facility Applications",
      keyRequirement: "ASME NQA-1 is the consensus QA standard adopted by both NRC (10 CFR 50 App B) and DOE (10 CFR 830 Subpart A) for nuclear facility applications. Equipment classification, qualification, and configuration control are required.",
      coverage: "partial",
      platformNote: "Asset Register provides the equipment configuration baseline NQA-1 Part II Subpart 2.4 requires. Formal equipment-qualification status field (Q/non-Q designation) not yet captured.",
      askQ: "What does NQA-1-2008 require for nuclear facility equipment configuration control?",
      blogLink: { label: "NQA-1 Guide", href: "/blog/nqa-1-2008-nuclear-quality-assurance-criteria" },
    },
  ],

  // ── Waste Characterization & LLRW Manifest (DOE M 435.1-1 + 10 CFR 61) ───
  waste: [
    {
      citation: "DOE O 435.1 / DOE M 435.1-1",
      title: "Radioactive Waste Management",
      keyRequirement: "DOE radioactive waste must be classified (HLW, TRU, LLW), characterized to support safe handling and disposal, and tracked from generation through final disposition. Waste Acceptance Criteria (WAC) of the receiving facility govern acceptance.",
      coverage: "partial",
      platformNote: "Waste Characterization page captures isotope mix, activity, and physical/chemical form per waste stream. LLRW Manifest page generates the shipping documentation required for transport. Cradle-to-grave tracking ledger across multiple waste streams not yet auto-rolled-up at the project level.",
      askQ: "What does DOE M 435.1-1 require for radioactive waste characterization and tracking?",
    },
    {
      citation: "10 CFR 61.55",
      title: "Waste Classification (Class A / B / C / GTCC)",
      keyRequirement: "Low-Level Radioactive Waste classified by radionuclide concentration: Class A (least restrictive), B, C (most restrictive for near-surface disposal), GTCC (greater than Class C — not generally suitable for near-surface). Sum-of-Fractions formula across all radionuclides.",
      coverage: "covered",
      platformNote: "LLRW Manifest page applies the 10 CFR 61.55 Sum-of-Fractions classification to each shipment. Class A/B/C threshold breach is flagged. GTCC waste is identified for special-handling disposition.",
      askQ: "How does 10 CFR 61.55 classify low-level radioactive waste and what is the Sum-of-Fractions test?",
      blogLink: { label: "10 CFR 61 Waste Class Guide", href: "/blog/10-cfr-61-waste-classification-nuclear-dd" },
    },
    {
      citation: "10 CFR 20.2006 / DOT 49 CFR 173",
      title: "LLRW Transportation Manifest",
      keyRequirement: "LLRW shipments require a uniform waste manifest (NRC Form 540/541/542). Curie content, isotope mix, physical/chemical form, and waste class disclosed to the receiving facility before shipment.",
      coverage: "partial",
      platformNote: "LLRW Manifest page generates the data inputs (isotope mix, activity, class) required for NRC Form 540/541/542 completion. Direct NRC-form PDF generation not yet implemented.",
      askQ: "What does 10 CFR 20.2006 require for the LLRW transportation manifest?",
    },
    {
      citation: "DOE O 458.1 §4.b",
      title: "Radiological Clearance for Material Release",
      keyRequirement: "Material from radiologically controlled areas may only be released after meeting authorized release limits. Clearance survey, documented release-limit comparison, and signed release record required.",
      coverage: "partial",
      platformNote: "DCGL Calculator provides the release-limit comparison. Survey records establish the clearance basis. Formal signed-release-record workflow with approver chain not yet automated.",
      askQ: "What does DOE O 458.1 require for radiological clearance of materials before release?",
      blogLink: { label: "DOE O 458.1 Guide", href: "/blog/doe-order-458-1-radiation-protection-doe-sites" },
    },
    {
      citation: "Decay-in-Storage Strategy",
      title: "Short-Half-Life Waste Cost Reduction",
      keyRequirement: "Waste containing only radionuclides with half-life ≤ 120 days (per 10 CFR 35.92 reference list) may be held in decay storage for ≥ 10 half-lives, then released as non-radioactive waste — eliminating LLRW disposal cost.",
      coverage: "covered",
      platformNote: "Decay-in-Storage Calculator and the strategy guide blog quantify when DIS is cost-effective vs. direct LLRW disposal. Waste Characterization page can flag candidate streams.",
      askQ: "When is decay-in-storage cost-effective vs direct LLRW disposal?",
      blogLink: { label: "Decay-in-Storage Cost Strategy", href: "/blog/decay-in-storage-nuclear-dd-cost-strategy" },
    },
  ],

  // ── SCADA / ICS Cybersecurity (DOE O 205.1C + IEC 62443 + NIST 800-82) ───
  cybersecurity: [
    {
      citation: "DOE O 205.1C",
      title: "Department of Energy Cyber Security Program",
      keyRequirement: "All DOE information systems and operational technology (OT/ICS) must be assessed under the DOE Cyber Security Program, which adopts NIST SP 800-53 controls baseline + DOE-specific OT augmentations. Risk-Based Decision (RBD) authorization required before operation.",
      coverage: "partial",
      platformNote: "Cybersecurity Findings module captures SCADA/ICS findings with severity scoring and auto-creates Intel Notes on critical/high (Sweep 21 BATCH 4 audit). Formal NIST 800-53 control-mapping per finding and RBD workflow not yet automated.",
      askQ: "What does DOE O 205.1C require for the cyber security of DOE operational technology systems?",
    },
    {
      citation: "NIST SP 800-82 Rev. 3",
      title: "Guide to Operational Technology (OT) Security",
      keyRequirement: "ICS / SCADA cybersecurity requires network segmentation (Purdue Model), protocol-level controls (Modbus TCP, DNP3, OPC), patch management constrained by safety, and incident-response procedures specific to OT environments.",
      coverage: "covered",
      platformNote: "Cybersecurity module flags Modbus TCP findings as IEC 62443 SR-3.1 gaps. Page Intelligence cross-references SCADA protocols against motor assets and nuclear D&D radiation monitoring access controls.",
      askQ: "What does NIST SP 800-82 Rev. 3 require for OT/ICS cybersecurity?",
      blogLink: { label: "NIST 800-82 ICS/SCADA Guide", href: "/blog/nist-sp-800-82-ics-scada-cybersecurity-guide" },
    },
    {
      citation: "IEC 62443",
      title: "Industrial Communication Networks — IT Security",
      keyRequirement: "IEC 62443 defines security levels (SL 1-4) and system requirements (SR 1-7) for industrial automation. SR-3.1 (Communication Integrity) specifically requires authenticated/integrity-protected protocols — Modbus TCP without TLS/auth violates SR-3.1.",
      coverage: "covered",
      platformNote: "Cybersecurity findings auto-flag Modbus TCP without authentication as IEC 62443 SR-3.1 gap. Per-finding severity rolls up to a project cyber-risk posture surfaced in Watchdog/Triad reports.",
      askQ: "What does IEC 62443 SR-3.1 require for industrial protocol communication integrity?",
    },
    {
      citation: "10 CFR 73.54",
      title: "NRC Cyber Security Program (Power Reactors)",
      keyRequirement: "Power reactor licensees must implement a Cyber Security Plan protecting Critical Digital Assets (CDAs) supporting safety, security, and emergency-preparedness functions. Defense-in-depth, monitoring, and incident response required.",
      coverage: "partial",
      platformNote: "Cybersecurity module provides the finding-tracking and severity-classification backbone for a 10 CFR 73.54 program. Formal CDA inventory and defense-in-depth architecture diagrams not platform-generated (customer-side artifacts).",
      askQ: "What does NRC 10 CFR 73.54 require for cyber security at power reactor sites?",
    },
  ],
};
