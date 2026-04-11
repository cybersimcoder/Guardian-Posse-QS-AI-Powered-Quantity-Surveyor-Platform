/**
 * Radiation Protection Program Annual Report
 *
 * Required annually under 10 CFR 20 — summarizes occupational doses, effluent
 * releases, ALARA program performance, and radiological program changes.
 * This is a site-level aggregate report submitted to NRC (and Agreement States).
 *
 * References:
 *   - 10 CFR 20.2206 — Reports of Individual Monitoring
 *   - 10 CFR 50.36a — Technical Specifications for Effluents
 *   - Appendix I to 10 CFR Part 50 — Numerical Guides for Design Objectives
 *   - 10 CFR 20.1501 — General Provisions (monitoring requirements)
 *   - NUREG-0040 — Licensee Contractor and Vendor Radiation Exposure Report
 *   - RG 4.15 — Quality Assurance for Radiological Monitoring Programs
 */

import { useState } from "react";
import { useParams } from "wouter";
import { HubAutoFill } from "@/components/HubAutoFill";
import {
  Activity, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Users, Zap, Wind, FileText, BarChart3, Info, Shield,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AIAssistButton } from "@/components/AIAssistButton";
import { Progress } from "@/components/ui/progress";

interface DoseRecord {
  category: string; count: number | string; avgDose: string;
  maxIndividualDose: string; collectiveDose: string; doseUnits: string;
}

interface EffluentRecord {
  pathway: string; nuclide: string; release: string;
  units: string; limit: string; percentLimit: string;
}

interface RPAnnualState {
  // Admin
  facilityName: string; docketNumber: string; licenseNumber: string;
  reportYear: string; reportDate: string; preparedBy: string;
  reviewedBy: string; approvedBy: string;
  // ALARA Program Performance
  alaraGoal: string; alaraActual: string; alaraVarianceExplanation: string;
  alaraProgramChanges: string; alaraHighDoseActions: string;
  alaraAuditDate: string;
  // Occupational Dose Summary (10 CFR 20.2206)
  totalOccupationalPersonRem: string; totalWorkersMonitored: string;
  workersExceeding100mRem: string; maxIndividualDose: string;
  radiationWorkerAvgDose: string;
  doseRecords: DoseRecord[];
  // Effluent Monitoring
  liquidEffluentSummary: string; gaseousEffluentSummary: string;
  effluents: EffluentRecord[];
  // Environmental Monitoring
  rempConducted: boolean; rempResults: string; offSiteMaxDose: string;
  groundwaterMonitoring: string; groundwaterResults: string;
  // Incidents & Events
  radiologicalIncidents: string; lersSubmitted: string;
  contaminationEvents: string; personalContamination: string;
  // RP Program Changes
  rpProgramChanges: string; procedureRevisions: string;
  instrumentUpdates: string; trainingCompleted: string;
  // D&D Specific
  demolitionActivities: string; wasteGenerationSummary: string;
  surveyActivitiesSummary: string; freeReleaseActivities: string;
  // Corrective Actions
  significantCorrective: string; openItems: string;
  // Certification
  certName: string; certTitle: string; certDate: string;
}

const defaultDoseRecords: DoseRecord[] = [
  { category: "Radiation Workers (Licensee)", count: "", avgDose: "", maxIndividualDose: "", collectiveDose: "", doseUnits: "mrem" },
  { category: "Radiation Workers (Contractor)", count: "", avgDose: "", maxIndividualDose: "", collectiveDose: "", doseUnits: "mrem" },
  { category: "Non-Radiation Workers Monitored", count: "", avgDose: "", maxIndividualDose: "", collectiveDose: "", doseUnits: "mrem" },
];

const defaultEffluents: EffluentRecord[] = [
  { pathway: "Liquid", nuclide: "H-3 (tritium)", release: "", units: "µCi", limit: "", percentLimit: "" },
  { pathway: "Liquid", nuclide: "Total Radioactivity (excl. H-3)", release: "", units: "µCi", limit: "", percentLimit: "" },
  { pathway: "Gaseous", nuclide: "Noble gases", release: "", units: "µCi", limit: "", percentLimit: "" },
  { pathway: "Gaseous", nuclide: "Radioiodines", release: "", units: "µCi", limit: "", percentLimit: "" },
];

