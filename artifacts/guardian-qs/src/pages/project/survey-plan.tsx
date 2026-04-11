/**
 * MARSSIM Survey Plan & DQO Summary
 *
 * Pre-survey documentation required before every Final Status Survey campaign.
 * Documents the 7-step Data Quality Objectives (DQO) process per:
 *   - MARSSIM (NUREG-1575) Section 3 — DQO Process
 *   - EPA QA/G-4 — Guidance on the Data Quality Objectives Process
 *   - NUREG-1757 Vol. 2 Rev. 1 — Consolidated Decommissioning Guidance
 *
 * NRC requires a Survey Plan before any FSS campaign begins.
 */

import { useState } from "react";
import { useParams } from "wouter";
import { HubAutoFill } from "@/components/HubAutoFill";
import {
  FileText, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Grid3x3, FlaskConical, Target, BookOpen, BarChart3, Layers, Info, Plus, Trash2,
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

interface SurveyUnit {
  id: string; unitName: string; location: string; media: string;
  classification: string; areaFt2: string; scanCoverage: string;
  staticMeasurements: string; instrument: string; dcglEW: string;
  dcglUnits: string; alpha: string; beta: string; lbgr: string; n: string;
}

interface SurveyPlanState {
  // Admin
  facilityName: string; projectNumber: string; preparedBy: string;
  reviewedBy: string; approvedBy: string; planDate: string; revision: string;
  surveyPhase: string;
  // Step 1 — State Problem
  problemStatement: string; regulatoryRequirement: string; decisionError: string;
  // Step 2 — Identify Decision
  primaryDecision: string; actionLevel: string; decisionBasis: string;
  // Step 3 — Inputs to Decision
  existingData: string; dataGaps: string; contaminantsOfConcern: string;
  backgroundAreas: string; backgroundConc: string; backgroundMethod: string;
  // Step 4 — Study Boundaries
  spatialBoundaries: string; temporalBoundaries: string;
  practicalConstraints: string; mediasCovered: string;
  // Step 5 — Decision Rules
  decisionRule: string; dcglEW: string; dcglEWUnits: string;
  hotspotCriteria: string; sumOfFractionsApplicable: string;
  // Step 6 — Decision Error Tolerance
  falseRejectRate: string; falseAcceptRate: string; lbgrPct: string;
  consequencesFalseReject: string; consequencesFalseAccept: string;
  // Step 7 — Optimize Design
  surveyDesignMethod: string; gridSpacing: string; scanSpeed: string;
  minimumSampleSize: string; qcFraction: string; labTAT: string;
  dataManagementPlan: string;
  // Survey Units
  surveyUnits: SurveyUnit[];
}

const newUnit = (): SurveyUnit => ({
  id: crypto.randomUUID(), unitName: "", location: "", media: "concrete",
  classification: "1", areaFt2: "", scanCoverage: "100",
  staticMeasurements: "", instrument: "", dcglEW: "", dcglUnits: "dpm/100cm²",
  alpha: "0.05", beta: "0.05", lbgr: "50", n: "",
});

const defaultState: SurveyPlanState = {
  facilityName: "", projectNumber: "", preparedBy: "", reviewedBy: "",
  approvedBy: "", planDate: "", revision: "0", surveyPhase: "final-status",
  problemStatement: "", regulatoryRequirement: "", decisionError: "",
  primaryDecision: "", actionLevel: "", decisionBasis: "",
  existingData: "", dataGaps: "", contaminantsOfConcern: "", backgroundAreas: "",
  backgroundConc: "", backgroundMethod: "",
  spatialBoundaries: "", temporalBoundaries: "", practicalConstraints: "", mediasCovered: "",
  decisionRule: "", dcglEW: "", dcglEWUnits: "pCi/g", hotspotCriteria: "",
  sumOfFractionsApplicable: "no",
  falseRejectRate: "0.05", falseAcceptRate: "0.05", lbgrPct: "50",
  consequencesFalseReject: "", consequencesFalseAccept: "",
  surveyDesignMethod: "systematic-random", gridSpacing: "", scanSpeed: "",
  minimumSampleSize: "", qcFraction: "10", labTAT: "", dataManagementPlan: "",
  surveyUnits: [],
};

const STEPS = [
  { id: "admin",    icon: FileText,    label: "Administrative Information",         reg: "NUREG-1575 §6" },
  { id: "step1",    icon: BookOpen,    label: "Step 1 — State the Problem",         reg: "EPA QA/G-4 §2.1" },
  { id: "step2",    icon: Target,      label: "Step 2 — Identify the Decision",     reg: "EPA QA/G-4 §2.2" },
  { id: "step3",    icon: FlaskConical,label: "Step 3 — Inputs to Decision",        reg: "EPA QA/G-4 §2.3" },
  { id: "step4",    icon: Layers,      label: "Step 4 — Study Boundaries",          reg: "EPA QA/G-4 §2.4" },
  { id: "step5",    icon: BarChart3,   label: "Step 5 — Decision Rules (DCGLs)",    reg: "MARSSIM §5.5" },
  { id: "step6",    icon: Target,      label: "Step 6 — Error Tolerance (α, β)",   reg: "MARSSIM §5.5.1" },
  { id: "step7",    icon: Grid3x3,     label: "Step 7 — Optimize Survey Design",   reg: "MARSSIM §6" },
  { id: "units",    icon: Grid3x3,     label: "Survey Unit Register",               reg: "MARSSIM §5.4" },
];

function isComplete(val: string) { return val.trim().length > 0; }

function stepComplete(id: string, d: SurveyPlanState): boolean {
  switch (id) {
    case "admin": return [d.facilityName, d.preparedBy, d.planDate, d.surveyPhase].every(isComplete);
    case "step1": return [d.problemStatement, d.regulatoryRequirement].every(isComplete);
    case "step2": return [d.primaryDecision, d.actionLevel].every(isComplete);
    case "step3": return [d.contaminantsOfConcern, d.backgroundAreas, d.backgroundConc].every(isComplete);
    case "step4": return [d.spatialBoundaries, d.mediasCovered].every(isComplete);
    case "step5": return [d.dcglEW, d.decisionRule].every(isComplete);
    case "step6": return [d.falseRejectRate, d.falseAcceptRate, d.lbgrPct].every(isComplete);
    case "step7": return [d.surveyDesignMethod, d.gridSpacing, d.minimumSampleSize].every(isComplete);
    case "units": return d.surveyUnits.length > 0;
    default: return false;
  }
}

export default function SurveyPlan() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<SurveyPlanState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof SurveyPlanState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(prev => ({ ...prev, [k]: e.target.value }));
  const setVal = (k: keyof SurveyPlanState, v: string) => setD(prev => ({ ...prev, [k]: v }));
  const toggle = (id: string) => setOpen(prev => ({ ...prev, [id]: !prev[id] }));

  const addUnit = () => setD(prev => ({ ...prev, surveyUnits: [...prev.surveyUnits, newUnit()] }));
  const removeUnit = (uid: string) => setD(prev => ({ ...prev, surveyUnits: prev.surveyUnits.filter(u => u.id !== uid) }));
  const setUnit = (uid: string, k: keyof SurveyUnit, v: string) =>
    setD(prev => ({ ...prev, surveyUnits: prev.surveyUnits.map(u => u.id === uid ? { ...u, [k]: v } : u) }));

  const [hubApplied, setHubApplied] = useState(0);
  const applyHub = (hub: import("@/hooks/useProjectHub").ProjectHub) => {
    const firstDcgl = Object.values(hub.dcglValues)[0];
    const firstDcglNuclide = Object.keys(hub.dcglValues)[0];
    setD(p => ({
      ...p,
      facilityName:          hub.facilityName          || p.facilityName,
      preparedBy:            hub.rpsName               || p.preparedBy,
      contaminantsOfConcern: hub.isotopes.length > 0 ? hub.isotopes.join(", ") : p.contaminantsOfConcern,
      dcglEW:                firstDcgl != null ? String(firstDcgl) : p.dcglEW,
      dcglEWUnits:           hub.dcglUnits             || p.dcglEWUnits,
    }));
    setHubApplied(p => p + 1);
  };

  const completedCount = STEPS.filter(s => stepComplete(s.id, d)).length;
  const pct = Math.round((completedCount / STEPS.length) * 100);

  // Grid spacing calculation helper
  const gridSpacingCalc = (area: number, n: number) => area > 0 && n > 0
    ? Math.sqrt(area / n).toFixed(1) : "";

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">MARSSIM SURVEY PLAN & DATA QUALITY OBJECTIVES SUMMARY</h1>
        <p className="text-sm">NUREG-1575 §3 · EPA QA/G-4 | Project: {d.projectNumber} — {d.facilityName}</p>
        <p className="text-sm">Phase: {d.surveyPhase} | Prepared: {d.preparedBy} | Date: {d.planDate} | Rev {d.revision}</p>
        <hr className="my-3" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Grid3x3 className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Survey Plan & DQO Summary</h1>
            </div>
            <p className="text-slate-400 text-sm">MARSSIM NUREG-1575 §3 · EPA QA/G-4 · 7-Step DQO Process</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">MARSSIM</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1575</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">EPA QA/G-4</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <Card className="mt-4 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Survey Plan Completeness</span>
              <span className="text-sm font-bold text-orange-400">{completedCount} / {STEPS.length} sections</span>
            </div>
            <Progress value={pct} className="h-2" />
          </CardContent>
        </Card>

        <Card className="mt-3 bg-blue-950/40 border-blue-800/50">
          <CardContent className="p-3 flex gap-2 text-blue-300 text-xs">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>This Survey Plan must be approved before Final Status Survey activities begin. It documents the DQO process per MARSSIM §3 and establishes the statistical basis for demonstrating compliance with DCGLs.</span>
          </CardContent>
        </Card>
      </div>

      <HubAutoFill
        onApply={applyHub}
        fields={["Facility Name", "Prepared By (RPS)", "Contaminants of Concern", "DCGL Value"]}
        projectId={projectId ? Number(projectId) : null}
        appliedCount={hubApplied}
      />

      {STEPS.map(sec => {
        const done = stepComplete(sec.id, d);
        const isOpen = open[sec.id];
        return (
          <Card key={sec.id} className={`border ${done ? "border-green-700/60" : "border-slate-700"} bg-slate-900/60`}>
            <CardHeader className="p-4 cursor-pointer flex flex-row items-center justify-between" onClick={() => toggle(sec.id)}>
              <div className="flex items-center gap-3">
                <sec.icon className={`h-5 w-5 ${done ? "text-green-400" : "text-orange-400"}`} />
                <div>
                  <p className="font-semibold text-white text-sm">{sec.label}</p>
                  <p className="text-xs text-slate-500">{sec.reg}</p>
                </div>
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
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Project Number</Label><Input value={d.projectNumber} onChange={set("projectNumber")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Survey Phase *</Label>
                        <Select value={d.surveyPhase} onValueChange={v => setVal("surveyPhase", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="scoping">Scoping Survey</SelectItem>
                            <SelectItem value="characterization">Characterization Survey</SelectItem>
                            <SelectItem value="remediation-support">Remediation Support Survey</SelectItem>
                            <SelectItem value="final-status">Final Status Survey (FSS)</SelectItem>
                            <SelectItem value="confirmatory">Confirmatory Survey</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Plan Date *</Label><Input type="date" value={d.planDate} onChange={set("planDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Revision</Label><Input value={d.revision} onChange={set("revision")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1 w-32" /></div>
                  </>
                )}

                {sec.id === "step1" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Problem Statement *</Label><AIAssistButton documentType="survey-plan" sectionId="problemStatement" fieldLabel="Problem Statement" currentContent={d.problemStatement} onApply={v => setVal("problemStatement", v)} /></div>
                      <Textarea value={d.problemStatement} onChange={set("problemStatement")} rows={4} placeholder="State the problem clearly: the licensee must demonstrate that residual radioactivity in survey units does not exceed DCGLs derived for the applicable dose standard (25 mrem/yr per 10 CFR 20.1402) prior to license termination. The survey program must provide sufficient data to support this decision with acceptable data quality..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Regulatory Requirement *</Label><Input value={d.regulatoryRequirement} onChange={set("regulatoryRequirement")} placeholder="10 CFR 20.1402 — Radiological Criteria for Unrestricted Use" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Consequences of Incorrect Decision</Label><Textarea value={d.decisionError} onChange={set("decisionError")} rows={2} placeholder="If a survey unit exceeding the DCGL is incorrectly released, the public could receive a dose above the 25 mrem/yr limit. If a compliant unit is rejected, unnecessary remediation costs are incurred..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "step2" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Primary Decision Statement *</Label><AIAssistButton documentType="survey-plan" sectionId="primaryDecision" fieldLabel="Primary Decision Statement" currentContent={d.primaryDecision} onApply={v => setVal("primaryDecision", v)} /></div>
                      <Textarea value={d.primaryDecision} onChange={set("primaryDecision")} rows={3} placeholder="For each survey unit, determine whether the average concentration of residual radioactivity exceeds the derived concentration guideline level (DCGL_EW), using the Wilcoxon Rank Sum test (Class 1) or Sign test (Class 2/3) at the specified false rejection/acceptance rates..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Action Level *</Label><Input value={d.actionLevel} onChange={set("actionLevel")} placeholder="DCGL_EW = X pCi/g (or dpm/100cm²)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Basis for Action Level</Label><Input value={d.decisionBasis} onChange={set("decisionBasis")} placeholder="RESRAD-ONSITE v7.2 dose modeling; 25 mrem/yr limit per 10 CFR 20.1402; resident farmer scenario" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "step3" && (
                  <>
                    <div><Label>Existing Data Summary</Label><Textarea value={d.existingData} onChange={set("existingData")} rows={2} placeholder="Available data: scoping/characterization survey results (date), isotopic ratios from spectrometry, historical operational records, previous remediation verification data..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Contaminants of Concern *</Label><Input value={d.contaminantsOfConcern} onChange={set("contaminantsOfConcern")} placeholder="Co-60, Cs-137 (primary), Sr-90, H-3 (secondary)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Background Reference Areas *</Label><Input value={d.backgroundAreas} onChange={set("backgroundAreas")} placeholder="3 reference survey units in unimpacted areas of site perimeter; 40 background measurements collected" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Background Concentration (mean) *</Label><Input value={d.backgroundConc} onChange={set("backgroundConc")} placeholder="0.42 pCi/g Cs-137" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Background Determination Method</Label><Input value={d.backgroundMethod} onChange={set("backgroundMethod")} placeholder="In-situ gamma spec; supplemented by sample collection per MARSSIM Table 4.2" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Data Gaps</Label><Input value={d.dataGaps} onChange={set("dataGaps")} placeholder="Groundwater characterization pending; subsurface soil below 1 m not yet fully characterized" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "step4" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Spatial Boundaries *</Label><AIAssistButton documentType="survey-plan" sectionId="spatialBoundaries" fieldLabel="Spatial Boundaries" currentContent={d.spatialBoundaries} onApply={v => setVal("spatialBoundaries", v)} /></div>
                      <Textarea value={d.spatialBoundaries} onChange={set("spatialBoundaries")} rows={3} placeholder="The spatial domain includes all structures, land, and subsurface soil within the exclusion area boundary. Survey units are bounded by natural or man-made features. Unit boundaries defined in Survey Unit Register (Section 9)..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Temporal Boundaries</Label><Input value={d.temporalBoundaries} onChange={set("temporalBoundaries")} placeholder="FSS to be conducted after remediation completion is confirmed; survey data representative of post-remediation conditions" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Media Covered *</Label><Input value={d.mediasCovered} onChange={set("mediasCovered")} placeholder="Concrete and structural surfaces, soil (0–15 cm, 15–30 cm), groundwater (monitoring wells MW-1 through MW-8)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Practical Constraints</Label><Textarea value={d.practicalConstraints} onChange={set("practicalConstraints")} rows={2} placeholder="Access restrictions to active utility corridors, asbestos-containing materials in turbine building ceiling panels, weather constraints for outdoor soil surveys..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "step5" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Decision Rule Statement *</Label><AIAssistButton documentType="survey-plan" sectionId="decisionRule" fieldLabel="Decision Rule Statement" currentContent={d.decisionRule} onApply={v => setVal("decisionRule", v)} /></div>
                      <Textarea value={d.decisionRule} onChange={set("decisionRule")} rows={3} placeholder="If the WRS test statistic Wα exceeds the critical value at α = 0.05 for a survey unit, the survey unit fails and requires additional investigation or remediation. If Wα ≤ critical value, the survey unit is released. The elevated area (hot spot) criterion is applied separately per MARSSIM §5.5.2..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>DCGL_EW *</Label><Input value={d.dcglEW} onChange={set("dcglEW")} placeholder="1.26" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Units</Label>
                        <Select value={d.dcglEWUnits} onValueChange={v => setVal("dcglEWUnits", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["pCi/g","dpm/100cm²","Bq/kg","µR/hr","mR/hr"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Sum-of-Fractions Applicable?</Label>
                        <Select value={d.sumOfFractionsApplicable} onValueChange={v => setVal("sumOfFractionsApplicable", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="no">No — single nuclide</SelectItem>
                            <SelectItem value="yes">Yes — multiple nuclides (SOF)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>Elevated Area (Hot Spot) Criteria</Label><Input value={d.hotspotCriteria} onChange={set("hotspotCriteria")} placeholder="DCGL_EMDC = DCGL_EW × EMF; EMF from MARSSIM Table 5.3 based on survey unit area" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "step6" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>False Rejection Rate α *</Label><Input value={d.falseRejectRate} onChange={set("falseRejectRate")} placeholder="0.05" className="bg-slate-800 border-slate-600 mt-1" /><p className="text-xs text-slate-500 mt-1">Probability of rejecting a compliant unit</p></div>
                      <div><Label>False Acceptance Rate β *</Label><Input value={d.falseAcceptRate} onChange={set("falseAcceptRate")} placeholder="0.05" className="bg-slate-800 border-slate-600 mt-1" /><p className="text-xs text-slate-500 mt-1">Probability of accepting a non-compliant unit</p></div>
                      <div><Label>LBGR (% of DCGL_EW) *</Label><Input value={d.lbgrPct} onChange={set("lbgrPct")} placeholder="50" className="bg-slate-800 border-slate-600 mt-1" /><p className="text-xs text-slate-500 mt-1">Lower Bound of Gray Region</p></div>
                    </div>
                    <div><Label>Consequences of False Rejection (Type I Error)</Label><Textarea value={d.consequencesFalseReject} onChange={set("consequencesFalseReject")} rows={2} placeholder="Survey unit declared non-compliant when actually compliant. Consequence: unnecessary remediation cost, additional worker dose, project delay..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Consequences of False Acceptance (Type II Error)</Label><Textarea value={d.consequencesFalseAccept} onChange={set("consequencesFalseAccept")} rows={2} placeholder="Survey unit released when actually non-compliant. Consequence: residual contamination remains on site; potential dose to future occupants above 25 mrem/yr limit..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="p-3 bg-slate-800 rounded text-sm text-slate-300">
                      <strong className="text-orange-400">MARSSIM Standard DQO:</strong> α = β = 0.05 with LBGR = 50% of DCGL_EW is the standard performance objective for Class 1 units per NUREG-1575 §5.5.1. Class 2 and Class 3 use the Sign test with the same α.
                    </div>
                  </>
                )}

                {sec.id === "step7" && (
                  <>
                    <div><Label>Survey Design Method *</Label>
                      <Select value={d.surveyDesignMethod} onValueChange={v => setVal("surveyDesignMethod", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="systematic-random">Systematic Random Start Grid (MARSSIM §6.6.2)</SelectItem>
                          <SelectItem value="simple-random">Simple Random Sampling</SelectItem>
                          <SelectItem value="stratified">Stratified Random Sampling</SelectItem>
                          <SelectItem value="judgmental">Judgmental Sampling (non-statistical)</SelectItem>
                          <SelectItem value="adaptive">Adaptive Cluster Sampling</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Grid Spacing (ft) *</Label><Input value={d.gridSpacing} onChange={set("gridSpacing")} placeholder="e.g., 7.4 for 1000 ft² / 18 measurements" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Minimum Sample Size (n) per Unit *</Label><Input value={d.minimumSampleSize} onChange={set("minimumSampleSize")} placeholder="18 (Class 1), 5 (Class 2)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>QC Measurement Fraction (%)</Label><Input value={d.qcFraction} onChange={set("qcFraction")} placeholder="10" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Scan Speed (m/s or ft/min)</Label><Input value={d.scanSpeed} onChange={set("scanSpeed")} placeholder="0.5 m/s; scan width 25 cm" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Lab Turnaround Time (days)</Label><Input value={d.labTAT} onChange={set("labTAT")} placeholder="14 business days" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Data Management Plan</Label><Textarea value={d.dataManagementPlan} onChange={set("dataManagementPlan")} rows={2} placeholder="Survey data entered into GQS field app in real-time; GPS coordinates logged; all measurements traceable to calibrated instrument serial number; data transferred to project database within 24 hours..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "units" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Define each survey unit with its classification, area, and statistical design parameters per MARSSIM §5.4</p>
                      <Button onClick={addUnit} size="sm" className="bg-orange-600 hover:bg-orange-700">
                        <Plus className="h-4 w-4 mr-1" /> Add Survey Unit
                      </Button>
                    </div>
                    {d.surveyUnits.length === 0 && (
                      <div className="text-center py-8 text-slate-500 border border-dashed border-slate-700 rounded-lg">
                        No survey units added yet — click "Add Survey Unit" to begin
                      </div>
                    )}
                    {d.surveyUnits.map((u, idx) => (
                      <Card key={u.id} className="border-slate-700 bg-slate-800/50">
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-orange-400">Survey Unit #{idx + 1}</span>
                            <Button onClick={() => removeUnit(u.id)} size="sm" variant="ghost" className="text-red-400 hover:text-red-300">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div><Label className="text-xs">Unit Name / ID</Label><Input value={u.unitName} onChange={e => setUnit(u.id, "unitName", e.target.value)} placeholder="SU-001" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Location</Label><Input value={u.location} onChange={e => setUnit(u.id, "location", e.target.value)} placeholder="Reactor Building, Elev. 0 ft" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Media</Label>
                              <Select value={u.media} onValueChange={v => setUnit(u.id, "media", v)}>
                                <SelectTrigger className="bg-slate-700 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>{["concrete","soil","metal surface","painted surface","soil (subsurface)","groundwater","sediment"].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                            <div><Label className="text-xs">Class</Label>
                              <Select value={u.classification} onValueChange={v => setUnit(u.id, "classification", v)}>
                                <SelectTrigger className="bg-slate-700 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="1">Class 1</SelectItem><SelectItem value="2">Class 2</SelectItem><SelectItem value="3">Class 3</SelectItem></SelectContent>
                              </Select>
                            </div>
                            <div><Label className="text-xs">Area (ft²)</Label><Input value={u.areaFt2} onChange={e => setUnit(u.id, "areaFt2", e.target.value)} placeholder="1000" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Scan Coverage (%)</Label><Input value={u.scanCoverage} onChange={e => setUnit(u.id, "scanCoverage", e.target.value)} placeholder="100" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Static Measurements (n)</Label><Input value={u.staticMeasurements} onChange={e => setUnit(u.id, "staticMeasurements", e.target.value)} placeholder="18" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Grid Spacing (ft)</Label>
                              <Input value={gridSpacingCalc(parseFloat(u.areaFt2), parseFloat(u.staticMeasurements))} readOnly placeholder="auto" className="bg-slate-700/50 border-slate-600 mt-1 text-sm text-slate-400" />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div><Label className="text-xs">DCGL_EW</Label><Input value={u.dcglEW} onChange={e => setUnit(u.id, "dcglEW", e.target.value)} placeholder="1.26" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Units</Label>
                              <Select value={u.dcglUnits} onValueChange={v => setUnit(u.id, "dcglUnits", v)}>
                                <SelectTrigger className="bg-slate-700 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>{["dpm/100cm²","pCi/g","µR/hr","Bq/kg"].map(u2 => <SelectItem key={u2} value={u2}>{u2}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                            <div><Label className="text-xs">α (false reject)</Label><Input value={u.alpha} onChange={e => setUnit(u.id, "alpha", e.target.value)} placeholder="0.05" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">β (false accept)</Label><Input value={u.beta} onChange={e => setUnit(u.id, "beta", e.target.value)} placeholder="0.05" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                          </div>
                          <div><Label className="text-xs">Primary Instrument</Label><Input value={u.instrument} onChange={e => setUnit(u.id, "instrument", e.target.value)} placeholder="Ludlum 2241-3 w/43-5 GM detector" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                        </CardContent>
                      </Card>
                    ))}
                    {d.surveyUnits.length > 0 && (
                      <div className="p-3 bg-slate-800 rounded text-xs text-slate-400 grid grid-cols-3 gap-4">
                        <div><span className="text-slate-500">Total Units:</span> <strong className="text-white">{d.surveyUnits.length}</strong></div>
                        <div><span className="text-slate-500">Total Area:</span> <strong className="text-white">{d.surveyUnits.reduce((s, u) => s + (parseFloat(u.areaFt2) || 0), 0).toLocaleString()} ft²</strong></div>
                        <div><span className="text-slate-500">Total Measurements:</span> <strong className="text-white">{d.surveyUnits.reduce((s, u) => s + (parseInt(u.staticMeasurements) || 0), 0)}</strong></div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            )}
          </Card>
        );
      })}

      {/* Approval Block */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <h3 className="font-semibold text-white mb-3">Plan Approval Signatures</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["Prepared By / HP Lead", "Reviewed By / QA", "Approved By / RP Manager"].map(role => (
              <div key={role}>
                <p className="text-xs text-slate-500 mb-1">{role}</p>
                <div className="border-b border-slate-600 h-8 mt-4" />
                <p className="text-xs text-slate-500 mt-1">Signature / Date</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
