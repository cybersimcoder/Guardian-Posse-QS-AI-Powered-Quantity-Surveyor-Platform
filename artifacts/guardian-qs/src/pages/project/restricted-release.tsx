/**
 * Restricted Release Agreement — 10 CFR 20.1403
 *
 * For sites that cannot meet unrestricted release criteria (25 mrem/yr to MEI)
 * under 10 CFR 20.1402. Allows license termination if legally enforceable
 * institutional controls (ICs) are in place and financially assured.
 *
 * The 10 CFR 20.1403 pathway requires:
 *   (a) Residual activity meeting the dose criterion WITH institutional controls
 *   (b) Legally enforceable ICs (e.g., deed restrictions, government agreement)
 *   (c) Financial assurance for long-term stewardship
 *   (d) Provisions for required remediation if ICs fail
 *   (e) Government agency agreement (State/local)
 *
 * More sites are taking this pathway than NRC originally anticipated, particularly
 * sites with buried piping, subsurface soil contamination, or contaminated
 * groundwater that would require excessive cost to remediate to unrestricted levels.
 *
 * References:
 *   - 10 CFR 20.1403 — Residual radioactivity criteria with controls
 *   - 10 CFR 20.1402 — Radiological criteria for unrestricted use (benchmark)
 *   - NUREG-1757 Vol. 1 Ch. 12 — Restricted Use License Termination
 *   - NUREG-1549 — Decision Methods for Dose Assessment to Comply with 20.1403
 *   - ASTM E2131 — Standard Guide for Institutional Controls
 */