const defaultState: RPAnnualState = {
  facilityName: "", docketNumber: "", licenseNumber: "",
  reportYear: new Date().getFullYear().toString(), reportDate: "",
  preparedBy: "", reviewedBy: "", approvedBy: "",
  alaraGoal: "", alaraActual: "", alaraVarianceExplanation: "",
  alaraProgramChanges: "", alaraHighDoseActions: "", alaraAuditDate: "",
  totalOccupationalPersonRem: "", totalWorkersMonitored: "",
  workersExceeding100mRem: "", maxIndividualDose: "", radiationWorkerAvgDose: "",
  doseRecords: defaultDoseRecords,
  liquidEffluentSummary: "", gaseousEffluentSummary: "",
  effluents: defaultEffluents,
  rempConducted: true, rempResults: "", offSiteMaxDose: "",
  groundwaterMonitoring: "", groundwaterResults: "",
  radiologicalIncidents: "", lersSubmitted: "",
  contaminationEvents: "", personalContamination: "",
  rpProgramChanges: "", procedureRevisions: "", instrumentUpdates: "", trainingCompleted: "",
  demolitionActivities: "", wasteGenerationSummary: "",
  surveyActivitiesSummary: "", freeReleaseActivities: "",
  significantCorrective: "", openItems: "",
  certName: "", certTitle: "", certDate: "",
};

