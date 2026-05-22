// Phase 7-1 — React-PDF audit document.
//
// Consumes an AuditData object (built by audit-data.ts) and renders a
// 1–2 page PDF. NO recomputation happens here — every number on the
// page comes from the projection. That guarantee is what makes the
// snapshot-test on buildAuditData a meaningful coverage gate: if the
// projection matches the panel, the PDF matches the panel.
//
// Chain of custody:
//   The footer carries the snapshot IRI and the SHA-256 content key
//   (canonicalHash with snapshot-id normalization). A reviewer who
//   re-runs the same activity data through the same pipeline must
//   land on the same snapshotKey — that's the audit anchor.
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { AuditData, AuditCheckRow } from "./audit-data";

const COLORS = {
  text:    "#1f2937",
  muted:   "#6b7280",
  border:  "#e5e7eb",
  good:    "#059669",
  warn:    "#d97706",
  bad:     "#dc2626",
  bg:      "#f9fafb",
  accent:  "#4f46e5",
};

const s = StyleSheet.create({
  page:       { padding: 36, fontSize: 9, color: COLORS.text, fontFamily: "Helvetica" },
  h1:         { fontSize: 16, fontWeight: 700, marginBottom: 2 },
  h2:         { fontSize: 11, fontWeight: 700, marginTop: 14, marginBottom: 6, color: COLORS.accent },
  subtitle:   { fontSize: 9, color: COLORS.muted, marginBottom: 12 },
  hr:         { borderBottomWidth: 1, borderBottomColor: COLORS.border, marginVertical: 8 },
  metaRow:    { flexDirection: "row", marginBottom: 2 },
  metaLabel:  { width: 80, color: COLORS.muted, fontSize: 8 },
  metaValue:  { flex: 1, fontSize: 9 },
  statsGrid:  { flexDirection: "row", flexWrap: "wrap", marginTop: 4 },
  statCard:   {
    width: "24%", marginRight: "1%", marginBottom: 6, padding: 6,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 3,
  },
  statLabel:  { fontSize: 7, color: COLORS.muted, textTransform: "uppercase", marginBottom: 2 },
  statValue:  { fontSize: 12, fontWeight: 700 },
  table:      { borderWidth: 1, borderColor: COLORS.border, borderRadius: 3, marginTop: 4 },
  tableHead:  { flexDirection: "row", backgroundColor: COLORS.bg, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  tableRow:   { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: COLORS.border, paddingVertical: 3 },
  tableRowLast: { flexDirection: "row", paddingVertical: 3 },
  th:         { padding: 4, fontSize: 7, color: COLORS.muted, textTransform: "uppercase", fontWeight: 700 },
  td:         { padding: 4, fontSize: 8 },
  colNum:     { width: "8%" },
  colCheck:   { width: "42%" },
  colTs:      { width: "10%", textAlign: "right" },
  colShacl:   { width: "10%", textAlign: "right" },
  colStatus:  { width: "14%", textAlign: "center" },
  colMode:    { width: "8%", textAlign: "center" },
  colDcma:    { width: "8%", textAlign: "center" },
  noteText:   { fontSize: 7, color: COLORS.muted, marginTop: 1 },
  custody:    { marginTop: 12, padding: 8, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, borderRadius: 3 },
  custodyLabel: { fontSize: 7, color: COLORS.muted, textTransform: "uppercase", marginBottom: 1 },
  custodyValue: { fontSize: 8, fontFamily: "Courier" },
  footer:     {
    position: "absolute", bottom: 20, left: 36, right: 36,
    fontSize: 7, color: COLORS.muted, textAlign: "center",
    borderTopWidth: 0.5, borderTopColor: COLORS.border, paddingTop: 4,
  },
  badge:      { fontSize: 7, fontWeight: 700, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 2 },
});

function statusColor(status: string): string {
  if (status === "agree")        return COLORS.good;
  if (status === "disagree")     return COLORS.bad;
  if (status === "shacl-only")   return COLORS.warn;
  if (status === "ts-only")      return COLORS.warn;
  return COLORS.muted; // inconclusive
}

export function AuditReport({ data }: { data: AuditData }) {
  const headerLabel = data.project.name ?? data.project.filename ?? data.project.snapshotId;
  return (
    <Document
      title={`Guardian Posse QS — Audit Report — ${headerLabel}`}
      author="Guardian Posse QS"
      subject="DCMA-14 verification audit (TS sweep ↔ SHACL parity)"
      creator="guardian-qs"
    >
      <Page size="LETTER" style={s.page} wrap>
        <Text style={s.h1}>Guardian Posse QS — Audit Report</Text>
        <Text style={s.subtitle}>
          DCMA-14 verification · TypeScript sweep ↔ SHACL parity ·
          generated {fmtDateTime(data.generatedAt)}
        </Text>

        <ProjectBlock data={data} />

        <Text style={s.h2}>Verification summary</Text>
        <SummaryCards data={data} />

        <Text style={s.h2}>DCMA-14 · per-check parity</Text>
        <ChecksTable rows={data.checks} />

        <Text style={s.h2}>Chain of custody</Text>
        <CustodyBlock data={data} />

        <Text style={s.footer} fixed render={({ pageNumber, totalPages }) =>
          `sha256:${data.chainOfCustody.snapshotKey}  ·  ${data.chainOfCustody.snapshotIRI}  ·  Page ${pageNumber} of ${totalPages}`
        } />
      </Page>
    </Document>
  );
}

function ProjectBlock({ data }: { data: AuditData }) {
  const rows: Array<[string, string | undefined]> = [
    ["Project",     data.project.name],
    ["Filename",    data.project.filename],
    ["Data date",   data.project.dataDate],
    ["Uploaded at", data.project.uploadedAt ? fmtDateTime(data.project.uploadedAt) : undefined],
  ];
  return (
    <View>
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <View style={s.metaRow} key={k}>
          <Text style={s.metaLabel}>{k}</Text>
          <Text style={s.metaValue}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

function SummaryCards({ data }: { data: AuditData }) {
  const shaclTone   = data.shacl.conforms ? COLORS.good : COLORS.bad;
  const driftTone   = data.driftSummary.allAgree ? COLORS.good : COLORS.warn;
  const integrityTone =
    data.sweep.integrityScore >= 85 ? COLORS.good :
    data.sweep.integrityScore >= 60 ? COLORS.warn : COLORS.bad;
  return (
    <View style={s.statsGrid}>
      <Stat label="Integrity score" value={`${data.sweep.integrityScore} (${data.sweep.grade})`} tone={integrityTone} />
      <Stat label="SHACL conforms"  value={data.shacl.conforms ? "Yes" : "No"} tone={shaclTone} />
      <Stat label="SHACL findings"  value={String(data.shacl.totalFindings)} tone={data.shacl.totalFindings === 0 ? COLORS.good : COLORS.warn} />
      <Stat label="Engine drift"
            value={data.driftSummary.allAgree ? "None" : `${data.driftSummary.drifted} check(s)`}
            tone={driftTone} />
      <Stat label="Activities"    value={String(data.sweep.activities)} />
      <Stat label="Relationships" value={String(data.sweep.relationships)} />
      <Stat label="Milestones"    value={String(data.sweep.milestones)} />
      <Stat label="Completed"     value={String(data.sweep.completed)} />
    </View>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={s.statCard}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, tone ? { color: tone } : {}]}>{value}</Text>
    </View>
  );
}

function ChecksTable({ rows }: { rows: AuditCheckRow[] }) {
  return (
    <View style={s.table}>
      <View style={s.tableHead}>
        <Text style={[s.th, s.colDcma]}>#</Text>
        <Text style={[s.th, s.colCheck]}>Check</Text>
        <Text style={[s.th, s.colTs]}>TS</Text>
        <Text style={[s.th, s.colShacl]}>SHACL</Text>
        <Text style={[s.th, s.colStatus]}>Status</Text>
        <Text style={[s.th, s.colMode]}>Mode</Text>
      </View>
      {rows.map((c, i) => {
        const lastRow = i === rows.length - 1;
        return (
          <View style={lastRow ? s.tableRowLast : s.tableRow} key={c.id} wrap={false}>
            <Text style={[s.td, s.colDcma, { color: COLORS.muted }]}>#{c.dcmaNumber}</Text>
            <View style={[s.td, s.colCheck]}>
              <Text>{c.label}</Text>
              {c.note && <Text style={s.noteText}>{c.note}</Text>}
              {c.onlyTs && c.onlyTs.length > 0 && (
                <Text style={s.noteText}>TS-only: {truncList(c.onlyTs)}</Text>
              )}
              {c.onlyShacl && c.onlyShacl.length > 0 && (
                <Text style={s.noteText}>SHACL-only: {truncList(c.onlyShacl)}</Text>
              )}
            </View>
            <Text style={[s.td, s.colTs]}>{c.tsCount ?? "—"}</Text>
            <Text style={[s.td, s.colShacl]}>{c.shaclCount}</Text>
            <Text style={[s.td, s.colStatus, { color: statusColor(c.status), textTransform: "uppercase", fontSize: 7, fontWeight: 700 }]}>
              {c.status}
            </Text>
            <Text style={[s.td, s.colMode, { color: COLORS.muted, fontSize: 7, textTransform: "uppercase" }]}>
              {c.mode}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function CustodyBlock({ data }: { data: AuditData }) {
  return (
    <View style={s.custody}>
      <Text style={s.custodyLabel}>Snapshot IRI</Text>
      <Text style={s.custodyValue}>{data.chainOfCustody.snapshotIRI}</Text>
      <View style={{ height: 4 }} />
      <Text style={s.custodyLabel}>Content hash (SHA-256, canonical N-Quads, snapshot-id normalized)</Text>
      <Text style={s.custodyValue}>sha256:{data.chainOfCustody.snapshotKey}</Text>
      <View style={{ height: 4 }} />
      <Text style={[s.noteText, { fontSize: 7 }]}>
        Re-running the same activity content through the same pipeline must produce the same hash.
        The hash is computed over canonical N-Quads with the snapshot-scoped IRI segment normalized
        to a fixed placeholder, so re-uploads with different filenames or timestamps still collapse
        to one row in the snapshot history.
      </Text>
    </View>
  );
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    year: "numeric", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}
function truncList(codes: string[], max = 10): string {
  if (codes.length <= max) return codes.join(", ");
  return `${codes.slice(0, max).join(", ")}, …(+${codes.length - max})`;
}
