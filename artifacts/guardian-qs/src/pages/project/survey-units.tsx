/**
 * Survey Unit Classification Report
 *
 * Formal documentation of survey unit boundary decisions and MARSSIM Class
 * assignments per NUREG-1575 (MARSSIM) Section 5.4.
 *
 * Classification is based on the Historical Site Assessment (HSA) and drives
 * the entire survey design — number of measurements, scan coverage fraction,
 * statistical test type, and sample size.
 *
 * Required before any Final Status Survey campaign begins.
 * Referenced by NRC in review of the License Termination Plan.
 */

import { useState } from "react";
import { useParams } from "wouter";
import {
  Grid3x3, Printer, Plus, Trash2, Info, CheckCircle2, Download,
  MapPin, Layers, BarChart3,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface SurveyUnit {
  id: string;
  unitId: string;
  building: string;
  room: string;
  elevation: string;
  description: string;
  media: string;
  areaFt2: string;
  classification: "1" | "2" | "3";
  classificationBasis: string;
  potentialContamination: string;
  radionuclides: string;
  dcglEW: string;
  dcglUnits: string;
  requiredMeasurements: string;
  scanCoverage: string;
  statisticalTest: string;
  status: string;
  notes: string;
}

interface ReportState {
  facilityName: string; docketNumber: string; preparedBy: string;
  reviewedBy: string; approvedBy: string; reportDate: string;
  surveyPhase: string; hsaReference: string; reportNumber: string;
  backgroundDescription: string; referenceAreaIds: string;
  backgroundConc: string; backgroundMethod: string;
  units: SurveyUnit[];
}

const CLASS_COLORS: Record<string, string> = {
  "1": "text-red-400 bg-red-950/40 border-red-700/40",
  "2": "text-yellow-400 bg-yellow-950/40 border-yellow-700/40",
  "3": "text-green-400 bg-green-950/40 border-green-700/40",
};

const CLASS_LABELS: Record<string, string> = {
  "1": "Class 1 — Most Likely Contaminated",
  "2": "Class 2 — Less Likely Contaminated",
  "3": "Class 3 — Least Likely / Not Expected",
};

const CLASS_REQUIREMENTS: Record<string, { n: string; scan: string; test: string }> = {
  "1": { n: "≥ 18 (formula-based)", scan: "100%", test: "Wilcoxon Rank Sum (WRS)" },
  "2": { n: "≥ 5 (formula-based)", scan: "25%", test: "Sign Test" },
  "3": { n: "≥ 5 (formula-based)", scan: "Cursory scan", test: "Sign Test" },
};

const newUnit = (): SurveyUnit => ({
  id: crypto.randomUUID(), unitId: "", building: "", room: "", elevation: "",
  description: "", media: "concrete", areaFt2: "", classification: "1",
  classificationBasis: "", potentialContamination: "", radionuclides: "",
  dcglEW: "", dcglUnits: "dpm/100cm²", requiredMeasurements: "",
  scanCoverage: "", statisticalTest: "WRS", status: "open", notes: "",
});

const defaultState: ReportState = {
  facilityName: "", docketNumber: "", preparedBy: "", reviewedBy: "",
  approvedBy: "", reportDate: "", surveyPhase: "final-status",
  hsaReference: "", reportNumber: "", backgroundDescription: "",
  referenceAreaIds: "", backgroundConc: "", backgroundMethod: "",
  units: [],
};

const MEDIA_OPTIONS = ["concrete","painted concrete","structural steel","soil (0–15 cm)","soil (15–30 cm)","soil (subsurface)","metal surface","epoxy-coated surface","drain/trench","outdoor paved area","groundwater","sediment"];

export default function SurveyUnitsReport() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<ReportState>(defaultState);
  const [filter, setFilter] = useState<"all" | "1" | "2" | "3">("all");
  const [expandedUnit, setExpandedUnit] = useState<string | null>(null);

  const set = (k: keyof ReportState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(prev => ({ ...prev, [k]: e.target.value }));
  const setVal = (k: keyof ReportState, v: string) => setD(prev => ({ ...prev, [k]: v }));

  const addUnit = () => {
    const u = newUnit();
    setD(prev => ({ ...prev, units: [...prev.units, u] }));
    setExpandedUnit(u.id);
  };
  const removeUnit = (id: string) => setD(prev => ({ ...prev, units: prev.units.filter(u => u.id !== id) }));
  const setUnit = (id: string, k: keyof SurveyUnit, v: string) =>
    setD(prev => ({ ...prev, units: prev.units.map(u => u.id === id ? { ...u, [k]: v } : u) }));

  const filtered = d.units.filter(u => filter === "all" || u.classification === filter);
  const class1 = d.units.filter(u => u.classification === "1");
  const class2 = d.units.filter(u => u.classification === "2");
  const class3 = d.units.filter(u => u.classification === "3");
  const totalArea = d.units.reduce((s, u) => s + (parseFloat(u.areaFt2) || 0), 0);
  const totalMeasurements = d.units.reduce((s, u) => s + (parseInt(u.requiredMeasurements) || 0), 0);

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">SURVEY UNIT CLASSIFICATION REPORT</h1>
        <p className="text-sm">MARSSIM NUREG-1575 §5.4 | {d.facilityName} — Docket {d.docketNumber} | Report No. {d.reportNumber}</p>
        <p className="text-sm">Survey Phase: {d.surveyPhase} | Prepared: {d.preparedBy} | Date: {d.reportDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Grid3x3 className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Survey Unit Classification Report</h1>
            </div>
            <p className="text-slate-400 text-sm">MARSSIM NUREG-1575 §5.4 — Class 1 / 2 / 3 Survey Unit Register</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">MARSSIM</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1575 §5.4</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">HSA-Based</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <div className="mt-4 p-3 bg-blue-950/40 border border-blue-800/50 rounded text-blue-300 text-xs flex gap-2">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span><strong>MARSSIM Classification:</strong> Class 1 = areas where contamination is likely; require most measurements and 100% scan coverage + WRS test. Class 2 = areas where contamination is less likely. Class 3 = areas expected to be uncontaminated (e.g., remote outdoor areas).</span>
        </div>

        {d.units.length > 0 && (
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Total Units", value: d.units.length, color: "text-white" },
              { label: "Class 1", value: class1.length, color: "text-red-400" },
              { label: "Class 2", value: class2.length, color: "text-yellow-400" },
              { label: "Class 3", value: class3.length, color: "text-green-400" },
            ].map(s => (
              <Card key={s.label} className="bg-slate-800/80 border-slate-700">
                <CardContent className="p-3 text-center">
                  <p className="text-xs text-slate-400">{s.label}</p>
                  <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        {d.units.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Card className="bg-slate-800/80 border-slate-700">
              <CardContent className="p-3 text-center">
                <p className="text-xs text-slate-400">Total Survey Area</p>
                <p className="text-xl font-bold text-white">{totalArea.toLocaleString()} ft²</p>
              </CardContent>
            </Card>
            <Card className="bg-slate-800/80 border-slate-700">
              <CardContent className="p-3 text-center">
                <p className="text-xs text-slate-400">Total Measurements Required</p>
                <p className="text-xl font-bold text-orange-400">{totalMeasurements.toLocaleString()}</p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Report Header Fields */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardHeader className="p-4 pb-2">
          <h3 className="font-semibold text-white flex items-center gap-2"><Layers className="h-4 w-4 text-orange-400" /> Report Information</h3>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><Label>Facility Name</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Docket Number</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Report Number</Label><Input value={d.reportNumber} onChange={set("reportNumber")} placeholder="SU-CLASS-2026-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><Label>Survey Phase</Label>
              <Select value={d.surveyPhase} onValueChange={v => setVal("surveyPhase", v)}>
                <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="scoping">Scoping</SelectItem>
                  <SelectItem value="characterization">Characterization</SelectItem>
                  <SelectItem value="final-status">Final Status Survey</SelectItem>
                  <SelectItem value="confirmatory">Confirmatory</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Report Date</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>HSA Report Reference</Label><Input value={d.hsaReference} onChange={set("hsaReference")} placeholder="HSA-2025-001, Rev. 2" className="bg-slate-800 border-slate-600 mt-1" /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><Label>Prepared By</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
          </div>
        </CardContent>
      </Card>

      {/* Background Reference */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardHeader className="p-4 pb-2">
          <h3 className="font-semibold text-white flex items-center gap-2"><MapPin className="h-4 w-4 text-orange-400" /> Background Reference Areas</h3>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-4">
          <div><Label>Background Description</Label><Textarea value={d.backgroundDescription} onChange={set("backgroundDescription")} rows={2} placeholder="Describe how background reference areas were selected per MARSSIM §4.4. Reference areas are unimpacted portions of the site or analogous off-site locations..." className="bg-slate-800 border-slate-600 mt-1" /></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><Label>Reference Area IDs</Label><Input value={d.referenceAreaIds} onChange={set("referenceAreaIds")} placeholder="REF-01, REF-02, REF-03" className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Background Concentration (mean)</Label><Input value={d.backgroundConc} onChange={set("backgroundConc")} placeholder="0.42 pCi/g Cs-137" className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Determination Method</Label><Input value={d.backgroundMethod} onChange={set("backgroundMethod")} placeholder="40 measurements, in-situ gamma spec" className="bg-slate-800 border-slate-600 mt-1" /></div>
          </div>
        </CardContent>
      </Card>

      {/* Survey Unit Register */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
          <h3 className="font-semibold text-white flex items-center gap-2"><BarChart3 className="h-4 w-4 text-orange-400" /> Survey Unit Register</h3>
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              {(["all","1","2","3"] as const).map(f => (
                <button key={f} onClick={() => setFilter(f)}
                  className={`text-xs px-2 py-1 rounded ${filter === f ? "bg-orange-600 text-white" : "bg-slate-700 text-slate-300 hover:bg-slate-600"}`}>
                  {f === "all" ? "All" : `Class ${f}`}
                </button>
              ))}
            </div>
            <Button onClick={addUnit} size="sm" className="bg-orange-600 hover:bg-orange-700">
              <Plus className="h-4 w-4 mr-1" /> Add Unit
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-3">
          {filtered.length === 0 && (
            <div className="text-center py-10 text-slate-500 border border-dashed border-slate-700 rounded-lg">
              {d.units.length === 0 ? "No survey units defined yet — click Add Unit to begin" : "No units match this filter"}
            </div>
          )}
          {filtered.map((u, idx) => {
            const req = CLASS_REQUIREMENTS[u.classification];
            const isExpanded = expandedUnit === u.id;
            return (
              <Card key={u.id} className={`border ${CLASS_COLORS[u.classification]}`}>
                <CardHeader className="p-3 cursor-pointer flex flex-row items-center justify-between"
                  onClick={() => setExpandedUnit(isExpanded ? null : u.id)}>
                  <div className="flex items-center gap-3">
                    <Badge className={`text-xs ${u.classification === "1" ? "bg-red-700" : u.classification === "2" ? "bg-yellow-700" : "bg-green-700"} text-white border-0`}>
                      Class {u.classification}
                    </Badge>
                    <div>
                      <span className="font-semibold text-white text-sm">{u.unitId || `Unit #${idx + 1}`}</span>
                      {u.building && <span className="text-slate-400 text-xs ml-2">{u.building} {u.room && `— ${u.room}`}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    {u.areaFt2 && <span>{parseFloat(u.areaFt2).toLocaleString()} ft²</span>}
                    {u.media && <span className="capitalize">{u.media}</span>}
                    <Button onClick={(e) => { e.stopPropagation(); removeUnit(u.id); }} size="sm" variant="ghost" className="text-red-400 hover:text-red-300 h-6 w-6 p-0">
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </CardHeader>
                {isExpanded && (
                  <CardContent className="px-3 pb-3 pt-0 space-y-3">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div><Label className="text-xs">Unit ID *</Label><Input value={u.unitId} onChange={e => setUnit(u.id, "unitId", e.target.value)} placeholder="SU-001" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                      <div><Label className="text-xs">Building</Label><Input value={u.building} onChange={e => setUnit(u.id, "building", e.target.value)} placeholder="Reactor Building" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                      <div><Label className="text-xs">Room / Area</Label><Input value={u.room} onChange={e => setUnit(u.id, "room", e.target.value)} placeholder="101" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                      <div><Label className="text-xs">Elevation</Label><Input value={u.elevation} onChange={e => setUnit(u.id, "elevation", e.target.value)} placeholder="El. 0 ft" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                    </div>
                    <div><Label className="text-xs">Description</Label><Input value={u.description} onChange={e => setUnit(u.id, "description", e.target.value)} placeholder="Reactor building floor — concrete" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <div><Label className="text-xs">Media</Label>
                        <Select value={u.media} onValueChange={v => setUnit(u.id, "media", v)}>
                          <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>{MEDIA_OPTIONS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label className="text-xs">Area (ft²)</Label><Input value={u.areaFt2} onChange={e => setUnit(u.id, "areaFt2", e.target.value)} placeholder="1500" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                      <div><Label className="text-xs">Classification</Label>
                        <Select value={u.classification} onValueChange={v => setUnit(u.id, "classification", v as "1"|"2"|"3")}>
                          <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Class 1 — Likely Contaminated</SelectItem>
                            <SelectItem value="2">Class 2 — Less Likely</SelectItem>
                            <SelectItem value="3">Class 3 — Unlikely / Clean</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label className="text-xs">Classification Basis (HSA-derived)</Label><Textarea value={u.classificationBasis} onChange={e => setUnit(u.id, "classificationBasis", e.target.value)} rows={2} placeholder="Classified as Class 1 based on: historical records showing process piping contamination, previous survey data above DCGL_EW, and HSA report section 4.2..." className="bg-slate-900 border-slate-600 mt-1 text-xs" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div><Label className="text-xs">Potential Contamination / AOPCs</Label><Input value={u.potentialContamination} onChange={e => setUnit(u.id, "potentialContamination", e.target.value)} placeholder="Fixed beta/gamma contamination from reactor coolant" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                      <div><Label className="text-xs">Radionuclides of Concern</Label><Input value={u.radionuclides} onChange={e => setUnit(u.id, "radionuclides", e.target.value)} placeholder="Cs-137, Co-60" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div><Label className="text-xs">DCGL_EW</Label><Input value={u.dcglEW} onChange={e => setUnit(u.id, "dcglEW", e.target.value)} placeholder="8300" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                      <div><Label className="text-xs">Units</Label>
                        <Select value={u.dcglUnits} onValueChange={v => setUnit(u.id, "dcglUnits", v)}>
                          <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>{["dpm/100cm²","pCi/g","Bq/kg","µR/hr"].map(u2 => <SelectItem key={u2} value={u2}>{u2}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label className="text-xs">Static Measurements (n)</Label><Input value={u.requiredMeasurements} onChange={e => setUnit(u.id, "requiredMeasurements", e.target.value)} placeholder={req.n} className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                      <div><Label className="text-xs">Status</Label>
                        <Select value={u.status} onValueChange={v => setUnit(u.id, "status", v)}>
                          <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="open">Open — Not yet surveyed</SelectItem>
                            <SelectItem value="in-progress">In Progress</SelectItem>
                            <SelectItem value="pass">Passed — Compliant</SelectItem>
                            <SelectItem value="fail">Failed — Remediation required</SelectItem>
                            <SelectItem value="remediated">Remediated — Re-survey pending</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {/* Auto-populated requirements box */}
                    <div className={`p-2 rounded text-xs grid grid-cols-3 gap-2 border ${CLASS_COLORS[u.classification]}`}>
                      <div><span className="text-slate-400">MARSSIM Requirements (Class {u.classification}):</span></div>
                      <div><strong className="text-white">Scan:</strong> <span>{req.scan}</span></div>
                      <div><strong className="text-white">Test:</strong> <span>{req.test}</span></div>
                    </div>
                    <div><Label className="text-xs">Notes</Label><Input value={u.notes} onChange={e => setUnit(u.id, "notes", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </CardContent>
      </Card>

      {/* Signature Block */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <h3 className="font-semibold text-white mb-3">Approval Signatures</h3>
          <p className="text-xs text-slate-400 mb-4">This Survey Unit Classification Report has been prepared in accordance with MARSSIM (NUREG-1575) §5.4 and is approved for use in planning the {d.surveyPhase || "final status"} survey campaign.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["Prepared By / HP Surveyor", "Reviewed By / QA", "Approved By / RP Manager"].map(role => (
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
