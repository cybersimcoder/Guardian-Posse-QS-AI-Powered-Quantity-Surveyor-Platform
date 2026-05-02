/**
 * LLRW Shipping Manifest — NRC Form 541 / 542 / 543
 *
 * Required paperwork for every LLRW shipment to a licensed disposal facility.
 * NRC Form 541 = Uniform Low-Level Radioactive Waste Manifest (Cover Sheet)
 * NRC Form 542 = Manifest — Container & Waste Description
 * NRC Form 543 = Manifest — Transport Category / Shipment Details
 *
 * Incorrect manifests are a leading cause of waste shipment rejection at disposal
 * facilities and are an NRC inspection finding category. This builder pulls from
 * waste characterization data and auto-populates the DOT/NRC required fields.
 *
 * References:
 *   - 10 CFR 20.2006 — NRC Form 541 requirement
 *   - 10 CFR 61.80 — Waste generator requirements
 *   - 49 CFR Part 172 — Hazardous Materials Transportation (DOT)
 *   - 49 CFR Part 173.433–435 — Radioactive material classification
 *   - NRC Regulatory Guide 4.16 — LLRW Manifests
 *   - NRC Inspection Procedure 84850 — LLRW waste generator inspection
 */

import { useState } from "react";
import { useParams } from "wouter";
import { HubAutoFill } from "@/components/HubAutoFill";
import { RegContextPanel } from "@/components/RegContextPanel";
import {
  Truck, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Info, AlertTriangle, Plus, Trash2, Package, Shield, FileText,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface ContainerRecord {
  id: string; containerSerial: string; packageType: string;
  physicalForm: string; volume: string; mass: string;
  nuclides: string; activityPerContainer: string; activityUnits: string;
  wasteClass: string; dotCategory: string; surfaceDoseRate: string;
  transportIndex: string; exclusiveCargo: boolean; notes: string;
}

interface ManifestState {
  // Generator (NRC Form 541 §A)
  generatorName: string; generatorLicenseNo: string; generatorAddress: string;
  generatorCity: string; generatorState: string; generatorZip: string;
  generatorPhone: string; generatorEPAId: string;
  // Waste Description Summary
  totalVolume: string; totalMass: string; totalActivity: string;
  activityUnits: string; wasteClass: string; wcrReference: string;
  // Consignee / Disposal Facility
  disposalFacilityName: string; disposalFacilityLicenseNo: string;
  disposalFacilityAddress: string; disposalFacilityState: string;
  disposalFacilityPhone: string;
  // Carrier / Transport
  carrierName: string; carrierDotRegistration: string;
  vehiclePlateNo: string; truckCompanyName: string;
  expectedShipDate: string; specialInstructions: string;
  // DOT Classification
  properShippingName: string; hazardClass: string; unNumber: string;
  packagingGroup: string; dotLabelRequired: string;
  // Containers (NRC Form 542)
  containers: ContainerRecord[];
  // Certifications
  generatorCertName: string; generatorCertDate: string;
  carrierCertName: string; carrierCertDate: string;
  manifestNumber: string; manifestDate: string;
}

const newContainer = (): ContainerRecord => ({
  id: crypto.randomUUID(), containerSerial: "", packageType: "B-25 Box",
  physicalForm: "Dry active waste (DAW)", volume: "", mass: "",
  nuclides: "", activityPerContainer: "", activityUnits: "mCi",
  wasteClass: "A", dotCategory: "Type A", surfaceDoseRate: "", transportIndex: "0",
  exclusiveCargo: false, notes: "",
});

const defaultState: ManifestState = {
  generatorName: "", generatorLicenseNo: "", generatorAddress: "",
  generatorCity: "", generatorState: "", generatorZip: "",
  generatorPhone: "", generatorEPAId: "",
  totalVolume: "", totalMass: "", totalActivity: "",
  activityUnits: "mCi", wasteClass: "A", wcrReference: "",
  disposalFacilityName: "EnergySolutions, LLC", disposalFacilityLicenseNo: "UT 2300249",
  disposalFacilityAddress: "10711 Hwy 40, Clive, UT 84029",
  disposalFacilityState: "UT", disposalFacilityPhone: "(801) 281-4748",
  carrierName: "", carrierDotRegistration: "", vehiclePlateNo: "",
  truckCompanyName: "", expectedShipDate: "", specialInstructions: "",
  properShippingName: "Radioactive Material, Low Specific Activity (LSA-II)",
  hazardClass: "7 (Radioactive)", unNumber: "UN3321",
  packagingGroup: "N/A (Class 7)", dotLabelRequired: "Radioactive Yellow-II",
  containers: [],
  generatorCertName: "", generatorCertDate: "",
  carrierCertName: "", carrierCertDate: "",
  manifestNumber: "", manifestDate: "",
};

const DISPOSAL_FACILITIES = [
  { name: "EnergySolutions, LLC — Clive, UT", license: "UT 2300249", address: "10711 Hwy 40, Clive, UT 84029", phone: "(801) 281-4748", state: "UT" },
  { name: "US Ecology — Grand View, ID", license: "ID-RW-0001", address: "1000 Grandview Rd, Grandview, ID 83624", phone: "(208) 834-2171", state: "ID" },
  { name: "Waste Control Specialists — Andrews, TX", license: "LR0004", address: "9998 Hwy 176, Andrews, TX 79714", phone: "(432) 523-7600", state: "TX" },
  { name: "Other (enter manually)", license: "", address: "", phone: "", state: "" },
];

const SECTIONS = [
  { id: "gen",    icon: FileText,  label: "NRC Form 541 — Generator Information",    reg: "10 CFR 20.2006(a)" },
  { id: "waste",  icon: Package,   label: "Waste Stream Summary",                    reg: "10 CFR 61.80 / NRC RG 4.16" },
  { id: "dest",   icon: Truck,     label: "Consignee & Disposal Facility",           reg: "10 CFR 20.2006(b)" },
  { id: "trans",  icon: Truck,     label: "Carrier & Transport Information",         reg: "49 CFR 172 / 173" },
  { id: "dot",    icon: Shield,    label: "DOT Classification (NRC Form 543)",       reg: "49 CFR 173.433" },
  { id: "cont",   icon: Package,   label: "NRC Form 542 — Container Descriptions",  reg: "10 CFR 20.2006(c)" },
  { id: "cert",   icon: CheckCircle2, label: "Certifications & Manifest Signatures",reg: "10 CFR 20.2006(d)" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: ManifestState): boolean {
  switch (id) {
    case "gen":   return [d.generatorName, d.generatorLicenseNo, d.generatorAddress].every(f);
    case "waste": return [d.totalVolume, d.totalActivity, d.wasteClass].every(f);
    case "dest":  return [d.disposalFacilityName, d.disposalFacilityLicenseNo].every(f);
    case "trans": return [d.carrierName, d.expectedShipDate].every(f);
    case "dot":   return [d.properShippingName, d.unNumber, d.dotLabelRequired].every(f);
    case "cont":  return d.containers.length > 0;
    case "cert":  return [d.generatorCertName, d.generatorCertDate, d.manifestNumber].every(f);
    default:      return false;
  }
}

const WASTE_CLASSES = ["A", "B", "C", "GTCC", "Mixed LLW"];
const CLASS_COLORS: Record<string, string> = {
  "A": "text-green-400", "B": "text-yellow-400", "C": "text-orange-400",
  "GTCC": "text-red-400", "Mixed LLW": "text-purple-400",
};

export default function LLRWManifest() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<ManifestState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ gen: true });
  const [hubApplied, setHubApplied] = useState(0);
  const applyHub = (hub: import("@/hooks/useProjectHub").ProjectHub) => {
    setD(p => ({
      ...p,
      generatorName:        hub.facilityName     || p.generatorName,
      generatorLicenseNo:   hub.licenseNumber    || p.generatorLicenseNo,
      generatorState:       hub.state            || p.generatorState,
      generatorAddress:     hub.address          || p.generatorAddress,
      disposalFacilityName: hub.disposalFacility ? hub.disposalFacility.split(" (")[0] : p.disposalFacilityName,
    }));
    setHubApplied(p => p + 1);
  };

  const set = (k: keyof ManifestState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof ManifestState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const addContainer = () => setD(p => ({ ...p, containers: [...p.containers, newContainer()] }));
  const removeContainer = (id: string) => setD(p => ({ ...p, containers: p.containers.filter(c => c.id !== id) }));
  const setContainer = (id: string, k: keyof ContainerRecord, v: any) =>
    setD(p => ({ ...p, containers: p.containers.map(c => c.id === id ? { ...c, [k]: v } : c) }));

  const selectFacility = (name: string) => {
    const fac = DISPOSAL_FACILITIES.find(f => f.name === name);
    if (fac && fac.license) {
      setD(p => ({
        ...p,
        disposalFacilityName: fac.name,
        disposalFacilityLicenseNo: fac.license,
        disposalFacilityAddress: fac.address,
        disposalFacilityState: fac.state,
        disposalFacilityPhone: fac.phone,
      }));
    } else {
      setVal("disposalFacilityName", name);
    }
  };

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);
  const totalTI = d.containers.reduce((sum, c) => sum + (parseFloat(c.transportIndex) || 0), 0);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">LLRW SHIPPING MANIFEST — NRC FORMS 541/542/543</h1>
        <p className="text-sm">Manifest No. {d.manifestNumber} | {d.generatorName} | {d.manifestDate}</p>
        <p className="text-sm">Generator License: {d.generatorLicenseNo} | Disposal: {d.disposalFacilityName}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Truck className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">LLRW Shipping Manifest</h1>
            </div>
            <p className="text-slate-400 text-sm">NRC Form 541 / 542 / 543 · 10 CFR 20.2006 · 49 CFR 172–173</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">NRC Form 541</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">10 CFR 20.2006</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">49 CFR 172</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print Manifest
          </Button>
        </div>

        {d.containers.length > 0 && (
          <div className="mt-4 grid grid-cols-4 gap-3">
            {[
              { label: "Containers", value: d.containers.length, color: "text-white" },
              { label: "Class", value: d.wasteClass || "—", color: CLASS_COLORS[d.wasteClass] || "text-white" },
              { label: "Total TI", value: totalTI.toFixed(2), color: totalTI > 50 ? "text-red-400" : totalTI > 10 ? "text-yellow-400" : "text-green-400" },
              { label: "Volume", value: d.totalVolume || "—", color: "text-white" },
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

        {totalTI > 50 && (
          <Card className="mt-3 bg-red-950/40 border border-red-700/50">
            <CardContent className="p-3 text-red-300 text-xs flex gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>Total Transport Index (TI) = {totalTI.toFixed(2)} exceeds 50. This shipment requires <strong>EXCLUSIVE USE</strong> transport (49 CFR 173.441). Ensure carrier is aware and vehicle placarding is correct.</span>
            </CardContent>
          </Card>
        )}

        <Card className="mt-3 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Manifest Completeness</span>
              <span className="text-sm font-bold text-orange-400">{completedCount} / {SECTIONS.length} sections</span>
            </div>
            <Progress value={pct} className="h-2" />
          </CardContent>
        </Card>
      </div>

      <HubAutoFill
        onApply={applyHub}
        fields={["Generator Name", "License No.", "State", "Disposal Facility"]}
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

                {sec.id === "gen" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Generator Name (Licensee) *</Label><Input value={d.generatorName} onChange={set("generatorName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>NRC / Agreement State License No. *</Label><Input value={d.generatorLicenseNo} onChange={set("generatorLicenseNo")} placeholder="NPF-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Generator Street Address *</Label><Input value={d.generatorAddress} onChange={set("generatorAddress")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>City</Label><Input value={d.generatorCity} onChange={set("generatorCity")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>State</Label><Input value={d.generatorState} onChange={set("generatorState")} placeholder="NY" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>ZIP</Label><Input value={d.generatorZip} onChange={set("generatorZip")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Generator Phone</Label><Input value={d.generatorPhone} onChange={set("generatorPhone")} placeholder="(555) 000-0000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>EPA/State Generator ID (if required)</Label><Input value={d.generatorEPAId} onChange={set("generatorEPAId")} placeholder="NYD000000000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "waste" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Total Volume *</Label><Input value={d.totalVolume} onChange={set("totalVolume")} placeholder="320 ft³" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Total Mass</Label><Input value={d.totalMass} onChange={set("totalMass")} placeholder="12,400 lb" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Total Activity *</Label><Input value={d.totalActivity} onChange={set("totalActivity")} placeholder="0.48" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Activity Units</Label>
                        <Select value={d.activityUnits} onValueChange={v => setVal("activityUnits", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>{["Ci","mCi","µCi","TBq","GBq","MBq"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label>10 CFR 61 Waste Class *</Label>
                        <Select value={d.wasteClass} onValueChange={v => setVal("wasteClass", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>{WASTE_CLASSES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label>WCR Reference</Label><Input value={d.wcrReference} onChange={set("wcrReference")} placeholder="WCR-2026-003, Rev. 0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    {d.wasteClass === "GTCC" && (
                      <div className="p-3 bg-red-950/40 border border-red-700/50 rounded text-red-300 text-xs">
                        <AlertTriangle className="h-3 w-3 inline mr-1" />
                        <strong>GTCC WASTE:</strong> Greater-Than-Class-C waste cannot be disposed of at commercial LLRW facilities. Requires DOE acceptance and NRC approval per 10 CFR 61.55(a)(2)(iv) and 10 CFR 61.58.
                      </div>
                    )}
                  </>
                )}

                {sec.id === "dest" && (
                  <>
                    <div>
                      <Label>Disposal Facility</Label>
                      <Select value={d.disposalFacilityName} onValueChange={selectFacility}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>{DISPOSAL_FACILITIES.map(f => <SelectItem key={f.name} value={f.name}>{f.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Facility License No. *</Label><Input value={d.disposalFacilityLicenseNo} onChange={set("disposalFacilityLicenseNo")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Facility Phone</Label><Input value={d.disposalFacilityPhone} onChange={set("disposalFacilityPhone")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Facility Address</Label><Input value={d.disposalFacilityAddress} onChange={set("disposalFacilityAddress")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "trans" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Carrier / Shipping Company *</Label><Input value={d.carrierName} onChange={set("carrierName")} placeholder="XYZ Radioactive Transport, Inc." className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>DOT Registration No.</Label><Input value={d.carrierDotRegistration} onChange={set("carrierDotRegistration")} placeholder="DOT 123456" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Vehicle / Trailer Plate No.</Label><Input value={d.vehiclePlateNo} onChange={set("vehiclePlateNo")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Expected Ship Date *</Label><Input type="date" value={d.expectedShipDate} onChange={set("expectedShipDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Special Transport Instructions</Label><Input value={d.specialInstructions} onChange={set("specialInstructions")} placeholder="Exclusive use shipment — no co-loading. Gamma dose rate at package surface max 200 mR/hr. Contact RP before opening." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "dot" && (
                  <>
                    <div className="p-3 bg-blue-950/40 border border-blue-800/50 rounded text-blue-300 text-xs mb-2">
                      <Info className="h-3 w-3 inline mr-1" />
                      DOT proper shipping name, UN number, and labeling requirements are determined by the radioactive material classification under 49 CFR 173.403–173.441. Verify with your HP and DOT-trained shipper.
                    </div>
                    <div><Label>DOT Proper Shipping Name *</Label>
                      <Select value={d.properShippingName} onValueChange={v => setVal("properShippingName", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Radioactive Material, Low Specific Activity (LSA-II)">Radioactive Material, Low Specific Activity (LSA-II) — UN3321</SelectItem>
                          <SelectItem value="Radioactive Material, Low Specific Activity (LSA-III)">Radioactive Material, Low Specific Activity (LSA-III) — UN3322</SelectItem>
                          <SelectItem value="Radioactive Material, Type A Package">Radioactive Material, Type A Package — UN2915</SelectItem>
                          <SelectItem value="Radioactive Material, Type B(U) Package">Radioactive Material, Type B(U) Package — UN2916</SelectItem>
                          <SelectItem value="Radioactive Material, Surface Contaminated Object (SCO-I)">Radioactive Material, Surface Contaminated Object (SCO-I) — UN2913</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Hazard Class *</Label><Input value={d.hazardClass} onChange={set("hazardClass")} placeholder="7 (Radioactive)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>UN Number *</Label><Input value={d.unNumber} onChange={set("unNumber")} placeholder="UN3321" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>DOT Label Required *</Label>
                        <Select value={d.dotLabelRequired} onValueChange={v => setVal("dotLabelRequired", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Radioactive White-I">Radioactive White-I (TI ≤ 0.05, surface ≤ 0.5 mR/hr)</SelectItem>
                            <SelectItem value="Radioactive Yellow-II">Radioactive Yellow-II (TI ≤ 1.0)</SelectItem>
                            <SelectItem value="Radioactive Yellow-III">Radioactive Yellow-III (TI 1–10)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </>
                )}

                {sec.id === "cont" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Add each individual container / package in this shipment</p>
                      <Button onClick={addContainer} size="sm" className="bg-orange-600 hover:bg-orange-700"><Plus className="h-4 w-4 mr-1" /> Add Container</Button>
                    </div>
                    {d.containers.length === 0 && (
                      <div className="text-center py-6 text-slate-500 border border-dashed border-slate-700 rounded-lg">No containers added</div>
                    )}
                    {d.containers.map((c, idx) => (
                      <div key={c.id} className="p-3 rounded border border-slate-700 bg-slate-800/40">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-orange-400">Container #{idx + 1} {c.containerSerial && `— ${c.containerSerial}`}</span>
                          <Button onClick={() => removeContainer(c.id)} size="sm" variant="ghost" className="text-red-400 h-6 w-6 p-0"><Trash2 className="h-3 w-3" /></Button>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                          <div><Label className="text-xs">Serial No.</Label><Input value={c.containerSerial} onChange={e => setContainer(c.id, "containerSerial", e.target.value)} placeholder="B25-2026-001" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Package Type</Label>
                            <Select value={c.packageType} onValueChange={v => setContainer(c.id, "packageType", v)}>
                              <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-7"><SelectValue /></SelectTrigger>
                              <SelectContent>{["B-25 Box","55-gal Drum","HIC (High Integrity Container)","Super Sack","Type A Package","Liner in Box"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div><Label className="text-xs">Physical Form</Label>
                            <Select value={c.physicalForm} onValueChange={v => setContainer(c.id, "physicalForm", v)}>
                              <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-7"><SelectValue /></SelectTrigger>
                              <SelectContent>{["Dry active waste (DAW)","Concrete rubble","Metal scrap","Soil","Resin/Filter media","Activated metal","Solidified liquid"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div><Label className="text-xs">Waste Class</Label>
                            <Select value={c.wasteClass} onValueChange={v => setContainer(c.id, "wasteClass", v)}>
                              <SelectTrigger className="bg-slate-900 border-slate-600 mt-1 text-xs h-7"><SelectValue /></SelectTrigger>
                              <SelectContent>{WASTE_CLASSES.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-2">
                          <div><Label className="text-xs">Volume (ft³)</Label><Input value={c.volume} onChange={e => setContainer(c.id, "volume", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Mass (lb)</Label><Input value={c.mass} onChange={e => setContainer(c.id, "mass", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Nuclides</Label><Input value={c.nuclides} onChange={e => setContainer(c.id, "nuclides", e.target.value)} placeholder="Cs-137, Co-60" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Activity (mCi)</Label><Input value={c.activityPerContainer} onChange={e => setContainer(c.id, "activityPerContainer", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                          <div><Label className="text-xs">Transport Index</Label><Input value={c.transportIndex} onChange={e => setContainer(c.id, "transportIndex", e.target.value)} placeholder="0.0" className="bg-slate-900 border-slate-600 mt-1 text-xs h-7" /></div>
                        </div>
                      </div>
                    ))}
                    {d.containers.length > 0 && (
                      <div className="p-3 bg-slate-800 rounded text-xs grid grid-cols-3 gap-4">
                        <div>Total Containers: <strong className="text-white">{d.containers.length}</strong></div>
                        <div>Total TI: <strong className={totalTI > 50 ? "text-red-400" : "text-white"}>{totalTI.toFixed(2)}</strong></div>
                        <div>{totalTI > 50 ? <span className="text-red-400 font-semibold">EXCLUSIVE USE REQUIRED</span> : <span className="text-green-400">TI ≤ 50 — OK</span>}</div>
                      </div>
                    )}
                  </>
                )}

                {sec.id === "cert" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Manifest Number *</Label><Input value={d.manifestNumber} onChange={set("manifestNumber")} placeholder="MAN-2026-00047" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Manifest Date</Label><Input type="date" value={d.manifestDate} onChange={set("manifestDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="p-3 bg-slate-800 rounded text-xs text-slate-300 space-y-2">
                      <p className="font-semibold text-white">Generator Certification (10 CFR 20.2006):</p>
                      <p>I certify that the contents of this consignment are fully and accurately described above by proper shipping name and are classified, packed, marked, and labeled, and are in all respects in proper condition for transport by highway according to applicable international and national government regulations.</p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Generator Signatory Name *</Label><Input value={d.generatorCertName} onChange={set("generatorCertName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Generator Signature Date *</Label><Input type="date" value={d.generatorCertDate} onChange={set("generatorCertDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Carrier Signatory Name</Label><Input value={d.carrierCertName} onChange={set("carrierCertName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Carrier Signature Date</Label><Input type="date" value={d.carrierCertDate} onChange={set("carrierCertDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      {["Generator HP/Authorized Representative", "Carrier Driver / Representative"].map(r => (
                        <div key={r}><p className="text-xs text-slate-500 mb-1">{r}</p><div className="border-b border-slate-600 h-8 mt-4" /><p className="text-xs text-slate-500 mt-1">Signature / Date</p></div>
                      ))}
                    </div>
                    <p className="text-xs text-amber-300 border-t border-slate-700 pt-3">
                      <strong>Retention:</strong> Generator must retain a copy of this manifest for 3 years per 10 CFR 20.2006(c). If acknowledgment of receipt is not received from the disposal facility within 60 days, notify NRC per 10 CFR 20.2006(f).
                    </p>
                  </>
                )}

              </CardContent>
            )}
          </Card>
        );
      })}

      <RegContextPanel pageContext="waste" title="DOE PC/PM — LLRW Manifest & Transport Regs" />
    </div>
  );
}
