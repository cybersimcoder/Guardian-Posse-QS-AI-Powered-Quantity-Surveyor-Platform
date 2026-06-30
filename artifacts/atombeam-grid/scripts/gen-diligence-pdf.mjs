/**
 * Generate the Partnership Due-Diligence Response PDF.
 *
 * Run from the artifact root:  node scripts/gen-diligence-pdf.mjs
 * Output: <workspace>/attached_assets/Energration_Partnership_Diligence_Response_GP-ARK-DD-001.pdf
 *
 * STRICT-HONESTY instrument. Every answer carries an explicit provenance tag:
 *   PUBLISHED — grounded in published material (Ark-Tos.com / GuardianPosse.com
 *               and this platform's source of truth: team.ts, patent.ts,
 *               patent-filing/STATUS.md, readiness.ts).
 *   STATED    — asserted by the principals for this response (e.g. SDVOSB status,
 *               cleared personnel, LLC / S-Corp election).
 *   PENDING   — requires principal / counsel input; NOT asserted by the platform.
 *   FLAG      — a discrepancy or caveat the reader should note.
 *
 * No legal, financial, ownership, or personal fact is invented. Capability and
 * IP statements are grounded; everything counsel must own is marked PENDING.
 */
import { createWriteStream } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const PDFDocument = require("pdfkit");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARTIFACT = path.resolve(HERE, "..");
const WS = path.resolve(ARTIFACT, "..", "..");
const OUT = path.join(
  WS,
  "attached_assets/Energration_Partnership_Diligence_Response_GP-ARK-DD-001.pdf",
);

// --- palette (print-optimized, light) ---
const INK = "#0f172a";
const SUB = "#334155";
const FAINT = "#94a3b8";
const LINE = "#e2e8f0";
const GREEN = "#15803d"; // PUBLISHED
const BLUE = "#1d4ed8"; // STATED
const AMBER = "#b45309"; // PENDING
const RED = "#b91c1c"; // FLAG

const TAGS = {
  PUBLISHED: { color: GREEN, label: "PUBLISHED" },
  STATED: { color: BLUE, label: "STATED BY PRINCIPALS" },
  PENDING: { color: AMBER, label: "PENDING — PRINCIPALS / COUNSEL" },
  FLAG: { color: RED, label: "NOTE / DISCREPANCY" },
};

// ───────────────────────────── content ─────────────────────────────
// Each section: { header, questions:[{ n, q, blocks:[{tag,text}] }] }

