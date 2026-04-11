/**
 * Scoping / Characterization Survey Report
 *
 * Intermediate survey reports that bridge the HSA to the Final Status Survey.
 * Scoping surveys are typically the first radiological surveys conducted after
 * plant shutdown. Characterization surveys follow to refine the understanding
 * of contamination extent and magnitude.
 *
 * References:
 *   - MARSSIM (NUREG-1575) §5 — Survey Design
 *   - MARSSIM §6 — Implementation of Survey Design
 *   - NUREG-1757 Vol. 2 Rev. 1 §3 — Site Characterization
 *   - EPA QA/G-4 — Data Quality Objectives
 *   - IAEA Safety Reports Series No. 65 — Decommissioning of Nuclear Facilities
 */

import { useState } from "react";
import { useParams } from "wouter";
import {
  FlaskConical, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Info, Plus, Trash2, BarChart3, Layers, MapPin, Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface SurveyFinding {
  id: string;
  locationId: string;
  building: string;
  room: string;
  media: string;
  instrument: string;
  measurementType: string;
  result: string;
  units: string;
  mdcAchieved: string;
  dcglEW: string;
  percentDCGL: string;
  status: "above-dcgl" | "below-dcgl" | "needs-investigation" | "";
  notes: string;
}

interface CharSurveyState {
  // Admin
  facilityName: string; docketNumber: string; reportNumber: string;
  reportDate: string; revision: string; preparedBy: string;
  reviewedBy: string; approvedBy: string;
  surveyType: string; surveyPhase: string; surveyDate: string; surveyEndDate: string;
  surveyOrganization: string; hsaReference: string;
  // Objectives
  surveyObjectives: string; scopeDescription: string;
  areasIncluded: string; areasExcluded: string; targetNuclides: string;
  // Methods & Equipment
  instrumentsUsed: string; calibrationStatus: string;
  scanMethod: string; staticMethod: string; sampleCollectionMethod: string;
  labName: string; labTAT: string; mdcGoal: string;
  // Background
  backgroundAreas: string; backgroundDoseRate: string;
  backgroundSurfaceConc: string; backgroundMethod: string;
  // Findings
  findings: SurveyFinding[];
  // Results Summary
  highestMeasurement: string; averageMeasurement: string;
  areasAboveDCGL: string; areasBelowDCGL: string;
  anomaliesIdentified: string;
  // Interpretation
  resultsInterpretation: string; comparisonToHSA: string;
  classificationRevisions: string;
  // Recommendations
  recommendations: string; additionalSurveysNeeded: string;
  remediationNeeded: string; nextPhase: string;
}

const newFinding = (): SurveyFinding => ({
  id: crypto.randomUUID(), locationId: "", building: "", room: "", media: "concrete",
  instrument: "", measurementType: "scan", result: "", units: "dpm/100cm²",
  mdcAchieved: "", dcglEW: "", percentDCGL: "", status: "", notes: "",
});

const defaultState: CharSurveyState = {
  facilityName: "", docketNumber: "", reportNumber: "", reportDate: "",
  revision: "0", preparedBy: "", reviewedBy: "", approvedBy: "",
  surveyType: "characterization", surveyPhase: "", surveyDate: "", surveyEndDate: "",
  surveyOrganization: "", hsaReference: "",
  surveyObjectives: "", scopeDescription: "", areasIncluded: "", areasExcluded: "",
  targetNuclides: "", instrumentsUsed: "", calibrationStatus: "", scanMethod: "",
  staticMethod: "", sampleCollectionMethod: "", labName: "", labTAT: "", mdcGoal: "",
  backgroundAreas: "", backgroundDoseRate: "", backgroundSurfaceConc: "", backgroundMethod: "",
  findings: [],
  highestMeasurement: "", averageMeasurement: "", areasAboveDCGL: "", areasBelowDCGL: "",
  anomaliesIdentified: "", resultsInterpretation: "", comparisonToHSA: "",
  classificationRevisions: "", recommendations: "", additionalSurveysNeeded: "",
  remediationNeeded: "", nextPhase: "",
};

const SECTIONS = [
  { id: "admin",    label: "Administrative Information",       reg: "NUREG-1757 §3" },
  { id: "obj",      label: "Survey Objectives & Scope",        reg: "MARSSIM §5.1 / EPA QA/G-4" },
  { id: "methods",  label: "Methods, Instruments & QC",        reg: "MARSSIM §7" },
  { id: "bg",       label: "Background Reference Data",        reg: "MARSSIM §4.4 / §8.3" },
  { id: "findings", label: "Survey Findings (Data Table)",     reg: "MARSSIM §8" },
  { id: "results",  label: "Results Summary",                  reg: "MARSSIM §8 / NUREG-1757 §3.3" },
  { id: "interp",   label: "Interpretation & Classification",  reg: "MARSSIM §5.4" },
  { id: "recom",    label: "Recommendations & Next Steps",     reg: "NUREG-1757 §3.4" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: CharSurveyState): boolean {
  switch (id) {
    case "admin":    return [d.facilityName, d.docketNumber, d.preparedBy, d.reportDate, d.surveyDate].every(f);
    case "obj":      return [d.surveyObjectives, d.areasIncluded, d.targetNuclides].every(f);
    case "methods":  return [d.instrumentsUsed, d.calibrationStatus, d.mdcGoal].every(f);
    case "bg":       return [d.backgroundAreas, d.backgroundSurfaceConc].every(f);
    case "findings": return d.findings.length > 0;
    case "results":  return [d.highestMeasurement, d.areasAboveDCGL].every(f);
    case "interp":   return [d.resultsInterpretation, d.comparisonToHSA].every(f);
    case "recom":    return [d.recommendations, d.nextPhase].every(f);
    default:         return false;
  }
}

const STATUS_LABELS: Record<string, string> = {
  "above-dcgl": "Above DCGL_EW",
  "below-dcgl": "Below DCGL_EW",
  "needs-investigation": "Needs Investigation",
};
const STATUS_COLORS: Record<string, string> = {
  "above-dcgl":         "text-red-400 border-red-700/40 bg-red-950/20",
  "below-dcgl":         "text-green-400 border-green-700/40 bg-green-950/10",
  "needs-investigation":"text-yellow-400 border-yellow-700/40 bg-yellow-950/20",
  "":                   "border-slate-700",
};

export default function CharSurvey() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<CharSurveyState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof CharSurveyState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof CharSurveyState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const addFinding = () => setD(p => ({ ...p, findings: [...p.findings, newFinding()] }));
  const removeFinding = (id: string) => setD(p => ({ ...p, findings: p.findings.filter(f => f.id !== id) }));
  const setFinding = (id: string, k: keyof SurveyFinding, v: string) =>
    setD(p => ({
      ...p, findings: p.findings.map(f => {
        if (f.id !== id) return f;
        const updated = { ...f, [k]: v };
        if ((k === "result" || k === "dcglEW") && updated.result && updated.dcglEW) {
          const pct = ((parseFloat(updated.result) / parseFloat(updated.dcglEW)) * 100).toFixed(1);
          updated.percentDCGL = pct;
          updated.status = parseFloat(pct) > 100 ? "above-dcgl" : parseFloat(pct) > 50 ? "needs-investigation" : "below-dcgl";
        }
        return updated;
      }),
    }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);
  const aboveCount = d.findings.filter(f => f.status === "above-dcgl").length;
  const belowCount = d.findings.filter(f => f.status === "below-dcgl").length;
  const investCount = d.findings.filter(f => f.status === "needs-investigation").length;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">{d.surveyType === "scoping" ? "SCOPING" : "CHARACTERIZATION"} SURVEY REPORT</h1>
        <p className="text-sm">MARSSIM NUREG-1575 | {d.facilityName} — Docket {d.docketNumber} | Report {d.reportNumber}</p>
        <p className="text-sm">Survey Dates: {d.surveyDate} – {d.surveyEndDate} | Prepared: {d.preparedBy} | {d.reportDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FlaskConical className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Scoping / Characterization Survey Report</h1>
            </div>
            <p className="text-slate-400 text-sm">MARSSIM NUREG-1575 §5–6 · NUREG-1757 Vol. 2 §3 — Pre-FSS Intermediate Survey</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">MARSSIM §5–6</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1757 §3</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Pre-FSS</Badge>
            </div>
          </div>
          <div className="flex gap-2">
            <Select value={d.surveyType} onValueChange={v => setVal("surveyType", v)}>
              <SelectTrigger className="bg-slate-800 border-slate-600 w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="scoping">Scoping Survey</SelectItem>
                <SelectItem value="characterization">Characterization Survey</SelectItem>
                <SelectItem value="remediation-support">Remediation Support Survey</SelectItem>
                <SelectItem value="confirmatory">Confirmatory Survey</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
              <Printer className="h-4 w-4 mr-2" /> Print
            </Button>
          </div>
        </div>

        {d.findings.length > 0 && (
          <div className="mt-4 grid grid-cols-4 gap-3">
            {[
              { label: "Total Measurements", value: d.findings.length, color: "text-white" },
              { label: "Above DCGL_EW", value: aboveCount, color: "text-red-400" },
              { label: "Needs Investigation (>50%)", value: investCount, color: "text-yellow-400" },
              { label: "Below DCGL_EW", value: belowCount, color: "text-green-400" },
            ].map(s => (
              <Card key={s.label} className="bg-slate-800/80 border-slate-700">
                <CardContent className="p-3 text-center">
                  <p className="text-xs text-slate-400">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Card className="mt-4 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Report Completeness</span>
              <span className="text-sm font-bold text-orange-400">{completedCount} / {SECTIONS.length} sections</span>
            </div>
            <Progress value={pct} className="h-2" />
          </CardContent>
        </Card>
      </div>

      {SECTIONS.map(sec => {
        const done = secComplete(sec.id, d);
        const isOpen = open[sec.id];
        return (
          <Card key={sec.id} className={`border ${done ? "border-green-700/60" : "border-slate-700"} bg-slate-900/60`}>
            <CardHeader className="p-4 cursor-pointer flex flex-row items-center justify-between" onClick={() => toggle(sec.id)}>
              <div className="flex items-center gap-3">
                <FlaskConical className={`h-5 w-5 ${done ? "text-green-400" : "text-orange-400"}`} />
                <div><p className="font-semibold text-white text-sm">{sec.label}</p><p className="text-xs text-slate-500">{sec.reg}</p></div>
              </div>
              <div className="flex items-center gap-2">
                {done ? <CheckCircle2 className="h-5 w-5 text-green-400" /> : <AlertCircle className="h-5 w-5 text-slate-500" />}
                {isOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
              </div>
            </CardHeader>
            {isOpen && (
              <CardContent className="px-4 pb-4 pt-0 space-y-4">

                {sec.id === "admin" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Docket Number *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Number</Label><Input value={d.reportNumber} onChange={set("reportNumber")} placeholder="CHAR-2026-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Survey Start Date *</Label><Input type="date" value={d.surveyDate} onChange={set("surveyDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Survey End Date</Label><Input type="date" value={d.surveyEndDate} onChange={set("surveyEndDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Date *</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Survey Organization</Label><Input value={d.surveyOrganization} onChange={set("surveyOrganization")} placeholder="ABC Radiological Services, Inc." className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>HSA Report Reference</Label><Input value={d.hsaReference} onChange={set("hsaReference")} placeholder="HSA-2025-001, Rev. 2" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "obj" && (
                  <>
                    <div><Label>Survey Objectives *</Label><Textarea value={d.surveyObjectives} onChange={set("surveyObjectives")} rows={3} placeholder="1. Determine the extent and magnitude of residual radioactive contamination in the reactor building (Elev. 0–60 ft).\n2. Identify areas requiring remediation prior to FSS.\n3. Refine MARSSIM classification assignments from the HSA.\n4. Collect background data from reference areas..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Scope Description</Label><Textarea value={d.scopeDescription} onChange={set("scopeDescription")} rows={2} placeholder="This characterization survey covers all accessible areas of the reactor building and radwaste building. It follows the scoping survey conducted in Q1 2025 (Report SCOPING-2025-001)..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Areas Included *</Label><Input value={d.areasIncluded} onChange={set("areasIncluded")} placeholder="Reactor Building (all elevations), Radwaste Building, Primary Piping Corridors" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Areas Excluded</Label><Input value={d.areasExcluded} onChange={set("areasExcluded")} placeholder="Turbine Building (covered by separate survey plan), Spent Fuel Pool area (active, separate safety plan required)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Target Radionuclides *</Label><Input value={d.targetNuclides} onChange={set("targetNuclides")} placeholder="Cs-137, Co-60 (primary scan nuclides); Sr-90, H-3 (sample analysis)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "methods" && (
                  <>
                    <div><Label>Instruments Used *</Label><Textarea value={d.instrumentsUsed} onChange={set("instrumentsUsed")} rows={2} placeholder="Scan: Ludlum 2241-3 with 43-5 GM (Cal. due: 6/2026). Direct: same instrument in count mode. Gamma spec: portable HPGe (ORTEC Detective-EX). Dose rate: Ludlum 9-7 ion chamber..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Calibration Status *</Label><Input value={d.calibrationStatus} onChange={set("calibrationStatus")} placeholder="All instruments calibrated within 12 months; source-checked daily; calibration records on file" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Scan Method</Label><Input value={d.scanMethod} onChange={set("scanMethod")} placeholder="100% coverage scan at 0.5 m/s, 25 cm detector-to-surface, alarm at 2× background" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Static Measurement Method</Label><Input value={d.staticMethod} onChange={set("staticMethod")} placeholder="1-minute count at grid nodes; 200 cm² detector area; net cpm converted to dpm/100cm² via efficiency" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Sample Collection Method</Label><Input value={d.sampleCollectionMethod} onChange={set("sampleCollectionMethod")} placeholder="Smear surveys per MARSSIM Table 7.1; core samples via Hilti DD 150-U diamond coring; soil samples per EPA Region 4 SOP" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Laboratory</Label><Input value={d.labName} onChange={set("labName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Lab TAT</Label><Input value={d.labTAT} onChange={set("labTAT")} placeholder="14 business days" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>MDC Goal *</Label><Input value={d.mdcGoal} onChange={set("mdcGoal")} placeholder="≤ 10% of DCGL_EW" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "bg" && (
                  <>
                    <div><Label>Background Reference Areas *</Label><Textarea value={d.backgroundAreas} onChange={set("backgroundAreas")} rows={2} placeholder="REF-01: NE perimeter fence line (unimpacted soil). REF-02: Administrative building parking lot (paved). REF-03: West shoreline (analogous outdoor surface). Each reference area: 40 measurements collected." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Background Dose Rate (mean)</Label><Input value={d.backgroundDoseRate} onChange={set("backgroundDoseRate")} placeholder="8 µR/hr" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Background Surface Conc. (mean) *</Label><Input value={d.backgroundSurfaceConc} onChange={set("backgroundSurfaceConc")} placeholder="380 dpm/100cm²" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Background Determination Method</Label><Input value={d.backgroundMethod} onChange={set("backgroundMethod")} placeholder="In-situ gamma spec; 40 measurements per reference area" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "findings" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Enter key survey findings. For large datasets, summarize representative measurements and anomalies.</p>
                      <Button onClick={addFinding} size="sm" className="bg-orange-600 hover:bg-orange-700"><Plus className="h-4 w-4 mr-1" /> Add Measurement</Button>
                    </div>
                    {d.findings.length === 0 && (
                      <div className="text-center py-6 text-slate-500 border border-dashed border-slate-700 rounded-lg">No measurements added yet</div>
                    )}
                    {d.findings.map((finding, idx) => (
                      <div key={finding.id} className={`p-3 rounded border ${STATUS_COLORS[finding.status]}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-orange-400">#{idx + 1} {finding.locationId && `— ${finding.locationId}`}</span>
                          <div className="flex items-center gap-2">
                            {finding.status && <Badge variant="outline" className={`text-xs ${finding.status === "above-dcgl" ? "border-red-500 text-red-400" : finding.status === "below-dcgl" ? "border-green-500 text-green-400" : "border-yellow-500 text-yellow-400"}`}>{STATUS_LABELS[finding.status]}</Badge>}
                            <Button onClick={() => removeFinding(finding.id)} size="sm" variant="ghost" className="text-red-400 hover:text-red-300 h-6 w-6 p-0"><Trash2 className="h-3 w-3" /></Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                          <div><Label className="text-xs">Location ID</Label><Input value={finding.locationId} onChange={e => setFinding(finding.id, "locationId", e.target.value)} placeholder="RB-E0-001" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Building</Label><Input value={finding.building} onChange={e => setFinding(finding.id, "building", e.target.value)} placeholder="Reactor Bldg" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Room/Elev.</Label><Input value={finding.room} onChange={e => setFinding(finding.id, "room", e.target.value)} placeholder="Elev. 0 ft" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Media</Label>
                            <Select value={finding.media} onValueChange={v => setFinding(finding.id, "media", v)}>
                              <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-7"><SelectValue /></SelectTrigger>
                              <SelectContent>{["concrete","soil","metal","painted surface","drain"].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div><Label className="text-xs">Type</Label>
                            <Select value={finding.measurementType} onValueChange={v => setFinding(finding.id, "measurementType", v)}>
                              <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-7"><SelectValue /></SelectTrigger>
                              <SelectContent>{["scan","direct","smear","sample","dose-rate","gamma-spec"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
                          <div><Label className="text-xs">Result</Label><Input value={finding.result} onChange={e => setFinding(finding.id, "result", e.target.value)} placeholder="12,500" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Units</Label>
                            <Select value={finding.units} onValueChange={v => setFinding(finding.id, "units", v)}>
                              <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-7"><SelectValue /></SelectTrigger>
                              <SelectContent>{["dpm/100cm²","pCi/g","µR/hr","mR/hr","cpm","Bq/kg"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div><Label className="text-xs">DCGL_EW</Label><Input value={finding.dcglEW} onChange={e => setFinding(finding.id, "dcglEW", e.target.value)} placeholder="8300" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">% of DCGL</Label><Input value={finding.percentDCGL} readOnly placeholder="auto" className="bg-slate-900/50 border-slate-700 mt-1 text-xs h-7 text-slate-400" /></div>
                        </div>
                        {finding.percentDCGL && (
                          <div className="mt-1"><Progress value={Math.min(parseFloat(finding.percentDCGL), 100)} className={`h-1 ${parseFloat(finding.percentDCGL) > 100 ? "[&>div]:bg-red-500" : parseFloat(finding.percentDCGL) > 50 ? "[&>div]:bg-yellow-500" : "[&>div]:bg-green-500"}`} /></div>
                        )}
                      </div>
                    ))}
                  </>
                )}

                {sec.id === "results" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Highest Single Measurement *</Label><Input value={d.highestMeasurement} onChange={set("highestMeasurement")} placeholder="45,200 dpm/100cm² (Cs-137) — Location RB-E0-047, reactor building floor drain" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Average / Median Measurement</Label><Input value={d.averageMeasurement} onChange={set("averageMeasurement")} placeholder="Mean: 3,800 dpm/100cm²; Median: 1,200 dpm/100cm²" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Areas / Locations Above DCGL_EW *</Label><Textarea value={d.areasAboveDCGL} onChange={set("areasAboveDCGL")} rows={3} placeholder="12 locations above DCGL_EW (8,300 dpm/100cm²):\n- Reactor building floor, Elev. 0 ft (8 locations, 680–1,450% DCGL)\n- Reactor coolant pump pits (3 locations, 220–580% DCGL)\n- Floor drain channel, reactor building (1 location, 180% DCGL)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Areas Below DCGL_EW (representative)</Label><Textarea value={d.areasBelowDCGL} onChange={set("areasBelowDCGL")} rows={3} placeholder="Turbine building operating floor — all measurements < 15% DCGL\nAuxiliary building offices — all measurements at or near background\nOutdoor paved areas — at background" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Anomalies / Hot Spots Identified</Label><Textarea value={d.anomaliesIdentified} onChange={set("anomaliesIdentified")} rows={2} placeholder="One elevated area identified in reactor building floor drain (DCGL_EMDC exceedance — 1,450% DCGL). Confirmed by replicate measurements. Area staked and posted. Requires remediation before FSS." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "interp" && (
                  <>
                    <div><Label>Results Interpretation *</Label><Textarea value={d.resultsInterpretation} onChange={set("resultsInterpretation")} rows={3} placeholder="The characterization survey confirms the HSA assessment that the reactor building is the primary contaminated area. Cs-137 and Co-60 contamination is concentrated in the lower elevations consistent with coolant leak history. Turbine building contamination is limited and consistent with secondary-side contact levels expected from operating history..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Comparison to HSA Predictions *</Label><Textarea value={d.comparisonToHSA} onChange={set("comparisonToHSA")} rows={2} placeholder="Results are broadly consistent with HSA predictions. The turbine building shows lower contamination than predicted in the HSA — reclassification from Class 2 to Class 3 is recommended for operating floor and above. One area (floor drain) shows higher contamination than predicted — Class 1 designation confirmed..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Classification Revisions (if any)</Label><Textarea value={d.classificationRevisions} onChange={set("classificationRevisions")} rows={2} placeholder="Turbine Building operating floor (Elev. +20 ft): reclassify from Class 2 → Class 3 based on characterization results.\nReactor building Elev. 0 ft floor drain: retain Class 1; expand boundary by 50 ft to encompass confirmed contamination..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "recom" && (
                  <>
                    <div><Label>Recommendations *</Label><Textarea value={d.recommendations} onChange={set("recommendations")} rows={3} placeholder="1. Initiate remediation of 12 above-DCGL locations before FSS — develop DWP for each area.\n2. Revise Survey Unit Classification Report to reflect turbine building reclassification.\n3. Conduct additional sampling in groundwater monitoring wells — H-3 results indicate possible pathway.\n4. No further pre-FSS characterization required for outdoor areas..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Additional Surveys Needed?</Label><Input value={d.additionalSurveysNeeded} onChange={set("additionalSurveysNeeded")} placeholder="Groundwater scoping survey required — see separate Survey Plan" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Remediation Required?</Label><Input value={d.remediationNeeded} onChange={set("remediationNeeded")} placeholder="Yes — 12 locations require remediation per DWPs to be developed. Estimated timeline: Q3–Q4 2026." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Next Phase *</Label><Input value={d.nextPhase} onChange={set("nextPhase")} placeholder="Following remediation, conduct Final Status Survey per Survey Plan SP-FSS-2026-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

              </CardContent>
            )}
          </Card>
        );
      })}

      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <h3 className="font-semibold text-white mb-3">Approval Signatures</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["Prepared By / HP Surveyor", "Reviewed By / QA", "Approved By / RP Manager"].map(r => (
              <div key={r}><p className="text-xs text-slate-500 mb-1">{r}</p><div className="border-b border-slate-600 h-8 mt-4" /><p className="text-xs text-slate-500 mt-1">Signature / Date</p></div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
