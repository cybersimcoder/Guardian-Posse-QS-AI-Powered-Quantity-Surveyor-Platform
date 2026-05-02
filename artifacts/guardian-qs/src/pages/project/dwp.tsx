/**
 * Decommissioning Work Plan (DWP)
 *
 * Activity-level work control document required for each significant D&D task.
 * Required by licensee QA programs and referenced in NRC inspection procedures:
 *   - 10 CFR 50, Appendix B — QA Criteria for D&D activities
 *   - NUREG-1757 Vol. 2 Rev. 1 §5 — Remediation
 *   - NRC Inspection Procedure 71124.06 — Radiation Protection
 *   - Facility Technical Specifications / License Conditions
 *
 * Covers: scope, prerequisites, sequence of operations, radiation controls,
 * contamination criteria, waste streams, hold points, ALARA review,
 * and completion/acceptance criteria.
 */

import { useState } from "react";
import { useParams } from "wouter";
import { AIAssistButton } from "@/components/AIAssistButton";
import { RegContextPanel } from "@/components/RegContextPanel";
import {
  HardHat, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Shield, Trash2, ClipboardList, Activity, AlertTriangle, Layers, Info, Plus,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";

interface WasteStream {
  id: string; description: string; volume: string; units: string;
  classification: string; container: string; disposalPath: string;
}

interface HoldPoint {
  id: string; step: string; requirement: string; authorizedBy: string; completed: boolean;
}

interface DWPState {
  // Admin
  dwpNumber: string; revision: string; facilityName: string; projectId: string;
  activityTitle: string; activityType: string; preparedBy: string; preparedDate: string;
  reviewedBy: string; approvedBy: string; approvedDate: string;
  // Scope
  activityDescription: string; affectedSystems: string; affectedBuildings: string;
  worksiteLocation: string; estimatedDuration: string; workCrewSize: string;
  // Radiological Conditions
  currentDoseRate: string; contamSurfaces: string; airborneHazard: string;
  radionuclides: string; maxExpectedDose: string; collectiveDoseGoal: string;
  // Prerequisites
  rwpNumbers: string; safetyTraining: string; toolsEquipment: string;
  ppe: string; engineeringControls: string; utilityIsolations: string;
  preJobBriefRequired: boolean;
  // Sequence of Operations
  operationsSequence: string;
  // Radiation Controls
  continuousRPT: boolean; periodicAirSampling: boolean; contamBarrierRequired: boolean;
  negativeAirRequired: boolean; smearSurveyFrequency: string; dosimeterType: string;
  doseRateLimit: string; reworkCriteria: string;
  // Contamination / Release Criteria
  releaseCriteriaMethod: string; frisLimit: string; labAnalysisRequired: boolean;
  surfaceContamLimit: string; volumetricLimit: string;
  // Waste Streams
  wasteStreams: WasteStream[];
  // Hold Points
  holdPoints: HoldPoint[];
  // ALARA
  alaraReview: string; alaraAlternativesConsidered: string;
  estimatedWorkDose: string; alaraObjective: string;
  // Completion Criteria
  completionCriteria: string; postActivitySurvey: string; documentationRequired: string;
}

const newWaste = (): WasteStream => ({
  id: crypto.randomUUID(), description: "", volume: "", units: "ft³",
  classification: "Class A", container: "Drum 55-gal", disposalPath: "",
});

const newHold = (): HoldPoint => ({
  id: crypto.randomUUID(), step: "", requirement: "", authorizedBy: "RP Supervisor", completed: false,
});

const defaultState: DWPState = {
  dwpNumber: "", revision: "0", facilityName: "", projectId: "",
  activityTitle: "", activityType: "decontamination", preparedBy: "",
  preparedDate: "", reviewedBy: "", approvedBy: "", approvedDate: "",
  activityDescription: "", affectedSystems: "", affectedBuildings: "",
  worksiteLocation: "", estimatedDuration: "", workCrewSize: "",
  currentDoseRate: "", contamSurfaces: "", airborneHazard: "low",
  radionuclides: "", maxExpectedDose: "", collectiveDoseGoal: "",
  rwpNumbers: "", safetyTraining: "", toolsEquipment: "", ppe: "",
  engineeringControls: "", utilityIsolations: "", preJobBriefRequired: true,
  operationsSequence: "",
  continuousRPT: false, periodicAirSampling: false, contamBarrierRequired: false,
  negativeAirRequired: false, smearSurveyFrequency: "", dosimeterType: "",
  doseRateLimit: "", reworkCriteria: "",
  releaseCriteriaMethod: "frism", frisLimit: "5000 dpm/100cm²",
  labAnalysisRequired: false, surfaceContamLimit: "", volumetricLimit: "",
  wasteStreams: [],
  holdPoints: [],
  alaraReview: "", alaraAlternativesConsidered: "", estimatedWorkDose: "", alaraObjective: "",
  completionCriteria: "", postActivitySurvey: "", documentationRequired: "",
};

const SECTIONS = [
  { id: "admin",      icon: ClipboardList, label: "Administrative & Identification",      reg: "10 CFR 50 App. B" },
  { id: "scope",      icon: HardHat,       label: "Scope & Work Description",             reg: "NUREG-1757 Vol. 2 §5" },
  { id: "rad",        icon: Activity,      label: "Radiological Conditions",               reg: "10 CFR 20.1201" },
  { id: "prereq",     icon: CheckCircle2,  label: "Prerequisites & Job Setup",             reg: "10 CFR 20.1101 ALARA" },
  { id: "sequence",   icon: Layers,        label: "Sequence of Operations",                reg: "NRC IP 71124.06" },
  { id: "radctrl",    icon: Shield,        label: "Radiation Controls",                    reg: "10 CFR 20.1501" },
  { id: "release",    icon: CheckCircle2,  label: "Contamination & Release Criteria",      reg: "NUREG-1575 / DCGL" },
  { id: "waste",      icon: Trash2,        label: "Waste Streams",                         reg: "10 CFR 61" },
  { id: "holds",      icon: AlertTriangle, label: "Hold Points / QA Steps",                reg: "10 CFR 50 App. B §XV" },
  { id: "alara",      icon: Activity,      label: "ALARA Review",                          reg: "10 CFR 20.1101" },
  { id: "completion", icon: CheckCircle2,  label: "Completion & Acceptance Criteria",      reg: "NUREG-1757" },
];

function isComplete(val: string) { return val.trim().length > 0; }

function secComplete(id: string, d: DWPState): boolean {
  switch (id) {
    case "admin":      return [d.dwpNumber, d.activityTitle, d.preparedBy, d.preparedDate].every(isComplete);
    case "scope":      return [d.activityDescription, d.worksiteLocation, d.estimatedDuration].every(isComplete);
    case "rad":        return [d.currentDoseRate, d.radionuclides, d.maxExpectedDose].every(isComplete);
    case "prereq":     return [d.rwpNumbers, d.ppe, d.engineeringControls].every(isComplete);
    case "sequence":   return isComplete(d.operationsSequence);
    case "radctrl":    return [d.smearSurveyFrequency, d.dosimeterType, d.doseRateLimit].every(isComplete);
    case "release":    return [d.releaseCriteriaMethod, d.frisLimit].every(isComplete);
    case "waste":      return d.wasteStreams.length > 0;
    case "holds":      return d.holdPoints.length > 0;
    case "alara":      return [d.alaraReview, d.estimatedWorkDose, d.alaraObjective].every(isComplete);
    case "completion": return [d.completionCriteria, d.postActivitySurvey].every(isComplete);
    default:           return false;
  }
}

export default function DWPPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<DWPState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof DWPState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(prev => ({ ...prev, [k]: e.target.value }));
  const setVal = (k: keyof DWPState, v: string | boolean) => setD(prev => ({ ...prev, [k]: v }));
  const toggle = (id: string) => setOpen(prev => ({ ...prev, [id]: !prev[id] }));

  const addWaste = () => setD(prev => ({ ...prev, wasteStreams: [...prev.wasteStreams, newWaste()] }));
  const removeWaste = (id: string) => setD(prev => ({ ...prev, wasteStreams: prev.wasteStreams.filter(w => w.id !== id) }));
  const setWaste = (id: string, k: keyof WasteStream, v: string) =>
    setD(prev => ({ ...prev, wasteStreams: prev.wasteStreams.map(w => w.id === id ? { ...w, [k]: v } : w) }));

  const addHold = () => setD(prev => ({ ...prev, holdPoints: [...prev.holdPoints, newHold()] }));
  const removeHold = (id: string) => setD(prev => ({ ...prev, holdPoints: prev.holdPoints.filter(h => h.id !== id) }));
  const setHold = (id: string, k: keyof HoldPoint, v: string | boolean) =>
    setD(prev => ({ ...prev, holdPoints: prev.holdPoints.map(h => h.id === id ? { ...h, [k]: v } : h) }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">DECOMMISSIONING WORK PLAN</h1>
        <p className="text-sm">DWP No. {d.dwpNumber} Rev. {d.revision} | {d.activityTitle}</p>
        <p className="text-sm">Facility: {d.facilityName} | Approved: {d.approvedDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <HardHat className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Decommissioning Work Plan</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 50 App. B · NUREG-1757 Vol. 2 §5 · NRC IP 71124.06</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50 App. B</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">ALARA</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">QA Hold Points</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>
        <Card className="mt-4 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">DWP Completeness</span>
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
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>DWP Number *</Label><Input value={d.dwpNumber} onChange={set("dwpNumber")} placeholder="DWP-2026-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Revision</Label><Input value={d.revision} onChange={set("revision")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Activity Type</Label>
                        <Select value={d.activityType} onValueChange={v => setVal("activityType", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["decontamination","structural demolition","system removal","hot spot remediation","soil excavation","waste packaging","free-release verification","equipment segmentation"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>Activity Title *</Label><Input value={d.activityTitle} onChange={set("activityTitle")} placeholder="Reactor Building Floor Concrete Scarification and Decontamination" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Facility Name</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Prepared Date *</Label><Input type="date" value={d.preparedDate} onChange={set("preparedDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved Date</Label><Input type="date" value={d.approvedDate} onChange={set("approvedDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "scope" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Activity Description *</Label><AIAssistButton documentType="dwp" sectionId="activityDescription" fieldLabel="Activity Description" currentContent={d.activityDescription} onApply={v => setVal("activityDescription", v)} projectId={projectId ? Number(projectId) : undefined} /></div>
                      <Textarea value={d.activityDescription} onChange={set("activityDescription")} rows={4} placeholder="Describe the D&D activity in detail: what is being done, why, and the expected outcome. Include the extent of the work, the radiological driving hazard, and how this activity contributes to meeting the DCGL..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Affected Systems/Components</Label><Input value={d.affectedSystems} onChange={set("affectedSystems")} placeholder="RHR piping, building floor slab (reactor building Elev. 0 ft, rooms 101–108)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Location *</Label><Input value={d.worksiteLocation} onChange={set("worksiteLocation")} placeholder="Reactor Building, Elev. 0 ft, accessible areas (no confined space entry required)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Estimated Duration *</Label><Input value={d.estimatedDuration} onChange={set("estimatedDuration")} placeholder="3 weeks (15 working days)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Work Crew Size</Label><Input value={d.workCrewSize} onChange={set("workCrewSize")} placeholder="6 workers + 2 HP technicians" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "rad" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Current Dose Rates (area) *</Label><Input value={d.currentDoseRate} onChange={set("currentDoseRate")} placeholder="5–25 mR/hr at contact; 2 mR/hr at 30 cm" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Airborne Hazard Assessment</Label>
                        <Select value={d.airborneHazard} onValueChange={v => setVal("airborneHazard", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="low">Low — below DAC; no respiratory protection required</SelectItem>
                            <SelectItem value="medium">Medium — up to 0.1 DAC; consider half-face respirator</SelectItem>
                            <SelectItem value="high">High — PAPR required; continuous air monitoring</SelectItem>
                            <SelectItem value="unknown">Unknown — air sampling required before entry</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>Contaminated Surfaces</Label><Input value={d.contamSurfaces} onChange={set("contamSurfaces")} placeholder="Fixed contamination on concrete floor; max 45,000 dpm/100cm² (Cs-137 + Co-60)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Radionuclides of Concern *</Label><Input value={d.radionuclides} onChange={set("radionuclides")} placeholder="Cs-137 (primary), Co-60, Sr-90 (trace)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Max Expected Individual Dose *</Label><Input value={d.maxExpectedDose} onChange={set("maxExpectedDose")} placeholder="120 mrem per worker (total job)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Collective Dose Goal (person-rem)</Label><Input value={d.collectiveDoseGoal} onChange={set("collectiveDoseGoal")} placeholder="0.8 person-rem" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "prereq" && (
                  <>
                    <div><Label>Approved RWP Numbers *</Label><Input value={d.rwpNumbers} onChange={set("rwpNumbers")} placeholder="RWP-2026-014, RWP-2026-015" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Required Training / Qualifications</Label><Input value={d.safetyTraining} onChange={set("safetyTraining")} placeholder="Radiation Worker II, Scarification Equipment Operator, Site Safety Orientation (2026)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Tools & Equipment Required</Label><Textarea value={d.toolsEquipment} onChange={set("toolsEquipment")} rows={2} placeholder="Scarification machine (Blastrac 1-15D), HEPA vacuum (Nilfisk GM 80H), plastic sheeting (6 mil), duct tape, HP survey kit..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>PPE Required *</Label><Input value={d.ppe} onChange={set("ppe")} placeholder="Anti-Cs coveralls (Tyvek), inner/outer gloves, booties, safety glasses, hard hat; half-face P100 during cutting" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Engineering Controls *</Label><AIAssistButton documentType="dwp" sectionId="engineeringControls" fieldLabel="Engineering Controls" currentContent={d.engineeringControls} onApply={v => setVal("engineeringControls", v)} projectId={projectId ? Number(projectId) : undefined} /></div>
                      <Textarea value={d.engineeringControls} onChange={set("engineeringControls")} rows={2} placeholder="Install temporary HEPA filtration unit (4000 CFM minimum); erect plastic barrier at room entry; post Contamination Area signs; establish step-off pad; continuous air sampling during active work..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Utility Isolations / Lockout-Tagout</Label><Input value={d.utilityIsolations} onChange={set("utilityIsolations")} placeholder="Electrical: Panels L-1A, L-1B (LOTO per MWO-2026-044). Drain isolation: DW-101 valve closed and tagged." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="flex items-center gap-2 mt-2">
                      <Checkbox checked={d.preJobBriefRequired} onCheckedChange={c => setVal("preJobBriefRequired", !!c)} />
                      <Label className="cursor-pointer">Pre-job briefing required before work begins (HP + crew supervisor)</Label>
                    </div>
                  </>
                )}

                {sec.id === "sequence" && (
                  <>
                    <div className="p-3 bg-blue-950/40 border border-blue-800/50 rounded text-blue-300 text-xs mb-2">
                      <Info className="h-3 w-3 inline mr-1" />
                      Number each step clearly. Insert HOLD POINT markers where QA sign-off is required before proceeding.
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Sequence of Operations *</Label><AIAssistButton documentType="dwp" sectionId="operationsSequence" fieldLabel="Sequence of Operations" currentContent={d.operationsSequence} onApply={v => setVal("operationsSequence", v)} projectId={projectId ? Number(projectId) : undefined} /></div>
                      <Textarea value={d.operationsSequence} onChange={set("operationsSequence")} rows={14} placeholder={"1. Conduct pre-job briefing with all crew members and HP technicians. Verify all prerequisites met.\n2. Erect plastic sheeting barrier at room 101 entry. Verify HEPA unit operational and airflow established.\n3. Set up step-off pad at room entry. HP surveys entry point — baseline reading recorded.\n4. Scarification: Begin at far end of room 101, work toward exit. HP conducts scan survey after each 100 ft² pass.\n[HOLD POINT 1 — HP verification of scan results before proceeding to next room]\n5. HEPA vacuum all scarified debris into 30-gallon poly liner bags. Seal, label, and move to staging area.\n6. Conduct post-scarification direct survey of floor. Compare to DCGL_EW. If results exceed 10% of DCGL_EW, perform second scarification pass.\n7. Final HP scan and direct measurements per DWP acceptance criteria.\n[HOLD POINT 2 — RP Supervisor sign-off before plastic barrier removal]\n8. Remove engineering controls. Conduct final area survey. Step-off pad removed and packaged as waste.\n9. Complete DWP documentation. Notify Decommissioning Manager of completion."} className="bg-slate-800 border-slate-600 font-mono text-xs" />
                    </div>
                  </>
                )}

                {sec.id === "radctrl" && (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {[
                        { label: "Continuous RPT on site", key: "continuousRPT" as const },
                        { label: "Periodic air sampling", key: "periodicAirSampling" as const },
                        { label: "Contamination barrier required", key: "contamBarrierRequired" as const },
                        { label: "Negative pressure enclosure", key: "negativeAirRequired" as const },
                      ].map(item => (
                        <div key={item.key} className="flex items-center gap-2">
                          <Checkbox checked={d[item.key] as boolean} onCheckedChange={c => setVal(item.key, !!c)} />
                          <Label className="text-xs cursor-pointer">{item.label}</Label>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Smear Survey Frequency *</Label><Input value={d.smearSurveyFrequency} onChange={set("smearSurveyFrequency")} placeholder="Every 4 hours during active work" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Dosimeter Type *</Label><Input value={d.dosimeterType} onChange={set("dosimeterType")} placeholder="TLD + ED dosimeter (dose-rate alarm at 100 mR/hr)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Dose Rate Action Level *</Label><Input value={d.doseRateLimit} onChange={set("doseRateLimit")} placeholder="Stop work if > 100 mR/hr; evacuate if > 500 mR/hr" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Rework / Re-entry Criteria</Label><Input value={d.reworkCriteria} onChange={set("reworkCriteria")} placeholder="If scan survey reveals areas exceeding DCGL_EMDC, perform additional scarification passes before re-survey" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "release" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Release Criteria Method</Label>
                        <Select value={d.releaseCriteriaMethod} onValueChange={v => setVal("releaseCriteriaMethod", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="frism">FRISM (Free-Release Instrument Survey Method)</SelectItem>
                            <SelectItem value="dcgl">Direct comparison to DCGL_EW</SelectItem>
                            <SelectItem value="lab">Laboratory analysis (sample collection)</SelectItem>
                            <SelectItem value="marssim">Full MARSSIM statistical test (WRS/Sign)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>FRIS/Surface Limit *</Label><Input value={d.frisLimit} onChange={set("frisLimit")} placeholder="5000 dpm/100cm² (Cs-137)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Surface Contamination Limit</Label><Input value={d.surfaceContamLimit} onChange={set("surfaceContamLimit")} placeholder="Consistent with DCGL_EW for Cs-137" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Volumetric / Soil Limit</Label><Input value={d.volumetricLimit} onChange={set("volumetricLimit")} placeholder="As applicable to subsurface media" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox checked={d.labAnalysisRequired} onCheckedChange={c => setVal("labAnalysisRequired", !!c)} />
                      <Label className="cursor-pointer text-sm">Laboratory analysis required for waste classification (10 CFR 61)</Label>
                    </div>
                  </>
                )}

                {sec.id === "waste" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">List all expected waste streams with volume estimates, classification, and disposal path</p>
                      <Button onClick={addWaste} size="sm" className="bg-orange-600 hover:bg-orange-700"><Plus className="h-4 w-4 mr-1" /> Add Stream</Button>
                    </div>
                    {d.wasteStreams.length === 0 && (
                      <div className="text-center py-6 text-slate-500 border border-dashed border-slate-700 rounded-lg">No waste streams added yet</div>
                    )}
                    {d.wasteStreams.map((w, i) => (
                      <Card key={w.id} className="border-slate-700 bg-slate-800/50">
                        <CardContent className="p-3 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-orange-400">Waste Stream #{i + 1}</span>
                            <Button onClick={() => removeWaste(w.id)} size="sm" variant="ghost" className="text-red-400 hover:text-red-300"><Trash2 className="h-4 w-4" /></Button>
                          </div>
                          <div><Label className="text-xs">Description</Label><Input value={w.description} onChange={e => setWaste(w.id, "description", e.target.value)} placeholder="Contaminated concrete rubble — floor scarification debris" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div><Label className="text-xs">Volume</Label><Input value={w.volume} onChange={e => setWaste(w.id, "volume", e.target.value)} placeholder="250" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Units</Label>
                              <Select value={w.units} onValueChange={v => setWaste(w.id, "units", v)}>
                                <SelectTrigger className="bg-slate-700 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>{["ft³","yd³","gal","tons","bags"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                            <div><Label className="text-xs">Classification</Label>
                              <Select value={w.classification} onValueChange={v => setWaste(w.id, "classification", v)}>
                                <SelectTrigger className="bg-slate-700 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>{["Class A","Class B","Class C","GTCC","Free-Release","Mixed LLW","Hazardous","Sanitary"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                            <div><Label className="text-xs">Container</Label><Input value={w.container} onChange={e => setWaste(w.id, "container", e.target.value)} placeholder="B-25 box" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                          </div>
                          <div><Label className="text-xs">Disposal Facility / Path</Label><Input value={w.disposalPath} onChange={e => setWaste(w.id, "disposalPath", e.target.value)} placeholder="EnergySolutions, Clive UT — LLRW disposal" className="bg-slate-700 border-slate-600 mt-1 text-sm" /></div>
                        </CardContent>
                      </Card>
                    ))}
                    {d.wasteStreams.length > 0 && (
                      <div className="text-xs text-slate-400 bg-slate-800 p-3 rounded">
                        <strong>Total streams:</strong> {d.wasteStreams.length} | <strong>Classes present:</strong> {[...new Set(d.wasteStreams.map(w => w.classification))].join(", ")}
                      </div>
                    )}
                  </>
                )}

                {sec.id === "holds" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Hold points require authorized sign-off before work proceeds. Add them in sequence order.</p>
                      <Button onClick={addHold} size="sm" className="bg-orange-600 hover:bg-orange-700"><Plus className="h-4 w-4 mr-1" /> Add Hold Point</Button>
                    </div>
                    {d.holdPoints.length === 0 && (
                      <div className="text-center py-6 text-slate-500 border border-dashed border-slate-700 rounded-lg">No hold points added yet</div>
                    )}
                    {d.holdPoints.map((h, i) => (
                      <Card key={h.id} className="border-amber-700/40 bg-amber-950/20">
                        <CardContent className="p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-amber-400 flex items-center gap-1"><AlertTriangle className="h-4 w-4" /> Hold Point #{i + 1}</span>
                            <Button onClick={() => removeHold(h.id)} size="sm" variant="ghost" className="text-red-400 hover:text-red-300"><Trash2 className="h-4 w-4" /></Button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div><Label className="text-xs">After Step / Activity</Label><Input value={h.step} onChange={e => setHold(h.id, "step", e.target.value)} placeholder="Step 4 — Initial scarification complete" className="bg-slate-800 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Authorized By</Label>
                              <Select value={h.authorizedBy} onValueChange={v => setHold(h.id, "authorizedBy", v)}>
                                <SelectTrigger className="bg-slate-800 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>{["RP Supervisor","Health Physicist","QA Inspector","Decommissioning Manager","Shift Supervisor"].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div><Label className="text-xs">Hold Point Requirement</Label><Input value={h.requirement} onChange={e => setHold(h.id, "requirement", e.target.value)} placeholder="HP verifies scan survey results are below DCGL_EMDC before proceeding to next room" className="bg-slate-800 border-slate-600 mt-1 text-sm" /></div>
                        </CardContent>
                      </Card>
                    ))}
                  </>
                )}

                {sec.id === "alara" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>ALARA Review Summary *</Label><AIAssistButton documentType="dwp" sectionId="alaraReview" fieldLabel="ALARA Review Summary" currentContent={d.alaraReview} onApply={v => setVal("alaraReview", v)} projectId={projectId ? Number(projectId) : undefined} /></div>
                      <Textarea value={d.alaraReview} onChange={set("alaraReview")} rows={3} placeholder="This activity was reviewed for ALARA optimization. Key considerations: remote tooling not feasible due to room geometry; time limits enforced at 30 mrem/worker/shift; two-person rule; maximum shielding from portable lead blankets on adjacent walls..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Alternatives Considered</Label><AIAssistButton documentType="dwp" sectionId="alaraAlternativesConsidered" fieldLabel="ALARA Alternatives Considered" currentContent={d.alaraAlternativesConsidered} onApply={v => setVal("alaraAlternativesConsidered", v)} projectId={projectId ? Number(projectId) : undefined} /></div>
                      <Textarea value={d.alaraAlternativesConsidered} onChange={set("alaraAlternativesConsidered")} rows={2} placeholder="Remote-operated scarification machine evaluated — not suitable for 200 ft² room. Chemical decontamination evaluated — would require hazardous waste licensing." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Estimated Total Work Dose (person-rem) *</Label><Input value={d.estimatedWorkDose} onChange={set("estimatedWorkDose")} placeholder="0.72 person-rem" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>ALARA Objective *</Label><Input value={d.alaraObjective} onChange={set("alaraObjective")} placeholder="Complete work within 0.8 person-rem collective dose goal" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "completion" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Completion / Acceptance Criteria *</Label><AIAssistButton documentType="dwp" sectionId="completionCriteria" fieldLabel="Completion / Acceptance Criteria" currentContent={d.completionCriteria} onApply={v => setVal("completionCriteria", v)} projectId={projectId ? Number(projectId) : undefined} /></div>
                      <Textarea value={d.completionCriteria} onChange={set("completionCriteria")} rows={3} placeholder="All survey units in the work area pass HP scan survey with readings below DCGL_EMDC. No removable contamination above 1000 dpm/100cm² on step-off pad or adjacent uncontrolled areas. All waste packaged, labeled, and staged per waste management plan. All temporary engineering controls removed and area cleaned." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Post-Activity Survey Requirement *</Label><Input value={d.postActivitySurvey} onChange={set("postActivitySurvey")} placeholder="HP survey immediately upon work completion; results documented in Post-Activity Survey Report within 48 hours" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Documentation Required</Label><AIAssistButton documentType="dwp" sectionId="documentationRequired" fieldLabel="Documentation Required" currentContent={d.documentationRequired} onApply={v => setVal("documentationRequired", v)} projectId={projectId ? Number(projectId) : undefined} /></div>
                      <Textarea value={d.documentationRequired} onChange={set("documentationRequired")} rows={2} placeholder="Completed DWP with all hold point sign-offs, post-activity survey report, waste manifest records, individual dose records, air sample results, lesson learned report" className="bg-slate-800 border-slate-600" />
                    </div>
                  </>
                )}
              </CardContent>
            )}
          </Card>
        );
      })}

      {/* Signature Block */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <h3 className="font-semibold text-white mb-3">Approval Signatures</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["Prepared By / HP Lead", "Reviewed By / QA Inspector", "Approved By / RP Manager"].map(role => (
              <div key={role}>
                <p className="text-xs text-slate-500 mb-1">{role}</p>
                <div className="border-b border-slate-600 h-8 mt-4" />
                <p className="text-xs text-slate-500 mt-1">Signature / Date</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-amber-300 mt-4 border-t border-slate-700 pt-3">
            <strong>WARNING:</strong> Work described in this DWP shall not begin until all prerequisites are satisfied and this plan is approved. Deviations from this plan require written authorization from the Decommissioning Manager.
          </p>
        </CardContent>
      </Card>

      <RegContextPanel pageContext="documents" title="DOE PC/PM — Documented Work Plan Regs" />
    </div>
  );
}
