// ─────────────────────────────────────────────────────────────────────────────
//  Vertical landing-page data.
//
//  Each entry powers a /vertical/<slug> page rendered by src/pages/Vertical.tsx
//  AND the SEO surface (JSON-LD, sitemap, llms.txt). Adding a new vertical
//  here is the only code change required to launch a new landing page — the
//  Vertical template is fully data-driven.
//
//  The four launch verticals were chosen because Talent Scout ships starter
//  scouts for each one. Medical is the newest addition; the other three are
//  the original nuclear/engineering trio.
// ─────────────────────────────────────────────────────────────────────────────

export type VerticalSlug =
  | "nuclear-dd"
  | "reactor-engineering"
  | "ics-cybersecurity"
  | "medical"
  | "satellite-leo";

export interface VerticalDef {
  slug: VerticalSlug;
  /** Human label used in tag chips and breadcrumbs. */
  label: string;
  /** Long, SEO-ready H1 — emphasises hire intent + a regulatory anchor. */
  h1: string;
  /** ~25-word elevator pitch shown directly under the H1. */
  tagline: string;
  /** Browser <title> — capped at ~60 chars for SERP display. */
  metaTitle: string;
  /** ~160-char meta description — single sentence, ends with a CTA verb. */
  metaDescription: string;
  /** Comma-joined meta-keywords string. Additive — never breaks the index.html base set. */
  metaKeywords: string;
  /** ISCO/SOC discipline anchor for JSON-LD occupationalCategory. */
  occupationalCategory: string;
  /** Discipline id in src/ontology/disciplines.ts that this vertical jumps to in Jobs.
   *  Medical doesn't have a 1:1 discipline yet — it falls back to a search query. */
  ontologyDisciplineId: string | null;
  /** Typed role examples shown as the "Scouts ship for…" list. */
  roleExamples: string[];
  /** Regulatory + framework anchors — third bullet block. */
  regulatoryAnchors: string[];
  /** Six-cell BEM rubric example tuned to this vertical. */
  bemExample: {
    /** Six entries in canonical Gilbert order: K, C, M (individual) / I, T, E (environment). */
    cells: { cell: "K" | "C" | "M" | "I" | "T" | "E"; row: "IND" | "ENV"; label: string; example: string }[];
  };
  /** ACORN gate examples — one well-stated accomplishment and one poorly-stated for contrast. */
  acornExamples: { good: string; bad: string };
  /** A worked W=A/B example narrated as a sentence. */
  worthyExample: string;
  /** SEO keyword chips rendered on-page (visible) — extra ranking signals. */
  seoChips: string[];
}