const SECTIONS = [
  {
    header: "Background & participants",
    questions: [
      {
        n: 1,
        q: "Brief overview of Guardian Posse and the Ark-Tos group — current business and how long each has operated.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Guardian Posse is a veteran-owned technology company that builds verification and compliance infrastructure: VeriGate edge attestation with a Trust Score, Verified Legal AI (replay-identity answer verification), Talent Scout (calibrated candidate matching), and the AtomBeam \u00d7 Energration grid-compaction work — together with the surrounding audit, enclave, and compliance tooling published across this platform.",
          },
          {
            tag: "PUBLISHED",
            text: "Ark-Tos is a Veteran-Owned Small Business (NAICS 541512) led by founder & CEO Chris Grauel, working across AI workflow automation, offensive security and forensics, and tactical defense systems (tactical mesh communications, ATAK / drone reconnaissance).",
          },
          {
            tag: "STATED",
            text: "Guardian Posse is a Service-Disabled Veteran-Owned Small Business (SDVOSB).",
          },
          {
            tag: "STATED",
            text: "Time in operation: Guardian Posse has existed since 2025 but did not launch commercial operations until June 2026; Ark-Tos has operated for approximately seven years.",
          },
          {
            tag: "STATED",
            text: "Both groups keep their brands separate and roll up under a common holding company, CPWE AI (an LLC), as the group whole (see Q4\u2013Q5).",
          },
          {
            tag: "PENDING",
            text: "Exact formation dates, state of organization, and continuous-operation history for each entity \u2014 to be confirmed from the formation records by the principals/counsel.",
          },
        ],
      },
      {
        n: 2,
        q: "Identify the principals of each group; confirm Guardian Posse is led by James (Kojie) Collins and the two Ark-Tos principals (Chris Grauel and John Weathersby). Does each have other employees?",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Published profiles and roles (titles, not legal ownership determinations): James (Kojie) Collins \u2014 CEO & Founder, Guardian Posse; Travis A. Taylor \u2014 CIO & CISO, Guardian Posse; Christopher Stephens \u2014 Co-Owner / CTO, CPWE AI / Guardian Posse (also a Senior IT Analyst with the U.S. Department of Veterans Affairs); Greg Hyatt \u2014 COO, CPWE AI; Jeremy Millen \u2014 client-facing partner, Guardian Posse; Chris Grauel \u2014 Founder & CEO, Ark-Tos. Each has a published profile on the team page.",
          },
          {
            tag: "STATED",
            text: "Per the principals: Guardian Posse is led by James (Kojie) Collins (CEO & Founder), and its principals are Collins, Travis A. Taylor, Christopher Stephens, Greg Hyatt, and Jeremy Millen. The two Ark-Tos principals are Chris Grauel and John Weathersby, as the questionnaire understood. Weathersby is principal-stated to currently serve with the federal government (FEMA); he has no public company profile, and his detailed background is to be supplied directly.",
          },
          {
            tag: "PENDING",
            text: "Definitive principal/owner roster, headcount, and identification of any additional employees of each entity — to be confirmed by the principals/counsel.",
          },
        ],
      },
      {
        n: 3,
        q: "For each individual, describe their relationship to the relevant entity (owner, officer, employee, or contractor).",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Published roles (titles, not legal ownership determinations): Collins \u2014 CEO & Founder, Guardian Posse; Taylor \u2014 CIO & CISO, Guardian Posse; Stephens \u2014 Co-Owner / CTO (CPWE AI / Guardian Posse); Hyatt \u2014 COO, CPWE AI; Millen \u2014 client-facing partner, Guardian Posse; Grauel \u2014 Founder & CEO, Ark-Tos.",
          },
          {
            tag: "STATED",
            text: "Per the principals, John Weathersby is a partner of Ark-Tos; his formal title/legal relationship to the entity is to be supplied directly and confirmed by counsel.",
          },
          {
            tag: "PENDING",
            text: "The formal legal characterization for each individual (owner / officer / W-2 employee / independent contractor), and equity or membership interests, is a legal fact to be confirmed by the principals/counsel.",
          },
        ],
      },
    ],
  },
  {
    header: "How each group would join Energration",
    questions: [
      {
        n: 4,
        q: "Will each group join through its entity, or will the individuals participate personally?",
        blocks: [
          {
            tag: "STATED",
            text: "The intent is to join through the entities \u2014 Guardian Posse and Ark-Tos \u2014 rather than personally. The plan is to form a new S-Corporation fresh as the joining vehicle, with all participating individuals listed, while both groups keep their brands separate and roll up under a single holding company, CPWE AI, as the group whole \u2014 structured for a win-win outcome.",
          },
          {
            tag: "PENDING",
            text: "Final structure (entity vs. personal participation, the CPWE AI holding-company arrangement, and any individual participation agreements) to be confirmed by counsel.",
          },
        ],
      },
      {
        n: 5,
        q: "If through an entity: identify the entity, its form and jurisdiction (including C-Corp or S-Corp election) and its ownership.",
        blocks: [
          {
            tag: "STATED",
            text: "Guardian Posse and Ark-Tos are each organized as a limited liability company (LLC) with an S-Corporation tax election, and both keep their brands separate. The intended structure is to form a new S-Corporation fresh as the vehicle that joins Energration, with all participating individuals listed, while both brands roll up under a common holding company \u2014 CPWE AI \u2014 as the parent of the group.",
          },
          {
            tag: "FLAG",
            text: "The questionnaire refers to \u201cGuardian Posse Inc.\u201d The entity of record in our material and as stated by the principals is an LLC (\u201cGuardian Posse, LLC\u201d). The exact legal name should be reconciled before execution.",
          },
          {
            tag: "PENDING",
            text: "Formation and S-Corporation election for the new joining entity, the state of formation / jurisdiction for each existing entity, the legal/formation status of the CPWE AI holding company, and the full ownership (membership-interest / share) breakdown \u2014 to be supplied by the principals/counsel.",
          },
        ],
      },
      {
        n: 6,
        q: "In return for the equity under discussion, what specifically is each group bringing to Energration (assets, contracts, capabilities, IP, services)?",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Guardian Posse brings the verification & compliance technology stack — VeriGate edge attestation + Trust Score, Verified Legal AI (replay-identity answer verification), Talent Scout calibrated matching, and the AtomBeam \u00d7 Energration grid-compaction work — plus a 13-invention IP portfolio (see Q11), software configuration-management and DoD-delivery discipline (Collins: 13 years at Lockheed Martin RMS), and enterprise cybersecurity leadership (Taylor: RMF / ATO / eMASS / COMSEC).",
          },
          {
            tag: "PUBLISHED",
            text: "The broader Guardian Posse team extends this with additional resume-backed capabilities: Christopher Stephens — server and systems architecture with offline / local LLM training and integration, plus IT service & configuration management (ITIL); and Greg Hyatt (COO, CPWE AI) — web and application development, hosting, and SEO / AEO delivery. Each has a published profile on the team page.",
          },
          {
            tag: "STATED",
            text: "Guardian Posse also brings SDVOSB status and cleared veteran personnel — members holding TS/SCI and Secret clearances — to meet the level of security the work requires.",
          },
          {
            tag: "STATED",
            text: "The plan is to bring all of these capabilities under the newly formed S-Corporation, with all individuals listed — including Jeremy Millen, a client-facing partner who brings 20+ years of hardware, maintenance, 3D printing / fabrication, and schematic-design specialization (self-reported).",
          },
          {
            tag: "PUBLISHED",
            text: "Ark-Tos brings AI workflow automation (Claude-based, multi-model), prime-contractor commercial AI delivery (a signed, paid industrial AI configuration-and-quoting system delivered at roughly a quarter of a competitor's cost), offensive security & forensics (penetration testing, red-team, incident response; Grauel is a court-qualified cybersecurity expert), a TRL-7 tactical mesh communications prototype integrating mesh radios, ATAK, and drone reconnaissance, a filed USPTO provisional patent for an advanced plasma energy device (sole inventor Grauel), and VOSB GovCon positioning (NAICS 541512, SBIR/STTR pathways).",
          },
          {
            tag: "FLAG",
            text: "Valuation caveat: to the extent any proprietary software is treated as a contributed asset in the equity discussion, the principals require that such software be independently valued before it is counted toward the equity split. Capabilities and services are distinct from a software-asset valuation.",
          },
          {
            tag: "PENDING",
            text: "The precise schedule of assets, contracts, and IP to be contributed / assigned / licensed (vs. retained) — to be fixed in the definitive agreements by counsel.",
          },
        ],
      },
    ],
  },
  {
    header: "Current engagements & restrictions",
    questions: [
      {
        n: 7,
        q: "Describe each person's current engagement and any restrictions (e.g., current employees/subcontractors of Lockheed Martin or other primes).",
        blocks: [
          {
            tag: "STATED",
            text: "Per Collins' self-reported dossier, his tenure at Lockheed Martin RMS ran 2008\u20132021 (concluded) and his current role is Sim Tech at Nova Technologies (2024\u2013present) \u2014 i.e., he is not shown as a current Lockheed employee. To be confirmed individually.",
          },
          {
            tag: "PUBLISHED",
            text: "Christopher Stephens is, per his published dossier, a current Senior IT Analyst with the U.S. Department of Veterans Affairs \u2014 i.e., a current federal employee \u2014 alongside his role with Guardian Posse / CPWE AI.",
          },
          {
            tag: "STATED",
            text: "John Weathersby (Ark-Tos) currently serves with the federal government (FEMA). His participation must account for the rules that apply to current federal employees.",
          },
          {
            tag: "PENDING",
            text: "The current employer / subcontract status of each individual \u2014 and, for the current federal employees (Stephens, Weathersby), any conflict-of-interest, outside-activity, or invention-assignment rules that apply \u2014 must be confirmed individually by the principals/counsel. Not asserted here.",
          },
        ],
      },
      {
        n: 8,
        q: "Any non-competition, non-solicitation, exclusivity, or similar obligations that would limit what they can do for Energration?",
        blocks: [
          {
            tag: "PENDING",
            text: "Existence and scope of any non-compete / non-solicit / exclusivity obligations are confidential personal/contractual facts \u2014 to be reviewed and confirmed by each individual and counsel. For the current federal employees (Weathersby at FEMA, Stephens at the U.S. Department of Veterans Affairs), any outside-activity, dual-employment, or ethics-rule limits on what they may do for the venture must be screened with counsel and the relevant agency ethics officials. Not asserted by the platform.",
          },
        ],
      },
      {
        n: 9,
        q: "Any obligations to assign inventions/IP to a current employer, or other restrictions on IP they can bring or develop?",
        blocks: [
          {
            tag: "PENDING",
            text: "Any invention-assignment or IP obligations to a current or former employer must be confirmed against each individual's employment agreements by counsel \u2014 including, for the current federal employees (Weathersby at FEMA, Stephens at the U.S. Department of Veterans Affairs), any rights the government or agency may assert in inventions developed within the scope of their federal duties. Not asserted here.",
          },
        ],
      },
      {
        n: 10,
        q: "Security-clearance or organizational-conflict-of-interest (OCI) considerations bearing on participation?",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Taylor holds an active TS clearance and is eligible for SCI (published dossier); the team comprises military veterans.",
          },
          {
            tag: "STATED",
            text: "The group includes members holding TS/SCI and Secret clearances.",
          },
          {
            tag: "STATED",
            text: "Two principals are current federal employees \u2014 Christopher Stephens (U.S. Department of Veterans Affairs, per his published dossier) and John Weathersby (FEMA) \u2014 which is itself a conflict factor to be screened (see Q7).",
          },
          {
            tag: "PENDING",
            text: "A formal OCI analysis and clearance-by-individual confirmation (sponsor, level, status, investigation dates), including the federal-employee conflict screen for Stephens and Weathersby, is to be completed by the principals/counsel and the relevant facility security officers / ethics officials.",
          },
        ],
      },
    ],
  },
  {
    header: "Existing proprietary intellectual property",
    questions: [
      {
        n: 11,
        q: "List existing patents/applications, copyrights, trademarks, proprietary software, databases, and other material IP each group has or expects to contribute/assign/license — including subject matter, status, jurisdiction, and numbers if available.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Guardian Posse patent portfolio \u2014 inventor James Michael Collins, assignee Guardian Posse, LLC. Ten inventions (#01\u2013#10) were filed as U.S. provisional applications on 2026-06-22 (USPTO filing receipts and application numbers not yet in hand); three further inventions (#11\u2013#13) are in preparation. The principals are re-filing the set as non-provisional utility applications under 35 U.S.C. \u00a7 111(a), pro se, claiming \u00a7 119(e) benefit only where a provisional was actually filed and within 12 months.",
          },
          { tag: "PUBLISHED", text: "PORTFOLIO_LIST" },
          {
            tag: "PUBLISHED",
            text: "Ark-Tos \u2014 one filed U.S. provisional patent for an advanced plasma energy device; sole inventor Chris Grauel.",
          },
          {
            tag: "PUBLISHED",
            text: "Proprietary software: the platform artifacts themselves (VeriGate / AtomBeam grid, Verified Legal AI, Talent Scout, and supporting API/enclave/audit tooling).",
          },
          {
            tag: "FLAG",
            text: "Status precision: these are provisional / in-preparation filings. Public-facing material uses \u201cPatent application filed 2026-06-22\u201d \u2014 NOT \u201cPatent Pending\u201d \u2014 because USPTO filing receipts have not yet issued. \u201cPatent Pending\u201d will be used only after receipts confirm.",
          },
          {
            tag: "PENDING",
            text: "Registered trademarks and registered copyrights (none published as registered), trade-secret schedule, and the contribution/assignment/license mechanism for each item \u2014 to be prepared by counsel.",
          },
        ],
      },
      {
        n: 12,
        q: "Current owner of record of each IP item; any joint ownership, licenses, liens, assignments, or encumbrances.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Owner/assignee of record for the 13-invention portfolio is Guardian Posse, LLC (inventor: James Michael Collins). Chris Grauel is the sole inventor of the Ark-Tos plasma provisional.",
          },
          {
            tag: "PENDING",
            text: "Owner of record / assignee for the Ark-Tos plasma provisional (inventor is not necessarily the assignee) \u2014 to be confirmed by counsel via chain-of-title review.",
          },
          {
            tag: "PENDING",
            text: "Any joint ownership, security interests, liens, prior assignments, or other encumbrances \u2014 to be confirmed by counsel via a chain-of-title review.",
          },
        ],
      },
      {
        n: 13,
        q: "For any government-funded inventions, software, databases or data sets, identify the programs and associated government rights.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "The published inventions are presented as independently developed; no government funding is indicated in our material.",
          },
          {
            tag: "PENDING",
            text: "Confirmation that no invention/software/dataset triggers Bayh-Dole or government-purpose / data rights (and identification of any program if it does) \u2014 to be confirmed by the principals/counsel.",
          },
        ],
      },
      {
        n: 14,
        q: "Evidence of ownership for all IP (e.g., employee/consultant IP-assignment agreements); provide them or a template.",
        blocks: [
          {
            tag: "PENDING",
            text: "Executed IP-assignment / work-for-hire agreements with employees and consultants, and any templates, are legal records to be assembled and provided by the principals/counsel.",
          },
        ],
      },
      {
        n: 15,
        q: "Any disputes in relation to the IP described above?",
        blocks: [
          {
            tag: "PENDING",
            text: "Existence of any IP disputes is a legal fact to be confirmed by counsel. None is indicated in published material; formal confirmation is pending.",
          },
        ],
      },
      {
        n: 16,
        q: "For proprietary software: have scans been performed; list OSS and third-party modules embedded/linked and their licenses.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "The platform runs automated static analysis (SAST), a dependency advisory audit (with a tracked baseline of known advisories), and dataflow / secret scanning; it enforces a default-deny network egress guard and a deterministic, no-network verification enclave.",
          },
          {
            tag: "PENDING",
            text: "A complete open-source software bill of materials (SBOM) \u2014 every embedded/linked module and its license \u2014 is to be compiled for counsel. (Note: the current SBOM is source-level, not image-level.)",
          },
        ],
      },
      {
        n: 17,
        q: "For proprietary databases/data sets: type of data (real or synthetic), source, owner(s), and the basis for any third-party/public-domain data.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Platform demonstrations use synthetic / illustrative data where labeled. Talent Scout and Verified Legal AI handle real user-provided content under owner-scoped access controls (e.g., resumes stored as extracted text + parsed fields, scoped to the owner).",
          },
          {
            tag: "PENDING",
            text: "A per-dataset inventory (real vs. synthetic, source, owner, and the agreement/basis for any third-party or public-domain data) \u2014 to be provided by the principals.",
          },
        ],
      },
    ],
  },
  {
    header: "New proprietary intellectual property",
    questions: [
      {
        n: 18,
        q: "New technology each group expects to develop through Energration (e.g., Eudorus agentic AI and ontology work; compaction, drone, and cybersecurity work).",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Agentic AI & ontology (Eudorus-class) work \u2014 cross-LLM agent orchestration using portable RDF/Turtle \u201cspores\u201d for semantic state sharing, plus an ontology framework for multi-format architecture modeling (Energration CTO Lou Springer; Myrmex Phalanx models supporting Mission Genesis responses to NNSA/DOE).",
          },
          {
            tag: "PUBLISHED",
            text: "Compaction \u2014 the AtomBeam \u00d7 Energration grid-compaction work. Drone / tactical systems \u2014 Ark-Tos tactical mesh communications, ATAK, and drone reconnaissance. Cybersecurity & verification \u2014 Guardian Posse's VeriGate / Verified Legal AI / audit / compliance tooling.",
          },
          {
            tag: "PENDING",
            text: "The specific roadmap, deliverables, and ownership of newly developed IP \u2014 to be defined in the venture's development/IP agreements.",
          },
        ],
      },
      {
        n: 19,
        q: "Do the individuals have the right to assign these existing and future inventions to Energration, free of third-party restrictions?",
        blocks: [
          {
            tag: "PENDING",
            text: "Right-to-assign (free of any current-employer or third-party restriction) is a legal determination tied to each individual's agreements \u2014 to be confirmed by counsel. Not asserted here.",
          },
        ],
      },
    ],
  },
  {
    header: "Existing third-party material intellectual property",
    questions: [
      {
        n: 20,
        q: "List (a) third-party IP licenses currently in place, and (b) third-party IP material to the business that is not yet licensed.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Context: the platform depends on open-source modules (under their respective licenses \u2014 see the SBOM in Q16) and on frontier-model APIs (e.g., Claude / GPT / Gemini) used under the vendors' terms.",
          },
          {
            tag: "PENDING",
            text: "A complete schedule of in-place third-party licenses, and any material third-party IP not yet licensed, \u2014 to be assembled by counsel.",
          },
        ],
      },
      {
        n: 21,
        q: "For third-party databases/data sets: type (real or synthetic), source, owner(s), and the agreements/bases for allowed uses.",
        blocks: [
          {
            tag: "PENDING",
            text: "See Q17. A per-dataset third-party inventory with sources, owners, and use bases \u2014 to be provided by the principals.",
          },
        ],
      },
    ],
  },
  {
    header: "IT systems / cybersecurity",
    questions: [
      {
        n: 22,
        q: "Material IT systems and agreements used to protect trade-secret/confidential information (own and third-party).",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Protective controls published on the platform: a deterministic, no-network verification enclave; a default-deny egress guard; a hash-chained, tamper-evident audit log with an optional keyed-HMAC integrity tier (dormant until keyed); and owner-scoped access to user content.",
          },
          {
            tag: "PENDING",
            text: "Material IT-systems vendor/hosting agreements and the broader corporate IT environment \u2014 to be described by the principals.",
          },
        ],
      },
      {
        n: 23,
        q: "Has penetration testing or security audits been performed on the IT systems used by each?",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "The platform itself runs automated SAST, dependency-advisory auditing, and dataflow/secret scanning. Ark-Tos operates a founder-led penetration-testing and forensics practice (Grauel is a court-qualified cybersecurity expert); Taylor oversaw penetration-testing programs in prior roles.",
          },
          {
            tag: "PENDING",
            text: "A formal third-party penetration test / security audit of the production corporate IT systems is not published; status and any reports \u2014 to be confirmed by the principals.",
          },
        ],
      },
      {
        n: 24,
        q: "Were any material deficiencies identified in security testing, and what remediation was performed?",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Honest posture from published material: the dependency-advisory gate carries a tracked baseline of known advisories (tracked technical debt, not a safety claim); FIPS-140 cryptographic-module validation is NOT in place; CMMC / NIST 800-171 is self-assessed at Level 2 (Level 3 for the SI control family) with no C3PAO assessment performed.",
          },
          {
            tag: "PENDING",
            text: "A consolidated deficiency / remediation log for any formal audits \u2014 to be provided by the principals/counsel.",
          },
        ],
      },
      {
        n: 25,
        q: "Any actual or suspected data breach, ransomware, or security incidents (including at third parties affecting the group)?",
        blocks: [
          {
            tag: "PENDING",
            text: "Breach / incident history is a legal/factual record to be confirmed by the principals/counsel. None is indicated in published material; formal confirmation is pending.",
          },
        ],
      },
    ],
  },
  {
    header: "Valuation & structure",
    questions: [
      {
        n: 26,
        q: "Each group's view on the value of the business (assets, rights, and IP \u2014 in particular the patents) it would bring.",
        blocks: [
          {
            tag: "PUBLISHED",
            text: "Qualitative value basis (grounded): the 13-invention IP portfolio and the Ark-Tos plasma provisional; the deployed verification/compliance stack; VOSB (NAICS 541512) GovCon positioning; and the AI/ontology, compaction, drone, and cybersecurity capabilities described above.",
          },
          {
            tag: "STATED",
            text: "Further value basis asserted by the principals: SDVOSB status and cleared veteran personnel (TS/SCI and Secret).",
          },
          {
            tag: "PENDING",
            text: "A dollar valuation is a principal/counsel determination and is NOT asserted by the platform.",
          },
        ],
      },
      {
        n: 27,
        q: "How is the existing business of each defined for separate revenue/P&L tracking post-acquisition, with reversion if a de-SPAC does not close by end of 2027?",
        blocks: [
          {
            tag: "PENDING",
            text: "Definition of each existing business for carve-out P&L tracking, and the reversion mechanics, are deal-structure terms to be set by counsel/financial advisors.",
          },
        ],
      },
      {
        n: 28,
        q: "How was respective valuation determined to arrive at an aggregate 15% equity stake on a pro forma basis?",
        blocks: [
          {
            tag: "PENDING",
            text: "Valuation methodology and the pro-forma 15% allocation are financial determinations to be provided by the principals/financial advisors. Not asserted by the platform.",
          },
        ],
      },
    ],
  },
];

