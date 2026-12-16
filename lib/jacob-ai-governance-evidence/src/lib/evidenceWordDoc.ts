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

/**
 * Safe artifact item for embedding in DOCX evidence sections.
 * Re-exported from EvidenceCollectionCard contract for use by builders.
 */
export interface ArtifactDocItem {
  filename: string;
  sourceType: string;
  sha256: string;
  collectedAt: string;
  description: string | null;
  state: 'accepted' | 'suggested';
}

export interface FrameworkControlDoc {
  kind: 'framework';
  framework: {
    referenceOnly?: boolean;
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
    status: 'MET' | 'PARTIAL' | 'OPEN-POAM' | 'N/A';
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
  /** Accepted and suggested collected-evidence items to include in DOCX */
  collectedEvidence?: ArtifactDocItem[];
}

export type EvidenceDocOptions = FrameworkControlDoc | CmmcPracticeDoc;

// ── Colour palette (docx hex — no leading #) ──────────────────────────────────

const GP_NAVY      = '0F172A';   // background headings
const GP_BLUE      = '1D4ED8';   // readable on white paper
const GP_GREEN     = '166534';   // MET
const GP_AMBER     = '92400E';   // PARTIAL
const GP_RED       = '991B1B';   // NOT_MET / OPEN-POAM
const GP_GRAY      = '475569';   // muted text
const GP_LIGHT     = 'F8FAFC';   // row shading
const GP_WHITE     = 'FFFFFF';
const GP_SLATE     = '475569';

// ── Helpers ────────────────────────────────────────────────────────────────────

function statusColor(status: string): string {
  if (status === 'MET' || status === 'INHERITED' || status === 'NA') return GP_GREEN;
  if (status === 'PARTIAL') return GP_AMBER;
  return GP_RED;
}

/** DOCX color values are opaque six-digit RGB hex strings (no # or alpha). */
function docxColor(value: string | undefined, fallback = GP_BLUE): string {
  const normalized = (value ?? '').trim().replace(/^#/, '');
  return /^[0-9a-f]{6}$/i.test(normalized) ? normalized.toUpperCase() : fallback;
}

/** Screen-brand accents may be too pale on paper. Keep at least 4.5:1 on white. */
export function reportTextColor(value: string | undefined): string {
  const color = docxColor(value, GP_NAVY);
  const channels = [0, 2, 4].map(offset => {
    const channel = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return 1.05 / (luminance + 0.05) >= 4.5 ? color : GP_NAVY;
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
        color: docxColor(options?.color, '1E293B'),
        italics: options?.italic,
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
      new TextRun({ text, size: 18, color: docxColor(color), font: 'Courier New' }),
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

// ── Collected evidence section builder ────────────────────────────────────────
//
// Produces a clearly-labelled section that lists:
//  • Accepted items in a green-accented table.
//  • Suggested/Needs-Review items in a separate amber-accented table.
//
// IMPORTANT: Static platform guidance is NOT represented as customer evidence.
// This section is only included when the caller passes collected items.

function buildCollectedEvidenceSection(
  items: ArtifactDocItem[],
  sectionNumber: string,
): Array<Paragraph | Table> {
  if (items.length === 0) return [];

  const accepted  = items.filter(it => it.state === 'accepted');
  const suggested = items.filter(it => it.state === 'suggested');

  const blocks: Array<Paragraph | Table> = [
    h1(`${sectionNumber}  Collected Evidence`),
    body(
      'The following evidence artifacts were collected and submitted by the operating organization ' +
      'through the Guardian Posse Evidence Hub. Accepted items have been reviewed and approved; ' +
      'items listed under "Needs Human Review" are pending reviewer sign-off. ' +
      'This section is distinct from platform implementation guidance — the items below ' +
      'are customer-owned artifacts, not GP platform evidence.',
    ),
    spacer(0),
  ];

  // ── Accepted items ─────────────────────────────────────────────────────────
  if (accepted.length > 0) {
    blocks.push(
      h3('Accepted Evidence Artifacts'),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
        rows: [
          // Header
          new TableRow({
            tableHeader: true,
            children: ['Filename', 'Source', 'SHA-256', 'Collected', 'Description'].map((h, i) =>
              new TableCell({
                width: { size: [30, 10, 16, 14, 30][i], type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.SOLID, color: '065F46', fill: '065F46' },
                margins: { top: 80, bottom: 80, left: 100, right: 60 },
                borders: THIN_BORDER,
                children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 17, color: GP_WHITE, font: 'Calibri' })] })],
              }),
            ),
          }),
          ...accepted.map((it, i) =>
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 30, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'F0FDF4' : GP_WHITE, fill: i % 2 === 0 ? 'F0FDF4' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.filename, size: 17, font: 'Calibri', color: GP_NAVY })] })],
                }),
                new TableCell({
                  width: { size: 10, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'F0FDF4' : GP_WHITE, fill: i % 2 === 0 ? 'F0FDF4' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.sourceType, size: 16, font: 'Calibri', color: GP_SLATE })] })],
                }),
                new TableCell({
                  width: { size: 16, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'F0FDF4' : GP_WHITE, fill: i % 2 === 0 ? 'F0FDF4' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.sha256, size: 14, font: 'Courier New', color: GP_BLUE })] })],
                }),
                new TableCell({
                  width: { size: 14, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'F0FDF4' : GP_WHITE, fill: i % 2 === 0 ? 'F0FDF4' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.collectedAt.slice(0, 10), size: 16, font: 'Calibri', color: GP_SLATE })] })],
                }),
                new TableCell({
                  width: { size: 30, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'F0FDF4' : GP_WHITE, fill: i % 2 === 0 ? 'F0FDF4' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 80 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.description ?? '—', size: 16, font: 'Calibri', color: GP_SLATE, italics: !it.description })] })],
                }),
              ],
            }),
          ),
        ],
      }),
      spacer(0),
    );
  }

  // ── Needs-review items ─────────────────────────────────────────────────────
  if (suggested.length > 0) {
    blocks.push(
      h3('Needs Human Review — Pending Approval'),
      body(
        'The following items have been submitted but not yet reviewed and approved. ' +
        'They should NOT be relied upon as final compliance evidence until accepted by an authorized reviewer.',
      ),
      spacer(0),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
        rows: [
          new TableRow({
            tableHeader: true,
            children: ['Filename', 'Source', 'SHA-256', 'Collected', 'Description'].map((h, i) =>
              new TableCell({
                width: { size: [30, 10, 16, 14, 30][i], type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.SOLID, color: 'B45309', fill: 'B45309' },
                margins: { top: 80, bottom: 80, left: 100, right: 60 },
                borders: THIN_BORDER,
                children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 17, color: GP_WHITE, font: 'Calibri' })] })],
              }),
            ),
          }),
          ...suggested.map((it, i) =>
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 30, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'FFFBEB' : GP_WHITE, fill: i % 2 === 0 ? 'FFFBEB' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.filename, size: 17, font: 'Calibri', color: GP_NAVY })] })],
                }),
                new TableCell({
                  width: { size: 10, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'FFFBEB' : GP_WHITE, fill: i % 2 === 0 ? 'FFFBEB' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.sourceType, size: 16, font: 'Calibri', color: GP_SLATE })] })],
                }),
                new TableCell({
                  width: { size: 16, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'FFFBEB' : GP_WHITE, fill: i % 2 === 0 ? 'FFFBEB' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.sha256, size: 14, font: 'Courier New', color: GP_AMBER })] })],
                }),
                new TableCell({
                  width: { size: 14, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'FFFBEB' : GP_WHITE, fill: i % 2 === 0 ? 'FFFBEB' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 60 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.collectedAt.slice(0, 10), size: 16, font: 'Calibri', color: GP_SLATE })] })],
                }),
                new TableCell({
                  width: { size: 30, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? 'FFFBEB' : GP_WHITE, fill: i % 2 === 0 ? 'FFFBEB' : GP_WHITE },
                  margins: { top: 60, bottom: 60, left: 80, right: 80 },
                  borders: THIN_BORDER,
                  children: [new Paragraph({ children: [new TextRun({ text: it.description ?? '—', size: 16, font: 'Calibri', color: GP_SLATE, italics: !it.description })] })],
                }),
              ],
            }),
          ),
        ],
      }),
      spacer(0),
    );
  }

  blocks.push(spacer(1));
  return blocks;
}

// ── Tinted info box ────────────────────────────────────────────────────────────

