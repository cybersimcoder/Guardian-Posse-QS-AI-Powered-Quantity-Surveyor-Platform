/**
 * PSDAR / LTP Annual Update Letter
 *
 * When significant changes occur to the decommissioning schedule, cost, or scope,
 * NRC requires written notification updating the PSDAR or LTP.
 * The 10 CFR 50.75(f)(1) annual funding status report also triggers an annual
 * update letter cycle.
 *
 * References:
 *   - 10 CFR 50.82(a)(7) — PSDAR update requirements
 *   - 10 CFR 50.75(f)(1) — Annual financial assurance update
 *   - 10 CFR 50.82(a)(9)(vii) — LTP update requirements
 *   - NUREG-1757 Vol. 1 §4.1.3 — PSDAR update guidance
 *   - NRC Staff Position on PSDAR Annual Updates (Generic Communication)
 */

import { useState } from "react";
import {
  RefreshCw, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Info, FileText, DollarSign, CalendarDays, BarChart3, Users,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface AnnualUpdateState {
  // Admin
  facilityName: string; docketNumber: string; licenseNumber: string;
  licenseeName: string; letterNumber: string; letterDate: string;
  reportingYear: string; updateType: string; preparedBy: string;
  reviewedBy: string; approvedBy: string;
  psdarReference: string; ltpReference: string;
  // Section 1 — Decommissioning Status
  overallStatus: string; completionPercentage: string;
  activitiesCompletedThisYear: string; activitiesInProgress: string;
  activitiesPlannedNextYear: string;
  // Section 2 — Schedule Update
  originalSchedule: string; revisedSchedule: string;
  licenseTerminationTarget: string; scheduleVarianceExplanation: string;
  milestoneStatus: string;
  // Section 3 — Cost Update (10 CFR 50.75(f)(1))
  originalCostEstimate: string; revisedCostEstimate: string;
  costsIncurredToDate: string; remainingCostEstimate: string;
  costVarianceExplanation: string;
  // Section 4 — Financial Assurance Status
  faCurrentBalance: string; faInstrumentType: string;
  faAdequacyStatement: string; faAdjustmentRequired: string;
  // Section 5 — Environmental / Radiological Status
  radStatus: string; effluentsStatus: string;
  groundwaterStatus: string; wasteGeneratedThisYear: string;
  // Section 6 — Significant Changes / Issues
  significantChanges: string; newContamAreas: string;
  regulatoryIssues: string; lessonsLearned: string;
  // Section 7 — Looking Forward
  nextYearObjectives: string; anticipatedNRCInteractions: string;
  // Certification
  certName: string; certTitle: string; certDate: string;
}

const SECTIONS = [
  { id: "admin",  icon: FileText,    label: "Administrative Information",            reg: "10 CFR 50.82(a)(7)" },
  { id: "status", icon: BarChart3,   label: "§1 — Decommissioning Status Summary",  reg: "NUREG-1757 Vol. 1 §4.1.3" },
  { id: "sched",  icon: CalendarDays,label: "§2 — Schedule Update",                 reg: "10 CFR 50.82(a)(4)(i)" },
  { id: "cost",   icon: DollarSign,  label: "§3 — Cost Estimate Update",            reg: "10 CFR 50.82(a)(4)(ii)" },
  { id: "fa",     icon: DollarSign,  label: "§4 — Financial Assurance Status",      reg: "10 CFR 50.75(f)(1)" },
  { id: "rad",    icon: BarChart3,   label: "§5 — Environmental & Radiological Status", reg: "NUREG-1757 Vol. 3" },
  { id: "changes",icon: RefreshCw,   label: "§6 — Significant Changes & Issues",   reg: "10 CFR 50.82(a)(7)" },
  { id: "forward",icon: CalendarDays,label: "§7 — Looking Forward",                 reg: "NUREG-1757 §4.1.3" },
  { id: "sign",   icon: Users,       label: "Certification & Signature",            reg: "10 CFR 50.82(a)(7)" },
];

const defaultState: AnnualUpdateState = {
  facilityName: "", docketNumber: "", licenseNumber: "", licenseeName: "",
  letterNumber: "", letterDate: "", reportingYear: new Date().getFullYear().toString(),
  updateType: "annual-psdar", preparedBy: "", reviewedBy: "", approvedBy: "",
  psdarReference: "", ltpReference: "",
  overallStatus: "", completionPercentage: "", activitiesCompletedThisYear: "",
  activitiesInProgress: "", activitiesPlannedNextYear: "",
  originalSchedule: "", revisedSchedule: "", licenseTerminationTarget: "",
  scheduleVarianceExplanation: "", milestoneStatus: "",
  originalCostEstimate: "", revisedCostEstimate: "", costsIncurredToDate: "",
  remainingCostEstimate: "", costVarianceExplanation: "",
  faCurrentBalance: "", faInstrumentType: "", faAdequacyStatement: "",
  faAdjustmentRequired: "",
  radStatus: "", effluentsStatus: "", groundwaterStatus: "", wasteGeneratedThisYear: "",
  significantChanges: "", newContamAreas: "", regulatoryIssues: "", lessonsLearned: "",
  nextYearObjectives: "", anticipatedNRCInteractions: "",
  certName: "", certTitle: "", certDate: "",
};

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: AnnualUpdateState): boolean {
  switch (id) {
    case "admin":   return [d.facilityName, d.docketNumber, d.preparedBy, d.letterDate, d.reportingYear].every(f);
    case "status":  return [d.overallStatus, d.activitiesCompletedThisYear].every(f);
    case "sched":   return [d.revisedSchedule, d.licenseTerminationTarget].every(f);
    case "cost":    return [d.revisedCostEstimate, d.costsIncurredToDate].every(f);
    case "fa":      return [d.faCurrentBalance, d.faAdequacyStatement].every(f);
    case "rad":     return [d.radStatus, d.effluentsStatus].every(f);
    case "changes": return [d.significantChanges].every(f);
    case "forward": return [d.nextYearObjectives].every(f);
    case "sign":    return [d.certName, d.certTitle, d.certDate].every(f);
    default:        return false;
  }
}

