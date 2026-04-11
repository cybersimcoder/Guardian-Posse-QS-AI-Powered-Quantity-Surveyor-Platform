/**
 * Post-Shutdown Decommissioning Activities Report (PSDAR) Builder
 *
 * Required by 10 CFR 50.82(a)(4) within 2 years of permanent shutdown.
 * This tool structures the PSDAR document, validates completeness,
 * and generates a print-ready document.
 *
 * PSDAR Required Sections per 10 CFR 50.82(a)(4)(i–iv):
 *   (i)  Description of planned decommissioning activities
 *   (ii) Schedule for completion
 *   (iii) Estimate of expected costs
 *   (iv) Environmental impact consideration (no significant impacts statement)
 */

import { useState, useRef } from "react";
import { HubAutoFill } from "@/components/HubAutoFill";
import { AIAssistButton } from "@/components/AIAssistButton";
import {
  FileText, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  BookOpen, DollarSign, CalendarDays, Leaf, Building2, Shield, Info,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

// ─── Types & State ────────────────────────────────────────────────────────────

interface FacilityInfo {
  facilityName: string; docketNumber: string; licenseNumber: string;
  reactorType: string; shutdownDate: string; psdarDate: string;
  licenseeContact: string; contactPhone: string; contactEmail: string;
  facilityAddress: string; nrcRegion: string;
}

interface DecomActivities {
  decommissioningOption: string;
  generalDescription: string;
  phase1Activities: string;
  phase2Activities: string;
  phase3Activities: string;
  wasteManagementApproach: string;
  siteSurveillancePlan: string;
  radiologicalSurveyApproach: string;
}

interface Schedule {
  startYear: string; completionYear: string;
  phase1End: string; phase2End: string; phase3End: string;
  milestonesJson: string;
}

interface CostEstimate {
  totalEstimate: string; radiologicalDecom: string;
  siteRestoration: string; ltMonitoring: string;
  trustFundBalance: string; annualEscrow: string;
  costBasis: string;
}

interface EnvImpact {
  genericEisReliance: boolean; siteSpecificConsiderations: string;
  noSignificantImpactStatement: string; wetlandsInvolved: boolean;
  groundwaterConcerns: string; airborneReleaseControl: string;
}

interface Certifications {
  certifierName: string; certifierTitle: string;
  certifierLicense: string; certificationDate: string;
  executiveSignerName: string; executiveSignerTitle: string;
}

const DECOM_OPTIONS = ["DECON", "SAFSTOR", "ENTOMB", "Combination DECON/SAFSTOR"];
const NRC_REGIONS = ["Region I (King of Prussia, PA)", "Region II (Atlanta, GA)", "Region III (Lisle, IL)", "Region IV (Arlington, TX)"];
const REACTOR_TYPES = ["PWR (Pressurized Water Reactor)", "BWR (Boiling Water Reactor)", "PHWR (Pressurized Heavy Water)", "Gas-Cooled Reactor", "Research Reactor", "Other"];

// ─── Section Component ────────────────────────────────────────────────────────

function Section({
  num, title, icon: Icon, complete, children, defaultOpen = false,
}: {
  num: string; title: string; icon: React.ComponentType<{ className?: string }>;
  complete: boolean; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className={`border transition-all ${complete ? "border-emerald-500/20" : "border-border/60"}`}>
      <div className="flex items-center justify-between p-4 cursor-pointer" onClick={() => setOpen(o => !o)}>
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${complete ? "bg-emerald-500/10 border border-emerald-500/30" : "bg-orange-500/10 border border-orange-500/30"}`}>
            {complete ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Icon className="w-4 h-4 text-orange-400" />}
          </div>
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Section {num}</p>
            <p className="font-semibold text-sm">{title}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={complete ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-orange-500/20 text-orange-400 border-orange-500/30"}>
            {complete ? "Complete" : "Incomplete"}
          </Badge>
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </div>
      {open && <div className="px-4 pb-4 border-t border-border/40 pt-4">{children}</div>}
    </Card>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function PSDARBuilder() {
  const [facility, setFacility] = useState<FacilityInfo>({
    facilityName: "", docketNumber: "", licenseNumber: "",
    reactorType: "PWR (Pressurized Water Reactor)", shutdownDate: "",
    psdarDate: new Date().toISOString().slice(0, 10),
    licenseeContact: "", contactPhone: "", contactEmail: "",
    facilityAddress: "", nrcRegion: "Region I (King of Prussia, PA)",
  });

  const [activities, setActivities] = useState<DecomActivities>({
    decommissioningOption: "DECON",
    generalDescription: "",
    phase1Activities: "Preparation and planning activities including:\n• Defueling and spent fuel transfer to dry cask storage\n• Isolation and deactivation of non-essential systems\n• Site characterization surveys\n• Removal of hazardous materials",
    phase2Activities: "Major decontamination and dismantlement including:\n• Primary system decontamination\n• Reactor vessel and internals segmentation\n• Large component removal and packaging\n• Building decontamination\n• Radiological surveys per MARSSIM",
    phase3Activities: "Site restoration and license termination including:\n• Final Status Survey (FSS) per NUREG-1575\n• Soil remediation (if required)\n• Building demolition\n• License termination application submission",
    wasteManagementApproach: "Low-level radioactive waste (LLRW) will be classified per 10 CFR 61 and shipped to a licensed LLRW disposal facility. Greater-than-Class-C (GTCC) waste will be managed in accordance with NRC requirements pending DOE acceptance.",
    siteSurveillancePlan: "Site surveillance will be conducted per the Defueling Completion Report schedule. Perimeter and groundwater monitoring will continue throughout decommissioning.",
    radiologicalSurveyApproach: "Radiological surveys will be conducted in accordance with NUREG-1575 (MARSSIM). Final Status Surveys will use the Wilcoxon Rank Sum test with DCGL values derived per NUREG-1757.",
  });

  const [schedule, setSchedule] = useState<Schedule>({
    startYear: new Date().getFullYear().toString(),
    completionYear: (new Date().getFullYear() + 10).toString(),
    phase1End: (new Date().getFullYear() + 2).toString(),
    phase2End: (new Date().getFullYear() + 7).toString(),
    phase3End: (new Date().getFullYear() + 10).toString(),
    milestonesJson: "",
  });

  const [costs, setCosts] = useState<CostEstimate>({
    totalEstimate: "", radiologicalDecom: "", siteRestoration: "",
    ltMonitoring: "", trustFundBalance: "", annualEscrow: "",
    costBasis: "Cost estimate developed in accordance with 10 CFR 50.75 and NUREG-1757 Vol. 3. Estimate includes cost contingency per NUREG/CR-6174.",
  });

  const [env, setEnv] = useState<EnvImpact>({
    genericEisReliance: true,
    siteSpecificConsiderations: "",
    noSignificantImpactStatement: "The licensee has reviewed the proposed decommissioning activities and determined that they will not result in any environmental impacts that are significantly different from those described in the NRC's Generic Environmental Impact Statement for decommissioning (NUREG-0586). No site-specific environmental impact statement is required.",
    wetlandsInvolved: false,
    groundwaterConcerns: "",
    airborneReleaseControl: "All airborne releases will be controlled in accordance with 10 CFR 20 and site-specific procedures. HEPA filtration and continuous air monitoring will be maintained during active decontamination.",
  });

  const [certs, setCerts] = useState<Certifications>({
    certifierName: "", certifierTitle: "Radiation Safety Officer",
    certifierLicense: "", certificationDate: new Date().toISOString().slice(0, 10),
    executiveSignerName: "", executiveSignerTitle: "Vice President, Decommissioning",
  });

  const setF = <T extends object>(setter: React.Dispatch<React.SetStateAction<T>>, key: keyof T, val: any) =>
    setter(prev => ({ ...prev, [key]: val }));

  // Completeness scoring
  const facilityComplete = !!(facility.facilityName && facility.docketNumber && facility.licenseNumber && facility.shutdownDate);
  const activitiesComplete = !!(activities.generalDescription && activities.phase1Activities && activities.wasteManagementApproach);
  const scheduleComplete = !!(schedule.startYear && schedule.completionYear && schedule.phase1End);
  const costsComplete = !!(costs.totalEstimate && costs.trustFundBalance);
  const envComplete = !!env.noSignificantImpactStatement;
  const certsComplete = !!(certs.certifierName && certs.executiveSignerName);

  const [hubApplied, setHubApplied] = useState(0);
  const applyHub = (hub: import("@/hooks/useProjectHub").ProjectHub) => {
    if (hub.facilityName || hub.docketNumber || hub.licenseNumber) {
      setFacility(p => ({
        ...p,
        facilityName:    hub.facilityName    || p.facilityName,
        docketNumber:    hub.docketNumber    || p.docketNumber,
        licenseNumber:   hub.licenseNumber   || p.licenseNumber,
        reactorType:     hub.reactorType     || p.reactorType,
        shutdownDate:    hub.shutdownDate    || p.shutdownDate,
        nrcRegion:       hub.nrcRegion       || p.nrcRegion,
        contactEmail:    hub.contactEmail    || p.contactEmail,
        facilityAddress: hub.address         || p.facilityAddress,
      }));
    }
    if (hub.decommAlternative) {
      setActivities(p => ({ ...p, decommissioningOption: hub.decommAlternative || p.decommissioningOption }));
    }
    if (hub.totalCostEstimate || hub.trustFundBalance) {
      setCosts(p => ({
        ...p,
        totalEstimate:     hub.totalCostEstimate  || p.totalEstimate,
        trustFundBalance:  hub.trustFundBalance   || p.trustFundBalance,
      }));
    }
    setHubApplied(p => p + 1);
  };

  const sections = [facilityComplete, activitiesComplete, scheduleComplete, costsComplete, envComplete, certsComplete];
  const completedCount = sections.filter(Boolean).length;
  const completionPct = Math.round((completedCount / sections.length) * 100);

  function handlePrint() { window.print(); }

  const reportDate = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="min-h-screen bg-background">
      {/* Toolbar */}
      <div className="sticky top-0 z-10 bg-card border-b border-border px-6 py-3 flex items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center">
            <BookOpen className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <h1 className="font-semibold text-sm">PSDAR Builder</h1>
            <p className="text-[10px] text-muted-foreground">Post-Shutdown Decommissioning Activities Report · 10 CFR 50.82(a)(4)</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Progress value={completionPct} className="w-20 h-1.5" />
            <span>{completionPct}% complete</span>
          </div>
          <Button size="sm" variant="outline" onClick={handlePrint} className="gap-2">
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </Button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6 print:hidden">
        {/* Progress overview */}
        <div className="bg-card border border-border/60 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-semibold">Document Completeness</p>
            <span className="text-sm font-bold text-orange-400">{completedCount}/{sections.length} sections</span>
          </div>
          <Progress value={completionPct} className="h-2" />
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            {[
              { label: "Facility Info", ok: facilityComplete },
              { label: "D&D Activities", ok: activitiesComplete },
              { label: "Schedule", ok: scheduleComplete },
              { label: "Cost Estimate", ok: costsComplete },
              { label: "Env. Impact", ok: envComplete },
              { label: "Certification", ok: certsComplete },
            ].map(s => (
              <div key={s.label} className={`flex items-center gap-1 ${s.ok ? "text-emerald-400" : "text-muted-foreground"}`}>
                {s.ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                {s.label}
              </div>
            ))}
          </div>
        </div>

        <HubAutoFill
          onApply={applyHub}
          fields={["Facility Name", "Docket No.", "License No.", "Reactor Type", "Shutdown Date", "Decomm. Alternative", "Cost Estimate", "Trust Fund"]}
          projectId={null}
          appliedCount={hubApplied}
        />

        {/* Regulatory Reminder */}
        <div className="bg-muted/20 border border-border/40 rounded-lg p-3 text-xs text-muted-foreground">
          <p className="font-mono text-orange-400 mb-1 text-[10px] uppercase tracking-widest">Regulatory Requirements — 10 CFR 50.82(a)(4)</p>
          The PSDAR must be submitted to the NRC within <strong>2 years</strong> after permanent cessation of operations and at least <strong>90 days</strong> before the
          start of any major decommissioning activity. It must include: (i) description of planned activities, (ii) schedule, (iii) cost estimate, and (iv)
          a statement that the environmental impacts are bounded by the Generic EIS (NUREG-0586), or a site-specific EA/EIS if required.
        </div>

        {/* Section 1: Facility Information */}
        <Section num="1" title="Facility & Licensee Information" icon={Building2} complete={facilityComplete} defaultOpen>
          <div className="grid grid-cols-2 gap-3">
            {([
              ["facilityName", "Facility / Plant Name *", "text", ""],
              ["docketNumber", "NRC Docket Number *", "text", "50-XXXXX"],
              ["licenseNumber", "Operating License Number *", "text", "NPF-XXXXX or DPR-XXXXX"],
              ["reactorType", "Reactor Type", "select:REACTOR_TYPES", ""],
              ["shutdownDate", "Date of Permanent Shutdown *", "date", ""],
              ["psdarDate", "PSDAR Submission Date", "date", ""],
              ["nrcRegion", "NRC Regional Office", "select:NRC_REGIONS", ""],
              ["facilityAddress", "Facility Address", "text", ""],
              ["licenseeContact", "Primary Contact Name", "text", ""],
              ["contactPhone", "Contact Phone", "text", ""],
              ["contactEmail", "Contact Email", "email", ""],
            ] as [keyof FacilityInfo, string, string, string][]).map(([key, label, type, ph]) => (
              <div key={key} className={type.startsWith("select") ? "col-span-1" : ""}>
                <Label className="text-xs">{label}</Label>
                {type.startsWith("select") ? (
                  <Select value={(facility as any)[key]} onValueChange={v => setF(setFacility, key, v)}>
                    <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{(type === "select:REACTOR_TYPES" ? REACTOR_TYPES : NRC_REGIONS).map(o => <SelectItem key={o} value={o} className="text-xs">{o}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Input type={type} value={(facility as any)[key]} onChange={e => setF(setFacility, key, e.target.value)} placeholder={ph} className="mt-1 text-xs" />
                )}
              </div>
            ))}
          </div>
        </Section>

        {/* Section 2: Decommissioning Activities */}
        <Section num="2" title="Description of Planned Decommissioning Activities [10 CFR 50.82(a)(4)(i)]" icon={Shield} complete={activitiesComplete}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Decommissioning Option *</Label>
                <Select value={activities.decommissioningOption} onValueChange={v => setF(setActivities, "decommissioningOption", v)}>
                  <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{DECOM_OPTIONS.map(o => <SelectItem key={o} value={o} className="text-xs">{o}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            {([
              ["generalDescription", "General Description of Decommissioning Activities *", 4],
              ["phase1Activities", "Phase 1 Activities (Preparation)", 4],
              ["phase2Activities", "Phase 2 Activities (Major D&D)", 4],
              ["phase3Activities", "Phase 3 Activities (Site Restoration & License Termination)", 4],
              ["wasteManagementApproach", "Waste Management Approach *", 3],
              ["siteSurveillancePlan", "Site Surveillance Plan", 2],
              ["radiologicalSurveyApproach", "Radiological Survey Approach", 3],
            ] as [keyof DecomActivities, string, number][]).map(([key, label, rows]) => (
              <div key={key}>
                <div className="flex items-center justify-between mb-1">
                  <Label className="text-xs">{label}</Label>
                  <AIAssistButton documentType="psdar" sectionId={key} fieldLabel={label.replace(" *", "")} currentContent={(activities as any)[key]} onApply={(v) => setF(setActivities, key, v)} />
                </div>
                <Textarea value={(activities as any)[key]} onChange={e => setF(setActivities, key, e.target.value)} rows={rows} className="text-xs" />
              </div>
            ))}
          </div>
        </Section>

        {/* Section 3: Schedule */}
        <Section num="3" title="Schedule for Completion [10 CFR 50.82(a)(4)(ii)]" icon={CalendarDays} complete={scheduleComplete}>
          <div className="grid grid-cols-3 gap-3">
            {([
              ["startYear", "Decommissioning Start Year *", "Year"],
              ["phase1End", "Phase 1 Completion Year *", "Year"],
              ["phase2End", "Phase 2 Completion Year", "Year"],
              ["phase3End", "Phase 3 / License Term. Year", "Year"],
              ["completionYear", "Estimated License Termination Year *", "Year"],
            ] as [keyof Schedule, string, string][]).map(([key, label, ph]) => (
              <div key={key}>
                <Label className="text-xs">{label}</Label>
                <Input value={(schedule as any)[key]} onChange={e => setF(setSchedule, key, e.target.value)} placeholder={ph} className="mt-1 text-xs" />
              </div>
            ))}
          </div>
          <div className="mt-3">
            <Label className="text-xs">Key Milestones (one per line: "Year — Milestone")</Label>
            <Textarea value={schedule.milestonesJson} onChange={e => setF(setSchedule, "milestonesJson", e.target.value)} rows={4} placeholder={"2025 — Defueling complete, spent fuel in dry cask\n2026 — PSDAR submission\n2028 — Reactor vessel removal\n2032 — FSS complete\n2035 — License terminated"} className="mt-1 text-xs" />
          </div>
        </Section>

        {/* Section 4: Cost Estimate */}
        <Section num="4" title="Estimate of Expected Costs [10 CFR 50.82(a)(4)(iii)]" icon={DollarSign} complete={costsComplete}>
          <div className="grid grid-cols-2 gap-3">
            {([
              ["totalEstimate", "Total Estimated Decommissioning Cost ($) *", "Total cost in USD"],
              ["radiologicalDecom", "Radiological D&D Activities ($)", ""],
              ["siteRestoration", "Site Restoration ($)", ""],
              ["ltMonitoring", "Long-Term Monitoring ($)", ""],
              ["trustFundBalance", "Current DTF Balance ($) *", "Decommissioning Trust Fund"],
              ["annualEscrow", "Annual Escrow / Contribution ($)", ""],
            ] as [keyof CostEstimate, string, string][]).map(([key, label, ph]) => (
              <div key={key}>
                <Label className="text-xs">{label}</Label>
                <Input value={(costs as any)[key]} onChange={e => setF(setCosts, key, e.target.value)} placeholder={ph} className="mt-1 text-xs" />
              </div>
            ))}
          </div>
          <div className="mt-3">
            <Label className="text-xs">Cost Estimate Basis</Label>
            <Textarea value={costs.costBasis} onChange={e => setF(setCosts, "costBasis", e.target.value)} rows={3} className="mt-1 text-xs" />
          </div>
        </Section>

        {/* Section 5: Environmental Impact */}
        <Section num="5" title="Environmental Impact Consideration [10 CFR 50.82(a)(4)(iv)]" icon={Leaf} complete={envComplete}>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input type="checkbox" id="genericEis" checked={env.genericEisReliance} onChange={e => setF(setEnv, "genericEisReliance", e.target.checked)} className="accent-orange-400" />
              <Label htmlFor="genericEis" className="text-xs cursor-pointer">Relying on Generic EIS (NUREG-0586 Supplement 1) — no site-specific NEPA action required</Label>
            </div>
            {([
              ["noSignificantImpactStatement", "No Significant Impact Statement (FONSI / Generic EIS reliance) *", 4],
              ["siteSpecificConsiderations", "Site-Specific Environmental Considerations (if any)", 3],
              ["groundwaterConcerns", "Groundwater and Soil Contamination Considerations", 2],
              ["airborneReleaseControl", "Airborne Release Control Plan", 2],
            ] as [keyof EnvImpact, string, number][]).map(([key, label, rows]) => (
              <div key={key}>
                <div className="flex items-center justify-between mb-1">
                  <Label className="text-xs">{label}</Label>
                  <AIAssistButton documentType="psdar" sectionId={key} fieldLabel={label.replace(" *", "")} currentContent={(env as any)[key] as string} onApply={(v) => setF(setEnv, key, v)} />
                </div>
                <Textarea value={(env as any)[key] as string} onChange={e => setF(setEnv, key, e.target.value)} rows={rows} className="text-xs" />
              </div>
            ))}
            <div className="flex items-center gap-2">
              <input type="checkbox" id="wetlands" checked={env.wetlandsInvolved} onChange={e => setF(setEnv, "wetlandsInvolved", e.target.checked)} className="accent-orange-400" />
              <Label htmlFor="wetlands" className="text-xs cursor-pointer">Wetlands, floodplains, or sensitive habitats involved (Section 404 / EO 11990)</Label>
            </div>
          </div>
        </Section>

        {/* Section 6: Certification */}
        <Section num="6" title="Certification & Signatures" icon={FileText} complete={certsComplete}>
          <div className="grid grid-cols-2 gap-3">
            {([
              ["certifierName", "RSO / Certifying Official Name *"],
              ["certifierTitle", "Title"],
              ["certifierLicense", "License / CHP Number"],
              ["certificationDate", "Certification Date"],
              ["executiveSignerName", "Executive Signer Name *"],
              ["executiveSignerTitle", "Executive Title"],
            ] as [keyof Certifications, string][]).map(([key, label]) => (
              <div key={key}>
                <Label className="text-xs">{label}</Label>
                <Input type={key.includes("Date") ? "date" : "text"} value={(certs as any)[key]} onChange={e => setF(setCerts, key, e.target.value)} className="mt-1 text-xs" />
              </div>
            ))}
          </div>
          <div className="mt-3 bg-muted/20 border border-border/40 rounded-lg p-3 text-xs text-muted-foreground">
            I hereby certify, under penalty of perjury under the laws of the United States, that the information
            provided in this Post-Shutdown Decommissioning Activities Report is true, accurate, and complete
            to the best of my knowledge and belief, prepared in accordance with 10 CFR 50.82(a)(4).
          </div>
        </Section>
      </div>

      {/* PRINT VERSION */}
      <div className="hidden print:block p-10 max-w-5xl mx-auto text-sm font-serif">
        <div className="text-center border-b-2 border-black pb-6 mb-8">
          <h1 className="text-2xl font-bold tracking-wide uppercase">Post-Shutdown Decommissioning Activities Report</h1>
          <p className="text-sm mt-1">Submitted pursuant to 10 CFR 50.82(a)(4)</p>
          <div className="mt-4 grid grid-cols-2 gap-4 text-left max-w-lg mx-auto text-xs">
            <div><strong>Facility:</strong> {facility.facilityName}</div>
            <div><strong>Docket No.:</strong> {facility.docketNumber}</div>
            <div><strong>License No.:</strong> {facility.licenseNumber}</div>
            <div><strong>Shutdown Date:</strong> {facility.shutdownDate}</div>
            <div><strong>Report Date:</strong> {reportDate}</div>
            <div><strong>NRC Region:</strong> {facility.nrcRegion}</div>
          </div>
        </div>

        <section className="mb-6">
          <h2 className="text-base font-bold uppercase border-b border-gray-400 pb-1 mb-3">Section 1 — Facility Information</h2>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <p><strong>Reactor Type:</strong> {facility.reactorType}</p>
            <p><strong>Address:</strong> {facility.facilityAddress}</p>
            <p><strong>Contact:</strong> {facility.licenseeContact} · {facility.contactPhone}</p>
          </div>
        </section>

        <section className="mb-6">
          <h2 className="text-base font-bold uppercase border-b border-gray-400 pb-1 mb-3">Section 2 — Planned Decommissioning Activities [10 CFR 50.82(a)(4)(i)]</h2>
          <p><strong>Selected Option:</strong> {activities.decommissioningOption}</p>
          <p className="mt-2 whitespace-pre-line">{activities.generalDescription}</p>
          <h4 className="font-bold mt-3">Phase 1 Activities:</h4>
          <p className="whitespace-pre-line text-xs">{activities.phase1Activities}</p>
          <h4 className="font-bold mt-3">Phase 2 Activities:</h4>
          <p className="whitespace-pre-line text-xs">{activities.phase2Activities}</p>
          <h4 className="font-bold mt-3">Phase 3 / License Termination Activities:</h4>
          <p className="whitespace-pre-line text-xs">{activities.phase3Activities}</p>
          <h4 className="font-bold mt-3">Waste Management Approach:</h4>
          <p className="whitespace-pre-line text-xs">{activities.wasteManagementApproach}</p>
        </section>

        <section className="mb-6">
          <h2 className="text-base font-bold uppercase border-b border-gray-400 pb-1 mb-3">Section 3 — Schedule [10 CFR 50.82(a)(4)(ii)]</h2>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <p><strong>Start:</strong> {schedule.startYear}</p>
            <p><strong>Phase 1 End:</strong> {schedule.phase1End}</p>
            <p><strong>Phase 2 End:</strong> {schedule.phase2End}</p>
            <p><strong>Phase 3 End:</strong> {schedule.phase3End}</p>
            <p><strong>License Term.:</strong> {schedule.completionYear}</p>
          </div>
          {schedule.milestonesJson && (
            <>
              <h4 className="font-bold mt-3">Key Milestones:</h4>
              <pre className="text-xs whitespace-pre-wrap">{schedule.milestonesJson}</pre>
            </>
          )}
        </section>

        <section className="mb-6">
          <h2 className="text-base font-bold uppercase border-b border-gray-400 pb-1 mb-3">Section 4 — Cost Estimate [10 CFR 50.82(a)(4)(iii)]</h2>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <p><strong>Total Estimated Cost:</strong> ${costs.totalEstimate ? Number(costs.totalEstimate).toLocaleString() : "—"}</p>
            <p><strong>DTF Current Balance:</strong> ${costs.trustFundBalance ? Number(costs.trustFundBalance).toLocaleString() : "—"}</p>
            {costs.radiologicalDecom && <p><strong>Radiological D&D:</strong> ${Number(costs.radiologicalDecom).toLocaleString()}</p>}
            {costs.siteRestoration && <p><strong>Site Restoration:</strong> ${Number(costs.siteRestoration).toLocaleString()}</p>}
          </div>
          <p className="mt-2 text-xs whitespace-pre-line">{costs.costBasis}</p>
        </section>

        <section className="mb-6">
          <h2 className="text-base font-bold uppercase border-b border-gray-400 pb-1 mb-3">Section 5 — Environmental Impact [10 CFR 50.82(a)(4)(iv)]</h2>
          <p className="text-xs whitespace-pre-line">{env.noSignificantImpactStatement}</p>
          {env.siteSpecificConsiderations && <><h4 className="font-bold mt-2">Site-Specific Considerations:</h4><p className="text-xs">{env.siteSpecificConsiderations}</p></>}
        </section>

        <section className="mb-6">
          <h2 className="text-base font-bold uppercase border-b border-gray-400 pb-1 mb-3">Section 6 — Certification</h2>
          <p className="text-xs mb-4">I hereby certify, under penalty of perjury under the laws of the United States, that the information provided in this Post-Shutdown Decommissioning Activities Report is true, accurate, and complete to the best of my knowledge and belief, prepared in accordance with 10 CFR 50.82(a)(4).</p>
          <div className="grid grid-cols-2 gap-8 mt-6">
            <div>
              <div className="border-b border-black pb-6 mb-1"></div>
              <p className="text-xs">{certs.certifierName} / {certs.certifierTitle}</p>
              <p className="text-xs">{certs.certifierLicense && `License: ${certs.certifierLicense}`}</p>
              <p className="text-xs">Date: {certs.certificationDate}</p>
            </div>
            <div>
              <div className="border-b border-black pb-6 mb-1"></div>
              <p className="text-xs">{certs.executiveSignerName} / {certs.executiveSignerTitle}</p>
              <p className="text-xs">Date: _______________</p>
            </div>
          </div>
        </section>

        <p className="text-[9px] text-gray-400 text-center mt-8 border-t pt-2">Generated by Guardian Posse QS · 10 CFR 50.82(a)(4) PSDAR · {reportDate}</p>
      </div>

      <style>{`
        @media print { .print\\:hidden { display: none !important; } .hidden.print\\:block { display: block !important; } }
      `}</style>
    </div>
  );
}