function infoBox(heading: string, text: string, color: string): Table {
  const safeColor = docxColor(color);
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top:    { style: BorderStyle.SINGLE, size: 12, color: safeColor },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      left:   { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
      right:  { style: BorderStyle.NONE, size: 0, color: GP_WHITE },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: NO_BORDER,
            // DOCX does not support CSS-style 8-digit hex alpha values.
            shading: { type: ShadingType.SOLID, color: GP_LIGHT, fill: GP_LIGHT },
            margins: { top: 120, bottom: 120, left: 180, right: 180 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: heading, bold: true, size: 20, color: safeColor, font: 'Calibri' })],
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
                children: [new TextRun({ text: value, size: 18, color: docxColor(valueColor, '1E293B'), font: 'Calibri' })],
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
  if (framework.referenceOnly) return buildReferenceMappingDoc(framework, [{
    ...family, controls: [control],
  }], { [control.id]: poamNotes }, 'Retained control reference');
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
          size: 16, color: GP_GRAY, font: 'Calibri', italics: true,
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

    // ── Section 3 — Platform Implementation Guidance ──────────────────────────
    h1('3  Platform Implementation Guidance'),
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

  // ── Section 7 (or 6 if no gap) — Collected Evidence (conditional) ─────────
  let sectionCounter = hasGap ? 7 : 6;
  const collectedItems = opts.collectedEvidence ?? [];
  if (collectedItems.length > 0) {
    children.push(
      ...buildCollectedEvidenceSection(collectedItems, String(sectionCounter)),
    );
    sectionCounter++;
  }

  // ── Customer Guidance ─────────────────────────────────────────────────────
  const custNum = String(sectionCounter++);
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

  // ── Attestation ────────────────────────────────────────────────────────────
  const attNum = String(sectionCounter);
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
          size: 16, color: GP_GRAY, font: 'Calibri', italics: true,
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

// ── DOCX filename / blob helpers ───────────────────────────────────────────────

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Sanitise a user-supplied filename so it is safe to use as a download attribute.
 * Strips path separators, null bytes, and trailing dots/spaces, then ensures a
 * .docx extension (case-insensitive).  Falls back to the provided default.
 */
export function safeDocxFilename(raw: string, fallback = 'evidence.docx'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  // Strip path separators and null bytes
  let name = raw.replace(/[/\\:*?"<>|\x00]/g, '-').trim();
  // Collapse runs of dashes/spaces
  name = name.replace(/[-\s]{2,}/g, '-');
  // Strip leading/trailing dots and spaces
  name = name.replace(/^[.\s-]+|[.\s-]+$/g, '');
  if (!name) return fallback;
  // Ensure .docx extension (case-insensitive)
  if (!/\.docx$/i.test(name)) name = name + '.docx';
  return name;
}

/**
 * Validate that a Blob is a structurally plausible OOXML Word package.
 * Returns `{ ok: true }` or `{ ok: false, reason: string }`.
 */
export async function validateDocxBlob(blob: Blob): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!blob || blob.size < 4) {
    return { ok: false, reason: `Blob is empty or too small (${blob?.size ?? 0} bytes)` };
  }
  // ZIP files begin with PK\x03\x04 (bytes 50 4B 03 04)
  const header = await blob.slice(0, 4).arrayBuffer();
  const bytes  = new Uint8Array(header);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4B || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    return { ok: false, reason: 'Blob does not have a valid ZIP/DOCX PK signature' };
  }

  const packageBytes = new Uint8Array(await blob.arrayBuffer());
  // A normal ZIP package ends with an End of Central Directory record. Search
  // the final 65,557 bytes (maximum ZIP comment plus the fixed EOCD record).
  let hasEndOfCentralDirectory = false;
  const searchStart = Math.max(0, packageBytes.length - 65_557);
  for (let i = packageBytes.length - 22; i >= searchStart; i--) {
    if (
      packageBytes[i] === 0x50 &&
      packageBytes[i + 1] === 0x4B &&
      packageBytes[i + 2] === 0x05 &&
      packageBytes[i + 3] === 0x06
    ) {
      hasEndOfCentralDirectory = true;
      break;
    }
  }
  if (!hasEndOfCentralDirectory) {
    return { ok: false, reason: 'DOCX ZIP central directory is missing or incomplete' };
  }

  // OOXML package part names are present unencrypted in ZIP local/central
  // headers. Requiring these three core parts rejects generic or truncated ZIPs.
  const packageText = new TextDecoder('latin1').decode(packageBytes);
  const requiredParts = ['[Content_Types].xml', '_rels/.rels', 'word/document.xml'];
  const missingPart = requiredParts.find(part => !packageText.includes(part));
  if (missingPart) {
    return { ok: false, reason: `DOCX package is missing required OOXML part: ${missingPart}` };
  }
  return { ok: true };
}

// ── Public download trigger ────────────────────────────────────────────────────

/**
 * Create a typed DOCX Blob URL and trigger a download anchor.
 * - Forces application/vnd.openxmlformats-officedocument.wordprocessingml.document MIME.
 * - Sanitises the filename via safeDocxFilename.
 * - Appends anchor to body, clicks it, removes it immediately, then delays URL
 *   revocation by 10 s so Safari / WKWebView embedded previews can consume it
 *   before the handle is invalidated.
 * - Throws if the blob fails PK-signature validation.
 */
