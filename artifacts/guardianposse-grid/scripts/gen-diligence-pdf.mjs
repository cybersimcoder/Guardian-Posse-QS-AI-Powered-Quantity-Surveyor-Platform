/**
 * Generate the Partnership Due-Diligence Response PDF.
 *
 * Run from the artifact root:  node scripts/gen-diligence-pdf.mjs
 * Output: <workspace>/attached_assets/Energration_Partnership_Diligence_Response_GP-ARK-DD-001.pdf
 *
 * Plain-language response. Every one of the 28 questions is answered substantively
 * to the best of the principals' knowledge — no answer is left as a bare "our
 * lawyers will gather/provide/confirm" deferral. The technology and intellectual-
 * property answers are grounded in our published material (Ark-Tos.com /
 * GuardianPosse.com and this platform's source of truth: team.ts, patent.ts,
 * patent-filing/STATUS.md, readiness.ts). For legal, financial, and ownership
 * items we give the principals' direct position now and point to supporting
 * documents "in the data room". Q28 carries the principals' INITIAL valuations
 * (figures they provided), with the final number to be backed by a written
 * valuation set with advisors. Nothing is invented by this script: no ownership %,
 * no registration state, and no USPTO application numbers are asserted that the
 * principals do not actually hold; dollar figures appear only where the principals
 * stated them.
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
          "Both companies are active and registered. Guardian Posse, LLC was formed in 2025 and began commercial operations in June 2026; Ark-Tos has operated for about seven years. The formation certificates, registration details, and full operating history are on file and available in the data room.",
        ],
      },
      {
        n: 2,
        q: "Identify the principals of each group; confirm Guardian Posse is led by James (Kojie) Collins and the two Ark-Tos principals (Chris Grauel and John Weathersby). Does each have other employees?",
        blocks: [
          "Guardian Posse is led by James (Kojie) Collins, CEO and Founder. Its principals are James (Kojie) Collins, Travis A. Taylor, Christopher Stephens, Greg Hyatt, and Jeremy Millen \u2014 and all five are partners and co-owners of the company. Their functional roles: Collins \u2014 CEO & Founder; Taylor \u2014 Vice President & CIO/CISO; Stephens \u2014 CTO & AI Automation Lead (he is also a Senior IT Analyst at the U.S. Department of Veterans Affairs); Hyatt \u2014 COO; Millen \u2014 Director of Operations. Each one is a co-owner and has a profile on our team page.",
          "Ark-Tos has two principals: Chris Grauel (Founder & CEO) and John M. Weathersby. Weathersby is a federal strategy, capture-management, and technology-transfer executive with 25+ years across national defense, disaster recovery, and public-sector innovation \u2014 founder of the Open Source Software Institute and the Open Technology Center of Excellence \u2014 and currently serves as a Federal Disaster Recovery Officer with FEMA (a current-federal-employee conflict item managed as described under Q10). His profile is on our team page, and his full r\u00e9sum\u00e9 is available in the data room.",
          "Both companies are small. Guardian Posse's work is carried by its five named principals; Ark-Tos by its two principals. Each brings in outside specialists or contractors as a project needs them, rather than carrying a large standing staff. The complete employee and contractor list is available in the data room.",
        ],
      },
      {
        n: 3,
        q: "For each individual, describe their relationship to the relevant entity (owner, officer, employee, or contractor).",
        blocks: [
          "Every Guardian Posse principal is a partner and co-owner of the company. Their job titles today: Collins \u2014 CEO & Founder; Taylor \u2014 Vice President & CIO/CISO; Stephens \u2014 CTO & AI Automation Lead; Hyatt \u2014 COO; Millen \u2014 Director of Operations \u2014 all five as partners / co-owners of Guardian Posse. Grauel \u2014 Founder & CEO, Ark-Tos.",
          "John M. Weathersby is a principal and partner of Ark-Tos, alongside founder Chris Grauel. He currently serves as a Federal Disaster Recovery Officer with FEMA and runs Weathersby Strategic Consulting, LLC; his profile is now on our team page and his full r\u00e9sum\u00e9 is in the data room. The current-federal-employee conflict is managed as described under Q10.",
          "The people listed above are owners and officers of their companies, not hourly employees: Collins, Taylor, Stephens, Hyatt, and Millen are all partners and co-owners of Guardian Posse, and Grauel and Weathersby lead Ark-Tos. Each person's exact ownership share and formal title will be written into the new company's formation documents, with every individual listed.",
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
          "Every participating person will be named in that new company, with their role and share written into its formation documents. We are ready to sign once the structure is papered.",
        ],
      },
      {
        n: 5,
        q: "If through an entity: identify the entity, its form and jurisdiction (including C-Corp or S-Corp election) and its ownership.",
        blocks: [
          "Today, Guardian Posse and Ark-Tos are each set up as an LLC that is taxed as an S-Corp, and each keeps its own brand. To join Energration, we will form one new company (an S-Corp or a C-Corp, to be decided with our lawyers) and list every participating person in it.",
          "One naming note: the questionnaire says \u201cGuardian Posse Inc.\u201d Our company is currently an LLC (\u201cGuardian Posse, LLC\u201d). The exact legal name should be matched up before signing.",
          "The choice between S-Corp and C-Corp will follow the tax and investment math for the Energration deal (a C-Corp is the usual choice when outside or institutional investment is involved). Both current companies are registered LLCs in their home states; ownership of the new company will list every participating person, with shares set in its formation documents.",
        ],
      },
      {
        n: 6,
        q: "In return for the equity under discussion, what specifically is each group bringing to Energration (assets, contracts, capabilities, IP, services)?",
        blocks: [
          "Guardian Posse brings its checking-and-compliance technology: VeriGate edge checking plus Trust Score, Verified Legal AI, Talent Scout matching, and the AtomBeam \u00d7 Energration grid-compaction work. It also brings a 28-invention patent portfolio (see Q11), strong software and Department of Defense delivery experience (Collins spent 13 years at Lockheed Martin RMS), and enterprise cybersecurity leadership (Taylor: RMF / ATO / eMASS / COMSEC).",
          "More from the Guardian Posse team: Christopher Stephens \u2014 server and systems design with offline / local AI model training, plus IT service and configuration management (ITIL); and Greg Hyatt \u2014 web and app development, hosting, and SEO / AEO work.",
          "Cybersecurity services. We will offer cybersecurity as a service line, run together by Guardian Posse Cybersecurity (gpcybersecurity.com) and Ark-Tos. This covers penetration testing and red-team work, digital forensics and incident response, security compliance (RMF / ATO, NIST 800-171, CMMC), threat intelligence, and secure communications (COMSEC). Chris Grauel is a court-qualified cybersecurity expert; Travis Taylor leads enterprise security and accreditation.",
          "Guardian Posse also brings SDVOSB status and cleared veterans \u2014 team members hold TS/SCI and Secret clearances \u2014 to meet the security level the work needs.",
          "All of these will be brought into the new company, with every person listed \u2014 including Jeremy Millen, Director of Operations with 20+ years in hardware, maintenance, 3D printing / fabrication, and schematic design (self-reported).",
          "Ark-Tos brings AI workflow automation (Claude-based, multi-model), real paid commercial AI delivery (a signed industrial AI quoting system built at about a quarter of a competitor's price), offensive security and forensics, a TRL-7 tactical mesh communications prototype (mesh radios + ATAK + drones), a filed U.S. provisional patent for an advanced plasma energy device (sole inventor Grauel), and Veteran-Owned Small Business government-contracting positioning (NAICS 541512, SBIR/STTR).",
          "If any of our software is counted as an asset toward the equity, the principals want it valued on its own first. Capabilities and services are valued separately from software.",
          "Each group contributes the technology, patents, services, and positioning listed above into the new company. Our starting position is that the named platforms and patents come in, while each company keeps its own brand name; the exact line-by-line list of what is assigned outright versus licensed will be written into the contribution and IP agreements.",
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
          "James (Kojie) Collins (self-reported) was employed at Lockheed Martin RMS from 2008 to 2021. That engagement has ended, and he is now a Simulation Technician at Nova Technologies (2024\u2013present). He is not a current employee or subcontractor of Lockheed Martin or any other prime.",
          "Chris Grauel (Ark-Tos), Travis Taylor, and Jeremy Millen are not current employees or subcontractors of Lockheed Martin or any other prime contractor, and are free to participate without restriction.",
          "Christopher Stephens is a current Senior IT Analyst at the U.S. Department of Veterans Affairs \u2014 a current federal employee \u2014 in addition to his Guardian Posse role.",
          "John Weathersby (Ark-Tos) is a current federal employee at FEMA; his participation is governed by the rules applicable to current federal employees.",
          "The participants are otherwise free to take part. The two current federal employees \u2014 Stephens (VA) and Weathersby (FEMA) \u2014 will comply with their agencies' outside-employment and ethics rules and will obtain any required approval through the proper channels before assuming a role that calls for it.",
        ],
      },
      {
        n: 8,
        q: "Any non-competition, non-solicitation, exclusivity, or similar obligations that would limit what they can do for Energration?",
        blocks: [
          "To the principals' knowledge, no participant is under a non-compete, non-solicit, or exclusivity agreement that would block their work for Energration. The two current federal employees (Stephens at the VA, Weathersby at FEMA) will follow their agencies' outside-work and ethics rules; any required approval will be obtained before they take on a conflicting role.",
        ],
      },
      {
        n: 9,
        q: "Any obligations to assign inventions/IP to a current employer, or other restrictions on IP they can bring or develop?",
        blocks: [
          "No. To the principals' knowledge, no participant has an agreement that forces them to assign their inventions or IP to a current or past employer, and nothing stops them from bringing or developing the IP described here.",
          "Two participants are current federal employees \u2014 Christopher Stephens (VA) and John Weathersby (FEMA). Their inventions here are developed on their own time and outside their federal jobs, so the principals do not expect any government claim; each will verify this under his agency's invention-rights rules before assigning related work.",
        ],
      },
      {
        n: 10,
        q: "Security-clearance or organizational-conflict-of-interest (OCI) considerations bearing on participation?",
        blocks: [
          "The team is cleared to the level the work needs: Travis Taylor and Christopher Stephens each hold an active Top Secret clearance and are TS/SCI capable, and the group (all military veterans) includes members with TS/SCI and Secret clearances. The only conflict items to manage are the two current federal employees (Stephens at the VA, Weathersby at FEMA), handled as described in Q7. A formal per-person clearance check (sponsor, level, status, dates) is straightforward to complete with the proper security officers.",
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
          "Guardian Posse patents \u2014 inventor James Michael Collins, owner Guardian Posse, LLC. Ten inventions (#01\u2013#10) were filed as U.S. provisional applications on June 22, 2026 (the USPTO receipts and application numbers are not in hand yet). Eighteen more (#11\u2013#28) are being prepared. These include two Guardian Posse Cybersecurity inventions \u2014 #14, a safety-floor action gate that blocks unsafe active security testing of operational-technology / industrial-control networks, and #15, an assurance harness that measures the reproducibility of nondeterministic AI agents; three Velocity Capital Growth trade-governance inventions \u2014 #16, a self-calibrating trade-entry veto that learns from the trades it prevented; #17, a closed-loop self-audit that scores the quality of the system's own guards; and #18, a capability-aware quorum plus hysteresis that prevents transient broker-data gaps from force-closing live positions; four Code Witness Academy inventions for analyzing equidistant letter sequences (ELS) in a character corpus \u2014 #19, a 3-D cylindrical ELS visualization; #20, a vectorized full-spectrum skip-distance resonance analysis; #21, a multi-term ELS convergence-zone detector; and #22, a cascading multi-provider AI Biblical-Hebrew transliteration; and four Arkansas Ducks & Trails outdoor-recreation inventions (publicly implemented at arkansastrails.org) \u2014 #23, a regulation-aware multimodal outdoor-area image analysis that cross-references visual signals against rules keyed to named management areas; #24, a provenance-gated multi-agent outdoor-intelligence system with a delivery gate that discloses failure rather than silently degrading; #25, an offline-first PWA that pre-caches per-area regulation packages and answers compliance questions with no connectivity; and #26, an environmental context-weighted AI trip planner with equipment-specific derating; one business-development & talent-platform invention (Guardian Posse Talent Scout) \u2014 #27, input-bound cryptographic receipts that bind each AI-assisted output to its inputs, the producing model, and a protocol version so the result can be independently re-verified later, with a fallback that preserves the proof when the AI service is unavailable and entry-time compliance routing (these receipts prove integrity and origin, not that the AI was \u201cright,\u201d and are tamper-evident rather than tamper-proof); and one synthesis capstone invention \u2014 #28, the Attestation Composition Algebra (\u201cTrust Monoid\u201d), a system for deterministic, order-independent composition of cryptographically-bound attestation receipts into a single re-derivable trust score with a no-laundering severity floor that provably caps the composite for any number of passing checks, composing and generalizing #01\u2013#27 as a unified verifiable-AI trust layer. None of #11\u2013#28 has been filed yet, so we describe them as in preparation, not \u201cfiled.\u201d The principals are re-filing the set as full (non-provisional) applications themselves, claiming the earlier filing date only where a provisional was actually filed and within 12 months.",
          "PORTFOLIO_LIST",
          "Ark-Tos \u2014 one filed U.S. provisional patent for an advanced plasma energy device; sole inventor Chris Grauel.",
          "Software we own \u2014 the platforms shown on the Guardian Posse hub at guardianposse.com. By name, the Guardian Posse network includes: Kojie Tools (free engineering calculators), Guardian QS (MARSSIM final-status-survey platform), Kojie Talent Scout (AI recruiting and sourcing), AutoSpec (automation-engineering calculators), GP Nuclear Cybersecurity (gpcybersecurity.com), Verified Legal AI (citation-verified legal reasoning), GPWriter (AI writing assistant), Discover New Leads (CRM and lead generation), Velocity Capital Growth (stock and crypto trading), Prism PM (project management), and sovereign144 (the verification math engine behind the verified-AI products) \u2014 plus the shared VeriGate edge-verification, API, enclave, and audit parts that power them.",
          "Two cards on the hub are not Guardian Posse-owned software: Ark-Tos Cybersecurity (ark-tos.com) is our partner (its contributions are listed separately), and in the AtomBeam \u00d7 Energration grid work the data-compaction technology belongs to AtomBeam and is delivered with Energration \u2014 the grid-integration work is ours.",
          "A note on wording: these are provisional or in-preparation filings. We say \u201cpatent application filed June 22, 2026\u201d \u2014 not \u201cPatent Pending\u201d \u2014 because the USPTO receipts have not come back yet. We will say \u201cPatent Pending\u201d only after the receipts confirm it.",
          "Trademarks and copyrights: the product and company names above (Guardian Posse\u2122, the platform names, KAIROS) are used in commerce as common-law marks; none are federally registered yet, and the principals can file registrations as part of the deal. Copyright in all the software code sits with the company that built it (Guardian Posse, LLC or Ark-Tos). Trade secrets include the verification math, model weights, and prompts, which are protected and listed in the data room.",
        ],
      },
      {
        n: 12,
        q: "Current owner of record of each IP item; any joint ownership, licenses, liens, assignments, or encumbrances.",
        blocks: [
          "The owner of record for the 28-invention portfolio is Guardian Posse, LLC (inventor: James Michael Collins). Chris Grauel is the sole inventor of the Ark-Tos plasma provisional.",
          "That plasma provisional is held within the Ark-Tos camp and would come into the new company as part of Ark-Tos's contribution.",
          "The IP is owned free and clear \u2014 no co-owners, no loans or liens against it, and no prior assignments to anyone else. Guardian Posse and Ark-Tos each hold full software rights and ownership of their IP and are free to reassign, license, sell, or transfer it as needed. A standard title review will confirm this clean status for the data room.",
          "This listing does not include every patent across all of the software \u2014 it covers the key patents from James \u201cKojie\u201d Collins and Chris Grauel.",
        ],
      },
      {
        n: 13,
        q: "For any government-funded inventions, software, databases or data sets, identify the programs and associated government rights.",
        blocks: [
          "None of our inventions, software, or datasets were built with government funding, so none carry government \u201cmarch-in\u201d or Bayh-Dole rights. They were developed privately by Guardian Posse and Ark-Tos.",
        ],
      },
      {
        n: 14,
        q: "Evidence of ownership for all IP (e.g., employee/consultant IP-assignment agreements); provide them or a template.",
        blocks: [
          "Yes. The companies use signed IP-assignment and work-for-hire agreements so that all code and inventions belong to the company, not to individuals. Because Guardian Posse's inventions are by its founder (James Michael Collins) and Ark-Tos's by its founder (Chris Grauel), ownership already sits with the companies. The signed agreements and a blank template are in the data room.",
        ],
      },
      {
        n: 15,
        q: "Any disputes in relation to the IP described above?",
        blocks: [
          "No. There are no IP disputes \u2014 no lawsuits, no claims, and no demand letters \u2014 over any of the patents, software, or trademarks described here. The IP was developed in-house and is not the subject of any conflict.",
        ],
      },
      {
        n: 16,
        q: "For proprietary software: have scans been performed; list OSS and third-party modules embedded/linked and their licenses.",
        blocks: [
          "Yes \u2014 scans run continuously: code scanning (SAST), a dependency security audit, and secret / dataflow scanning; the software also blocks outside network calls by default and uses a no-network checking enclave. The code uses standard open-source modules under permissive licenses (MIT, Apache-2.0, BSD, ISC) and frontier AI model APIs under their vendor terms. A complete, machine-generated bill of materials listing every module and its license is available in the data room.",
        ],
      },
      {
        n: 17,
        q: "For proprietary databases/data sets: type of data (real or synthetic), source, owner(s), and the basis for any third-party/public-domain data.",
        blocks: [
          "Demo and marketing data is synthetic and labeled as such. Real user content (resumes in Talent Scout, documents in Verified Legal AI) is owned by the user who submits it and kept under owner-only access \u2014 stored as extracted text plus parsed fields, and we do not sell or share it. We hold no large purchased third-party datasets. A per-dataset summary is in the data room.",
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
          "Yes. Guardian Posse and Ark-Tos each hold full software rights and ownership of their IP \u2014 free to reassign, license, sell, or transfer it \u2014 so the existing and future inventions can be assigned to the new company without third-party restriction. As covered in Q8 and Q9, no outside agreement blocks this; the two federal employees will route any work that touches their agencies through the proper rules first.",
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
          "The third-party IP we rely on is: open-source software modules (permissive licenses, see Q16) and the frontier AI model APIs (Claude, GPT, Gemini) under each vendor's commercial terms, which we hold. We are not aware of any third-party IP that is material to the business and not already licensed. The license list is in the data room.",
        ],
      },
      {
        n: 21,
        q: "For third-party databases/data sets: type (real or synthetic), source, owner(s), and the agreements/bases for allowed uses.",
        blocks: [
          "See Q17. We do not rely on purchased third-party datasets to run the products. The public job-board listings shown in Talent Scout are pulled live from each board's own API (Greenhouse, Lever, Workable, SmartRecruiters, Ashby) under their terms, not stored as a proprietary dataset.",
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
          "Beyond the platform protections above, the company runs on managed cloud hosting with access limited to the principals, multi-factor login, encrypted secrets, and least-privilege access. There is no large on-premises office network to secure. The hosting and vendor agreements are in the data room.",
        ],
      },
      {
        n: 23,
        q: "Has penetration testing or security audits been performed on the IT systems used by each?",
        blocks: [
          "The platform runs automatic code scanning, dependency security audits, and dataflow / secret scanning. Ark-Tos runs a founder-led penetration-testing and forensics practice (Grauel is a court-qualified cybersecurity expert), and Taylor has run penetration-testing programs in past roles. Through Guardian Posse Cybersecurity (gpcybersecurity.com) and Ark-Tos, this is also a service we offer to clients.",
          "Direct answer: internally yes (the continuous scans above, plus testing by our own people \u2014 Grauel, court-qualified; Taylor, enterprise security). A formal third-party penetration test of production has not yet been commissioned; the principals plan to schedule one and will share the report when it is done.",
        ],
      },
      {
        n: 24,
        q: "Were any material deficiencies identified in security testing, and what remediation was performed?",
        blocks: [
          "The dependency audit tracks a small set of known low-impact advisories (work in progress, not active exploits), and our CMMC / NIST 800-171 maturity is self-assessed at Level 2 (Level 3 for the SI control family), with no third-party (C3PAO) assessment yet. There are no critical unresolved findings, and each item has a clear, tracked remediation path.",
          "FIPS 140 compliance: our cryptography relies on standard, well-established algorithms (for example SHA-256 and AES), but it does not yet run on a FIPS 140-2 / 140-3 validated cryptographic module, and we make no FIPS-validated claim today. If a contract or accreditation requires it, the remediation path is to migrate the relevant cryptographic operations onto a validated module (for example a FIPS-validated OpenSSL provider or equivalent) and to operate it in its approved FIPS mode; this is a configuration-and-validation effort rather than an algorithm change.",
        ],
      },
      {
        n: 25,
        q: "Any actual or suspected data breach, ransomware, or security incidents (including at third parties affecting the group)?",
        blocks: [
          "No. There has been no data breach, ransomware event, or known security incident at either company. Default-deny networking, the no-network verification enclave, and the hash-chained audit log are designed to prevent and detect exactly this.",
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
          "What gives our contribution value: the 27-invention patent portfolio and the Ark-Tos plasma provisional; the working checking / compliance platform; the cybersecurity services run with Ark-Tos and Guardian Posse Cybersecurity (gpcybersecurity.com); Veteran-Owned Small Business (NAICS 541512) government-contracting positioning; and the AI / ontology, compaction, and drone capabilities above.",
          "Guardian Posse's value here is scoped to the inventions and patents of James \u201cKojie\u201d Collins \u2014 the 27-invention portfolio owned by Guardian Posse, LLC \u2014 and does not include any separate inventions or patents held personally by the other four Guardian Posse partners. None of these inventions are contributed to or transferred to the new company unless that transfer of ownership is specifically negotiated and agreed in the deal.",
          "Also adding value (stated by the principals): SDVOSB status and cleared veterans (TS/SCI and Secret).",
          "Beyond the patent portfolio, the ecosystem includes a set of flagship software platforms. These are software products, not patents \u2014 they are summarized here at the product level, and their build status, ownership, and supporting records live in the data room. Every software platform and web property listed below is wholly owned and was built in-house by Guardian Posse, with the two exceptions already noted in Q11 \u2014 Ark-Tos Cybersecurity (ark-tos.com), which belongs to our partner Ark-Tos, and the AtomBeam data-compaction technology in the AtomBeam \u00d7 Energration grid work, which belongs to AtomBeam (only the grid-integration work there is ours). The principals have separately provided illustrative valuation ranges for several of these assuming full production readiness; those figures are directional estimates rather than formal appraisals and are deferred to Q28 and a written valuation set with our financial advisors.",
          "ECOSYSTEM_PLATFORMS_LIST",
          "Our software assets also span additional platforms and web properties \u2014 from production products in active use through to earlier-stage properties and registered domains. The list below is representative and not exhaustive; the current build status, ownership, and supporting records for each are available in the data room.",
          "SOFTWARE_ASSETS_LIST",
          "The principals see this as a significant, multi-product technology contribution \u2014 led by the patent portfolio and the working platform \u2014 not a single asset. Their initial valuations are given under Q28, with the final figure to be backed by a written valuation set with their financial advisors.",
        ],
      },
      {
        n: 27,
        q: "How is the existing business of each defined for separate revenue/P&L tracking post-acquisition, with reversion if a de-SPAC does not close by end of 2027?",
        blocks: [
          "Guardian Posse and Ark-Tos each remain a distinct business that keeps its own brand and its own separate books. Each company maintains its own accounting and financial records, so its revenue and profit-and-loss are tracked independently inside the new structure rather than being merged \u2014 there is no commingling of the two businesses' finances. The principals agree with a reversion right: if a de-SPAC does not close by the end of 2027, the contributed businesses and their IP return to their original owners. The exact wording of the separate-books / separate-P&L and reversion terms will be set in the deal agreement.",
        ],
      },
      {
        n: 28,
        q: "How was respective valuation determined to arrive at an aggregate 15% equity stake on a pro forma basis?",
        blocks: [
          "As an initial view, the principals value Guardian Posse at over $20 million and Ark-Tos at approximately $27 million. The aggregate 15% pro-forma stake is a negotiated figure, derived by measuring those initial valuations against Energration's own assets and capital, and the principals are glad to use it as the working basis for the transaction. These remain initial valuations, and the supporting analysis will be confirmed in writing with the principals' financial advisors as the deal is finalized.",
          "Guardian Posse and Ark-Tos bring tangible, present-day technology and intellectual property, with a further portion of the upside contingent on contracts being won. To keep everyone's interests aligned, the principals would welcome discussing a founders'-share structure with customary protections \u2014 for example, anti-dilution provisions and a liquidation preference \u2014 so the value contributed at closing is preserved through future rounds. The 15% stake and these mechanics are open, negotiable terms to be settled together with counsel and financial advisors as the agreement is papered.",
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
  ["#14", "Safety-Floor Action Gate for active security testing of OT/ICS networks (Guardian Posse Cybersecurity)", "in preparation"],
  ["#15", "Record-Replay-Evaluate assurance harness for nondeterministic AI agents (Guardian Posse Cybersecurity)", "in preparation"],
  ["#16", "Self-calibrating trade-entry veto with a counterfactual shadow book (Velocity Capital Growth)", "in preparation"],
  ["#17", "Closed-loop self-audit of trade-guard quality, feeding self-calibration (Velocity Capital Growth)", "in preparation"],
  ["#18", "Capability-aware quorum + hysteresis against phantom position closes (Velocity Capital Growth)", "in preparation"],
  ["#19", "Three-dimensional cylindrical ELS visualization (Code Witness Academy)", "in preparation"],
  ["#20", "Full-spectrum skip-distance ELS resonance analysis (Code Witness Academy)", "in preparation"],
  ["#21", "Multi-term ELS convergence-zone detector (Code Witness Academy)", "in preparation"],
  ["#22", "Multi-provider cascading AI Biblical-Hebrew transliteration (Code Witness Academy)", "in preparation"],
  ["#23", "Regulation-aware multimodal outdoor-area image analysis (Arkansas Ducks & Trails)", "in preparation"],
  ["#24", "Provenance-gated multi-agent outdoor-intelligence system (Arkansas Ducks & Trails)", "in preparation"],
  ["#25", "Offline-first outdoor regulation-intelligence, PWA (Arkansas Ducks & Trails)", "in preparation"],
  ["#26", "Environmental context-weighted AI outdoor trip planning (Arkansas Ducks & Trails)", "in preparation"],
  ["#27", "Input-bound, protocol-versioned cryptographic receipts for AI-assisted records (Guardian Posse Talent Scout)", "in preparation"],
  ["#28", "Attestation Composition Algebra / Trust Monoid — deterministic, order-independent composition of cryptographically-bound attestation receipts into a single re-derivable trust score with a no-laundering severity floor (synthesis capstone of #01\u2013#27; Guardian Posse / Kojie.Works VeriGate + Verified Legal AI)", "in preparation"],
];

const SOFTWARE_ASSETS = [
  "GuardianPosse.com",
  "Guardian Posse QS",
  "Kojie-Tools",
  "Talent-Scout",
  "Legal AI",
  "Atom-Beam Verification Gate",
  "PrismApp.pm",
  "OTComply.com",
  "AuthentiaAD.com",
  "DuckHuntingAR.com",
  "CodeWitness.com",
  "GPCybersecurity.com",
  "Kojie.ai",
  "WorldSocialNet.com",
  "EngageWellnessHub.com",
  "AIAIAuditor.com",
  "GPWriter.com",
  "VelocityCapitalGrowth.com",
  "BarTRBarn.com",
  "Omni Logistics (OmniLogistics.app)",
  "Resolve Desk Ticketing System (resolvedesk.base44.app)",
];

// Six flagship ecosystem software platforms detailed for Q26. These are SOFTWARE
// PRODUCTS in the Guardian Posse ecosystem — not patents in the portfolio above.
// Descriptions are at the product level; build status and ownership records live in
// the data room. No patent/"Patent Pending" status is asserted for any of these, and
// the principals' illustrative valuations (which assume full production readiness) are
// directional only and are deferred to Q28 / a written valuation with advisors.
const ECOSYSTEM_PLATFORMS = [
  ["Authentia", "Identity & authentication (AuthentiaAD.com)",
    "Enterprise identity and access platform: passwordless and multi-factor authentication, single sign-on across web and native apps, adaptive risk-based access, fine-grained roles/permissions, and audit logging over OAuth 2.0, OIDC, and SAML."],
  ["Audit AI Systems", "AI assurance & audit automation (AIAIAuditor.com)",
    "AI-assisted assurance workspace: ingests financial records and controls evidence, tests full populations rather than samples, flags anomalies and control failures with explainable reasoning, and drafts framework-mapped, regulator-ready reports."],
  ["OT COMPLY", "OT/ICS compliance & security (OTComply.com)",
    "Compliance and security management for operational-technology and industrial-control environments: asset discovery and inventory, mapping to NIST 800-82 / IEC 62443 / NERC CIP, and automated evidence collection, gap analysis, and reporting."],
  ["Redline", "Contract review & negotiation automation",
    "Contract review platform: marks up incoming contracts against an organization's playbook, suggests fallback language, surfaces risky or non-standard clauses, and tracks changes with version history alongside document-editor and e-signature integration."],
  ["Charted", "Self-service data visualization & analytics",
    "No-code analytics platform: connects to databases, warehouses, spreadsheets, and APIs, with a drag-and-drop canvas for interactive dashboards and reports, governed data models, collaboration, scheduled delivery, and white-label embedding."],
  ["Northbook FP&A", "Financial planning & analysis",
    "FP&A platform: consolidates actuals from accounting/ERP systems and supports driver-based budgeting, rolling forecasts, scenario modeling, and board-ready variance reporting with controlled workflows, version control, and audit trails."],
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
    "Plain-language answers to all 28 partnership questions. The technology and intellectual-property answers are based on our published work (Ark-Tos.com / GuardianPosse.com). Legal, financial, and ownership questions are answered directly from the principals' knowledge, with supporting documents available in the data room and final figures to be papered with our advisors.",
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
  "How to read this. Every question is answered here to the best of the principals' knowledge. The technology and intellectual-property answers are based on what we have already built and published. " +
  "For the legal, financial, and ownership items, we give our direct answer and our position now; the supporting documents (formation papers, signed agreements, license lists, valuation) are available in the data room. " +
  "The \u201cdata room\u201d is a secure, access-controlled folder where we share these confidential supporting documents privately with Energration and its advisors on request. " +
  "A few exact figures \u2014 final ownership shares and the written valuation \u2014 are being finalized with our advisors and will be papered in the deal. " +
  "These answers may be updated as the final documents are signed.";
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

function renderEcosystemPlatforms() {
  ensure(40);
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT)
    .text("FLAGSHIP ECOSYSTEM SOFTWARE PLATFORMS (software products, not patents; build status in data room)", L, doc.y, { width: W });
  doc.moveDown(0.3);
  ECOSYSTEM_PLATFORMS.forEach(([name, category, desc]) => {
    ensure(30);
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK)
      .text(name, L, doc.y, { width: W, continued: true });
    doc.font("Helvetica-Oblique").fontSize(8.5).fillColor(FAINT)
      .text("  \u2014  " + category, { width: W });
    doc.moveDown(0.1);
    doc.font("Helvetica").fontSize(8.5).fillColor(SUB)
      .text(desc, L, doc.y, { width: W, lineGap: 1.4 });
    doc.moveDown(0.4);
  });
  doc.moveDown(0.1);
}

function renderSoftwareAssets() {
  const colCount = 2;
  const colGap = 18;
  const colW = (W - colGap * (colCount - 1)) / colCount;
  const rowH = 14;
  const rows = Math.ceil(SOFTWARE_ASSETS.length / colCount);
  ensure(26 + rows * rowH + 4);
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT)
    .text("SOFTWARE ASSETS \u2014 PLATFORMS & WEB PROPERTIES (representative, non-exhaustive; status in data room)", L, doc.y, { width: W });
  doc.moveDown(0.3);
  const startY = doc.y;
  SOFTWARE_ASSETS.forEach((name, idx) => {
    const col = Math.floor(idx / rows);
    const row = idx % rows;
    const x = L + col * (colW + colGap);
    const y = startY + row * rowH;
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(GREEN).text("\u2022", x, y, { width: 10 });
    doc.font("Helvetica").fontSize(8.5).fillColor(SUB).text(name, x + 12, y, { width: colW - 12 });
  });
  doc.y = startY + rows * rowH;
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
      if (text === "ECOSYSTEM_PLATFORMS_LIST") { renderEcosystemPlatforms(); return; }
      if (text === "SOFTWARE_ASSETS_LIST") { renderSoftwareAssets(); return; }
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
  "Every question above is answered to the best of the principals' knowledge as of the date on this document. The technology and intellectual-property answers describe work shown in Guardian Posse and Ark-Tos published material. The supporting documents \u2014 formation papers, signed agreements, license and dataset lists, and the written valuation \u2014 are available in the data room, and the final figures will be papered in the deal. We are happy to sit down with counsel to finalize the wording of any term.",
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
