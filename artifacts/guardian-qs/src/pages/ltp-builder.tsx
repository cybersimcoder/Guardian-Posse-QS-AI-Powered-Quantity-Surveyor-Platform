/**
 * License Termination Plan (LTP) Builder
 *
 * Required by 10 CFR 50.82(a)(9) — submitted to NRC ≥12 months before
 * the anticipated date of license termination.
 *
 * Required sections per NUREG-1757 Vol. 2 Rev. 1, Section 4:
 *   1. Facility description & current radiological status
 *   2. Plans for site characterization
 *   3. Remaining radioactivity — survey program
 *   4. DCGL selection & compliance basis (10 CFR 20.1402 / 20.1403)
 *   5. Remediation activities
 *   6. Final radiation survey plan
 *   7. Compliance demonstration method
 *   8. License termination schedule
 *   9. Technical qualifications
 *  10. Public participation (10 CFR 50.82(a)(9)(ii)(I))
 */

import { useState } from "react";
import { HubAutoFill } from "@/components/HubAutoFill";
import {
  FileText, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Building2, Shield, ClipboardList, FlaskConical, CalendarDays,
  Users, BookOpen, DollarSign, Info, MapPin, Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { AIAssistButton } from "@/components/AIAssistButton";

interface Section { completed: boolean; open: boolean; }

interface LTPState {
  // Section 1 — Facility
  facilityName: string; docketNumber: string; licenseNumber: string;
  reactorType: string; ratedPower: string; shutdownDate: string;
  ltpDate: string; anticipatedTermDate: string;
  nrcRegion: string; licenseeName: string; licenseeAddress: string;
  responsibleOfficer: string; rpManager: string; contactEmail: string;
  currentStatus: string; siteDescription: string; buildingCount: string;
  totalSiteArea: string; contaminatedArea: string;
  // Section 2 — Site Characterization
  hsaCompleted: string; hsaDate: string; hsaSummary: string;
  characterizationMethods: string; isopesSurveyedList: string;
  potentialContamAreas: string; mediaAffected: string;
  // Section 3 — Survey Program
  surveyApproach: string; marssimClass1Areas: string;
  marssimClass2Areas: string; marssimClass3Areas: string;
  scanInstruments: string; staticInstruments: string;
  labAnalysisMethods: string; qcMeasurementFraction: string;
  // Section 4 — DCGL
  releaseOption: string; dcglBasis: string;
  dcglEW: string; dcglEWUnits: string;
  dcglTransuranic: string; hotspotCriteria: string;
  doseModelReference: string; pathwayConsidered: string;
  // Section 5 — Remediation
  remediationScope: string; remediationMethods: string;
  remediationPhases: string; wasteVolume: string;
  wasteClass: string; disposalFacility: string;
  remediationContractor: string; alaraSummary: string;
  // Section 6 — Final Survey Plan
  fssApproach: string; surveyUnitCount: string;
  statisticalTests: string; dataQualityObjectives: string;
  fssCoverage: string; fssInstruments: string;
  // Section 7 — Compliance Demonstration
  complianceBasis: string; scenarioAssumed: string;
  doseModelUsed: string; uncertaintyDiscussion: string;
  // Section 8 — Schedule
  phase1Start: string; phase1End: string;
  remediationStart: string; remediationEnd: string;
  fssStart: string; fssEnd: string;
  ltpSubmitDate: string; ltTerminationDate: string;
  // Section 9 — Technical Qualifications
  surveyOrgName: string; surveyOrgQualifications: string;
  hpStaffCount: string; certifications: string;
  labName: string; labAccreditation: string;
  // Section 10 — Public Participation
  publicNoticeDate: string; commentPeriodDays: string;
  commentsSummary: string; nrcMeetingDate: string;
  publicAvailableLocation: string;
}

const defaultState: LTPState = {
  facilityName: "", docketNumber: "", licenseNumber: "", reactorType: "",
  ratedPower: "", shutdownDate: "", ltpDate: "", anticipatedTermDate: "",
  nrcRegion: "", licenseeName: "", licenseeAddress: "", responsibleOfficer: "",
  rpManager: "", contactEmail: "", currentStatus: "", siteDescription: "",
  buildingCount: "", totalSiteArea: "", contaminatedArea: "",
  hsaCompleted: "yes", hsaDate: "", hsaSummary: "", characterizationMethods: "",
  isopesSurveyedList: "", potentialContamAreas: "", mediaAffected: "",
  surveyApproach: "", marssimClass1Areas: "", marssimClass2Areas: "",
  marssimClass3Areas: "", scanInstruments: "", staticInstruments: "",
  labAnalysisMethods: "", qcMeasurementFraction: "10",
  releaseOption: "unrestricted", dcglBasis: "", dcglEW: "", dcglEWUnits: "pCi/g",
  dcglTransuranic: "", hotspotCriteria: "", doseModelReference: "",
  pathwayConsidered: "",
  remediationScope: "", remediationMethods: "", remediationPhases: "",
  wasteVolume: "", wasteClass: "", disposalFacility: "", remediationContractor: "",
  alaraSummary: "",
  fssApproach: "", surveyUnitCount: "", statisticalTests: "",
  dataQualityObjectives: "", fssCoverage: "", fssInstruments: "",
  complianceBasis: "", scenarioAssumed: "", doseModelUsed: "", uncertaintyDiscussion: "",
  phase1Start: "", phase1End: "", remediationStart: "", remediationEnd: "",
  fssStart: "", fssEnd: "", ltpSubmitDate: "", ltTerminationDate: "",
  surveyOrgName: "", surveyOrgQualifications: "", hpStaffCount: "",
  certifications: "", labName: "", labAccreditation: "",
  publicNoticeDate: "", commentPeriodDays: "30", commentsSummary: "",
  nrcMeetingDate: "", publicAvailableLocation: "",
};

const SECTIONS = [
  { id: "facility",     icon: Building2,     label: "1. Facility Description & Radiological Status",   reg: "10 CFR 50.82(a)(9)(ii)(A)" },
  { id: "charact",      icon: MapPin,         label: "2. Site Characterization Plans",                   reg: "NUREG-1575 §3" },
  { id: "survey",       icon: FlaskConical,   label: "3. Remaining Radioactivity Survey Program",        reg: "MARSSIM §6–8" },
  { id: "dcgl",         icon: Activity,       label: "4. DCGL Selection & Compliance Basis",             reg: "10 CFR 20.1402 / 20.1403" },
  { id: "remediation",  icon: Shield,         label: "5. Remediation Activities",                        reg: "NUREG-1757 Vol. 2 §5" },
  { id: "fss",          icon: ClipboardList,  label: "6. Final Radiation Survey Plan",                   reg: "NUREG-1575 §6" },
  { id: "compliance",   icon: BookOpen,       label: "7. Compliance Demonstration Method",               reg: "10 CFR 20.1402 / 20.1403" },
  { id: "schedule",     icon: CalendarDays,   label: "8. License Termination Schedule",                  reg: "10 CFR 50.82(a)(9)(ii)(G)" },
  { id: "qualif",       icon: Users,          label: "9. Technical Qualifications",                      reg: "NUREG-1757 Vol. 2 §4.9" },
  { id: "public",       icon: Users,          label: "10. Public Participation",                         reg: "10 CFR 50.82(a)(9)(ii)(I)" },
];

function isFieldComplete(val: string) { return val.trim().length > 0; }

function sectionComplete(id: string, d: LTPState): boolean {
  switch (id) {
    case "facility":    return [d.facilityName, d.docketNumber, d.licenseNumber, d.shutdownDate, d.currentStatus].every(isFieldComplete);
    case "charact":     return [d.hsaDate, d["hsaSummary"], d.characterizationMethods, d.potentialContamAreas].every(isFieldComplete);
    case "survey":      return [d.surveyApproach, d.scanInstruments, d.staticInstruments, d.marssimClass1Areas].every(isFieldComplete);
    case "dcgl":        return [d.dcglBasis, d.dcglEW, d.doseModelReference].every(isFieldComplete);
    case "remediation": return [d.remediationScope, d.remediationMethods, d.wasteVolume, d.disposalFacility].every(isFieldComplete);
    case "fss":         return [d.fssApproach, d.surveyUnitCount, d.statisticalTests, d.dataQualityObjectives].every(isFieldComplete);
    case "compliance":  return [d.complianceBasis, d.scenarioAssumed, d.doseModelUsed].every(isFieldComplete);
    case "schedule":    return [d.ltpSubmitDate, d.ltTerminationDate, d.fssEnd].every(isFieldComplete);
    case "qualif":      return [d.surveyOrgName, d.hpStaffCount, d.labName, d.labAccreditation].every(isFieldComplete);
    case "public":      return [d.publicNoticeDate, d.commentPeriodDays, d.commentsSummary].every(isFieldComplete);
    default:            return false;
  }
}

export default function LTPBuilder() {
  const [d, setD] = useState<LTPState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ facility: true });

  const set = (k: keyof LTPState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setD(prev => ({ ...prev, [k]: e.target.value }));
  const setVal = (k: keyof LTPState, v: string) => setD(prev => ({ ...prev, [k]: v }));
  const toggle = (id: string) => setOpen(prev => ({ ...prev, [id]: !prev[id] }));

  const [hubApplied, setHubApplied] = useState(0);
  const applyHub = (hub: import("@/hooks/useProjectHub").ProjectHub) => {
    setD(p => ({
      ...p,
      facilityName:   hub.facilityName    || p.facilityName,
      docketNumber:   hub.docketNumber    || p.docketNumber,
      licenseNumber:  hub.licenseNumber   || p.licenseNumber,
      licenseeName:   hub.licenseeName || hub.clientOrg || p.licenseeName,
      reactorType:    hub.reactorType     || p.reactorType,
      shutdownDate:   hub.shutdownDate    || p.shutdownDate,
      currentStatus:  hub.phase           || p.currentStatus,
    }));
    setHubApplied(p => p + 1);
  };

  const completedCount = SECTIONS.filter(s => sectionComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);
  const allDone = completedCount === SECTIONS.length;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0 print:space-y-2">
      {/* Print header */}
      <div className="hidden print:block mb-6">
        <h1 className="text-2xl font-bold">LICENSE TERMINATION PLAN</h1>
        <p className="text-sm">Pursuant to 10 CFR 50.82(a)(9) | NUREG-1757 Vol. 2 Rev. 1</p>
        <p className="text-sm font-semibold mt-1">{d.facilityName} · Docket {d.docketNumber} · License {d.licenseNumber}</p>
        <p className="text-sm">Submitted: {d.ltpDate} | Anticipated Termination: {d.anticipatedTermDate}</p>
        <hr className="my-3" />
      </div>

      {/* Header */}
      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FileText className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">License Termination Plan Builder</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 50.82(a)(9) · NUREG-1757 Vol. 2 Rev. 1</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.82(a)(9)</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1757 Vol. 2</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">10 CFR 20.1402</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="print:hidden border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <Card className="mt-4 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">LTP Completeness</span>
              <span className="text-sm font-bold text-orange-400">{completedCount} / {SECTIONS.length} sections</span>
            </div>
            <Progress value={pct} className="h-2" />
            {allDone && (
              <div className="mt-2 flex items-center gap-2 text-green-400 text-sm">
                <CheckCircle2 className="h-4 w-4" />
                All 10 sections complete — ready for NRC submission
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="mt-3 bg-blue-950/40 border-blue-800/50">
          <CardContent className="p-3 flex gap-2 text-blue-300 text-xs">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>The LTP must be submitted to NRC at least 12 months before the anticipated license termination date. It is subject to public comment per 10 CFR 50.91(b) and NRC staff review per NUREG-1757 Vol. 2 Rev. 1 SRP.</span>
          </CardContent>
        </Card>
      </div>

      <HubAutoFill
        onApply={applyHub}
        fields={["Facility Name", "Docket No.", "License No.", "Licensee", "Reactor Type", "Shutdown Date", "Phase"]}
        projectId={null}
        appliedCount={hubApplied}
      />

      {SECTIONS.map(sec => {
        const done = sectionComplete(sec.id, d);
        const isOpen = open[sec.id];
        return (
          <Card key={sec.id} className={`border ${done ? "border-green-700/60" : "border-slate-700"} bg-slate-900/60 print:border-0 print:shadow-none`}>
            <CardHeader
              className="p-4 cursor-pointer print:cursor-default flex flex-row items-center justify-between"
              onClick={() => toggle(sec.id)}
            >
              <div className="flex items-center gap-3">
                <sec.icon className={`h-5 w-5 ${done ? "text-green-400" : "text-orange-400"}`} />
                <div>
                  <p className="font-semibold text-white text-sm">{sec.label}</p>
                  <p className="text-xs text-slate-500">{sec.reg}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {done
                  ? <CheckCircle2 className="h-5 w-5 text-green-400" />
                  : <AlertCircle className="h-5 w-5 text-slate-500" />}
                {isOpen ? <ChevronUp className="h-4 w-4 text-slate-400 print:hidden" /> : <ChevronDown className="h-4 w-4 text-slate-400 print:hidden" />}
              </div>
            </CardHeader>

            {(isOpen || true) && (
              <CardContent className={`px-4 pb-4 pt-0 space-y-4 ${!isOpen ? "hidden print:block" : ""}`}>
                {sec.id === "facility" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} placeholder="ABC Nuclear Station Unit 1" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Docket Number *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>License Number *</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} placeholder="NPF-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Reactor Type</Label>
                        <Select value={d.reactorType} onValueChange={v => setVal("reactorType", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            {["PWR","BWR","Research Reactor","Test Reactor","Fuel Cycle Facility","Materials License"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Rated Power (MWt)</Label><Input value={d.ratedPower} onChange={set("ratedPower")} placeholder="1000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Permanent Shutdown Date *</Label><Input type="date" value={d.shutdownDate} onChange={set("shutdownDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>LTP Submission Date</Label><Input type="date" value={d.ltpDate} onChange={set("ltpDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Anticipated Termination Date</Label><Input type="date" value={d.anticipatedTermDate} onChange={set("anticipatedTermDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>NRC Region</Label>
                        <Select value={d.nrcRegion} onValueChange={v => setVal("nrcRegion", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            {["Region I (King of Prussia, PA)","Region II (Atlanta, GA)","Region III (Lisle, IL)","Region IV (Arlington, TX)"].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Licensee Legal Name</Label><Input value={d.licenseeName} onChange={set("licenseeName")} placeholder="XYZ Power, LLC" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Licensee Address</Label><Input value={d.licenseeAddress} onChange={set("licenseeAddress")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Responsible Officer</Label><Input value={d.responsibleOfficer} onChange={set("responsibleOfficer")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Radiation Protection Manager</Label><Input value={d.rpManager} onChange={set("rpManager")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Contact Email</Label><Input value={d.contactEmail} onChange={set("contactEmail")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Buildings on Site</Label><Input value={d.buildingCount} onChange={set("buildingCount")} placeholder="12" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Total Site Area (acres)</Label><Input value={d.totalSiteArea} onChange={set("totalSiteArea")} placeholder="900" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Estimated Contaminated Area (ft²)</Label><Input value={d.contaminatedArea} onChange={set("contaminatedArea")} placeholder="45000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Current Radiological Status *</Label><AIAssistButton documentType="ltp" sectionId="currentStatus" fieldLabel="Current Radiological Status" currentContent={d.currentStatus} onApply={v => setVal("currentStatus", v)} /></div>
                      <Textarea value={d.currentStatus} onChange={set("currentStatus")} rows={4} placeholder="Describe the current radiological status of the facility — major contaminated structures, residual radioactivity types, survey unit classifications, estimated activity inventory..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Site Description</Label><AIAssistButton documentType="ltp" sectionId="siteDescriptionNarrative" fieldLabel="Site Description" currentContent={d.siteDescription} onApply={v => setVal("siteDescription", v)} /></div>
                      <Textarea value={d.siteDescription} onChange={set("siteDescription")} rows={3} placeholder="Physical site description, proximity to populated areas, groundwater, surface water bodies..." className="bg-slate-800 border-slate-600" />
                    </div>
                  </>
                )}

                {sec.id === "charact" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Historical Site Assessment Completed</Label>
                        <Select value={d.hsaCompleted} onValueChange={v => setVal("hsaCompleted", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="yes">Yes</SelectItem><SelectItem value="no">No — planned</SelectItem></SelectContent>
                        </Select>
                      </div>
                      <div><Label>HSA Date *</Label><Input type="date" value={d.hsaDate} onChange={set("hsaDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>HSA Summary *</Label><AIAssistButton documentType="hsa" sectionId="contaminationAssessment" fieldLabel="HSA Summary" currentContent={d["hsaSummary"]} onApply={v => setVal("hsaSummary", v)} /></div>
                      <Textarea value={d["hsaSummary"]} onChange={e => setD(p => ({ ...p, hsaSummary: e.target.value }))} rows={4} placeholder="Summarize the Historical Site Assessment findings — records review, site inspection, identification of areas of potential concern (AOPCs), potential contamination pathways..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Characterization Methods *</Label><AIAssistButton documentType="ltp" sectionId="surveyDesignOverview" fieldLabel="Characterization Methods" currentContent={d.characterizationMethods} onApply={v => setVal("characterizationMethods", v)} /></div>
                      <Textarea value={d.characterizationMethods} onChange={set("characterizationMethods")} rows={3} placeholder="In-situ gamma spectroscopy, swipe surveys, soil sampling, structural surface surveys, groundwater monitoring wells, air sampling..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Radionuclides Identified *</Label><Input value={d.isopesSurveyedList} onChange={set("isopesSurveyedList")} placeholder="Co-60, Cs-137, Sr-90, H-3, C-14, Ni-63..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Areas of Potential Concern (AOPCs) *</Label><AIAssistButton documentType="hsa" sectionId="contaminationAssessment" fieldLabel="Areas of Potential Concern" currentContent={d.potentialContamAreas} onApply={v => setVal("potentialContamAreas", v)} /></div>
                      <Textarea value={d.potentialContamAreas} onChange={set("potentialContamAreas")} rows={3} placeholder="Reactor building, spent fuel pool area, radwaste building, turbine building, storm drains, former LLRW storage pad..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Affected Media</Label><Input value={d.mediaAffected} onChange={set("mediaAffected")} placeholder="Concrete/structural surfaces, soil, groundwater, storm drains" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "survey" && (
                  <>
                    <div><Label>Survey Program Approach *</Label><Textarea value={d.surveyApproach} onChange={set("surveyApproach")} rows={3} placeholder="MARSSIM-based, three-phase: scoping, characterization, final status survey. Survey units classified Class 1–3 per NUREG-1575 §5.4..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Class 1 Survey Units *</Label><Input value={d.marssimClass1Areas} onChange={set("marssimClass1Areas")} placeholder="e.g., 24 units, 85,000 ft²" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Class 2 Survey Units</Label><Input value={d.marssimClass2Areas} onChange={set("marssimClass2Areas")} placeholder="e.g., 18 units, 42,000 ft²" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Class 3 Survey Units</Label><Input value={d.marssimClass3Areas} onChange={set("marssimClass3Areas")} placeholder="e.g., 30 units, 120,000 ft²" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Scan Instruments *</Label><Input value={d.scanInstruments} onChange={set("scanInstruments")} placeholder="Ludlum 2241-3 w/43-5 GM, NaI(Tl) in-situ gamma, Bicron RSO-5..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Static / Direct Measurement Instruments *</Label><Input value={d.staticInstruments} onChange={set("staticInstruments")} placeholder="Ludlum 44-9 alpha scintillator, Eberline RO-20, gas flow proportional..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Laboratory Analysis Methods</Label><Input value={d.labAnalysisMethods} onChange={set("labAnalysisMethods")} placeholder="Gamma spectroscopy, LSC for H-3/C-14, ICP-MS for actinides..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>QC Measurement Fraction (%)</Label><Input value={d.qcMeasurementFraction} onChange={set("qcMeasurementFraction")} placeholder="10" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "dcgl" && (
                  <>
                    <div><Label>Release Option</Label>
                      <Select value={d.releaseOption} onValueChange={v => setVal("releaseOption", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unrestricted">Unrestricted Release — 10 CFR 20.1402 (25 mrem/yr)</SelectItem>
                          <SelectItem value="restricted">Restricted Release — 10 CFR 20.1403 (25 mrem/yr + institutional controls)</SelectItem>
                          <SelectItem value="restricted-alt">Restricted Release — 10 CFR 20.1403(c) alternate criteria</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>DCGL Derivation Basis *</Label><Textarea value={d.dcglBasis} onChange={set("dcglBasis")} rows={3} placeholder="DCGLs derived using RESRAD-ONSITE v7.2 for soil pathways and RESRAD-BUILD for structural surfaces, assuming resident farmer scenario (unrestricted) or commercial building occupancy (restricted)..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>DCGL_EW (primary nuclide) *</Label><Input value={d.dcglEW} onChange={set("dcglEW")} placeholder="1.26" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Units</Label>
                        <Select value={d.dcglEWUnits} onValueChange={v => setVal("dcglEWUnits", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["pCi/g","dpm/100 cm²","Bq/kg","mR/hr","µR/hr"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>DCGL for Transuranic / Hot Spots</Label><Input value={d.dcglTransuranic} onChange={set("dcglTransuranic")} placeholder="0.13 pCi/g Pu-239" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Dose Model / Software Reference *</Label><Input value={d.doseModelReference} onChange={set("doseModelReference")} placeholder="RESRAD-ONSITE v7.2 (Argonne National Lab, 2023)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Pathways Considered</Label><Input value={d.pathwayConsidered} onChange={set("pathwayConsidered")} placeholder="Direct radiation, inhalation, ingestion (soil, food, water), groundwater" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Elevated Area (Hot Spot) Criteria</Label><Input value={d.hotspotCriteria} onChange={set("hotspotCriteria")} placeholder="DCGL_EMDC = DCGL_EW × Area Factor per NUREG-1575 §5.5.2" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "remediation" && (
                  <>
                    <div><Label>Remediation Scope *</Label><Textarea value={d.remediationScope} onChange={set("remediationScope")} rows={3} placeholder="Identify the structures, systems, and soil areas requiring remediation. Describe the extent of contamination above DCGLs..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Remediation Methods *</Label><Textarea value={d.remediationMethods} onChange={set("remediationMethods")} rows={3} placeholder="Mechanical scarification of concrete, hydrolazing, electrochemical decontamination, excavation and removal of contaminated soil, chemical decontamination of piping..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Phased Remediation Approach</Label><Textarea value={d.remediationPhases} onChange={set("remediationPhases")} rows={2} placeholder="Phase 1: Reactor building (2026–2027). Phase 2: Turbine/auxiliary buildings (2027–2028). Phase 3: Site soil (2028–2029)..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Estimated Waste Volume (ft³) *</Label><Input value={d.wasteVolume} onChange={set("wasteVolume")} placeholder="25000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Waste Classification</Label>
                        <Select value={d.wasteClass} onValueChange={v => setVal("wasteClass", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            {["Class A LLRW","Class B LLRW","Class C LLRW","GTCC LLRW","Mixed LLW","Free-Release Material","TENORM"].map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Disposal Facility *</Label><Input value={d.disposalFacility} onChange={set("disposalFacility")} placeholder="EnergySolutions, Clive UT" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Remediation Contractor</Label><Input value={d.remediationContractor} onChange={set("remediationContractor")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>ALARA Summary</Label><Input value={d["alaraSummary"]} onChange={e => setD(p => ({ ...p, alaraSummary: e.target.value }))} placeholder="ALARA optimization approach — collective dose goal, shielding, remote tools..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "fss" && (
                  <>
                    <div><Label>Final Status Survey Approach *</Label><Textarea value={d.fssApproach} onChange={set("fssApproach")} rows={3} placeholder="MARSSIM-compliant FSS using systematic sampling on a random start grid. Class 1 areas require 95/5 statistical performance for WRS test. Class 2 areas require Sign test..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Number of Survey Units *</Label><Input value={d.surveyUnitCount} onChange={set("surveyUnitCount")} placeholder="72" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Statistical Tests *</Label>
                        <Select value={d.statisticalTests} onValueChange={v => setVal("statisticalTests", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="wrs">Wilcoxon Rank Sum (WRS) — Class 1</SelectItem>
                            <SelectItem value="sign">Sign Test — Class 2 / Class 3</SelectItem>
                            <SelectItem value="both">WRS (Class 1) + Sign Test (Class 2/3)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>Data Quality Objectives Summary *</Label><Textarea value={d.dataQualityObjectives} onChange={set("dataQualityObjectives")} rows={3} placeholder="α = 0.05 (false rejection rate), β = 0.05 (false acceptance rate), LBGR = 50% of DCGL_EW. Minimum detectable concentration ≤ 10% of DCGL_EW per MARSSIM §5.5..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Scan Coverage</Label><Input value={d.fssCoverage} onChange={set("fssCoverage")} placeholder="100% scan of Class 1, 25% scan of Class 2/3" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>FSS Instruments</Label><Input value={d.fssInstruments} onChange={set("fssInstruments")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "compliance" && (
                  <>
                    <div><Label>Compliance Basis *</Label><Textarea value={d.complianceBasis} onChange={set("complianceBasis")} rows={3} placeholder="Compliance with 10 CFR 20.1402 (unrestricted release) will be demonstrated when all survey units pass the WRS/Sign test relative to background reference areas at the applicable DCGL..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Exposure Scenario Assumed *</Label>
                        <Select value={d.scenarioAssumed} onValueChange={v => setVal("scenarioAssumed", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            {["Resident farmer (unrestricted)","Industrial worker","Recreational user","Commercial building occupant (restricted)","Custom — see description"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Dose Model / Code Used *</Label>
                        <Select value={d.doseModelUsed} onValueChange={v => setVal("doseModelUsed", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            {["RESRAD-ONSITE v7.2","RESRAD-BUILD v3.5","RESRAD-OFFSITE","DandD v2.2 (NRC)","CAP88-PC","VARSKIN","Custom — see description"].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>Uncertainty & Conservatism Discussion</Label><Textarea value={d.uncertaintyDiscussion} onChange={set("uncertaintyDiscussion")} rows={3} placeholder="Conservative assumptions applied include... Sensitivity analyses performed for key parameters... Monte Carlo uncertainty analysis results..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "schedule" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>PSDAR Submission Date</Label><Input type="date" value={d.phase1Start} onChange={set("phase1Start")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>LTP Submission Date *</Label><Input type="date" value={d.ltpSubmitDate} onChange={set("ltpSubmitDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Decommissioning / Remediation Start</Label><Input type="date" value={d.remediationStart} onChange={set("remediationStart")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Remediation Completion</Label><Input type="date" value={d.remediationEnd} onChange={set("remediationEnd")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Final Status Survey Start</Label><Input type="date" value={d.fssStart} onChange={set("fssStart")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Final Status Survey Completion *</Label><Input type="date" value={d.fssEnd} onChange={set("fssEnd")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Anticipated License Termination Date *</Label><Input type="date" value={d.ltTerminationDate} onChange={set("ltTerminationDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="p-3 bg-amber-900/30 border border-amber-700/40 rounded text-amber-200 text-xs">
                      <strong>10 CFR 50.82(a)(9):</strong> The LTP must be submitted to NRC at least 12 months before the anticipated license termination date. NRC has 24 months to complete review.
                    </div>
                  </>
                )}

                {sec.id === "qualif" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Survey Organization Name *</Label><Input value={d.surveyOrgName} onChange={set("surveyOrgName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>HP Staff (# qualified surveyors) *</Label><Input value={d.hpStaffCount} onChange={set("hpStaffCount")} placeholder="8" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Survey Organization Qualifications</Label><Textarea value={d.surveyOrgQualifications} onChange={set("surveyOrgQualifications")} rows={2} placeholder="10+ years decommissioning survey experience, certified health physicists (CHP), MARSSIM trained personnel..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Staff Certifications / Training</Label><Input value={d.certifications} onChange={set("certifications")} placeholder="CHP (ABHP), RCT, DOE Radiological Control Technician qualification, MARSSIM training..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Analytical Laboratory *</Label><Input value={d.labName} onChange={set("labName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Laboratory Accreditation *</Label><Input value={d.labAccreditation} onChange={set("labAccreditation")} placeholder="DOECAP, A2LA, NELAP certified; ISO/IEC 17025 accredited" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "public" && (
                  <>
                    <div className="p-3 bg-blue-950/40 border border-blue-800/50 rounded text-blue-300 text-xs mb-2">
                      Per 10 CFR 50.82(a)(9)(ii)(I), the LTP must be available for public inspection at the local public document room and at NRC's Public Document Room. NRC must hold a public meeting if requested within 60 days of LTP notice.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Public Notice Date *</Label><Input type="date" value={d.publicNoticeDate} onChange={set("publicNoticeDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Comment Period (days)</Label><Input value={d.commentPeriodDays} onChange={set("commentPeriodDays")} placeholder="30" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>NRC Public Meeting Date (if scheduled)</Label><Input type="date" value={d.nrcMeetingDate} onChange={set("nrcMeetingDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Public Availability Location</Label><Input value={d.publicAvailableLocation} onChange={set("publicAvailableLocation")} placeholder="Town Library, 123 Main St, Springfield; NRC ADAMS Accession No. ML..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Comments Summary *</Label><Textarea value={d.commentsSummary} onChange={set("commentsSummary")} rows={3} placeholder="Summary of public comments received and licensee responses. If no comments received, state: No public comments were received during the 30-day public comment period..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}
              </CardContent>
            )}
          </Card>
        );
      })}

      {/* Certification Block */}
      <Card className="border-slate-700 bg-slate-900/60 print:border print:border-black">
        <CardContent className="p-4 space-y-3">
          <h3 className="font-semibold text-white">Certification</h3>
          <p className="text-sm text-slate-400">
            I certify that the information provided in this License Termination Plan is accurate and complete to the best of my knowledge and belief. This plan has been prepared in accordance with 10 CFR 50.82(a)(9) and NUREG-1757, Vol. 2, Rev. 1.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div>
              <p className="text-xs text-slate-500 mb-1">Responsible Officer / Authorized Signatory</p>
              <div className="border-b border-slate-600 h-8 mt-4 print:border-black" />
              <p className="text-xs text-slate-500 mt-1">Signature / Date</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Radiation Protection Manager</p>
              <div className="border-b border-slate-600 h-8 mt-4 print:border-black" />
              <p className="text-xs text-slate-500 mt-1">Signature / Date</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
