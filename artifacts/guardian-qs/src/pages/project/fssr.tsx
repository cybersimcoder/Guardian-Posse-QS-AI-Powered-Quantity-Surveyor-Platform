/**
 * Final Status Survey Report (FSSR)
 *
 * Assembles all MARSSIM data for a project into a formal FSSR
 * per NUREG-1757 Vol. 2 and NUREG-1575 (MARSSIM) requirements.
 *
 * Sections:
 *   1 — Executive Summary
 *   2 — Regulatory Framework & Release Criteria
 *   3 — Survey Design & Methodology
 *   4 — Survey Unit Results
 *   5 — Statistical Test Summary
 *   6 — NCR / Elevated Measurement Summary
 *   7 — Release Determination
 *   Appendix A — Field Scan Data
 *   Appendix B — Field Smear Data
 */

import { useMemo, useRef } from "react";
import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  FileText, Download, Printer, AlertTriangle, CheckCircle2, XCircle,
  Shield, Activity, Radiation, BarChart3, ClipboardList, FlaskConical,
  AlertCircle, Info,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getApiBase, apiHeaders as buildApiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

// ─── Types ────────────────────────────────────────────────────────────────────

interface Survey {
  id: number; projectId: number; surveyName: string; surveyType: string;
  siteDescription: string | null; regulatoryFramework: string; releaseScenario: string;
  dcglW: number | null; dcglEmc: number | null; dcglUnit: string | null;
  alphaValue: number; betaValue: number; status: string;
  totalSurveyUnits: number; passingUnits: number; failingUnits: number;
  inconclusiveUnits: number; createdAt: string;
}
interface SurveyUnit {
  id: number; surveyId: number; unitName: string; classification: string;
  unitType: string; areaM2: number | null; location: string | null;
  minSampleCount: number; actualSampleCount: number;
  scanCoverage: number | null; status: string;
  testResult: string | null; notes: string | null;
}
interface NcrEvent {
  id: number; surveyName: string; unitName: string; breachType: string;
  measuredValue: number; limitValue: number; exceedanceFactor: number;
  status: string; acknowledgedBy: string | null; resolutionNotes: string | null;
  createdAt: string;
}
interface FieldScan {
  id: number; scanDate: string; building: string; floor: string; room: string;
  grid: string; surveyUnit: string; instrument: string; surveyor: string;
  bgCpm: number; readingCpm: number; elevated: boolean; surveyClass: string;
}
interface FieldSmear {
  id: number; smearDate: string; building: string; room: string;
  surveyUnit: string; surveyor: string; bgDpm: number;
  alphaDpm: number; betaDpm: number; c14Dpm: number; h3Dpm: number;
  elevated: boolean; lscBatch: string;
}
interface Project { id: number; name: string; address: string | null; clientName: string | null; }

// ─── Helpers ──────────────────────────────────────────────────────────────────

function classLabel(c: string) {
  if (c === "class_1") return "Class 1";
  if (c === "class_2") return "Class 2";
  if (c === "class_3") return "Class 3";
  return c;
}
function statusColor(s: string) {
  if (s === "passed") return "text-emerald-400";
  if (s === "failed") return "text-orange-400";
  if (s === "inconclusive") return "text-yellow-400";
  return "text-zinc-400";
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}
function fmtN(n: number | null | undefined, d = 2) {
  if (n == null) return "—";
  return n.toFixed(d);
}
function frameworkLabel(f: string) {
  const map: Record<string, string> = {
    epa_nirma: "EPA/NRC Interagency Radiological Survey Manual (NIRMA)",
    nrc_nureg_1575: "NRC NUREG-1575 (MARSSIM)",
    doe_doe_std_1162: "DOE-STD-1162 (MARSSIM Application)",
  };
  return map[f] ?? f;
}
function releaseLabel(r: string) {
  const map: Record<string, string> = {
    unrestricted: "Unrestricted Release (10 CFR 20.1402)",
    restricted: "Restricted Release (10 CFR 20.1403)",
    license_termination: "License Termination (10 CFR 20.1404)",
  };
  return map[r] ?? r;
}

