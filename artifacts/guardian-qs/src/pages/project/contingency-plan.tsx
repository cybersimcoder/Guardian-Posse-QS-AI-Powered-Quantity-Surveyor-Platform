/**
 * Radiological Contingency Plan (D&D-Specific)
 *
 * Emergency response planning for active decommissioning operations.
 * As sites transition, most licensees need a simplified emergency plan
 * amendment or a separate contingency plan for D&D operations.
 *
 * References:
 *   - 10 CFR 50.47(a)(1) — Emergency planning requirements
 *   - 10 CFR 50.47(c)(1) — Reduced emergency planning for decommissioning
 *   - 10 CFR 50.54(q) — Emergency plan changes
 *   - NUREG-1738 — Regulatory Basis for Decommissioning EP
 *   - NUREG-0654 / FEMA-REP-1 — Emergency Planning Criteria
 *   - RG 1.219 — Guidance on Making Changes to Emergency Plans
 */

import { useState } from "react";
import { useParams } from "wouter";
import {
  AlertTriangle, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  Phone, Shield, Users, Activity, Info, FileText, Radio,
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

interface EmergencyContact {
  role: string; name: string; primaryPhone: string; alternatePhone: string; available: string;
}

interface ContingencyState {
  // Admin
  facilityName: string; docketNumber: string; planNumber: string;
  planDate: string; revision: string; preparedBy: string;
  reviewedBy: string; approvedBy: string; planBasis: string;
  // Emergency Organization
  emergencyCoordinator: string; alternateEC: string;
  hpLead: string; alternateHP: string; facilityManager: string;
  contacts: EmergencyContact[];
  // Emergency Classifications
  unusualEvent: string; alertLevel: string; siteAreaEmergency: string;
  generalEmergency: string; decisionAuthority: string;
  // Notification Procedures
  internalNotification: string; nrcNotification: string;
  stateNotification: string; localNotification: string;
  notificationTimeGoal: string;
  // Protective Actions
  evacZones: string; assemblyAreas: string;
  respiratoryProtectionTrigger: string; shelterInPlace: string;
  accountabilityProcedure: string; reentryAuthorization: string;
  // Facilities & Equipment
  emergencyControlCenter: string; alternateControlPoint: string;
  radiologicalEquipment: string; firstAidFacility: string;
  communicationSystems: string;
  // Training & Drills
  trainingFrequency: string; drillTypes: string;
  lastDrillDate: string; nextDrillDate: string;
  // Plan Maintenance
  reviewFrequency: string; changeControlProcess: string;
  distributionList: string;
}

const defaultContact = (): EmergencyContact => ({
  role: "", name: "", primaryPhone: "", alternatePhone: "", available: "24/7",
});

const defaultState: ContingencyState = {
  facilityName: "", docketNumber: "", planNumber: "", planDate: "",
  revision: "0", preparedBy: "", reviewedBy: "", approvedBy: "",
  planBasis: "10 CFR 50.47(c)(1) — Reduced emergency planning basis for decommissioning facility with fuel in dry cask storage",
  emergencyCoordinator: "", alternateEC: "", hpLead: "", alternateHP: "",
  facilityManager: "",
  contacts: [
    { role: "Emergency Coordinator (Primary)", name: "", primaryPhone: "", alternatePhone: "", available: "24/7" },
    { role: "Emergency Coordinator (Alternate)", name: "", primaryPhone: "", alternatePhone: "", available: "24/7" },
    { role: "HP Lead", name: "", primaryPhone: "", alternatePhone: "", available: "On-call" },
    { role: "NRC Operations Center", name: "NRC Duty Officer", primaryPhone: "(301) 816-5100", alternatePhone: "(301) 816-5100", available: "24/7" },
    { role: "State Radiation Control Program", name: "", primaryPhone: "", alternatePhone: "", available: "Business hours / On-call" },
  ],
  unusualEvent: "", alertLevel: "", siteAreaEmergency: "", generalEmergency: "",
  decisionAuthority: "",
  internalNotification: "", nrcNotification: "", stateNotification: "",
  localNotification: "", notificationTimeGoal: "15 minutes to NRC (10 CFR 50.72)",
  evacZones: "", assemblyAreas: "", respiratoryProtectionTrigger: "",
  shelterInPlace: "", accountabilityProcedure: "", reentryAuthorization: "",
  emergencyControlCenter: "", alternateControlPoint: "", radiologicalEquipment: "",
  firstAidFacility: "", communicationSystems: "",
  trainingFrequency: "Annual", drillTypes: "", lastDrillDate: "", nextDrillDate: "",
  reviewFrequency: "Annual (or within 30 days of change per 10 CFR 50.54(q))",
  changeControlProcess: "", distributionList: "",
};

const SECTIONS = [
  { id: "admin",   icon: FileText,     label: "1. Plan Authority & Basis",         reg: "10 CFR 50.47(c)(1)" },
  { id: "org",     icon: Users,        label: "2. Emergency Organization",          reg: "NUREG-0654 §B" },
  { id: "contacts",icon: Phone,        label: "3. Emergency Contacts & Callout",   reg: "10 CFR 50.72 / NUREG-0654 §F" },
  { id: "class",   icon: AlertTriangle,label: "4. Emergency Classification System",reg: "NUREG-0654 §D / NUREG-1738" },
  { id: "notify",  icon: Radio,        label: "5. Notification Procedures",        reg: "10 CFR 50.72 / 50.73" },
  { id: "protect", icon: Shield,       label: "6. Protective Actions",             reg: "NUREG-0654 §J" },
  { id: "fac",     icon: Activity,     label: "7. Emergency Facilities & Equipment",reg: "NUREG-0654 §H" },
  { id: "training",icon: Users,        label: "8. Training & Drills",              reg: "NUREG-0654 §O" },
  { id: "maint",   icon: FileText,     label: "9. Plan Maintenance",               reg: "10 CFR 50.54(q)" },
];

function f(v: string) { return v.trim().length > 0; }

function secComplete(id: string, d: ContingencyState): boolean {
  switch (id) {
    case "admin":    return [d.facilityName, d.docketNumber, d.preparedBy, d.planDate, d.planBasis].every(f);
    case "org":      return [d.emergencyCoordinator, d.hpLead, d.decisionAuthority].every(f);
    case "contacts": return d.contacts.some(c => f(c.primaryPhone));
    case "class":    return [d.unusualEvent, d.alertLevel].every(f);
    case "notify":   return [d.internalNotification, d.nrcNotification].every(f);
    case "protect":  return [d.evacZones, d.assemblyAreas, d.accountabilityProcedure].every(f);
    case "fac":      return [d.emergencyControlCenter, d.radiologicalEquipment].every(f);
    case "training": return [d.trainingFrequency, d.drillTypes].every(f);
    case "maint":    return [d.reviewFrequency, d.changeControlProcess].every(f);
    default:         return false;
  }
}

export default function ContingencyPlan() {
  const { id: projectId } = useParams<{ id: string }>();
  const [d, setD] = useState<ContingencyState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ admin: true });

  const set = (k: keyof ContingencyState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(p => ({ ...p, [k]: e.target.value }));
  const setVal = (k: keyof ContingencyState, v: string) => setD(p => ({ ...p, [k]: v }));
  const toggle = (id: string) => setOpen(p => ({ ...p, [id]: !p[id] }));

  const setContact = (idx: number, k: keyof EmergencyContact, v: string) =>
    setD(p => ({ ...p, contacts: p.contacts.map((c, i) => i === idx ? { ...c, [k]: v } : c) }));
  const addContact = () => setD(p => ({ ...p, contacts: [...p.contacts, defaultContact()] }));
  const removeContact = (idx: number) => setD(p => ({ ...p, contacts: p.contacts.filter((_, i) => i !== idx) }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">RADIOLOGICAL CONTINGENCY PLAN — D&D OPERATIONS</h1>
        <p className="text-sm">10 CFR 50.47(c)(1) | {d.facilityName} — Docket {d.docketNumber} | Plan No. {d.planNumber} Rev. {d.revision}</p>
        <p className="text-sm">Effective Date: {d.planDate} | Approved: {d.approvedBy}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Radiological Contingency Plan</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 50.47(c)(1) · NUREG-1738 · D&D-Specific Emergency Planning</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.47</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1738</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">D&D Operations</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        <Card className="mt-3 bg-blue-950/40 border border-blue-800/50">
          <CardContent className="p-3 text-blue-300 text-xs flex gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Under 10 CFR 50.47(c)(1), once all fuel is in dry cask storage and the potential dose from a worst-case accident cannot exceed 1 rem at the site boundary, the NRC may approve a significantly reduced emergency plan. This document satisfies the reduced EP requirements for decommissioning facilities.</span>
          </CardContent>
        </Card>

        <Card className="mt-3 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Plan Completeness</span>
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
                      <div><Label>Plan Number</Label><Input value={d.planNumber} onChange={set("planNumber")} placeholder="ERP-D&D-001" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Effective Date *</Label><Input type="date" value={d.planDate} onChange={set("planDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Revision</Label><Input value={d.revision} onChange={set("revision")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Regulatory Basis for Reduced EP *</Label><Textarea value={d.planBasis} onChange={set("planBasis")} rows={2} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Prepared By *</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reviewed By</Label><Input value={d.reviewedBy} onChange={set("reviewedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Approved By</Label><Input value={d.approvedBy} onChange={set("approvedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "org" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Emergency Coordinator (Primary) *</Label><Input value={d.emergencyCoordinator} onChange={set("emergencyCoordinator")} placeholder="Name, Title" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Emergency Coordinator (Alternate)</Label><Input value={d.alternateEC} onChange={set("alternateEC")} placeholder="Name, Title" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>HP Lead (Primary) *</Label><Input value={d.hpLead} onChange={set("hpLead")} placeholder="Name, Title" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>HP Lead (Alternate)</Label><Input value={d.alternateHP} onChange={set("alternateHP")} placeholder="Name, Title" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div><Label>Decision Authority for Protective Actions *</Label><Input value={d.decisionAuthority} onChange={set("decisionAuthority")} placeholder="Emergency Coordinator has full authority to initiate protective actions, notify regulators, and evacuate site personnel without higher approval" className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "contacts" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">Emergency notification sequence — maintain current 24/7 contact information</p>
                      <Button onClick={addContact} size="sm" className="bg-orange-600 hover:bg-orange-700">+ Add Contact</Button>
                    </div>
                    {d.contacts.map((c, idx) => (
                      <div key={idx} className="p-3 rounded border border-slate-700 bg-slate-800/40">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-orange-400">Contact #{idx + 1}</span>
                          {idx >= 4 && <Button onClick={() => removeContact(idx)} size="sm" variant="ghost" className="text-red-400 h-6 text-xs">Remove</Button>}
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div><Label className="text-xs">Role</Label><Input value={c.role} onChange={e => setContact(idx, "role", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                          <div><Label className="text-xs">Name</Label><Input value={c.name} onChange={e => setContact(idx, "name", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                          <div><Label className="text-xs">Primary Phone</Label><Input value={c.primaryPhone} onChange={e => setContact(idx, "primaryPhone", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                          <div><Label className="text-xs">Alternate Phone</Label><Input value={c.alternatePhone} onChange={e => setContact(idx, "alternatePhone", e.target.value)} className="bg-slate-900 border-slate-600 mt-1 text-sm" /></div>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {sec.id === "class" && (
                  <>
                    <p className="text-xs text-slate-400 mb-2">Emergency Action Levels (EALs) must be site-specific and graded by consequence. For most decommissioning sites, only Unusual Event and Alert are applicable.</p>
                    {[
                      { key: "unusualEvent" as const, label: "Unusual Event (lowest) *", example: "Loss of two or more security personnel on duty; radiation monitor alarm unexplained after 15 minutes; spill of radioactive material requiring cleanup" },
                      { key: "alertLevel" as const, label: "Alert *", example: "Uncontrolled release of radioactive material exceeding 10× effluent limit; fire in radiological controlled area; medical emergency involving radiological exposure" },
                      { key: "siteAreaEmergency" as const, label: "Site Area Emergency (if applicable)", example: "Generally not applicable for decommissioning sites — use if ISFSI or remaining radioactive materials could produce significant dose at site boundary" },
                      { key: "generalEmergency" as const, label: "General Emergency (if applicable)", example: "Generally not applicable for decommissioning sites with fuel in dry cask storage" },
                    ].map(item => (
                      <div key={item.key}>
                        <Label>{item.label}</Label>
                        <Textarea value={d[item.key]} onChange={set(item.key)} rows={2} placeholder={`Example: ${item.example}`} className="bg-slate-800 border-slate-600 mt-1" />
                      </div>
                    ))}
                  </>
                )}

                {sec.id === "notify" && (
                  <>
                    <div><Label>Internal Notification Procedure *</Label><Textarea value={d.internalNotification} onChange={set("internalNotification")} rows={2} placeholder="1. Personnel observing emergency condition notifies EC immediately by radio or phone.\n2. EC confirms classification, initiates accountability.\n3. EC activates callout list via automated notification system or phone tree..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>NRC Notification (10 CFR 50.72) *</Label><Textarea value={d.nrcNotification} onChange={set("nrcNotification")} rows={2} placeholder="EC notifies NRC Operations Center at (301) 816-5100 within 4 hours for Alert or above (immediate notification for events within 15 minutes for Emergency Class). EC provides: facility name, docket number, event classification, description, personnel impact..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>State Radiation Control Notification *</Label><Input value={d.stateNotification} onChange={set("stateNotification")} placeholder="State Radiation Control Program notified at [phone] within 1 hour of Alert classification or above" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Local Authority Notification</Label><Input value={d.localNotification} onChange={set("localNotification")} placeholder="County Emergency Management at [phone] — notification as appropriate to event classification" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Notification Time Goal</Label><Input value={d.notificationTimeGoal} onChange={set("notificationTimeGoal")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "protect" && (
                  <>
                    <div><Label>Evacuation Zones / Affected Areas *</Label><Input value={d.evacZones} onChange={set("evacZones")} placeholder="Site evacuation zone: all personnel within Exclusion Area Boundary (EAB). Non-essential personnel evacuate to assembly area immediately upon Alert declaration." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Assembly Areas *</Label><Input value={d.assemblyAreas} onChange={set("assemblyAreas")} placeholder="Primary: Main parking lot (north gate), upwind of facilities. Alternate: Administrative building parking (east side)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Respiratory Protection Trigger</Label><Input value={d.respiratoryProtectionTrigger} onChange={set("respiratoryProtectionTrigger")} placeholder="Half-face P100 respirator required if airborne radioactivity > 1/10 DAC. Full-face SCBA if > DAC. HP establishes controls based on air sample results." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Personnel Accountability Procedure *</Label><Textarea value={d.accountabilityProcedure} onChange={set("accountabilityProcedure")} rows={2} placeholder="EC declares accountability within 30 minutes of Alert or above. Each supervisor accounts for personnel in their area using badge control/dosimetry records. Security verifies all personnel at assembly area. Unaccounted personnel reported to EC immediately for search..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Re-entry Authorization</Label><Input value={d.reentryAuthorization} onChange={set("reentryAuthorization")} placeholder="Re-entry authorized by EC only after source and hazard confirmed controlled. HP surveys entry path and establishes dose rate limits for re-entry team." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

                {sec.id === "fac" && (
                  <>
                    <div><Label>Emergency Control Center *</Label><Input value={d.emergencyControlCenter} onChange={set("emergencyControlCenter")} placeholder="Security building, Room 102 — equipped with: phone (direct to NRC), radio communication, facility maps, emergency procedures, dosimetry equipment, HP monitoring kit" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Alternate Control Point</Label><Input value={d.alternateControlPoint} onChange={set("alternateControlPoint")} placeholder="Administrative building main conference room — activated if Security building inaccessible" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Radiological Emergency Equipment *</Label><Textarea value={d.radiologicalEquipment} onChange={set("radiologicalEquipment")} rows={2} placeholder="Emergency kit (Security Bldg. storage closet): HP instruments (calibrated, in date), dosimeters (TLD + ED), respiratory protection (half-face P100 x 10, SCBA x 2), decon kit, first aid kit, emergency procedures binder, NRC notification form..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>First Aid / Medical Facility</Label><Input value={d.firstAidFacility} onChange={set("firstAidFacility")} placeholder="On-site first aid room (Security Bldg.); hospital: Regional Medical Center (12 miles, 15 min)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Communication Systems</Label><Input value={d.communicationSystems} onChange={set("communicationSystems")} placeholder="Two-way radios (all HP staff), site PA system, dedicated NRC phone line, cell phones, backup generator for all communication systems" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "training" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Training Frequency *</Label><Input value={d.trainingFrequency} onChange={set("trainingFrequency")} placeholder="Annual emergency response training for all site personnel" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Drill Types *</Label><Input value={d.drillTypes} onChange={set("drillTypes")} placeholder="Annual tabletop exercise; biennial full-scale drill with NRC observer; quarterly accountability drills" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Last Drill Date</Label><Input type="date" value={d.lastDrillDate} onChange={set("lastDrillDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Next Scheduled Drill</Label><Input type="date" value={d.nextDrillDate} onChange={set("nextDrillDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "maint" && (
                  <>
                    <div><Label>Plan Review Frequency *</Label><Input value={d.reviewFrequency} onChange={set("reviewFrequency")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Change Control Process *</Label><Textarea value={d.changeControlProcess} onChange={set("changeControlProcess")} rows={3} placeholder="Changes to this plan are controlled per 10 CFR 50.54(q). Changes that reduce effectiveness require prior NRC approval. Administrative changes and improvements may be implemented per the 10 CFR 50.54(q) evaluation process. All changes documented in revision history and distributed to holders of record." className="bg-slate-800 border-slate-600 mt-1" /></div>
                    <div><Label>Distribution List</Label><Textarea value={d.distributionList} onChange={set("distributionList")} rows={2} placeholder="NRC (submit to ADAMS), State Radiation Control Program, local county emergency management, all site emergency response personnel, on-site security, decommissioning contractor HP leads..." className="bg-slate-800 border-slate-600 mt-1" /></div>
                  </>
                )}

              </CardContent>
            )}
          </Card>
        );
      })}

      <Card className="border-slate-700 bg-slate-900/60">
        <CardContent className="p-4">
          <h3 className="font-semibold text-white mb-3">Plan Approval Signatures</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["Prepared By / EP Coordinator", "Reviewed By / HP Manager", "Approved By / Decommissioning Manager"].map(r => (
              <div key={r}><p className="text-xs text-slate-500 mb-1">{r}</p><div className="border-b border-slate-600 h-8 mt-4" /><p className="text-xs text-slate-500 mt-1">Signature / Date</p></div>
            ))}
          </div>
        </CardContent>
      </Card>

      <RegContextPanel pageContext="risk" title="DOE PC/PM — Contingency & Risk Regs" />
    </div>
  );
}