export async function triggerDownload(blob: Blob, filename: string): Promise<void> {
  const validation = await validateDocxBlob(blob);
  if (!validation.ok) throw new Error(`DOCX validation failed: ${validation.reason}`);

  const safeBlob = new Blob([blob], { type: DOCX_MIME });
  const url  = URL.createObjectURL(safeBlob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = safeDocxFilename(filename);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revocation — Safari / embedded WebViews need time to open the object URL
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function downloadEvidenceDoc(opts: EvidenceDocOptions, filename: string): Promise<void> {
  const blob = opts.kind === 'framework'
    ? await buildFrameworkEvidenceDoc(opts)
    : await buildCmmcEvidenceDoc(opts);
  await triggerDownload(blob, filename);
}

// ═══════════════════════════════════════════════════════════════════════════════
// BINDER TOOLS — consolidated, checklist, and focus-package builders
// ═══════════════════════════════════════════════════════════════════════════════

// ── Shared control/practice shapes used by binder builders ────────────────────

export interface BinderControl {
  id: string;
  title: string;
  status: 'MET' | 'PARTIAL' | 'OPEN-POAM' | 'N/A';
  mechanism: string;
  gpReceipt: string;
  artifact: string;
  poamId?: string;
}

export interface BinderFamily {
  abbrev: string;
  name: string;
  controls: BinderControl[];
}

export interface BinderFramework {
  referenceOnly?: boolean;
  id: string;
  name: string;
  version: string;
  badgeLabel: string;
  accentColor: string;
  asOfDate?: string;
  families: BinderFamily[];
}

/** Reference exports preserve recorded text without the normal implementation/attestation boilerplate. */
async function buildReferenceMappingDoc(
  fw: { name: string; version: string; asOfDate?: string },
  families: Array<{ abbrev: string; name: string; controls: Array<{ id: string; title: string; status: string; mechanism: string; gpReceipt: string; artifact: string }> }>,
  notes: Record<string, string[]>,
  title: string,
): Promise<Blob> {
  const children: Array<Paragraph | Table> = [
    h1(title), body(`${fw.name} · ${fw.version}`),
    body('RETAINED REFERENCE ONLY. This is not accepted customer evidence, an assessment finding, a certification, or a FedRAMP program decision. All recorded status and mechanism text is preserved historical mapping content, not verified implementation. No compliance attestation is included.'),
    body('Recheck current FedRAMP rules, pathway, applicable dates, actual offering boundary, objectives and customer-specific evidence before reuse. Official references: https://www.fedramp.gov/2026/ and https://www.fedramp.gov/legacy/ . No automatic 2026 conversion has been performed.'),
    body(`Recorded mapping date: ${fw.asOfDate ?? 'Not established'}. Export generated: ${nowIso()}; generation is not a new review.`),
  ];
  for (const family of families) {
    children.push(h1(`${family.abbrev} — ${family.name}`));
    for (const control of family.controls) children.push(
      h3(`☐ ${control.id} — ${control.title}`),
      body(`Recorded mapping status (not a customer finding): ${control.status}`),
      body(`Recorded mechanism claim — requires verification: ${control.mechanism}`),
      body(`Referenced receipt primitive: ${control.gpReceipt}`),
      body(`Proposed/referenced artifact: ${control.artifact}`),
      ...((notes[control.id] ?? []).map(note => body(`Retained note: ${note}`))),
      body('Human review: applicability ___ / objective and source edition ___ / actual evidence and owner ___ / review date ___ / conclusion ___'),
    );
  }
  return Packer.toBlob(new Document({ sections: [{ children }] }));
}

export interface BinderCmmcPractice {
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
  /** Collected evidence items to include in DOCX evidence sections */
  collectedEvidence?: ArtifactDocItem[];
}

// ── Compact control block (1 control per page inside the consolidated binder) ──

function compactControlBlock(
  ctrl: BinderControl,
  familyAbbrev: string,
  accent: string,
  poamNotesForCtrl: string[],
): Array<Paragraph | Table> {
  const sColor = statusColor(ctrl.status);
  const sLabel = ctrl.status === 'MET' ? '✓ MET'
    : ctrl.status === 'PARTIAL' ? '⚠ PARTIAL'
    : '⚑ OPEN POA&M';

  const blocks: Array<Paragraph | Table> = [
    // ── Control header bar ─────────────────────────────────────────────────
    new Paragraph({
      children: [
        new TextRun({ text: `${ctrl.id}`, bold: true, size: 28, color: reportTextColor(accent), font: 'Courier New' }),
        new TextRun({ text: '  ·  ', size: 24, color: GP_GRAY, font: 'Calibri' }),
        new TextRun({ text: ctrl.title, bold: true, size: 24, color: GP_NAVY, font: 'Calibri' }),
        new TextRun({ text: '   ', size: 24, font: 'Calibri' }),
        new TextRun({ text: sLabel, bold: true, size: 20, color: sColor, font: 'Calibri' }),
      ],
      spacing: { before: 0, after: 80 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: docxColor(accent) } },
    }),
    spacer(0),

    // ── Mechanism ──────────────────────────────────────────────────────────
    label('Implementation Mechanism'),
    body(ctrl.mechanism),
    spacer(0),

    // ── Receipt + Artifact (inline table) ─────────────────────────────────
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 22, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.SOLID, color: 'F1F5F9', fill: 'F1F5F9' },
              margins: { top: 60, bottom: 60, left: 100, right: 60 },
              borders: THIN_BORDER,
              children: [new Paragraph({ children: [new TextRun({ text: 'GP Receipt', bold: true, size: 17, color: GP_NAVY, font: 'Calibri' })] })],
            }),
            new TableCell({
              width: { size: 28, type: WidthType.PERCENTAGE },
              margins: { top: 60, bottom: 60, left: 100, right: 60 },
              borders: THIN_BORDER,
              children: [new Paragraph({ children: [new TextRun({ text: ctrl.gpReceipt, size: 17, color: GP_BLUE, font: 'Courier New', bold: true })] })],
            }),
            new TableCell({
              width: { size: 15, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.SOLID, color: 'F1F5F9', fill: 'F1F5F9' },
              margins: { top: 60, bottom: 60, left: 100, right: 60 },
              borders: THIN_BORDER,
              children: [new Paragraph({ children: [new TextRun({ text: 'Artifact', bold: true, size: 17, color: GP_NAVY, font: 'Calibri' })] })],
            }),
            new TableCell({
              width: { size: 35, type: WidthType.PERCENTAGE },
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              borders: THIN_BORDER,
              children: [new Paragraph({ children: [new TextRun({ text: ctrl.artifact, size: 16, color: '334155', font: 'Calibri' })] })],
            }),
          ],
        }),
      ],
    }),
    spacer(0),
  ];

  // Gap / POAM block
  if (ctrl.status !== 'MET') {
    blocks.push(
      infoBox(
        ctrl.status === 'OPEN-POAM' ? `OPEN POA&M${ctrl.poamId ? ` — ${ctrl.poamId}` : ''}` : 'PARTIAL — Implementation Incomplete',
        ctrl.status === 'OPEN-POAM'
          ? 'Remediation in progress. See POA&M register for milestone and responsible party.'
          : 'Control is partially implemented. Policy documentation or organisational process may be incomplete.',
        ctrl.status === 'OPEN-POAM' ? GP_AMBER : GP_RED,
      ),
      spacer(0),
    );
  }

  // POAM closure notes
  if (poamNotesForCtrl.length > 0) {
    blocks.push(label('POA&M Closure Notes'));
    poamNotesForCtrl.forEach((note, i) => {
      const [ts2, ...rest] = note.split(' — ');
      const noteText = rest.join(' — ') || note;
      const dateStr  = ts2 ? (() => { try { return new Date(ts2).toLocaleString(); } catch { return ts2; } })() : '';
      blocks.push(new Paragraph({
        children: [
          new TextRun({ text: `${i + 1}.  `, bold: true, size: 16, font: 'Calibri', color: GP_NAVY }),
          ...(dateStr ? [new TextRun({ text: `[${dateStr}]  `, size: 15, color: GP_GRAY, font: 'Courier New' })] : []),
          new TextRun({ text: noteText, size: 16, font: 'Calibri', color: '1E293B' }),
        ],
        spacing: { before: 60, after: 60 },
        indent: { left: convertInchesToTwip(0.2) },
      }));
    });
    blocks.push(spacer(0));
  }

  // Physical artifact note
  blocks.push(
    new Paragraph({
      children: [
        new TextRun({ text: '[ INSERT PHYSICAL ARTIFACT / SCREENSHOT / EVIDENCE BELOW THIS PAGE ]', size: 16, color: 'CBD5E1', font: 'Calibri', italics: true }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { before: 240 },
    }),
    pageBreak(),
  );

  return blocks;
}

// ── Family divider page ────────────────────────────────────────────────────────

function familyDividerPage(family: BinderFamily, accent: string): Array<Paragraph | Table> {
  const total   = family.controls.length;
  const met     = family.controls.filter(c => c.status === 'MET').length;
  const partial = family.controls.filter(c => c.status === 'PARTIAL').length;
  const poam    = family.controls.filter(c => c.status === 'OPEN-POAM').length;
  const score   = total > 0 ? Math.round((met / total) * 100) : 0;

  return [
    spacer(3),
    new Paragraph({
      children: [new TextRun({ text: family.abbrev, bold: true, size: 120, color: reportTextColor(accent), font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
    }),
    new Paragraph({
      children: [new TextRun({ text: family.name, bold: true, size: 36, color: GP_NAVY, font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 160 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `${score}% compliant  ·  `, bold: true, size: 24, color: score >= 95 ? GP_GREEN : score >= 80 ? GP_AMBER : GP_RED, font: 'Calibri' }),
        new TextRun({ text: `${met} MET`, size: 22, color: GP_GREEN, font: 'Calibri' }),
        partial > 0 ? new TextRun({ text: `  ·  ${partial} PARTIAL`, size: 22, color: GP_AMBER, font: 'Calibri' }) : new TextRun({ text: '' }),
        poam > 0    ? new TextRun({ text: `  ·  ${poam} OPEN POA&M`, size: 22, color: GP_RED, font: 'Calibri' })  : new TextRun({ text: '' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 240 },
    }),
    hr(),
    spacer(0),
    // Control listing
    ...family.controls.map(ctrl => new Paragraph({
      children: [
        new TextRun({ text: `${ctrl.id.padEnd(12)}`, size: 18, color: reportTextColor(accent), font: 'Courier New', bold: true }),
        new TextRun({ text: `${ctrl.title.padEnd(42).slice(0, 42)}`, size: 18, color: GP_NAVY, font: 'Calibri' }),
        new TextRun({ text: `  ${ctrl.status === 'MET' ? '✓ MET' : ctrl.status === 'PARTIAL' ? '⚠ PARTIAL' : '⚑ POA&M'}`, size: 18, color: statusColor(ctrl.status), font: 'Calibri', bold: true }),
      ],
      spacing: { before: 40, after: 40 },
      indent: { left: convertInchesToTwip(0.5) },
    })),
    pageBreak(),
  ];
}

// ── Binder cover page ─────────────────────────────────────────────────────────

function binderCoverPage(
  fw: BinderFramework,
  total: number, met: number, partial: number, poam: number,
  subtitle: string,
): Array<Paragraph | Table> {
  const score = total > 0 ? Math.round((met / total) * 100) : 0;
  const ts    = new Date().toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });

  return [
    spacer(2),
    new Paragraph({
      children: [new TextRun({ text: 'GUARDIAN POSSE', bold: true, size: 56, color: GP_NAVY, font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
    }),
    new Paragraph({
      children: [new TextRun({ text: 'AI Governance Evidence Platform', size: 28, color: GP_BLUE, font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
    }),
    hr(),
    new Paragraph({
      children: [new TextRun({ text: subtitle.toUpperCase(), bold: true, size: 32, color: GP_NAVY, font: 'Calibri', characterSpacing: 25 })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 320, after: 120 },
    }),
    new Paragraph({
      children: [new TextRun({ text: fw.badgeLabel, bold: true, size: 28, color: reportTextColor(fw.accentColor), font: 'Courier New' })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
    }),
    new Paragraph({
      children: [new TextRun({ text: fw.name, size: 26, color: GP_GRAY, font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
    }),
    new Paragraph({
      children: [new TextRun({ text: fw.version, size: 20, color: GP_GRAY, font: 'Calibri', italics: true })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
    }),
    hr(),
    spacer(1),
    defTable([
      ['Total Controls', String(total)],
      ['MET', `${met} (${score}%)`, GP_GREEN],
      ['PARTIAL', String(partial), partial > 0 ? GP_AMBER : GP_GRAY],
      ['OPEN POA&M', String(poam), poam > 0 ? GP_RED : GP_GRAY],
      ['Posture Score', `${score}%`, score >= 95 ? GP_GREEN : score >= 80 ? GP_AMBER : GP_RED],
      ['Evidence As Of', fw.asOfDate ?? new Date().toLocaleDateString()],
      ['Generated', ts],
      ['Classification', 'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),
    new Paragraph({
      children: [new TextRun({ text: 'CONFIDENTIAL — For Evidence Binder Use Only — Do Not Distribute', size: 18, color: GP_RED, font: 'Calibri', bold: true })],
      alignment: AlignmentType.CENTER,
    }),
    pageBreak(),
  ];
}

// ── Evidence Index Table (quick-reference, goes right after cover) ────────────

function evidenceIndexTable(fw: BinderFramework): Array<Paragraph | Table> {
  const allRows: TableRow[] = [];

  fw.families.forEach(fam => {
    // Family header row
    allRows.push(new TableRow({
      tableHeader: true,
      children: [
        new TableCell({
          columnSpan: 5,
          shading: { type: ShadingType.SOLID, color: '0F172A', fill: '0F172A' },
          margins: { top: 80, bottom: 80, left: 140, right: 140 },
          borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: NO_BORDER.left, right: NO_BORDER.right },
          children: [new Paragraph({
            children: [
              new TextRun({ text: `${fam.abbrev}  `, bold: true, size: 18, color: GP_WHITE, font: 'Courier New' }),
              new TextRun({ text: fam.name, bold: true, size: 18, color: GP_WHITE, font: 'Calibri' }),
            ],
          })],
        }),
      ],
    }));

    // Control rows
    fam.controls.forEach((ctrl, i) => {
      allRows.push(new TableRow({
        children: [
          new TableCell({
            width: { size: 14, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' },
            margins: { top: 60, bottom: 60, left: 100, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.id, size: 16, color: GP_BLUE, font: 'Courier New', bold: true })] })],
          }),
          new TableCell({
            width: { size: 28, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.title, size: 16, font: 'Calibri', color: GP_NAVY })] })],
          }),
          new TableCell({
            width: { size: 14, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.status, size: 16, font: 'Calibri', bold: true, color: statusColor(ctrl.status) })] })],
          }),
          new TableCell({
            width: { size: 14, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.gpReceipt, size: 15, font: 'Courier New', color: GP_BLUE })] })],
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' },
            margins: { top: 60, bottom: 60, left: 80, right: 100 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.artifact.slice(0, 80), size: 15, font: 'Calibri', color: GP_SLATE })] })],
          }),
        ],
      }));
    });
  });

  return [
    h1('Evidence Index'),
    body('Quick-reference table of all controls, their compliance status, receipt primitive, and primary artifact. Use as the binder table of contents.'),
    spacer(0),
    // Column header row
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
      rows: [
        new TableRow({
          tableHeader: true,
          children: ['Control ID', 'Title', 'Status', 'GP Receipt', 'Primary Artifact'].map((h, i) => new TableCell({
            width: { size: [14, 28, 14, 14, 30][i], type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: '1E293B', fill: '1E293B' },
            margins: { top: 80, bottom: 80, left: 100, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 17, color: GP_WHITE, font: 'Calibri' })] })],
          })),
        }),
        ...allRows,
      ],
    }),
    pageBreak(),
  ];
}

