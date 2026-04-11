/**
 * License Amendment Request (LAR) — 10 CFR 50.90
 *
 * Formal NRC application to amend the facility operating license.
 * During decommissioning, licensees routinely file LARs for:
 *   - Emergency Plan Reduction (10 CFR 50.47(c)(1))
 *   - Security Plan Amendments (10 CFR 73.55 relaxation)
 *   - Technical Specification (TS) changes
 *   - Surveillance Requirement (SR) relaxation
 *   - Exemptions from operability requirements
 *   - Habitability zone reductions
 *   - Guard force reductions
 *
 * References:
 *   - 10 CFR 50.90 — Application for amendment
 *   - 10 CFR 50.91 — Notice and hearing requirements
 *   - 10 CFR 50.92 — Issuance of amendment
 *   - 10 CFR 50.54(q) — Emergency planning changes
 *   - 10 CFR 73.55(p) — Decommissioning security requirements
 *   - NRC RIS 2000-08 — Regulatory positions on EP for decommissioning
 *   - NUREG-1738 — Regulatory Basis for Decommissioning EP
 */

import { useState } from "react";
import {
  FileText, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Info, AlertTriangle, Shield, BookOpen, Users, Layers,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface LARState {
  facilityName: string; docketNumber: string; licenseNumber: string;
  licenseeName: string; larNumber: string; submitDate: string;
  preparedBy: string; reviewedBy: string; approvedBy: string;
  amendmentType: string; amendmentDescription: string;
  urgencyLevel: string; exigentJustification: string;
  currentLicenseCondition: string; proposedNewCondition: string;
  redlineChanges: string;
  safetyBasis: string; noSignificantHazardsBasis: string;
  precedents: string; techSpecChanges: string;
  regulatoryBasis: string; applicableGuidance: string;
  environmentalBasis: string; catExclusion: string;
  implementationDate: string; implementationActions: string;
  operatorTraining: string; procedureChanges: string;
  contactName: string; contactTitle: string; contactPhone: string; contactEmail: string;
  certName: string; certTitle: string; certDate: string;
}

const AMENDMENT_TYPES = [
  "Emergency Plan Reduction — 10 CFR 50.47(c)(1): fuel in dry storage, dose < 1 rem at boundary",
  "Security Plan Amendment — 10 CFR 73.55(p): reduce guard force post-defueling",
  "Technical Specification Change — TS surveillance requirement relaxation",
  "Exemption from 10 CFR requirement — 10 CFR 50.12",
  "License Condition Deletion — operating-basis condition no longer applicable",
  "Habitability Zone Reduction — reduce Control Room habitation zone",
  "Radiological Effluent TS Change — effluent monitoring program revision",
  "Other — describe in amendment description",
];

const defaultState: LARState = {
  facilityName: "", docketNumber: "", licenseNumber: "", licenseeName: "",
  larNumber: "", submitDate: "", preparedBy: "", reviewedBy: "", approvedBy: "",
  amendmentType: "", amendmentDescription: "", urgencyLevel: "routine",
  exigentJustification: "",
  currentLicenseCondition: "", proposedNewCondition: "", redlineChanges: "",
  safetyBasis: "", noSignificantHazardsBasis: "", precedents: "", techSpecChanges: "",
  regulatoryBasis: "", applicableGuidance: "",
  environmentalBasis: "Categorically Excluded — no significant environmental impact per 10 CFR 51.22(c)(9)",
  catExclusion: "10 CFR 51.22(c)(9)",
  implementationDate: "", implementationActions: "", operatorTraining: "", procedureChanges: "",
  contactName: "", contactTitle: "", contactPhone: "", contactEmail: "",
  certName: "", certTitle: "", certDate: "",
};

const SECTIONS = [
  { id: "admin",  icon: FileText,     label: "Administrative Information",           reg: "10 CFR 50.90" },
  { id: "change", icon: Layers,       label: "Proposed License Change",              reg: "10 CFR 50.90(b)(1)" },
  { id: "safety", icon: Shield,       label: "Safety Analysis & No Significant Hazards", reg: "10 CFR 50.92" },
  { id: "reg",    icon: BookOpen,     label: "Regulatory Basis",                     reg: "10 CFR 50.91(a)(1)" },
  { id: "enviro", icon: FileText,     label: "Environmental Considerations",         reg: "10 CFR 51.22" },
  { id: "impl",   icon: CheckCircle2, label: "Implementation Plan",                  reg: "10 CFR 50.91(b)" },
  { id: "sign",   icon: Users,        label: "Certification",                        reg: "10 CFR 50.90(b)(2)" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: LARState): boolean {
  switch (id) {
    case "admin":  return [d.facilityName, d.docketNumber, d.larNumber, d.submitDate, d.amendmentType].every(f);
    case "change": return [d.proposedNewCondition, d.redlineChanges].every(f);
    case "safety": return [d.safetyBasis, d.noSignificantHazardsBasis].every(f);
    case "reg":    return [d.regulatoryBasis].every(f);
    case "enviro": return [d.environmentalBasis].every(f);
    case "impl":   return [d.implementationDate, d.implementationActions].every(f);
    case "sign":   return [d.certName, d.certTitle, d.certDate].every(f);
    default:       return false;
  }
}

export default function LicenseAmendmentRequest() {
  const [d, setD] = useState<LARState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof LARState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof LARState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);
  const isExigent = d.urgencyLevel === "exigent" || d.urgencyLevel === "emergency";

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">LICENSE AMENDMENT REQUEST — 10 CFR 50.90</h1>
        <p className="text-sm">{d.facilityName} — Docket {d.docketNumber} | LAR No. {d.larNumber}</p>
        <p className="text-sm">Prepared: {d.preparedBy} | Date: {d.submitDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FileText className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">License Amendment Request</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 50.90 · NRC Formal License Amendment Application</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.90</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">No Sig. Hazards</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">D&D Amendment</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <Card className="mt-3 bg-blue-950/40 border border-blue-800/50">
          <CardContent className="p-3 text-blue-300 text-xs flex gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Decommissioning licensees typically file multiple LARs — the EP reduction request (once fuel is in dry storage) typically saves significant annual operating costs by eliminating the need for the 10-mile Emergency Planning Zone. NRC review typically takes 6–18 months for routine requests. Exigent requests may be reviewed in 30–60 days.</span>
          </CardContent>
        </Card>

        <Card className="mt-3 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">LAR Completeness</span>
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
                      <div><Label>License Number</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} placeholder="NPF-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>LAR Tracking Number *</Label><Input value={d.larNumber} onChange={set("larNumber")} placeholder="LAR-2025-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Licensee Legal Name</Label><Input value={d.licenseeName} onChange={set("licenseeName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Submittal Date *</Label><Input type="date" value={d.submitDate} onChange={set("submitDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Amendment Type *</Label>
                      <Select value={d.amendmentType} onValueChange={v => setVal("amendmentType", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select amendment type..." /></SelectTrigger>
                        <SelectContent>{AMENDMENT_TYPES.map(t => <SelectItem key={t} value={t}>{t.split("—")[0].trim()}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Amendment Description *</Label><Textarea value={d.amendmentDescription} onChange={set("amendmentDescription")} rows={2} placeholder="Describe in plain language what this amendment will change and why it is being requested at this time in the decommissioning process..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div>
                      <Label>Processing Priority</Label>
                      <Select value={d.urgencyLevel} onValueChange={v => setVal("urgencyLevel", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="routine">Routine — standard 12–18 month review</SelectItem>
                          <SelectItem value="exigent">Exigent — needed within 30–60 days; NRC RAB review</SelectItem>
                          <SelectItem value="emergency">Emergency — needed within days; oral NRC approval</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {isExigent && (
                      <div><Label>Exigent / Emergency Justification</Label><Textarea value={d.exigentJustification} onChange={set("exigentJustification")} rows={2} placeholder="Justification for expedited review: [describe why the amendment cannot wait for standard review timeline]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "change" && (
                  <>
                    <div><Label>Current License / TS Condition (verbatim)</Label><Textarea value={d.currentLicenseCondition} onChange={set("currentLicenseCondition")} rows={3} placeholder="Paste or transcribe the current license condition, technical specification, or regulatory requirement exactly as written in the current license..." className="bg-slate-800 border-slate-600 mt-1 font-mono text-xs" /></div>
                    <div><Label>Proposed New Condition / Revision *</Label><Textarea value={d.proposedNewCondition} onChange={set("proposedNewCondition")} rows={3} placeholder="Provide the proposed revised license condition or technical specification, exactly as it should appear in the amended license. If deleting a condition entirely, state: 'License Condition [X.X] is hereby deleted in its entirety.'" className="bg-slate-800 border-slate-600 mt-1 font-mono text-xs" /></div>
                    <div><Label>Redline / Summary of Changes *</Label><Textarea value={d.redlineChanges} onChange={set("redlineChanges")} rows={3} placeholder="Summarize the specific textual changes: \n• Section 4.E.1 — Delete EPZ requirement of 10 miles; replace with: 'Emergency planning zone as defined in the NRC-approved Emergency Plan for Decommissioning Facility.'\n• Section 5.A.3 — Delete reactor core reactivity monitoring requirement (not applicable post-defueling)\n• Section 6.B — Revise guard force requirement from 10 armed officers to 4..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Tech Spec Changes (if applicable)</Label><Textarea value={d.techSpecChanges} onChange={set("techSpecChanges")} rows={2} placeholder="Technical Specification 3.8.1 (AC Electrical Power Sources): Delete applicability for Modes 1–5; retain for ISFSI power supply only. TS 3.3.1 (RPS): Delete in entirety — reactor has been permanently defueled; instrumentation removed." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "safety" && (
                  <>
                    <div><Label>Safety Analysis *</Label><Textarea value={d.safetyBasis} onChange={set("safetyBasis")} rows={4} placeholder="Provide the 10 CFR 50.92 'no significant hazards consideration' analysis covering the three standards:\n\n1. Does the proposed change involve a significant increase in the probability or consequences of an accident previously evaluated?\n\nResponse: No. The proposed EP reduction is based on the fact that all fuel has been permanently removed from the reactor vessel and placed in dry cask storage. The maximum credible accident involving the ISFSI cannot result in doses exceeding 1 rem at the site boundary. The emergency planning basis of NUREG-1738 and the 10 CFR 50.47(c)(1) provisions are met..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>No Significant Hazards Consideration (NSHC) Conclusion *</Label><Textarea value={d.noSignificantHazardsBasis} onChange={set("noSignificantHazardsBasis")} rows={3} placeholder="Based on the above evaluation, [Licensee] concludes that the proposed license amendment does not involve a significant hazards consideration. The proposed change:\n(1) Does NOT involve a significant increase in the probability or consequences of an accident previously evaluated;\n(2) Does NOT create the possibility of a new or different kind of accident from any accident previously evaluated;\n(3) Does NOT involve a significant reduction in a margin of safety." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Precedent Licenses / Similar Approvals</Label><Input value={d.precedents} onChange={set("precedents")} placeholder="Similar EP reductions approved at: Zion Station (ML12226A282), Crystal River Unit 3 (ML13264A205), Vermont Yankee (ML15162A028)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "reg" && (
                  <>
                    <div><Label>Regulatory Basis for the Proposed Change *</Label><Textarea value={d.regulatoryBasis} onChange={set("regulatoryBasis")} rows={4} placeholder="10 CFR 50.47(c)(1) states that the NRC may require, or licensees may voluntarily implement, changes to the emergency plan that reflect the reduced hazard associated with the facility as decommissioning proceeds. Specifically, once all fuel has been removed from the reactor vessel and placed in dry cask storage, the fuel can no longer sustain a criticality event and the risk of a core damage event (the basis for the 10-mile EPZ) no longer exists. NUREG-1738 provides the regulatory basis for this conclusion..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Applicable NRC Guidance / Precedents</Label><Textarea value={d.applicableGuidance} onChange={set("applicableGuidance")} rows={2} placeholder="NUREG-1738 (Technical Study of Spent Fuel Pool Accident Risk at Decommissioning NPPs)\nNRC RIS 2000-08 (Emergency Preparedness for Nuclear Power Plants in the Decommissioning Process)\nNEI 99-01 Rev. 6 (Emergency Planning for Nuclear Power Plants)\nML[number] — NRC staff position on EP-LAR criteria" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "enviro" && (
                  <>
                    <div><Label>Environmental Review Basis *</Label><Textarea value={d.environmentalBasis} onChange={set("environmentalBasis")} rows={2} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Categorical Exclusion Basis</Label><Input value={d.catExclusion} onChange={set("catExclusion")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "impl" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Requested Implementation Date *</Label><Input type="date" value={d.implementationDate} onChange={set("implementationDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Contact Name</Label><Input value={d.contactName} onChange={set("contactName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Implementation Actions *</Label><Textarea value={d.implementationActions} onChange={set("implementationActions")} rows={2} placeholder="Upon NRC approval: (1) Update Emergency Plan per approved amendment within 30 days; (2) Notify FEMA regional office of EP scope change; (3) Notify State and county emergency management of revised planning basis; (4) Update RP procedures and RWP system..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Training Requirements</Label><Input value={d.operatorTraining} onChange={set("operatorTraining")} placeholder="All security and emergency response personnel retrained on revised EP within 90 days of amendment issuance" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Procedure Changes Required</Label><Input value={d.procedureChanges} onChange={set("procedureChanges")} placeholder="Revise: EAL-001 (Emergency Action Levels), EP-001 (Emergency Plan), SEC-001 (Security Plan), EP-DRILL-001 (drill procedure) — all within 60 days" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "sign" && (
                  <>
                    <div className="p-3 bg-slate-800 rounded text-sm text-slate-300 leading-relaxed">
                      I hereby certify, under penalty of law, that the information provided in this License Amendment Request is accurate and complete to the best of my knowledge and belief. I am authorized to make this application on behalf of {d.licenseeName || "[Licensee Name]"}.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Name *</Label><Input value={d.certName} onChange={set("certName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Title *</Label><Input value={d.certTitle} onChange={set("certTitle")} placeholder="Vice President, Regulatory Affairs" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Date *</Label><Input type="date" value={d.certDate} onChange={set("certDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <div><div className="border-b border-slate-600 h-10 mt-4" /><p className="text-xs text-slate-500 mt-1">Authorized Representative Signature</p></div>
                    </div>
                    <p className="text-xs text-amber-300 border-t border-slate-700 pt-3">
                      <strong>Submission:</strong> Submit to NRC Document Control Desk (OCFO). Upload to ADAMS. Copy to cognizant Regional Office. Request specific NRC reviewer assignment from project manager. Routine processing: 12–18 months. Ensure 30-day public notice per 10 CFR 50.91 is coordinated with NRC staff.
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
