/**
 * 10 CFR 50.82(a)(1)/(a)(2) Certification Letters
 *
 * These certifications formally trigger the decommissioning process.
 * Once submitted, the licensee loses the right to restart the reactor
 * and the decommissioning process is legally initiated.
 *
 * 10 CFR 50.82(a)(1) — Certification of Permanent Cessation of Operations
 *   Filed within 30 days after PERMANENT shutdown
 *
 * 10 CFR 50.82(a)(2) — Certification of Permanent Removal of Fuel
 *   Filed within 30 days after all fuel removed from reactor vessel
 *
 * References:
 *   - 10 CFR 50.82(a)(1) and (a)(2)
 *   - 10 CFR 50.82(a)(3) — Decommissioning authority transfers to 10 CFR 50.59
 *   - NUREG-1703 — Regulatory Basis for Rev. to 10 CFR 50.75
 *   - NRC SECY-00-0145 — Decommissioning Rulemaking
 */

import { useState } from "react";
import { Printer, FileText, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface CertState {
  // Facility
  facilityName: string; docketNumber: string; licenseNumber: string;
  licenseeName: string; facilityAddress: string; reactorType: string;
  // 50.82(a)(1) — Cessation
  a1Applicable: boolean;
  a1ShutdownDate: string; a1ShutdownTime: string;
  a1ShutdownCircumstances: string;
  a1SignatoryName: string; a1SignatoryTitle: string; a1SignatoryDate: string;
  a1NrcAddress: string;
  a1AdditionalInfo: string;
  // 50.82(a)(2) — Fuel Removal
  a2Applicable: boolean;
  a2FuelRemovalDate: string; a2FuelRemovalTime: string;
  a2FuelDestination: string; a2LastAssemblyId: string;
  a2SignatoryName: string; a2SignatoryTitle: string; a2SignatoryDate: string;
  a2AdditionalInfo: string;
  // Contact
  contactName: string; contactTitle: string; contactPhone: string; contactEmail: string;
}

const NRC_REGIONAL_OFFICES = [
  "NRC Region I — 2100 Renaissance Blvd., King of Prussia, PA 19406-2713",
  "NRC Region II — 245 Peachtree Center Ave NE, Suite 1200, Atlanta, GA 30303-1257",
  "NRC Region III — 2443 Warrenville Rd., Suite 210, Lisle, IL 60532-4352",
  "NRC Region IV — 1600 E. Lamar Blvd., Arlington, TX 76011-4511",
];

const defaultState: CertState = {
  facilityName: "", docketNumber: "", licenseNumber: "", licenseeName: "",
  facilityAddress: "", reactorType: "",
  a1Applicable: true,
  a1ShutdownDate: "", a1ShutdownTime: "", a1ShutdownCircumstances: "",
  a1SignatoryName: "", a1SignatoryTitle: "", a1SignatoryDate: "",
  a1NrcAddress: NRC_REGIONAL_OFFICES[0], a1AdditionalInfo: "",
  a2Applicable: true,
  a2FuelRemovalDate: "", a2FuelRemovalTime: "", a2FuelDestination: "",
  a2LastAssemblyId: "", a2SignatoryName: "", a2SignatoryTitle: "",
  a2SignatoryDate: "", a2AdditionalInfo: "",
  contactName: "", contactTitle: "", contactPhone: "", contactEmail: "",
};

export default function Certifications5082() {
  const [d, setD] = useState<CertState>(defaultState);
  const [printTarget, setPrintTarget] = useState<"a1" | "a2" | "both">("both");

  const set = (k: keyof CertState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof CertState, v: string | boolean) => setD(p => ({ ...p, [k]: v }));

  const a1Complete = [d.facilityName, d.docketNumber, d.licenseeName, d.a1ShutdownDate, d.a1SignatoryName, d.a1SignatoryTitle, d.a1SignatoryDate].every(v => v.trim().length > 0);
  const a2Complete = [d.facilityName, d.docketNumber, d.licenseeName, d.a2FuelRemovalDate, d.a2FuelDestination, d.a2SignatoryName, d.a2SignatoryTitle, d.a2SignatoryDate].every(v => v.trim().length > 0);

  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">

      {/* Screen header — hidden when printing */}
      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FileText className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">10 CFR 50.82(a)(1)/(a)(2) Certifications</h1>
            </div>
            <p className="text-slate-400 text-sm">NRC Formal Certifications — Permanent Cessation & Fuel Removal</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.82(a)(1)</Badge>
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.82(a)(2)</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NRC Formal Letter</Badge>
            </div>
          </div>
          <div className="flex gap-2">
            <Select value={printTarget} onValueChange={v => setPrintTarget(v as any)}>
              <SelectTrigger className="bg-slate-800 border-slate-600 w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="both">Print Both</SelectItem>
                <SelectItem value="a1">Print (a)(1) Only</SelectItem>
                <SelectItem value="a2">Print (a)(2) Only</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
              <Printer className="h-4 w-4 mr-2" /> Generate Letters
            </Button>
          </div>
        </div>

        <Card className="mt-3 bg-red-950/30 border border-red-800/50">
          <CardContent className="p-3 text-red-200 text-xs flex gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span><strong>CRITICAL NOTICE — 10 CFR 50.82(a)(3):</strong> Once submitted, the (a)(1) certification permanently and irrevocably removes the licensee's authority to restart the reactor. The license no longer authorizes operation. These certifications must be reviewed by legal counsel before submission.</span>
          </CardContent>
        </Card>

        {/* Facility Fields */}
        <Card className="mt-4 border-slate-700 bg-slate-900/60">
          <CardContent className="p-4 space-y-4">
            <h3 className="font-semibold text-white">Facility Information (shared by both letters)</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Docket Number *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>License Number</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} placeholder="NPF-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Licensee Legal Name *</Label><Input value={d.licenseeName} onChange={set("licenseeName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Facility Address</Label><Input value={d.facilityAddress} onChange={set("facilityAddress")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>Contact Name</Label><Input value={d.contactName} onChange={set("contactName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Contact Phone</Label><Input value={d.contactPhone} onChange={set("contactPhone")} placeholder="(555) 000-0000" className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Contact Email</Label><Input value={d.contactEmail} onChange={set("contactEmail")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            </div>
          </CardContent>
        </Card>

        {/* (a)(1) Fields */}
        <Card className="mt-4 border-orange-700/40 bg-slate-900/60">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center gap-2">
              {a1Complete ? <CheckCircle2 className="h-5 w-5 text-green-400" /> : <AlertTriangle className="h-5 w-5 text-amber-400" />}
              <h3 className="font-semibold text-white">10 CFR 50.82(a)(1) — Permanent Cessation of Operations</h3>
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300 ml-auto">Due within 30 days of shutdown</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>Final Shutdown Date *</Label><Input type="date" value={d.a1ShutdownDate} onChange={set("a1ShutdownDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Final Shutdown Time</Label><Input value={d.a1ShutdownTime} onChange={set("a1ShutdownTime")} placeholder="11:42 PM EST" className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>NRC Regional Office Address *</Label>
                <Select value={d.a1NrcAddress} onValueChange={v => setVal("a1NrcAddress", v)}>
                  <SelectTrigger className="bg-slate-800 border-slate-600 mt-1 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{NRC_REGIONAL_OFFICES.map(r => <SelectItem key={r} value={r}>{r.split("—")[0]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Circumstances of Shutdown</Label><Input value={d.a1ShutdownCircumstances} onChange={set("a1ShutdownCircumstances")} placeholder="Permanent cessation of power operations consistent with license conditions and board of directors resolution dated [date]" className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label>Additional Information (optional)</Label><Textarea value={d.a1AdditionalInfo} onChange={set("a1AdditionalInfo")} rows={2} placeholder="Any additional context regarding the shutdown, fuel status at time of shutdown, or pending regulatory actions..." className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>Signatory Name *</Label><Input value={d.a1SignatoryName} onChange={set("a1SignatoryName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Title *</Label><Input value={d.a1SignatoryTitle} onChange={set("a1SignatoryTitle")} placeholder="President / Chief Nuclear Officer" className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Letter Date *</Label><Input type="date" value={d.a1SignatoryDate} onChange={set("a1SignatoryDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            </div>
          </CardContent>
        </Card>

        {/* (a)(2) Fields */}
        <Card className="mt-4 border-orange-700/40 bg-slate-900/60">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center gap-2">
              {a2Complete ? <CheckCircle2 className="h-5 w-5 text-green-400" /> : <AlertTriangle className="h-5 w-5 text-amber-400" />}
              <h3 className="font-semibold text-white">10 CFR 50.82(a)(2) — Permanent Removal of Fuel from Reactor Vessel</h3>
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300 ml-auto">Due within 30 days of fuel removal</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Date of Final Fuel Removal *</Label><Input type="date" value={d.a2FuelRemovalDate} onChange={set("a2FuelRemovalDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Time of Final Fuel Removal</Label><Input value={d.a2FuelRemovalTime} onChange={set("a2FuelRemovalTime")} placeholder="9:17 AM EST" className="bg-slate-800 border-slate-600 mt-1" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Final Fuel Destination *</Label><Input value={d.a2FuelDestination} onChange={set("a2FuelDestination")} placeholder="Independent Spent Fuel Storage Installation (ISFSI) on-site; all fuel transferred to ISFSI canisters" className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Last Fuel Assembly ID (if known)</Label><Input value={d.a2LastAssemblyId} onChange={set("a2LastAssemblyId")} placeholder="Assembly SFP-2847" className="bg-slate-800 border-slate-600 mt-1" /></div>
            </div>
            <div><Label>Additional Information (optional)</Label><Textarea value={d.a2AdditionalInfo} onChange={set("a2AdditionalInfo")} rows={2} placeholder="All spent nuclear fuel has been transferred from the spent fuel pool to dry cask storage under NRC Certificate of Compliance No. 1024..." className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>Signatory Name *</Label><Input value={d.a2SignatoryName} onChange={set("a2SignatoryName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Title *</Label><Input value={d.a2SignatoryTitle} onChange={set("a2SignatoryTitle")} placeholder="President / Chief Nuclear Officer" className="bg-slate-800 border-slate-600 mt-1" /></div>
              <div><Label>Letter Date *</Label><Input type="date" value={d.a2SignatoryDate} onChange={set("a2SignatoryDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* PRINT OUTPUT — (a)(1) Letter */}
      {(printTarget === "both" || printTarget === "a1") && (
        <div className="hidden print:block page-break-after-always">
          <div className="text-right text-sm mb-6">{d.a1SignatoryDate ? new Date(d.a1SignatoryDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : today}</div>
          <div className="mb-6 text-sm">
            <p><strong>Director, Office of Nuclear Reactor Regulation</strong></p>
            <p>U.S. Nuclear Regulatory Commission</p>
            <p>Washington, DC 20555-0001</p>
            <p className="mt-3"><strong>ATTENTION: Document Control Desk</strong></p>
            <p className="mt-3">{d.a1NrcAddress}</p>
          </div>
          <p className="font-bold mb-2">SUBJECT: {d.facilityName.toUpperCase()} — CERTIFICATION OF PERMANENT CESSATION OF POWER OPERATIONS PURSUANT TO 10 CFR 50.82(a)(1)</p>
          <p className="text-sm mb-1">Docket No. {d.docketNumber} | License No. {d.licenseNumber}</p>
          <div className="mt-4 text-sm leading-relaxed space-y-3">
            <p>Dear Sir or Madam:</p>
            <p>Pursuant to 10 CFR 50.82(a)(1), {d.licenseeName || "[Licensee Name]"} hereby certifies to the U.S. Nuclear Regulatory Commission that {d.facilityName || "[Facility Name]"}, licensed under Facility Operating License No. {d.licenseNumber || "[License No.]"}, Docket No. {d.docketNumber || "[Docket]"}, has permanently ceased power operations.</p>
            <p>The reactor was permanently shut down on {d.a1ShutdownDate ? new Date(d.a1ShutdownDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "[Date]"}{d.a1ShutdownTime ? ` at ${d.a1ShutdownTime}` : ""}. {d.a1ShutdownCircumstances || "Operations have permanently ceased consistent with the licensee's decision to retire the facility."}</p>
            {d.a1AdditionalInfo && <p>{d.a1AdditionalInfo}</p>}
            <p>The licensee acknowledges that, pursuant to 10 CFR 50.82(a)(3), this certification permanently removes the authority to operate the reactor and that decommissioning activities shall be conducted in accordance with 10 CFR 50.82.</p>
            <p>If you have any questions, please contact {d.contactName || "[Contact Name]"}{d.contactTitle ? `, ${d.contactTitle},` : ""} at {d.contactPhone || "[Phone]"}{d.contactEmail ? ` or ${d.contactEmail}` : ""}.</p>
            <p>Sincerely,</p>
            <div className="mt-8 mb-4"><div className="border-b border-black w-64" /><p className="mt-1">{d.a1SignatoryName || "[Signatory Name]"}</p><p>{d.a1SignatoryTitle || "[Title]"}</p><p>{d.licenseeName || "[Licensee Name]"}</p></div>
          </div>
        </div>
      )}

      {/* PRINT OUTPUT — (a)(2) Letter */}
      {(printTarget === "both" || printTarget === "a2") && (
        <div className="hidden print:block">
          <div className="text-right text-sm mb-6">{d.a2SignatoryDate ? new Date(d.a2SignatoryDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : today}</div>
          <div className="mb-6 text-sm">
            <p><strong>Director, Office of Nuclear Reactor Regulation</strong></p>
            <p>U.S. Nuclear Regulatory Commission</p>
            <p>Washington, DC 20555-0001</p>
            <p className="mt-3"><strong>ATTENTION: Document Control Desk</strong></p>
          </div>
          <p className="font-bold mb-2">SUBJECT: {d.facilityName.toUpperCase()} — CERTIFICATION OF PERMANENT REMOVAL OF FUEL FROM THE REACTOR VESSEL PURSUANT TO 10 CFR 50.82(a)(2)</p>
          <p className="text-sm mb-1">Docket No. {d.docketNumber} | License No. {d.licenseNumber}</p>
          <div className="mt-4 text-sm leading-relaxed space-y-3">
            <p>Dear Sir or Madam:</p>
            <p>Pursuant to 10 CFR 50.82(a)(2), {d.licenseeName || "[Licensee Name]"} hereby certifies to the U.S. Nuclear Regulatory Commission that all fuel has been permanently removed from the reactor vessel at {d.facilityName || "[Facility Name]"}, Docket No. {d.docketNumber || "[Docket]"}.</p>
            <p>The last fuel assembly was permanently removed from the reactor vessel on {d.a2FuelRemovalDate ? new Date(d.a2FuelRemovalDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "[Date]"}{d.a2FuelRemovalTime ? ` at ${d.a2FuelRemovalTime}` : ""}. {d.a2LastAssemblyId ? `The last assembly transferred was ${d.a2LastAssemblyId}.` : ""} All removed fuel has been transferred to {d.a2FuelDestination || "[fuel storage destination]"}.</p>
            {d.a2AdditionalInfo && <p>{d.a2AdditionalInfo}</p>}
            <p>The licensee acknowledges that, as a result of this certification, the facility's licenses are amended pursuant to 10 CFR 50.82(a)(3) and the exemptions set forth in 10 CFR 50.12 are no longer applicable.</p>
            <p>If you have any questions, please contact {d.contactName || "[Contact Name]"}{d.contactTitle ? `, ${d.contactTitle},` : ""} at {d.contactPhone || "[Phone]"}{d.contactEmail ? ` or ${d.contactEmail}` : ""}.</p>
            <p>Sincerely,</p>
            <div className="mt-8 mb-4"><div className="border-b border-black w-64" /><p className="mt-1">{d.a2SignatoryName || "[Signatory Name]"}</p><p>{d.a2SignatoryTitle || "[Title]"}</p><p>{d.licenseeName || "[Licensee Name]"}</p></div>
          </div>
        </div>
      )}
    </div>
  );
}