// ── POAM Register (appended to binder if open items exist) ────────────────────

function poamRegisterSection(fw: BinderFramework, poamNotes: Record<string, string[]>): Array<Paragraph | Table> {
  const openControls = fw.families.flatMap(f =>
    f.controls.filter(c => c.status === 'PARTIAL' || c.status === 'OPEN-POAM')
      .map(c => ({ ctrl: c, family: f }))
  );
  if (openControls.length === 0) return [];

  const rows = openControls.map(({ ctrl, family }, i) => new TableRow({
    children: [
      new TableCell({
        width: { size: 10, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FFFBEB', fill: i % 2 === 0 ? GP_WHITE : 'FFFBEB' },
        margins: { top: 60, bottom: 60, left: 100, right: 60 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: ctrl.id, size: 16, color: GP_BLUE, font: 'Courier New', bold: true })] })],
      }),
      new TableCell({
        width: { size: 14, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FFFBEB', fill: i % 2 === 0 ? GP_WHITE : 'FFFBEB' },
        margins: { top: 60, bottom: 60, left: 80, right: 60 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: ctrl.title, size: 15, font: 'Calibri', color: GP_NAVY })] })],
      }),
      new TableCell({
        width: { size: 9, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FFFBEB', fill: i % 2 === 0 ? GP_WHITE : 'FFFBEB' },
        margins: { top: 60, bottom: 60, left: 80, right: 60 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: ctrl.status, size: 15, font: 'Calibri', bold: true, color: statusColor(ctrl.status) })] })],
      }),
      new TableCell({
        width: { size: 9, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FFFBEB', fill: i % 2 === 0 ? GP_WHITE : 'FFFBEB' },
        margins: { top: 60, bottom: 60, left: 80, right: 60 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: ctrl.poamId ?? '—', size: 15, font: 'Courier New', color: GP_AMBER })] })],
      }),
      new TableCell({
        width: { size: 22, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FFFBEB', fill: i % 2 === 0 ? GP_WHITE : 'FFFBEB' },
        margins: { top: 60, bottom: 60, left: 80, right: 60 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: ctrl.mechanism.slice(0, 100) + (ctrl.mechanism.length > 100 ? '…' : ''), size: 14, font: 'Calibri', color: GP_SLATE })] })],
      }),
      new TableCell({
        width: { size: 20, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FFFBEB', fill: i % 2 === 0 ? GP_WHITE : 'FFFBEB' },
        margins: { top: 60, bottom: 60, left: 80, right: 60 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: (poamNotes[ctrl.id] ?? []).length > 0 ? poamNotes[ctrl.id].join(' | ').slice(0, 120) : '—', size: 14, font: 'Calibri', color: '334155' })] })],
      }),
      new TableCell({
        width: { size: 16, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'FFFBEB', fill: i % 2 === 0 ? GP_WHITE : 'FFFBEB' },
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: '', size: 14, font: 'Calibri' })] })],
      }),
    ],
  }));

  return [
    pageBreak(),
    h1('POA&M Register'),
    body(`${openControls.length} control${openControls.length !== 1 ? 's' : ''} require remediation. This register summarises each open item for the remediation team and provides space for scheduling.`),
    spacer(0),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
      rows: [
        new TableRow({
          tableHeader: true,
          children: ['Control', 'Title', 'Status', 'POA&M ID', 'Gap Summary', 'Closure Notes', 'Target Date'].map((h, i) => new TableCell({
            width: { size: [10, 14, 9, 9, 22, 20, 16][i], type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: 'D97706', fill: 'D97706' },
            margins: { top: 80, bottom: 80, left: 100, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 17, color: GP_WHITE, font: 'Calibri' })] })],
          })),
        }),
        ...rows,
      ],
    }),
    spacer(1),
  ];
}

// ── Binder attestation section ─────────────────────────────────────────────────

