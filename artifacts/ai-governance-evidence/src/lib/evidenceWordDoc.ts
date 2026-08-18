/**
 * evidenceWordDoc.ts
 * Professional Word (.docx) evidence package generator for binder assembly.
 *
 * Generates a fully-formatted, print-ready compliance evidence report for:
 *  - Any FrameworkControl (FedRAMP, HIPAA, ISO 27001, NERC CIP, NIST 800-171,
 *    NIST AI RMF, PCI DSS, SOC 2) via buildFrameworkEvidenceDoc()
 *  - Any CMMC L2 Practice (all 110 NIST SP 800-171r2 practices) via
 *    buildCmmcEvidenceDoc()
 *
 * Document structure (binder-ready):
 *  1. Cover page — framework badge, control ID/title, classification, date
 *  2. Document Control block — document number, classification, generation info
 *  3. Requirement statement — the full requirement text
 *  4. Implementation mechanism — how GP satisfies this control
 *  5. GP Evidence Chain — receipt primitive, artifact reference, chain integrity
 *  6. Assessment methodology — Examine / Interview / Test with descriptions
 *  7. Platform evidence artifacts — what the assessor reviews
 *  8. Gap & POA&M analysis — if status is PARTIAL or NOT_MET
 *  9. Customer guidance — CMMC only
 * 10. Closure notes — POAM notes added by the assessor
 * 11. Attestation & seal — generation timestamp, honesty statement
 *
 * Dependencies: docx (npm)
 */

import {
  Document,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  WidthType,
  Packer,
  PageBreak,
  ShadingType,
  convertInchesToTwip,
  UnderlineType,
  Footer,
  Header,
  PageNumber,
  NumberFormat,
  TableLayoutType,
} from 'docx';

// ── Types ──────────────────────────────────────────────────────────────────────

export interface FrameworkControlDoc {
  kind: 'framework';
  framework: {
    id: string;
    name: string;
    version: string;
    badgeLabel: string;
  };
  family: {
    abbrev: string;
    name: string;
  };
  control: {
    id: string;
    title: string;
    status: 'MET' | 'PARTIAL' | 'OPEN-POAM';
    mechanism: string;
    gpReceipt: string;
    artifact: string;
    poamId?: string;
  };
  poamNotes?: string[];
}

export interface CmmcPracticeDoc {
  kind: 'cmmc';
  practice: {
    id: string;
    domain: string;
    domainName: string;
    ref: string;
    level: 1 | 2;
    requirement: string;
    status: 'MET' | 'PARTIAL' | 'NOT_MET' | 'NA' | 'INHERITED';
    evidenceMethods: Array<'Examine' | 'Interview' | 'Test'>;
    platformEvidence: string;
    evidenceArtifact?: string;
    gap?: string;
    poamMilestone?: string;
    customerGuidance: string;
    sprsWeight: number;
  };
  mode: 'posture' | 'customer';
}

export type EvidenceDocOptions = FrameworkControlDoc | CmmcPracticeDoc;

// ── Colour palette (docx hex — no leading #) ──────────────────────────────────

const GP_NAVY      = '0F172A';   // background headings
const GP_BLUE      = '3B82F6';   // accent
const GP_GREEN     = '10B981';   // MET
const GP_AMBER     = 'D97706';   // PARTIAL
const GP_RED       = 'EF4444';   // NOT_MET / OPEN-POAM
const GP_GRAY      = '6B7280';   // muted text
const GP_LIGHT     = 'F8FAFC';   // row shading
const GP_WHITE     = 'FFFFFF';
const GP_SLATE     = '64748B';

// ── Helpers ────────────────────────────────────────────────────────────────────

function statusColor(status: string): string {
  if (status === 'MET' || status === 'INHERITED' || status === 'NA') return GP_GREEN;
  if (status === 'PARTIAL') return GP_AMBER;
  return GP_RED;
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    MET: 'MET — Fully Implemented',
    PARTIAL: 'PARTIAL — In Progress / Incomplete',
    'OPEN-POAM': 'OPEN POA&M — Remediation Required',
    NOT_MET: 'NOT MET — Control Gap',
    NA: 'N/A — Not Applicable to Platform Profile',
    INHERITED: 'INHERITED — Provided by Infrastructure Provider',
  };
  return map[status] ?? status;
}

