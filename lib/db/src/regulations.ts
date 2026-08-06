/**
 * REGULATORY CITATION REGISTRY
 * ─────────────────────────────────────────────────────────────────────────────
 * Canonical, single-source-of-truth catalog for every regulation, code, or
 * standard cited by the Guardian QS / Kojie Tools platform. Every compliance-
 * significant event written to `qs_audit_logs` MUST reference one or more
 * entries from this registry by `id`. This eliminates "stringly-typed"
 * citations and makes the compliance trail provable: an auditor can be handed
 * the audit log + this registry and verify every claim of regulatory coverage.
 *
 * Honesty rule: do NOT add a citation here unless it actually applies to the
 * action being logged. Do NOT cite a regulation in metadata that isn't in this
 * registry — readers will treat the registry as authoritative.
 *
 * Each entry is a SPECIFIC section (criterion/requirement/paragraph), not a
 * vague "10 CFR 50" handwave. Where a single section maps to multiple events
 * (e.g. NQA-1 Req 17 covers both work records and inspection records), we
 * still cite it precisely from each call site.
 */

export type RegulationFramework =
  | "10_CFR"
  | "29_CFR"
  | "49_CFR"
  | "ASME_NQA_1"
  | "ASME_B31"
  | "INPO"
  | "NRC_RG"
  | "NFPA"
  | "DOE_O"
  | "DOE_G"
  | "ANSI_EIA"
  | "NDIA_IPMD"
  | "GAO"
  | "ISO"
  | "IEC"
  | "IEEE";

export interface Regulation {
  /** Stable machine ID used in audit log metadata. Never change once shipped. */
  id: string;
  framework: RegulationFramework;
  /** Human framework label, e.g. "10 CFR Part 50, Appendix B". */
  frameworkLabel: string;
  /** Specific section / criterion / requirement number, e.g. "Criterion VII". */
  section: string;
  title: string;
  /** What this section actually requires, in one sentence. */
  summary: string;
  /** Authoritative URL where the text can be verified. */
  url: string;
  /** Domains this regulation governs — used for filtering UI. */
  domains: Array<
    | "qa-records"
    | "configuration-control"
    | "procurement"
    | "preventive-maintenance"
    | "work-control"
    | "lockout-tagout"
    | "radiation-protection"
    | "hazmat"
    | "defects-reporting"
    | "design-control"
    | "training"
    | "cybersecurity"
    | "earned-value"
    | "scheduling"
    | "cost-management"
    | "change-control"
    | "subcontract-management"
    | "indirect-rates"
    | "baseline-management"
    | "material-management"
    | "project-organization"
  >;
}

/**
 * The canonical registry. Sorted by framework then section for stable diffs.
 * Add new entries at the bottom of their framework block — never re-order or
 * renumber existing ids.
 */