function binderAttestation(fw: BinderFramework): Array<Paragraph | Table> {
  const ts    = nowIso();
  const docId = `GP-BDR-${fw.id.toUpperCase()}-${new Date().toISOString().slice(0,10).replace(/-/g,'')}`;
  return [
    pageBreak(),
    h1('Attestation'),
    body(
      'This Complete Evidence Binder was generated automatically by the Guardian Posse AI Governance ' +
      'Evidence Platform. It represents a point-in-time snapshot of the platform\'s compliance posture ' +
      'mapping as of the date shown below. This document does not constitute a formal assessment opinion. ' +
      'Assessor validation by a qualified third-party assessor or C3PAO is required for regulatory submission.'
    ),
    spacer(0),
    defTable([
      ['Binder Document Number', docId],
      ['Framework', `${fw.name} — ${fw.version}`],
      ['Badge', fw.badgeLabel],
      ['Generated', ts],
      ['Platform', 'Guardian Posse AI Governance Evidence Platform'],
      ['Seal Method', 'CRTA-anchored · HMAC-keyed'],
      ['Classification', 'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),
    // Signature block
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: NO_BORDER.left, right: NO_BORDER.right },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 48, type: WidthType.PERCENTAGE },
              borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: NO_BORDER.left, right: NO_BORDER.right },
              margins: { top: 120, bottom: 280, left: 0, right: 60 },
              children: [
                new Paragraph({ children: [new TextRun({ text: 'Assessor Signature', size: 16, font: 'Calibri', color: GP_GRAY })] }),
                spacer(0),
                new Paragraph({ children: [new TextRun({ text: '_______________________________________', size: 16, font: 'Calibri', color: 'CBD5E1' })], spacing: { before: 200 } }),
              ],
            }),
            new TableCell({
              width: { size: 4, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              children: [new Paragraph({ children: [] })],
            }),
            new TableCell({
              width: { size: 48, type: WidthType.PERCENTAGE },
              borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: NO_BORDER.left, right: NO_BORDER.right },
              margins: { top: 120, bottom: 280, left: 60, right: 0 },
              children: [
                new Paragraph({ children: [new TextRun({ text: 'Date of Assessment', size: 16, font: 'Calibri', color: GP_GRAY })] }),
                spacer(0),
                new Paragraph({ children: [new TextRun({ text: '_______________________________________', size: 16, font: 'Calibri', color: 'CBD5E1' })], spacing: { before: 200 } }),
              ],
            }),
          ],
        }),
      ],
    }),
    spacer(0),
    new Paragraph({
      children: [new TextRun({ text: 'GUARDIAN POSSE · Provable AI Governance · guardianposse.com', size: 16, color: GP_GRAY, font: 'Calibri', italics: true })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 120 },
    }),
    new Paragraph({
      children: [new TextRun({ text: 'CONFIDENTIAL — For Evidence Binder Use Only — Do Not Distribute', size: 16, color: GP_RED, font: 'Calibri', bold: true })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 60 },
    }),
  ];
}

// ── buildFrameworkBinderDoc ────────────────────────────────────────────────────

export async function buildFrameworkBinderDoc(
  fw: BinderFramework,
  poamNotes: Record<string, string[]>,
  filter?: 'ALL' | 'PARTIAL' | 'OPEN-POAM',
): Promise<Blob> {
  const filterLabel = filter === 'PARTIAL' ? 'PARTIAL Controls Focus Package'
    : filter === 'OPEN-POAM' ? 'Open POA&M Remediation Package'
    : 'Complete Evidence Binder';

  const filteredFw: BinderFramework = {
    ...fw,
    families: fw.families.map(fam => ({
      ...fam,
      controls: filter === 'ALL' || !filter
        ? fam.controls
        : fam.controls.filter(c => c.status === filter),
    })).filter(fam => fam.controls.length > 0),
  };

  const allControls = filteredFw.families.flatMap(f => f.controls);
  if (fw.referenceOnly) return buildReferenceMappingDoc(fw, filteredFw.families, poamNotes, `Retained reference mapping — ${filterLabel}`);
  const total   = allControls.length;
  const met     = allControls.filter(c => c.status === 'MET').length;
  const partial = allControls.filter(c => c.status === 'PARTIAL').length;
  const poam    = allControls.filter(c => c.status === 'OPEN-POAM').length;

  const children: Array<Paragraph | Table> = [
    ...binderCoverPage(filteredFw, total, met, partial, poam, filterLabel),
    ...evidenceIndexTable(filteredFw),
  ];

  filteredFw.families.forEach(fam => {
    children.push(...familyDividerPage(fam, fw.accentColor));
    fam.controls.forEach(ctrl => {
      children.push(...compactControlBlock(ctrl, fam.abbrev, fw.accentColor, poamNotes[ctrl.id] ?? []));
    });
  });

  if (partial > 0 || poam > 0) {
    children.push(...poamRegisterSection(filteredFw, poamNotes));
  }

  children.push(...binderAttestation(filteredFw));

  const docId = `GP-BDR-${fw.id.toUpperCase()}-${new Date().toISOString().slice(0,10).replace(/-/g,'')}`;

  const doc = new Document({
    numbering: { config: [] },
    styles: { default: { document: { run: { font: 'Calibri', size: 20, color: '1E293B' }, paragraph: { spacing: { line: 276 } } } } },
    sections: [{
      properties: { page: { margin: { top: convertInchesToTwip(1.0), bottom: convertInchesToTwip(1.0), left: convertInchesToTwip(1.25), right: convertInchesToTwip(1.25) } } },
      headers: {
        default: new Header({
          children: [new Paragraph({
            children: [
              new TextRun({ text: 'GUARDIAN POSSE  ·  ', bold: true, size: 16, color: GP_NAVY, font: 'Calibri' }),
              new TextRun({ text: `${fw.badgeLabel}  ·  `, size: 16, color: GP_BLUE, font: 'Calibri' }),
              new TextRun({ text: filterLabel, size: 16, color: GP_GRAY, font: 'Calibri' }),
            ],
            alignment: AlignmentType.LEFT,
            border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
            spacing: { after: 60 },
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            children: [
              new TextRun({ text: `${docId}  ·  `, size: 16, color: GP_GRAY, font: 'Courier New' }),
              new TextRun({ text: 'CONTROLLED · Page ', size: 16, color: GP_GRAY, font: 'Calibri' }),
              new TextRun({ children: [PageNumber.CURRENT], size: 16, font: 'Calibri', color: GP_NAVY }),
              new TextRun({ text: ' of ', size: 16, font: 'Calibri', color: GP_GRAY }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, font: 'Calibri', color: GP_NAVY }),
            ],
            alignment: AlignmentType.CENTER,
            border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
            spacing: { before: 60 },
          })],
        }),
      },
      children,
    }],
  });

  return Packer.toBlob(doc);
}

// ── buildFrameworkChecklistDoc ─────────────────────────────────────────────────

