import { Router } from "express";
import {
  Document, Paragraph, TextRun, HeadingLevel, AlignmentType,
  BorderStyle, Table, TableRow, TableCell, WidthType, PageOrientation,
  PageBreak, Packer, ShadingType, UnderlineType,
} from "docx";

const router = Router();

router.get("/contract/marssim", async (_req, res) => {
  const today = new Date();
  const effectiveDate = "June 1, 2026";
  const agreementDate = today.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  const h = (text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) =>
    new Paragraph({
      text,
      heading: level,
      spacing: { before: 320, after: 120 },
    });

  const p = (text: string, opts?: { bold?: boolean; italic?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }) =>
    new Paragraph({
      alignment: opts?.align || AlignmentType.JUSTIFIED,
      spacing: { after: 140 },
      children: [new TextRun({ text, bold: opts?.bold, italics: opts?.italic, size: 22, font: "Calibri" })],
    });

  const blank = () => new Paragraph({ text: "", spacing: { after: 80 } });

  const bullet = (text: string) =>
    new Paragraph({
      bullet: { level: 0 },
      spacing: { after: 80 },
      children: [new TextRun({ text, size: 22, font: "Calibri" })],
    });

  const signatureLine = (label: string, value: string = "") =>
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({ text: `${label}: `, bold: true, size: 22, font: "Calibri" }),
        new TextRun({ text: value || "_".repeat(48), size: 22, font: "Calibri" }),
      ],
    });

  const sectionHeader = (num: string, title: string) =>
    new Paragraph({
      spacing: { before: 360, after: 120 },
      children: [
        new TextRun({ text: `${num}. ${title}`, bold: true, size: 26, font: "Calibri", allCaps: true }),
      ],
    });

  const doc = new Document({
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22 } },
      },
    },
    sections: [{
      properties: {},
      children: [

        // ── TITLE BLOCK ──────────────────────────────────────────────────────
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 40 },
          children: [new TextRun({ text: "MARSSIM RADIOLOGICAL SURVEY SERVICES AGREEMENT", bold: true, size: 32, font: "Calibri", allCaps: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 40 },
          children: [new TextRun({ text: "Smith-East Laboratory · University of Kansas Medical Center", bold: true, size: 24, font: "Calibri" })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 40 },
          children: [new TextRun({ text: `Agreement Date: ${agreementDate}`, size: 22, font: "Calibri", italics: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 320 },
          children: [new TextRun({ text: `Effective Date: ${effectiveDate}`, size: 22, font: "Calibri", italics: true })],
        }),

        // ── PARTIES ─────────────────────────────────────────────────────────
        p('This MARSSIM Radiological Survey Services Agreement ("Agreement") is entered into as of June 1, 2026, by and between:', { bold: false }),
        blank(),

        p("CLIENT:", { bold: true }),
        p("University of Kansas Medical Center (KUMC)"),
        p("Office of Research & Radiation Safety"),
        p("3901 Rainbow Boulevard, Russellville, AR 72802 66160"),
        p("Attention: Director of Environmental Health & Radiation Safety"),
        blank(),

        p("CONSULTANT:", { bold: true }),
        p("Robert Collins / Collins Federal Services"),
        p("2419 West Forest View Road"),
        p("Fayetteville, AR 72704"),
        p("Phone: (479) 555-0142  |  Email: rcollins@collinsfederalservices.com"),
        blank(),

        p('Client and Consultant may be referred to individually as a "Party" and collectively as the "Parties." By executing this Agreement, both Parties agree to be legally bound by all terms and conditions set forth herein.'),
        blank(),

        // ── RECITALS ────────────────────────────────────────────────────────
        sectionHeader("RECITALS", "Background & Purpose"),
        p("WHEREAS, the University of Kansas Medical Center operates the Smith-East Laboratory (Smith-East Lab), a multi-level research facility located at 3901 Rainbow Boulevard, Russellville, AR 72802 66160, comprising approximately 32,600 square feet across four (4) levels;"),
        blank(),
        p("WHEREAS, historical records confirm that Rooms 2007 (Floor 2, last use 2007) and 3017 (Floor 3, last use 2018) were used for radiological operations involving Carbon-14 (C-14) and Tritium (H-3);"),
        blank(),
        p("WHEREAS, Client seeks to conduct a Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM) compliant radiological characterization survey to evaluate residual radioactivity and support potential facility release, license termination, or demonstration of radiological compliance under the jurisdiction of the Kansas Department of Health and Environment (KDHE), Bureau of Environmental Radiation;"),
        blank(),
        p("WHEREAS, Consultant possesses the expertise, qualifications, and instrumentation required to perform such services;"),
        blank(),
        p("NOW, THEREFORE, in consideration of the mutual covenants herein, the Parties agree as follows:"),
        blank(),

        // ── SECTION 1 ───────────────────────────────────────────────────────
        sectionHeader("1", "Scope of Services"),
        p("Consultant agrees to perform a comprehensive radiological characterization survey at the Smith-East Lab in accordance with MARSSIM methodology (EPA 402-R-97-016, Revision 1), NUREG-1575, NUREG-1757 Vol. 2, and all applicable Kansas and federal regulatory requirements. Specific services include:"),
        blank(),

        p("1.1  Historical Site Assessment Review", { bold: true }),
        bullet("Review of KUMC radiological use records, Rooms 2007 and 3017"),
        bullet("Review of radioactive material licenses, waste disposal records, and spill/incident reports"),
        bullet("Analysis of isotope-specific data: C-14 (β⁻, 156 keV, t½ = 5,730 yr) and H-3 (β⁻, 18.6 keV, t½ = 12.32 yr)"),
        blank(),

        p("1.2  Survey Design & Classification", { bold: true }),
        bullet("Development of a MARSSIM-compliant Final Status Survey Plan approved by KDHE"),
        bullet("Classification of all survey units per NUREG-1575 §5.2:"),
        bullet("  Class 1: Room 2007 (SU-2-2007) — 20 wipes minimum per NUREG-1575 §5.5.2"),
        bullet("  Class 1: Room 3017 (SU-3-3017) — 20 wipes minimum per NUREG-1575 §5.5.2"),
        bullet("  Class 2: Corridors and adjacent rooms (SU-2-COR-2007, SU-3-COR-3017, adjacent units) — 6–8 wipes per unit"),
        bullet("  Class 3: All remaining areas of the 32,600 sq ft facility — 4 wipes per room"),
        blank(),

        p("1.3  Instrumentation & Calibration", { bold: true }),
        bullet("Ludlum 2241-2 Ratemeter with Model 44-9 Pancake GM detector (Serial: SN-4421) for C-14 beta scanning"),
        bullet("Instrument calibration verified against NIST-traceable source prior to survey commencement"),
        bullet("Background measurements at minimum 3 unaffected reference locations on each floor"),
        bullet("Note: H-3 (18.6 keV beta) is below the detection threshold of any portable GM detector and shall be measured exclusively by Liquid Scintillation Counting (LSC) of smear samples"),
        blank(),

        p("1.4  Field Survey Activities", { bold: true }),
        bullet("Direct scan surveys (time-frisk and area scan) per NUREG-1575 §5.3.3 for C-14 detection"),
        bullet("Surface contamination smear/wipe sampling program using 100 cm² filter paper wipes"),
        bullet("LSC batch analysis for isotope-specific C-14 and H-3 quantification (dpm/100 cm²)"),
        bullet("Biased wipe sampling at floor drains, sinks, hoods, thresholds, and hot-spot areas per NUREG-1575 §5.5.2"),
        bullet("Minimum smear density: Class 1 = 1 per 1 m² (20 wipes/room); Class 2 = 1 per 10 m²; Class 3 = 1 per 100 m²"),
        blank(),

        p("1.5  Statistical Evaluation", { bold: true }),
        bullet("Wilcoxon Rank-Sum (WRS) test, α = 0.05, β = 0.10, per MARSSIM statistical methodology"),
        bullet("Sign test for survey unit confirmatory analysis where applicable"),
        bullet("Comparison of results to DCGLs: C-14 DCGL_W = 5,000 dpm/100 cm² (NUREG-1575 App. H); H-3 DCGL_W = 15,000 dpm/100 cm² (site-specific, KDHE approved)"),
        bullet("EMC (elevated measurement comparison) analysis per NUREG-1575 §8.3"),
        blank(),

        p("1.6  Reporting & Documentation", { bold: true }),
        bullet("Final Status Survey Report (FSSR) in accordance with NUREG-1575 Chapter 8 and KDHE requirements"),
        bullet("Survey data sheets, instrument calibration records, chain-of-custody for LSC samples"),
        bullet("AI-assisted 4-agent consensus analysis via Kojie platform (SecuritySentinel/Grok, AiOracle/GPT-4o, DataWizard/Gemini, ComplianceChief/Claude)"),
        bullet("Sovereign 144 SHA-256 digital verification seal on all deliverable reports"),
        blank(),

        p("Services not explicitly listed above are excluded unless agreed to in writing by both Parties via a fully executed Change Order."),
        blank(),

        // ── SECTION 2 ───────────────────────────────────────────────────────
        sectionHeader("2", "Deliverables"),
        p("Consultant shall provide the following upon completion of services:"),
        blank(),
        bullet("MARSSIM-Compliant Final Status Survey Report (FSSR) — PDF and DOCX format"),
        bullet("Complete Survey Data Sheets (Sheets 1, 2, and 3) — Excel and PDF"),
        bullet("Instrument calibration certificates and background measurement records"),
        bullet("LSC laboratory reports with chain-of-custody documentation"),
        bullet("MARSSIM Survey Unit Classification Map (Smith-East Lab, Floors 1–4)"),
        bullet("Statistical evaluation workbook (WRS test, Sign test, EMC analysis)"),
        bullet("AI consensus intelligence summary (Kojie 4-agent output with Sovereign 144 seal)"),
        bullet("Regulatory checklist confirming KDHE and NRC NUREG-1575/1757 compliance"),
        blank(),
        p("All deliverables shall be provided electronically in the formats specified above. One (1) hard copy set may be provided upon written request at no additional charge."),
        blank(),

        // ── SECTION 3 ───────────────────────────────────────────────────────
        sectionHeader("3", "Project Schedule"),

        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Phase", bold: true, font: "Calibri", size: 22 })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Activity", bold: true, font: "Calibri", size: 22 })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Estimated Duration", bold: true, font: "Calibri", size: 22 })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Target Date", bold: true, font: "Calibri", size: 22 })] })] }),
              ],
            }),
            ...[
              ["Phase 1", "Historical review & survey plan development", "2 weeks", "June 1–14, 2026"],
              ["Phase 2", "KDHE survey plan submission & approval", "2 weeks", "June 15–30, 2026"],
              ["Phase 3", "Field survey — Class 1 rooms (2007, 3017)", "1 week", "July 7–11, 2026"],
              ["Phase 4", "Field survey — Class 2 & 3 areas (all floors)", "1 week", "July 14–18, 2026"],
              ["Phase 5", "LSC laboratory analysis (off-site)", "2 weeks", "July 21–Aug 1, 2026"],
              ["Phase 6", "Data analysis, WRS/Sign test, draft report", "1 week", "Aug 4–8, 2026"],
              ["Phase 7", "Final report preparation & KDHE submission", "1 week", "Aug 11–15, 2026"],
            ].map(([phase, activity, duration, target]) =>
              new TableRow({
                children: [phase, activity, duration, target].map(text =>
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text, font: "Calibri", size: 22 })] })] })
                ),
              })
            ),
          ],
        }),

        blank(),
        p("Total Estimated Duration: Approximately 8 weeks from Notice to Proceed (NTP). The schedule may be adjusted due to site access limitations, laboratory analysis turnaround, KDHE agency coordination, or circumstances beyond Consultant's reasonable control. Consultant shall notify Client in writing of any anticipated schedule changes within five (5) business days of becoming aware of a delay.", { italic: false }),
        blank(),

        // ── SECTION 4 ───────────────────────────────────────────────────────
        sectionHeader("4", "Compensation"),
        p("Client agrees to compensate Consultant as follows:"),
        blank(),

        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Fee Type", bold: true, font: "Calibri", size: 22 })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Amount", bold: true, font: "Calibri", size: 22 })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Notes", bold: true, font: "Calibri", size: 22 })] })] }),
              ],
            }),
            ...[
              ["Lump Sum Professional Fee", "$326,000.00", "Fixed price for all services in §1 Scope"],
              ["Hourly Rate (change orders)", "$1,000.00/hr", "For out-of-scope work per §6 Change Orders"],
              ["LSC Laboratory Analysis", "Cost + 15%", "Pass-through reimbursable expense"],
              ["Travel & Per Diem", "Actual cost + 10%", "Per GSA Kansas City rate schedule"],
              ["Equipment Rental (if required)", "Cost + 10%", "Documented, pre-approved by Client"],
            ].map(([type, amount, notes]) =>
              new TableRow({
                children: [type, amount, notes].map(text =>
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text, font: "Calibri", size: 22 })] })] })
                ),
              })
            ),
          ],
        }),

        blank(),
        p("4.1  Payment Schedule", { bold: true }),
        bullet("20% Mobilization payment upon execution of this Agreement: $65,200"),
        bullet("25% upon completion and approval of Survey Plan (Phase 1–2): $81,500"),
        bullet("25% upon completion of all field survey activities (Phase 3–4): $81,500"),
        bullet("20% upon delivery of draft Final Status Survey Report (Phase 6): $65,200"),
        bullet("10% upon KDHE acceptance of final deliverables (Phase 7): $32,600"),
        blank(),
        p("Invoices shall be submitted monthly and are payable within thirty (30) days of receipt. Late payments shall accrue interest at 1.5% per month or the maximum rate permitted by Kansas law. Consultant reserves the right to suspend services upon thirty (30) days written notice if undisputed invoices remain unpaid beyond sixty (60) days."),
        blank(),

        // ── SECTION 5 ───────────────────────────────────────────────────────
        sectionHeader("5", "Client Responsibilities"),
        p("Client agrees to:"),
        bullet("Provide unobstructed site access to all areas of Smith-East Lab (all four floors, 32,600 sq ft) during survey periods, including evenings and weekends if required for operational continuity"),
        bullet("Furnish all available historical radiological records, KDHE license documents, radioactive material use logs, and incident/spill reports for Rooms 2007, 3017, and the 2013 Cell"),
        bullet("Provide existing facility drawings/blueprints (floor plans, HVAC layout, drain routing) in digital format prior to survey commencement"),
        bullet("Identify and communicate all known radiation hazards, asbestos surveys, and building safety protocols to Consultant prior to mobilization"),
        bullet("Coordinate with KDHE and other regulatory authorities as needed to obtain any required permits or notifications for survey activities"),
        bullet("Maintain a KUMC escort or Radiation Safety Officer designee on-site during all field survey activities"),
        bullet("Arrange for laboratory waste disposal of spent smear/wipe samples in accordance with applicable regulations"),
        blank(),
        p("Consultant shall not be responsible for delays, additional costs, or liability arising from incomplete, inaccurate, or withheld information provided by Client."),
        blank(),

        // ── SECTION 6 ───────────────────────────────────────────────────────
        sectionHeader("6", "Changes in Scope"),
        p("Any addition to, deletion from, or modification of the Scope of Services defined in Section 1 shall be documented in a written Change Order signed by authorized representatives of both Parties prior to commencing changed work. Change Orders shall specify the nature of the change, associated fee adjustment (at $1,000/hr for time-and-materials work, or as otherwise agreed), and any impact to the project schedule. Oral authorizations shall not be binding."),
        blank(),

        // ── SECTION 7 ───────────────────────────────────────────────────────
        sectionHeader("7", "Regulatory Compliance & Professional Standards"),
        p("All services shall be performed in accordance with:"),
        bullet("Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM), EPA 402-R-97-016, Revision 1"),
        bullet("NUREG-1575 (NRC MARSSIM) — Final Status Survey methodology and statistical evaluation"),
        bullet("NUREG-1757 Vol. 2 — Consolidated Decommissioning Guidance"),
        bullet("Kansas Radiation Protection Regulations, K.A.R. 28-35, administered by KDHE Bureau of Environmental Radiation"),
        bullet("10 CFR Part 20 Subpart E (release criteria) as adopted by Kansas as an NRC Agreement State"),
        bullet("ANSI N13.59 and applicable health physics professional standards"),
        blank(),
        p("Consultant shall ensure that all personnel performing field surveys hold current, valid Radiation Safety training certifications. Any LSC laboratory subcontractor used by Consultant shall be a NELAC/DoD-certified radiological laboratory."),
        blank(),

        // ── SECTION 8 ───────────────────────────────────────────────────────
        sectionHeader("8", "AI-Assisted Intelligence Platform"),
        p("Consultant may utilize the Kojie platform (powered by Guardian Posse) as a data management, statistical analysis, and consensus reporting tool. The platform employs a four-agent AI consensus engine:"),
        bullet("SecuritySentinel (Grok) — Anomaly detection and security flagging"),
        bullet("AiOracle (GPT-4o) — Statistical analysis and DCGL comparison"),
        bullet("DataWizard (Gemini) — Historical data cross-referencing and isotope profiling"),
        bullet("ComplianceChief (Claude) — Regulatory compliance verification (NUREG-1575, NUREG-1757, K.A.R. 28-35)"),
        blank(),
        p("All AI-generated findings are advisory in nature and do not replace the professional judgment of a qualified Radiation Protection Surveyor (RPS). The final survey report shall be reviewed, interpreted, and certified by a licensed health physicist or qualified RPS prior to submission to KDHE."),
        blank(),

        // ── SECTION 9 ───────────────────────────────────────────────────────
        sectionHeader("9", "Confidentiality"),
        p("Consultant shall maintain the confidentiality of all proprietary, sensitive, or non-public information provided by Client, including facility layouts, radiological records, regulatory correspondence, and financial information. Consultant shall not disclose such information to any third party without the prior written consent of Client, except as required by applicable law, regulatory authority, or court order. This confidentiality obligation shall survive termination of this Agreement for a period of five (5) years."),
        blank(),

        // ── SECTION 10 ──────────────────────────────────────────────────────
        sectionHeader("10", "Limitation of Liability"),
        p("To the fullest extent permitted by applicable law, Consultant's total aggregate liability to Client arising out of or related to this Agreement — whether in contract, tort (including negligence), strict liability, or otherwise — shall not exceed the total professional fee compensation actually received by Consultant under this Agreement ($326,000.00 or such lesser amount actually paid)."),
        blank(),
        p("In no event shall Consultant be liable for consequential, incidental, indirect, special, exemplary, or punitive damages, including without limitation: loss of use, loss of revenue or profits, loss of data, regulatory penalties not directly caused by Consultant's negligence, or cost of substitute services."),
        blank(),
        p("Consultant assumes no liability for: (a) pre-existing site contamination or radiological conditions; (b) decisions made by Client based on survey results beyond the stated scope; (c) regulatory agency conclusions or enforcement actions not directly caused by Consultant's error."),
        blank(),

        // ── SECTION 11 ──────────────────────────────────────────────────────
        sectionHeader("11", "Insurance Requirements"),
        p("During the term of this Agreement and for two (2) years following final delivery of services, Consultant shall maintain the following insurance coverages with insurers rated A- or better by A.M. Best:"),
        blank(),

        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Coverage Type", bold: true, font: "Calibri", size: 22 })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Minimum Limit", bold: true, font: "Calibri", size: 22 })] })] }),
              ],
            }),
            ...[
              ["Commercial General Liability (CGL)", "$1,000,000 per occurrence / $2,000,000 aggregate"],
              ["Professional Liability (Errors & Omissions)", "$1,000,000 per claim (maintained 2 yrs post-completion)"],
              ["Workers' Compensation", "As required by Kansas Workers Compensation Act (K.S.A. 44-501 et seq.)"],
              ["Employer's Liability", "$500,000/accident · $500,000 disease policy · $500,000 disease per employee"],
              ["Automobile Liability", "$1,000,000 combined single limit (owned, hired, non-owned)"],
              ["Umbrella / Excess Liability", "$2,000,000 per occurrence (following form over GL and Auto)"],
            ].map(([type, limit]) =>
              new TableRow({
                children: [type, limit].map(text =>
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text, font: "Calibri", size: 22 })] })] })
                ),
              })
            ),
          ],
        }),

        blank(),
        p("Certificates of insurance naming University of Kansas Medical Center as Additional Insured on Commercial General Liability shall be provided to Client within ten (10) days of Agreement execution and upon request. Consultant shall provide thirty (30) days advance written notice of cancellation or material modification of any required coverage."),
        blank(),

        // ── SECTION 12 ──────────────────────────────────────────────────────
        sectionHeader("12", "Indemnification"),
        p("12.1  Consultant Indemnification. To the fullest extent permitted by Kansas law (including K.S.A. 16-121), Consultant shall indemnify, defend, and hold harmless Client and its officers, employees, and agents from and against claims, damages, losses, and reasonable attorneys' fees arising out of or resulting from Consultant's negligent acts, errors, or omissions in the performance of services under this Agreement. Consultant's indemnification obligation shall not apply to claims arising from: (a) pre-existing site conditions; (b) radioactive materials not introduced by Consultant; (c) Client's failure to disclose known conditions; (d) modifications to Consultant's work product by others; or (e) actions of third parties not under Consultant's control.", { italic: false }),
        blank(),
        p("12.2  Client Indemnification. Client shall indemnify, defend, and hold harmless Consultant from and against claims, damages, losses, and reasonable attorneys' fees arising from: (a) pre-existing radiological or hazardous site conditions at Smith-East Lab; (b) Client's failure to provide accurate, complete facility information; (c) use of survey results beyond their intended purpose or scope; (d) regulatory enforcement actions not caused by Consultant's negligence."),
        blank(),
        p("12.3  Hazardous Materials. Client acknowledges that Consultant's services are investigative and advisory. Consultant does not assume responsibility for remediation, decontamination, radioactive waste disposal, or regulatory compliance decisions beyond the defined Scope of Services."),
        blank(),

        // ── SECTION 13 ──────────────────────────────────────────────────────
        sectionHeader("13", "Independent Contractor"),
        p("Consultant is an independent contractor and not an employee, partner, joint venturer, or agent of Client. Consultant retains full control over the manner and means of performing services. Nothing in this Agreement shall create an employment relationship. Consultant is solely responsible for all taxes, social security contributions, workers' compensation, and other statutory obligations related to its employees and subcontractors."),
        blank(),

        // ── SECTION 14 ──────────────────────────────────────────────────────
        sectionHeader("14", "Termination"),
        p("14.1  Termination for Convenience. Either Party may terminate this Agreement upon thirty (30) days prior written notice to the other Party. In the event of termination for convenience, Client shall compensate Consultant for all services performed and expenses incurred through the effective date of termination, plus any non-cancellable costs committed by Consultant prior to receipt of the termination notice."),
        blank(),
        p("14.2  Termination for Cause. Either Party may terminate this Agreement immediately upon written notice if the other Party materially breaches this Agreement and fails to cure such breach within fifteen (15) days after receipt of written notice specifying the breach."),
        blank(),

        // ── SECTION 15 ──────────────────────────────────────────────────────
        sectionHeader("15", "Dispute Resolution"),
        p("In the event of any dispute, controversy, or claim arising out of or relating to this Agreement, the Parties agree to first attempt resolution through good-faith negotiation between senior representatives within fifteen (15) days of written notice of a dispute. If negotiation is unsuccessful, the Parties agree to non-binding mediation administered by the American Arbitration Association (AAA) before pursuing litigation. All mediation and litigation proceedings shall be conducted in Wyandotte County or Johnson County, Kansas."),
        blank(),

        // ── SECTION 16 ──────────────────────────────────────────────────────
        sectionHeader("16", "Governing Law & Venue"),
        p("This Agreement shall be governed by and construed in accordance with the laws of the State of Kansas, without regard to its conflict of law principles. Venue for any legal action arising under this Agreement shall be in a court of competent jurisdiction within the State of Kansas. The Parties consent to personal jurisdiction in Kansas."),
        blank(),

        // ── SECTION 17 ──────────────────────────────────────────────────────
        sectionHeader("17", "Force Majeure"),
        p("Neither Party shall be liable for delays or failure to perform obligations under this Agreement caused by events beyond their reasonable control, including but not limited to acts of God, fire, flood, pandemic, governmental action, regulatory agency delay, or other events constituting force majeure. The affected Party shall notify the other Party promptly in writing and the schedule shall be extended accordingly."),
        blank(),

        // ── SECTION 18 ──────────────────────────────────────────────────────
        sectionHeader("18", "Intellectual Property"),
        p("All work product, reports, data, and deliverables prepared by Consultant specifically for this project shall, upon full payment by Client, become the property of Client for the limited purpose of this project. Consultant retains all rights to its proprietary methodologies, AI tools, survey templates, and pre-existing intellectual property, including the Kojie platform and associated algorithms. Client shall not reproduce, resell, or redistribute Consultant's work product for use by third parties without prior written consent."),
        blank(),

        // ── SECTION 19 ──────────────────────────────────────────────────────
        sectionHeader("19", "Entire Agreement & Amendments"),
        p("This Agreement, together with any attached exhibits or Change Orders, constitutes the entire understanding between the Parties with respect to its subject matter and supersedes all prior negotiations, representations, warranties, or agreements. This Agreement may not be modified, amended, or waived except by a written instrument signed by duly authorized representatives of both Parties."),
        blank(),

        // ── SECTION 20 ──────────────────────────────────────────────────────
        sectionHeader("20", "Severability & Counterparts"),
        p("If any provision of this Agreement is held to be invalid, illegal, or unenforceable, the remaining provisions shall continue in full force and effect. This Agreement may be executed in counterparts, including electronic or digital signatures, each of which shall constitute an original, and all of which together shall constitute one and the same instrument."),
        blank(),

        // ── EXHIBIT A ────────────────────────────────────────────────────────
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 },
          children: [new TextRun({ text: "EXHIBIT A — SITE-SPECIFIC RADIOLOGICAL PARAMETERS", bold: true, size: 26, font: "Calibri", allCaps: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [new TextRun({ text: "Smith-East Laboratory, University of Kansas Medical Center", italics: true, size: 22, font: "Calibri" })],
        }),

        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({ children: [
              new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Parameter", bold: true, font: "Calibri", size: 22 })] })] }),
              new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "C-14 (Carbon-14)", bold: true, font: "Calibri", size: 22 })] })] }),
              new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "H-3 (Tritium)", bold: true, font: "Calibri", size: 22 })] })] }),
            ]}),
            ...[
              ["Half-Life", "5,730 years", "12.32 years"],
              ["Decay Mode / Energy", "β⁻ / 156 keV maximum", "β⁻ / 18.6 keV maximum (very low energy)"],
              ["Detection Method", "Ludlum 44-9 Pancake GM (scan) + LSC wipes", "LSC ONLY — not detectable by GM/Geiger"],
              ["DCGL_W", "5,000 dpm/100 cm² (NUREG-1575 App. H)", "15,000 dpm/100 cm² (site-specific, KDHE approved)"],
              ["DCGL_EMC", "15,000 dpm/100 cm²", "45,000 dpm/100 cm² (3× DCGL_W)"],
              ["Hot Rooms (Class 1)", "Rm 2007 (Floor 2), Rm 3017 (Floor 3), 2013 Cell", "Same rooms — co-contamination"],
              ["Last Documented Use", "Rm 2007: 2007 | Rm 3017: 2018 | 2013 Cell: 2024", "Same rooms"],
              ["Regulatory Authority", "KDHE Bureau of Environmental Radiation / K.A.R. 28-35", "Same"],
              ["Survey Reference", "NUREG-1575, NUREG-1757 Vol. 2", "NUREG-1757 Vol. 2 §3.4 (LSC mandatory)"],
              ["Building Total Area", "32,600 sq ft across 4 levels", "Same"],
            ].map(row =>
              new TableRow({ children: row.map(text =>
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text, font: "Calibri", size: 22 })] })] })
              )})
            ),
          ],
        }),

        blank(),
        blank(),

        // ── SIGNATURES ──────────────────────────────────────────────────────
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [new TextRun({ text: "SIGNATURE PAGE", bold: true, size: 26, font: "Calibri", allCaps: true })],
        }),
        p("IN WITNESS WHEREOF, the Parties have executed this Agreement as of the date first set forth above."),
        blank(),

        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [new TableRow({
            children: [
              new TableCell({
                width: { size: 48, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ children: [new TextRun({ text: "CLIENT", bold: true, font: "Calibri", size: 24, allCaps: true })] }),
                  new Paragraph({ children: [new TextRun({ text: "University of Kansas Medical Center", font: "Calibri", size: 22 })] }),
                  blank(),
                  signatureLine("Name"),
                  signatureLine("Title"),
                  signatureLine("Signature"),
                  signatureLine("Date"),
                  blank(),
                  new Paragraph({ children: [new TextRun({ text: "Address: 3901 Rainbow Blvd,", font: "Calibri", size: 20 })] }),
                  new Paragraph({ children: [new TextRun({ text: "Russellville, AR 72802 66160", font: "Calibri", size: 20 })] }),
                ],
              }),
              new TableCell({ width: { size: 4, type: WidthType.PERCENTAGE }, children: [blank()] }),
              new TableCell({
                width: { size: 48, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ children: [new TextRun({ text: "CONSULTANT", bold: true, font: "Calibri", size: 24, allCaps: true })] }),
                  new Paragraph({ children: [new TextRun({ text: "Collins Federal Services", font: "Calibri", size: 22 })] }),
                  blank(),
                  signatureLine("Name", "Robert Collins"),
                  signatureLine("Title", "Principal / Radiation Protection Surveyor"),
                  signatureLine("Signature"),
                  signatureLine("Date"),
                  blank(),
                  new Paragraph({ children: [new TextRun({ text: "Address: 2419 West Forest View Rd,", font: "Calibri", size: 20 })] }),
                  new Paragraph({ children: [new TextRun({ text: "Fayetteville, AR 72704", font: "Calibri", size: 20 })] }),
                ],
              }),
            ],
          })],
        }),

        blank(),
        blank(),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({ text: "Collins Federal Services  ·  Kojie powered by Guardian Posse  ·  Sovereign 144 Verified", size: 18, font: "Calibri", italics: true, color: "666666" }),
          ],
        }),
      ],
    }],
  });

  const buffer = await Packer.toBuffer(doc);

  res.set({
    "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "Content-Disposition": `attachment; filename="MARSSIM_Survey_Agreement_KUMC_Smith-East_Lab.docx"`,
    "Content-Length": buffer.length,
  });

  res.send(buffer);
});

export default router;