export const VERTICALS: readonly VerticalDef[] = [
  {
    slug: "nuclear-dd",
    label: "Nuclear D&D",
    h1: "Recruiting for Nuclear Decommissioning & MARSSIM Final-Status Survey Work",
    tagline:
      "Talent Scout's nuclear D&D scout is calibrated on MARSSIM (NUREG-1575) survey design, DCGL release criteria, and DOE-EM contractor delivery — so a Sr. Decommissioning Engineer brief doesn't pull aerospace résumés.",
    metaTitle: "Nuclear D&D Recruiting · MARSSIM, DCGL, 10 CFR 20 — Kojie Talent Scout",
    metaDescription:
      "AI candidate sourcing for nuclear decommissioning, MARSSIM Final-Status Survey, DCGL release-criteria, and DOE EM contractor hiring. Verified-systems scout calibrated on 10 CFR Part 20.",
    metaKeywords:
      "nuclear decommissioning recruiter, MARSSIM surveyor jobs, MARSSIM Final Status Survey recruiter, DCGL release criteria jobs, DOE EM contractor hiring, 10 CFR Part 20 jobs, decontamination decommissioning engineer, health physicist nuclear D&D, AI recruiting agent nuclear, Worthy Lattice ontology",
    occupationalCategory: "19-2042 — Nuclear Engineers / Health Physicists",
    ontologyDisciplineId: "nuclear-dd",
    roleExamples: [
      "MARSSIM Final-Status Survey Lead",
      "Decommissioning Project Engineer",
      "Senior Health Physicist (D&D)",
      "Characterization Survey Technician",
      "DCGL Derivation Analyst",
    ],
    regulatoryAnchors: [
      "MARSSIM (NUREG-1575)",
      "10 CFR Part 20 release criteria",
      "DOE-STD-1098 (RadCon Manual)",
      "ANSI/HPS N13.12 surface contamination",
      "EPA PAG release guidance",
    ],
    bemExample: {
      cells: [
        { cell: "K", row: "IND", label: "Knowledge", example: "Can derive DCGLs from a 10 CFR 20.1402 dose modeller output" },
        { cell: "C", row: "IND", label: "Capacity", example: "Has run a MARSSIM Class-1 survey on a >5,000 m² impacted area" },
        { cell: "M", row: "IND", label: "Motives", example: "Wants delivery accountability, not pure-research dosimetry" },
        { cell: "I", row: "ENV", label: "Information", example: "Job ad cites MARSSIM, 10 CFR 20, DCGL — not just \"nuclear experience\"" },
        { cell: "T", row: "ENV", label: "Tools", example: "Visual Sample Plan, Visual MCNP, RESRAD-OFFSITE available on hire" },
        { cell: "E", row: "ENV", label: "Incentives", example: "Per-diem + completion bonus on FSS approval, not just hourly" },
      ],
    },
    acornExamples: {
      good: "Led the MARSSIM Class-1 FSS on the West Lake fuel-handling building (4,200 m², 14 weeks); 100% of survey units passed on the first DCGL screen; report accepted by NRC Region IV without RAIs.",
      bad: "Worked on nuclear decommissioning. Did surveys.",
    },
    worthyExample:
      "Accomplishment: 1 NRC-accepted FSS report on a Class-1 building. Behavior cost: 14 weeks × 1.0 FTE survey lead + 8 weeks × 0.4 FTE HP support + 2 weeks of dose-modeling. W = A/B yields ~0.18 reports/FTE-week — the scout flags any candidate whose history reads worse than 0.10.",
    seoChips: [
      "MARSSIM recruiter",
      "DCGL derivation jobs",
      "10 CFR 20 hiring",
      "DOE EM hiring",
      "FSS final status survey",
      "Visual Sample Plan jobs",
      "RESRAD-OFFSITE modeling",
      "nuclear D&D contractor",
    ],
  },
  {
    slug: "reactor-engineering",
    label: "Reactor Engineering",
    h1: "Sourcing for Reactor Engineering — PWR, BWR & Small Modular Reactor Talent",
    tagline:
      "From operating-fleet core-design support to SMR new-build campaigns. The scout reads 10 CFR 50 design-basis vocabulary natively — neutronics, thermal-hydraulics, fuel performance, transient analysis.",
    metaTitle: "Reactor Engineering Recruiting · SMR, PWR, BWR · 10 CFR 50 — Kojie Talent Scout",
    metaDescription:
      "AI sourcing for reactor engineering hiring — SMR new-build, PWR/BWR operating-fleet support, core design, neutronics, thermal-hydraulics. 10 CFR 50 design-basis calibrated.",
    metaKeywords:
      "reactor engineer jobs, SMR engineering hiring, small modular reactor jobs, PWR core design engineer, BWR core design, neutronics engineer, thermal hydraulics engineer, nuclear fuel engineer, 10 CFR 50 design basis, transient analysis engineer, RELAP TRACE engineer, CASMO SIMULATE engineer, Worthy Lattice recruiting",
    occupationalCategory: "17-2161 — Nuclear Engineers",
    ontologyDisciplineId: "reactor-engineering",
    roleExamples: [
      "Senior Reactor Engineer (PWR)",
      "Core Design Engineer (BWR)",
      "SMR Thermal-Hydraulics Lead",
      "Nuclear Fuel Performance Engineer",
      "Reactor Safety / Transient Analyst",
    ],
    regulatoryAnchors: [
      "10 CFR 50 Appendix A — General Design Criteria",
      "10 CFR 50.46 ECCS acceptance",
      "ANSI/ANS-58.14 safety classification",
      "NRC Reg Guide 1.203 — code validation",
      "ASME BPVC Section III — Class 1/2/3",
    ],
    bemExample: {
      cells: [
        { cell: "K", row: "IND", label: "Knowledge", example: "Knows the SMR-specific LOCA spectrum vs. legacy PWR 50.46 envelope" },
        { cell: "C", row: "IND", label: "Capacity", example: "Has run a full-core CASMO/SIMULATE cycle and reconciled to plant data" },
        { cell: "M", row: "IND", label: "Motives", example: "Wants long-cycle design ownership, not staff-aug body-shop work" },
        { cell: "I", row: "ENV", label: "Information", example: "Job ad cites the specific NSSS vendor + design code stack" },
        { cell: "T", row: "ENV", label: "Tools", example: "CASMO/SIMULATE or Studsvik license available; not BYO" },
        { cell: "E", row: "ENV", label: "Incentives", example: "Senior-engineer step-progression with PE-stamped deliverables" },
      ],
    },
    acornExamples: {
      good: "Authored the cycle-22 reload safety analysis for a 2-loop Westinghouse PWR; closed two NRC RAIs on departure-from-nucleate-boiling-ratio (DNBR) margin; cycle ran 488 EFPD without an unplanned downpower.",
      bad: "Did reactor engineering. Worked on PWRs.",
    },
    worthyExample:
      "Accomplishment: 1 NRC-accepted reload safety analysis with zero open RAIs. Behavior cost: 22 engineer-weeks. W = A/B ≈ 0.045 reload/eng-week — strong. The scout deprioritises candidates whose résumé describes activities (\"performed analyses\") without bounded NRC-facing artefacts.",
    seoChips: [
      "SMR engineer jobs",
      "core design engineer",
      "10 CFR 50 jobs",
      "CASMO SIMULATE engineer",
      "RELAP5 / TRACE engineer",
      "thermal hydraulics jobs",
      "neutronics analyst",
      "nuclear fuel engineer",
    ],
  },
  {
    slug: "ics-cybersecurity",
    label: "ICS Cybersecurity",
    h1: "ICS/OT Cybersecurity Recruiting — IEC 62443, NIST CSF 2.0, 10 CFR 73.54",
    tagline:
      "Industrial control system, operational technology, and critical-infrastructure cybersecurity hiring. The scout distinguishes Purdue-level work from IT-security résumé spillover that won't survive a 73.54 audit.",
    metaTitle: "ICS Cybersecurity Recruiting · IEC 62443 · NIST CSF 2.0 — Kojie Talent Scout",
    metaDescription:
      "AI sourcing for ICS/OT cybersecurity hiring — IEC 62443, NIST CSF 2.0, 10 CFR 73.54, Purdue-model network architecture. Calibrated to filter IT-security drift from real OT engineers.",
    metaKeywords:
      "ICS cybersecurity engineer jobs, OT cybersecurity hiring, IEC 62443 engineer, NIST CSF 2.0 jobs, 10 CFR 73.54 hiring, critical infrastructure cyber, Purdue model network architecture, ICS SOC analyst, OT incident response, NERC CIP recruiter, SCADA security engineer, Worthy Lattice scouting",
    occupationalCategory: "15-1212 — Information Security Analysts",
    ontologyDisciplineId: "ics-cybersecurity",
    roleExamples: [
      "ICS/OT Cybersecurity Engineer",
      "Critical-Infrastructure SOC Analyst",
      "OT Incident Response Lead",
      "NERC CIP Compliance Engineer",
      "SCADA Security Architect",
    ],
    regulatoryAnchors: [
      "IEC 62443 (industrial security)",
      "NIST CSF 2.0",
      "10 CFR 73.54 (cyber security at nuclear power plants)",
      "NERC CIP-002 through CIP-014",
      "Purdue Enterprise Reference Architecture",
    ],
    bemExample: {
      cells: [
        { cell: "K", row: "IND", label: "Knowledge", example: "Knows the difference between IT zones and Purdue L0–L3.5" },
        { cell: "C", row: "IND", label: "Capacity", example: "Has run a IEC 62443-3-3 zone-and-conduit assessment on a real DCS" },
        { cell: "M", row: "IND", label: "Motives", example: "Wants OT-floor responsibility, not pure GRC paper exercises" },
        { cell: "I", row: "ENV", label: "Information", example: "Job ad cites IEC 62443 + Purdue + the actual DCS vendor in scope" },
        { cell: "T", row: "ENV", label: "Tools", example: "Dragos/Claroty/Nozomi sensor licence + jump-host access provided" },
        { cell: "E", row: "ENV", label: "Incentives", example: "On-call rotation paid; CIP-versioning training budget annual" },
      ],
    },
    acornExamples: {
      good: "Led the IEC 62443-3-3 SL-2 zone-and-conduit assessment across 14 DCS cells at a 1,100 MW PWR; closed 27 of 34 findings within the current outage window; remediation plan accepted by the corporate CIP-SME.",
      bad: "Worked in OT security. Did some assessments.",
    },
    worthyExample:
      "Accomplishment: 1 SL-2 zone assessment delivered with 79% findings closed in-outage. Behavior cost: 6 engineer-weeks. W = A/B ≈ 0.17 assessment/eng-week. The scout penalises résumés whose only OT-anchor is a vendor cert without on-floor incident work.",
    seoChips: [
      "IEC 62443 engineer",
      "NIST CSF 2.0 hiring",
      "10 CFR 73.54 jobs",
      "NERC CIP recruiter",
      "Dragos Claroty Nozomi",
      "Purdue model architecture",
      "OT incident response",
      "critical infrastructure cyber",
    ],
  },
  {
    slug: "medical",
    label: "Medical",
    h1: "Physician, Hospitalist & Advanced-Practice Recruiting on the Worthy Lattice",
    tagline:
      "The newest vertical. Same typed ontology, tuned for physician (MD/DO), hospitalist, and advanced-practice (NP/PA) sourcing — board specialty, state licensure, hospital privileging, and case-volume vocabulary read natively.",
    metaTitle: "Medical Recruiting · Physician, Hospitalist, NP/PA Sourcing — Kojie Talent Scout",
    metaDescription:
      "AI sourcing for physician, hospitalist, and advanced-practice (NP/PA) recruiting — board specialty, state licensure, hospital privileging, case-volume vocabulary calibrated. Newest Worthy Lattice vertical.",
    metaKeywords:
      "physician recruiter software, hospitalist sourcing tool, nurse practitioner recruiter, NP PA recruiting platform, medical staffing AI, locum tenens sourcing, ABMS board specialty hiring, state medical licensure recruiter, hospital privileging sourcing, MGMA benchmarked compensation, Worthy Lattice medical",
    occupationalCategory: "29-1210 — Physicians / 29-1170 Nurse Practitioners",
    ontologyDisciplineId: null,
    roleExamples: [
      "Hospitalist Physician (Internal Medicine)",
      "Emergency Medicine Physician",
      "Family Medicine Outpatient",
      "Nurse Practitioner (Acute Care)",
      "Physician Assistant (Surgical)",
    ],
    regulatoryAnchors: [
      "ABMS board certification standards",
      "State medical board licensure (USMLE / COMLEX)",
      "DEA registration + state-controlled-substance",
      "Joint Commission privileging standards",
      "MGMA / Sullivan-Cotter compensation benchmarks",
    ],
    bemExample: {
      cells: [
        { cell: "K", row: "IND", label: "Knowledge", example: "Board-certified in the actual sub-specialty the role names" },
        { cell: "C", row: "IND", label: "Capacity", example: "Carries case volume the facility needs (e.g. ≥1.2 rvu/hr hospitalist)" },
        { cell: "M", row: "IND", label: "Motives", example: "Wants the shift cadence and population the role actually offers" },
        { cell: "I", row: "ENV", label: "Information", example: "Job ad names specialty, EMR, average census, call ratio honestly" },
        { cell: "T", row: "ENV", label: "Tools", example: "EMR + scribe support + privileging path mapped before day-one" },
        { cell: "E", row: "ENV", label: "Incentives", example: "Comp at or above MGMA 50th for the specialty + region" },
      ],
    },
    acornExamples: {
      good: "Hospitalist at a 380-bed community hospital; carried average census of 16 with 22% admits/shift on a 7-on/7-off model; readmission rate 11.4% (below CMS expected of 13.1%) across FY24-FY25.",
      bad: "Worked as a hospitalist. Saw patients.",
    },
    worthyExample:
      "Accomplishment: a sustained census + readmission posture below the CMS expected rate. Behavior cost: a 7-on/7-off shift block. W = A/B rewards the candidate whose CV reads in measurable outcomes (LOS, readmit, RVU) rather than just \"managed hospitalist service.\"",
    seoChips: [
      "physician recruiter software",
      "hospitalist sourcing",
      "NP PA recruiting platform",
      "locum tenens AI",
      "ABMS board recruiter",
      "state medical licensure",
      "MGMA benchmarked comp",
      "hospital privileging tool",
    ],
  },
  {
    slug: "satellite-leo",
    label: "Satellite / LEO",
    h1: "Recruiting Satellite, Ground-Segment & Spacecraft Engineers — LEO to GEO",
    tagline:
      "Talent Scout's satellite scout is calibrated on TT&C, GNC, link-budget, smallsat mission design, and Starshield-class CMMC compliance roles — so a 'Spacecraft Systems Engineer' brief doesn't pull generic software résumés.",
    metaTitle: "Satellite / LEO Engineering Recruiting — TT&C, GNC, Smallsat — Kojie Talent Scout",
    metaDescription:
      "AI candidate sourcing for satellite, LEO/MEO/GEO spacecraft, ground-segment, and launch-vehicle engineering roles. Scout calibrated on TT&C, GNC, link budget, onboard FPGA, and Starshield CMMC compliance.",
    metaKeywords:
      "satellite engineer jobs, spacecraft systems engineer recruiter, ground segment engineer hiring, TT&C engineer jobs, GNC engineer, smallsat CubeSat hiring, LEO satellite recruiter, Starshield CMMC jobs, onboard payload software engineer, launch vehicle systems engineer, AI recruiting aerospace, Worthy Lattice ontology",
    occupationalCategory: "17-2011 — Aerospace Engineers / Spacecraft Systems",
    ontologyDisciplineId: "satellite-leo",
    roleExamples: [
      "Spacecraft Systems Engineer",
      "Ground Segment / TT&C Engineer",
      "GNC / Flight Dynamics Engineer",
      "Onboard Payload Software Engineer",
      "Smallsat / CubeSat Mission Designer",
      "Constellation CMMC Compliance Engineer",
    ],
    regulatoryAnchors: [
      "FCC Part 25 — satellite licensing",
      "ITAR / EAR export control (22 CFR 120–130)",
      "CMMC L2 — Starshield / government constellation programs",
      "DO-178C — onboard flight software (safety-critical targets)",
      "NASA-STD-8739.8 — software assurance",
      "ITU Radio Regulations — frequency coordination",
    ],
    bemExample: {
      cells: [
        { cell: "K", row: "IND", label: "Knowledge",   example: "Has delivered end-to-end link budgets for the specific orbit class (LEO/MEO/GEO) and frequency band the program uses" },
        { cell: "C", row: "IND", label: "Capacity",    example: "Can carry the full TT&C or GNC work-package at the cadence the mission phase demands (e.g. ≥3 passes/day during LEOP)" },
        { cell: "M", row: "IND", label: "Motives",     example: "Motivated by the mission profile — defense ISR, commercial broadband, science, or civil — not just 'space'" },
        { cell: "I", row: "ENV", label: "Information", example: "Job ad names the orbit, payload class, RTOS target, and clearance requirement honestly" },
        { cell: "T", row: "ENV", label: "Tools",       example: "STK / GMAT / MATLAB Simulink licenses provisioned before day-one; ITAR handling process documented" },
        { cell: "E", row: "ENV", label: "Incentives",  example: "Comp benchmarked against AIA / AIAA salary surveys for the discipline level and clearance tier" },
      ],
    },
    acornExamples: {
      good: "GNC lead on a 6U CubeSat constellation (12 vehicles); designed and implemented on-orbit attitude determination using magnetometer + sun-sensor fusion; achieved ≤0.5° pointing error vs. 2° requirement on all 12 vehicles within 30 days of deployment.",
      bad: "Worked on satellite attitude control. Helped the team hit requirements.",
    },
    worthyExample:
      "Accomplishment: a pointing-error result measurably better than the requirement across the full constellation. Behavior cost: owning the full GNC stack (sensor fusion + ADCS tuning + on-orbit validation) under schedule pressure. W = A/B rewards the engineer whose CV reads in orbit-validated numbers rather than just 'supported GNC activities.'",
    seoChips: [
      "satellite systems engineer jobs",
      "ground segment recruiter",
      "TT&C engineer hiring",
      "spacecraft GNC jobs",
      "smallsat CubeSat recruiting",
      "LEO constellation engineer",
      "Starshield CMMC compliance",
      "onboard payload software",
      "launch vehicle systems engineer",
      "orbital mechanics engineer",
    ],
  },
];

export function findVertical(slug: string): VerticalDef | undefined {
  return VERTICALS.find((v) => v.slug === slug);
}