const PORTFOLIO = [
  ["#01", "CRTA \u2014 Codeword Round-Trip Attestation (+ chain-binding addendum)", "provisional \u00b7 filed 2026-06-22"],
  ["#02", "VeriGate edge attestation + Trust Score", "provisional \u00b7 filed 2026-06-22"],
  ["#03", "Talent Scout \u2014 BEM calibrated matching", "provisional \u00b7 filed 2026-06-22"],
  ["#04", "Verified Legal AI \u2014 replay-identity + verdict", "provisional \u00b7 filed 2026-06-22"],
  ["#05", "OPM \u2014 Outvoting-Prevention Monitor (runtime formal property assertion)", "provisional \u00b7 filed 2026-06-22"],
  ["#06", "Adversarial-Verifier Duality + VTS sensitivity analysis", "provisional \u00b7 filed 2026-06-22"],
  ["#07", "Legal Citation Round-Trip Attestation (LCRA)", "provisional \u00b7 filed 2026-06-22"],
  ["#08", "Platt Calibration Formal Bounds", "provisional \u00b7 filed 2026-06-22"],
  ["#09", "Domain-Agnostic Formally Verified AI Confidence Certification", "provisional \u00b7 filed 2026-06-22"],
  ["#10", "Truth Sequence Cohort Fitness Scoring System", "provisional \u00b7 filed 2026-06-22"],
  ["#11", "Verifiable Compliance Bundle (Merkle commitment + selective disclosure)", "in preparation"],
  ["#12", "ARCOS-aligned Assurance Case (per-run GSN/SACM graph)", "in preparation"],
  ["#13", "Multi-Agent Answer-Verification Consensus Gate", "in preparation (non-provisional)"],
];