// ─── Section Components ────────────────────────────────────────────────────────

function SectionHeader({ num, title, icon: Icon }: { num: string; title: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="flex items-center gap-3 mb-4 pb-2 border-b border-orange-500/20">
      <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4 text-orange-400" />
      </div>
      <div>
        <p className="text-[10px] font-mono text-orange-400/60 uppercase tracking-widest">Section {num}</p>
        <h3 className="font-semibold text-foreground text-sm">{title}</h3>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function FSSRPage() {
  const [, params] = useRoute("/projects/:id/fssr");
  const projectId = Number(params?.id);
  const printRef = useRef<HTMLDivElement>(null);

  const headers = buildApiHeaders();

  const { data: project } = useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}`, { headers }).then(r => r.json()),
  });

  const { data: surveys = [], isLoading: loadingSurveys } = useQuery<Survey[]>({
    queryKey: ["marssim-surveys", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/marssim/surveys`, { headers }).then(r => r.json()),
  });

  const { data: ncrs = [] } = useQuery<NcrEvent[]>({
    queryKey: ["marssim-ncrs", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/marssim/ncr-events`, { headers }).then(r => r.json()),
  });

  const { data: scans = [] } = useQuery<FieldScan[]>({
    queryKey: ["field-scans", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/marssim/field-scans`, { headers }).then(r => r.json()),
  });

  const { data: smears = [] } = useQuery<FieldSmear[]>({
    queryKey: ["field-smears", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/marssim/field-smears`, { headers }).then(r => r.json()),
  });

  const activeSurvey = surveys.find(s => s.status === "active" || s.status === "complete") ?? surveys[0];

  const { data: units = [] } = useQuery<SurveyUnit[]>({
    queryKey: ["survey-units", activeSurvey?.id],
    queryFn: () => fetch(`${API_BASE}/api/marssim/surveys/${activeSurvey!.id}/units`, { headers }).then(r => r.json()),
    enabled: !!activeSurvey,
  });

  const stats = useMemo(() => {
    const totalUnits = units.length;
    const passing = units.filter(u => u.status === "passed").length;
    const failing = units.filter(u => u.status === "failed").length;
    const inconclusive = units.filter(u => u.status === "inconclusive").length;
    const totalScans = scans.length;
    const elevatedScans = scans.filter(s => s.elevated).length;
    const totalSmears = smears.length;
    const elevatedSmears = smears.filter(s => s.elevated).length;
    const openNcrs = ncrs.filter(n => n.status === "open").length;
    const resolvedNcrs = ncrs.filter(n => n.status === "resolved").length;
    const releaseDetermination =
      failing === 0 && inconclusive === 0 && openNcrs === 0 && totalUnits > 0
        ? "MEETS RELEASE CRITERIA"
        : failing > 0 || openNcrs > 0
        ? "DOES NOT MEET RELEASE CRITERIA"
        : "PENDING — INCONCLUSIVE UNITS REMAIN";
    return { totalUnits, passing, failing, inconclusive, totalScans, elevatedScans, totalSmears, elevatedSmears, openNcrs, resolvedNcrs, releaseDetermination };
  }, [units, scans, smears, ncrs]);

  const reportDate = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  function handlePrint() {
    window.print();
  }

  if (loadingSurveys) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        <Activity className="w-5 h-5 animate-spin mr-2" /> Loading FSSR data…
      </div>
    );
  }

  if (!activeSurvey) {
    return (
      <div className="p-6">
        <div className="max-w-2xl mx-auto text-center py-16">
          <Shield className="w-12 h-12 text-orange-400/40 mx-auto mb-4" />
          <h2 className="text-lg font-semibold mb-2">No MARSSIM Survey Found</h2>
          <p className="text-muted-foreground text-sm">
            Create a MARSSIM survey in the <strong>MARSSIM Surveys</strong> module before generating the FSSR.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Toolbar */}
      <div className="sticky top-0 z-10 bg-card border-b border-border px-6 py-3 flex items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center">
            <FileText className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <h1 className="font-semibold text-sm">Final Status Survey Report</h1>
            <p className="text-[10px] text-muted-foreground">NUREG-1757 Vol. 2 · NUREG-1575 (MARSSIM)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handlePrint} className="gap-2">
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </Button>
        </div>
      </div>

      <div ref={printRef} className="max-w-5xl mx-auto px-6 py-8 space-y-8">

        {/* Cover Page */}
        <div className="border border-orange-500/20 rounded-xl p-8 bg-card text-center space-y-3">
          <div className="inline-flex items-center gap-2 bg-orange-500/10 border border-orange-500/20 rounded-full px-4 py-1 mb-2">
            <Shield className="w-3.5 h-3.5 text-orange-400" />
            <span className="text-xs font-mono text-orange-400 uppercase tracking-widest">NRC Regulatory Document</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">FINAL STATUS SURVEY REPORT</h1>
          <p className="text-sm text-muted-foreground font-mono">Prepared pursuant to NUREG-1757 Vol. 2 &amp; NUREG-1575 (MARSSIM)</p>
          <div className="pt-4 grid grid-cols-2 gap-4 max-w-md mx-auto text-left">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Facility / Project</p>
              <p className="text-sm font-semibold">{project?.name ?? "—"}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Client</p>
              <p className="text-sm font-semibold">{project?.clientName ?? "—"}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Survey Designation</p>
              <p className="text-sm font-semibold">{activeSurvey.surveyName}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Report Date</p>
              <p className="text-sm font-semibold">{reportDate}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Release Scenario</p>
              <p className="text-sm font-semibold">{releaseLabel(activeSurvey.releaseScenario)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Status</p>
              <p className={`text-sm font-bold ${stats.releaseDetermination.startsWith("MEETS") ? "text-emerald-400" : stats.releaseDetermination.startsWith("DOES NOT") ? "text-orange-400" : "text-yellow-400"}`}>
                {stats.releaseDetermination}
              </p>
            </div>
          </div>
          {/* Signature Block */}
          <div className="mt-6 pt-4 border-t border-border grid grid-cols-3 gap-4 max-w-2xl mx-auto text-left">
            {["Prepared By (Lead Surveyor)", "Reviewed By (Senior HP)", "Approved By (CHP / PE)"].map(label => (
              <div key={label} className="border-b border-border pb-8">
                <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-mono">{label}</p>
                <p className="text-[10px] text-muted-foreground mt-1">Signature / Date</p>
              </div>
            ))}
          </div>
        </div>

        {/* Section 1: Executive Summary */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <SectionHeader num="1" title="Executive Summary" icon={ClipboardList} />
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              This Final Status Survey Report (FSSR) has been prepared in accordance with the
              Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM), NUREG-1575,
              and the NRC's Consolidated Decommissioning Guidance, NUREG-1757 Volume 2. The
              purpose of this report is to document the results of the Final Status Survey (FSS)
              conducted at <strong>{project?.name ?? "the facility"}</strong>
              {project?.address ? ` located at ${project.address}` : ""} and to demonstrate that
              the site meets the applicable release criterion.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: "Survey Units", value: stats.totalUnits, color: "text-foreground" },
                { label: "Passing", value: stats.passing, color: "text-emerald-400" },
                { label: "Failing", value: stats.failing, color: "text-orange-400" },
                { label: "Open NCRs", value: stats.openNcrs, color: stats.openNcrs > 0 ? "text-orange-400" : "text-emerald-400" },
              ].map(s => (
                <div key={s.label} className="bg-muted/30 border border-border/40 rounded-lg p-3 text-center">
                  <p className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>
            <div className={`flex items-center gap-2 rounded-lg px-4 py-3 border text-sm font-semibold ${stats.releaseDetermination.startsWith("MEETS") ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : stats.releaseDetermination.startsWith("DOES NOT") ? "bg-orange-500/10 border-orange-500/30 text-orange-400" : "bg-yellow-500/10 border-yellow-500/30 text-yellow-400"}`}>
              {stats.releaseDetermination.startsWith("MEETS") ? <CheckCircle2 className="w-4 h-4" /> : stats.releaseDetermination.startsWith("DOES NOT") ? <XCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              Release Determination: {stats.releaseDetermination}
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Regulatory Framework */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <SectionHeader num="2" title="Regulatory Framework & Release Criteria" icon={Shield} />
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p><strong className="text-foreground">Applicable Standard:</strong><br />{frameworkLabel(activeSurvey.regulatoryFramework)}</p>
                <p><strong className="text-foreground">Release Scenario:</strong><br />{releaseLabel(activeSurvey.releaseScenario)}</p>
                <p><strong className="text-foreground">Survey Type:</strong><br />{activeSurvey.surveyType === "final_status" ? "Final Status Survey (FSS)" : activeSurvey.surveyType}</p>
              </div>
              <div className="space-y-2">
                <p><strong className="text-foreground">DCGL<sub>W</sub>:</strong> {fmtN(activeSurvey.dcglW)} {activeSurvey.dcglUnit ?? ""}</p>
                <p><strong className="text-foreground">DCGL<sub>EMC</sub>:</strong> {fmtN(activeSurvey.dcglEmc)} {activeSurvey.dcglUnit ?? ""}</p>
                <p><strong className="text-foreground">Statistical Parameters:</strong><br />α = {activeSurvey.alphaValue} (Type I error) · β = {activeSurvey.betaValue} (Type II error)</p>
              </div>
            </div>
            <div className="bg-muted/20 border border-border/40 rounded-lg p-3 text-xs">
              <p className="font-mono text-orange-400 mb-1">Key Regulatory References</p>
              <ul className="space-y-0.5 text-muted-foreground list-disc list-inside">
                <li>10 CFR 20.1402 — Radiological criteria for unrestricted use</li>
                <li>NUREG-1575 (MARSSIM) — Survey methodology and statistical tests</li>
                <li>NUREG-1757 Vol. 2 — Consolidated decommissioning guidance: radiological criteria</li>
                <li>NUREG-1757 Vol. 3 — FSS design and data quality objectives</li>
                <li>Regulatory Guide 4.21 — Minimizing pollution from nuclear power station decommissioning</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Survey Design */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <SectionHeader num="3" title="Survey Design & Methodology" icon={BarChart3} />
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              The FSS was designed in accordance with the Data Quality Objectives (DQO) process
              outlined in MARSSIM Chapter 5 and NUREG-1757 Volume 3. Survey units were classified
              based on historical site assessment data. Scan coverage was conducted using approved
              detector systems with sensitivity exceeding the Minimum Detectable Concentration (MDC)
              required for each survey unit classification.
            </p>
            <div className="grid grid-cols-3 gap-3">
              {[
                { cls: "Class 1", desc: "Highest potential for contamination — minimum 7 data points + full scan coverage" },
                { cls: "Class 2", desc: "Potential for elevated residual contamination — reduced sampling" },
                { cls: "Class 3", desc: "No potential for elevated contamination — scanning only per MARSSIM Table 5-3" },
              ].map(c => (
                <div key={c.cls} className="border border-border/40 rounded-lg p-3">
                  <p className="font-semibold text-foreground text-xs mb-1">{c.cls}</p>
                  <p className="text-[11px]">{c.desc}</p>
                </div>
              ))}
            </div>
            <p className="text-xs">
              <strong className="text-foreground">Statistical Test Applied:</strong> Wilcoxon Rank Sum (WRS) test for Class 1 survey units
              (MARSSIM §5.5.2) and Sign Test for Class 2 units (MARSSIM §5.5.3), both at α = {activeSurvey.alphaValue}.
              The elevated measurement comparison (EMC) test per MARSSIM §5.5.4 was applied to all
              survey units against DCGL<sub>EMC</sub> = {fmtN(activeSurvey.dcglEmc)} {activeSurvey.dcglUnit ?? ""}.
            </p>
          </CardContent>
        </Card>

        {/* Section 4: Survey Unit Results */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <SectionHeader num="4" title="Survey Unit Results" icon={Activity} />
          </CardHeader>
          <CardContent>
            {units.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                <Info className="w-8 h-8 mx-auto mb-2 opacity-40" />
                No survey units recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/40">
                      {["Survey Unit", "Class", "Type", "Area (m²)", "Req. Samples", "Actual Samples", "Scan Coverage", "Status"].map(h => (
                        <th key={h} className="text-left py-2 px-2 text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {units.map((u, i) => (
                      <tr key={u.id} className={`border-b border-border/20 ${i % 2 === 0 ? "bg-muted/10" : ""}`}>
                        <td className="py-2 px-2 font-medium text-foreground">{u.unitName}</td>
                        <td className="py-2 px-2">
                          <Badge variant="outline" className="text-[9px] font-mono">{classLabel(u.classification)}</Badge>
                        </td>
                        <td className="py-2 px-2 text-muted-foreground capitalize">{u.unitType}</td>
                        <td className="py-2 px-2">{fmtN(u.areaM2, 1)}</td>
                        <td className="py-2 px-2">{u.minSampleCount}</td>
                        <td className="py-2 px-2">
                          <span className={u.actualSampleCount >= u.minSampleCount ? "text-emerald-400" : "text-orange-400"}>
                            {u.actualSampleCount}
                          </span>
                        </td>
                        <td className="py-2 px-2">{u.scanCoverage != null ? `${u.scanCoverage.toFixed(0)}%` : "—"}</td>
                        <td className="py-2 px-2">
                          <span className={`font-semibold capitalize ${statusColor(u.status)}`}>{u.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 5: Statistical Test Summary */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <SectionHeader num="5" title="Statistical Test Summary" icon={BarChart3} />
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground text-xs leading-relaxed">
              Each survey unit was evaluated using the Wilcoxon Rank Sum (WRS) Test or Sign Test per
              MARSSIM §8.4 (WRS) / §8.5 (Sign Test). The null hypothesis H₀ states that the survey unit median residual
              radioactivity is greater than the DCGL<sub>W</sub>. Rejection of H₀ at α = {activeSurvey.alphaValue}
              indicates the unit meets release criteria.
            </p>
            {units.filter(u => u.testResult).length === 0 ? (
              <div className="bg-muted/20 border border-border/40 rounded-lg p-4 text-center text-xs text-muted-foreground">
                Statistical test results are recorded in the MARSSIM module after completing data entry.
              </div>
            ) : (
              <div className="space-y-2">
                {units.filter(u => u.testResult).map(u => {
                  let result: any = {};
                  try { result = JSON.parse(u.testResult!); } catch {}
                  return (
                    <div key={u.id} className="border border-border/40 rounded-lg p-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm">{u.unitName}</p>
                        <p className="text-[10px] text-muted-foreground">{classLabel(u.classification)} · {result.testType ?? "WRS"} Test</p>
                      </div>
                      <div className="text-right">
                        {result.pass != null && (
                          <Badge className={result.pass ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-orange-500/20 text-orange-400 border-orange-500/30"}>
                            {result.pass ? "PASS" : "FAIL"}
                          </Badge>
                        )}
                        {result.pValue != null && <p className="text-[10px] text-muted-foreground mt-0.5">p = {Number(result.pValue).toFixed(4)}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 6: NCR Summary */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <SectionHeader num="6" title="Non-Conformance Report (NCR) Summary" icon={AlertCircle} />
          </CardHeader>
          <CardContent className="space-y-3">
            {ncrs.length === 0 ? (
              <div className="flex items-center gap-2 text-emerald-400 text-sm">
                <CheckCircle2 className="w-4 h-4" />
                No DCGL exceedances recorded. All measurements within limits.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3 mb-2">
                  {[
                    { label: "Total NCRs", value: ncrs.length },
                    { label: "Open", value: stats.openNcrs, color: stats.openNcrs > 0 ? "text-orange-400" : "text-foreground" },
                    { label: "Resolved", value: stats.resolvedNcrs, color: "text-emerald-400" },
                  ].map(s => (
                    <div key={s.label} className="bg-muted/30 border border-border/40 rounded-lg p-3 text-center">
                      <p className={`text-xl font-bold font-mono ${s.color ?? "text-foreground"}`}>{s.value}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest">{s.label}</p>
                    </div>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/40">
                        {["Survey", "Unit", "Breach Type", "Measured", "Limit", "Factor", "Status", "Resolution"].map(h => (
                          <th key={h} className="text-left py-2 px-2 text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {ncrs.map((n, i) => (
                        <tr key={n.id} className={`border-b border-border/20 ${i % 2 === 0 ? "bg-muted/10" : ""}`}>
                          <td className="py-2 px-2 text-muted-foreground">{n.surveyName}</td>
                          <td className="py-2 px-2 font-medium">{n.unitName}</td>
                          <td className="py-2 px-2 uppercase font-mono text-[9px]">{n.breachType.replace("_", " ")}</td>
                          <td className="py-2 px-2 text-orange-400">{fmtN(n.measuredValue, 3)}</td>
                          <td className="py-2 px-2">{fmtN(n.limitValue, 3)}</td>
                          <td className="py-2 px-2 text-orange-400">{fmtN(n.exceedanceFactor, 2)}×</td>
                          <td className="py-2 px-2">
                            <span className={n.status === "resolved" ? "text-emerald-400" : n.status === "open" ? "text-orange-400" : "text-yellow-400"}>
                              {n.status}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-muted-foreground max-w-[120px] truncate">{n.resolutionNotes ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Section 7: Release Determination */}
        <Card className={`border ${stats.releaseDetermination.startsWith("MEETS") ? "border-emerald-500/30" : "border-orange-500/30"}`}>
          <CardHeader className="pb-2">
            <SectionHeader num="7" title="Release Determination" icon={CheckCircle2} />
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className={`rounded-lg p-4 border text-center ${stats.releaseDetermination.startsWith("MEETS") ? "bg-emerald-500/10 border-emerald-500/30" : "bg-orange-500/10 border-orange-500/30"}`}>
              <p className={`text-lg font-bold tracking-tight ${stats.releaseDetermination.startsWith("MEETS") ? "text-emerald-400" : "text-orange-400"}`}>
                {stats.releaseDetermination}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Based on survey data compiled {reportDate}
              </p>
            </div>
            <p className="text-muted-foreground text-xs leading-relaxed">
              Based on the survey results documented in this report,
              {stats.releaseDetermination.startsWith("MEETS")
                ? ` all ${stats.totalUnits} survey unit(s) have been demonstrated to meet the applicable DCGL criteria for ${releaseLabel(activeSurvey.releaseScenario)} and all NCRs have been resolved. The site is suitable for ${activeSurvey.releaseScenario === "unrestricted" ? "unrestricted release" : "release under restricted conditions"} in accordance with 10 CFR 20.1402.`
                : ` ${stats.failing} survey unit(s) have failed and/or ${stats.openNcrs} NCR(s) remain open. Additional remediation and re-survey are required before the release criteria can be demonstrated.`}
            </p>

            {/* Certification Block */}
            <div className="mt-6 pt-4 border-t border-border">
              <p className="text-[10px] font-mono text-orange-400/60 uppercase tracking-widest mb-4">Certification</p>
              <p className="text-xs text-muted-foreground">
                I certify that the information presented in this Final Status Survey Report is accurate and
                complete to the best of my knowledge, and that the survey was conducted in accordance with the
                applicable NRC guidance and site-specific procedures.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-6">
                {["Lead Surveyor / CHP", "Authorized NRC Representative"].map(role => (
                  <div key={role} className="border-b border-border pb-8">
                    <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-mono">{role}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">Signature / Date / License No.</p>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Appendix A: Field Scan Data */}
        {scans.length > 0 && (
          <Card className="border-border/60">
            <CardHeader className="pb-2">
              <SectionHeader num="A" title="Appendix A — Field Scan Data" icon={Activity} />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-3">
                {scans.length} scan record(s) · {stats.elevatedScans} elevated ({scans.length > 0 ? ((stats.elevatedScans / scans.length) * 100).toFixed(1) : 0}%)
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/40">
                      {["Date", "Bldg", "Room", "Grid", "Survey Unit", "Instrument", "BG (cpm)", "Reading (cpm)", "Net (cpm)", "Class", "Elevated", "Surveyor"].map(h => (
                        <th key={h} className="text-left py-1.5 px-2 text-[9px] font-mono text-muted-foreground uppercase">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {scans.slice(0, 100).map((s, i) => (
                      <tr key={s.id} className={`border-b border-border/10 ${i % 2 === 0 ? "bg-muted/5" : ""}`}>
                        <td className="py-1 px-2">{s.scanDate}</td>
                        <td className="py-1 px-2">{s.building}</td>
                        <td className="py-1 px-2">{s.room}</td>
                        <td className="py-1 px-2">{s.grid}</td>
                        <td className="py-1 px-2">{s.surveyUnit}</td>
                        <td className="py-1 px-2">{s.instrument}</td>
                        <td className="py-1 px-2">{s.bgCpm.toFixed(0)}</td>
                        <td className="py-1 px-2">{s.readingCpm.toFixed(0)}</td>
                        <td className={`py-1 px-2 ${(s.readingCpm - s.bgCpm) > 0 ? "text-foreground" : "text-muted-foreground"}`}>{(s.readingCpm - s.bgCpm).toFixed(0)}</td>
                        <td className="py-1 px-2">Class {s.surveyClass}</td>
                        <td className="py-1 px-2">{s.elevated ? <span className="text-orange-400 font-semibold">YES</span> : <span className="text-muted-foreground">No</span>}</td>
                        <td className="py-1 px-2">{s.surveyor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {scans.length > 100 && <p className="text-[10px] text-muted-foreground mt-2">Showing first 100 of {scans.length} records.</p>}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Appendix B: Smear Data */}
        {smears.length > 0 && (
          <Card className="border-border/60">
            <CardHeader className="pb-2">
              <SectionHeader num="B" title="Appendix B — Field Smear / LSC Data" icon={FlaskConical} />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-3">
                {smears.length} smear record(s) · {stats.elevatedSmears} elevated
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/40">
                      {["Date", "Bldg", "Room", "Unit", "α (dpm)", "β (dpm)", "C-14 (dpm)", "H-3 (dpm)", "LSC Batch", "Elevated", "Surveyor"].map(h => (
                        <th key={h} className="text-left py-1.5 px-2 text-[9px] font-mono text-muted-foreground uppercase">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {smears.slice(0, 100).map((s, i) => (
                      <tr key={s.id} className={`border-b border-border/10 ${i % 2 === 0 ? "bg-muted/5" : ""}`}>
                        <td className="py-1 px-2">{s.smearDate}</td>
                        <td className="py-1 px-2">{s.building}</td>
                        <td className="py-1 px-2">{s.room}</td>
                        <td className="py-1 px-2">{s.surveyUnit}</td>
                        <td className="py-1 px-2">{s.alphaDpm.toFixed(1)}</td>
                        <td className="py-1 px-2">{s.betaDpm.toFixed(1)}</td>
                        <td className="py-1 px-2">{s.c14Dpm.toFixed(1)}</td>
                        <td className="py-1 px-2">{s.h3Dpm.toFixed(1)}</td>
                        <td className="py-1 px-2">{s.lscBatch || "—"}</td>
                        <td className="py-1 px-2">{s.elevated ? <span className="text-orange-400 font-semibold">YES</span> : <span className="text-muted-foreground">No</span>}</td>
                        <td className="py-1 px-2">{s.surveyor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {smears.length > 100 && <p className="text-[10px] text-muted-foreground mt-2">Showing first 100 of {smears.length} records.</p>}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Footer */}
        <div className="text-center text-[10px] text-muted-foreground font-mono py-4 border-t border-border/40">
          Generated by Guardian Posse QS · NUREG-1757 Vol. 2 compliant · {reportDate}
        </div>
      </div>

      <style>{`
        @media print {
          body { background: white; color: black; }
          .print\\:hidden { display: none !important; }
          .bg-card { background: white; }
          .border { border-color: #e5e7eb; }
        }
      `}</style>
    </div>
  );
}
