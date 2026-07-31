/**
 * CMMC L2 Compliance Scorecard — React-PDF document
 * Lazy-loaded by CmmcEvidence.tsx via dynamic import
 */
import {
  Document, Page, Text, View, StyleSheet,
} from "@react-pdf/renderer";
import {
  CMMC_L2_PRACTICES,
  DOMAIN_ORDER,
  DOMAIN_NAMES,
  practicesByDomain,
  statusCounts,
  sprsScore,
  type PracticeStatus,
  type DomainCode,
} from "@/lib/cmmcL2Practices";

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  page:        { fontFamily: "Helvetica", fontSize: 9, color: "#0f172a", padding: "36pt 42pt 40pt 42pt", backgroundColor: "#ffffff" },
  header:      { marginBottom: 18, borderBottom: "1.5pt solid #3b82f6", paddingBottom: 10 },
  brand:       { fontSize: 15, fontFamily: "Helvetica-Bold", color: "#3b82f6", marginBottom: 2 },
  subtitle:    { fontSize: 8, color: "#64748b", letterSpacing: 1.5 },
  dateLine:    { fontSize: 7, color: "#94a3b8", marginTop: 3 },
  section:     { marginTop: 14, marginBottom: 6 },
  sectionTitle:{ fontSize: 9, fontFamily: "Helvetica-Bold", letterSpacing: 1.2, color: "#1e3a5f", textTransform: "uppercase", borderBottom: "0.5pt solid #cbd5e1", paddingBottom: 3, marginBottom: 6 },
  sprsRow:     { flexDirection: "row", alignItems: "flex-end", gap: 6, marginBottom: 6 },
  sprsNum:     { fontSize: 32, fontFamily: "Helvetica-Bold", color: "#3b82f6" },
  sprsMax:     { fontSize: 16, color: "#94a3b8", marginBottom: 3 },
  sprsPct:     { fontSize: 11, color: "#64748b", marginBottom: 3 },
  row:         { flexDirection: "row", borderBottom: "0.3pt solid #e2e8f0", paddingTop: 4, paddingBottom: 4 },
  rowAlt:      { flexDirection: "row", borderBottom: "0.3pt solid #e2e8f0", paddingTop: 4, paddingBottom: 4, backgroundColor: "#f8fafc" },
  th:          { fontFamily: "Helvetica-Bold", fontSize: 7.5, color: "#475569", paddingBottom: 3 },
  td:          { fontSize: 8, color: "#334155" },
  tdMono:      { fontSize: 7.5, color: "#475569", fontFamily: "Courier" },
  // status pill helpers
  met:         { color: "#059669" },
  partial:     { color: "#d97706" },
  notMet:      { color: "#dc2626" },
  inherited:   { color: "#0284c7" },
  na:          { color: "#64748b" },
  footer:      { position: "absolute", bottom: 20, left: 42, right: 42, flexDirection: "row", justifyContent: "space-between" },
  footerText:  { fontSize: 7, color: "#94a3b8" },
  caveat:      { marginTop: 14, padding: 8, backgroundColor: "#fffbeb", border: "0.5pt solid #fde68a" },
  caveatText:  { fontSize: 7.5, color: "#78350f", lineHeight: 1.5 },
});

const STATUS_LABELS: Record<PracticeStatus, string> = {
  MET:       "MET",
  INHERITED: "INHERITED",
  PARTIAL:   "PARTIAL",
  NA:        "N/A",
  NOT_MET:   "NOT MET",
};

const STATUS_STYLE: Record<PracticeStatus, object> = {
  MET:       S.met,
  INHERITED: S.inherited,
  PARTIAL:   S.partial,
  NA:        S.na,
  NOT_MET:   S.notMet,
};

function domainPct(domain: DomainCode): number {
  const p = practicesByDomain(domain);
  const met  = p.filter(x => x.status === "MET" || x.status === "INHERITED" || x.status === "NA").length;
  const part = p.filter(x => x.status === "PARTIAL").length;
  return Math.round(((met + part * 0.5) / p.length) * 100);
}

