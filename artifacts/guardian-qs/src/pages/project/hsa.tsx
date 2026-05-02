/**
 * Historical Site Assessment (HSA) Builder
 *
 * The HSA is the FOUNDATION of the entire MARSSIM decommissioning process.
 * Every survey unit classification, survey plan, DQO, and FSSR traces back to
 * the HSA. NRC staff review the HSA as part of LTP review.
 *
 * References:
 *   - MARSSIM (NUREG-1575) §4 — Historical Site Assessment
 *   - NUREG-1757 Vol. 1 Rev. 2 §3 — Site Characterization
 *   - ASTM E1527 — Phase I Environmental Site Assessment (analogous process)
 *   - NRC Regulatory Guide 4.21 — HSA for Radiological Sites
 *   - MARSSIM Table 4.1 — Minimum HSA elements
 */

import { useState } from "react";
import { useParams } from "wouter";
import {
  BookOpen, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  MapPin, AlertTriangle, Layers, ClipboardList, BarChart3, FileText,
  Building2, FlaskConical, Plus, Trash2, Info,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { RegContextPanel } from "@/components/RegContextPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { AIAssistButton } from "@/components/AIAssistButton";

interface AOPC {
  id: string;
  areaId: string;
  description: string;
  building: string;
  location: string;
  activityType: string;
  media: string;
  radionuclides: string;
  evidenceSource: string;
  relativeContamPotential: "high" | "medium" | "low";
  proposedClass: "1" | "2" | "3";
  notes: string;
}

interface HSAState {
  // Admin
  facilityName: string; docketNumber: string; licenseNumber: string;
  reportNumber: string; reportDate: string; revision: string;
  preparedBy: string; reviewedBy: string; approvedBy: string;
  siteAddress: string; reactorType: string; operatingYears: string;
  shutdownDate: string; licenseeName: string;
  // Section 1 — Records Review
  operatingRecordsAvailable: string; operatingRecordsSummary: string;
  chemistryRecords: string; maintenanceRecords: string;
  accidentIncidentRecords: string; wasteDisposalRecords: string;
  previousSurveyReports: string; nrcCorrespondence: string;
  dataGapsRecords: string;
  // Section 2 — Site Description
  siteDescriptionNarrative: string; facilityLayout: string;
  systemsAndComponents: string; processesInvolvedRadiation: string;
  storageAreas: string; wasteHandlingAreas: string;
  groundwaterDepth: string; soilType: string; drainagePattern: string;
  // Section 3 — Site Inspection
  inspectionDate: string; inspectionPersonnel: string;
  visualObservations: string; structuralCondition: string;
  contamIndicators: string; accessRestrictions: string;
  specialHazards: string;
  // Section 4 — Identification of AOPCs
  aopcs: AOPC[];
  // Section 5 — Potential Pathways
  directRadiation: string; inhalation: string;
  ingestion: string; groundwaterPathway: string;
  externalExposure: string; pathwaySummary: string;
  // Section 6 — Preliminary Classification
  class1Justification: string; class2Justification: string;
  class3Justification: string; referenceAreaBasis: string;
  // Section 7 — Data Gaps & Recommendations
  dataGaps: string; additionalSamplingNeeded: string;
  scoppingSurveyRecommended: string; hsaConclusion: string;
  nextSteps: string;
}

const newAOPC = (): AOPC => ({
  id: crypto.randomUUID(), areaId: "", description: "", building: "",
  location: "", activityType: "", media: "concrete", radionuclides: "",
  evidenceSource: "", relativeContamPotential: "high", proposedClass: "1", notes: "",
});

const defaultState: HSAState = {
  facilityName: "", docketNumber: "", licenseNumber: "", reportNumber: "",
  reportDate: "", revision: "0", preparedBy: "", reviewedBy: "", approvedBy: "",
  siteAddress: "", reactorType: "", operatingYears: "", shutdownDate: "", licenseeName: "",
  operatingRecordsAvailable: "", operatingRecordsSummary: "", chemistryRecords: "",
  maintenanceRecords: "", accidentIncidentRecords: "", wasteDisposalRecords: "",
  previousSurveyReports: "", nrcCorrespondence: "", dataGapsRecords: "",
  siteDescriptionNarrative: "", facilityLayout: "", systemsAndComponents: "",
  processesInvolvedRadiation: "", storageAreas: "", wasteHandlingAreas: "",
  groundwaterDepth: "", soilType: "", drainagePattern: "",
  inspectionDate: "", inspectionPersonnel: "", visualObservations: "",
  structuralCondition: "", contamIndicators: "", accessRestrictions: "", specialHazards: "",
  aopcs: [],
  directRadiation: "", inhalation: "", ingestion: "", groundwaterPathway: "",
  externalExposure: "", pathwaySummary: "",
  class1Justification: "", class2Justification: "", class3Justification: "",
  referenceAreaBasis: "",
  dataGaps: "", additionalSamplingNeeded: "", scoppingSurveyRecommended: "",
  hsaConclusion: "", nextSteps: "",
};

const SECTIONS = [
  { id: "admin",    icon: FileText,      label: "Administrative Information",              reg: "MARSSIM Table 4.1" },
  { id: "records",  icon: ClipboardList, label: "§1 — Records Review",                    reg: "MARSSIM §4.3.1" },
  { id: "site",     icon: Building2,     label: "§2 — Site Description",                  reg: "MARSSIM §4.3.2" },
  { id: "inspect",  icon: MapPin,        label: "§3 — Site Inspection",                   reg: "MARSSIM §4.3.3" },
  { id: "aopcs",    icon: AlertTriangle, label: "§4 — Areas of Potential Concern (AOPCs)", reg: "MARSSIM §4.4" },
  { id: "pathways", icon: Layers,        label: "§5 — Potential Contamination Pathways",  reg: "MARSSIM §4.4.2" },
  { id: "classify", icon: BarChart3,     label: "§6 — Preliminary Survey Unit Classification", reg: "MARSSIM §5.4" },
  { id: "gaps",     icon: FlaskConical,  label: "§7 — Data Gaps & Recommendations",       reg: "MARSSIM §4.5" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: HSAState): boolean {
  switch (id) {
    case "admin":    return [d.facilityName, d.docketNumber, d.preparedBy, d.reportDate].every(f);
    case "records":  return [d.operatingRecordsSummary, d.accidentIncidentRecords].every(f);
    case "site":     return [d.siteDescriptionNarrative, d.systemsAndComponents, d.processesInvolvedRadiation].every(f);
    case "inspect":  return [d.inspectionDate, d.visualObservations, d.structuralCondition].every(f);
    case "aopcs":    return d.aopcs.length > 0;
    case "pathways": return [d.directRadiation, d.pathwaySummary].every(f);
    case "classify": return [d.class1Justification, d.referenceAreaBasis].every(f);
    case "gaps":     return [d.dataGaps, d.hsaConclusion, d.nextSteps].every(f);
    default:         return false;
  }
}

const CLASS_COLORS: Record<string, string> = {
  "1": "text-red-400", "2": "text-yellow-400", "3": "text-green-400",
};
const POTENTIAL_COLORS: Record<string, string> = {
  high: "text-red-400 bg-red-950/40 border-red-700/40",
  medium: "text-yellow-400 bg-yellow-950/40 border-yellow-700/40",
  low: "text-green-400 bg-green-950/40 border-green-700/40",
};

export default function HSABuilder() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<HSAState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof HSAState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof HSAState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const addAOPC = () => setD(p => ({ ...p, aopcs: [...p.aopcs, newAOPC()] }));
  const removeAOPC = (id: string) => setD(p => ({ ...p, aopcs: p.aopcs.filter(a => a.id !== id) }));
  const setAOPC = (id: string, k: keyof AOPC, v: string) =>
    setD(p => ({ ...p, aopcs: p.aopcs.map(a => a.id === id ? { ...a, [k]: v } : a) }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  const class1Count = d.aopcs.filter(a => a.proposedClass === "1").length;
  const class2Count = d.aopcs.filter(a => a.proposedClass === "2").length;
  const class3Count = d.aopcs.filter(a => a.proposedClass === "3").length;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">HISTORICAL SITE ASSESSMENT</h1>
        <p className="text-sm">MARSSIM NUREG-1575 §4 | {d.facilityName} — Docket {d.docketNumber} | Report {d.reportNumber}</p>
        <p className="text-sm">Prepared: {d.preparedBy} | Date: {d.reportDate} | Rev. {d.revision}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <BookOpen className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Historical Site Assessment (HSA)</h1>
            </div>
            <p className="text-slate-400 text-sm">MARSSIM NUREG-1575 §4 · Foundation Document for All Survey Planning</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">MARSSIM §4</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1575</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Foundation Document</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <div className="mt-3 p-3 bg-amber-900/30 border border-amber-700/40 rounded text-amber-200 text-xs flex gap-2">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span><strong>Foundation Document:</strong> The HSA drives every downstream decision — survey unit boundaries, MARSSIM class assignments, DQO parameters, and ultimately the FSSR. NRC staff review the HSA as part of LTP review. All AOPC identifications here must be traceable to the Survey Unit Classification Report.</span>
        </div>

        {d.aopcs.length > 0 && (
          <div className="mt-3 grid grid-cols-4 gap-3">
            {[
              { label: "Total AOPCs", value: d.aopcs.length, color: "text-white" },
              { label: "→ Class 1", value: class1Count, color: "text-red-400" },
              { label: "→ Class 2", value: class2Count, color: "text-yellow-400" },
              { label: "→ Class 3", value: class3Count, color: "text-green-400" },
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
              <span className="text-sm font-medium text-slate-300">HSA Completeness</span>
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
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Docket Number *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>License Number</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} placeholder="NPF-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Licensee Legal Name</Label><Input value={d.licenseeName} onChange={set("licenseeName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Number</Label><Input value={d.reportNumber} onChange={set("reportNumber")} placeholder="HSA-2026-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Revision</Label><Input value={d.revision} onChange={set("revision")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Report Date *</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Site Address</Label><Input value={d.siteAddress} onChange={set("siteAddress")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Reactor / Facility Type</Label>
                        <Select value={d.reactorType} onValueChange={v => setVal("reactorType", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>{["PWR","BWR","Research Reactor","Fuel Cycle","Materials License","Former Defense Site"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label>Years of Operation</Label><Input value={d.operatingYears} onChange={set("operatingYears")} placeholder="1974–2021 (47 years)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Shutdown Date</Label><Input type="date" value={d.shutdownDate} onChange={set("shutdownDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "records" && (
                  <>
                    <div><Label>Operating Records Available *</Label><Input value={d.operatingRecordsAvailable} onChange={set("operatingRecordsAvailable")} placeholder="Operating logs, plant history reports, radiological chemistry records (1974–2021)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Operating Records Summary *</Label><AIAssistButton documentType="hsa" sectionId="operatingRecordsSummary" fieldLabel="Operating Records Summary" currentContent={d.operatingRecordsSummary} onApply={v => setVal("operatingRecordsSummary", v)} /></div>
                      <Textarea value={d.operatingRecordsSummary} onChange={set("operatingRecordsSummary")} rows={3} placeholder="Summarize facility operating history from records. Include startup, power levels, significant operational events, fuel history, primary coolant chemistry, corrosion products..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Radiological Chemistry Records</Label><AIAssistButton documentType="hsa" sectionId="chemistryRecords" fieldLabel="Radiological Chemistry Records" currentContent={d.chemistryRecords} onApply={v => setVal("chemistryRecords", v)} /></div>
                      <Textarea value={d.chemistryRecords} onChange={set("chemistryRecords")} rows={2} placeholder="Coolant activity data, isotopic characterization (Co-58/60, Cs-134/137, etc.), trends over operating life..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Maintenance & Repair Records</Label><Textarea value={d.maintenanceRecords} onChange={set("maintenanceRecords")} rows={2} placeholder="Major maintenance activities involving radiological components; known spills, leaks, or contamination events during maintenance..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Accident & Incident Records *</Label><AIAssistButton documentType="hsa" sectionId="accidentIncidentRecords" fieldLabel="Accident & Incident Records" currentContent={d.accidentIncidentRecords} onApply={v => setVal("accidentIncidentRecords", v)} /></div>
                      <Textarea value={d.accidentIncidentRecords} onChange={set("accidentIncidentRecords")} rows={3} placeholder="LERs, 10 CFR 50.72/73 notifications, contamination events, spills, leaks to environment. Include UFSAR accident analyses with radiological consequences..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Waste Disposal Records</Label><Textarea value={d.wasteDisposalRecords} onChange={set("wasteDisposalRecords")} rows={2} placeholder="Historical LLRW disposal: manifests, burial sites, on-site waste impoundments, septic systems, underground storage tanks..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Previous Survey Reports</Label><Input value={d.previousSurveyReports} onChange={set("previousSurveyReports")} placeholder="Prior radiological surveys (scoping, characterization, independent verification surveys)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>NRC Correspondence & Inspections</Label><Input value={d.nrcCorrespondence} onChange={set("nrcCorrespondence")} placeholder="Inspection reports, enforcement actions, NOVs, escalated enforcement history relevant to radiological releases" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Data Gaps Identified in Records Review</Label><Input value={d.dataGapsRecords} onChange={set("dataGapsRecords")} placeholder="Records for period 1974–1980 incomplete; no effluent data for secondary systems..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "site" && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Site Description Narrative *</Label><AIAssistButton documentType="hsa" sectionId="siteDescriptionNarrative" fieldLabel="Site Description Narrative" currentContent={d.siteDescriptionNarrative} onApply={v => setVal("siteDescriptionNarrative", v)} /></div>
                      <Textarea value={d.siteDescriptionNarrative} onChange={set("siteDescriptionNarrative")} rows={4} placeholder="Describe the site geography, facility layout, structures, and general setting. Include approximate site area, major structures (reactor building, turbine building, radwaste building, auxiliary building), water features, proximity to public access areas..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Facility Layout Description</Label><Textarea value={d.facilityLayout} onChange={set("facilityLayout")} rows={2} placeholder="Reference site plot plan (Drawing XYZ). Major buildings: Reactor Building (160,000 ft²), Turbine Building (80,000 ft²), Radwaste Building (40,000 ft²), Auxiliary Building (60,000 ft²)..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Radioactive Systems & Components *</Label><AIAssistButton documentType="hsa" sectionId="systemsAndComponents" fieldLabel="Radioactive Systems & Components" currentContent={d.systemsAndComponents} onApply={v => setVal("systemsAndComponents", v)} /></div>
                      <Textarea value={d.systemsAndComponents} onChange={set("systemsAndComponents")} rows={3} placeholder="List all systems that contacted radioactive material: RCS, CVCS, ECCS, spent fuel pool, radwaste system, primary sampling, steam generators, reactor vessel internals..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Processes Involving Radiation *</Label><AIAssistButton documentType="hsa" sectionId="processesInvolvedRadiation" fieldLabel="Processes Involving Radiation" currentContent={d.processesInvolvedRadiation} onApply={v => setVal("processesInvolvedRadiation", v)} /></div>
                      <Textarea value={d.processesInvolvedRadiation} onChange={set("processesInvolvedRadiation")} rows={2} placeholder="Nuclear power generation, fuel storage, radwaste collection and processing, decontamination activities, chemistry sampling..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Radioactive Storage Areas</Label><Input value={d.storageAreas} onChange={set("storageAreas")} placeholder="Spent fuel pool (active), radwaste storage building, former dry active waste storage area (Bldg. 23)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Waste Handling Areas</Label><Input value={d.wasteHandlingAreas} onChange={set("wasteHandlingAreas")} placeholder="Radwaste solidification room, resin processing area, filter area, drumming station" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Groundwater Depth</Label><Input value={d.groundwaterDepth} onChange={set("groundwaterDepth")} placeholder="15–25 ft below grade" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Soil Type</Label><Input value={d.soilType} onChange={set("soilType")} placeholder="Sandy loam over glacial till" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Drainage Pattern</Label><Input value={d.drainagePattern} onChange={set("drainagePattern")} placeholder="Site drains to XYZ River via on-site storm drainage system" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "inspect" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Site Inspection Date *</Label><Input type="date" value={d.inspectionDate} onChange={set("inspectionDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Inspection Personnel</Label><Input value={d.inspectionPersonnel} onChange={set("inspectionPersonnel")} placeholder="HP Lead, Site Engineer, Environmental Specialist" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1"><Label>Visual Observations *</Label><AIAssistButton documentType="hsa" sectionId="visualObservations" fieldLabel="Visual Observations" currentContent={d.visualObservations} onApply={v => setVal("visualObservations", v)} /></div>
                      <Textarea value={d.visualObservations} onChange={set("visualObservations")} rows={4} placeholder="Document all visual observations during site walkthrough. Include areas of discoloration, staining, rust, biological growth, cracks in concrete, evidence of past spills or leaks, areas of differential settling, and any unusual odors. Reference specific rooms/areas by room number..." className="bg-slate-800 border-slate-600" />
                    </div>
                    <div><Label>Structural Condition *</Label><Textarea value={d.structuralCondition} onChange={set("structuralCondition")} rows={2} placeholder="General condition of concrete structures: reactor building slab — good condition, no visible cracks; turbine building floor — oil staining on ~200 ft² near TF-1 area; radwaste building — evidence of past liquid overflow at floor drain..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Contamination Indicators Observed</Label><Textarea value={d.contamIndicators} onChange={set("contamIndicators")} rows={2} placeholder="Contamination signs/labels on equipment in turbine building; smear survey trigger in radwaste drumming room (22,000 dpm/100cm² Cs-137); visible scale deposits in drain trenches..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Access Restrictions / Radiological Postings</Label><Input value={d.accessRestrictions} onChange={set("accessRestrictions")} placeholder="Radiation Area: reactor building Elev. 0–20 ft; High Radiation Area: steam generator compartments" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Special Hazards Noted</Label><Input value={d.specialHazards} onChange={set("specialHazards")} placeholder="Asbestos-containing materials in turbine building; PCB-containing electrical equipment in switchyard; confined space: radwaste sumps" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "aopcs" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Document every Area of Potential Concern identified through records review and site inspection. These drive survey unit classifications.</p>
                      <Button onClick={addAOPC} size="sm" className="bg-orange-600 hover:bg-orange-700"><Plus className="h-4 w-4 mr-1" /> Add AOPC</Button>
                    </div>
                    {d.aopcs.length === 0 && (
                      <div className="text-center py-8 text-slate-500 border border-dashed border-slate-700 rounded-lg">No AOPCs added yet — click Add AOPC to begin</div>
                    )}
                    {d.aopcs.map((a, idx) => (
                      <Card key={a.id} className={`border ${POTENTIAL_COLORS[a.relativeContamPotential]}`}>
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm text-orange-400">AOPC #{idx + 1} {a.areaId && `— ${a.areaId}`}</span>
                            <Button onClick={() => removeAOPC(a.id)} size="sm" variant="ghost" className="text-red-400 hover:text-red-300"><Trash2 className="h-4 w-4" /></Button>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div><Label className="text-xs">AOPC ID</Label><Input value={a.areaId} onChange={e => setAOPC(a.id, "areaId", e.target.value)} placeholder="AOPC-001" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Building</Label><Input value={a.building} onChange={e => setAOPC(a.id, "building", e.target.value)} placeholder="Reactor Building" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Location / Room</Label><Input value={a.location} onChange={e => setAOPC(a.id, "location", e.target.value)} placeholder="Elev. 0 ft, Room 101" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Media</Label>
                              <Select value={a.media} onValueChange={v => setAOPC(a.id, "media", v)}>
                                <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>{["concrete","structural steel","soil","groundwater","painted surface","equipment","piping","drain/trench","sediment","air"].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div><Label className="text-xs">Description of AOPC</Label><Textarea value={a.description} onChange={e => setAOPC(a.id, "description", e.target.value)} rows={2} placeholder="Describe the nature of the potential contamination — what activity occurred here, what radionuclides are expected, and why this area is considered an AOPC..." className="bg-slate-900 border-slate-600 mt-1 text-xs" /></div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div><Label className="text-xs">Activity Type</Label><Input value={a.activityType} onChange={e => setAOPC(a.id, "activityType", e.target.value)} placeholder="Reactor coolant piping" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Expected Radionuclides</Label><Input value={a.radionuclides} onChange={e => setAOPC(a.id, "radionuclides", e.target.value)} placeholder="Cs-137, Co-60" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                            <div><Label className="text-xs">Evidence Source</Label><Input value={a.evidenceSource} onChange={e => setAOPC(a.id, "evidenceSource", e.target.value)} placeholder="Operating records, smear surveys, LER" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div><Label className="text-xs">Contamination Potential</Label>
                              <Select value={a.relativeContamPotential} onValueChange={v => setAOPC(a.id, "relativeContamPotential", v as any)}>
                                <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="high">High — direct contact with radioactive material likely</SelectItem>
                                  <SelectItem value="medium">Medium — indirect contact or limited pathway</SelectItem>
                                  <SelectItem value="low">Low — remote potential only</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div><Label className="text-xs">Proposed MARSSIM Class</Label>
                              <Select value={a.proposedClass} onValueChange={v => setAOPC(a.id, "proposedClass", v as any)}>
                                <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="1"><span className="text-red-400">Class 1</span> — Most likely contaminated</SelectItem>
                                  <SelectItem value="2"><span className="text-yellow-400">Class 2</span> — Less likely</SelectItem>
                                  <SelectItem value="3"><span className="text-green-400">Class 3</span> — Unlikely / clean</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                    {d.aopcs.length > 0 && (
                      <div className="p-3 bg-slate-800 rounded text-xs grid grid-cols-4 gap-4 text-slate-400">
                        <div>Total AOPCs: <strong className="text-white">{d.aopcs.length}</strong></div>
                        <div>Class 1: <strong className="text-red-400">{class1Count}</strong></div>
                        <div>Class 2: <strong className="text-yellow-400">{class2Count}</strong></div>
                        <div>Class 3: <strong className="text-green-400">{class3Count}</strong></div>
                      </div>
                    )}
                  </>
                )}

                {sec.id === "pathways" && (
                  <>
                    <p className="text-xs text-slate-400">Evaluate each potential pathway by which residual contamination could result in dose to a future receptor. Document which pathways are credible for this site.</p>
                    {[
                      { key: "directRadiation" as const, label: "Direct Radiation (external gamma)", reg: "Applicable to Class 1 surface contamination" },
                      { key: "inhalation" as const,      label: "Inhalation (resuspension of surface contamination)", reg: "Relevant for Class 1 areas with loose surface contamination" },
                      { key: "ingestion" as const,       label: "Soil/Dust Ingestion", reg: "Resident farmer scenario — relevant for outdoor soil AOPCs" },
                      { key: "groundwaterPathway" as const, label: "Groundwater Ingestion Pathway", reg: "NUREG-1757 Vol. 2 App. F — soil-to-groundwater leaching" },
                      { key: "externalExposure" as const, label: "Other Pathways (dermal, food-chain)", reg: "Site-specific evaluation" },
                    ].map(item => (
                      <div key={item.key}>
                        <Label>{item.label}</Label>
                        <p className="text-xs text-slate-500 mt-0.5 mb-1">{item.reg}</p>
                        <Input value={d[item.key]} onChange={set(item.key)} placeholder="Credible / Not credible — basis: ..." className="bg-slate-800 border-slate-600" />
                      </div>
                    ))}
                    <div><Label>Pathway Summary *</Label><Textarea value={d.pathwaySummary} onChange={set("pathwaySummary")} rows={3} placeholder="Summarize the dominant exposure pathways for this site. State which pathways are credible, which are not, and the basis. Identify the critical receptor scenario used for DCGL derivation (e.g., resident farmer, commercial/industrial worker)..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "classify" && (
                  <>
                    <div className="p-3 bg-blue-950/40 border border-blue-800/50 rounded text-blue-300 text-xs mb-2">
                      <Info className="h-3 w-3 inline mr-1" />
                      MARSSIM classification is based on the probability that residual contamination above the DCGL is present. Class 1 areas have the highest probability (had direct contact with radioactive material). Class 3 areas have a very low probability (remote outdoor areas, clean office spaces).
                    </div>
                    <div><Label>Class 1 Area Justification *</Label><Textarea value={d.class1Justification} onChange={set("class1Justification")} rows={3} placeholder="Identify all Class 1 areas and justify: Reactor building interior (Elev. 0–60 ft) — direct contact with reactor coolant; Radwaste building — processing of radioactive liquids and solids; Primary piping corridors — contaminated system operation..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Class 2 Area Justification</Label><Textarea value={d.class2Justification} onChange={set("class2Justification")} rows={2} placeholder="Turbine building above operating floor — secondary side contact with small-bore piping; areas within contamination control boundary but not directly connected to radioactive systems..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Class 3 Area Justification</Label><Textarea value={d.class3Justification} onChange={set("class3Justification")} rows={2} placeholder="Outdoor areas beyond 500 ft from reactor building; administrative building; security buildings — no credible pathway for radioactive material..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Reference Area Basis *</Label><Textarea value={d.referenceAreaBasis} onChange={set("referenceAreaBasis")} rows={2} placeholder="Background reference areas located at: NE corner of property boundary (3 areas), off-site parkland to south (2 areas). Selected based on similar geology, soil type, and land use. No operational history of radiological activity. Validated by preliminary surveys..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "gaps" && (
                  <>
                    <div><Label>Data Gaps Identified *</Label><Textarea value={d.dataGaps} onChange={set("dataGaps")} rows={3} placeholder="1. No historical effluent monitoring data for groundwater before 1982 — scoping groundwater survey required.\n2. Subsurface soil characterization below 1 m not conducted — needed for soil AOPCs.\n3. Secondary side chemical records incomplete for 1980–1985 — scoping survey of turbine building will fill this gap..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Additional Sampling / Scoping Survey Recommended</Label><Textarea value={d.additionalSamplingNeeded} onChange={set("additionalSamplingNeeded")} rows={2} placeholder="Groundwater monitoring wells MW-1 through MW-8 — quarterly sampling for H-3 and gamma isotopes. Soil borings at former waste handling area to 3 m depth. Concrete core samples from reactor building floor..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Scoping Survey Recommended?</Label>
                      <Select value={d.scoppingSurveyRecommended} onValueChange={v => setVal("scoppingSurveyRecommended", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="yes-required">Yes — required to fill data gaps before classification can be finalized</SelectItem>
                          <SelectItem value="yes-recommended">Yes — recommended to refine AOPC boundaries</SelectItem>
                          <SelectItem value="no">No — HSA data sufficient for preliminary classification</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>HSA Conclusion *</Label><Textarea value={d.hsaConclusion} onChange={set("hsaConclusion")} rows={3} placeholder="Based on the records review and site inspection conducted for this HSA, the following conclusions are drawn: [Facility] operated for X years and contaminated the following media with [radionuclides]. The records review and site inspection identified Y AOPCs requiring further characterization. Preliminary classification assigns Z survey units to Class 1, A to Class 2, and B to Class 3..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Recommended Next Steps *</Label><Textarea value={d.nextSteps} onChange={set("nextSteps")} rows={2} placeholder="1. Conduct scoping survey per attached Scoping Survey Plan.\n2. Finalize survey unit boundaries and classification based on scoping results.\n3. Prepare Survey Unit Classification Report.\n4. Develop Survey Plan & DQO for Final Status Survey..." className="bg-slate-800 border-slate-600 mt-1" /></div>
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
            {["Prepared By / HP Lead", "Reviewed By / Decommissioning PM", "Approved By / RP Manager"].map(r => (
              <div key={r}><p className="text-xs text-slate-500 mb-1">{r}</p><div className="border-b border-slate-600 h-8 mt-4" /><p className="text-xs text-slate-500 mt-1">Signature / Date</p></div>
            ))}
          </div>
        </CardContent>
      </Card>

      <RegContextPanel pageContext="risk" title="DOE PC/PM — Hazard Site Assessment Regs" />
    </div>
  );
}