export default function PSDARannualUpdate() {
  const [d, setD] = useState<AnnualUpdateState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof AnnualUpdateState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof AnnualUpdateState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">PSDAR / LTP ANNUAL UPDATE — {d.reportingYear}</h1>
        <p className="text-sm">10 CFR 50.82(a)(7) / 50.75(f)(1) | {d.facilityName} — Docket {d.docketNumber}</p>
        <p className="text-sm">Letter No. {d.letterNumber} | {d.letterDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <RefreshCw className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">PSDAR / LTP Annual Update Letter</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 50.82(a)(7) · Annual NRC Progress Notification</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.82(a)(7)</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">50.75(f)(1)</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Annual Letter</Badge>
            </div>
          </div>
          <div className="flex gap-2">
            <Select value={d.updateType} onValueChange={v => setVal("updateType", v)}>
              <SelectTrigger className="bg-slate-800 border-slate-600 w-44 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="annual-psdar">Annual PSDAR Update</SelectItem>
                <SelectItem value="annual-ltp">Annual LTP Update</SelectItem>
                <SelectItem value="significant-change">Significant Change Notification</SelectItem>
                <SelectItem value="combined">Combined PSDAR/LTP/FA Update</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
              <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
            </Button>
          </div>
        </div>

        <Card className="mt-3 bg-blue-950/40 border border-blue-800/50">
          <CardContent className="p-3 text-blue-300 text-xs flex gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Under 10 CFR 50.82(a)(7), the licensee must update the PSDAR whenever significant changes occur. Additionally, 10 CFR 50.75(f)(1) requires annual reporting of decommissioning funding status. Many licensees combine these into a single annual letter submitted to NRC's Document Control Desk. Typically submitted within 90 days of fiscal year end.</span>
          </CardContent>
        </Card>

        <Card className="mt-3 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Letter Completeness</span>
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
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Docket Number *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>License Number</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Reporting Year *</Label><Input value={d.reportingYear} onChange={set("reportingYear")} placeholder="2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Letter Number</Label><Input value={d.letterNumber} onChange={set("letterNumber")} placeholder="AU-2025-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Letter Date *</Label><Input type="date" value={d.letterDate} onChange={set("letterDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>PSDAR Reference</Label><Input value={d.psdarReference} onChange={set("psdarReference")} placeholder="PSDAR, Rev. 5, dated [date]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>LTP Reference</Label><Input value={d.ltpReference} onChange={set("ltpReference")} placeholder="License Termination Plan, Rev. 3, dated [date]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "status" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Overall Decommissioning Status *</Label>
                        <Select value={d.overallStatus} onValueChange={v => setVal("overallStatus", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="on-schedule-on-budget">On Schedule / On Budget — no significant issues</SelectItem>
                            <SelectItem value="on-schedule-over-budget">On Schedule / Over Budget — cost variance identified</SelectItem>
                            <SelectItem value="behind-schedule">Behind Schedule — schedule variance; see explanation</SelectItem>
                            <SelectItem value="early-completion">Ahead of Schedule — accelerated completion</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Overall % Complete (estimate)</Label><Input value={d.completionPercentage} onChange={set("completionPercentage")} placeholder="67%" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Activities Completed This Year *</Label><Textarea value={d.activitiesCompletedThisYear} onChange={set("activitiesCompletedThisYear")} rows={4} placeholder="Summarize major decommissioning activities completed in the reporting year:\n• Reactor building interior decontamination (Phase 1) — complete\n• Steam generator removal and shipping — all 4 SGs shipped to EnergySolutions\n• Primary coolant piping removal — 80% complete\n• Characterization survey of turbine building — complete\n• LLRW disposal: 3 shipments totaling 840 ft³ Class A waste\n• FSS survey units 1–30 completed; all passing statistical tests..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Activities Currently In Progress</Label><Textarea value={d.activitiesInProgress} onChange={set("activitiesInProgress")} rows={2} placeholder="Primary coolant piping removal (completion Q2 2026)\nRadwaste building system removal (60% complete; completion Q3 2026)\nFinal Status Survey — survey units 31–80 ongoing" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Activities Planned Next Year</Label><Textarea value={d.activitiesPlannedNextYear} onChange={set("activitiesPlannedNextYear")} rows={2} placeholder="Reactor vessel internals segmentation (Q1–Q2 2026)\nBuilding structure decontamination (Q2–Q4 2026)\nFSS survey units 81–142 (Q3–Q4 2026)\nLicense Termination Report preparation (Q4 2026)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "sched" && (
                  <>
                    <div><Label>Original PSDAR Schedule Summary</Label><Input value={d.originalSchedule} onChange={set("originalSchedule")} placeholder="License termination planned Q4 2027 per PSDAR Rev. 0 (submitted 2019)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Revised Schedule *</Label><Input value={d.revisedSchedule} onChange={set("revisedSchedule")} placeholder="License termination revised to Q3 2028 — 9 month extension" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>License Termination Target Date *</Label><Input value={d.licenseTerminationTarget} onChange={set("licenseTerminationTarget")} placeholder="Q3 2028 (September 2028)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Schedule Variance Explanation (if behind)</Label><Textarea value={d.scheduleVarianceExplanation} onChange={set("scheduleVarianceExplanation")} rows={2} placeholder="Schedule extended 9 months due to: (1) unexpected subsurface contamination at former radwaste building area requiring expanded remediation; (2) COVID-related workforce constraints in 2023; (3) NRC review of LTP revision extended beyond planned duration..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Key Milestone Status</Label><Textarea value={d.milestoneStatus} onChange={set("milestoneStatus")} rows={3} placeholder="Milestone | Planned | Actual/Forecast | Status\nAll fuel to ISFSI | Q4 2020 | Q2 2020 | COMPLETE (early)\nSFP dewatering | Q2 2022 | Q3 2022 | COMPLETE\nSteam generator removal | Q4 2023 | Q1 2024 | COMPLETE\nFSS campaign complete | Q2 2026 | Q4 2026 | IN PROGRESS\nLicense Termination Report | Q4 2027 | Q3 2028 | FORECAST" className="bg-slate-800 border-slate-600 mt-1 font-mono text-xs" /></div>
                  </>
                )}

                {sec.id === "cost" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Original Decommissioning Cost Estimate *</Label><Input value={d.originalCostEstimate} onChange={set("originalCostEstimate")} placeholder="$842,000,000 (2019 dollars)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Revised Cost Estimate *</Label><Input value={d.revisedCostEstimate} onChange={set("revisedCostEstimate")} placeholder="$918,000,000 (2025 dollars)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Costs Incurred to Date *</Label><Input value={d.costsIncurredToDate} onChange={set("costsIncurredToDate")} placeholder="$612,000,000 through December 31, 2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Remaining Cost Estimate</Label><Input value={d.remainingCostEstimate} onChange={set("remainingCostEstimate")} placeholder="$306,000,000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Cost Variance Explanation</Label><Textarea value={d.costVarianceExplanation} onChange={set("costVarianceExplanation")} rows={2} placeholder="Cost increase of $76M from original estimate driven by: (1) scope change for expanded soil remediation (+$42M); (2) labor escalation (3.5% vs. 2.5% planned) (+$18M); (3) LLRW disposal rate increases (+$12M); (4) extended ISFSI period due to DOE schedule (+$4M)..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "fa" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Current Fund Balance *</Label><Input value={d.faCurrentBalance} onChange={set("faCurrentBalance")} placeholder="$714,000,000 as of December 31, 2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>FA Instrument Type</Label>
                        <Select value={d.faInstrumentType} onValueChange={v => setVal("faInstrumentType", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="external-trust">External Sinking Fund / Trust</SelectItem>
                            <SelectItem value="prepayment">Prepayment (contractual arrangement)</SelectItem>
                            <SelectItem value="surety-bond">Surety Bond</SelectItem>
                            <SelectItem value="letter-of-credit">Letter of Credit</SelectItem>
                            <SelectItem value="parent-guarantee">Parent Company Guarantee</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>Adequacy Statement *</Label><Textarea value={d.faAdequacyStatement} onChange={set("faAdequacyStatement")} rows={2} placeholder="The decommissioning trust fund balance of $714M as of December 31, 2025 is adequate to cover the remaining decommissioning cost estimate of $306M. The fund exceeds the minimum required by a margin of $408M. The fund is administered by [Trust Company] per the trust agreement dated [date]." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>FA Adjustment Required?</Label><Input value={d.faAdjustmentRequired} onChange={set("faAdjustmentRequired")} placeholder="No adjustment required at this time. Fund is adequate to cover remaining decommissioning costs including 25% contingency." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "rad" && (
                  <>
                    <div><Label>Radiological Status of Facility *</Label><Textarea value={d.radStatus} onChange={set("radStatus")} rows={2} placeholder="Radiological status: reactor building Class 1 areas continue to be the primary contamination zone. All Class 2/3 areas (turbine building, administrative areas) have been confirmed clean by survey. FSS is 45% complete; all units tested to date pass the WRS statistical test at α = 0.05." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Effluents Status *</Label><Input value={d.effluentsStatus} onChange={set("effluentsStatus")} placeholder="All liquid and gaseous effluents within 10 CFR 50 Appendix I design objectives for the entire reporting year. No limit exceedances. Annual effluent report submitted [date]." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Groundwater Monitoring Status</Label><Input value={d.groundwaterStatus} onChange={set("groundwaterStatus")} placeholder="Quarterly groundwater sampling of 8 monitoring wells ongoing. H-3 concentrations in MW-3 and MW-4 trending downward; all values below drinking water limits." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>LLRW Generated This Year</Label><Input value={d.wasteGeneratedThisYear} onChange={set("wasteGeneratedThisYear")} placeholder="4 shipments totaling 1,240 ft³ (Class A: 1,180 ft³; Class B: 60 ft³) shipped to EnergySolutions, Clive UT. 24 tons structural steel free-released." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "changes" && (
                  <>
                    <div><Label>Significant Changes to Decommissioning Plans *</Label><Textarea value={d.significantChanges} onChange={set("significantChanges")} rows={3} placeholder="1. PSDAR update: Schedule revised 9 months due to expanded soil remediation scope (see §2).\n2. LTP update: Survey unit SU-018 reclassified from Class 2 to Class 1 based on characterization survey results; additional survey stations added.\n3. Waste characterization: Two new waste streams identified from reactor building concrete; WCR revised accordingly.\n[Or: No significant changes to decommissioning plans occurred during the reporting year. The PSDAR and LTP remain current.]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>New Contamination Areas Identified</Label><Input value={d.newContamAreas} onChange={set("newContamAreas")} placeholder="None — OR — describe any newly identified AOPCs" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Regulatory / Licensing Issues</Label><Input value={d.regulatoryIssues} onChange={set("regulatoryIssues")} placeholder="NRC inspection IP 71801 conducted [date] — no findings. EP-LAR pending NRC approval (submitted [date], ADAMS ML[number])." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Lessons Learned</Label><Input value={d.lessonsLearned} onChange={set("lessonsLearned")} placeholder="Remote-controlled decontamination tooling demonstrated 40% dose reduction compared to manual methods — expanding use to radwaste building in 2026." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "forward" && (
                  <>
                    <div><Label>Next Year Decommissioning Objectives *</Label><Textarea value={d.nextYearObjectives} onChange={set("nextYearObjectives")} rows={3} placeholder="2026 Decommissioning Objectives:\n1. Complete primary coolant piping removal (Q2 2026)\n2. Complete radwaste building system removal (Q3 2026)\n3. Complete reactor vessel internals segmentation and canning (Q1–Q4 2026)\n4. Complete FSS survey units 31–142 (Q3–Q4 2026)\n5. Submit License Termination Report (Q3 2026 — if FSS results are favorable)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Anticipated NRC Interactions</Label><Textarea value={d.anticipatedNRCInteractions} onChange={set("anticipatedNRCInteractions")} rows={2} placeholder="EP-LAR approval (pending); LTP revision submittal (Q1 2026 — survey unit classification update); routine inspection IP 71801 (anticipated Q3 2026); License Termination Report submittal and NRC safety evaluation (Q3 2026 target)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "sign" && (
                  <>
                    <div className="p-3 bg-slate-800 rounded text-sm text-slate-300 leading-relaxed">
                      This Annual Update is submitted pursuant to 10 CFR 50.82(a)(7) and 10 CFR 50.75(f)(1). I certify that the information contained herein is accurate and complete to the best of my knowledge and belief.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Name *</Label><Input value={d.certName} onChange={set("certName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Title *</Label><Input value={d.certTitle} onChange={set("certTitle")} placeholder="Decommissioning Project Manager" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Date *</Label><Input type="date" value={d.certDate} onChange={set("certDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <div><div className="border-b border-slate-600 h-10 mt-4" /><p className="text-xs text-slate-500 mt-1">Authorized Representative Signature</p></div>
                    </div>
                    <p className="text-xs text-amber-300 border-t border-slate-700 pt-3">
                      <strong>Submittal:</strong> Submit to NRC Document Control Desk and cognizant Regional Office via ADAMS. Standard subject line: "{d.facilityName || "[Facility]"} — {d.reportingYear} Annual PSDAR Update and Decommissioning Funding Status Report, Docket {d.docketNumber || "[Docket]"}." Recommended submission by March 31, {parseInt(d.reportingYear) + 1}.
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