import { useState } from "react";
import { useParams } from "wouter";
import {
  Shield, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Info, AlertTriangle, FileText, DollarSign, Users, Lock, MapPin,
  ClipboardList,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface RRState {
  facilityName: string; docketNumber: string; reportNumber: string;
  reportDate: string; revision: string; preparedBy: string;
  reviewedBy: string; approvedBy: string; licenseeName: string;
  propertyDescription: string; propertyAddress: string;
  countyState: string; parcelIds: string;
  residualActivityDescription: string; restrictedAreaBoundary: string;
  restrictedMediaTypes: string; radionuclidesRemaining: string;
  restrictedReleaseDoseCriteria: string; doseWithICs: string;
  doseWithoutICs: string; icNecessityBasis: string;
  deedRestrictionDescription: string; deedRestrictionRecordDate: string;
  deedBookPage: string; landUseProhibitions: string;
  allowedLandUses: string; deedRestrictionEnforcement: string;
  governmentAgencyName: string; agencyContactName: string;
  agencyPhone: string; moaDate: string; moaTerms: string;
  agencyObligations: string; nrcNotificationCommitments: string;
  financialAssuranceAmount: string; faInstrumentType: string;
  faTrustee: string; faRevisionTrigger: string;
  ltSurveyFrequency: string; ltMonitoringParameters: string;
  ltReportingSchedule: string; ltTriggerForRemediation: string;
  ltCostEstimate: string;
  remediationTrigger: string; remediationFunding: string;
  remediationResponsibility: string;
  publicNotificationCompleted: string; publicCommentPeriod: string;
  publicCommentSummary: string;
  legalReviewDate: string; legalCounselName: string;
  effectiveDate: string; signatoryName: string; signatoryTitle: string;
}

const defaultState: RRState = {
  facilityName: "", docketNumber: "", reportNumber: "", reportDate: "",
  revision: "0", preparedBy: "", reviewedBy: "", approvedBy: "", licenseeName: "",
  propertyDescription: "", propertyAddress: "", countyState: "", parcelIds: "",
  residualActivityDescription: "", restrictedAreaBoundary: "", restrictedMediaTypes: "",
  radionuclidesRemaining: "",
  restrictedReleaseDoseCriteria: "The residual radioactivity, in combination with institutional controls, results in TEDE to the MEI not exceeding 25 mrem/yr per 10 CFR 20.1402",
  doseWithICs: "", doseWithoutICs: "", icNecessityBasis: "",
  deedRestrictionDescription: "", deedRestrictionRecordDate: "", deedBookPage: "",
  landUseProhibitions: "", allowedLandUses: "", deedRestrictionEnforcement: "",
  governmentAgencyName: "", agencyContactName: "", agencyPhone: "",
  moaDate: "", moaTerms: "", agencyObligations: "", nrcNotificationCommitments: "",
  financialAssuranceAmount: "", faInstrumentType: "", faTrustee: "", faRevisionTrigger: "",
  ltSurveyFrequency: "", ltMonitoringParameters: "", ltReportingSchedule: "",
  ltTriggerForRemediation: "", ltCostEstimate: "",
  remediationTrigger: "", remediationFunding: "", remediationResponsibility: "",
  publicNotificationCompleted: "", publicCommentPeriod: "", publicCommentSummary: "",
  legalReviewDate: "", legalCounselName: "", effectiveDate: "",
  signatoryName: "", signatoryTitle: "",
};

const SECTIONS = [
  { id: "admin",  icon: FileText,     label: "Administrative Information",            reg: "10 CFR 20.1403" },
  { id: "site",   icon: MapPin,       label: "§1 — Site & Restricted Area Description", reg: "NUREG-1757 §12.3" },
  { id: "dose",   icon: Shield,       label: "§2 — Dose Assessment with/without ICs", reg: "10 CFR 20.1403(a) / NUREG-1549" },
  { id: "deed",   icon: Lock,         label: "§3 — Deed Restrictions & Land Use Controls", reg: "10 CFR 20.1403(b) / ASTM E2131" },
  { id: "gov",    icon: Users,        label: "§4 — Government Agency Agreement (MOA)", reg: "10 CFR 20.1403(e)" },
  { id: "fa",     icon: DollarSign,   label: "§5 — Financial Assurance for Stewardship", reg: "10 CFR 20.1403(d)" },
  { id: "lt",     icon: ClipboardList,label: "§6 — Long-Term Surveillance Plan",      reg: "NUREG-1757 §12.5" },
  { id: "rem",    icon: AlertTriangle,label: "§7 — Remediation Triggers & Provisions", reg: "10 CFR 20.1403(c)" },
  { id: "public", icon: Users,        label: "§8 — Public Notification & Comment",    reg: "10 CFR 20.1403(f)" },
  { id: "sign",   icon: CheckCircle2, label: "Certification & Signatures",            reg: "10 CFR 20.1403" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: RRState): boolean {
  switch (id) {
    case "admin":  return [d.facilityName, d.docketNumber, d.preparedBy, d.reportDate].every(f);
    case "site":   return [d.propertyDescription, d.restrictedAreaBoundary, d.radionuclidesRemaining].every(f);
    case "dose":   return [d.doseWithICs, d.doseWithoutICs, d.icNecessityBasis].every(f);
    case "deed":   return [d.deedRestrictionDescription, d.landUseProhibitions, d.allowedLandUses].every(f);
    case "gov":    return [d.governmentAgencyName, d.moaDate, d.agencyObligations].every(f);
    case "fa":     return [d.financialAssuranceAmount, d.faInstrumentType, d.faTrustee].every(f);
    case "lt":     return [d.ltSurveyFrequency, d.ltMonitoringParameters, d.ltReportingSchedule].every(f);
    case "rem":    return [d.remediationTrigger, d.remediationFunding].every(f);
    case "public": return [d.publicNotificationCompleted, d.publicCommentSummary].every(f);
    case "sign":   return [d.signatoryName, d.signatoryTitle, d.effectiveDate].every(f);
    default:       return false;
  }
}

export default function RestrictedRelease() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<RRState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof RRState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof RRState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">RESTRICTED RELEASE AGREEMENT — 10 CFR 20.1403</h1>
        <p className="text-sm">{d.facilityName} — Docket {d.docketNumber} | Report {d.reportNumber} Rev. {d.revision}</p>
        <p className="text-sm">Effective Date: {d.effectiveDate} | Prepared: {d.preparedBy}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Shield className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Restricted Release Agreement</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 20.1403 · Institutional Controls · Long-Term Stewardship</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 20.1403</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1757 §12</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">ASTM E2131</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <Card className="mt-3 bg-blue-950/40 border border-blue-800/50">
          <CardContent className="p-3 text-blue-300 text-xs flex gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>The 10 CFR 20.1403 pathway allows license termination even when residual radioactivity exceeds unrestricted release criteria, <strong>if and only if</strong> legally enforceable institutional controls ensure that no member of the public will receive more than 25 mrem/yr TEDE. This requires a government agency to assume responsibility for long-term enforcement of those controls. NRC must approve this pathway as part of the LTP.</span>
          </CardContent>
        </Card>

        <Card className="mt-3 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Document Completeness</span>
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
                      <div><Label>Licensee Legal Name</Label><Input value={d.licenseeName} onChange={set("licenseeName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Report Number</Label><Input value={d.reportNumber} onChange={set("reportNumber")} placeholder="RRA-2028-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Date *</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Revision</Label><Input value={d.revision} onChange={set("revision")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "site" && (
                  <>
                    <div><Label>Property Description *</Label><Textarea value={d.propertyDescription} onChange={set("propertyDescription")} rows={2} placeholder="The site consists of approximately 500 acres in [Township], [County], [State]. The property is bounded to the north by [feature], east by [feature]. The restricted area subject to this agreement encompasses approximately 12 acres in the southwestern portion of the property encompassing the former reactor building footprint and radwaste building." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Property Address</Label><Input value={d.propertyAddress} onChange={set("propertyAddress")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>County / State</Label><Input value={d.countyState} onChange={set("countyState")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Parcel ID(s) / Tax Map References</Label><Input value={d.parcelIds} onChange={set("parcelIds")} placeholder="Parcel IDs: [County] Tax Map Block 24, Lot 18; Block 24, Lot 19" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Restricted Area Boundary Description *</Label><Textarea value={d.restrictedAreaBoundary} onChange={set("restrictedAreaBoundary")} rows={2} placeholder="The restricted area is defined by the metes-and-bounds description in Exhibit A (attached), encompassing the former reactor building footprint and a 50-ft buffer zone in all directions. Reference Drawing Site-IC-001, Rev. 1." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Restricted Media Types *</Label><Input value={d.restrictedMediaTypes} onChange={set("restrictedMediaTypes")} placeholder="Subsurface soil (0–3 m depth), concrete foundation remnants (buried), near-surface groundwater" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Radionuclides Remaining Above 20.1402 Limits *</Label><Input value={d.radionuclidesRemaining} onChange={set("radionuclidesRemaining")} placeholder="Cs-137 in subsurface soil at restricted area (1.2–2.4 pCi/g above DCGL_EW of 0.9 pCi/g); H-3 in groundwater (120–280 pCi/L, trending toward background)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "dose" && (
                  <>
                    <div className="p-3 bg-slate-800 rounded text-xs text-slate-400 mb-2">10 CFR 20.1403(a) requires demonstration that with institutional controls, the dose to the MEI does not exceed 25 mrem/yr. Without ICs, the dose must not exceed 100 mrem/yr (otherwise NRC approval under 20.1404 is required).</div>
                    <div><Label>Dose WITH Institutional Controls (must be ≤ 25 mrem/yr) *</Label><Input value={d.doseWithICs} onChange={set("doseWithICs")} placeholder="8.2 mrem/yr to industrial worker MEI (with land use restriction preventing residential access)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Dose WITHOUT Institutional Controls *</Label><Input value={d.doseWithoutICs} onChange={set("doseWithoutICs")} placeholder="48 mrem/yr to resident farmer MEI (exceeds 25 mrem/yr; ICs are necessary)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Basis for Need for Institutional Controls *</Label><Textarea value={d.icNecessityBasis} onChange={set("icNecessityBasis")} rows={2} placeholder="Residual Cs-137 contamination in subsurface soils at the former waste handling area exceeds the DCGL_EW for the unrestricted release scenario (resident farmer at 25 mrem/yr). The cost of remediating to unrestricted levels was assessed at $[X]M and would not result in commensurate reduction in radiological risk. Institutional controls restricting land use to commercial/industrial activities reduce the dose below 25 mrem/yr and are the cost-effective alternative per 10 CFR 20.1403..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Dose Criteria Statement *</Label><Input value={d.restrictedReleaseDoseCriteria} onChange={set("restrictedReleaseDoseCriteria")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "deed" && (
                  <>
                    <div><Label>Deed Restriction Description *</Label><Textarea value={d.deedRestrictionDescription} onChange={set("deedRestrictionDescription")} rows={3} placeholder="A restrictive covenant running with the land will be recorded in the [County] Deed Records prior to license termination. The covenant restricts land use within the restricted area defined in Exhibit A to commercial and industrial uses only, and specifically prohibits: residential occupancy, food production, groundwater extraction for any purpose, and excavation below 1 meter without authorization from [State Agency] and notification to NRC..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Deed Restriction Recording Date</Label><Input type="date" value={d.deedRestrictionRecordDate} onChange={set("deedRestrictionRecordDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Deed Book / Page / Instrument No.</Label><Input value={d.deedBookPage} onChange={set("deedBookPage")} placeholder="Book 4521, Page 118; Instrument No. 2028-00456" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Land Uses Prohibited *</Label><Textarea value={d.landUseProhibitions} onChange={set("landUseProhibitions")} rows={3} placeholder="1. Residential development of any kind (single or multi-family dwellings, dormitories)\n2. Agricultural use (crop production, livestock grazing, food gardens)\n3. Extraction of groundwater for any purpose (potable water, irrigation, industrial)\n4. Excavation below 1 m depth without prior written authorization from [State Agency]\n5. Installation of any structure intended for human habitation\n6. Playground or recreational facilities for children" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Permitted Land Uses *</Label><Input value={d.allowedLandUses} onChange={set("allowedLandUses")} placeholder="Commercial office development, industrial facilities, surface parking, utility corridors — all at grade or above; no excavation below 1 m without authorization" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Enforcement Mechanism</Label><Input value={d.deedRestrictionEnforcement} onChange={set("deedRestrictionEnforcement")} placeholder="State Radiation Control Act; enforceable by [State Agency] and NRC; runs with land regardless of ownership change; copy provided to NRC and county recorder" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "gov" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Government Agency Name *</Label><Input value={d.governmentAgencyName} onChange={set("governmentAgencyName")} placeholder="[State] Department of Environmental Conservation, Radiation Control Division" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Agency Contact</Label><Input value={d.agencyContactName} onChange={set("agencyContactName")} placeholder="Director, Bureau of Radiation Safety" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>MOA / Agreement Date *</Label><Input type="date" value={d.moaDate} onChange={set("moaDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Agency Contact Phone</Label><Input value={d.agencyPhone} onChange={set("agencyPhone")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>MOA Key Terms *</Label><Textarea value={d.moaTerms} onChange={set("moaTerms")} rows={3} placeholder="The Memorandum of Agreement between [Licensee] and [State Agency] dated [date] establishes: (1) State assumes responsibility for long-term surveillance of the restricted area; (2) State will enforce land use restrictions; (3) State will notify NRC of any change in site conditions that may affect the validity of institutional controls; (4) State accepts annual reporting from licensee for first 10 years, then biennial reporting..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Agency Obligations *</Label><Textarea value={d.agencyObligations} onChange={set("agencyObligations")} rows={2} placeholder="Annual site inspections for first 5 years; biennial thereafter. Enforcement of deed restrictions upon notification of violation. Maintenance of site records. Notification of NRC within 30 days of any change in conditions affecting IC effectiveness." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>NRC Notification Commitments</Label><Input value={d.nrcNotificationCommitments} onChange={set("nrcNotificationCommitments")} placeholder="Agency will notify NRC within 30 days of: ownership change, proposed land use change, enforcement action, IC breach, or site inspection results indicating potential IC failure" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "fa" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Financial Assurance Amount *</Label><Input value={d.financialAssuranceAmount} onChange={set("financialAssuranceAmount")} placeholder="$2,800,000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>FA Instrument Type *</Label>
                        <Select value={d.faInstrumentType} onValueChange={v => setVal("faInstrumentType", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="trust-fund">Trust Fund — preferred mechanism</SelectItem>
                            <SelectItem value="surety-bond">Surety Bond</SelectItem>
                            <SelectItem value="letter-of-credit">Letter of Credit</SelectItem>
                            <SelectItem value="insurance">Insurance</SelectItem>
                            <SelectItem value="government-assurance">Government Self-Guarantee (State/Federal)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div><Label>Trustee / Financial Institution *</Label><Input value={d.faTrustee} onChange={set("faTrustee")} placeholder="[Bank Name], Corporate Trust Division" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>FA Revision Triggers</Label><Input value={d.faRevisionTrigger} onChange={set("faRevisionTrigger")} placeholder="FA amount revised every 3 years based on updated long-term surveillance cost estimate; revision subject to NRC approval" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "lt" && (
                  <>
                    <div><Label>Long-Term Survey / Inspection Frequency *</Label><Input value={d.ltSurveyFrequency} onChange={set("ltSurveyFrequency")} placeholder="Annual site inspections years 1–5; biennial years 6–20; 5-year thereafter. Groundwater sampling quarterly years 1–5; annual thereafter until two consecutive years below DCGL." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Monitoring Parameters *</Label><Textarea value={d.ltMonitoringParameters} onChange={set("ltMonitoringParameters")} rows={2} placeholder="Groundwater: H-3, Cs-137, Sr-90, gross alpha/beta. Surface soil: gamma dose rate survey over restricted area. Visual: IC signage integrity, security fencing, deed restriction compliance, evidence of unauthorized excavation or land use change." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Reporting Schedule *</Label><Input value={d.ltReportingSchedule} onChange={set("ltReportingSchedule")} placeholder="Annual report to NRC and [State Agency] (October 1 each year) for first 10 years; biennial thereafter. Immediate notification within 30 days if any IC breach or exceedance of trigger values." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Trigger Values for Elevated Response</Label><Input value={d.ltTriggerForRemediation} onChange={set("ltTriggerForRemediation")} placeholder="H-3 groundwater > 1,000 pCi/L at site boundary; Cs-137 soil exceeding DCGL_EW; any IC breach; unauthorized land use" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Long-Term Surveillance Cost Estimate</Label><Input value={d.ltCostEstimate} onChange={set("ltCostEstimate")} placeholder="Total NPV cost estimate: $2,400,000 over 75-year surveillance period (basis for FA amount)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "rem" && (
                  <>
                    <div><Label>Remediation Trigger Conditions *</Label><Textarea value={d.remediationTrigger} onChange={set("remediationTrigger")} rows={2} placeholder="Additional remediation shall be performed if: (1) ICs fail and cannot be restored within 2 years; (2) groundwater monitoring indicates expanding contamination plume reaching site boundary; (3) dose assessment update indicates projected MEI dose exceeding 25 mrem/yr with ICs in place; (4) NRC requires remediation based on new information." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Remediation Funding Source *</Label><Input value={d.remediationFunding} onChange={set("remediationFunding")} placeholder="FA trust fund (if IC fails and remediation is needed); licensee guarantee for any additional remediation not covered by trust fund" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Remediation Responsibility</Label><Input value={d.remediationResponsibility} onChange={set("remediationResponsibility")} placeholder="[Licensee] and successors are responsible for remediation if ICs fail, per recorded deed restriction obligation. [State Agency] has authority to compel remediation." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "public" && (
                  <>
                    <div><Label>Public Notification Completed *</Label><Input value={d.publicNotificationCompleted} onChange={set("publicNotificationCompleted")} placeholder="Public meeting held [date] at [location]; notice published in [newspaper] on [date] and [date]; NRC public comment period open [date]–[date]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Public Comment Period</Label><Input value={d.publicCommentPeriod} onChange={set("publicCommentPeriod")} placeholder="60-day public comment period per 10 CFR 20.1403(f); [start date] – [end date]" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Summary of Public Comments & Responses *</Label><Textarea value={d.publicCommentSummary} onChange={set("publicCommentSummary")} rows={3} placeholder="7 comments received. Primary concerns: adequacy of groundwater monitoring, long-term enforceability of deed restrictions, and financial assurance adequacy. Responses: monitoring program enhanced to quarterly sampling; county government joined MOA as co-enforcer; FA amount increased by 20% based on updated cost estimate..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "sign" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Legal Counsel Review Date</Label><Input type="date" value={d.legalReviewDate} onChange={set("legalReviewDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Legal Counsel Name</Label><Input value={d.legalCounselName} onChange={set("legalCounselName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Effective Date *</Label><Input type="date" value={d.effectiveDate} onChange={set("effectiveDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Signatory Name *</Label><Input value={d.signatoryName} onChange={set("signatoryName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Signatory Title *</Label><Input value={d.signatoryTitle} onChange={set("signatoryTitle")} placeholder="President / CNO" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      {["Licensee Authorized Representative / Date", "Government Agency Authorized Representative / Date"].map(r => (
                        <div key={r}><p className="text-xs text-slate-500 mb-1">{r}</p><div className="border-b border-slate-600 h-8 mt-4" /><p className="text-xs text-slate-500 mt-1">Signature / Date</p></div>
                      ))}
                    </div>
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
