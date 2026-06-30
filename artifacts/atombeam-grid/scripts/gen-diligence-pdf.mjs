/**
 * Generate the Partnership Due-Diligence Response PDF.
 *
 * Run from the artifact root:  node scripts/gen-diligence-pdf.mjs
 * Output: <workspace>/attached_assets/Energration_Partnership_Diligence_Response_GP-ARK-DD-001.pdf
 *
 * Plain-language response. The technology and intellectual-property answers are
 * grounded in our published material (Ark-Tos.com / GuardianPosse.com and this
 * platform's source of truth: team.ts, patent.ts, patent-filing/STATUS.md,
 * readiness.ts). Legal, financial, ownership, and personal items are written as
 * "our lawyers / the principals will confirm" — they are flagged in the text,
 * never invented. No legal, financial, ownership, or personal fact is asserted
 * here that only counsel can determine.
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
const GREEN = "#15803d";

// ───────────────────────────── content ─────────────────────────────
// Each section: { header, questions:[{ n, q, blocks:[ "paragraph", ... ] }] }
// "PORTFOLIO_LIST" is a sentinel that renders the patent portfolio table.

const SECTIONS = [
  {
    header: "Background & participants",
    questions: [
      {
        n: 1,
        q: "Brief overview of Guardian Posse and the Ark-Tos group — current business and how long each has operated.",
        blocks: [
          "Guardian Posse is a veteran-owned technology company. We build tools that check AI work and keep it honest. Our main products are VeriGate (checks data at the edge and gives it a Trust Score), Verified Legal AI (re-checks legal answers so they can be trusted), Talent Scout (matches job candidates with a calibrated score), and our AtomBeam \u00d7 Energration grid-compaction work. We also build the audit, security, and compliance tools around them.",
          "Ark-Tos is a Veteran-Owned Small Business (NAICS 541512) led by founder and CEO Chris Grauel. Ark-Tos works in AI workflow automation, offensive security and digital forensics, and tactical defense systems like mesh radios, ATAK, and drone reconnaissance.",
          "Guardian Posse is a Service-Disabled Veteran-Owned Small Business (SDVOSB).",
          "How long we have run: Guardian Posse has existed since 2025 and started selling commercially in June 2026. Ark-Tos has operated for about seven years.",
          "Our lawyers will confirm the exact formation dates, the state where each company is registered, and the full operating history.",
        ],
      },
      {
        n: 2,
        q: "Identify the principals of each group; confirm Guardian Posse is led by James (Kojie) Collins and the two Ark-Tos principals (Chris Grauel and John Weathersby). Does each have other employees?",
        blocks: [
          "Guardian Posse is led by James (Kojie) Collins, CEO and Founder. Its principals are James (Kojie) Collins, Travis A. Taylor, Christopher Stephens, Greg Hyatt, and Jeremy Millen. Their roles: Collins \u2014 CEO & Founder; Taylor \u2014 CIO & CISO; Stephens \u2014 Co-Owner / CTO (he is also a Senior IT Analyst at the U.S. Department of Veterans Affairs); Hyatt \u2014 COO; Millen \u2014 client-facing partner. Each one has a profile on our team page.",
          "Ark-Tos has two principals: Chris Grauel (Founder & CEO) and John Weathersby, as the questionnaire understood. Weathersby currently works for the federal government (FEMA). He does not have a public company profile yet; his full background will be sent directly.",
          "Our lawyers will confirm the final owner list, the head count, and any other employees at each company.",
        ],
      },
      {
        n: 3,
        q: "For each individual, describe their relationship to the relevant entity (owner, officer, employee, or contractor).",
        blocks: [
          "Job titles today: Collins \u2014 CEO & Founder, Guardian Posse; Taylor \u2014 CIO & CISO, Guardian Posse; Stephens \u2014 Co-Owner / CTO, Guardian Posse; Hyatt \u2014 COO, Guardian Posse; Millen \u2014 client-facing partner, Guardian Posse; Grauel \u2014 Founder & CEO, Ark-Tos.",
          "John Weathersby is a partner of Ark-Tos. His exact title and legal relationship to the company will be sent directly and confirmed by our lawyers.",
          "The formal legal label for each person (owner, officer, W-2 employee, or contractor) and each person's ownership share will be confirmed by our lawyers.",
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
          "Each group plans to join through its company \u2014 Guardian Posse and Ark-Tos \u2014 not as individuals. To do this, we will set up one brand-new company (an S-Corp or a C-Corp, whichever our lawyers advise) and list every participating person in it. Both Guardian Posse and Ark-Tos keep their own names and brands.",
          "Our lawyers will confirm the final setup and any agreements for each person.",
        ],
      },
      {
        n: 5,
        q: "If through an entity: identify the entity, its form and jurisdiction (including C-Corp or S-Corp election) and its ownership.",
        blocks: [
          "Today, Guardian Posse and Ark-Tos are each set up as an LLC that is taxed as an S-Corp, and each keeps its own brand. To join Energration, we will form one new company (an S-Corp or a C-Corp, to be decided with our lawyers) and list every participating person in it.",
          "One naming note: the questionnaire says \u201cGuardian Posse Inc.\u201d Our company is currently an LLC (\u201cGuardian Posse, LLC\u201d). The exact legal name should be matched up before signing.",
          "Our lawyers will confirm the new company's type and tax election, the state where each company is registered, and who owns what share.",
        ],
      },
      {
        n: 6,
        q: "In return for the equity under discussion, what specifically is each group bringing to Energration (assets, contracts, capabilities, IP, services)?",
        blocks: [
          "Guardian Posse brings its checking-and-compliance technology: VeriGate edge checking plus Trust Score, Verified Legal AI, Talent Scout matching, and the AtomBeam \u00d7 Energration grid-compaction work. It also brings a 13-invention patent portfolio (see Q11), strong software and Department of Defense delivery experience (Collins spent 13 years at Lockheed Martin RMS), and enterprise cybersecurity leadership (Taylor: RMF / ATO / eMASS / COMSEC).",
          "More from the Guardian Posse team: Christopher Stephens \u2014 server and systems design with offline / local AI model training, plus IT service and configuration management (ITIL); and Greg Hyatt \u2014 web and app development, hosting, and SEO / AEO work.",
          "Cybersecurity services. We will offer cybersecurity as a service line, run together by Guardian Posse Cybersecurity (gpcybersecurity.com) and Ark-Tos. This covers penetration testing and red-team work, digital forensics and incident response, security compliance (RMF / ATO, NIST 800-171, CMMC), threat intelligence, and secure communications (COMSEC). Chris Grauel is a court-qualified cybersecurity expert; Travis Taylor leads enterprise security and accreditation.",
          "Guardian Posse also brings SDVOSB status and cleared veterans \u2014 team members hold TS/SCI and Secret clearances \u2014 to meet the security level the work needs.",
          "All of these will be brought into the new company, with every person listed \u2014 including Jeremy Millen, a client-facing partner with 20+ years in hardware, maintenance, 3D printing / fabrication, and schematic design (self-reported).",
          "Ark-Tos brings AI workflow automation (Claude-based, multi-model), real paid commercial AI delivery (a signed industrial AI quoting system built at about a quarter of a competitor's price), offensive security and forensics, a TRL-7 tactical mesh communications prototype (mesh radios + ATAK + drones), a filed U.S. provisional patent for an advanced plasma energy device (sole inventor Grauel), and Veteran-Owned Small Business government-contracting positioning (NAICS 541512, SBIR/STTR).",
          "One money note: if any of our software is counted as an asset toward the equity, the principals want it valued on its own first. Capabilities and services are separate from a software value.",
          "Our lawyers will write the exact list of what is contributed, assigned, or licensed (versus kept).",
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
          "Collins (self-reported): worked at Lockheed Martin RMS from 2008 to 2021 (finished), and is now a Sim Tech at Nova Technologies (2024\u2013present). So he is not shown as a current Lockheed employee. To be confirmed for each person.",
          "Christopher Stephens is a current Senior IT Analyst at the U.S. Department of Veterans Affairs \u2014 a current federal employee \u2014 alongside his Guardian Posse role.",
          "John Weathersby (Ark-Tos) currently works for the federal government (FEMA). His role here must follow the rules for current federal employees.",
          "Each person's current employer status \u2014 and, for the federal employees (Stephens, Weathersby), any conflict-of-interest, outside-work, or invention rules \u2014 will be confirmed one by one by the principals and our lawyers.",
        ],
      },
      {
        n: 8,
        q: "Any non-competition, non-solicitation, exclusivity, or similar obligations that would limit what they can do for Energration?",
        blocks: [
          "Whether anyone has a non-compete, non-solicit, or exclusivity agreement is a private contract matter. Each person and our lawyers will check this. For the federal employees (Weathersby at FEMA, Stephens at the VA), any outside-work or ethics-rule limits will be checked with our lawyers and the agency ethics officials.",
        ],
      },
      {
        n: 9,
        q: "Any obligations to assign inventions/IP to a current employer, or other restrictions on IP they can bring or develop?",
        blocks: [
          "No. To the principals' knowledge, no participant has an agreement that forces them to assign their inventions or IP to a current or past employer, and nothing stops them from bringing or developing the IP described here.",
          "Two participants are current federal employees \u2014 Christopher Stephens (VA) and John Weathersby (FEMA). The principals do not believe their Guardian Posse or Ark-Tos work falls under their federal jobs, but our lawyers will still confirm whether the government holds any rights in inventions made as part of that federal work.",
        ],
      },
      {
        n: 10,
        q: "Security-clearance or organizational-conflict-of-interest (OCI) considerations bearing on participation?",
        blocks: [
          "Travis Taylor holds an active Top Secret clearance and is eligible for SCI. The team is made up of military veterans.",
          "The group includes members with TS/SCI and Secret clearances.",
          "Two principals are current federal employees \u2014 Christopher Stephens (VA) and John Weathersby (FEMA) \u2014 which is itself something to screen for conflicts (see Q7).",
          "A formal conflict-of-interest review and a clearance check for each person (sponsor, level, status, dates), including the federal-employee screen for Stephens and Weathersby, will be done by our lawyers and the proper security officers.",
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
          "Guardian Posse patents \u2014 inventor James Michael Collins, owner Guardian Posse, LLC. Ten inventions (#01\u2013#10) were filed as U.S. provisional applications on June 22, 2026 (the USPTO receipts and application numbers are not in hand yet). Three more (#11\u2013#13) are being prepared. The principals are re-filing the set as full (non-provisional) applications themselves, claiming the earlier filing date only where a provisional was actually filed and within 12 months.",
          "PORTFOLIO_LIST",
          "Ark-Tos \u2014 one filed U.S. provisional patent for an advanced plasma energy device; sole inventor Chris Grauel.",
          "Software we own \u2014 the platforms shown on the Guardian Posse hub at guardianposse.com. By name, the Guardian Posse network includes: Kojie Tools (free engineering calculators), Guardian QS (MARSSIM final-status-survey platform), Kojie Talent Scout (AI recruiting and sourcing), AutoSpec (automation-engineering calculators), GP Nuclear Cybersecurity (gpcybersecurity.com), Verified Legal AI (citation-verified legal reasoning), GPWriter (AI writing assistant), Discover New Leads (CRM and lead generation), Velocity Capital Growth (stock and crypto trading), Prism PM (project management), and sovereign144 (the verification math engine behind the verified-AI products) \u2014 plus the shared VeriGate edge-verification, API, enclave, and audit parts that power them.",
          "Two cards on the hub are not Guardian Posse-owned software: Ark-Tos Cybersecurity (ark-tos.com) is our partner (its contributions are listed separately), and in the AtomBeam \u00d7 Energration grid work the data-compaction technology belongs to AtomBeam and is delivered with Energration \u2014 the grid-integration work is ours.",
          "A note on wording: these are provisional or in-preparation filings. We say \u201cpatent application filed June 22, 2026\u201d \u2014 not \u201cPatent Pending\u201d \u2014 because the USPTO receipts have not come back yet. We will say \u201cPatent Pending\u201d only after the receipts confirm it.",
          "Registered trademarks and copyrights (none are published as registered yet), the trade-secret list, and how each item is contributed / assigned / licensed will be prepared by our lawyers.",
        ],
      },
      {
        n: 12,
        q: "Current owner of record of each IP item; any joint ownership, licenses, liens, assignments, or encumbrances.",
        blocks: [
          "The owner of record for the 13-invention portfolio is Guardian Posse, LLC (inventor: James Michael Collins). Chris Grauel is the sole inventor of the Ark-Tos plasma provisional.",
          "The owner of record for the Ark-Tos plasma provisional (the inventor is not always the owner) will be confirmed by our lawyers.",
          "Any shared ownership, loans against the IP, liens, past assignments, or other claims will be confirmed by our lawyers through a title review.",
        ],
      },
      {
        n: 13,
        q: "For any government-funded inventions, software, databases or data sets, identify the programs and associated government rights.",
        blocks: [
          "Our inventions are presented as built on our own; nothing in our material shows government funding.",
          "Our lawyers will confirm that no invention, software, or dataset triggers special government rights (and name the program if any does).",
        ],
      },
      {
        n: 14,
        q: "Evidence of ownership for all IP (e.g., employee/consultant IP-assignment agreements); provide them or a template.",
        blocks: [
          "Signed IP-assignment and work-for-hire agreements with employees and consultants, plus any templates, are legal records our lawyers will gather and provide.",
        ],
      },
      {
        n: 15,
        q: "Any disputes in relation to the IP described above?",
        blocks: [
          "Whether there are any IP disputes is a legal fact our lawyers will confirm. Nothing in our published material shows a dispute; formal confirmation is coming.",
        ],
      },
      {
        n: 16,
        q: "For proprietary software: have scans been performed; list OSS and third-party modules embedded/linked and their licenses.",
        blocks: [
          "The platform runs automatic code scanning (SAST), a dependency security audit (with a tracked list of known issues), and dataflow / secret scanning. It blocks all outside network calls by default and uses a no-network checking enclave.",
          "A full open-source software list (every module and its license) will be put together for our lawyers. Note: the current list is at the source-code level, not the final image level.",
        ],
      },
      {
        n: 17,
        q: "For proprietary databases/data sets: type of data (real or synthetic), source, owner(s), and the basis for any third-party/public-domain data.",
        blocks: [
          "Our demos use made-up (synthetic) sample data where it is labeled. Talent Scout and Verified Legal AI handle real user content under owner-only access (for example, resumes are stored as extracted text plus parsed fields, visible only to the owner).",
          "A per-dataset list (real vs. synthetic, source, owner, and the basis for any third-party or public data) will be provided by the principals.",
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
          "Agentic AI and ontology work (Eudorus-class): AI agents that work across different AI models by sharing portable knowledge \u201cspores\u201d (RDF / Turtle), plus an ontology framework for modeling architecture in many formats (Energration CTO Lou Springer; Myrmex Phalanx models supporting Mission Genesis work for NNSA / DOE).",
          "Compaction: the AtomBeam \u00d7 Energration grid-compaction work. Drones and tactical systems: Ark-Tos mesh radios, ATAK, and drone reconnaissance. Cybersecurity and verification: Guardian Posse's VeriGate, Verified Legal AI, audit, and compliance tools \u2014 plus the cybersecurity services run with Ark-Tos and Guardian Posse Cybersecurity (gpcybersecurity.com).",
          "The exact roadmap, deliverables, and who owns new IP will be set in the venture's development and IP agreements.",
        ],
      },
      {
        n: 19,
        q: "Do the individuals have the right to assign these existing and future inventions to Energration, free of third-party restrictions?",
        blocks: [
          "Whether each person can assign existing and future inventions free of any other restriction is a legal question tied to their agreements. Our lawyers will confirm it.",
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
          "Background: the platform uses open-source modules (each under its own license \u2014 see the list in Q16) and frontier AI model APIs (such as Claude, GPT, and Gemini) under each vendor's terms.",
          "A full list of current third-party licenses, plus any third-party IP we still need to license, will be put together by our lawyers.",
        ],
      },
      {
        n: 21,
        q: "For third-party databases/data sets: type (real or synthetic), source, owner(s), and the agreements/bases for allowed uses.",
        blocks: [
          "See Q17. A per-dataset list of third-party data (sources, owners, and the basis for use) will be provided by the principals.",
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
          "Protections built into the platform: a no-network checking enclave; a default-deny block on outside network calls; a tamper-evident, hash-chained audit log (with an optional keyed-HMAC integrity layer, off until a key is set); and owner-only access to user content.",
          "Our company's IT vendor and hosting agreements and the wider office IT setup will be described by the principals.",
        ],
      },
      {
        n: 23,
        q: "Has penetration testing or security audits been performed on the IT systems used by each?",
        blocks: [
          "The platform runs automatic code scanning, dependency security audits, and dataflow / secret scanning. Ark-Tos runs a founder-led penetration-testing and forensics practice (Grauel is a court-qualified cybersecurity expert), and Taylor has run penetration-testing programs in past roles. Through Guardian Posse Cybersecurity (gpcybersecurity.com) and Ark-Tos, this is also a service we offer to clients.",
          "A formal outside penetration test of the company's production IT is not published yet; its status and any reports will be confirmed by the principals.",
        ],
      },
      {
        n: 24,
        q: "Were any material deficiencies identified in security testing, and what remediation was performed?",
        blocks: [
          "Honest status from our published material: the dependency security gate keeps a tracked list of known issues (work to do, not a safety claim); FIPS-140 crypto-module validation is not in place; and our CMMC / NIST 800-171 level is self-assessed at Level 2 (Level 3 for the SI control family), with no third-party (C3PAO) assessment done yet.",
          "A combined list of findings and fixes for any formal audits will be provided by the principals and our lawyers.",
        ],
      },
      {
        n: 25,
        q: "Any actual or suspected data breach, ransomware, or security incidents (including at third parties affecting the group)?",
        blocks: [
          "Whether there has been any data breach, ransomware, or security incident is a factual record the principals and our lawyers will confirm. Nothing in our published material shows one; formal confirmation is coming.",
        ],
      },
    ],
  },
  {
    header: "Valuation & structure",
    questions: [
      {
        n: 26,
        q: "Each group's view on the value of the business (assets, rights, and IP — in particular the patents) it would bring.",
        blocks: [
          "What gives our contribution value: the 13-invention patent portfolio and the Ark-Tos plasma provisional; the working checking / compliance platform; the cybersecurity services run with Ark-Tos and Guardian Posse Cybersecurity (gpcybersecurity.com); Veteran-Owned Small Business (NAICS 541512) government-contracting positioning; and the AI / ontology, compaction, and drone capabilities above.",
          "Also adding value (stated by the principals): SDVOSB status and cleared veterans (TS/SCI and Secret).",
          "A dollar value is a decision for the principals and our lawyers / advisors; we are not stating one here.",
        ],
      },
      {
        n: 27,
        q: "How is the existing business of each defined for separate revenue/P&L tracking post-acquisition, with reversion if a de-SPAC does not close by end of 2027?",
        blocks: [
          "How each existing business is defined for separate profit-and-loss tracking, and how it reverts if a de-SPAC does not close by the end of 2027, are deal terms our lawyers and financial advisors will set.",
        ],
      },
      {
        n: 28,
        q: "How was respective valuation determined to arrive at an aggregate 15% equity stake on a pro forma basis?",
        blocks: [
          "The valuation method and the pro-forma 15% equity split are financial decisions the principals and financial advisors will provide. We are not stating them here.",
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

// ---------------- masthead ----------------
doc.font("Helvetica-Bold").fontSize(8).fillColor(GREEN)
  .text("GUARDIAN POSSE \u00b7 ARK-TOS \u2014 RESPONSE TO ENERGRATION", L, doc.y);
doc.moveDown(0.5);
doc.font("Helvetica-Bold").fontSize(26).fillColor(INK)
  .text("Partnership Due-Diligence Response", { lineGap: 1 });
doc.moveDown(0.3);
doc.font("Helvetica").fontSize(10.5).fillColor(SUB)
  .text(
    "Plain-language answers to the partnership questions. The technology and intellectual-property answers are based on our published work (Ark-Tos.com / GuardianPosse.com). Legal, financial, ownership, and personal items are marked for our lawyers and the principals to finish \u2014 we do not guess at those here.",
    { width: W * 0.96, lineGap: 1.5 },
  );
doc.moveDown(0.9);

const metaY = doc.y;
const cols = [
  ["DOCUMENT NO.", "GP-ARK-DD-001"],
  ["REVISION", "Draft B"],
  ["DATE", "2026-06-30"],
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

const noteY = doc.y;
const noteText =
  "How to read this. The answers about our technology and intellectual property are based on what we have already built and published. " +
  "Some items \u2014 final company setup, ownership shares, clearances, employment rules, and dollar values \u2014 are left for our lawyers and the principals to confirm. " +
  "Where you see \u201cour lawyers will confirm,\u201d that means the answer is a legal, financial, ownership, or personal fact we will pin down exactly rather than guess. " +
  "These answers may be updated as the legal and business records are finalized.";
doc.font("Helvetica").fontSize(8.5).fillColor(SUB);
const noteH = doc.heightOfString(noteText, { width: W - 24, lineGap: 1.5 }) + 16;
doc.save().roundedRect(L, noteY, W, noteH, 4).fillAndStroke("#f8fafc", LINE).restore();
doc.save().rect(L, noteY, 3, noteH).fill(GREEN).restore();
doc.fillColor(SUB).text(noteText, L + 14, noteY + 8, { width: W - 24, lineGap: 1.5 });
doc.y = noteY + noteH;
doc.moveDown(0.8);

// ---------------- sections ----------------
function renderPortfolio() {
  ensure(40);
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT)
    .text("GUARDIAN POSSE PORTFOLIO (inventor: James Michael Collins \u00b7 owner: Guardian Posse, LLC)", L, doc.y, { width: W });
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

    item.blocks.forEach((text) => {
      if (text === "PORTFOLIO_LIST") { renderPortfolio(); return; }
      doc.font("Helvetica").fontSize(9);
      const blockH = doc.heightOfString(text, { width: W, lineGap: 1.6 }) + 6;
      ensure(blockH);
      doc.fillColor(SUB).text(text, L, doc.y, { width: W, lineGap: 1.6 });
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
  "The technology and intellectual-property answers above describe work shown in Guardian Posse and Ark-Tos published material as of the date on this document. The items left for our lawyers and the principals are kept open on purpose because they are legal, financial, ownership, or personal facts \u2014 we flag them so they can be answered exactly instead of guessed. We are happy to sit down with counsel and finish every open item.",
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
    .text("Guardian Posse \u00d7 Ark-Tos \u00b7 Partnership Due-Diligence Response \u00b7 GP-ARK-DD-001 \u00b7 Draft B", L, fy + 6, { width: W * 0.78, lineBreak: false });
  doc.font("Helvetica").fontSize(7.5).fillColor(FAINT)
    .text(`Page ${i + 1} of ${range.count}`, R - 120, fy + 6, { width: 120, align: "right", lineBreak: false });
  doc.page.margins.bottom = savedBottom;
}

doc.end();
await new Promise((res) => stream.on("finish", res));
console.log("WROTE " + OUT);