function nowIso(): string {
  return new Date().toISOString();
}

function docNum(frameworkId: string, controlId: string): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `GP-EVR-${frameworkId.toUpperCase()}-${controlId.replace(/[\s.]/g, '-').toUpperCase()}-${date}`;
}

// ── Style helpers ──────────────────────────────────────────────────────────────

const NO_BORDER = {
  top:    { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
  bottom: { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
  left:   { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
  right:  { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
};

const THIN_BORDER = {
  top:    { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  left:   { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  right:  { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
};

function h1(text: string): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text, bold: true, size: 40, color: GP_NAVY, font: 'Calibri' }),
    ],
    spacing: { before: 480, after: 160 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: GP_BLUE },
    },
  });
}

function h2(text: string): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text, bold: true, size: 28, color: GP_NAVY, font: 'Calibri' }),
    ],
    spacing: { before: 320, after: 120 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
    },
  });
}

function h3(text: string): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text, bold: true, size: 22, color: GP_SLATE, font: 'Calibri' }),
    ],
    spacing: { before: 200, after: 80 },
  });
}

function body(text: string, options?: { italic?: boolean; color?: string }): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({
        text,
        size: 20,
        color: options?.color ?? '1E293B',
        italic: options?.italic,
        font: 'Calibri',
      }),
    ],
    spacing: { before: 60, after: 60 },
  });
}

function label(text: string): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text: text.toUpperCase(), bold: true, size: 16, color: GP_GRAY, font: 'Calibri', characterSpacing: 20 }),
    ],
    spacing: { before: 160, after: 40 },
  });
}

function mono(text: string, color = GP_BLUE): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text, size: 18, color, font: 'Courier New' }),
    ],
    spacing: { before: 60, after: 60 },
  });
}

function spacer(lines = 1): Paragraph {
  return new Paragraph({ children: [new TextRun('')], spacing: { before: lines * 160 } });
}

function hr(): Paragraph {
  return new Paragraph({
    children: [],
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
    spacing: { before: 160, after: 160 },
  });
}

function pageBreak(): Paragraph {
  return new Paragraph({ children: [new PageBreak()] });
}

// ── Tinted info box ────────────────────────────────────────────────────────────

function infoBox(heading: string, text: string, color: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top:    { style: BorderStyle.SINGLE, size: 12, color },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      left:   { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
      right:  { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
      insideH: NO_BORDER.top,
      insideV: NO_BORDER.left,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: NO_BORDER,
            shading: { type: ShadingType.SOLID, color: `${color}10`, fill: GP_LIGHT },
            margins: { top: 120, bottom: 120, left: 180, right: 180 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: heading, bold: true, size: 20, color, font: 'Calibri' })],
                spacing: { after: 60 },
              }),
              new Paragraph({
                children: [new TextRun({ text, size: 20, color: '1E293B', font: 'Calibri' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

// ── Two-column definition table ────────────────────────────────────────────────

function defTable(rows: Array<[string, string, string?]>): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top:    THIN_BORDER.top,
      bottom: THIN_BORDER.bottom,
      left:   THIN_BORDER.left,
      right:  THIN_BORDER.right,
      insideH: THIN_BORDER.top,
      insideV: THIN_BORDER.left,
    },
    rows: rows.map(([ key, value, valueColor ], i) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 28, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: 'F1F5F9', fill: 'F1F5F9' },
            margins: { top: 80, bottom: 80, left: 120, right: 80 },
            borders: THIN_BORDER,
            children: [
              new Paragraph({
                children: [new TextRun({ text: key, bold: true, size: 18, color: GP_NAVY, font: 'Calibri' })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 72, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FAFAFA', fill: i % 2 === 0 ? GP_WHITE : 'FAFAFA' },
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            borders: THIN_BORDER,
            children: [
              new Paragraph({
                children: [new TextRun({ text: value, size: 18, color: valueColor ?? '1E293B', font: 'Calibri' })],
              }),
            ],
          }),
        ],
      })
    ),
  });
}

