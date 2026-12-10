// Curated catalog of regulations and standards that the Configuration
// Management Register can cite on a CI or ECN. Each entry includes the
// CFR title+part it belongs to (for matching against Federal Register
// updates) and a `keywords` list (for matching standards/RGs that don't
// have a CFR part — e.g. NQA-1, MIL-HDBK-61B).
//
// This is the single source of truth for the citation picker AND the
// re-evaluation flag in ConfigManagement.tsx. Add new regs here and they
// flow through to both.

export type RegEntry = {
  /** Citation as displayed on a CI/ECN row, e.g. "10 CFR 50.59" */
  id: string;
  /** Short human label, e.g. "10 CFR 50.59 — Changes, tests, and experiments" */
  label: string;
  /** Authority issuing the regulation/standard */
  authority: "NRC" | "DOE" | "EPA" | "OSHA" | "DoD" | "ANSI" | "ASME" | "IEEE" | "ISO";
  /** CFR title + part if applicable — used to match Federal Register entries */
  cfr?: { title: number; part: number };
  /** Free-text keywords, used to match Federal Register titles/abstracts when
   *  no CFR part is registered (e.g. industry standards). Lowercase. */
  keywords: string[];
  /** What this reg governs in CM terms */
  scope: string;
  /** Optional deep link into the in-app RegulationsLibrary entry */
  libraryAnchor?: string;
};

export const REG_CATALOG: RegEntry[] = [
  {
    id: "10 CFR 50 App B",
    label: "10 CFR 50 Appendix B — Quality Assurance Criteria",
    authority: "NRC",
    cfr: { title: 10, part: 50 },
    keywords: ["appendix b", "quality assurance", "10 cfr 50"],
    scope: "QA program criteria for nuclear facilities. Triggers nuclear-QA flag on quality-affecting CIs.",
    libraryAnchor: "10-cfr-50-app-b",
  },
  {
    id: "10 CFR 50.59",
    label: "10 CFR 50.59 — Changes, tests, and experiments",
    authority: "NRC",
    cfr: { title: 10, part: 50 },
    keywords: ["50.59", "changes tests experiments", "license amendment"],
    scope: "Governs whether a facility/procedure change requires NRC prior approval. Every ECN affecting an SSC should screen against 50.59.",
    libraryAnchor: "10-cfr-50-59",
  },
  {
    id: "10 CFR 50.71(e)",
    label: "10 CFR 50.71(e) — FSAR update requirements",
    authority: "NRC",
    cfr: { title: 10, part: 50 },
    keywords: ["50.71", "fsar", "updated final safety analysis report"],
    scope: "Requires FSAR updates within 6 months of refueling outage. Implemented ECNs that change FSAR-described systems must roll into the next 50.71(e) update.",
    libraryAnchor: "10-cfr-50-71",
  },
  {
    id: "10 CFR 50.82",
    label: "10 CFR 50.82 — Termination of license / decommissioning",
    authority: "NRC",
    cfr: { title: 10, part: 50 },
    keywords: ["50.82", "decommissioning", "psdar", "license termination"],
    scope: "Decommissioning planning and license termination. Baselines under D&D scope cite this.",
  },
  {
    id: "10 CFR 50.65",
    label: "10 CFR 50.65 — Maintenance Rule",
    authority: "NRC",
    cfr: { title: 10, part: 50 },
    keywords: ["maintenance rule", "50.65", "(a)(4)"],
    scope: "Risk-informed maintenance scope. CIs for SSCs in MR scope must track performance + (a)(4) risk assessment.",
  },
  {
    id: "10 CFR 50.69",
    label: "10 CFR 50.69 — Risk-Informed Categorization (RISC)",
    authority: "NRC",
    cfr: { title: 10, part: 50 },
    keywords: ["50.69", "risk informed", "risc", "categorization"],
    scope: "SSC categorization (RISC-1/2/3/4). CIs categorized as RISC-3/4 receive reduced special treatment.",
  },
  {
    id: "10 CFR 73.54",
    label: "10 CFR 73.54 — Cyber security at nuclear power plants",
    authority: "NRC",
    cfr: { title: 10, part: 73 },
    keywords: ["73.54", "cyber security", "critical digital asset"],
    scope: "Critical digital asset (CDA) configuration baselines and change control.",
  },
  {
    id: "NRC RG 1.187",
    label: "NRC Reg Guide 1.187 — Guidance for Implementation of 10 CFR 50.59",
    authority: "NRC",
    cfr: { title: 10, part: 50 },
    keywords: ["regulatory guide 1.187", "rg 1.187", "endorses niei 96-07"],
    scope: "Endorses NEI 96-07 Rev 1 as acceptable method for 50.59 implementation.",
  },
  {
    id: "NRC RG 1.180",
    label: "NRC Reg Guide 1.180 — EMC for safety I&C",
    authority: "NRC",
    keywords: ["rg 1.180", "electromagnetic compatibility", "i&c"],
    scope: "EMC qualification for safety-related I&C — relevant when an ECN modifies safety-related instrumentation.",
  },
  {
    id: "NRC RG 1.168",
    label: "NRC Reg Guide 1.168 — V&V of safety system software",
    authority: "NRC",
    keywords: ["rg 1.168", "verification and validation", "software"],
    scope: "Software V&V for safety systems. Required for software CIs on safety-related platforms.",
  },
  {
    id: "NQA-1-2008",
    label: "ASME NQA-1-2008 — Quality Assurance for Nuclear Facility Apps",
    authority: "ASME",
    keywords: ["nqa-1", "nqa1", "quality assurance for nuclear"],
    scope: "Implementation of 10 CFR 50 App B. Specifies CM, document control, and graded approach.",
    libraryAnchor: "nqa-1-2008",
  },
  {
    id: "ANSI/EIA-649-2011",
    label: "ANSI/EIA-649-B — Configuration Management Standard",
    authority: "ANSI",
    keywords: ["eia-649", "eia 649", "configuration management"],
    scope: "Five CM functions: planning, identification, change control, status accounting, V&A. Commercial CM standard.",
    libraryAnchor: "ansi-eia-649",
  },
  {
    id: "MIL-HDBK-61B",
    label: "MIL-HDBK-61B — DoD Configuration Management Guidance",
    authority: "DoD",
    keywords: ["mil-hdbk-61", "mil hdbk 61", "configuration management guidance"],
    scope: "DoD CM how-to. Used on DOE/NNSA programs through contract flow-down.",
    libraryAnchor: "mil-hdbk-61b",
  },
  {
    id: "ISO 10007:2017",
    label: "ISO 10007:2017 — CM Guidelines",
    authority: "ISO",
    keywords: ["iso 10007", "configuration management guidelines"],
    scope: "ISO CM guideline — equivalent to ANSI/EIA-649. Used internationally.",
  },
  {
    id: "10 CFR 21",
    label: "10 CFR 21 — Reporting of Defects and Noncompliance",
    authority: "NRC",
    cfr: { title: 10, part: 21 },
    keywords: ["10 cfr 21", "defects and noncompliance", "part 21"],
    scope: "Mandatory defect reporting. CIs/ECNs that uncover a substantial safety hazard trigger 10 CFR 21 evaluation.",
  },
  {
    id: "10 CFR 20",
    label: "10 CFR 20 — Standards for Protection Against Radiation",
    authority: "NRC",
    cfr: { title: 10, part: 20 },
    keywords: ["10 cfr 20", "radiation protection", "alara"],
    scope: "Radiation protection program. ECNs affecting radiological controls cite this.",
  },
];