// ───────────────────────────── render ─────────────────────────────
const doc = new PDFDocument({
  size: "LETTER",
  margins: { top: 54, bottom: 56, left: 54, right: 54 },
  bufferPages: true,
  info: {
    Title: "Energration Partnership Due-Diligence Response — GP-ARK-DD-001",
    Author: "Guardian Posse & Ark-Tos",
    Subject: "Due-diligence response — partnership with Energration",
  },
});
const stream = createWriteStream(OUT);
doc.pipe(stream);

const L = doc.page.margins.left;
const R = doc.page.width - doc.page.margins.right;
const W = R - L;
const BOT = doc.page.height - doc.page.margins.bottom;

function ensure(space) {
  if (doc.y + space > BOT) doc.addPage();
}
function hr(y, color = LINE) {
  doc.save().lineWidth(0.75).strokeColor(color).moveTo(L, y).lineTo(R, y).stroke().restore();
}
function pill(x, y, text, color) {
  doc.font("Helvetica-Bold").fontSize(7);
  const tw = doc.widthOfString(text);
  const w = tw + 12, h = 14;
  doc.save().roundedRect(x, y, w, h, 4).lineWidth(0.75).strokeColor(color).stroke();
  doc.fillColor(color).text(text, x + 6, y + 3.7);
  doc.restore();
  return w;
}

