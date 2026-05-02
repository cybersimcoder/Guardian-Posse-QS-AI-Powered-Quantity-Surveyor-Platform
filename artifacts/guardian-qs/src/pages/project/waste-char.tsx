/**
 * Waste Characterization Report — 10 CFR 61 Analysis
 *
 * Required before any LLRW shipment to a licensed disposal facility.
 * Determines Class A / B / C / GTCC classification for each waste stream.
 * Disposal facilities (EnergySolutions, US Ecology, etc.) require this report
 * before accepting waste.
 *
 * References:
 *   - 10 CFR 61.55 — Waste Classification
 *   - 10 CFR 61.56 — Waste Characteristics
 *   - NRC Branch Technical Position on Waste Classification (Rev. 1, 1983 + 1995 update)
 *   - NUREG-1780 — Low-Level Waste Classification, Waste Characteristics, and Waste Forms
 *   - NUREG-1757 Vol. 2 §7 — Waste Minimization and Waste Management
 *   - 10 CFR 20.2001–20.2006 — Requirements for License Termination
 */

import { useState, useMemo } from "react";
import { useParams } from "wouter";
import { HubAutoFill } from "@/components/HubAutoFill";
import { RegContextPanel } from "@/components/RegContextPanel";
import {
  Trash2, Printer, Plus, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Info, AlertTriangle, FileText, FlaskConical, BarChart3, Layers,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

// 10 CFR 61.55 Table 1 — Short-lived nuclides concentration limits (Ci/m³ or Ci/g)
// Table 2 — Long-lived nuclides limits
const CFR61_LIMITS: Record<string, { classA: number; classB: number | null; classC: number | null; units: string; table: string }> = {
  "H-3":    { classA: 40,    classB: null, classC: null, units: "Ci/m³", table: "Table 1" },
  "C-14":   { classA: 0.8,   classB: null, classC: null, units: "Ci/m³", table: "Table 1" },
  "Co-60":  { classA: 700,   classB: null, classC: null, units: "Ci/m³", table: "Table 1" },
  "Ni-63":  { classA: 3.5,   classB: 70,  classC: 700,  units: "Ci/m³", table: "Table 1" },
  "Sr-90":  { classA: 0.04,  classB: 150, classC: 7000, units: "Ci/m³", table: "Table 1" },
  "Cs-137": { classA: 1,     classB: 44,  classC: 4600, units: "Ci/m³", table: "Table 1" },
  "Tc-99":  { classA: 0.3,   classB: null, classC: null, units: "Ci/m³", table: "Table 2" },
  "I-129":  { classA: 0.008, classB: null, classC: null, units: "Ci/m³", table: "Table 2" },
  "C-14 (in activated metal)": { classA: 8, classB: null, classC: null, units: "Ci/m³", table: "Table 2" },
  "Ni-59":  { classA: 220,   classB: null, classC: null, units: "Ci/m³", table: "Table 2" },
  "Nb-94":  { classA: 0.02,  classB: null, classC: null, units: "Ci/m³", table: "Table 2" },
  "Am-241": { classA: 10,    classB: null, classC: null, units: "nCi/g", table: "Table 2" },
  "Pu-239": { classA: 100,   classB: null, classC: null, units: "nCi/g", table: "Table 2" },
};

interface WasteNuclide {
  nuclide: string; activity: string; units: string; basis: string;
}

interface WasteStream {
  id: string;
  streamId: string;
  description: string;
  physicalForm: string;
  container: string;
  volume: string;
  volumeUnits: string;
  mass: string;
  generator: string;
  nuclides: WasteNuclide[];
  determinedClass: "A" | "B" | "C" | "GTCC" | "Free-Release" | "";
  classBasis: string;
  scalingFactorMethod: string;
  disposalFacility: string;
  shipmentReady: boolean;
  notes: string;
}

interface WCRState {
  facilityName: string; docketNumber: string; reportNumber: string;
  reportDate: string; revision: string; preparedBy: string;
  reviewedBy: string; approvedBy: string; licenseeName: string;
  generationActivity: string; generationPeriod: string;
  characterizationMethod: string; labName: string; labAccreditation: string;
  scalingFactorReport: string; qcMethod: string;
  wasteStreams: WasteStream[];
  certificationStatement: string; signatoryName: string;
  signatoryTitle: string; signatoryDate: string;
}

const newStream = (): WasteStream => ({
  id: crypto.randomUUID(), streamId: "", description: "", physicalForm: "dry active waste",
  container: "Drum 55-gal", volume: "", volumeUnits: "ft³", mass: "",
  generator: "", nuclides: [{ nuclide: "Cs-137", activity: "", units: "Ci/m³", basis: "" }],
  determinedClass: "", classBasis: "", scalingFactorMethod: "direct-measurement",
  disposalFacility: "", shipmentReady: false, notes: "",
});

const defaultState: WCRState = {
  facilityName: "", docketNumber: "", reportNumber: "", reportDate: "",
  revision: "0", preparedBy: "", reviewedBy: "", approvedBy: "", licenseeName: "",
  generationActivity: "", generationPeriod: "", characterizationMethod: "",
  labName: "", labAccreditation: "", scalingFactorReport: "", qcMethod: "",
  wasteStreams: [],
  certificationStatement: "", signatoryName: "", signatoryTitle: "", signatoryDate: "",
};

const CLASS_COLORS: Record<string, string> = {
  "A":            "bg-green-900/40 border-green-700/50 text-green-300",
  "B":            "bg-yellow-900/40 border-yellow-700/50 text-yellow-300",
  "C":            "bg-orange-900/40 border-orange-700/50 text-orange-300",
  "GTCC":         "bg-red-900/40 border-red-700/50 text-red-300",
  "Free-Release": "bg-slate-800 border-slate-600 text-slate-300",
  "":             "bg-slate-800/40 border-slate-700 text-slate-400",
};

const SECTIONS = [
  { id: "admin",   label: "1. Administrative Information",         reg: "10 CFR 61.55" },
  { id: "method",  label: "2. Characterization Methods",           reg: "NRC BTP Waste Classification §2" },
  { id: "streams", label: "3. Waste Stream Classification",        reg: "10 CFR 61.55 Tables 1 & 2" },
  { id: "summary", label: "4. Summary & Certification",           reg: "10 CFR 61.56" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: WCRState): boolean {
  switch (id) {
    case "admin":   return [d.facilityName, d.docketNumber, d.preparedBy, d.reportDate].every(f);
    case "method":  return [d.characterizationMethod, d.labName, d.scalingFactorReport].every(f);
    case "streams": return d.wasteStreams.length > 0 && d.wasteStreams.every(s => s.determinedClass !== "");
    case "summary": return [d.signatoryName, d.signatoryTitle, d.signatoryDate].every(f);
    default:        return false;
  }
}

export default function WasteChar() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<WCRState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });
  const [expandedStream, setExpandedStream] = useState<string | null>(null);

  const set = (k: keyof WCRState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof WCRState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const addStream = () => { const s = newStream(); setD(p => ({ ...p, wasteStreams: [...p.wasteStreams, s] })); setExpandedStream(s.id); };
  const removeStream = (id: string) => setD(p => ({ ...p, wasteStreams: p.wasteStreams.filter(s => s.id !== id) }));
  const setStream = (id: string, k: keyof WasteStream, v: any) =>
    setD(p => ({ ...p, wasteStreams: p.wasteStreams.map(s => s.id === id ? { ...s, [k]: v } : s) }));
  const addNuclide = (sid: string) =>
    setD(p => ({ ...p, wasteStreams: p.wasteStreams.map(s => s.id === sid ? { ...s, nuclides: [...s.nuclides, { nuclide: "", activity: "", units: "Ci/m³", basis: "" }] } : s) }));
  const setNuclide = (sid: string, idx: number, k: keyof WasteNuclide, v: string) =>
    setD(p => ({ ...p, wasteStreams: p.wasteStreams.map(s => s.id === sid ? { ...s, nuclides: s.nuclides.map((n, i) => i === idx ? { ...n, [k]: v } : n) } : s) }));
  const removeNuclide = (sid: string, idx: number) =>
    setD(p => ({ ...p, wasteStreams: p.wasteStreams.map(s => s.id === sid ? { ...s, nuclides: s.nuclides.filter((_, i) => i !== idx) } : s) }));

  const [hubApplied, setHubApplied] = useState(0);
  const applyHub = (hub: import("@/hooks/useProjectHub").ProjectHub) => {
    setD(p => ({
      ...p,
      facilityName:    hub.facilityName     || p.facilityName,
      docketNumber:    hub.docketNumber     || p.docketNumber,
      licenseeName:    hub.licenseeName     || hub.clientOrg || p.licenseeName,
      preparedBy:      hub.rpsName          || p.preparedBy,
    }));
    setHubApplied(p => p + 1);
  };

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  const classCounts = useMemo(() => {
    const counts: Record<string, number> = { A: 0, B: 0, C: 0, GTCC: 0, "Free-Release": 0 };
    d.wasteStreams.forEach(s => { if (s.determinedClass) counts[s.determinedClass] = (counts[s.determinedClass] || 0) + 1; });
    return counts;
  }, [d.wasteStreams]);

  const totalVolume = d.wasteStreams.reduce((sum, s) => sum + (parseFloat(s.volume) || 0), 0);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">WASTE CHARACTERIZATION REPORT — 10 CFR 61 CLASSIFICATION</h1>
        <p className="text-sm">{d.facilityName} — Docket {d.docketNumber} | Report {d.reportNumber} Rev. {d.revision}</p>
        <p className="text-sm">Prepared: {d.preparedBy} | Date: {d.reportDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Trash2 className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Waste Characterization Report</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 61.55 — Low-Level Radioactive Waste Classification</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 61.55</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Class A/B/C/GTCC</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NRC BTP</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        {d.wasteStreams.length > 0 && (
          <div className="mt-4 grid grid-cols-3 md:grid-cols-6 gap-3">
            {[
              { label: "Class A", value: classCounts.A, color: "text-green-400" },
              { label: "Class B", value: classCounts.B, color: "text-yellow-400" },
              { label: "Class C", value: classCounts.C, color: "text-orange-400" },
              { label: "GTCC", value: classCounts.GTCC, color: "text-red-400" },
              { label: "Free-Release", value: classCounts["Free-Release"], color: "text-slate-300" },
              { label: "Total Vol. (ft³)", value: totalVolume.toFixed(0), color: "text-white" },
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

        <Card className="mt-3 bg-amber-900/30 border border-amber-700/40">
          <CardContent className="p-3 text-amber-200 text-xs flex gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>GTCC waste cannot be disposed of at commercial LLRW facilities — it requires NRC approval per 10 CFR 61.55(a)(2)(iv) and DOE acceptance. Identify GTCC streams early in decommissioning planning.</span>
          </CardContent>
        </Card>
      </div>

      <HubAutoFill
        onApply={applyHub}
        fields={["Facility Name", "Docket No.", "Licensee", "Prepared By"]}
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
                <Trash2 className={`h-5 w-5 ${done ? "text-green-400" : "text-orange-400"}`} />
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
                      <div><Label>Licensee Legal Name</Label><Input value={d.licenseeName} onChange={set("licenseeName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Report Number</Label><Input value={d.reportNumber} onChange={set("reportNumber")} placeholder="WCR-2026-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Date *</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Revision</Label><Input value={d.revision} onChange={set("revision")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Waste Generation Activity</Label><Input value={d.generationActivity} onChange={set("generationActivity")} placeholder="Decommissioning of Reactor Building interior structures — concrete scarification and steel component removal" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Waste Generation Period</Label><Input value={d.generationPeriod} onChange={set("generationPeriod")} placeholder="January 2026 — March 2026" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "method" && (
                  <>
                    <div><Label>Characterization Method *</Label>
                      <Select value={d.characterizationMethod} onValueChange={v => setVal("characterizationMethod", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select primary method..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="direct-measurement">Direct Measurement — gamma spec and radiochemical analysis of representative samples</SelectItem>
                          <SelectItem value="scaling-factors">Scaling Factors — ratio of difficult-to-measure nuclides to key nuclide from process knowledge</SelectItem>
                          <SelectItem value="process-knowledge">Process Knowledge — operational history and records review</SelectItem>
                          <SelectItem value="combination">Combination — scaling factors validated by direct measurement</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Laboratory Name *</Label><Input value={d.labName} onChange={set("labName")} placeholder="XYZ Analytical Services" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Lab Accreditation</Label><Input value={d.labAccreditation} onChange={set("labAccreditation")} placeholder="DOECAP-assessed; NELAP-accredited; Cert. No. 12345" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Scaling Factor Report Reference *</Label><Input value={d.scalingFactorReport} onChange={set("scalingFactorReport")} placeholder="Site-Specific Scaling Factor Study, Rept. SF-2025-001, Rev. 2 — derived from 180 activated metal samples" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>QC / Data Validation Method</Label><Input value={d.qcMethod} onChange={set("qcMethod")} placeholder="10% duplicate samples; matrix spikes; blank analysis; results validated per DOECAP protocol" className="bg-slate-800 border-slate-600 mt-1" /></div>

                    <div className="mt-2">
                      <h4 className="text-sm font-semibold text-slate-300 mb-2">10 CFR 61.55 Classification Limits — Quick Reference</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-slate-400 border border-slate-700 rounded">
                          <thead><tr className="bg-slate-800 text-slate-300">
                            <th className="p-2 text-left">Nuclide</th><th className="p-2">Table</th><th className="p-2">Class A</th><th className="p-2">Class B</th><th className="p-2">Class C</th><th className="p-2">Units</th>
                          </tr></thead>
                          <tbody>{Object.entries(CFR61_LIMITS).map(([nuc, lims]) => (
                            <tr key={nuc} className="border-t border-slate-800">
                              <td className="p-2 font-mono text-white">{nuc}</td>
                              <td className="p-2 text-center">{lims.table}</td>
                              <td className="p-2 text-center text-green-400">{lims.classA}</td>
                              <td className="p-2 text-center text-yellow-400">{lims.classB ?? "—"}</td>
                              <td className="p-2 text-center text-orange-400">{lims.classC ?? "—"}</td>
                              <td className="p-2 text-center">{lims.units}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">Source: 10 CFR 61.55 Tables 1 & 2. If &gt; Class C limit: GTCC — requires NRC approval and DOE acceptance.</p>
                    </div>
                  </>
                )}

                {sec.id === "streams" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Add each discrete waste stream and determine its 10 CFR 61 classification</p>
                      <Button onClick={addStream} size="sm" className="bg-orange-600 hover:bg-orange-700"><Plus className="h-4 w-4 mr-1" /> Add Stream</Button>
                    </div>
                    {d.wasteStreams.length === 0 && (
                      <div className="text-center py-8 text-slate-500 border border-dashed border-slate-700 rounded-lg">No waste streams added yet</div>
                    )}
                    {d.wasteStreams.map((s, idx) => (
                      <Card key={s.id} className={`border ${CLASS_COLORS[s.determinedClass] || CLASS_COLORS[""]}`}>
                        <CardHeader className="p-3 cursor-pointer flex flex-row items-center justify-between"
                          onClick={() => setExpandedStream(expandedStream === s.id ? null : s.id)}>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-semibold text-orange-400">Stream #{idx + 1}</span>
                            {s.streamId && <span className="text-white text-sm">{s.streamId}</span>}
                            {s.determinedClass && <Badge className={`text-xs ${s.determinedClass === "GTCC" ? "bg-red-700" : s.determinedClass === "C" ? "bg-orange-700" : s.determinedClass === "B" ? "bg-yellow-700" : s.determinedClass === "A" ? "bg-green-700" : "bg-slate-600"} text-white border-0`}>Class {s.determinedClass}</Badge>}
                          </div>
                          <Button onClick={e => { e.stopPropagation(); removeStream(s.id); }} size="sm" variant="ghost" className="text-red-400 hover:text-red-300"><Trash2 className="h-4 w-4" /></Button>
                        </CardHeader>
                        {expandedStream === s.id && (
                          <CardContent className="px-3 pb-3 pt-0 space-y-3">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                              <div><Label className="text-xs">Stream ID</Label><Input value={s.streamId} onChange={e => setStream(s.id, "streamId", e.target.value)} placeholder="WS-001" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                              <div><Label className="text-xs">Physical Form</Label>
                                <Select value={s.physicalForm} onValueChange={v => setStream(s.id, "physicalForm", v)}>
                                  <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue /></SelectTrigger>
                                  <SelectContent>{["dry active waste","concrete rubble","metal scrap","resin/filter media","soil","liquid","compacted waste","activated metal","contaminated equipment"].map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
                                </Select>
                              </div>
                              <div><Label className="text-xs">Container</Label><Input value={s.container} onChange={e => setStream(s.id, "container", e.target.value)} placeholder="B-25 box" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                              <div><Label className="text-xs">Volume</Label><Input value={s.volume} onChange={e => setStream(s.id, "volume", e.target.value)} placeholder="500" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                            </div>
                            <div><Label className="text-xs">Description</Label><Input value={s.description} onChange={e => setStream(s.id, "description", e.target.value)} placeholder="Contaminated concrete rubble from reactor building floor scarification" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>

                            <div>
                              <div className="flex items-center justify-between mb-2">
                                <Label className="text-xs">Radionuclide Inventory (per 10 CFR 61.55)</Label>
                                <Button onClick={() => addNuclide(s.id)} size="sm" variant="ghost" className="text-orange-400 h-6 text-xs"><Plus className="h-3 w-3 mr-1" />Add</Button>
                              </div>
                              {s.nuclides.map((n, ni) => (
                                <div key={ni} className="grid grid-cols-4 gap-2 mb-2 items-end">
                                  <div><Label className="text-xs">Nuclide</Label>
                                    <Select value={n.nuclide} onValueChange={v => setNuclide(s.id, ni, "nuclide", v)}>
                                      <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-8"><SelectValue placeholder="Select..." /></SelectTrigger>
                                      <SelectContent>{Object.keys(CFR61_LIMITS).map(nuc => <SelectItem key={nuc} value={nuc}>{nuc}</SelectItem>)}</SelectContent>
                                    </Select>
                                  </div>
                                  <div><Label className="text-xs">Activity</Label><Input value={n.activity} onChange={e => setNuclide(s.id, ni, "activity", e.target.value)} placeholder="0.45" className="bg-slate-900 border-slate-600 mt-1 text-xs h-8" /></div>
                                  <div><Label className="text-xs">Units</Label>
                                    <Select value={n.units} onValueChange={v => setNuclide(s.id, ni, "units", v)}>
                                      <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-8"><SelectValue /></SelectTrigger>
                                      <SelectContent>{["Ci/m³","nCi/g","µCi/cm³","Bq/g"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                                    </Select>
                                  </div>
                                  <Button onClick={() => removeNuclide(s.id, ni)} size="sm" variant="ghost" className="text-red-400 h-8 mt-5"><Trash2 className="h-3 w-3" /></Button>
                                </div>
                              ))}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div><Label className="text-xs">Determined Classification *</Label>
                                <Select value={s.determinedClass} onValueChange={v => setStream(s.id, "determinedClass", v)}>
                                  <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-sm"><SelectValue placeholder="Select..." /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="A">Class A — below Class A limits</SelectItem>
                                    <SelectItem value="B">Class B — above Class A, below Class B</SelectItem>
                                    <SelectItem value="C">Class C — above Class B, below Class C</SelectItem>
                                    <SelectItem value="GTCC">GTCC — above Class C limits; requires NRC/DOE</SelectItem>
                                    <SelectItem value="Free-Release">Free-Release — below all regulatory limits</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div><Label className="text-xs">Disposal Facility</Label><Input value={s.disposalFacility} onChange={e => setStream(s.id, "disposalFacility", e.target.value)} placeholder="EnergySolutions, Clive UT" className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                            </div>
                            <div><Label className="text-xs">Classification Basis / Sum-of-Fractions Calculation</Label><Textarea value={s.classBasis} onChange={e => setStream(s.id, "classBasis", e.target.value)} rows={2} placeholder="SOF = [Cs-137]/1.0 + [Sr-90]/0.04 = 0.45 + 0.12 = 0.57 < 1.0 → Class A. Dominant nuclide: Cs-137 at 0.45 Ci/m³ (Class A limit: 1 Ci/m³)..." className="bg-slate-900 border-slate-600 mt-1 text-xs" /></div>
                          </CardContent>
                        )}
                      </Card>
                    ))}
                  </>
                )}

                {sec.id === "summary" && (
                  <>
                    {d.wasteStreams.length > 0 && (
                      <div className="p-3 bg-slate-800 rounded text-sm space-y-1 mb-2">
                        <p className="text-slate-300 font-semibold mb-2">Waste Classification Summary</p>
                        {Object.entries(classCounts).filter(([, v]) => v > 0).map(([cls, cnt]) => (
                          <div key={cls} className="flex justify-between"><span className="text-slate-400">Class {cls}:</span><strong className="text-white">{cnt} stream{cnt > 1 ? "s" : ""}</strong></div>
                        ))}
                        <div className="flex justify-between border-t border-slate-700 pt-1 mt-1"><span className="text-slate-400">Total Volume:</span><strong className="text-white">{totalVolume.toFixed(1)} ft³</strong></div>
                      </div>
                    )}
                    <div className="p-3 bg-slate-800 rounded text-sm text-slate-300">
                      I certify that the waste characterization information provided in this report is accurate and complete, and that the waste streams described have been classified in accordance with 10 CFR 61.55 using approved characterization methods. The waste meets the applicable waste characteristics requirements of 10 CFR 61.56.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Signatory Name *</Label><Input value={d.signatoryName} onChange={set("signatoryName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Signatory Title *</Label><Input value={d.signatoryTitle} onChange={set("signatoryTitle")} placeholder="Radiation Protection Manager" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Signature Date *</Label><Input type="date" value={d.signatoryDate} onChange={set("signatoryDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
                      <div><div className="border-b border-slate-600 h-10 mt-4" /><p className="text-xs text-slate-500 mt-1">Signature</p></div>
                    </div>
                  </>
                )}

              </CardContent>
            )}
          </Card>
        );
      })}

      <RegContextPanel pageContext="waste" title="DOE Radioactive Waste Management Regs" />
    </div>
  );
}