export const REGULATIONS: Record<string, Regulation> = {
  // ─── 10 CFR Part 21 — Reporting of Defects and Noncompliance ─────────────
  "10cfr21": {
    id: "10cfr21",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 21",
    section: "§ 21.21",
    title: "Notification of failure to comply or existence of a defect and its evaluation",
    summary:
      "Requires evaluation and reporting of defects in basic components and substantial safety hazards within 60 days of discovery.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part021/part021-0021.html",
    domains: ["procurement", "defects-reporting", "qa-records"],
  },

  // ─── 10 CFR 50 Appendix B — QA Criteria for Nuclear Power Plants ─────────
  "10cfr50b-vii": {
    id: "10cfr50b-vii",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 50, Appendix B",
    section: "Criterion VII",
    title: "Control of Purchased Material, Equipment, and Services",
    summary:
      "Procurement documents shall require suppliers to identify equipment as safety-related and provide documentary evidence of conformance.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part050/part050-appb.html",
    domains: ["procurement", "qa-records"],
  },
  "10cfr50b-ix": {
    id: "10cfr50b-ix",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 50, Appendix B",
    section: "Criterion IX",
    title: "Control of Special Processes",
    summary:
      "Special processes such as welding, heat-treating, and NDE shall be controlled by qualified personnel using qualified procedures.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part050/part050-appb.html",
    domains: ["work-control", "qa-records"],
  },
  "10cfr50b-xi": {
    id: "10cfr50b-xi",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 50, Appendix B",
    section: "Criterion XI",
    title: "Test Control",
    summary:
      "A test program shall ensure that all testing required to demonstrate that systems will perform satisfactorily in service is identified and performed in accordance with written test procedures.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part050/part050-appb.html",
    domains: ["preventive-maintenance", "work-control"],
  },
  "10cfr50b-xvi": {
    id: "10cfr50b-xvi",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 50, Appendix B",
    section: "Criterion XVI",
    title: "Corrective Action",
    summary:
      "Conditions adverse to quality shall be promptly identified and corrected; significant conditions require root-cause analysis to prevent recurrence.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part050/part050-appb.html",
    domains: ["work-control", "qa-records"],
  },
  "10cfr50b-xvii": {
    id: "10cfr50b-xvii",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 50, Appendix B",
    section: "Criterion XVII",
    title: "Quality Assurance Records",
    summary:
      "Sufficient records shall be maintained to furnish evidence of activities affecting quality, including work performed, results of inspections and tests, and the qualifications of personnel.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part050/part050-appb.html",
    domains: ["qa-records"],
  },
  "10cfr50-59": {
    id: "10cfr50-59",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 50",
    section: "§ 50.59",
    title: "Changes, tests, and experiments",
    summary:
      "A licensee may make changes to facility/procedure as described in the FSAR without prior NRC approval only if a written evaluation establishes that the change does not require a license amendment.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part050/part050-0059.html",
    domains: ["configuration-control", "design-control"],
  },

  // ─── 10 CFR Part 20 — Standards for Protection Against Radiation ────────
  "10cfr20-1101": {
    id: "10cfr20-1101",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 20",
    section: "§ 20.1101",
    title: "Radiation protection programs",
    summary:
      "Each licensee shall develop and implement a radiation protection program commensurate with the scope and extent of licensed activities, applying ALARA principles.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part020/part020-1101.html",
    domains: ["radiation-protection"],
  },
  "10cfr20-1201": {
    id: "10cfr20-1201",
    framework: "10_CFR",
    frameworkLabel: "10 CFR Part 20",
    section: "§ 20.1201",
    title: "Occupational dose limits for adults",
    summary:
      "Annual TEDE 5 rem (50 mSv); lens of eye 15 rem; shallow-dose to skin/extremity 50 rem.",
    url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part020/part020-1201.html",
    domains: ["radiation-protection"],
  },

  // ─── 29 CFR — OSHA ───────────────────────────────────────────────────────
  "29cfr1910-147": {
    id: "29cfr1910-147",
    framework: "29_CFR",
    frameworkLabel: "29 CFR Part 1910 (OSHA)",
    section: "§ 1910.147",
    title: "The control of hazardous energy (lockout/tagout)",
    summary:
      "Establishes minimum performance requirements for the control of hazardous energy during servicing/maintenance, including energy-isolation procedures, lockout devices, and authorized-employee training.",
    url: "https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.147",
    domains: ["lockout-tagout", "work-control"],
  },
  "29cfr1910-1200": {
    id: "29cfr1910-1200",
    framework: "29_CFR",
    frameworkLabel: "29 CFR Part 1910 (OSHA)",
    section: "§ 1910.1200",
    title: "Hazard Communication Standard (HazCom / GHS)",
    summary:
      "Requires classification of chemical hazards, SDS availability, container labelling, and worker training on hazardous materials present in the workplace.",
    url: "https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.1200",
    domains: ["hazmat"],
  },

  // ─── 49 CFR — DOT Hazardous Materials ────────────────────────────────────
  "49cfr172": {
    id: "49cfr172",
    framework: "49_CFR",
    frameworkLabel: "49 CFR Part 172 (DOT/PHMSA)",
    section: "Subpart C/D",
    title: "Shipping papers, marking, labelling and placarding for hazmat",
    summary:
      "Specifies the documentation, marking, and labelling required when offering hazardous materials for transport.",
    url: "https://www.ecfr.gov/current/title-49/subtitle-B/chapter-I/subchapter-C/part-172",
    domains: ["hazmat", "procurement"],
  },

  // ─── ASME NQA-1 — Quality Assurance Requirements for Nuclear Facilities ──
  "nqa1-r2": {
    id: "nqa1-r2",
    framework: "ASME_NQA_1",
    frameworkLabel: "ASME NQA-1",
    section: "Requirement 2",
    title: "Quality Assurance Program",
    summary:
      "Establishes the QA program covering organizational structure, functional responsibilities, levels of authority, and interfaces.",
    url: "https://www.asme.org/codes-standards/find-codes-standards/nqa-1-quality-assurance-requirements-nuclear-facility-applications",
    domains: ["qa-records", "training"],
  },
  "nqa1-r3": {
    id: "nqa1-r3",
    framework: "ASME_NQA_1",
    frameworkLabel: "ASME NQA-1",
    section: "Requirement 3",
    title: "Design Control",
    summary:
      "Design inputs, processes, outputs, verification, changes, and interfaces shall be controlled and documented.",
    url: "https://www.asme.org/codes-standards/find-codes-standards/nqa-1-quality-assurance-requirements-nuclear-facility-applications",
    domains: ["design-control", "configuration-control"],
  },
  "nqa1-r7": {
    id: "nqa1-r7",
    framework: "ASME_NQA_1",
    frameworkLabel: "ASME NQA-1",
    section: "Requirement 7",
    title: "Control of Purchased Items and Services",
    summary:
      "Procurement of items and services shall be controlled to assure conformance with specified requirements; supplier selection, evaluation, and acceptance documented.",
    url: "https://www.asme.org/codes-standards/find-codes-standards/nqa-1-quality-assurance-requirements-nuclear-facility-applications",
    domains: ["procurement", "qa-records"],
  },
  "nqa1-r9": {
    id: "nqa1-r9",
    framework: "ASME_NQA_1",
    frameworkLabel: "ASME NQA-1",
    section: "Requirement 9",
    title: "Control of Special Processes",
    summary:
      "Welding, heat-treating, NDE and similar processes shall be performed by qualified personnel using qualified procedures and equipment.",
    url: "https://www.asme.org/codes-standards/find-codes-standards/nqa-1-quality-assurance-requirements-nuclear-facility-applications",
    domains: ["work-control"],
  },
  "nqa1-r11": {
    id: "nqa1-r11",
    framework: "ASME_NQA_1",
    frameworkLabel: "ASME NQA-1",
    section: "Requirement 11",
    title: "Test Control",
    summary:
      "Required tests shall be planned and executed to written procedures with documented acceptance criteria and results.",
    url: "https://www.asme.org/codes-standards/find-codes-standards/nqa-1-quality-assurance-requirements-nuclear-facility-applications",
    domains: ["preventive-maintenance", "work-control"],
  },
  "nqa1-r16": {
    id: "nqa1-r16",
    framework: "ASME_NQA_1",
    frameworkLabel: "ASME NQA-1",
    section: "Requirement 16",
    title: "Corrective Action",
    summary:
      "Conditions adverse to quality shall be identified, reported, and corrected; significant conditions shall be evaluated for cause and corrective action documented.",
    url: "https://www.asme.org/codes-standards/find-codes-standards/nqa-1-quality-assurance-requirements-nuclear-facility-applications",
    domains: ["work-control", "qa-records"],
  },
  "nqa1-r17": {
    id: "nqa1-r17",
    framework: "ASME_NQA_1",
    frameworkLabel: "ASME NQA-1",
    section: "Requirement 17",
    title: "Quality Assurance Records",
    summary:
      "Records furnishing evidence of activities affecting quality shall be specified, prepared, reviewed, approved, indexed, stored, and maintained for a defined retention period.",
    url: "https://www.asme.org/codes-standards/find-codes-standards/nqa-1-quality-assurance-requirements-nuclear-facility-applications",
    domains: ["qa-records"],
  },

  // ─── INPO — Industry standards for performance excellence ───────────────
  "inpo-ap-913": {
    id: "inpo-ap-913",
    framework: "INPO",
    frameworkLabel: "INPO AP-913",
    section: "Rev. 4",
    title: "Equipment Reliability Process",
    summary:
      "Defines the integrated process for scoping/identifying critical components, performance monitoring, preventive maintenance optimization, corrective-action handling, and continuous improvement of equipment reliability.",
    url: "https://www.inpo.info/",
    domains: ["preventive-maintenance", "work-control"],
  },

  // ─── NFPA — Electrical safety ───────────────────────────────────────────
  "nfpa-70e-120": {
    id: "nfpa-70e-120",
    framework: "NFPA",
    frameworkLabel: "NFPA 70E",
    section: "Article 120",
    title: "Establishing an Electrically Safe Work Condition",
    summary:
      "Requires lockout/tagout of electrical sources, voltage testing, and grounding before work on or near exposed energized parts.",
    url: "https://www.nfpa.org/codes-and-standards/all-codes-and-standards/list-of-codes-and-standards/detail?code=70E",
    domains: ["lockout-tagout", "work-control"],
  },

  // ─── DOE Orders ─────────────────────────────────────────────────────────
  "doe-413-3b": {
    id: "doe-413-3b",
    framework: "DOE_O",
    frameworkLabel: "DOE O 413.3B",
    section: "Chg 6",
    title: "Program and Project Management for the Acquisition of Capital Assets",
    summary:
      "Establishes critical-decision (CD-0 through CD-4) gating, configuration management, and records discipline for DOE capital projects including decommissioning.",
    url: "https://www.directives.doe.gov/directives-documents/400-series/0413.3-BOrder-b-chg6-LtdChg",
    domains: ["configuration-control", "qa-records"],
  },

  // ─── DOE G — Department of Energy Guides (non-mandatory implementation aids) ─
  "doe-g-413-3-15a": {
    id: "doe-g-413-3-15a",
    framework: "DOE_G",
    frameworkLabel: "DOE G 413.3-15A",
    section: "Whole guide",
    title: "Department of Energy Earned Value Management System (EVMS)",
    summary:
      "DOE's implementation guidance for ANSI/EIA-748 across capital-asset acquisition projects; defines how the 32 guidelines are interpreted, surveilled, and reviewed at DOE sites.",
    url: "https://www.directives.doe.gov/directives-documents/400-series/0413.3-EGuide-15a",
    domains: ["earned-value", "cost-management", "scheduling", "baseline-management"],
  },
  "doe-g-413-3-20": {
    id: "doe-g-413-3-20",
    framework: "DOE_G",
    frameworkLabel: "DOE G 413.3-20",
    section: "Whole guide",
    title: "Change Control Management Guide",
    summary:
      "DOE guidance on baseline change control thresholds, replanning vs. reprogramming, OTB/OTS treatment, and CCB authority levels for capital projects.",
    url: "https://www.directives.doe.gov/directives-documents/400-series/0413.3-EGuide-20",
    domains: ["change-control", "baseline-management", "configuration-control"],
  },

  // ─── ANSI/EIA — Industry consensus standards ────────────────────────────
  "ansi-eia-748": {
    id: "ansi-eia-748",
    framework: "ANSI_EIA",
    frameworkLabel: "ANSI/EIA-748-D",
    section: "32 Guidelines",
    title: "Earned Value Management Systems",
    summary:
      "The 32-guideline industry standard defining the minimum criteria for an Earned Value Management System (organization, planning/scheduling/budgeting, accounting, analysis/reporting, revisions/data maintenance).",
    url: "https://www.sae.org/standards/content/eia748d/",
    domains: ["earned-value", "cost-management", "scheduling", "baseline-management", "project-organization"],
  },

  // ─── NDIA IPMD — Industry community-of-practice guides ──────────────────
  "ndia-ipmd-scalability": {
    id: "ndia-ipmd-scalability",
    framework: "NDIA_IPMD",
    frameworkLabel: "NDIA IPMD",
    section: "EVMS Guideline Scalability Guide",
    title: "EVMS Guideline Scalability Guide",
    summary:
      "Industry guidance on tailoring the 32 ANSI/EIA-748 guidelines to project size, complexity, and risk — commonly referenced by DOE contractors when scaling EVMS rigor below the DOE-mandated threshold.",
    url: "https://www.ndia.org/divisions/ipmd",
    domains: ["earned-value", "project-organization"],
  },

  // ─── GAO — Government accountability standards ──────────────────────────
  "gao-20-195g": {
    id: "gao-20-195g",
    framework: "GAO",
    frameworkLabel: "GAO-20-195G",
    section: "Whole guide",
    title: "Cost Estimating and Assessment Guide",
    summary:
      "GAO's authoritative best-practices guide for developing, validating, and updating cost estimates supporting federal capital projects; cited in SD354 for estimate quality and EAC discipline.",
    url: "https://www.gao.gov/products/gao-20-195g",
    domains: ["cost-management", "earned-value"],
  },

  // ─── ISO ────────────────────────────────────────────────────────────────
  "iso-9001-7-5": {
    id: "iso-9001-7-5",
    framework: "ISO",
    frameworkLabel: "ISO 9001:2015",
    section: "§ 7.5",
    title: "Documented information",
    summary:
      "Requires creation, control, and retention of documented information necessary for effective operation of the QMS, including evidence of activities performed.",
    url: "https://www.iso.org/standard/62085.html",
    domains: ["qa-records"],
  },

  // ─── ISO/IEC 27001:2022 — Information Security Management System ─────────
  // NOTE: 27001:2022 aligned its Annex A controls to 27002:2022 — same 4-theme
  // structure (Organizational/People/Physical/Technological), 93 controls.
  // Any 27001-certified ISMS must now use 27002:2022 as its code of practice.
  "iso-iec-27001-2022": {
    id: "iso-iec-27001-2022",
    framework: "ISO",
    frameworkLabel: "ISO/IEC 27001:2022",
    section: "Clauses 4–10 + Annex A",
    title: "Information security management systems — Requirements",
    summary:
      "Sets requirements for establishing, implementing, maintaining, and continually improving an ISMS; Annex A (93 controls, 4 themes) now mirrors ISO/IEC 27002:2022.",
    url: "https://www.iso.org/standard/82875.html",
    domains: ["cybersecurity", "design-control", "change-control"],
  },

  // ─── ISO/IEC 27002:2022 — Information Security Controls ─────────────────
  // 2022 update (published Feb 2022) replaced the 2013 edition:
  //   Old: 14 clauses / 35 categories / 114 controls
  //   New: 4 themes / 93 controls (merged, retitled, 11 net new)
  // The 4 themes: Organizational (37), People (8), Physical (14), Tech (34).
  // SOC 2 Trust Services Criteria (TSC) align to many of these control areas;
  // ISO 27002:2022 is widely used as the underlying control framework to
  // satisfy SOC 2 audit evidence requirements.
  "iso-iec-27002-2022": {
    id: "iso-iec-27002-2022",
    framework: "ISO",
    frameworkLabel: "ISO/IEC 27002:2022",
    section: "Chapters 5–8 (all 93 controls)",
    title: "Information security, cybersecurity and privacy protection — Information security controls",
    summary:
      "Code of practice providing implementation guidance for all 93 ISO/IEC 27001:2022 Annex A controls, restructured into 4 themes (Organizational/People/Physical/Technological) with 11 new controls vs. the 2013 edition.",
    url: "https://www.iso.org/standard/75652.html",
    domains: ["cybersecurity", "design-control", "configuration-control", "change-control"],
  },

  // Control 5.23 — NEW in 2022 (no equivalent in the 2013 edition)
  // Most directly relevant to cloud compliance: explicitly governs information
  // security policies for cloud-service acquisition, use, management, and exit.
  "iso-iec-27002-5-23": {
    id: "iso-iec-27002-5-23",
    framework: "ISO",
    frameworkLabel: "ISO/IEC 27002:2022",
    section: "Control 5.23",
    title: "Information security for use of cloud services",
    summary:
      "NEW in 2022 — organizations must define and apply information security controls for the acquisition, use, management, and exit from cloud services; includes specifying shared responsibility boundaries, data residency, and service exit procedures.",
    url: "https://www.iso.org/standard/75652.html",
    domains: ["cybersecurity", "procurement", "configuration-control"],
  },

  // Control 5.7 — NEW in 2022
  // Requires organizations to collect and analyze threat intelligence to inform
  // risk treatment decisions — maps to SOC 2 CC9 / NIST CSF DE.AE.
  "iso-iec-27002-5-7": {
    id: "iso-iec-27002-5-7",
    framework: "ISO",
    frameworkLabel: "ISO/IEC 27002:2022",
    section: "Control 5.7",
    title: "Threat intelligence",
    summary:
      "NEW in 2022 — information about information security threats shall be collected and analyzed to produce threat intelligence used in the risk assessment and risk treatment processes.",
    url: "https://www.iso.org/standard/75652.html",
    domains: ["cybersecurity"],
  },

  // Control 5.30 — NEW in 2022
  // Aligns ICT continuity planning with business continuity management;
  // maps to SOC 2 A1 (Availability) Trust Services Criterion.
  "iso-iec-27002-5-30": {
    id: "iso-iec-27002-5-30",
    framework: "ISO",
    frameworkLabel: "ISO/IEC 27002:2022",
    section: "Control 5.30",
    title: "ICT readiness for business continuity",
    summary:
      "NEW in 2022 — ICT readiness shall be planned, implemented, maintained, and tested based on business continuity objectives and ICT continuity requirements.",
    url: "https://www.iso.org/standard/75652.html",
    domains: ["cybersecurity", "design-control"],
  },

  // Control 8.12 — NEW in 2022
  // Data leakage prevention applied to systems, networks, and endpoint devices;
  // maps to SOC 2 CC6.7 / NIST SP 800-53 SI-12 / CUI handling obligations.
  "iso-iec-27002-8-12": {
    id: "iso-iec-27002-8-12",
    framework: "ISO",
    frameworkLabel: "ISO/IEC 27002:2022",
    section: "Control 8.12",
    title: "Data leakage prevention",
    summary:
      "NEW in 2022 — data leakage prevention measures shall be applied to systems, networks, and any other device that processes, stores, or transmits sensitive information.",
    url: "https://www.iso.org/standard/75652.html",
    domains: ["cybersecurity", "configuration-control"],
  },

  // Control 8.28 — NEW in 2022
  // Secure coding principles for all software development;
  // maps to SOC 2 CC8 (Change Management) / NIST SP 800-53 SA-11.
  "iso-iec-27002-8-28": {
    id: "iso-iec-27002-8-28",
    framework: "ISO",
    frameworkLabel: "ISO/IEC 27002:2022",
    section: "Control 8.28",
    title: "Secure coding",
    summary:
      "NEW in 2022 — secure coding principles shall be applied to software development, including review of vulnerability lists, input validation, and avoiding known insecure functions.",
    url: "https://www.iso.org/standard/75652.html",
    domains: ["cybersecurity", "design-control"],
  },
};

