/**
 * License Termination Report — 10 CFR 50.82(a)(8)
 *
 * The capstone document of the entire decommissioning process.
 * Submitted to NRC when the licensee believes it has met the criteria
 * for license termination under 10 CFR 20.1402 (unrestricted use)
 * or 10 CFR 20.1403 (restricted use).
 *
 * This triggers the NRC's final safety evaluation and independent
 * verification before the operating license is terminated.
 *
 * References:
 *   - 10 CFR 50.82(a)(8) — License Termination Report requirement
 *   - 10 CFR 20.1401 — General provisions for license termination
 *   - 10 CFR 20.1402 — Radiological criteria for unrestricted use
 *   - 10 CFR 20.1403 — Residual radioactivity criteria with controls
 *   - 10 CFR 20.1404 — Alternate criteria
 *   - NUREG-1757 Vol. 1 Rev. 2 — Consolidated NMSS Decommissioning Guidance
 *   - NUREG-1757 Vol. 2 Rev. 1 — Radiological Survey and Site Assessment
 *   - NUREG-1757 Vol. 3 Rev. 1 — Financial Assurance, Recordkeeping, Reporting
 */

import { useState } from "react";
import {
  FileText, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Shield, BarChart3, DollarSign, AlertTriangle, Info, Layers, BookOpen,
  ClipboardList, Users,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface LTRState {
  // Admin
  facilityName: string; docketNumber: string; licenseNumber: string;
  licenseeName: string; facilityAddress: string; reportNumber: string;
  reportDate: string; revision: string; preparedBy: string;
  reviewedBy: string; approvedBy: string; ltpReference: string;
  psdarReference: string; terminationBasis: string;

  // Section 1 — Decommissioning Activities Summary
  shutdownDate: string; decommissioningStartDate: string;
  decommissioningCompletionDate: string; decommissioningStrategy: string;
  activitiesNarrative: string; significantChallenges: string;
  regulatoryInteractions: string;

  // Section 2 — Radiological Status
  fssrReference: string; surveyUnitsTotal: string; surveyUnitsPassing: string;
  statisticalTestUsed: string; dcglsUsed: string; hotSpotStatus: string;
  residualActivitySummary: string; radionuclidesSummary: string;
  backgroundReferenceAreas: string; mdcAchieved: string;

  // Section 3 — Areas of Concern / Exceptions
  areasOfConcern: string; exceptionsGranted: string;
  unreviewedAreas: string;

  // Section 4 — 10 CFR 20.1402 Certification Statement
  termsOfRelease: string; doseAssessmentSummary: string;
  scenarioUsed: string; calculatedDoseRate: string;
  dcglCompliance: string; groundwaterStatus: string;
  institutionalControlsRequired: boolean;

  // Section 5 — Institutional Controls (if 20.1403)
  icLegalInstrument: string; icGovernmentAgreement: string;
  icFinancialAssurance: string; icLongTermSurveillance: string;
  icEnforcement: string;

  // Section 6 — Financial Assurance Release
  originalFAAmount: string; fundBalance: string;
  releaseRequestAmount: string; remainingFA: string;
  faInstrument: string; faReleaseJustification: string;

  // Section 7 — Remaining Facilities / License Conditions
  remainingFacilities: string; isfsiFacility: string;
  licenseConditionsRemaining: string; recordsTransfer: string;

  // Section 8 — Supporting Documents
  supportingDocuments: string;

  // Certification
  certName: string; certTitle: string; certDate: string;
}

const defaultState: LTRState = {
  facilityName: "", docketNumber: "", licenseNumber: "", licenseeName: "",
  facilityAddress: "", reportNumber: "", reportDate: "", revision: "0",
  preparedBy: "", reviewedBy: "", approvedBy: "",
  ltpReference: "", psdarReference: "",
  terminationBasis: "unrestricted",
  shutdownDate: "", decommissioningStartDate: "", decommissioningCompletionDate: "",
  decommissioningStrategy: "", activitiesNarrative: "", significantChallenges: "",
  regulatoryInteractions: "",
  fssrReference: "", surveyUnitsTotal: "", surveyUnitsPassing: "",
  statisticalTestUsed: "", dcglsUsed: "", hotSpotStatus: "", residualActivitySummary: "",
  radionuclidesSummary: "", backgroundReferenceAreas: "", mdcAchieved: "",
  areasOfConcern: "", exceptionsGranted: "", unreviewedAreas: "",
  termsOfRelease: "", doseAssessmentSummary: "", scenarioUsed: "resident farmer",
  calculatedDoseRate: "", dcglCompliance: "", groundwaterStatus: "",
  institutionalControlsRequired: false,
  icLegalInstrument: "", icGovernmentAgreement: "", icFinancialAssurance: "",
  icLongTermSurveillance: "", icEnforcement: "",
  originalFAAmount: "", fundBalance: "", releaseRequestAmount: "",
  remainingFA: "", faInstrument: "", faReleaseJustification: "",
  remainingFacilities: "", isfsiFacility: "", licenseConditionsRemaining: "",
  recordsTransfer: "",
  supportingDocuments: "",
  certName: "", certTitle: "", certDate: "",
};

const SECTIONS = [
  { id: "admin",   icon: FileText,     label: "Administrative Information",               reg: "10 CFR 50.82(a)(8)" },
  { id: "decom",   icon: Layers,       label: "§1 — Decommissioning Activities Summary",  reg: "NUREG-1757 Vol. 1 §4" },
  { id: "rad",     icon: Shield,       label: "§2 — Radiological Status of the Facility", reg: "10 CFR 20.1402 / NUREG-1757 Vol. 2" },
  { id: "concern", icon: AlertTriangle,label: "§3 — Areas of Concern & Exceptions",       reg: "NUREG-1757 Vol. 2 §3.5" },
  { id: "cert",    icon: CheckCircle2, label: "§4 — Radiological Criteria Certification", reg: "10 CFR 20.1402 / 20.1403" },
  { id: "ic",      icon: ClipboardList,label: "§5 — Institutional Controls (if 20.1403)", reg: "10 CFR 20.1403(a)" },
  { id: "fa",      icon: DollarSign,   label: "§6 — Financial Assurance Release Request", reg: "10 CFR 50.75(h) / NUREG-1757 Vol. 3" },
  { id: "remain",  icon: BarChart3,    label: "§7 — Remaining Facilities & Records",      reg: "10 CFR 50.82(a)(9)(v)" },
  { id: "docs",    icon: BookOpen,     label: "§8 — Supporting Documents List",           reg: "NUREG-1757 Vol. 1 §5" },
  { id: "sign",    icon: Users,        label: "Certification & Signature",                reg: "10 CFR 50.82(a)(8)" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: LTRState): boolean {
  switch (id) {
    case "admin":   return [d.facilityName, d.docketNumber, d.preparedBy, d.reportDate, d.terminationBasis].every(f);
    case "decom":   return [d.decommissioningCompletionDate, d.decommissioningStrategy, d.activitiesNarrative].every(f);
    case "rad":     return [d.fssrReference, d.surveyUnitsTotal, d.surveyUnitsPassing, d.residualActivitySummary].every(f);
    case "concern": return [d.areasOfConcern].every(f);
    case "cert":    return [d.doseAssessmentSummary, d.calculatedDoseRate, d.dcglCompliance].every(f);
    case "ic":      return !d.institutionalControlsRequired || [d.icLegalInstrument, d.icGovernmentAgreement].every(f);
    case "fa":      return [d.originalFAAmount, d.fundBalance, d.faReleaseJustification].every(f);
    case "remain":  return [d.remainingFacilities, d.recordsTransfer].every(f);
    case "docs":    return [d.supportingDocuments].every(f);
    case "sign":    return [d.certName, d.certTitle, d.certDate].every(f);
    default:        return false;
  }
}

export default function LicenseTerminationReport() {
  const [d, setD] = useState<LTRState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof LTRState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof LTRState, v: string | boolean) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);
  const isUnrestricted = d.terminationBasis === "unrestricted";

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">LICENSE TERMINATION REPORT</h1>
        <p className="text-sm">10 CFR 50.82(a)(8) | {d.facilityName} — Docket {d.docketNumber} | Report {d.reportNumber} Rev. {d.revision}</p>
        <p className="text-sm">Termination Basis: {d.terminationBasis === "unrestricted" ? "10 CFR 20.1402 Unrestricted Release" : "10 CFR 20.1403 Restricted Release"}</p>
        <p className="text-sm">Prepared: {d.preparedBy} | Date: {d.reportDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FileText className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">License Termination Report</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 50.82(a)(8) · NUREG-1757 · The Final Capstone of Decommissioning</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.82(a)(8)</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">20.1402 / 20.1403</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1757</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <Card className="mt-3 bg-amber-900/30 border border-amber-700/40">
          <CardContent className="p-3 text-amber-200 text-xs flex gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span><strong>Capstone Document:</strong> This report is submitted to NRC when the licensee certifies all decommissioning activities are complete and radiological criteria are met. It triggers NRC's final safety evaluation and, if approved, permanent termination of the operating license. All FSS data, waste records, and financial assurance documentation must be in final form before submitting.</span>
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

      {SECTIONS.map(sec => {
        const done = secComplete(sec.id, d);
        const isOpen = open[sec.id];
        const skipIC = sec.id === "ic" && !d.institutionalControlsRequired;
        return (
          <Card key={sec.id} className={`border ${done ? "border-green-700/60" : skipIC ? "border-slate-800" : "border-slate-700"} bg-slate-900/60 ${skipIC ? "opacity-50" : ""}`}>
            <CardHeader className="p-4 cursor-pointer flex flex-row items-center justify-between" onClick={() => !skipIC && toggle(sec.id)}>
              <div className="flex items-center gap-3">
                <sec.icon className={`h-5 w-5 ${done || skipIC ? "text-green-400" : "text-orange-400"}`} />
                <div>
                  <p className="font-semibold text-white text-sm">{sec.label}</p>
                  <p className="text-xs text-slate-500">{sec.reg}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {skipIC
                  ? <Badge variant="outline" className="text-xs border-slate-600 text-slate-500">N/A — Unrestricted Release</Badge>
                  : done
                    ? <CheckCircle2 className="h-5 w-5 text-green-400" />
                    : <AlertCircle className="h-5 w-5 text-slate-500" />
                }
                {!skipIC && (isOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />)}
              </div>
            </CardHeader>

            {isOpen && !skipIC && (
              <CardContent className="px-4 pb-4 pt-0 space-y-4">

                {sec.id === "admin" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Docket Number *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>License Number</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} placeholder="NPF-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Licensee Legal Name</Label><Input value={d.licenseeName} onChange={set("licenseeName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Facility Address</Label><Input value={d.facilityAddress} onChange={set("facilityAddress")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Report Number</Label><Input value={d.reportNumber} onChange={set("reportNumber")} placeholder="LTR-2028-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Date *</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Revision</Label><Input value={d.revision} onChange={set("revision")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>LTP Report Reference</Label><Input value={d.ltpReference} onChange={set("ltpReference")} placeholder="License Termination Plan, Rev. 3, dated [date]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>PSDAR Reference</Label><Input value={d.psdarReference} onChange={set("psdarReference")} placeholder="Post-Shutdown Decommissioning Activities Report, Rev. 5" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div>
                      <Label>License Termination Basis *</Label>
                      <Select value={d.terminationBasis} onValueChange={v => { setVal("terminationBasis", v); setVal("institutionalControlsRequired", v === "restricted"); }}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unrestricted">10 CFR 20.1402 — Unrestricted Use (≤ 25 mrem/yr, no institutional controls)</SelectItem>
                          <SelectItem value="restricted">10 CFR 20.1403 — Restricted Use (requires institutional controls)</SelectItem>
                          <SelectItem value="alternate">10 CFR 20.1404 — Alternate Criteria (NRC-approved case-by-case)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {!isUnrestricted && (
                      <div className="p-3 bg-amber-900/30 border border-amber-700/40 rounded text-amber-200 text-xs">
                        <AlertTriangle className="h-3 w-3 inline mr-1" />
                        <strong>Restricted Release:</strong> Section 5 (Institutional Controls) is required. The licensee must demonstrate that legally enforceable institutional controls are in place, financially assured, and will be maintained for the period during which residual radioactivity is expected to remain above 10 CFR 20.1402 levels.
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "decom" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Reactor Shutdown Date</Label><Input type="date" value={d.shutdownDate} onChange={set("shutdownDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Decommissioning Start Date</Label><Input type="date" value={d.decommissioningStartDate} onChange={set("decommissioningStartDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Decommissioning Completion Date *</Label><Input type="date" value={d.decommissioningCompletionDate} onChange={set("decommissioningCompletionDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div>
                      <Label>Decommissioning Strategy *</Label>
                      <Select value={d.decommissioningStrategy} onValueChange={v => setVal("decommissioningStrategy", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select strategy used..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="decon">DECON — Prompt decommissioning (decontamination and dismantlement)</SelectItem>
                          <SelectItem value="safstor">SAFSTOR — Safe Storage followed by decontamination and dismantlement</SelectItem>
                          <SelectItem value="entomb">ENTOMB — Encasing radioactive components in stable structure</SelectItem>
                          <SelectItem value="hybrid">Hybrid — Combination of SAFSTOR and DECON strategies</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Summary of Decommissioning Activities *</Label><Textarea value={d.activitiesNarrative} onChange={set("activitiesNarrative")} rows={5} placeholder="Provide a comprehensive narrative of all decommissioning activities conducted. Include: major phases completed (defueling, SFP dewatering, reactor internals segmentation, steam generator removal, piping removal, concrete decontamination, building demolition, soil remediation). Reference major work packages and DWPs. Summarize total LLRW generated and disposed. Note any in-situ decommissioning approved by NRC..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Significant Challenges & Resolution</Label><Textarea value={d.significantChallenges} onChange={set("significantChallenges")} rows={2} placeholder="Unexpected subsurface contamination encountered at former waste handling area — addressed by expanded soil excavation under DWP-2026-041. Steam generator shipping logistics — resolved via DOT special permit..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Significant Regulatory Interactions</Label><Textarea value={d.regulatoryInteractions} onChange={set("regulatoryInteractions")} rows={2} placeholder="NRC inspection conducted [date] — no findings. License amendment for EP reduction approved [date] per ML[number]. PSDAR update submitted [date]. NRC RAI on Survey Plan responded [date]..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "rad" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>FSSR Report Reference *</Label><Input value={d.fssrReference} onChange={set("fssrReference")} placeholder="Final Status Survey Report, Report No. FSSR-2028-001, Rev. 0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Statistical Test Used *</Label>
                        <Select value={d.statisticalTestUsed} onValueChange={v => setVal("statisticalTestUsed", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="wrs">Wilcoxon Rank Sum (WRS) — Class 1 survey units</SelectItem>
                            <SelectItem value="sign">Sign Test — Class 2 / 3 survey units</SelectItem>
                            <SelectItem value="both">WRS and Sign Test — mixed unit classes</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Total Survey Units *</Label><Input value={d.surveyUnitsTotal} onChange={set("surveyUnitsTotal")} placeholder="142" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Survey Units Passing Statistical Test *</Label><Input value={d.surveyUnitsPassing} onChange={set("surveyUnitsPassing")} placeholder="142 (100%)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>MDC Achieved</Label><Input value={d.mdcAchieved} onChange={set("mdcAchieved")} placeholder="≤ 5% of DCGL_EW for all survey units" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>DCGLs Applied *</Label><Input value={d.dcglsUsed} onChange={set("dcglsUsed")} placeholder="DCGL_EW (Cs-137): 8,300 dpm/100cm²; DCGL_EW (Co-60): 6,100 dpm/100cm²; derived from NUREG/CR-5512 resident farmer scenario at 25 mrem/yr" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Hot Spot Criterion Compliance *</Label><Input value={d.hotSpotStatus} onChange={set("hotSpotStatus")} placeholder="Maximum single measurement across all survey units: 1,240 dpm/100cm² (Cs-137) < DCGL_EMDC of 25,000 dpm/100cm². No hot spots identified." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Residual Radioactivity Summary *</Label><Textarea value={d.residualActivitySummary} onChange={set("residualActivitySummary")} rows={3} placeholder="Residual radioactivity in all media (concrete, soil, structural steel, groundwater) is at or below background reference levels or at concentrations consistent with DCGLs for unrestricted use. All 142 survey units passed the applicable statistical test at α = 0.05 false rejection rate. The facility is radiologically suitable for unrestricted use..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Principal Radionuclides Present</Label><Input value={d.radionuclidesSummary} onChange={set("radionuclidesSummary")} placeholder="Cs-137 (dominant), Co-60 (trace), H-3 (groundwater, trending to background)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Background Reference Areas Used</Label><Input value={d.backgroundReferenceAreas} onChange={set("backgroundReferenceAreas")} placeholder="3 reference areas (REF-01 through REF-03) established at unimpacted perimeter locations; 40 measurements each; validated per MARSSIM §4.4" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Groundwater Status</Label><Input value={d.groundwaterStatus} onChange={set("groundwaterStatus")} placeholder="H-3 in monitoring wells MW-3/MW-4 trending to background over 12-quarter sampling program; final measurement: 45 pCi/L (EPA MCL: 20,000 pCi/L). Groundwater pathway not an impediment to license termination." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "concern" && (
                  <>
                    <div><Label>Areas of Concern Remaining *</Label><Textarea value={d.areasOfConcern} onChange={set("areasOfConcern")} rows={3} placeholder="None — all areas of concern identified in the HSA and Characterization Survey Reports have been remediated and confirmed by remediation verification surveys. All survey units passed the FSS statistical tests.\n\n[OR: describe any remaining concerns and the basis for concluding they do not prevent license termination]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>NRC-Approved Exceptions or Exemptions</Label><Input value={d.exceptionsGranted} onChange={set("exceptionsGranted")} placeholder="NRC granted exemption from survey of steam generator internals per license amendment dated [date] — internals shipped as Large Component Removal per CoC" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Areas Not Subject to Radiological Survey</Label><Input value={d.unreviewedAreas} onChange={set("unreviewedAreas")} placeholder="ISFSI footprint — remains under separate ISFSI license. Administrative building — never entered contamination control zone; confirmed clean by initial scoping survey." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "cert" && (
                  <>
                    <div>
                      <Label>Terms of Release *</Label>
                      <div className="mt-1 p-3 bg-slate-800 rounded border border-slate-600 text-sm text-slate-300 leading-relaxed">
                        {isUnrestricted
                          ? "The licensee certifies that the facility meets the radiological criteria for unrestricted use per 10 CFR 20.1402. Residual radioactivity is at or below levels that would result in no more than 25 mrem TEDE per year to the maximally exposed individual under any foreseeable conditions of use."
                          : "The licensee certifies that the facility meets the radiological criteria for restricted use per 10 CFR 20.1403. Institutional controls are in place and enforceable. Financial assurance for long-term stewardship is provided."
                        }
                      </div>
                    </div>
                    <div><Label>Dose Assessment Methodology *</Label><Textarea value={d.doseAssessmentSummary} onChange={set("doseAssessmentSummary")} rows={3} placeholder="DCGLs were derived using the RESRAD-BUILD and RESRAD (Onsite) codes, Rev. 7. The maximally exposed individual is a resident farmer occupying the site full-time for 30 years. Input parameters from NUREG/CR-5512. Dose from all pathways (direct radiation, inhalation, ingestion, soil) summed to derive the DCGL_EW used for all survey units..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Receptor Scenario *</Label>
                        <Select value={d.scenarioUsed} onValueChange={v => setVal("scenarioUsed", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="resident farmer">Resident Farmer — most restrictive</SelectItem>
                            <SelectItem value="industrial worker">Industrial Worker</SelectItem>
                            <SelectItem value="commercial worker">Commercial Worker</SelectItem>
                            <SelectItem value="recreational">Recreational User</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Calculated Max Dose Rate *</Label><Input value={d.calculatedDoseRate} onChange={set("calculatedDoseRate")} placeholder="< 1 mrem/yr (well below 25 mrem/yr limit)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>DCGL Compliance Statement *</Label><Input value={d.dcglCompliance} onChange={set("dcglCompliance")} placeholder="All survey units meet or are below DCGL_EW; no unit failed statistical test" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "ic" && (
                  <>
                    <div><Label>Legal Instrument (Deed Restriction) *</Label><Textarea value={d.icLegalInstrument} onChange={set("icLegalInstrument")} rows={2} placeholder="Restrictive covenant recorded in [County] deed records on [date] restricting land use to commercial/industrial activities and prohibiting residential development, food production, and groundwater extraction without authorization from [regulatory body]..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Government Agency Agreement *</Label><Textarea value={d.icGovernmentAgreement} onChange={set("icGovernmentAgreement")} rows={2} placeholder="Memorandum of Agreement between [Licensee] and [State Environmental Agency] dated [date], establishing State responsibility for long-term surveillance, enforcement of land use restrictions, and notification of NRC of any changes in site conditions..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Financial Assurance for Long-Term Stewardship</Label><Input value={d.icFinancialAssurance} onChange={set("icFinancialAssurance")} placeholder="Trust fund of $X established per 10 CFR 20.1403(e) for long-term surveillance and monitoring costs" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Long-Term Surveillance Plan</Label><Input value={d.icLongTermSurveillance} onChange={set("icLongTermSurveillance")} placeholder="Annual groundwater monitoring; 5-year site inspection; reporting to NRC and State per LTSP Rev. 1" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Enforcement Mechanism</Label><Input value={d.icEnforcement} onChange={set("icEnforcement")} placeholder="State Radiation Control Act authority; deed restriction enforceable by State and NRC; recorded against property title" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "fa" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Original FA Assurance Amount *</Label><Input value={d.originalFAAmount} onChange={set("originalFAAmount")} placeholder="$842,000,000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Current Fund Balance *</Label><Input value={d.fundBalance} onChange={set("fundBalance")} placeholder="$214,000,000 (as of [date])" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Release Request Amount</Label><Input value={d.releaseRequestAmount} onChange={set("releaseRequestAmount")} placeholder="$190,000,000 (releasing all except ISFSI portion)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Remaining FA (ISFSI/Long-term)</Label><Input value={d.remainingFA} onChange={set("remainingFA")} placeholder="$24,000,000 to remain for ISFSI decommissioning" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Financial Assurance Instrument Type</Label><Input value={d.faInstrument} onChange={set("faInstrument")} placeholder="External sinking fund per 10 CFR 50.75(e)(1)(ii); fund held by [Trust Company]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Basis for FA Release Request *</Label><Textarea value={d.faReleaseJustification} onChange={set("faReleaseJustification")} rows={3} placeholder="The licensee requests release of $190M of the decommissioning trust fund based on the following: (1) all decommissioning activities on the reactor site are complete; (2) all survey units have passed the FSS statistical tests; (3) the NRC license termination review is the final regulatory action for the reactor site; (4) remaining $24M is retained for the ISFSI decommissioning fund. The basis for this amount is the site-specific cost estimate for ISFSI decommissioning dated [date]..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "remain" && (
                  <>
                    <div><Label>Remaining Licensed Facilities / Activities *</Label><Textarea value={d.remainingFacilities} onChange={set("remainingFacilities")} rows={2} placeholder="ISFSI remains in service under Part 72 license No. [####], scheduled for decommissioning no later than [year]. All other structures, systems, and components have been removed or decontaminated. Site is cleared for unrestricted use with the exception of the ISFSI footprint." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>ISFSI / Part 72 License Status</Label><Input value={d.isfsiFacility} onChange={set("isfsiFacility")} placeholder="ISFSI licensed under 10 CFR Part 72, License No. SNM-0000. All spent fuel in dry cask storage; separate Part 72 license will be terminated following fuel transfer to DOE." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>License Conditions Remaining After Termination</Label><Input value={d.licenseConditionsRemaining} onChange={set("licenseConditionsRemaining")} placeholder="No conditions remain applicable to the reactor portion of the license. All Part 50 license conditions will be terminated with this action." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Records Transfer / Disposal *</Label><Textarea value={d.recordsTransfer} onChange={set("recordsTransfer")} rows={2} placeholder="All records required by 10 CFR 50.75(g) will be transferred to NRC upon license termination. Personnel radiation exposure records for all workers (1974–2028) transferred to DOE per 10 CFR 20.2104. Site characterization records archived at [location] for minimum 10 years per 10 CFR 50.59(d)(3)..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "docs" && (
                  <>
                    <div><Label>Supporting Documents Submitted / Referenced *</Label><Textarea value={d.supportingDocuments} onChange={set("supportingDocuments")} rows={8} placeholder="1. Final Status Survey Report (FSSR-2028-001, Rev. 0)\n2. Historical Site Assessment (HSA-2022-001, Rev. 2)\n3. Survey Unit Classification Report (SUCR-2022-003, Rev. 5)\n4. Survey Plan & DQO (SP-FSS-2024-001, Rev. 2)\n5. Characterization Survey Reports (CHAR-2023-001 through 004)\n6. Remediation Verification Reports (RVR-2025-001 through 018)\n7. Waste Characterization Reports (WCR-2026-001 through 024)\n8. LLRW Disposal Manifests (NRC Forms 541/542/543)\n9. License Termination Plan (LTP-2021-001, Rev. 3)\n10. PSDAR and Annual Updates (PSDAR-2019-001, Rev. 5; Annual Updates 2020–2028)\n11. Decommissioning Funding Plan Updates (2019–2028)\n12. ALARA Reports (annual, 2019–2028)\n13. RP Annual Reports (10 CFR 20.2206, 2019–2028)\n14. Effluent Monitoring Reports (2019–2028)\n15. Site-Specific Decommissioning Cost Estimate (DSCE-2024-001)\n16. Financial Assurance Trust Fund Statement (as of [date])\n17. REMP Reports (2019–2028)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "sign" && (
                  <>
                    <div className="p-3 bg-slate-800 rounded text-sm text-slate-300 leading-relaxed">
                      I hereby certify, under penalty of law, that the information contained in this License Termination Report is accurate and complete, and that {d.licenseeName || "[Licensee Name]"} has completed decommissioning of {d.facilityName || "[Facility Name]"} (Docket No. {d.docketNumber || "[Docket]"}) in accordance with the License Termination Plan and applicable NRC requirements. I certify that all radiological criteria of {d.terminationBasis === "restricted" ? "10 CFR 20.1403" : "10 CFR 20.1402"} have been met and that the facility is suitable for {d.terminationBasis === "restricted" ? "restricted" : "unrestricted"} release.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Name *</Label><Input value={d.certName} onChange={set("certName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Title *</Label><Input value={d.certTitle} onChange={set("certTitle")} placeholder="President / Chief Nuclear Officer" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Date *</Label><Input type="date" value={d.certDate} onChange={set("certDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <div><div className="border-b border-slate-600 h-10 mt-4" /><p className="text-xs text-slate-500 mt-1">Authorized Representative Signature</p></div>
                      <div><div className="border-b border-slate-600 h-10 mt-4" /><p className="text-xs text-slate-500 mt-1">Date</p></div>
                    </div>
                    <p className="text-xs text-amber-300 border-t border-slate-700 pt-3">
                      <strong>Submission:</strong> Submit this report to NRC's Document Control Desk with copy to the cognizant Regional Office. Upload to ADAMS with subject: "[Facility Name] License Termination Report, Docket {d.docketNumber || "[Docket]"}." NRC's safety evaluation typically takes 12–18 months.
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