// ---------------- masthead ----------------
doc.font("Helvetica-Bold").fontSize(8).fillColor(GREEN)
  .text("GUARDIAN POSSE \u00b7 ARK-TOS \u2014 RESPONSE TO ENERGRATION", L, doc.y);
doc.moveDown(0.5);
doc.font("Helvetica-Bold").fontSize(26).fillColor(INK)
  .text("Partnership Due-Diligence Response", { lineGap: 1 });
doc.moveDown(0.3);
doc.font("Helvetica").fontSize(10.5).fillColor(SUB)
  .text(
    "Responses to the Background & Participants questionnaire. Capability and intellectual-property statements are grounded in published material (Ark-Tos.com / GuardianPosse.com). Legal, financial, ownership, and personal items are marked for completion by the principals and counsel \u2014 nothing of that kind is asserted here.",
    { width: W * 0.96, lineGap: 1.5 },
  );
doc.moveDown(0.9);

const metaY = doc.y;
const cols = [
  ["DOCUMENT NO.", "GP-ARK-DD-001"],
  ["REVISION", "Draft A"],
  ["DATE", "2026-06-29"],
  ["QUESTIONS", "28"],
];
const cw = W / cols.length;
doc.save().roundedRect(L, metaY, W, 40, 5).lineWidth(0.75).strokeColor(LINE).stroke().restore();
cols.forEach((c, i) => {
  const x = L + i * cw;
  if (i > 0) doc.save().lineWidth(0.75).strokeColor(LINE).moveTo(x, metaY + 7).lineTo(x, metaY + 33).stroke().restore();
  doc.font("Helvetica").fontSize(6.5).fillColor(FAINT).text(c[0], x + 12, metaY + 9, { width: cw - 16 });
  doc.font("Helvetica-Bold").fontSize(12).fillColor(INK).text(c[1], x + 12, metaY + 20, { width: cw - 16 });
});
doc.y = metaY + 40;
doc.moveDown(1);

