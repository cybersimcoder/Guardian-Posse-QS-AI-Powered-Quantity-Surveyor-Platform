/**
 * License Termination Readiness Checklist
 *
 * Review-ready checklist mapping to every 10 CFR 20.1402/20.1403 requirement
 * and NUREG-1757 Vol. 2 Rev. 1 Staff Review Plan (SRP) criteria.
 *
 * NRC staff use this framework when reviewing an LTP. Licensees can use this
 * checklist to perform a self-assessment before submitting to NRC.
 *
 * References:
 *   - 10 CFR 20.1401–20.1403 — Radiological Criteria for License Termination
 *   - NUREG-1757 Vol. 2 Rev. 1 — Consolidated Decommissioning Guidance
 *   - NUREG-1575 (MARSSIM) — Multi-Agency Radiation Survey and Site Investigation Manual
 *   - SECY-02-0136 — NRC License Termination Review Process
 */

import { useState } from "react";
import {
  CheckSquare, Printer, Info, AlertTriangle, CheckCircle2,
  X, Minus, FileText, Shield,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

type Status = "yes" | "no" | "na" | "partial" | "";

interface CheckItem {
  id: string;
  category: string;
  ref: string;
  criterion: string;
  status: Status;
  documentRef: string;
  notes: string;
}

const CHECKLIST: Omit<CheckItem, "status" | "documentRef" | "notes">[] = [
  // 1. Regulatory Framework
  { id: "1.1",  category: "Regulatory Framework",      ref: "10 CFR 20.1401(a)",        criterion: "License termination is for a facility that is no longer authorized to receive, possess, or use licensed material" },
  { id: "1.2",  category: "Regulatory Framework",      ref: "10 CFR 20.1402",            criterion: "Licensee has selected unrestricted use release option OR has justified restricted use per 10 CFR 20.1403" },
  { id: "1.3",  category: "Regulatory Framework",      ref: "10 CFR 50.82(a)(9)",        criterion: "License Termination Plan (LTP) submitted to NRC ≥12 months before anticipated termination date" },
  { id: "1.4",  category: "Regulatory Framework",      ref: "10 CFR 50.75",              criterion: "Decommissioning funding is adequate; Financial Assurance Status Report submitted and current" },
  { id: "1.5",  category: "Regulatory Framework",      ref: "10 CFR 50.82(a)(9)(ii)(I)", criterion: "LTP was made available for public inspection; public comment opportunity provided" },
  // 2. Site Characterization
  { id: "2.1",  category: "Site Characterization",     ref: "NUREG-1575 §3–4",           criterion: "Historical Site Assessment (HSA) completed and documented" },
  { id: "2.2",  category: "Site Characterization",     ref: "MARSSIM §4",                criterion: "HSA identifies all areas of potential concern (AOPCs) and potential contamination pathways" },
  { id: "2.3",  category: "Site Characterization",     ref: "MARSSIM §4.3",              criterion: "All radionuclides of concern identified with activity inventory estimates" },
  { id: "2.4",  category: "Site Characterization",     ref: "NUREG-1757 §4.2",           criterion: "Scoping and characterization surveys completed and documented" },
  { id: "2.5",  category: "Site Characterization",     ref: "MARSSIM §5",                criterion: "Survey Unit Classification Report prepared; Class 1/2/3 assignments documented with HSA basis" },
  // 3. DCGL Selection
  { id: "3.1",  category: "DCGL Selection & Dose",     ref: "10 CFR 20.1402",            criterion: "DCGL_EW derived such that dose does not exceed 25 mrem/yr (unrestricted) or 25 mrem/yr + institutional controls (restricted)" },
  { id: "3.2",  category: "DCGL Selection & Dose",     ref: "NUREG-1757 §4.4",           criterion: "Dose model and scenario selection documented; all significant pathways included" },
  { id: "3.3",  category: "DCGL Selection & Dose",     ref: "MARSSIM §5.5",              criterion: "DCGL_EMDC (elevated area) criteria defined per MARSSIM Table 5.3" },
  { id: "3.4",  category: "DCGL Selection & Dose",     ref: "NUREG-1757 §4.4.4",         criterion: "Sum-of-Fractions applied where multiple radionuclides contribute to dose" },
  { id: "3.5",  category: "DCGL Selection & Dose",     ref: "10 CFR 20.1403(c)",         criterion: "For restricted release: institutional controls identified; demonstrated sustainable long-term" },
  // 4. Remediation
  { id: "4.1",  category: "Remediation",               ref: "NUREG-1757 §5",             criterion: "Remediation scope fully documented; all above-DCGL areas addressed" },
  { id: "4.2",  category: "Remediation",               ref: "10 CFR 20.1101",            criterion: "ALARA review conducted for all remediation activities; ALARA records maintained" },
  { id: "4.3",  category: "Remediation",               ref: "10 CFR 61",                 criterion: "All LLRW waste streams properly classified, manifested, and disposed of at licensed facility" },
  { id: "4.4",  category: "Remediation",               ref: "NUREG-1757 §5.3",           criterion: "Remediation verification surveys confirm results at or below DCGL for each remediated area" },
  { id: "4.5",  category: "Remediation",               ref: "10 CFR 20.1201",            criterion: "Occupational dose records from all D&D activities maintained per 10 CFR 20.2106" },
  // 5. Final Status Survey
  { id: "5.1",  category: "Final Status Survey",       ref: "MARSSIM §6",                criterion: "Survey Plan prepared and approved before FSS campaign; DQO process documented" },
  { id: "5.2",  category: "Final Status Survey",       ref: "MARSSIM §5.5.1",            criterion: "Statistical performance goals (α = β = 0.05, LBGR = 50% DCGL_EW) documented for each survey unit" },
  { id: "5.3",  category: "Final Status Survey",       ref: "MARSSIM §6.6",              criterion: "Systematic sampling design used; grid spacing and scan coverage documented per class" },
  { id: "5.4",  category: "Final Status Survey",       ref: "MARSSIM §7.4",              criterion: "All instruments calibrated, source-checked, and within calibration; MDC ≤ 10% DCGL_EW" },
  { id: "5.5",  category: "Final Status Survey",       ref: "MARSSIM §8",                criterion: "Background reference areas established; reference data meets independence and representativeness criteria" },
  { id: "5.6",  category: "Final Status Survey",       ref: "MARSSIM §8.5",              criterion: "WRS test (Class 1) or Sign test (Class 2/3) applied to all survey units; all units pass at specified α" },
  { id: "5.7",  category: "Final Status Survey",       ref: "MARSSIM §8.5.4",            criterion: "Hot-spot criteria applied; no single measurement exceeds DCGL_EMDC" },
  { id: "5.8",  category: "Final Status Survey",       ref: "NUREG-1757 §6",             criterion: "Final Status Survey Report (FSSR) prepared per NUREG-1757 Vol. 2 format" },
  // 6. Data Quality
  { id: "6.1",  category: "Data Quality & QA/QC",      ref: "EPA QA/G-4",                criterion: "DQO process documented for all survey phases; 7 steps completed" },
  { id: "6.2",  category: "Data Quality & QA/QC",      ref: "MARSSIM §7.2",              criterion: "QC measurements collected at ≥10% frequency; precision and accuracy documented" },
  { id: "6.3",  category: "Data Quality & QA/QC",      ref: "10 CFR 50 App. B",          criterion: "Qualified personnel performed surveys; qualifications documented" },
  { id: "6.4",  category: "Data Quality & QA/QC",      ref: "NUREG-1757 §6.5",           criterion: "Laboratory analytical data validated; DOECAP or equivalent-accredited laboratory used" },
  { id: "6.5",  category: "Data Quality & QA/QC",      ref: "MARSSIM §9",                criterion: "Data assessment identifies and addresses any anomalous data; outlier policy applied" },
  // 7. Documentation
  { id: "7.1",  category: "Documentation & Records",   ref: "10 CFR 50.75(g)",           criterion: "Decommissioning records retained; site use restriction records filed with NRC and local government" },
  { id: "7.2",  category: "Documentation & Records",   ref: "10 CFR 50.82(a)(9)(ii)",    criterion: "All 10 required LTP sections completed and submitted to NRC" },
  { id: "7.3",  category: "Documentation & Records",   ref: "NUREG-1757 §6",             criterion: "FSSR contains all required appendices: survey unit maps, data tables, statistical test worksheets" },
  { id: "7.4",  category: "Documentation & Records",   ref: "10 CFR 20.2006",            criterion: "License termination application submitted per 10 CFR 20.2001 and 20.2006" },
  { id: "7.5",  category: "Documentation & Records",   ref: "10 CFR 50.75(g)",           criterion: "Long-term surveillance records plan filed (restricted release sites)" },
  // 8. NRC Inspection Readiness
  { id: "8.1",  category: "NRC Inspection Readiness",  ref: "NRC IP 36801",              criterion: "License termination inspection items addressed; facility accessible for NRC inspection" },
  { id: "8.2",  category: "NRC Inspection Readiness",  ref: "NRC SRP NUREG-1757",        criterion: "Self-assessment conducted using NRC staff review plan criteria" },
  { id: "8.3",  category: "NRC Inspection Readiness",  ref: "10 CFR 2.1001",             criterion: "All open NRC commitments, orders, and license conditions either resolved or addressed in LTP" },
  { id: "8.4",  category: "NRC Inspection Readiness",  ref: "10 CFR 50.91",              criterion: "No significant hazards consideration pending; any LAR associated with LTP approved or resolved" },
  { id: "8.5",  category: "NRC Inspection Readiness",  ref: "SECY-02-0136",              criterion: "NRC project manager engaged; pre-application meetings held to discuss open items" },
];

const CATEGORIES = [...new Set(CHECKLIST.map(c => c.category))];

const STATUS_CONFIG: Record<Status, { icon: typeof CheckCircle2; color: string; label: string }> = {
  yes:     { icon: CheckCircle2,  color: "text-green-400",  label: "Yes / Complete" },
  partial: { icon: Minus,         color: "text-yellow-400", label: "Partial / In Progress" },
  no:      { icon: X,             color: "text-red-400",    label: "No / Not Complete" },
  na:      { icon: Minus,         color: "text-slate-400",  label: "N/A" },
  "":      { icon: AlertTriangle, color: "text-slate-600",  label: "Not Reviewed" },
};

export default function LTChecklist() {
  const [items, setItems] = useState<CheckItem[]>(
    CHECKLIST.map(c => ({ ...c, status: "" as Status, documentRef: "", notes: "" }))
  );
  const [facilityName, setFacilityName] = useState("");
  const [docketNumber, setDocketNumber] = useState("");
  const [assessorName, setAssessorName] = useState("");
  const [assessmentDate, setAssessmentDate] = useState("");
  const [expandedCategory, setExpandedCategory] = useState<string | null>(CATEGORIES[0]);
  const [filterStatus, setFilterStatus] = useState<Status | "all">("all");

  const setStatus = (id: string, status: Status) =>
    setItems(prev => prev.map(i => i.id === id ? { ...i, status } : i));
  const setDocRef = (id: string, v: string) =>
    setItems(prev => prev.map(i => i.id === id ? { ...i, documentRef: v } : i));
  const setNotes = (id: string, v: string) =>
    setItems(prev => prev.map(i => i.id === id ? { ...i, notes: v } : i));

  const total = items.length;
  const completed = items.filter(i => i.status === "yes" || i.status === "na").length;
  const partials = items.filter(i => i.status === "partial").length;
  const gaps = items.filter(i => i.status === "no").length;
  const notReviewed = items.filter(i => i.status === "").length;
  const pct = Math.round((completed / total) * 100);

  const readyForSubmission = gaps === 0 && notReviewed === 0 && partials === 0;

  const filtered = filterStatus === "all" ? items : items.filter(i => i.status === filterStatus);

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">LICENSE TERMINATION READINESS CHECKLIST</h1>
        <p className="text-sm">10 CFR 20.1401–1403 · NUREG-1757 Vol. 2 Rev. 1 SRP | {facilityName} — Docket {docketNumber}</p>
        <p className="text-sm">Assessed by: {assessorName} | Date: {assessmentDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <CheckSquare className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">License Termination Readiness Checklist</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 20.1401–20.1403 · NUREG-1757 Vol. 2 Rev. 1 · {total} NRC review criteria</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 20.1402</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1757</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Self-Assessment</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        {/* Dashboard */}
        <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Complete / N/A", value: completed, color: "text-green-400" },
            { label: "In Progress",    value: partials,  color: "text-yellow-400" },
            { label: "Gaps / No",      value: gaps,      color: "text-red-400" },
            { label: "Not Reviewed",   value: notReviewed, color: "text-slate-400" },
            { label: "Total Items",    value: total,     color: "text-white" },
          ].map(s => (
            <Card key={s.label} className="bg-slate-800/80 border-slate-700">
              <CardContent className="p-3 text-center">
                <p className="text-xs text-slate-400">{s.label}</p>
                <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="mt-3 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Overall Readiness</span>
              <span className="text-sm font-bold text-orange-400">{pct}% ready</span>
            </div>
            <Progress value={pct} className="h-3" />
            {readyForSubmission && (
              <div className="mt-2 flex items-center gap-2 text-green-400 text-sm">
                <CheckCircle2 className="h-4 w-4" />
                All criteria satisfied — facility appears ready for LTP submission
              </div>
            )}
            {gaps > 0 && (
              <div className="mt-2 flex items-center gap-2 text-red-400 text-sm">
                <AlertTriangle className="h-4 w-4" />
                {gaps} gap{gaps > 1 ? "s" : ""} identified — must be resolved before LTP submission
              </div>
            )}
          </CardContent>
        </Card>

        <div className="mt-3 p-3 bg-blue-950/40 border border-blue-800/50 rounded text-blue-300 text-xs flex gap-2">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span>This checklist reflects NRC staff review criteria from NUREG-1757 Vol. 2 Rev. 1 and is designed for licensee self-assessment. Completing this before LTP submission helps identify gaps before NRC review and reduces revision cycles.</span>
        </div>
      </div>

      {/* Facility Info */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div><Label>Facility Name</Label><Input value={facilityName} onChange={e => setFacilityName(e.target.value)} className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Docket Number</Label><Input value={docketNumber} onChange={e => setDocketNumber(e.target.value)} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Assessor Name</Label><Input value={assessorName} onChange={e => setAssessorName(e.target.value)} className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Assessment Date</Label><Input type="date" value={assessmentDate} onChange={e => setAssessmentDate(e.target.value)} className="bg-slate-800 border-slate-600 mt-1" /></div>
          </div>
        </CardContent>
      </Card>

      {/* Filter + Status Legend */}
      <div className="flex items-center gap-3 flex-wrap print:hidden">
        <span className="text-sm text-slate-400">Filter:</span>
        {(["all", "yes", "partial", "no", "na", ""] as const).map(s => (
          <button key={s} onClick={() => setFilterStatus(s)}
            className={`text-xs px-3 py-1 rounded-full border ${filterStatus === s ? "bg-orange-600 border-orange-500 text-white" : "border-slate-600 text-slate-400 hover:border-slate-400"}`}>
            {s === "all" ? "All" : s === "" ? "Not Reviewed" : STATUS_CONFIG[s].label}
          </button>
        ))}
      </div>

      {/* Checklist by Category */}
      {CATEGORIES.map(cat => {
        const catItems = filtered.filter(i => i.category === cat);
        if (catItems.length === 0) return null;
        const catComplete = items.filter(i => i.category === cat && (i.status === "yes" || i.status === "na")).length;
        const catTotal = items.filter(i => i.category === cat).length;
        const isExpanded = expandedCategory === cat;

        return (
          <Card key={cat} className="border-slate-700 bg-slate-900/60">
            <CardHeader className="p-4 cursor-pointer flex flex-row items-center justify-between print:cursor-default"
              onClick={() => setExpandedCategory(isExpanded ? null : cat)}>
              <div className="flex items-center gap-3">
                <Shield className="h-5 w-5 text-orange-400" />
                <div>
                  <p className="font-semibold text-white text-sm">{cat}</p>
                  <p className="text-xs text-slate-500">{catComplete} / {catTotal} criteria satisfied</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Progress value={Math.round((catComplete / catTotal) * 100)} className="h-1.5 w-24" />
                <span className="text-xs text-orange-400">{Math.round((catComplete / catTotal) * 100)}%</span>
              </div>
            </CardHeader>

            {(isExpanded || true) && (
              <CardContent className={`px-4 pb-4 pt-0 space-y-3 ${!isExpanded ? "hidden print:block" : ""}`}>
                {catItems.map(item => {
                  const cfg = STATUS_CONFIG[item.status];
                  const Icon = cfg.icon;
                  return (
                    <div key={item.id} className={`p-3 rounded border ${item.status === "no" ? "border-red-700/50 bg-red-950/20" : item.status === "yes" || item.status === "na" ? "border-green-700/40 bg-green-950/10" : item.status === "partial" ? "border-yellow-700/40 bg-yellow-950/10" : "border-slate-700 bg-slate-800/30"}`}>
                      <div className="flex items-start gap-3">
                        <Icon className={`h-5 w-5 mt-0.5 shrink-0 ${cfg.color}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-xs font-mono text-slate-500 mr-2">{item.id}</span>
                              <Badge variant="outline" className="text-xs border-slate-600 text-slate-400 mr-2">{item.ref}</Badge>
                              <span className="text-sm text-white">{item.criterion}</span>
                            </div>
                            <Select value={item.status} onValueChange={v => setStatus(item.id, v as Status)}>
                              <SelectTrigger className="w-36 shrink-0 bg-slate-800 border-slate-600 text-xs h-7"><SelectValue placeholder="Set status..." /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="yes">✅ Yes / Complete</SelectItem>
                                <SelectItem value="partial">⚡ In Progress</SelectItem>
                                <SelectItem value="no">❌ No / Gap</SelectItem>
                                <SelectItem value="na">— N/A</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2">
                            <div>
                              <Label className="text-xs text-slate-500">Document Reference</Label>
                              <Input value={item.documentRef} onChange={e => setDocRef(item.id, e.target.value)} placeholder="LTP §4.2, FSS Report App. B..." className="bg-slate-900 border-slate-700 mt-0.5 h-7 text-xs" />
                            </div>
                            <div>
                              <Label className="text-xs text-slate-500">Notes / Open Items</Label>
                              <Input value={item.notes} onChange={e => setNotes(item.id, e.target.value)} placeholder="Additional context or open items..." className="bg-slate-900 border-slate-700 mt-0.5 h-7 text-xs" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            )}
          </Card>
        );
      })}

      {/* Summary Box */}
      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <h3 className="font-semibold text-white mb-3">Readiness Assessment Summary</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-4">
            <div className="text-center"><p className="text-slate-400 text-xs">Criteria Complete</p><p className="text-green-400 text-xl font-bold">{completed}</p></div>
            <div className="text-center"><p className="text-slate-400 text-xs">In Progress</p><p className="text-yellow-400 text-xl font-bold">{partials}</p></div>
            <div className="text-center"><p className="text-slate-400 text-xs">Gaps Identified</p><p className="text-red-400 text-xl font-bold">{gaps}</p></div>
            <div className="text-center"><p className="text-slate-400 text-xs">Overall Readiness</p><p className="text-orange-400 text-xl font-bold">{pct}%</p></div>
          </div>
          <p className={`text-sm font-semibold mb-3 ${readyForSubmission ? "text-green-400" : "text-amber-400"}`}>
            Overall Determination: {readyForSubmission ? "READY FOR LTP SUBMISSION" : "NOT YET READY — address open items before LTP submission"}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4">
            {["Assessor Signature / Date", "RP Manager Review / Date", "Decommissioning Manager Approval / Date"].map(role => (
              <div key={role}>
                <p className="text-xs text-slate-500 mb-1">{role}</p>
                <div className="border-b border-slate-600 h-8 mt-4" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