/** Look up a reg entry by its citation id. */
export function findReg(id: string): RegEntry | undefined {
  return REG_CATALOG.find((r) => r.id === id);
}

/** Returns true if the supplied Federal Register article is plausibly
 *  related to the given regulation entry.
 *
 *  Matching policy (tightened to avoid false positives):
 *  - For regs WITH a CFR title+part, we require BOTH (a) the article's
 *    cfr_references include that title+part AND (b) the article title or
 *    abstract contains at least one of the reg's keywords. This stops every
 *    Part 50 entry from flagging all six Part 50 regs we track.
 *  - For regs WITHOUT a CFR part (pure standards like NQA-1, MIL-HDBK-61B,
 *    ISO 10007), we fall back to keyword-only.
 *  - The Federal Register API returns `cfr_references[].title/part` as
 *    numbers OR strings depending on the response shape; we coerce both
 *    sides to Number before comparing.
 */
export function regMatchesArticle(
  reg: RegEntry,
  article: {
    title: string;
    abstract: string | null;
    cfr_references?: { title: number | string; part: number | string }[];
  }
): boolean {
  const hay = `${article.title} ${article.abstract ?? ""}`.toLowerCase();
  const keywordHit = reg.keywords.some((k) => hay.includes(k));

  if (reg.cfr) {
    const refs = Array.isArray(article.cfr_references) ? article.cfr_references : [];
    const cfrHit = refs.some(
      (c) => Number(c.title) === reg.cfr!.title && Number(c.part) === reg.cfr!.part
    );
    return cfrHit && keywordHit;
  }
  return keywordHit;
}
