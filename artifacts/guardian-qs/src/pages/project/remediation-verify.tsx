/**
 * Remediation Verification Report
 *
 * After each remediation event, NRC expects formal documentation confirming
 * that the remediated area now meets DCGLs. This is distinct from the DWP
 * (which authorizes the work) — this documents the post-remediation outcome
 * and acceptance determination.
 *
 * References:
 *   - NUREG-1757 Vol. 2 Rev. 1 §5.3 — Remediation Verification
 *   - MARSSIM §8 — Statistical Tests
 *   - 10 CFR 20.1402 — Radiological Criteria for Unrestricted Use
 *   - NUREG-1575 §8.5 — WRS and Sign Test Application
 */

import { useState } from "react";
import { useParams } from "wouter";
import {
  CheckCircle2, Printer, AlertCircle, ChevronDown, ChevronUp,
  Info, AlertTriangle, BarChart3, FileText, Shield, Activity,
  Plus, Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface RemMeasurement {
  id: string; locationId: string; preResult: string;
  postResult: string; units: string; dcglEW: string;
  percentDCGL: string; acceptanceStatus: "pass" | "fail" | "inconclusive" | "";
}

interface RemVerifyState {
  // Admin
  facilityName: string; docketNumber: string; reportNumber: string;
  reportDate: string; revision: string; preparedBy: string;
  reviewedBy: string; approvedBy: string;
  // Remediation Event
  dwpNumber: string; remediationActivity: string;
  remediationArea: string; remediationStartDate: string;
  remediationEndDate: string; remediationType: string;
  radionuclides: string; dwpAcceptanceCriteria: string;
  // Pre-Remediation Baseline
  preRemSurveyReport: string; preRemHighest: string;
  preRemAverage: string; preRemDate: string;
  preRemInstruments: string;
  // Post-Remediation Survey
  postRemSurveyDate: string; postRemSurveyPersonnel: string;
  postRemInstruments: string; postRemCalStatus: string;
  postRemMethod: string; postRemScanCoverage: string;
  postRemMDC: string;
  // Measurements
  measurements: RemMeasurement[];
  // Statistical Comparison
  statisticalTest: string; testStatistic: string;
  criticalValue: string; alpha: string;
  testConclusion: string; hotSpotCheck: string;
  dcglEMDC: string; dcglEMDCResult: string;
  // Waste Generated
  wasteVolume: string; wasteClass: string; wasteDisposition: string;
  // Acceptance
  acceptanceDetermination: string; acceptanceBasis: string;
  nextSteps: string; additionalRemediation: boolean;
}

const newMeasurement = (): RemMeasurement => ({
  id: crypto.randomUUID(), locationId: "", preResult: "", postResult: "",
  units: "dpm/100cm²", dcglEW: "", percentDCGL: "", acceptanceStatus: "",
});

const defaultState: RemVerifyState = {
  facilityName: "", docketNumber: "", reportNumber: "", reportDate: "",
  revision: "0", preparedBy: "", reviewedBy: "", approvedBy: "",
  dwpNumber: "", remediationActivity: "", remediationArea: "",
  remediationStartDate: "", remediationEndDate: "", remediationType: "decontamination",
  radionuclides: "", dwpAcceptanceCriteria: "",
  preRemSurveyReport: "", preRemHighest: "", preRemAverage: "",
  preRemDate: "", preRemInstruments: "",
  postRemSurveyDate: "", postRemSurveyPersonnel: "", postRemInstruments: "",
  postRemCalStatus: "", postRemMethod: "", postRemScanCoverage: "100%",
  postRemMDC: "",
  measurements: [],
  statisticalTest: "direct-comparison", testStatistic: "", criticalValue: "",
  alpha: "0.05", testConclusion: "", hotSpotCheck: "", dcglEMDC: "",
  dcglEMDCResult: "",
  wasteVolume: "", wasteClass: "", wasteDisposition: "",
  acceptanceDetermination: "", acceptanceBasis: "", nextSteps: "",
  additionalRemediation: false,
};

const SECTIONS = [
  { id: "admin",    label: "Administrative Information",           reg: "NUREG-1757 §5.3" },
  { id: "event",    label: "Remediation Event Description",        reg: "10 CFR 50 App. B" },
  { id: "pre",      label: "Pre-Remediation Baseline Data",        reg: "MARSSIM §8.1" },
  { id: "post",     label: "Post-Remediation Survey Methods",      reg: "MARSSIM §7" },
  { id: "meas",     label: "Pre/Post Measurement Comparison",      reg: "MARSSIM §8.5" },
  { id: "stats",    label: "Statistical Test & Acceptance",        reg: "MARSSIM §8.5 / NUREG-1575" },
  { id: "waste",    label: "Waste Generated",                      reg: "10 CFR 61.55" },
  { id: "accept",   label: "Acceptance Determination & Next Steps",reg: "10 CFR 20.1402" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: RemVerifyState): boolean {
  switch (id) {
    case "admin":  return [d.facilityName, d.docketNumber, d.preparedBy, d.reportDate].every(f);
    case "event":  return [d.dwpNumber, d.remediationActivity, d.remediationArea, d.remediationEndDate].every(f);
    case "pre":    return [d.preRemSurveyReport, d.preRemHighest, d.preRemDate].every(f);
    case "post":   return [d.postRemSurveyDate, d.postRemInstruments, d.postRemMDC].every(f);
    case "meas":   return d.measurements.length > 0;
    case "stats":  return [d.testConclusion, d.hotSpotCheck].every(f);
    case "waste":  return [d.wasteVolume, d.wasteClass].every(f);
    case "accept": return [d.acceptanceDetermination, d.acceptanceBasis, d.nextSteps].every(f);
    default:       return false;
  }
}

export default function RemediationVerify() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<RemVerifyState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof RemVerifyState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof RemVerifyState, v: string | boolean) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const addMeas = () => setD(p => ({ ...p, measurements: [...p.measurements, newMeasurement()] }));
  const removeMeas = (id: string) => setD(p => ({ ...p, measurements: p.measurements.filter(m => m.id !== id) }));
  const setMeas = (id: string, k: keyof RemMeasurement, v: string) =>
    setD(p => ({
      ...p, measurements: p.measurements.map(m => {
        if (m.id !== id) return m;
        const updated = { ...m, [k]: v };
        if ((k === "postResult" || k === "dcglEW") && updated.postResult && updated.dcglEW) {
          const pct = ((parseFloat(updated.postResult) / parseFloat(updated.dcglEW)) * 100).toFixed(1);
          updated.percentDCGL = pct;
          updated.acceptanceStatus = parseFloat(pct) > 100 ? "fail" : "pass";
        }
        return updated;
      }),
    }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);
  const passCount = d.measurements.filter(m => m.acceptanceStatus === "pass").length;
  const failCount = d.measurements.filter(m => m.acceptanceStatus === "fail").length;
  const allPass = d.measurements.length > 0 && failCount === 0;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">REMEDIATION VERIFICATION REPORT</h1>
        <p className="text-sm">NUREG-1757 §5.3 | {d.facilityName} — Docket {d.docketNumber} | Report {d.reportNumber}</p>
        <p className="text-sm">DWP: {d.dwpNumber} | Remediation End: {d.remediationEndDate} | Report Date: {d.reportDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Remediation Verification Report</h1>
            </div>
            <p className="text-slate-400 text-sm">NUREG-1757 Vol. 2 §5.3 · MARSSIM §8 — Post-Remediation Survey & Acceptance</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">NUREG-1757 §5.3</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">MARSSIM §8</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Post-Remediation</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        {d.measurements.length > 0 && (
          <div className={`mt-4 p-4 rounded border ${allPass ? "bg-green-950/40 border-green-700/50" : "bg-red-950/40 border-red-700/50"}`}>
            <div className="flex items-center gap-2 mb-2">
              {allPass
                ? <><CheckCircle2 className="h-5 w-5 text-green-400" /><span className="text-green-300 font-semibold">Area Meets DCGL Criteria — Remediation Successful</span></>
                : <><AlertTriangle className="h-5 w-5 text-red-400" /><span className="text-red-300 font-semibold">{failCount} Location{failCount > 1 ? "s" : ""} Still Exceeds DCGL — Additional Remediation Required</span></>
              }
            </div>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div><span className="text-slate-400">Pass:</span> <strong className="text-green-400">{passCount}</strong></div>
              <div><span className="text-slate-400">Fail:</span> <strong className="text-red-400">{failCount}</strong></div>
              <div><span className="text-slate-400">Total:</span> <strong className="text-white">{d.measurements.length}</strong></div>
            </div>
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
                <Shield className={`h-5 w-5 ${done ? "text-green-400" : "text-orange-400"}`} />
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
                      <div><Label>Report Number</Label><Input value={d.reportNumber} onChange={set("reportNumber")} placeholder="RVR-2026-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Date *</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "event" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>DWP Number *</Label><Input value={d.dwpNumber} onChange={set("dwpNumber")} placeholder="DWP-2026-003" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Remediation Type</Label>
                        <Select value={d.remediationType} onValueChange={v => setVal("remediationType", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>{["decontamination","concrete scarification","soil excavation","structural demolition","system removal","hot-spot treatment","chemical decon"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>Remediation Activity Description *</Label><Textarea value={d.remediationActivity} onChange={set("remediationActivity")} rows={2} placeholder="Concrete floor scarification of reactor building Elev. 0 ft to remove Cs-137 contamination to a depth of 1–2 inches. Scarified material collected, packaged as LLRW, and staged for disposal." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Area Remediated *</Label><Input value={d.remediationArea} onChange={set("remediationArea")} placeholder="Reactor Building, Elev. 0 ft, Rooms 101–108 (approx. 1,800 ft²)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Remediation Start Date</Label><Input type="date" value={d.remediationStartDate} onChange={set("remediationStartDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Remediation End Date *</Label><Input type="date" value={d.remediationEndDate} onChange={set("remediationEndDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Radionuclides Targeted</Label><Input value={d.radionuclides} onChange={set("radionuclides")} placeholder="Cs-137 (primary), Co-60 (secondary)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>DWP Acceptance Criteria</Label><Input value={d.dwpAcceptanceCriteria} onChange={set("dwpAcceptanceCriteria")} placeholder="All scan readings < DCGL_EMC = 12,000 dpm/100cm²; static measurements < DCGL_W = 8,300 dpm/100cm²" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "pre" && (
                  <>
                    <div><Label>Pre-Remediation Survey Report Reference *</Label><Input value={d.preRemSurveyReport} onChange={set("preRemSurveyReport")} placeholder="Characterization Survey Report CHAR-2025-003, Section 4.2" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Pre-Rem Survey Date</Label><Input type="date" value={d.preRemDate} onChange={set("preRemDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Highest Pre-Rem Measurement *</Label><Input value={d.preRemHighest} onChange={set("preRemHighest")} placeholder="45,200 dpm/100cm² (Cs-137)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Average Pre-Rem Measurement</Label><Input value={d.preRemAverage} onChange={set("preRemAverage")} placeholder="18,500 dpm/100cm²" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Pre-Rem Instruments Used</Label><Input value={d.preRemInstruments} onChange={set("preRemInstruments")} placeholder="Ludlum 2241-3 / 43-5 GM; portable HPGe" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "post" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Post-Rem Survey Date *</Label><Input type="date" value={d.postRemSurveyDate} onChange={set("postRemSurveyDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Survey Personnel</Label><Input value={d.postRemSurveyPersonnel} onChange={set("postRemSurveyPersonnel")} placeholder="HP Lead: J. Smith; HP Technician: M. Davis" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Instruments Used *</Label><Input value={d.postRemInstruments} onChange={set("postRemInstruments")} placeholder="Ludlum 2241-3 / 43-5 GM (Cal. No. 2026-0415); portable HPGe (Cal. No. 2026-0388)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Calibration Status</Label><Input value={d.postRemCalStatus} onChange={set("postRemCalStatus")} placeholder="Current; source-checked before and after survey" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Scan Coverage</Label><Input value={d.postRemScanCoverage} onChange={set("postRemScanCoverage")} placeholder="100%" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>MDC Achieved *</Label><Input value={d.postRemMDC} onChange={set("postRemMDC")} placeholder="420 dpm/100cm² (5% of DCGL_EW)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Survey Method Description</Label><Textarea value={d.postRemMethod} onChange={set("postRemMethod")} rows={2} placeholder="100% scan coverage at ≤0.05 m/s (Class 1) / ≤0.1 m/s (Class 2–3), 25 cm detector height. Direct measurements at 1 m grid spacing over entire remediated area. Replicate measurements at 4 elevated scan alarm locations. Background measurements taken from reference area REF-01 at start and end of survey..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "meas" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Enter pre/post comparison measurements. Result = post-remediation value. % of DCGL calculated automatically.</p>
                      <Button onClick={addMeas} size="sm" className="bg-orange-600 hover:bg-orange-700"><Plus className="h-4 w-4 mr-1" /> Add</Button>
                    </div>
                    {d.measurements.length === 0 && (
                      <div className="text-center py-6 text-slate-500 border border-dashed border-slate-700 rounded-lg">No measurements added yet</div>
                    )}
                    {d.measurements.map((m, idx) => (
                      <div key={m.id} className={`p-3 rounded border ${m.acceptanceStatus === "pass" ? "border-green-700/40 bg-green-950/10" : m.acceptanceStatus === "fail" ? "border-red-700/40 bg-red-950/20" : "border-slate-700"}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-orange-400">#{idx + 1} {m.locationId && `— ${m.locationId}`}</span>
                          <div className="flex items-center gap-2">
                            {m.acceptanceStatus && <Badge variant="outline" className={`text-xs ${m.acceptanceStatus === "pass" ? "border-green-500 text-green-400" : "border-red-500 text-red-400"}`}>{m.acceptanceStatus === "pass" ? "✓ Pass" : "✗ Fail"}</Badge>}
                            <Button onClick={() => removeMeas(m.id)} size="sm" variant="ghost" className="text-red-400 h-6 w-6 p-0"><Trash2 className="h-3 w-3" /></Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                          <div><Label className="text-xs">Location ID</Label><Input value={m.locationId} onChange={e => setMeas(m.id, "locationId", e.target.value)} placeholder="RB-E0-001" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Pre-Rem Result</Label><Input value={m.preResult} onChange={e => setMeas(m.id, "preResult", e.target.value)} placeholder="45,200" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Post-Rem Result</Label><Input value={m.postResult} onChange={e => setMeas(m.id, "postResult", e.target.value)} placeholder="1,850" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Units</Label>
                            <Select value={m.units} onValueChange={v => setMeas(m.id, "units", v)}>
                              <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-7"><SelectValue /></SelectTrigger>
                              <SelectContent>{["dpm/100cm²","pCi/g","µR/hr","Bq/kg"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div><Label className="text-xs">DCGL_EW</Label><Input value={m.dcglEW} onChange={e => setMeas(m.id, "dcglEW", e.target.value)} placeholder="8300" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">% of DCGL</Label><Input value={m.percentDCGL} readOnly placeholder="auto" className="bg-slate-900/50 border-slate-700 mt-1 text-xs h-7 text-slate-400" /></div>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {sec.id === "stats" && (
                  <>
                    <div><Label>Statistical Test Applied *</Label>
                      <Select value={d.statisticalTest} onValueChange={v => setVal("statisticalTest", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="direct-comparison">Direct Comparison to DCGL_EW (scan + direct)</SelectItem>
                          <SelectItem value="wrs">Wilcoxon Rank Sum (WRS) — Class 1 survey units</SelectItem>
                          <SelectItem value="sign">Sign Test — Class 2/3 survey units</SelectItem>
                          <SelectItem value="t-test">Student's t-test (supplemental)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Test Statistic</Label><Input value={d.testStatistic} onChange={set("testStatistic")} placeholder="Wα = 342" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Critical Value</Label><Input value={d.criticalValue} onChange={set("criticalValue")} placeholder="Wα-crit = 368 (α = 0.05, n = 18)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>False Rejection Rate α</Label><Input value={d.alpha} onChange={set("alpha")} placeholder="0.05" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Test Conclusion *</Label><Textarea value={d.testConclusion} onChange={set("testConclusion")} rows={2} placeholder="Wα = 342 < Wα-crit = 368. The null hypothesis (mean residual activity ≥ DCGL_EW) is rejected. The remediated area passes the WRS test at α = 0.05. Interpretation: there is sufficient statistical evidence that the mean post-remediation activity is below the DCGL_EW..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Hot Spot Criterion Check *</Label><Input value={d.hotSpotCheck} onChange={set("hotSpotCheck")} placeholder="Maximum single measurement: 2,800 dpm/100cm² < DCGL_EMDC = 12,000 dpm/100cm² ✓ PASS" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>DCGL_EMDC Result</Label><Input value={d.dcglEMDCResult} onChange={set("dcglEMDCResult")} placeholder="Max: 2,800 dpm/100cm²; DCGL_EMDC: 12,000 dpm/100cm² — PASS" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "waste" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Waste Volume Generated *</Label><Input value={d.wasteVolume} onChange={set("wasteVolume")} placeholder="320 ft³ (concrete rubble)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Waste Classification *</Label>
                        <Select value={d.wasteClass} onValueChange={v => setVal("wasteClass", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>{["Class A","Class B","Class C","GTCC","Free-Release","Mixed LLW"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label>Disposal Facility / Method</Label><Input value={d.wasteDisposition} onChange={set("wasteDisposition")} placeholder="EnergySolutions, Clive UT — Class A LLRW disposal" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "accept" && (
                  <>
                    <div>
                      <Label>Acceptance Determination *</Label>
                      <Select value={d.acceptanceDetermination} onValueChange={v => setVal("acceptanceDetermination", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select determination..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="accepted">ACCEPTED — Area meets DCGL criteria; ready for FSS survey unit inclusion</SelectItem>
                          <SelectItem value="accepted-conditional">ACCEPTED WITH CONDITIONS — Minor follow-up required</SelectItem>
                          <SelectItem value="not-accepted">NOT ACCEPTED — Additional remediation required</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Acceptance Basis *</Label><Textarea value={d.acceptanceBasis} onChange={set("acceptanceBasis")} rows={3} placeholder="The remediated area is accepted based on:\n1. All post-remediation scan measurements below DCGL_EMDC (12,000 dpm/100cm²)\n2. All direct measurements below DCGL_EW (8,300 dpm/100cm²)\n3. WRS test passes at α = 0.05\n4. No hot spots identified\nThe area is cleared for inclusion in the Final Status Survey per Survey Plan SP-FSS-2026-001." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Next Steps *</Label><Textarea value={d.nextSteps} onChange={set("nextSteps")} rows={2} placeholder="1. Update Survey Unit Classification Report to reflect verified status of SU-003.\n2. Include remediated area in FSS Survey Plan as previously classified Class 1 unit.\n3. Complete waste documentation and initiate shipment under WCR-2026-003." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

              </CardContent>
            )}
          </Card>
        );
      })}

      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <h3 className="font-semibold text-white mb-3">Verification & Approval Signatures</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["HP Surveyor / Date", "Reviewed By / QA", "RP Manager Approval / Date"].map(r => (
              <div key={r}><p className="text-xs text-slate-500 mb-1">{r}</p><div className="border-b border-slate-600 h-8 mt-4" /><p className="text-xs text-slate-500 mt-1">Signature / Date</p></div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