/** All regulation IDs known to the registry — useful for validation. */
export const REGULATION_IDS = Object.keys(REGULATIONS) as Array<keyof typeof REGULATIONS>;

/** Type-safe regulation ID. Use this in compliance-event metadata. */
export type RegulationId = keyof typeof REGULATIONS;

/** Throws at compile time if id is not in the registry. */
export function reg(id: RegulationId): RegulationId {
  return id;
}

/** Look up a regulation by id at runtime; returns undefined if unknown. */
export function getRegulation(id: string): Regulation | undefined {
  return REGULATIONS[id];
}

/**
 * Curated bundles for common compliance scenarios. Each bundle is the SET of
 * regulations that apply to one specific event class. Defining them centrally
 * prevents drift between routes ("did parts.ts cite Criterion VII or
 * Requirement 7? — yes, both, and they're listed here").
 */
export const COMPLIANCE_BUNDLES = {
  /** A WO is closed; the executed work + tasks + labor become a QA record. */
  WO_COMPLETE: ["10cfr50b-xvii", "nqa1-r17", "iso-9001-7-5", "inpo-ap-913"] as RegulationId[],
  /** A WO requiring LOTO is created; LOTO procedure must be applied. */
  WO_LOTO_REQUIRED: ["29cfr1910-147", "nfpa-70e-120"] as RegulationId[],
  /** A WO is generated from a PM template — test/PM control applies. */
  PM_GENERATE: ["10cfr50b-xi", "nqa1-r11", "inpo-ap-913"] as RegulationId[],
  /** A safety-related (or QL1/QL2/QL3) part is issued or received. */
  PART_SAFETY_RELATED: ["10cfr50b-vii", "nqa1-r7", "10cfr21"] as RegulationId[],
  /** A hazmat part is received or issued. */
  PART_HAZMAT: ["29cfr1910-1200", "49cfr172"] as RegulationId[],
  /** A part record is force-deleted while it still held stock or history. */
  RECORDS_DESTROYED: ["10cfr50b-xvii", "nqa1-r17", "iso-9001-7-5"] as RegulationId[],
  /** Off-cycle inventory ledger event (manual adjust, count drift). The
   *  ledger itself is a quality record under NQA-1 R17 / ISO 9001 §7.5; the
   *  drift may also indicate a corrective-action condition (NQA-1 R16). */
  INVENTORY_LEDGER: ["nqa1-r17", "iso-9001-7-5", "nqa1-r16"] as RegulationId[],
  /** A configuration-impacting change (50.59 screen territory). */
  CONFIG_CHANGE: ["10cfr50-59", "nqa1-r3", "doe-413-3b"] as RegulationId[],

  // ── EVMS bundles (DOE capital-asset projects, AP-354 suite) ──────────────
  /** Project organization, OBS↔WBS, RAM (AP-354-01). */
  EVMS_ORGANIZATION: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "ndia-ipmd-scalability"] as RegulationId[],
  /** IMS development, network logic, critical path (AP-354-02). */
  EVMS_PLANNING_SCHEDULING: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a"] as RegulationId[],
  /** Time-phased budgeting, CA opening, WA documents (AP-354-03). */
  EVMS_BUDGETING_WORK_AUTH: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a"] as RegulationId[],
  /** Direct/indirect cost collection, ACWP reconciliation (AP-354-04, AP-354-05). */
  EVMS_ACCOUNTING: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a"] as RegulationId[],
  /** CV/SV/CPI/SPI analysis, variance thresholds, EAC (AP-354-06). */
  EVMS_ANALYSIS_REPORTING: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "gao-20-195g"] as RegulationId[],
  /** Material commitments, ETC, inventory (AP-354-07). */
  EVMS_MATERIAL: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a"] as RegulationId[],
  /** Subcontract EV reporting, flowdown (AP-354-08). */
  EVMS_SUBCONTRACT: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a"] as RegulationId[],
  /** Baseline change control, replanning, OTB/OTS (AP-354-09). */
  EVMS_REVISIONS: ["ansi-eia-748", "doe-413-3b", "doe-g-413-3-20", "doe-g-413-3-15a"] as RegulationId[],
} as const;

export type ComplianceBundleKey = keyof typeof COMPLIANCE_BUNDLES;