// ── Cover page ────────────────────────────────────────────────────────────────

function buildCoverPage(
  frameworkBadge: string,
  frameworkName: string,
  controlId: string,
  controlTitle: string,
  status: string,
): Paragraph[] {
  const ts = new Date().toLocaleString(undefined, {
    dateStyle: 'long', timeStyle: 'short',
  });

  return [
    spacer(2),
    new Paragraph({
      children: [
        new TextRun({ text: 'GUARDIAN POSSE', bold: true, size: 56, color: GP_NAVY, font: 'Calibri' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: 'AI Governance Evidence Platform', size: 28, color: GP_BLUE, font: 'Calibri' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
    }),
    hr(),
    new Paragraph({
      children: [
        new TextRun({ text: 'COMPLIANCE EVIDENCE PACKAGE', bold: true, size: 36, color: GP_NAVY, font: 'Calibri', characterSpacing: 30 }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { before: 320, after: 160 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: frameworkBadge, bold: true, size: 24, color: GP_BLUE, font: 'Courier New' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: frameworkName, size: 24, color: GP_GRAY, font: 'Calibri' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
    }),
    hr(),
    spacer(1),
    new Paragraph({
      children: [
        new TextRun({ text: controlId, bold: true, size: 52, color: GP_NAVY, font: 'Courier New' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: controlTitle, bold: true, size: 32, color: '334155', font: 'Calibri' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `  ${statusLabel(status)}  `,
          bold: true,
          size: 22,
          color: GP_WHITE,
          font: 'Calibri',
          highlight: status === 'MET' || status === 'INHERITED' || status === 'NA'
            ? 'green'
            : status === 'PARTIAL'
            ? 'yellow'
            : 'red',
        }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 480 },
    }),
    hr(),
    spacer(1),
    new Paragraph({
      children: [
        new TextRun({ text: 'CLASSIFICATION: ', bold: true, size: 18, color: GP_NAVY, font: 'Calibri' }),
        new TextRun({ text: 'CONTROLLED — FOR EVIDENCE BINDER USE ONLY', size: 18, color: GP_RED, font: 'Calibri', bold: true }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `Generated: ${ts}`, size: 18, color: GP_GRAY, font: 'Calibri' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: 'guardianposse.com', size: 18, color: GP_BLUE, font: 'Calibri' }),
      ],
      alignment: AlignmentType.CENTER,
    }),
    pageBreak(),
  ];
}

// ── Methodology descriptions ───────────────────────────────────────────────────

const METHOD_DESC: Record<string, string> = {
  Examine: (
    'Review of documentation, policies, procedures, plans, system security plans, ' +
    'security assessment reports, and other relevant materials. The assessor examines ' +
    'artifacts to determine whether the control is in place and functioning as intended.'
  ),
  Interview: (
    'Conduct interviews with organizational personnel — system owners, security officers, ' +
    'administrators, operators, and users — to confirm understanding, clarify implementation ' +
    'details, and verify that documented policies are followed in practice.'
  ),
  Test: (
    'Exercise system functionality by performing technical tests, demonstrations, or ' +
    'exercises. The assessor validates that implemented controls produce expected outcomes ' +
    'under realistic conditions, including boundary and edge-case scenarios.'
  ),
};

// ── Framework control document ─────────────────────────────────────────────────

export async function buildFrameworkEvidenceDoc(opts: FrameworkControlDoc): Promise<Blob> {
  const { framework, family, control, poamNotes = [] } = opts;
  const docId = docNum(framework.id, control.id);
  const ts = nowIso();
  const hasGap = control.status !== 'MET';

  const children: (Paragraph | Table)[] = [
    // ── Cover ──────────────────────────────────────────────────────────────────
    ...buildCoverPage(
      framework.badgeLabel,
      `${framework.name} · ${framework.version}`,
      control.id,
      control.title,
      control.status,
    ),

    // ── Section 1 — Document Control ──────────────────────────────────────────
    h1('1  Document Control'),
    defTable([
      ['Document Number',  docId],
      ['Framework',        `${framework.name} — ${framework.version}`],
      ['Standard Badge',   framework.badgeLabel],
      ['Control Family',   `${family.abbrev} — ${family.name}`],
      ['Control ID',       control.id],
      ['Control Title',    control.title],
      ['Compliance Status',statusLabel(control.status), statusColor(control.status)],
      ...(control.poamId ? [['POA&M Identifier', control.poamId] as [string, string]] : []),
      ['GP Receipt Primitive', control.gpReceipt, GP_BLUE],
      ['Generated',        ts],
      ['Generated By',     'Guardian Posse AI Governance Evidence Platform'],
      ['Classification',   'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),

    // ── Section 2 — Implementation Mechanism ──────────────────────────────────
    h1('2  Implementation Mechanism'),
    body(
      'The following section describes how the Guardian Posse platform satisfies ' +
      'this control requirement through technical and procedural implementation.'
    ),
    spacer(0),
    h3('Control Requirement'),
    body(control.title),
    spacer(0),
    h3('Implementation Description'),
    body(control.mechanism),
    spacer(1),

    // ── Section 3 — GP Evidence Chain ─────────────────────────────────────────
    h1('3  GP Evidence Chain'),
    body(
      'Guardian Posse issues cryptographic receipt primitives anchored via CRTA (Cryptographic ' +
      'Receipt and Tamper Attestation). Each receipt is HMAC-keyed and forms a tamper-evident ' +
      'chain that an assessor can independently verify.'
    ),
    spacer(0),
    defTable([
      ['Receipt Primitive',  control.gpReceipt, GP_BLUE],
      ['Artifact Reference', control.artifact],
      ['Chain Integrity',    'CRTA-anchored · HMAC-keyed · Tamper-evident'],
      ['Receipt Class',      'Compliance Evidence Receipt (CER)'],
      ['Verifiability',      'Offline-verifiable via GP Verifier CLI — no cloud access required'],
    ]),
    spacer(1),

    // ── Section 4 — Assessment Methodology ────────────────────────────────────
    h1('4  Assessment Methodology'),
    body(
      'This control is assessed using the Examine method. The following table describes ' +
      'each applicable assessment method and its scope.'
    ),
    spacer(0),
    defTable([
      ['Examine',   METHOD_DESC['Examine']],
    ]),
    spacer(1),

    // ── Section 5 — Evidence Artifacts ────────────────────────────────────────
    h1('5  Evidence Artifacts'),
    body('The following artifacts are available to the assessor for this control:'),
    spacer(0),
    mono(control.artifact),
    spacer(0),
    body(
      'Contact your C3PAO, 3PAO, or assessor team to receive the full artifact package. ' +
      'All artifacts are available on request from Guardian Posse in a signed evidence bundle.'
    ),
    spacer(1),
  ];

  // ── Section 6 — Gap & POA&M (conditional) ─────────────────────────────────
  if (hasGap) {
    children.push(
      h1('6  Gap Analysis & POA&M'),
      infoBox(
        control.status === 'OPEN-POAM' ? 'OPEN POA&M — Remediation In Progress' : 'PARTIAL — Implementation Incomplete',
        control.status === 'OPEN-POAM'
          ? `POA&M Reference: ${control.poamId ?? 'See POAM register'}`
          : 'This control is partially implemented. See mechanism section for details.',
        control.status === 'OPEN-POAM' ? GP_AMBER : GP_RED,
      ),
      spacer(0),
    );
  }

  // ── Section 7 — POAM Closure Notes (conditional) ──────────────────────────
  if (poamNotes.length > 0) {
    children.push(
      h1(`${hasGap ? '7' : '6'}  POA&M Closure Notes`),
      body('The following notes have been added by the assessor or platform team:'),
      spacer(0),
    );
    poamNotes.forEach((note, i) => {
      const [ts2, ...rest] = note.split(' — ');
      const noteText = rest.join(' — ') || note;
      const dateStr  = ts2 ? (() => { try { return new Date(ts2).toLocaleString(); } catch { return ts2; } })() : '';
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${i + 1}.  `, bold: true, size: 18, font: 'Calibri', color: GP_NAVY }),
            ...(dateStr ? [new TextRun({ text: `[${dateStr}]  `, size: 16, color: GP_GRAY, font: 'Courier New' })] : []),
            new TextRun({ text: noteText, size: 18, font: 'Calibri', color: '1E293B' }),
          ],
          spacing: { before: 80, after: 80 },
          indent: { left: convertInchesToTwip(0.25) },
        })
      );
    });
    children.push(spacer(1));
  }

  // ── Final section — Attestation ────────────────────────────────────────────
  const attNum = hasGap ? (poamNotes.length > 0 ? '8' : '7') : (poamNotes.length > 0 ? '7' : '6');
  children.push(
    h1(`${attNum}  Attestation`),
    body(
      'This evidence package was generated automatically by the Guardian Posse AI Governance ' +
      'Evidence Platform. The information contained herein reflects the platform\'s compliance ' +
      'posture as mapped against published framework control requirements. This document does ' +
      'not constitute a formal assessment opinion. Assessor review and validation is required ' +
      'for regulatory submission.'
    ),
    spacer(0),
    defTable([
      ['Document Number',   docId],
      ['Generation Timestamp', ts],
      ['Platform Version',  'Guardian Posse AI Governance Evidence Platform'],
      ['Seal Method',       'CRTA-anchored · HMAC-keyed'],
      ['Classification',    'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),
    new Paragraph({
      children: [
        new TextRun({
          text: 'GUARDIAN POSSE · Provable AI Governance · guardianposse.com',
          size: 16, color: GP_GRAY, font: 'Calibri', italic: true,
        }),
      ],
      alignment: AlignmentType.CENTER,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: 'CONFIDENTIAL — For Evidence Binder Use Only — Do Not Distribute',
          size: 16, color: GP_RED, font: 'Calibri', bold: true,
        }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { before: 60 },
    }),
  );

  const doc = new Document({
    numbering: { config: [] },
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 20, color: '1E293B' },
          paragraph: { spacing: { line: 276 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top:    convertInchesToTwip(1.0),
              bottom: convertInchesToTwip(1.0),
              left:   convertInchesToTwip(1.25),
              right:  convertInchesToTwip(1.25),
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: 'GUARDIAN POSSE  ·  ', bold: true, size: 16, color: GP_NAVY, font: 'Calibri' }),
                  new TextRun({ text: `${framework.badgeLabel}  ·  `, size: 16, color: GP_BLUE, font: 'Calibri' }),
                  new TextRun({ text: `${control.id} — ${control.title}`, size: 16, color: GP_GRAY, font: 'Calibri' }),
                ],
                alignment: AlignmentType.LEFT,
                border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
                spacing: { after: 60 },
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: `${docId}  ·  `, size: 16, color: GP_GRAY, font: 'Courier New' }),
                  new TextRun({ text: 'CONTROLLED — For Evidence Binder Use Only  ·  Page ', size: 16, color: GP_GRAY, font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, font: 'Calibri', color: GP_NAVY }),
                  new TextRun({ text: ' of ', size: 16, font: 'Calibri', color: GP_GRAY }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, font: 'Calibri', color: GP_NAVY }),
                ],
                alignment: AlignmentType.CENTER,
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
                spacing: { before: 60 },
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

// ── CMMC L2 Practice document ──────────────────────────────────────────────────

export async function buildCmmcEvidenceDoc(opts: CmmcPracticeDoc): Promise<Blob> {
  const { practice, mode } = opts;
  const docId = docNum('CMMC-L2', practice.id);
  const ts = nowIso();
  const hasGap = practice.gap !== undefined || practice.status === 'NOT_MET' || practice.status === 'PARTIAL';

  const children: (Paragraph | Table)[] = [
    // ── Cover ──────────────────────────────────────────────────────────────────
    ...buildCoverPage(
      `CMMC 2.0 Level ${practice.level}`,
      `NIST SP 800-171r2 · ${practice.domain} — ${practice.domainName}`,
      practice.id,
      practice.requirement,
      practice.status,
    ),

    // ── Section 1 — Document Control ──────────────────────────────────────────
    h1('1  Document Control'),
    defTable([
      ['Document Number',   docId],
      ['Framework',         'CMMC 2.0 (Cybersecurity Maturity Model Certification)'],
      ['Standard Reference',`NIST SP 800-171r2 — ${practice.ref}`],
      ['CMMC Level',        `Level ${practice.level}`],
      ['Domain',            `${practice.domain} — ${practice.domainName}`],
      ['Practice ID',       practice.id],
      ['Requirement',       practice.requirement],
      ['Compliance Status', statusLabel(practice.status), statusColor(practice.status)],
      ['SPRS Weight',       String(practice.sprsWeight)],
      ['Assessment Methods',practice.evidenceMethods.join(' · ')],
      ['Generated',         ts],
      ['Generated By',      'Guardian Posse AI Governance Evidence Platform'],
      ['Classification',    'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),

    // ── Section 2 — Requirement Statement ─────────────────────────────────────
    h1('2  Requirement Statement'),
    body(
      'The following requirement is drawn verbatim from NIST SP 800-171r2. ' +
      'Organizations must satisfy this requirement to achieve CMMC certification at the indicated level.'
    ),
    spacer(0),
    infoBox(`${practice.id} — ${practice.domainName}`, practice.requirement, GP_BLUE),
    spacer(1),

    // ── Section 3 — Platform Evidence ─────────────────────────────────────────
    h1('3  Platform Evidence'),
    body(
      'The following describes how the Guardian Posse platform provides evidence ' +
      'of compliance with this practice requirement.'
    ),
    spacer(0),
    body(practice.platformEvidence),
    spacer(0),
    ...(practice.evidenceArtifact
      ? [
          label('Evidence Artifact Reference'),
          mono(practice.evidenceArtifact, GP_BLUE),
          spacer(0),
        ]
      : []
    ),

    // ── Section 4 — GP Evidence Chain ─────────────────────────────────────────
    h1('4  GP Evidence Chain'),
    body(
      'Guardian Posse receipt primitives are CRTA-anchored and HMAC-keyed. ' +
      'Each receipt forms a tamper-evident chain independently verifiable by the assessor.'
    ),
    spacer(0),
    defTable([
      ['Chain Integrity',   'CRTA-anchored · HMAC-keyed · Tamper-evident'],
      ['Receipt Class',     'Compliance Evidence Receipt (CER)'],
      ['Domain Family',     `${practice.domain} — ${practice.domainName}`],
      ['Verifiability',     'Offline-verifiable via GP Verifier CLI — no cloud access required'],
    ]),
    spacer(1),

    // ── Section 5 — Assessment Methodology ────────────────────────────────────
    h1('5  Assessment Methodology'),
    body(
      `This practice is assessed using the following method${practice.evidenceMethods.length > 1 ? 's' : ''}: ` +
      practice.evidenceMethods.join(', ') + '. ' +
      'Descriptions of each method are provided below.'
    ),
    spacer(0),
    ...practice.evidenceMethods.map(m =>
      defTable([[m, METHOD_DESC[m] ?? m]])
    ),
    spacer(1),
  ];

  // ── Section 6 — Gap Analysis (conditional) ────────────────────────────────
  if (hasGap) {
    children.push(
      h1('6  Gap Analysis & POA&M'),
      body('The following gap has been identified for this practice:'),
      spacer(0),
    );
    if (practice.gap) {
      children.push(
        infoBox('Identified Gap', practice.gap, GP_AMBER),
        spacer(0),
      );
    }
    if (practice.poamMilestone) {
      children.push(
        infoBox('POA&M Milestone / Remediation Plan', practice.poamMilestone, GP_RED),
        spacer(0),
      );
    }
    children.push(spacer(1));
  }

  // ── Section 7 — Customer Guidance ─────────────────────────────────────────
  const custNum = hasGap ? '7' : '6';
  children.push(
    h1(`${custNum}  Customer Guidance`),
    body(
      'The following guidance is provided to organizations using the Guardian Posse ' +
      'platform as their system of record for CMMC evidence collection.'
    ),
    spacer(0),
    body(practice.customerGuidance),
    spacer(1),
  );

  // ── Section 8 — Attestation ────────────────────────────────────────────────
  const attNum = hasGap ? '8' : '7';
  children.push(
    h1(`${attNum}  Attestation`),
    body(
      'This evidence package was generated automatically by the Guardian Posse AI Governance ' +
      'Evidence Platform. The information reflects the platform\'s compliance posture mapping ' +
      'against NIST SP 800-171r2 practice requirements as defined in CMMC 2.0. This document ' +
      'does not constitute a formal C3PAO assessment opinion. Review and validation by a ' +
      'Certified Third-Party Assessment Organization (C3PAO) is required for DoD contract submission. ' +
      'Official SPRS scores must be submitted via PIEE following formal C3PAO assessment.'
    ),
    spacer(0),
    defTable([
      ['Document Number',     docId],
      ['Generation Timestamp',ts],
      ['Platform Version',    'Guardian Posse AI Governance Evidence Platform'],
      ['Seal Method',         'CRTA-anchored · HMAC-keyed'],
      ['Classification',      'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),
    new Paragraph({
      children: [
        new TextRun({
          text: 'GUARDIAN POSSE · Provable AI Governance · guardianposse.com',
          size: 16, color: GP_GRAY, font: 'Calibri', italic: true,
        }),
      ],
      alignment: AlignmentType.CENTER,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: 'CONFIDENTIAL — For Evidence Binder Use Only — Do Not Distribute',
          size: 16, color: GP_RED, font: 'Calibri', bold: true,
        }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { before: 60 },
    }),
  );

  const doc = new Document({
    numbering: { config: [] },
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 20, color: '1E293B' },
          paragraph: { spacing: { line: 276 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top:    convertInchesToTwip(1.0),
              bottom: convertInchesToTwip(1.0),
              left:   convertInchesToTwip(1.25),
              right:  convertInchesToTwip(1.25),
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: 'GUARDIAN POSSE  ·  ', bold: true, size: 16, color: GP_NAVY, font: 'Calibri' }),
                  new TextRun({ text: `CMMC 2.0 L${practice.level}  ·  `, size: 16, color: GP_BLUE, font: 'Calibri' }),
                  new TextRun({ text: `${practice.id} — ${practice.domain}`, size: 16, color: GP_GRAY, font: 'Calibri' }),
                ],
                alignment: AlignmentType.LEFT,
                border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
                spacing: { after: 60 },
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: `${docId}  ·  `, size: 16, color: GP_GRAY, font: 'Courier New' }),
                  new TextRun({ text: 'CONTROLLED — For Evidence Binder Use Only  ·  Page ', size: 16, color: GP_GRAY, font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, font: 'Calibri', color: GP_NAVY }),
                  new TextRun({ text: ' of ', size: 16, font: 'Calibri', color: GP_GRAY }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, font: 'Calibri', color: GP_NAVY }),
                ],
                alignment: AlignmentType.CENTER,
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
                spacing: { before: 60 },
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

// ── Public download trigger ────────────────────────────────────────────────────

export async function downloadEvidenceDoc(opts: EvidenceDocOptions, filename: string): Promise<void> {
  const blob = opts.kind === 'framework'
    ? await buildFrameworkEvidenceDoc(opts)
    : await buildCmmcEvidenceDoc(opts);

  const url = URL.createObjectURL(blob);
  const a   = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