// legend
doc.font("Helvetica-Bold").fontSize(7).fillColor(FAINT).text("HOW TO READ EACH ANSWER", L, doc.y);
doc.moveDown(0.4);
let lx = L;
const ly = doc.y;
[["PUBLISHED", GREEN], ["STATED BY PRINCIPALS", BLUE], ["PENDING \u2014 COUNSEL", AMBER], ["NOTE / DISCREPANCY", RED]].forEach(
  ([t, c]) => {
    const w = pill(lx, ly, t, c);
    if (lx + w + 110 > R) { lx = L; doc.y = ly + 20; } else lx += w + 8;
  },
);
doc.y = Math.max(doc.y, ly) + 16;
doc.moveDown(0.4);

const noteY = doc.y;
const noteText =
  "STRICT-HONESTY basis. PUBLISHED = grounded in our published capabilities and the platform's source of truth (team dossiers, patent-filing record, security/readiness posture). " +
  "STATED BY PRINCIPALS = asserted by the principals for this response (e.g., SDVOSB status, cleared personnel, LLC / S-Corp election). " +
  "PENDING = a legal, financial, ownership, or personal fact that only the principals or counsel can confirm \u2014 it is flagged, not invented. " +
  "These answers may require updates as operational and legal records are finalized.";
doc.font("Helvetica").fontSize(8.5).fillColor(SUB);
const noteH = doc.heightOfString(noteText, { width: W - 24, lineGap: 1.5 }) + 16;
doc.save().roundedRect(L, noteY, W, noteH, 4).fillAndStroke("#f8fafc", LINE).restore();
doc.save().rect(L, noteY, 3, noteH).fill(AMBER).restore();
doc.fillColor(SUB).text(noteText, L + 14, noteY + 8, { width: W - 24, lineGap: 1.5 });
doc.y = noteY + noteH;
doc.moveDown(0.8);