const SECTIONS = [
  { id: "admin",    icon: FileText,  label: "Administrative Information",             reg: "10 CFR 20.2206" },
  { id: "alara",    icon: Zap,       label: "ALARA Program Performance",              reg: "10 CFR 20.1101" },
  { id: "dose",     icon: Users,     label: "Occupational Dose Summary",              reg: "10 CFR 20.2206 / NUREG-0040" },
  { id: "effluent", icon: Wind,      label: "Effluent Monitoring Summary",            reg: "10 CFR 50.36a / App. I" },
  { id: "enviro",   icon: Activity,  label: "Environmental / Groundwater Monitoring", reg: "RG 4.15" },
  { id: "events",   icon: Shield,    label: "Radiological Events & Incidents",        reg: "10 CFR 20.2202 / 50.72" },
  { id: "changes",  icon: FileText,  label: "RP Program Changes",                     reg: "10 CFR 50.54(a)" },
  { id: "dd",       icon: BarChart3, label: "D&D-Specific Activities",                reg: "NUREG-1757 §5" },
  { id: "correct",  icon: CheckCircle2, label: "Corrective Actions & Open Items",    reg: "10 CFR 50 App. B" },
  { id: "cert",     icon: FileText,  label: "Certification",                          reg: "10 CFR 20.2206" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: RPAnnualState): boolean {
  switch (id) {
    case "admin":    return [d.facilityName, d.docketNumber, d.reportYear, d.preparedBy].every(f);
    case "alara":    return [d.alaraGoal, d.alaraActual].every(f);
    case "dose":     return [d.totalOccupationalPersonRem, d.totalWorkersMonitored].every(f);
    case "effluent": return [d.liquidEffluentSummary, d.gaseousEffluentSummary].every(f);
    case "enviro":   return [d.rempResults, d.groundwaterMonitoring].every(f);
    case "events":   return [d.radiologicalIncidents, d.lersSubmitted].every(f);
    case "changes":  return [d.rpProgramChanges].every(f);
    case "dd":       return [d.demolitionActivities, d.surveyActivitiesSummary].every(f);
    case "correct":  return [d.significantCorrective].every(f);
    case "cert":     return [d.certName, d.certTitle, d.certDate].every(f);
    default:         return false;
  }
}

export default function RPAnnualReport() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<RPAnnualState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof RPAnnualState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const setDoseRecord = (idx: number, k: keyof DoseRecord, v: string) =>
    setD(p => ({ ...p, doseRecords: p.doseRecords.map((r, i) => i === idx ? { ...r, [k]: v } : r) }));

  const setEffluent = (idx: number, k: keyof EffluentRecord, v: string) =>
    setD(p => ({
      ...p, effluents: p.effluents.map((e, i) => {
        if (i !== idx) return e;
        const updated = { ...e, [k]: v };
        if ((k === "release" || k === "limit") && updated.release && updated.limit) {
          updated.percentLimit = ((parseFloat(updated.release) / parseFloat(updated.limit)) * 100).toFixed(1);
        }
        return updated;
      }),
    }));

  const [hubApplied, setHubApplied] = useState(0);
  const applyHub = (hub: import("@/hooks/useProjectHub").ProjectHub) => {
    setD(p => ({
      ...p,
      facilityName:  hub.facilityName    || p.facilityName,
      licenseNumber: hub.licenseNumber   || p.licenseNumber,
      docketNumber:  hub.docketNumber    || p.docketNumber,
      preparedBy:    hub.rpManager || hub.rpsName || p.preparedBy,
      certName:      hub.siteVP          || p.certName,
    }));
    setHubApplied(p => p + 1);
  };

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">RADIATION PROTECTION PROGRAM ANNUAL REPORT — {d.reportYear}</h1>
        <p className="text-sm">10 CFR 20.2206 | {d.facilityName} — Docket {d.docketNumber} | License {d.licenseNumber}</p>
        <p className="text-sm">Prepared: {d.preparedBy} | Date: {d.reportDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Activity className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">RP Program Annual Report</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 20.2206 · Occupational Dose, Effluents, ALARA, Program Changes</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 20.2206</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Annual Report</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NRC Submittal</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <Card className="mt-3 bg-blue-950/40 border border-blue-800/50">
          <CardContent className="p-3 text-blue-300 text-xs flex gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>This annual report must be submitted to NRC and applicable Agreement States by March 31 of the following year per 10 CFR 20.2206(b). For decommissioning sites, the report should include D&D-specific activities, waste generation, survey campaign summaries, and free-release activities.</span>
          </CardContent>
        </Card>

        <Card className="mt-3 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Report Completeness</span>
              <span className="text-sm font-bold text-orange-400">{completedCount} / {SECTIONS.length} sections</span>
            </div>
            <Progress value={pct} className="h-2" />
          </CardContent>
        </Card>
      </div>

      <HubAutoFill
        onApply={applyHub}
        fields={["Facility Name", "License No.", "Docket No.", "Prepared By", "Certifying Official"]}
        projectId={projectId ? Number(projectId) : null}
        appliedCount={hubApplied}
      />

      {SECTIONS.map(sec => {
        const done = secComplete(sec.id, d);
        const isOpen = open[sec.id];
        return (
          <Card key={sec.id} className={`border ${done ? "border-green-700/60" : "border-slate-700"} bg-slate-900/60`}>
            <CardHeader className="p-4 cursor-pointer flex flex-row items-center justify-between" onClick={() => toggle(sec.id)}>
              <div className="flex items-center gap-3">
                <sec.icon className={`h-5 w-5 ${done ? "text-green-400" : "text-orange-400"}`} />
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
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Docket No. *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>License No.</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Year *</Label><Input value={d.reportYear} onChange={set("reportYear")} placeholder="2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Date</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "alara" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>ALARA Collective Dose Goal (person-rem) *</Label><Input value={d.alaraGoal} onChange={set("alaraGoal")} placeholder="2.5 person-rem for FY 2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Actual Collective Dose Achieved *</Label><Input value={d.alaraActual} onChange={set("alaraActual")} placeholder="1.8 person-rem (72% of goal)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Variance Explanation (if actual &gt; goal)</Label><Input value={d.alaraVarianceExplanation} onChange={set("alaraVarianceExplanation")} placeholder="N/A — actual dose was below goal; primarily attributed to expanded remote tooling use during reactor building work" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>ALARA Program Changes or Improvements</Label><AIAssistButton documentType="rp-annual-report" sectionId="alaraProgramChanges" fieldLabel="ALARA Program Changes" currentContent={d.alaraProgramChanges} onApply={v => setD(p => ({...p, alaraProgramChanges: v}))} /></div>
                      <Textarea value={d.alaraProgramChanges} onChange={set("alaraProgramChanges")} rows={2} placeholder="Implemented remote-controlled scarification system in Q2 2025 — reduced worker time in high-dose areas by estimated 40%. Pre-job briefing quality improvements per ALARA audit recommendation..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Actions Taken for High-Dose Workers</Label><Input value={d.alaraHighDoseActions} onChange={set("alaraHighDoseActions")} placeholder="2 workers exceeded 500 mrem threshold — ALARA interviews conducted; no dose exceeding 10 CFR 20.1201 limits; work scope changes implemented" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>ALARA Program Audit Date</Label><Input type="date" value={d.alaraAuditDate} onChange={set("alaraAuditDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "dose" && (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div><Label>Total Collective Dose (person-rem) *</Label><Input value={d.totalOccupationalPersonRem} onChange={set("totalOccupationalPersonRem")} placeholder="1.82" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Total Workers Monitored *</Label><Input value={d.totalWorkersMonitored} onChange={set("totalWorkersMonitored")} placeholder="87" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Workers &gt;100 mrem</Label><Input value={d.workersExceeding100mRem} onChange={set("workersExceeding100mRem")} placeholder="12" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Max Individual Dose (mrem)</Label><Input value={d.maxIndividualDose} onChange={set("maxIndividualDose")} placeholder="740" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead><tr className="bg-slate-800 text-slate-300 text-left">
                          <th className="p-2">Worker Category</th><th className="p-2">Count</th><th className="p-2">Avg Dose (mrem)</th><th className="p-2">Max Individual (mrem)</th><th className="p-2">Collective (person-rem)</th>
                        </tr></thead>
                        <tbody>
                          {d.doseRecords.map((r, idx) => (
                            <tr key={idx} className="border-t border-slate-800">
                              <td className="p-2 text-slate-300">{r.category}</td>
                              <td className="p-1"><Input value={String(r.count)} onChange={e => setDoseRecord(idx, "count", e.target.value)} className="bg-slate-900 border-slate-700 text-xs h-7 w-16" /></td>
                              <td className="p-1"><Input value={r.avgDose} onChange={e => setDoseRecord(idx, "avgDose", e.target.value)} className="bg-slate-900 border-slate-700 text-xs h-7 w-20" /></td>
                              <td className="p-1"><Input value={r.maxIndividualDose} onChange={e => setDoseRecord(idx, "maxIndividualDose", e.target.value)} className="bg-slate-900 border-slate-700 text-xs h-7 w-20" /></td>
                              <td className="p-1"><Input value={r.collectiveDose} onChange={e => setDoseRecord(idx, "collectiveDose", e.target.value)} className="bg-slate-900 border-slate-700 text-xs h-7 w-24" /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-slate-500">Full individual dose records required under 10 CFR 20.2206(b) — must be submitted to NRC in the prescribed format (EIE database or equivalent).</p>
                  </>
                )}

                {sec.id === "effluent" && (
                  <>
                    <div><Label>Liquid Effluent Summary *</Label><Textarea value={d.liquidEffluentSummary} onChange={set("liquidEffluentSummary")} rows={2} placeholder="All liquid effluents were within 10 CFR 50 Appendix I design objectives. Primary liquid releases consisted of H-3 from condensate polisher regeneration. Total H-3 release: 0.42 Ci (limit: 1.0 Ci). No limit exceedances." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Gaseous Effluent Summary *</Label><Textarea value={d.gaseousEffluentSummary} onChange={set("gaseousEffluentSummary")} rows={2} placeholder="Gaseous effluents released via building ventilation. All releases below 10 CFR 50 Appendix I design objectives. No significant airborne releases associated with D&D activities. HVAC HEPA filtration maintained 99.97% efficiency." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead><tr className="bg-slate-800 text-slate-300 text-left">
                          <th className="p-2">Pathway</th><th className="p-2">Nuclide</th><th className="p-2">Release</th><th className="p-2">Units</th><th className="p-2">Limit</th><th className="p-2">% of Limit</th>
                        </tr></thead>
                        <tbody>
                          {d.effluents.map((e, idx) => (
                            <tr key={idx} className="border-t border-slate-800">
                              <td className="p-2 text-slate-300">{e.pathway}</td>
                              <td className="p-2 text-slate-300">{e.nuclide}</td>
                              <td className="p-1"><Input value={e.release} onChange={ev => setEffluent(idx, "release", ev.target.value)} className="bg-slate-900 border-slate-700 text-xs h-7 w-20" /></td>
                              <td className="p-2 text-slate-400">{e.units}</td>
                              <td className="p-1"><Input value={e.limit} onChange={ev => setEffluent(idx, "limit", ev.target.value)} className="bg-slate-900 border-slate-700 text-xs h-7 w-20" /></td>
                              <td className="p-2">
                                {e.percentLimit ? (
                                  <span className={parseFloat(e.percentLimit) > 100 ? "text-red-400 font-bold" : parseFloat(e.percentLimit) > 50 ? "text-yellow-400" : "text-green-400"}>
                                    {e.percentLimit}%
                                  </span>
                                ) : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {sec.id === "enviro" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>REMP Results Summary *</Label><Textarea value={d.rempResults} onChange={set("rempResults")} rows={2} placeholder="REMP conducted per approved program (RG 4.15). No statistically significant trends attributable to facility operations detected. All TLD readings within ±10% of background. No elevated gamma dose rates at perimeter..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Off-Site Maximum Calculated Dose *</Label><Input value={d.offSiteMaxDose} onChange={set("offSiteMaxDose")} placeholder="< 1 mrem/yr (well below 10 CFR 50 App. I limit of 15 mrem/yr whole body)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Groundwater Monitoring *</Label><Input value={d.groundwaterMonitoring} onChange={set("groundwaterMonitoring")} placeholder="Quarterly sampling of 8 monitoring wells (MW-1 through MW-8) per approved monitoring plan" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Groundwater Results</Label><Textarea value={d.groundwaterResults} onChange={set("groundwaterResults")} rows={2} placeholder="H-3 concentrations in MW-3 and MW-4 showed slight elevation (max 220 pCi/L vs. drinking water limit of 20,000 pCi/L). Trend analysis shows stable concentrations; no increasing trend. All values well below regulatory limits. Continued monitoring in effect." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "events" && (
                  <>
                    <div><Label>Radiological Incidents / Events *</Label><Textarea value={d.radiologicalIncidents} onChange={set("radiologicalIncidents")} rows={3} placeholder="One radiological incident reported: (1) Worker skin contamination event 03/15/2025 — Cs-137 fixed contamination, 12,000 dpm on forearm; decontaminated to < MDA; dose assessment confirmed minimal internal uptake; root cause: glove integrity failure; corrective actions implemented..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>LERs Submitted *</Label><Input value={d.lersSubmitted} onChange={set("lersSubmitted")} placeholder="None — no events meeting 10 CFR 50.73 reporting criteria occurred in 2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Contamination Events (non-reportable)</Label><Input value={d.contaminationEvents} onChange={set("contaminationEvents")} placeholder="3 minor loose surface contamination events during D&D operations — all contained within contamination control boundaries, decontaminated, and documented in CAP" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Personal Contamination Events</Label><Input value={d.personalContamination} onChange={set("personalContamination")} placeholder="1 event — see radiological incidents above" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "changes" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>RP Program Changes in {d.reportYear} *</Label><AIAssistButton documentType="rp-annual-report" sectionId="alaraProgramChanges" fieldLabel="RP Program Changes" currentContent={d.rpProgramChanges} onApply={v => setD(p => ({...p, rpProgramChanges: v}))} /></div>
                      <Textarea value={d.rpProgramChanges} onChange={set("rpProgramChanges")} rows={3} placeholder="1. Updated RP Plan Section 4 to reflect transition to dry storage phase — removed active cooling system monitoring requirements no longer applicable.\n2. Revised RWP template to include D&D-specific hold point requirements.\n3. Added groundwater monitoring program as new RP Plan element..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Procedure Revisions</Label><Input value={d.procedureRevisions} onChange={set("procedureRevisions")} placeholder="12 RP procedures revised; 3 new procedures issued (RWP management, D&D dose assessment, FSS statistical testing)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Instrument Updates</Label><Input value={d.instrumentUpdates} onChange={set("instrumentUpdates")} placeholder="Added 2 portable HPGe spectrometers to inventory; replaced aging ion chambers; updated calibration program to include new MARSSIM MDC verification requirements" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Training Completed</Label><Input value={d.trainingCompleted} onChange={set("trainingCompleted")} placeholder="MARSSIM refresher training: 18 HP staff; FSS statistical methods training: 6 HP leads; ALARA training: all workers (95 total)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "dd" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>D&D Activities Conducted *</Label><AIAssistButton documentType="rp-annual-report" sectionId="demolitionActivities" fieldLabel="D&D Activities Conducted" currentContent={d.demolitionActivities} onApply={v => setD(p => ({...p, demolitionActivities: v}))} /></div>
                      <Textarea value={d.demolitionActivities} onChange={set("demolitionActivities")} rows={2} placeholder="Reactor building interior decontamination (Phase 1): concrete floor scarification complete; primary coolant piping removal ongoing. Radwaste building: system removal 60% complete. Steam generator shipping preparations commenced." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Waste Generation Summary *</Label><Textarea value={d.wasteGenerationSummary} onChange={set("wasteGenerationSummary")} rows={2} placeholder="Total LLRW generated: 1,240 ft³ (Class A: 1,180 ft³; Class B: 60 ft³). 3 shipments to EnergySolutions, Clive UT. Free-released materials: 24 tons structural steel. 2 steam generator components segmented and staged." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Survey Activities Summary *</Label><AIAssistButton documentType="rp-annual-report" sectionId="surveyActivitiesSummary" fieldLabel="Survey Activities Summary" currentContent={d.surveyActivitiesSummary} onApply={v => setD(p => ({...p, surveyActivitiesSummary: v}))} /></div>
                      <Textarea value={d.surveyActivitiesSummary} onChange={set("surveyActivitiesSummary")} rows={2} placeholder="Characterization surveys: Reactor building Elev. 0–20 ft complete; RCB dome survey initiated. 4 remediation verification surveys completed. Final Status Survey initiation planned for Q3 2026." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Free-Release Activities</Label><Textarea value={d.freeReleaseActivities} onChange={set("freeReleaseActivities")} rows={2} placeholder="Free-release surveys conducted on 24 tons structural steel (turbine building non-activated metal). All materials surveyed at < 5,000 dpm/100cm² (< DCGL). Released per RP Plan Section 7 and NRC-approved FRIS methodology." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "correct" && (
                  <>
                    <div><Label>Significant Corrective Actions *</Label><Textarea value={d.significantCorrective} onChange={set("significantCorrective")} rows={3} placeholder="CAP-2025-047: Worker contamination event — revised glove integrity inspection protocol; pre-job briefing enhanced to include PPE inspection step.\nCAP-2025-089: RWP closeout timeliness — implemented automated tracking system; goal: 100% RWPs closed within 2 working days of job completion..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Open Items Carried Forward to {parseInt(d.reportYear) + 1}</Label><Textarea value={d.openItems} onChange={set("openItems")} rows={2} placeholder="CAP-2025-112: Groundwater monitoring well MW-3 — increased sampling frequency in effect; resolution pending 4-quarter trend analysis (Q2 2026 expected resolution)." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "cert" && (
                  <>
                    <div className="p-3 bg-slate-800 rounded text-sm text-slate-300 leading-relaxed">
                      I certify that the information contained in this Radiation Protection Program Annual Report for {d.reportYear} is accurate and complete to the best of my knowledge and belief. This report has been prepared in accordance with 10 CFR 20.2206 and applicable NRC requirements.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Name *</Label><Input value={d.certName} onChange={set("certName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Title *</Label><Input value={d.certTitle} onChange={set("certTitle")} placeholder="Radiation Protection Manager" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Date *</Label><Input type="date" value={d.certDate} onChange={set("certDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <div><div className="border-b border-slate-600 h-10 mt-4" /><p className="text-xs text-slate-500 mt-1">Authorized Representative Signature</p></div>
                      <div><div className="border-b border-slate-600 h-10 mt-4" /><p className="text-xs text-slate-500 mt-1">Date</p></div>
                    </div>
                    <p className="text-xs text-amber-300 border-t border-slate-700 pt-3">
                      <strong>Submittal Deadline:</strong> This report must be submitted to the NRC (and applicable Agreement States) by March 31, {parseInt(d.reportYear) + 1} per 10 CFR 20.2206(b). Submit via ADAMS correspondence with subject line: "[Facility Name] — {d.reportYear} Annual Radiological Exposure Report, Docket {d.docketNumber}."
                    </p>
                  </>
                )}

              </CardContent>
            )}
          </Card>
        );
      })}
    </div>
  );
}