// ── Document ──────────────────────────────────────────────────────────────────
export function ScorecardPdf() {
  const counts = statusCounts();
  const score  = sprsScore();
  const today  = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const gaps   = CMMC_L2_PRACTICES.filter(p => (p.status === "NOT_MET" || p.status === "PARTIAL") && p.gap);

  return (
    <Document
      title="CMMC L2 Compliance Scorecard"
      author="Guardian Posse, LLC"
      subject="CMMC 2.0 Level 2 — NIST SP 800-171r2 Pre-Assessment Scorecard"
    >
      {/* ── Page 1: Overview ── */}
      <Page size="LETTER" style={S.page}>
        {/* Header */}
        <View style={S.header}>
          <Text style={S.brand}>GUARDIAN POSSE™</Text>
          <Text style={S.subtitle}>CMMC 2.0 LEVEL 2 — COMPLIANCE SCORECARD</Text>
          <Text style={S.dateLine}>NIST SP 800-171r2 · 110 Practices · Generated {today}</Text>
        </View>

        {/* SPRS Score */}
        <View style={S.section}>
          <Text style={S.sectionTitle}>SPRS Approximation Score</Text>
          <View style={S.sprsRow}>
            <Text style={S.sprsNum}>{score.score}</Text>
            <Text style={S.sprsMax}>/ {score.max}</Text>
            <Text style={S.sprsPct}>{score.pct}% complete</Text>
          </View>
          {/* Status breakdown */}
          <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
            {(Object.entries(counts) as [PracticeStatus, number][]).map(([k, v]) => (
              <View key={k} style={{ alignItems: "center" }}>
                <Text style={{ fontSize: 15, fontFamily: "Helvetica-Bold", ...STATUS_STYLE[k] }}>{v}</Text>
                <Text style={{ fontSize: 7, color: "#64748b", marginTop: 1 }}>{STATUS_LABELS[k]}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Domain Coverage Table */}
        <View style={S.section}>
          <Text style={S.sectionTitle}>Coverage by Domain</Text>
          {/* Header row */}
          <View style={{ flexDirection: "row", backgroundColor: "#f1f5f9", padding: "3pt 4pt" }}>
            <Text style={[S.th, { width: "8%" }]}>Code</Text>
            <Text style={[S.th, { width: "36%" }]}>Domain</Text>
            <Text style={[S.th, { width: "10%", textAlign: "right" }]}>Total</Text>
            <Text style={[S.th, { width: "10%", textAlign: "right" }]}>Met</Text>
            <Text style={[S.th, { width: "10%", textAlign: "right" }]}>Partial</Text>
            <Text style={[S.th, { width: "10%", textAlign: "right" }]}>Not Met</Text>
            <Text style={[S.th, { width: "16%", textAlign: "right" }]}>Coverage %</Text>
          </View>
          {DOMAIN_ORDER.map((d, i) => {
            const p   = practicesByDomain(d);
            const met  = p.filter(x => x.status === "MET" || x.status === "INHERITED" || x.status === "NA").length;
            const part = p.filter(x => x.status === "PARTIAL").length;
            const not  = p.filter(x => x.status === "NOT_MET").length;
            const pct  = domainPct(d);
            return (
              <View key={d} wrap={false} style={i % 2 === 0 ? S.row : S.rowAlt}>
                <Text style={[S.tdMono, { width: "8%" }]}>{d}</Text>
                <Text style={[S.td, { width: "36%" }]}>{DOMAIN_NAMES[d]}</Text>
                <Text style={[S.td, { width: "10%", textAlign: "right" }]}>{p.length}</Text>
                <Text style={[S.td, { width: "10%", textAlign: "right", ...S.met }]}>{met}</Text>
                <Text style={[S.td, { width: "10%", textAlign: "right", ...S.partial }]}>{part}</Text>
                <Text style={[S.td, { width: "10%", textAlign: "right", ...S.notMet }]}>{not}</Text>
                <Text style={[S.td, { width: "16%", textAlign: "right", fontFamily: "Helvetica-Bold",
                  color: pct >= 80 ? "#059669" : pct >= 60 ? "#d97706" : "#dc2626" }]}>{pct}%</Text>
              </View>
            );
          })}
        </View>

        {/* Caveat */}
        <View style={S.caveat}>
          <Text style={S.caveatText}>
            CAVEAT: This scorecard uses uniform 1-point weights across all 110 practices as a pre-assessment
            planning tool. Actual DoD SPRS scoring uses practice-specific weights summing to 110 and requires
            formal submission to PIEE following a C3PAO or C3PAO-supervised assessment. Not for submission.
          </Text>
        </View>

        <View style={S.footer}>
          <Text style={S.footerText}>GUARDIAN POSSE™ · CMMC L2 SCORECARD · CONFIDENTIAL</Text>
          <Text style={S.footerText}>{today} · Page 1</Text>
        </View>
      </Page>

      {/* ── Page 2: Gaps & POA&M ── */}
      <Page size="LETTER" style={S.page}>
        <View style={S.header}>
          <Text style={S.brand}>GUARDIAN POSSE™</Text>
          <Text style={S.subtitle}>CMMC L2 — GAPS &amp; PLAN OF ACTION &amp; MILESTONES</Text>
          <Text style={S.dateLine}>Practices with disclosed gaps · {today}</Text>
        </View>

        <View style={S.section}>
          <Text style={S.sectionTitle}>Open Gaps ({gaps.length} practices)</Text>
          <View style={{ flexDirection: "row", backgroundColor: "#f1f5f9", padding: "3pt 4pt" }}>
            <Text style={[S.th, { width: "13%" }]}>Practice ID</Text>
            <Text style={[S.th, { width: "9%" }]}>Domain</Text>
            <Text style={[S.th, { width: "9%" }]}>Status</Text>
            <Text style={[S.th, { width: "39%" }]}>Gap</Text>
            <Text style={[S.th, { width: "30%" }]}>POA&amp;M Milestone</Text>
          </View>
          {gaps.map((p, i) => (
            <View key={p.id} wrap={false} style={i % 2 === 0 ? S.row : S.rowAlt}>
              <Text style={[S.tdMono, { width: "13%" }]}>{p.id}</Text>
              <Text style={[S.tdMono, { width: "9%" }]}>{p.domain}</Text>
              <Text style={[S.td, { width: "9%", ...STATUS_STYLE[p.status] }]}>{STATUS_LABELS[p.status]}</Text>
              <Text style={[S.td, { width: "39%", lineHeight: 1.4 }]}>{p.gap ?? ""}</Text>
              <Text style={[S.td, { width: "30%", lineHeight: 1.4, color: "#64748b" }]}>{p.poamMilestone ?? "—"}</Text>
            </View>
          ))}
        </View>

        <View style={S.footer}>
          <Text style={S.footerText}>GUARDIAN POSSE™ · CMMC L2 SCORECARD · CONFIDENTIAL</Text>
          <Text style={S.footerText}>{today} · Page 2</Text>
        </View>
      </Page>
    </Document>
  );
}