// ---------------- sections ----------------
function renderPortfolio() {
  ensure(40);
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT)
    .text("GUARDIAN POSSE PORTFOLIO (inventor: James Michael Collins \u00b7 assignee: Guardian Posse, LLC)", L, doc.y, { width: W });
  doc.moveDown(0.3);
  PORTFOLIO.forEach(([id, title, status]) => {
    ensure(16);
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(INK).text(id, L, y, { width: 28 });
    doc.font("Helvetica").fontSize(8.5).fillColor(SUB).text(title, L + 30, y, { width: W - 30 - 120, lineGap: 0.5 });
    const yy = doc.y;
    doc.font("Helvetica-Oblique").fontSize(7.5).fillColor(FAINT).text(status, R - 120, y, { width: 120, align: "right" });
    doc.y = Math.max(yy, y);
    doc.moveDown(0.15);
  });
  doc.moveDown(0.25);
}

SECTIONS.forEach((sec) => {
  ensure(40);
  doc.moveDown(0.2);
  doc.font("Helvetica-Bold").fontSize(11).fillColor(GREEN).text(sec.header.toUpperCase(), L, doc.y, { width: W });
  doc.moveDown(0.15);
  hr(doc.y, "#cbd5e1");
  doc.moveDown(0.5);

  sec.questions.forEach((item) => {
    ensure(70);
    // question
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(10).fillColor(INK)
      .text(`Q${item.n}.`, L, y, { width: 26, continued: false });
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK)
      .text(item.q, L + 26, y, { width: W - 26, lineGap: 1.5 });
    doc.moveDown(0.4);

    item.blocks.forEach((b) => {
      if (b.text === "PORTFOLIO_LIST") { renderPortfolio(); return; }
      const t = TAGS[b.tag];
      doc.font("Helvetica").fontSize(9);
      const blockH = 18 + doc.heightOfString(b.text, { width: W, lineGap: 1.6 });
      ensure(blockH + 6);
      const by = doc.y;
      pill(L, by, t.label, t.color);
      doc.font("Helvetica").fontSize(9).fillColor(SUB)
        .text(b.text, L, by + 18, { width: W, lineGap: 1.6 });
      doc.moveDown(0.5);
    });
    doc.moveDown(0.3);
    hr(doc.y);
    doc.moveDown(0.5);
  });
});