export async function buildFrameworkChecklistDoc(fw: BinderFramework): Promise<Blob> {
  if (fw.referenceOnly) return buildReferenceMappingDoc(fw, fw.families, {}, 'Draft review checklist — retained reference mappings');
  const allControls = fw.families.flatMap(f => f.controls);
  const total   = allControls.length;
  const met     = allControls.filter(c => c.status === 'MET').length;
  const score   = total > 0 ? Math.round((met / total) * 100) : 0;
  const ts      = new Date().toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
  const docId   = `GP-CKL-${fw.id.toUpperCase()}-${new Date().toISOString().slice(0,10).replace(/-/g,'')}`;

  const colHeaders = ['☐', 'Control ID', 'Title', 'Status', 'Receipt / Artifact', 'Date Reviewed', 'Reviewer', 'Notes'];
  const colWidths  = [3, 11, 26, 9, 24, 11, 9, 7];

  const tableRows: TableRow[] = [
    // Column header
    new TableRow({
      tableHeader: true,
      children: colHeaders.map((h, i) => new TableCell({
        width: { size: colWidths[i], type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: '0F172A', fill: '0F172A' },
        margins: { top: 80, bottom: 80, left: 80, right: 40 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 16, color: GP_WHITE, font: 'Calibri' })] })],
      })),
    }),
  ];

  fw.families.forEach(fam => {
    const famMet   = fam.controls.filter(c => c.status === 'MET').length;
    const famScore = fam.controls.length > 0 ? Math.round((famMet / fam.controls.length) * 100) : 0;

    // Family header row
    tableRows.push(new TableRow({
      children: [new TableCell({
        columnSpan: 8,
        shading: { type: ShadingType.SOLID, color: '1E293B', fill: '1E293B' },
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        borders: THIN_BORDER,
        children: [new Paragraph({
          children: [
            new TextRun({ text: `${fam.abbrev}  `, bold: true, size: 17, color: GP_WHITE, font: 'Courier New' }),
            new TextRun({ text: fam.name, bold: true, size: 17, color: GP_WHITE, font: 'Calibri' }),
            new TextRun({ text: `   ${famScore}% · ${famMet}/${fam.controls.length} MET`, size: 16, color: famScore >= 95 ? '34D399' : famScore >= 80 ? 'FBBF24' : 'F87171', font: 'Calibri' }),
          ],
        })],
      })],
    }));

    fam.controls.forEach((ctrl, i) => {
      const isOpen = ctrl.status === 'PARTIAL' || ctrl.status === 'OPEN-POAM';
      const rowShade = i % 2 === 0 ? GP_WHITE : 'F8FAFC';
      const rowShadeOpen = i % 2 === 0 ? 'FFFBEB' : 'FEF9C3';

      tableRows.push(new TableRow({
        children: [
          // Checkbox
          new TableCell({
            width: { size: 3, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 40 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: '☐', size: 20, font: 'Calibri', color: GP_GRAY })], alignment: AlignmentType.CENTER })],
          }),
          // Control ID
          new TableCell({
            width: { size: 11, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 40 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.id, size: 16, color: GP_BLUE, font: 'Courier New', bold: true })] })],
          }),
          // Title
          new TableCell({
            width: { size: 26, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.title, size: 16, font: 'Calibri', color: GP_NAVY })] })],
          }),
          // Status
          new TableCell({
            width: { size: 9, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: ctrl.status, size: 15, font: 'Calibri', bold: true, color: statusColor(ctrl.status) })] })],
          }),
          // Receipt / Artifact
          new TableCell({
            width: { size: 24, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [
              new Paragraph({ children: [new TextRun({ text: ctrl.gpReceipt, size: 14, color: GP_BLUE, font: 'Courier New', bold: true })] }),
              new Paragraph({ children: [new TextRun({ text: ctrl.artifact.slice(0, 60) + (ctrl.artifact.length > 60 ? '…' : ''), size: 13, color: GP_SLATE, font: 'Calibri', italics: true })] }),
            ],
          }),
          // Date Reviewed (blank)
          new TableCell({
            width: { size: 11, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: '', size: 16, font: 'Calibri' })] })],
          }),
          // Reviewer (blank)
          new TableCell({
            width: { size: 9, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: '', size: 16, font: 'Calibri' })] })],
          }),
          // Notes (blank)
          new TableCell({
            width: { size: 7, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: isOpen ? rowShadeOpen : rowShade, fill: isOpen ? rowShadeOpen : rowShade },
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: '', size: 16, font: 'Calibri' })] })],
          }),
        ],
      }));
    });
  });

  const children: Array<Paragraph | Table> = [
    // Checklist cover
    spacer(1),
    new Paragraph({
      children: [new TextRun({ text: 'GUARDIAN POSSE', bold: true, size: 48, color: GP_NAVY, font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
    }),
    new Paragraph({
      children: [new TextRun({ text: 'Evidence Collection Checklist', size: 28, color: GP_BLUE, font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
    }),
    hr(),
    new Paragraph({
      children: [new TextRun({ text: fw.badgeLabel, bold: true, size: 26, color: GP_BLUE, font: 'Courier New' })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 80 },
    }),
    new Paragraph({
      children: [new TextRun({ text: fw.name, size: 22, color: GP_GRAY, font: 'Calibri' })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
    }),
    hr(),
    spacer(0),
    defTable([
      ['Total Controls', String(total)],
      ['MET', `${met} (${score}%)`, GP_GREEN],
      ['Posture Score', `${score}%`, score >= 95 ? GP_GREEN : score >= 80 ? GP_AMBER : GP_RED],
      ['Generated', ts],
      ['Checklist ID', docId],
    ]),
    spacer(1),
    infoBox(
      'How to use this checklist',
      '1. Tick the ☐ checkbox once you have collected and filed the physical evidence for each control.\n' +
      '2. Enter the date reviewed and your initials.\n' +
      '3. Add brief notes if the artifact required modification or if a gap was identified.\n' +
      '4. Controls highlighted in amber require remediation — see the OPEN POA&M rows.\n' +
      '5. Return this completed checklist to your assessor with the evidence binder.',
      GP_BLUE,
    ),
    pageBreak(),

    // The checklist table
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
      rows: tableRows,
    }),
    spacer(1),

    // Signature block
    h3('Assessment Sign-Off'),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: { top: NO_BORDER.top, bottom: NO_BORDER.bottom, left: NO_BORDER.left, right: NO_BORDER.right },
      rows: [
        new TableRow({
          children: ['Assessor Name', 'Organization', 'Date Completed', 'Signature'].map((h, i) => new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            margins: { top: 60, bottom: 220, left: 100, right: 100 },
            borders: { top: NO_BORDER.top, bottom: THIN_BORDER.bottom, left: NO_BORDER.left, right: NO_BORDER.right },
            children: [new Paragraph({ children: [new TextRun({ text: h, size: 16, color: GP_GRAY, font: 'Calibri' })] })],
          })),
        }),
      ],
    }),
    spacer(0),
    new Paragraph({
      children: [new TextRun({ text: `${docId}  ·  GUARDIAN POSSE AI Governance Evidence Platform  ·  guardianposse.com`, size: 15, color: GP_GRAY, font: 'Calibri', italics: true })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 120 },
    }),
  ];

  const doc = new Document({
    numbering: { config: [] },
    styles: { default: { document: { run: { font: 'Calibri', size: 20, color: '1E293B' }, paragraph: { spacing: { line: 276 } } } } },
    sections: [{
      properties: {
        page: {
          size: { orientation: 'landscape' as const, width: convertInchesToTwip(11), height: convertInchesToTwip(8.5) },
          margin: { top: convertInchesToTwip(0.75), bottom: convertInchesToTwip(0.75), left: convertInchesToTwip(0.75), right: convertInchesToTwip(0.75) },
        },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            children: [
              new TextRun({ text: 'GUARDIAN POSSE  ·  ', bold: true, size: 16, color: GP_NAVY, font: 'Calibri' }),
              new TextRun({ text: `${fw.badgeLabel} Evidence Collection Checklist  ·  `, size: 16, color: GP_BLUE, font: 'Calibri' }),
              new TextRun({ text: docId, size: 16, color: GP_GRAY, font: 'Courier New' }),
            ],
            alignment: AlignmentType.LEFT,
            border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
            spacing: { after: 60 },
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            children: [
              new TextRun({ text: 'CONTROLLED — For Evidence Binder Use Only  ·  Page ', size: 15, color: GP_GRAY, font: 'Calibri' }),
              new TextRun({ children: [PageNumber.CURRENT], size: 15, font: 'Calibri', color: GP_NAVY }),
              new TextRun({ text: ' of ', size: 15, font: 'Calibri', color: GP_GRAY }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 15, font: 'Calibri', color: GP_NAVY }),
            ],
            alignment: AlignmentType.CENTER,
            border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
            spacing: { before: 60 },
          })],
        }),
      },
      children,
    }],
  });

  return Packer.toBlob(doc);
}

// ── CMMC Binder helpers ────────────────────────────────────────────────────────

function cmmcCompactPracticeBlock(p: BinderCmmcPractice, mode: 'posture' | 'customer', accent: string): Array<Paragraph | Table> {
  const sColor = p.status === 'MET' || p.status === 'INHERITED' || p.status === 'NA' ? GP_GREEN
    : p.status === 'PARTIAL' ? GP_AMBER : GP_RED;
  const sLabel = { MET: '✓ MET', PARTIAL: '⚠ PARTIAL', NOT_MET: '✗ NOT MET', NA: '— N/A', INHERITED: '↑ INHERITED' }[p.status];

  const blocks: Array<Paragraph | Table> = [
    new Paragraph({
      children: [
        new TextRun({ text: p.id, bold: true, size: 28, color: accent, font: 'Courier New' }),
        new TextRun({ text: '  ·  ', size: 22, color: GP_GRAY, font: 'Calibri' }),
        new TextRun({ text: `${p.domain} — ${p.domainName}`, size: 20, color: GP_NAVY, font: 'Calibri' }),
        new TextRun({ text: `   ${sLabel}`, bold: true, size: 20, color: sColor, font: 'Calibri' }),
      ],
      spacing: { before: 0, after: 80 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: accent } },
    }),
    spacer(0),
    label('Requirement'),
    body(p.requirement),
    spacer(0),
    label(mode === 'posture' ? 'Platform Implementation Guidance' : 'Customer Guidance'),
    body(mode === 'posture' ? p.platformEvidence : p.customerGuidance),
    spacer(0),
  ];

  if (p.evidenceArtifact) {
    blocks.push(label('Platform Implementation Guidance Reference'), mono(p.evidenceArtifact, GP_BLUE), spacer(0));
  }

  if (p.gap) {
    blocks.push(
      infoBox('Gap Identified', p.gap, GP_AMBER),
      spacer(0),
    );
  }

  if (p.poamMilestone) {
    blocks.push(
      infoBox('POA&M Milestone', p.poamMilestone, GP_RED),
      spacer(0),
    );
  }

  // ── Collected evidence (if provided) ────────────────────────────────────
  const collItems = p.collectedEvidence ?? [];
  if (collItems.length > 0) {
    blocks.push(...buildCollectedEvidenceSection(collItems, 'C'));
  }

  blocks.push(
    new Paragraph({
      children: [
        new TextRun({ text: `Assessment Methods: ${p.evidenceMethods.join(' · ')}`, size: 17, color: GP_SLATE, font: 'Calibri', italics: true }),
        new TextRun({ text: `   ·   SPRS Weight: ${p.sprsWeight}`, size: 17, color: GP_SLATE, font: 'Calibri', italics: true }),
      ],
      spacing: { before: 120 },
    }),
    new Paragraph({
      children: [new TextRun({ text: '[ INSERT PHYSICAL ARTIFACT / EVIDENCE BELOW THIS PAGE ]', size: 16, color: 'CBD5E1', font: 'Calibri', italics: true })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 200 },
    }),
    pageBreak(),
  );

  return blocks;
}

// ── buildCmmcBinderDoc ─────────────────────────────────────────────────────────