// closing
ensure(80);
doc.moveDown(0.3);
doc.font("Helvetica-Bold").fontSize(9).fillColor(INK)
  .text("Attestation", L, doc.y, { width: W });
doc.moveDown(0.3);
doc.font("Helvetica").fontSize(9).fillColor(SUB).text(
  "The PUBLISHED statements above reflect capabilities and intellectual property described in Guardian Posse and Ark-Tos published material as of the document date. STATED items reflect representations made by the principals for this response. PENDING items are deliberately not answered here because they are legal, financial, ownership, or personal facts within the knowledge of the principals and their counsel; they are flagged so they can be completed accurately rather than estimated. We welcome a working session with counsel to close out every PENDING item.",
  { width: W, lineGap: 1.6 },
);
doc.moveDown(0.6);
const sigY = doc.y;
doc.save().lineWidth(0.75).strokeColor(LINE).moveTo(L, sigY + 24).lineTo(L + 220, sigY + 24).stroke().restore();
doc.save().lineWidth(0.75).strokeColor(LINE).moveTo(R - 220, sigY + 24).lineTo(R, sigY + 24).stroke().restore();
doc.font("Helvetica").fontSize(7.5).fillColor(FAINT)
  .text("Guardian Posse \u2014 James (Kojie) Collins, CEO", L, sigY + 28, { width: 220 });
doc.font("Helvetica").fontSize(7.5).fillColor(FAINT)
  .text("Ark-Tos \u2014 Chris Grauel, Founder & CEO", R - 220, sigY + 28, { width: 220 });

// ---------------- footers ----------------
const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(range.start + i);
  const savedBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const fy = doc.page.height - 40;
  doc.save().lineWidth(0.75).strokeColor(LINE).moveTo(L, fy).lineTo(R, fy).stroke().restore();
  doc.font("Helvetica").fontSize(7.5).fillColor(FAINT)
    .text("Guardian Posse \u00d7 Ark-Tos \u00b7 Due-Diligence Response \u00b7 GP-ARK-DD-001 \u00b7 Draft A \u2014 grounded; PENDING items for counsel", L, fy + 6, { width: W * 0.78, lineBreak: false });
  doc.font("Helvetica").fontSize(7.5).fillColor(FAINT)
    .text(`Page ${i + 1} of ${range.count}`, R - 120, fy + 6, { width: 120, align: "right", lineBreak: false });
  doc.page.margins.bottom = savedBottom;
}

doc.end();
await new Promise((res) => stream.on("finish", res));
console.log("WROTE " + OUT);