export async function buildCmmcBinderDoc(
  practices: BinderCmmcPractice[],
  mode: 'posture' | 'customer',
  filter?: 'ALL' | 'PARTIAL' | 'NOT_MET' | 'OPEN',
): Promise<Blob> {
  const filterLabel = filter === 'PARTIAL' ? 'PARTIAL Controls Focus Package'
    : filter === 'NOT_MET' ? 'NOT MET Remediation Package'
    : filter === 'OPEN' ? 'Open Items Focus Package'
    : 'Complete Evidence Binder';

  const filteredPractices = (!filter || filter === 'ALL')
    ? practices
    : filter === 'OPEN'
    ? practices.filter(p => p.status === 'PARTIAL' || p.status === 'NOT_MET')
    : practices.filter(p => p.status === filter);

  const total    = filteredPractices.length;
  const met      = filteredPractices.filter(p => p.status === 'MET' || p.status === 'INHERITED' || p.status === 'NA').length;
  const partial  = filteredPractices.filter(p => p.status === 'PARTIAL').length;
  const notMet   = filteredPractices.filter(p => p.status === 'NOT_MET').length;
  const score    = total > 0 ? Math.round((met / total) * 100) : 0;
  const ts       = new Date().toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
  const docId    = `GP-BDR-CMMC-L2-${new Date().toISOString().slice(0,10).replace(/-/g,'')}`;
  const accent   = GP_BLUE;

  // Group by domain
  const domainMap = new Map<string, { name: string; practices: BinderCmmcPractice[] }>();
  filteredPractices.forEach(p => {
    if (!domainMap.has(p.domain)) domainMap.set(p.domain, { name: p.domainName, practices: [] });
    domainMap.get(p.domain)!.practices.push(p);
  });

  const children: Array<Paragraph | Table> = [
    // Cover
    spacer(2),
    new Paragraph({ children: [new TextRun({ text: 'GUARDIAN POSSE', bold: true, size: 56, color: GP_NAVY, font: 'Calibri' })], alignment: AlignmentType.CENTER, spacing: { after: 60 } }),
    new Paragraph({ children: [new TextRun({ text: 'AI Governance Evidence Platform', size: 28, color: GP_BLUE, font: 'Calibri' })], alignment: AlignmentType.CENTER, spacing: { after: 320 } }),
    hr(),
    new Paragraph({ children: [new TextRun({ text: filterLabel.toUpperCase(), bold: true, size: 32, color: GP_NAVY, font: 'Calibri', characterSpacing: 25 })], alignment: AlignmentType.CENTER, spacing: { before: 320, after: 120 } }),
    new Paragraph({ children: [new TextRun({ text: 'CMMC 2.0 Level 2', bold: true, size: 28, color: GP_BLUE, font: 'Courier New' })], alignment: AlignmentType.CENTER, spacing: { after: 60 } }),
    new Paragraph({ children: [new TextRun({ text: 'NIST SP 800-171r2 · 110 Practices', size: 22, color: GP_GRAY, font: 'Calibri' })], alignment: AlignmentType.CENTER, spacing: { after: 320 } }),
    hr(),
    spacer(0),
    defTable([
      ['Practices Included', String(total)],
      ['MET / Inherited / N/A', `${met} (${score}%)`, GP_GREEN],
      ['PARTIAL', String(partial), partial > 0 ? GP_AMBER : GP_GRAY],
      ['NOT MET', String(notMet), notMet > 0 ? GP_RED : GP_GRAY],
      ['View Mode', mode === 'posture' ? 'Platform Implementation Guidance' : 'Customer Guidance'],
      ['Generated', ts],
      ['Classification', 'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),
    new Paragraph({ children: [new TextRun({ text: 'CONFIDENTIAL — For Evidence Binder Use Only — Do Not Distribute', size: 18, color: GP_RED, font: 'Calibri', bold: true })], alignment: AlignmentType.CENTER }),
    pageBreak(),

    // Evidence index
    h1('Evidence Index'),
    body('All practices included in this binder, grouped by domain.'),
    spacer(0),
  ];

  // Domain summary table
  const domainRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: ['Domain', 'Practice ID', 'Requirement (brief)', 'Status', 'Methods'].map((h, i) => new TableCell({
        width: { size: [12, 12, 44, 10, 22][i], type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.SOLID, color: '0F172A', fill: '0F172A' },
        margins: { top: 80, bottom: 80, left: 100, right: 60 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 17, color: GP_WHITE, font: 'Calibri' })] })],
      })),
    }),
  ];

  Array.from(domainMap.entries()).forEach(([domain, { name, practices: dps }]) => {
    domainRows.push(new TableRow({
      children: [new TableCell({
        columnSpan: 5,
        shading: { type: ShadingType.SOLID, color: '1E293B', fill: '1E293B' },
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        borders: THIN_BORDER,
        children: [new Paragraph({ children: [
          new TextRun({ text: `${domain}  `, bold: true, size: 17, color: '60A5FA', font: 'Courier New' }),
          new TextRun({ text: name, bold: true, size: 17, color: GP_WHITE, font: 'Calibri' }),
          new TextRun({ text: `   ${dps.filter(p => p.status === 'MET' || p.status === 'INHERITED' || p.status === 'NA').length}/${dps.length} MET`, size: 16, color: '34D399', font: 'Calibri' }),
        ] })],
      })],
    }));
    dps.forEach((p, i) => {
      domainRows.push(new TableRow({
        children: [
          new TableCell({ width: { size: 12, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' }, margins: { top: 60, bottom: 60, left: 100, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: `${p.domain}`, size: 15, color: GP_BLUE, font: 'Courier New' })] })] }),
          new TableCell({ width: { size: 12, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: p.id, size: 15, color: GP_BLUE, font: 'Courier New', bold: true })] })] }),
          new TableCell({ width: { size: 44, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: p.requirement.slice(0, 100) + (p.requirement.length > 100 ? '…' : ''), size: 15, font: 'Calibri', color: GP_NAVY })] })] }),
          new TableCell({ width: { size: 10, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: p.status, size: 15, font: 'Calibri', bold: true, color: sColor(p.status) })] })] }),
          new TableCell({ width: { size: 22, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: i % 2 === 0 ? GP_WHITE : 'F8FAFC', fill: i % 2 === 0 ? GP_WHITE : 'F8FAFC' }, margins: { top: 60, bottom: 60, left: 80, right: 80 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: p.evidenceMethods.join(' · '), size: 15, font: 'Calibri', color: GP_SLATE })] })] }),
        ],
      }));
    });
  });

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
      rows: domainRows,
    }),
    pageBreak(),
  );

  // Per-domain dividers + per-practice compact blocks
  Array.from(domainMap.entries()).forEach(([domain, { name, practices: dps }]) => {
    const domMet   = dps.filter(p => p.status === 'MET' || p.status === 'INHERITED' || p.status === 'NA').length;
    const domScore = dps.length > 0 ? Math.round((domMet / dps.length) * 100) : 0;

    children.push(
      spacer(3),
      new Paragraph({ children: [new TextRun({ text: domain, bold: true, size: 120, color: accent, font: 'Calibri' })], alignment: AlignmentType.CENTER }),
      new Paragraph({ children: [new TextRun({ text: name, bold: true, size: 36, color: GP_NAVY, font: 'Calibri' })], alignment: AlignmentType.CENTER, spacing: { before: 80, after: 160 } }),
      new Paragraph({
        children: [
          new TextRun({ text: `${domScore}% compliant  ·  ${domMet}/${dps.length} MET`, bold: true, size: 24, color: domScore >= 95 ? GP_GREEN : domScore >= 80 ? GP_AMBER : GP_RED, font: 'Calibri' }),
        ],
        alignment: AlignmentType.CENTER, spacing: { after: 200 },
      }),
      hr(), spacer(0),
      ...dps.map(p => new Paragraph({
        children: [
          new TextRun({ text: `${p.id.padEnd(16)}`, size: 18, color: accent, font: 'Courier New', bold: true }),
          new TextRun({ text: p.requirement.slice(0, 60) + (p.requirement.length > 60 ? '…' : ''), size: 17, color: GP_NAVY, font: 'Calibri' }),
          new TextRun({ text: `  ${p.status === 'MET' || p.status === 'INHERITED' || p.status === 'NA' ? '✓' : p.status === 'PARTIAL' ? '⚠' : '✗'} ${p.status}`, size: 17, color: sColor(p.status), font: 'Calibri', bold: true }),
        ],
        spacing: { before: 40, after: 40 },
        indent: { left: convertInchesToTwip(0.5) },
      })),
      pageBreak(),
    );

    dps.forEach(p => {
      children.push(...cmmcCompactPracticeBlock(p, mode, accent));
    });
  });

  // ── Evidence Artifact Register (if any collected evidence exists) ────────────
  const allCollectedItems: Array<BinderCmmcPractice & { item: ArtifactDocItem }> = [];
  filteredPractices.forEach(p => {
    (p.collectedEvidence ?? []).forEach(item => {
      allCollectedItems.push({ ...p, item });
    });
  });

  if (allCollectedItems.length > 0) {
    const registerRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: ['Practice', 'Filename', 'Source', 'State', 'SHA-256', 'Collected', 'Description'].map((h, i) =>
          new TableCell({
            width: { size: [12, 22, 8, 8, 14, 10, 26][i], type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.SOLID, color: '1E3A5F', fill: '1E3A5F' },
            margins: { top: 80, bottom: 80, left: 100, right: 60 },
            borders: THIN_BORDER,
            children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 16, color: GP_WHITE, font: 'Calibri' })] })],
          }),
        ),
      }),
      ...allCollectedItems.map(({ id, item }, i) => {
        const rowShade = i % 2 === 0 ? GP_WHITE : 'F8FAFC';
        const stateColor = item.state === 'accepted' ? GP_GREEN : GP_AMBER;
        return new TableRow({
          children: [
            new TableCell({ width: { size: 12, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: rowShade, fill: rowShade }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: id, size: 15, font: 'Courier New', color: GP_BLUE, bold: true })] })] }),
            new TableCell({ width: { size: 22, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: rowShade, fill: rowShade }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: item.filename, size: 15, font: 'Calibri', color: GP_NAVY })] })] }),
            new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: rowShade, fill: rowShade }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: item.sourceType, size: 14, font: 'Calibri', color: GP_SLATE })] })] }),
            new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: rowShade, fill: rowShade }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: item.state.toUpperCase(), size: 14, font: 'Calibri', color: stateColor, bold: true })] })] }),
            new TableCell({ width: { size: 14, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: rowShade, fill: rowShade }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: item.sha256, size: 12, font: 'Courier New', color: GP_SLATE })] })] }),
            new TableCell({ width: { size: 10, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: rowShade, fill: rowShade }, margins: { top: 60, bottom: 60, left: 80, right: 60 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: item.collectedAt.slice(0, 10), size: 14, font: 'Calibri', color: GP_SLATE })] })] }),
            new TableCell({ width: { size: 26, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.SOLID, color: rowShade, fill: rowShade }, margins: { top: 60, bottom: 60, left: 80, right: 80 }, borders: THIN_BORDER, children: [new Paragraph({ children: [new TextRun({ text: item.description ?? '—', size: 14, font: 'Calibri', color: GP_SLATE, italics: !item.description })] })] }),
          ],
        });
      }),
    ];

    children.push(
      pageBreak(),
      h1('Evidence Artifact Register'),
      body(
        'This register lists all collected evidence artifacts submitted through the Guardian Posse Evidence Hub ' +
        'and their association to CMMC practices. Accepted items have been reviewed; Suggested items are pending review. ' +
        'Static platform implementation guidance is not listed here — only customer-owned collected artifacts appear in this register.',
      ),
      spacer(0),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        borders: { top: THIN_BORDER.top, bottom: THIN_BORDER.bottom, left: THIN_BORDER.left, right: THIN_BORDER.right },
        rows: registerRows,
      }),
      spacer(1),
    );
  }

  // Attestation
  children.push(
    pageBreak(),
    h1('Attestation'),
    body('This Complete CMMC Evidence Binder was generated by the Guardian Posse AI Governance Evidence Platform. Scores are self-assessment approximations. DoD SPRS submission requires formal C3PAO assessment via PIEE. This document does not constitute a formal assessment opinion.'),
    spacer(0),
    defTable([
      ['Binder Document Number', docId],
      ['Framework', 'CMMC 2.0 Level 2 — NIST SP 800-171r2'],
      ['Practices Included', String(total)],
      ['Collected Artifacts', String(allCollectedItems.length)],
      ['Generated', ts],
      ['Platform', 'Guardian Posse AI Governance Evidence Platform'],
      ['Classification', 'CONTROLLED — For Evidence Binder Use Only'],
    ]),
    spacer(1),
    new Paragraph({ children: [new TextRun({ text: 'GUARDIAN POSSE · Provable AI Governance · guardianposse.com', size: 16, color: GP_GRAY, font: 'Calibri', italics: true })], alignment: AlignmentType.CENTER }),
    new Paragraph({ children: [new TextRun({ text: 'CONFIDENTIAL — For Evidence Binder Use Only — Do Not Distribute', size: 16, color: GP_RED, font: 'Calibri', bold: true })], alignment: AlignmentType.CENTER, spacing: { before: 60 } }),
  );

  const doc = new Document({
    numbering: { config: [] },
    styles: { default: { document: { run: { font: 'Calibri', size: 20, color: '1E293B' }, paragraph: { spacing: { line: 276 } } } } },
    sections: [{
      properties: { page: { margin: { top: convertInchesToTwip(1.0), bottom: convertInchesToTwip(1.0), left: convertInchesToTwip(1.25), right: convertInchesToTwip(1.25) } } },
      headers: {
        default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: 'GUARDIAN POSSE  ·  CMMC 2.0 L2  ·  ', bold: true, size: 16, color: GP_NAVY, font: 'Calibri' }), new TextRun({ text: filterLabel, size: 16, color: GP_BLUE, font: 'Calibri' })], alignment: AlignmentType.LEFT, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } }, spacing: { after: 60 } })] }),
      },
      footers: {
        default: new Footer({ children: [new Paragraph({ children: [new TextRun({ text: `${docId}  ·  CONTROLLED · Page `, size: 16, color: GP_GRAY, font: 'Calibri' }), new TextRun({ children: [PageNumber.CURRENT], size: 16, font: 'Calibri', color: GP_NAVY }), new TextRun({ text: ' of ', size: 16, font: 'Calibri', color: GP_GRAY }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, font: 'Calibri', color: GP_NAVY })], alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } }, spacing: { before: 60 } })] }),
      },
      children,
    }],
  });

  return Packer.toBlob(doc);
}

// ── Helper re-export for download trigger ──────────────────────────────────────

function sColor(status: string): string { return statusColor(status); }
