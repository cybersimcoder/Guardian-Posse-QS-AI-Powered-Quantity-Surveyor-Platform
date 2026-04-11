/**
 * Project Data Hub
 *
 * The single source of truth for all shared project data.
 * Define facility identifiers, DCGLs, cost estimates, personnel, and
 * waste parameters once here — and they automatically flow into all
 * 23 document builders across the platform.
 *
 * No more copy-paste between documents.
 */

import { useState, useEffect } from "react";
import {
  Database, CheckCircle2, Save, Building2, Radiation, DollarSign, Users,
  Trash2, Info, RefreshCw, ChevronDown, ChevronUp, Plus, X,
  FlaskConical, FileText, AlertCircle, Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useProjectHub, type ProjectHub } from "@/hooks/useProjectHub";

// ─── Documents that consume each section ─────────────────────────────────────
const SECTION_DOCS: Record<string, string[]> = {
  identity: ["PSDAR", "LTP", "LTR", "LLRW Manifest", "Funding Plan", "Survey Plan", "RP Annual Report"],
  radiological: ["Survey Plan", "FSSR", "Waste Char", "HSA", "Compliance Review"],
  decomm: ["PSDAR", "LTP", "PSDAR Annual Update", "License Amendment Request"],
  financial: ["Funding Plan", "PSDAR", "LTP"],
  waste: ["Waste Char", "LLRW Manifest", "LTR"],
  personnel: ["Survey Plan", "RP Annual Report", "DWP", "LLRW Manifest"],
};

// ─── Common nuclides in nuclear decommissioning ───────────────────────────────
const COMMON_NUCLIDES = [
  "Cs-137", "Co-60", "Sr-90", "H-3", "C-14", "Ni-63", "Ni-59",
  "Pu-239", "Pu-240", "Am-241", "Tc-99", "I-129", "Eu-152", "Eu-154",
  "Fe-55", "Mn-54", "Zn-65", "Ag-110m", "Sb-125",
];

const DISPOSAL_FACILITIES = [
  "EnergySolutions (Clive, UT) — Class A",
  "US Ecology (Grand View, ID) — Class A/B/C",
  "Waste Control Specialists (Andrews, TX) — Class A/B/C",
  "Barnwell Nuclear (Barnwell, SC) — Class A/B/C (CLLLIP states)",
];

function Section({ id, icon, title, reg, docs, open, onToggle, children }: {
  id: string; icon: React.ReactNode; title: string; reg: string;
  docs: string[]; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <Card className="bg-slate-900/60 border-slate-700">
      <CardHeader
        className="p-4 cursor-pointer flex flex-row items-center justify-between"
        onClick={onToggle}
      >
        <div className="flex items-center gap-3">
          <div className="text-orange-400">{icon}</div>
          <div>
            <p className="font-semibold text-white">{title}</p>
            <p className="text-xs text-slate-500">{reg}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <div className="flex gap-1 flex-wrap justify-end">
            {docs.slice(0, 3).map(d => (
              <Badge key={d} variant="outline" className="text-xs border-slate-600 text-slate-400 hidden sm:flex">{d}</Badge>
            ))}
            {docs.length > 3 && <Badge variant="outline" className="text-xs border-slate-600 text-slate-400 hidden sm:flex">+{docs.length - 3} more</Badge>}
          </div>
          {open ? <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />}
        </div>
      </CardHeader>
      {open && <CardContent className="px-4 pb-4 pt-0">{children}</CardContent>}
    </Card>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-sm font-medium text-slate-300">{label}</Label>
      {hint && <p className="text-xs text-slate-500 mt-0.5">{hint}</p>}
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

const inputCls = "bg-slate-800 border-slate-600 text-white placeholder:text-slate-600";

export default function ProjectDataHub() {
  const { toast } = useToast();
  const { hub, isLoaded, isSaving, hasData, save } = useProjectHub();
  const [form, setForm] = useState<ProjectHub>(hub);
  const [open, setOpen] = useState<Record<string, boolean>>({
    identity: true, radiological: true, decomm: true,
    financial: false, waste: false, personnel: false,
  });
  const [dirty, setDirty] = useState(false);
  const [newNuclide, setNewNuclide] = useState("");
  const [newDcglNuclide, setNewDcglNuclide] = useState("");
  const [newDcglValue, setNewDcglValue] = useState("");

  useEffect(() => {
    if (isLoaded) {
      setForm(hub);
      setDirty(false);
    }
  }, [isLoaded]);

  const set = (k: keyof ProjectHub, v: unknown) => {
    setForm(p => ({ ...p, [k]: v }));
    setDirty(true);
  };

  const toggle = (k: string) => setOpen(p => ({ ...p, [k]: !p[k] }));

  const addIsotope = (iso: string) => {
    const normalized = iso.trim();
    if (!normalized) return;
    if (form.isotopes.includes(normalized)) return;
    set("isotopes", [...form.isotopes, normalized]);
    setNewNuclide("");
  };

  const removeIsotope = (iso: string) => set("isotopes", form.isotopes.filter(i => i !== iso));

  const addDcgl = () => {
    if (!newDcglNuclide.trim() || !newDcglValue.trim()) return;
    set("dcglValues", { ...form.dcglValues, [newDcglNuclide.trim()]: parseFloat(newDcglValue) || 0 });
    setNewDcglNuclide("");
    setNewDcglValue("");
  };

  const removeDcgl = (n: string) => {
    const updated = { ...form.dcglValues };
    delete updated[n];
    set("dcglValues", updated);
  };

  const handleSave = async () => {
    try {
      await save(form);
      setDirty(false);
      toast({ title: "Project Hub saved", description: "All document builders will now auto-fill from this data." });
    } catch {
      toast({ title: "Save failed", variant: "destructive" });
    }
  };

  const filledCount = [
    form.facilityName, form.licenseNumber, form.docketNumber,
    form.phase, form.totalCostEstimate, form.rpsName,
    form.isotopes.length > 0 ? "y" : "", form.disposalFacility,
  ].filter(Boolean).length;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-5">

      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Database className="h-6 w-6 text-orange-400" />
            <h1 className="text-2xl font-bold text-white">Project Data Hub</h1>
          </div>
          <p className="text-slate-400 text-sm">Define shared project data once — auto-fills all 23 document builders</p>
          <div className="flex gap-2 mt-2">
            <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">
              {filledCount}/8 core fields complete
            </Badge>
            {hasData && <Badge className="text-xs bg-green-900/50 text-green-300 border-green-700">Hub Active</Badge>}
          </div>
        </div>
        <Button
          onClick={handleSave}
          disabled={isSaving || !dirty}
          className="bg-orange-600 hover:bg-orange-700 text-white"
        >
          {isSaving ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          {isSaving ? "Saving…" : dirty ? "Save Changes" : "Saved"}
        </Button>
      </div>

      {/* How it works banner */}
      <Card className="bg-blue-950/40 border-blue-800/50">
        <CardContent className="p-3 flex gap-2">
          <Zap className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="text-blue-300 text-xs space-y-1">
            <p className="font-semibold">How cross-document auto-fill works</p>
            <p>Fill in the sections below once per project. Every document builder (Survey Plan, FSSR, LTR, Funding Plan, LLRW Manifest, Waste Characterization, RP Annual Report, and more) shows an <strong>Auto-fill from Hub</strong> banner at the top. Click it and the matching fields pre-populate — no copy-paste, no transcription errors.</p>
            <p>Changes you make to the Hub flow to new documents automatically. Existing saved documents are not overwritten — the auto-fill is always a deliberate user action.</p>
          </div>
        </CardContent>
      </Card>

      {/* ── 1. Site Identity ── */}
      <Section id="identity" icon={<Building2 className="h-5 w-5" />}
        title="Site Identity" reg="10 CFR 50.82(a) · NRC docket records"
        docs={SECTION_DOCS.identity} open={open.identity} onToggle={() => toggle("identity")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Facility / Site Name" hint="Official NRC license name">
            <Input value={form.facilityName} onChange={e => set("facilityName", e.target.value)}
              placeholder="e.g. Pilgrim Nuclear Power Station" className={inputCls} />
          </Field>
          <Field label="Licensee Organization" hint="Entity holding the NRC license">
            <Input value={form.licenseeName} onChange={e => set("licenseeName", e.target.value)}
              placeholder="e.g. Holtec Pilgrim, LLC" className={inputCls} />
          </Field>
          <Field label="NRC License Number">
            <Input value={form.licenseNumber} onChange={e => set("licenseNumber", e.target.value)}
              placeholder="e.g. DPR-35" className={inputCls} />
          </Field>
          <Field label="NRC Docket Number">
            <Input value={form.docketNumber} onChange={e => set("docketNumber", e.target.value)}
              placeholder="e.g. 50-293" className={inputCls} />
          </Field>
          <Field label="NRC Region">
            <Select value={form.nrcRegion} onValueChange={v => set("nrcRegion", v)}>
              <SelectTrigger className={`${inputCls} w-full`}>
                <SelectValue placeholder="Select region…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Region I">Region I — King of Prussia, PA</SelectItem>
                <SelectItem value="Region II">Region II — Atlanta, GA</SelectItem>
                <SelectItem value="Region III">Region III — Lisle, IL</SelectItem>
                <SelectItem value="Region IV">Region IV — Arlington, TX</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="State">
            <Input value={form.state} onChange={e => set("state", e.target.value)}
              placeholder="e.g. Massachusetts" className={inputCls} />
          </Field>
          <Field label="Reactor Type">
            <Select value={form.reactorType} onValueChange={v => set("reactorType", v)}>
              <SelectTrigger className={`${inputCls} w-full`}>
                <SelectValue placeholder="Select type…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BWR">BWR — Boiling Water Reactor</SelectItem>
                <SelectItem value="PWR">PWR — Pressurized Water Reactor</SelectItem>
                <SelectItem value="Research Reactor">Research Reactor</SelectItem>
                <SelectItem value="Non-Power Reactor">Non-Power Reactor</SelectItem>
                <SelectItem value="Fuel Facility">Fuel Facility</SelectItem>
                <SelectItem value="Materials License">Materials License</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Shutdown / Cessation Date">
            <Input type="date" value={form.shutdownDate} onChange={e => set("shutdownDate", e.target.value)}
              className={inputCls} />
          </Field>
          <Field label="Site Address" hint="Full mailing address">
            <Input value={form.address} onChange={e => set("address", e.target.value)}
              placeholder="e.g. 600 Rocky Hill Road, Plymouth, MA 02360" className={inputCls} />
          </Field>
          <Field label="Contractor / Consultant Org">
            <Input value={form.consultantOrg} onChange={e => set("consultantOrg", e.target.value)}
              placeholder="e.g. Holtec International" className={inputCls} />
          </Field>
        </div>
      </Section>

      {/* ── 2. Radiological ── */}
      <Section id="radiological" icon={<Radiation className="h-5 w-5" />}
        title="Radiological Parameters" reg="MARSSIM NUREG-1575 · NUREG-1757 Vol. 2"
        docs={SECTION_DOCS.radiological} open={open.radiological} onToggle={() => toggle("radiological")}>

        <div className="space-y-5">
          {/* Radionuclides */}
          <div>
            <Label className="text-sm font-medium text-slate-300">Primary Radionuclides of Concern</Label>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">Used in Survey Plan DQO, Waste Char, and LLRW Manifest</p>
            <div className="flex flex-wrap gap-2 mb-2">
              {form.isotopes.map(iso => (
                <Badge key={iso} className="bg-orange-900/40 border-orange-700 text-orange-200 text-xs flex items-center gap-1">
                  <FlaskConical className="h-3 w-3" />
                  {iso}
                  <button onClick={() => removeIsotope(iso)} className="ml-1 hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              {form.isotopes.length === 0 && <span className="text-xs text-slate-600">No radionuclides defined yet</span>}
            </div>
            <div className="flex gap-2">
              <Select value={newNuclide} onValueChange={v => { setNewNuclide(v); setTimeout(() => addIsotope(v), 0); }}>
                <SelectTrigger className={`${inputCls} flex-1`}>
                  <SelectValue placeholder="Add from common list…" />
                </SelectTrigger>
                <SelectContent>
                  {COMMON_NUCLIDES.filter(n => !form.isotopes.includes(n)).map(n => (
                    <SelectItem key={n} value={n}>{n}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Custom nuclide (e.g. Pu-238)"
                className={`${inputCls} flex-1`}
                onKeyDown={e => { if (e.key === "Enter") { addIsotope((e.target as HTMLInputElement).value); (e.target as HTMLInputElement).value = ""; } }}
              />
              <Button onClick={() => {
                const inp = document.getElementById("custom-nuclide") as HTMLInputElement;
                if (inp) addIsotope(inp.value);
              }} variant="outline" className="border-slate-600 shrink-0">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* DCGLs */}
          <div>
            <Label className="text-sm font-medium text-slate-300">Derived Concentration Guideline Levels (DCGLs)</Label>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">Auto-fills Survey Plan, FSSR release criteria, and Compliance Review scoring</p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Field label="DCGL Units">
                <Select value={form.dcglUnits} onValueChange={v => set("dcglUnits", v)}>
                  <SelectTrigger className={`${inputCls} w-full`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dpm/100cm²">dpm/100cm² (surface)</SelectItem>
                    <SelectItem value="pCi/g">pCi/g (volumetric)</SelectItem>
                    <SelectItem value="mrem/yr">mrem/yr (dose-based)</SelectItem>
                    <SelectItem value="Bq/cm²">Bq/cm² (SI surface)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="DCGL Methodology">
                <Select value={form.dcglMethodology} onValueChange={v => set("dcglMethodology", v)}>
                  <SelectTrigger className={`${inputCls} w-full`}>
                    <SelectValue placeholder="Select…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RESRAD">RESRAD dose modeling</SelectItem>
                    <SelectItem value="DandD">DandD (NRC screening tool)</SelectItem>
                    <SelectItem value="MARSSIM">MARSSIM Table B-1 screening</SelectItem>
                    <SelectItem value="Site-specific">Site-specific pathway analysis</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {/* DCGL table */}
            <div className="space-y-2 mb-3">
              {Object.entries(form.dcglValues).map(([nuclide, val]) => (
                <div key={nuclide} className="flex items-center gap-2 p-2 bg-slate-800 rounded border border-slate-700">
                  <FlaskConical className="h-4 w-4 text-orange-400 shrink-0" />
                  <span className="text-sm text-white font-mono flex-1">{nuclide}</span>
                  <Input
                    value={val}
                    type="number"
                    className="w-32 bg-slate-700 border-slate-600 text-white text-sm"
                    onChange={e => set("dcglValues", { ...form.dcglValues, [nuclide]: parseFloat(e.target.value) || 0 })}
                  />
                  <span className="text-xs text-slate-400 w-20">{form.dcglUnits}</span>
                  <button onClick={() => removeDcgl(nuclide)} className="text-slate-500 hover:text-red-400">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Select value={newDcglNuclide} onValueChange={setNewDcglNuclide}>
                <SelectTrigger className={`${inputCls} flex-1`}>
                  <SelectValue placeholder="Nuclide for DCGL…" />
                </SelectTrigger>
                <SelectContent>
                  {[...form.isotopes, ...COMMON_NUCLIDES].filter((n, i, a) => a.indexOf(n) === i)
                    .filter(n => !form.dcglValues[n])
                    .map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input
                placeholder="DCGL value"
                type="number"
                value={newDcglValue}
                onChange={e => setNewDcglValue(e.target.value)}
                className={`${inputCls} w-32`}
              />
              <Button onClick={addDcgl} variant="outline" className="border-slate-600">
                <Plus className="h-4 w-4 mr-1" /> Add
              </Button>
            </div>

            <Field label="Background Level" hint="Reference area mean for WRS test">
              <Input value={form.backgroundLevel} onChange={e => set("backgroundLevel", e.target.value)}
                placeholder={`e.g. 250 ${form.dcglUnits || "dpm/100cm²"}`} className={inputCls} />
            </Field>
          </div>
        </div>
      </Section>

      {/* ── 3. Decommissioning Program ── */}
      <Section id="decomm" icon={<FileText className="h-5 w-5" />}
        title="Decommissioning Program" reg="10 CFR 50.82 · NUREG-1757"
        docs={SECTION_DOCS.decomm} open={open.decomm} onToggle={() => toggle("decomm")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Current Decommissioning Phase">
            <Select value={form.phase} onValueChange={v => set("phase", v)}>
              <SelectTrigger className={`${inputCls} w-full`}>
                <SelectValue placeholder="Select phase…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="planning">Planning / Pre-Decommissioning</SelectItem>
                <SelectItem value="PSDAR-submitted">PSDAR Submitted</SelectItem>
                <SelectItem value="active-decommissioning">Active Decommissioning</SelectItem>
                <SelectItem value="ltp-submitted">LTP Submitted</SelectItem>
                <SelectItem value="fss-underway">Final Status Survey Underway</SelectItem>
                <SelectItem value="license-termination">License Termination Review</SelectItem>
                <SelectItem value="terminated">License Terminated</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Selected Decommissioning Alternative">
            <Select value={form.decommAlternative} onValueChange={v => set("decommAlternative", v)}>
              <SelectTrigger className={`${inputCls} w-full`}>
                <SelectValue placeholder="Select alternative…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DECON">DECON — Immediate Decontamination</SelectItem>
                <SelectItem value="SAFSTOR">SAFSTOR — Safe Storage (≤60 years)</SelectItem>
                <SelectItem value="ENTOMB">ENTOMB — Entombment (rare)</SelectItem>
                <SelectItem value="GREENFIELD">GREENFIELD — Full Site Restoration</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Projected License Termination Date">
            <Input type="date" value={form.projectedTerminationDate}
              onChange={e => set("projectedTerminationDate", e.target.value)}
              className={inputCls} />
          </Field>
        </div>
      </Section>

      {/* ── 4. Financial ── */}
      <Section id="financial" icon={<DollarSign className="h-5 w-5" />}
        title="Financial Assurance" reg="10 CFR 50.75 · NUREG-1757 Vol. 3"
        docs={SECTION_DOCS.financial} open={open.financial} onToggle={() => toggle("financial")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Total Decommissioning Cost Estimate (DCE)" hint="Current board-approved estimate">
            <Input value={form.totalCostEstimate}
              onChange={e => set("totalCostEstimate", e.target.value)}
              placeholder="e.g. 1,250,000,000" className={inputCls} />
          </Field>
          <Field label="Trust Fund Balance" hint="Current qualified decommissioning trust balance">
            <Input value={form.trustFundBalance}
              onChange={e => set("trustFundBalance", e.target.value)}
              placeholder="e.g. 875,000,000" className={inputCls} />
          </Field>
          <Field label="Contingency (%)" hint="Applied to total DCE">
            <Input type="number" value={form.contingencyPct}
              onChange={e => set("contingencyPct", e.target.value)}
              placeholder="e.g. 10" className={inputCls} />
          </Field>
        </div>
      </Section>

      {/* ── 5. Waste ── */}
      <Section id="waste" icon={<Trash2 className="h-5 w-5" />}
        title="Waste Management" reg="10 CFR 61 · 10 CFR 20.2001"
        docs={SECTION_DOCS.waste} open={open.waste} onToggle={() => toggle("waste")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="LLRW Disposal Facility">
            <Select value={form.disposalFacility} onValueChange={v => set("disposalFacility", v)}>
              <SelectTrigger className={`${inputCls} w-full`}>
                <SelectValue placeholder="Select disposal facility…" />
              </SelectTrigger>
              <SelectContent>
                {DISPOSAL_FACILITIES.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                <SelectItem value="Other">Other / TBD</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Primary Waste Class" hint="Predominant classification per 10 CFR 61.55">
            <Select value={form.primaryWasteClass} onValueChange={v => set("primaryWasteClass", v)}>
              <SelectTrigger className={`${inputCls} w-full`}>
                <SelectValue placeholder="Select…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Class A">Class A — lowest activity</SelectItem>
                <SelectItem value="Class B">Class B — moderate activity</SelectItem>
                <SelectItem value="Class C">Class C — highest near-surface</SelectItem>
                <SelectItem value="GTCC">GTCC — Greater Than Class C</SelectItem>
                <SelectItem value="Free-Release">Free-Release — below regulatory concern</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Total Estimated Waste Volume" hint="Entire decommissioning lifecycle">
            <Input value={form.wasteVolumeEstimate}
              onChange={e => set("wasteVolumeEstimate", e.target.value)}
              placeholder="e.g. 45,000 ft³" className={inputCls} />
          </Field>
        </div>
      </Section>

      {/* ── 6. Personnel ── */}
      <Section id="personnel" icon={<Users className="h-5 w-5" />}
        title="Key Personnel" reg="10 CFR 50.8 · 10 CFR 20.1101"
        docs={SECTION_DOCS.personnel} open={open.personnel} onToggle={() => toggle("personnel")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Radiation Protection Manager (RPM)">
            <Input value={form.rpManager} onChange={e => set("rpManager", e.target.value)}
              placeholder="Full name" className={inputCls} />
          </Field>
          <Field label="Radiation Protection Supervisor (RPS)">
            <Input value={form.rpsName} onChange={e => set("rpsName", e.target.value)}
              placeholder="Full name" className={inputCls} />
          </Field>
          <Field label="Radiation Safety Officer (RSO)">
            <Input value={form.rso} onChange={e => set("rso", e.target.value)}
              placeholder="Full name" className={inputCls} />
          </Field>
          <Field label="Site VP / Decommissioning Director">
            <Input value={form.siteVP} onChange={e => set("siteVP", e.target.value)}
              placeholder="Full name" className={inputCls} />
          </Field>
          <Field label="Primary Contact Email">
            <Input type="email" value={form.contactEmail} onChange={e => set("contactEmail", e.target.value)}
              placeholder="rp@example.com" className={inputCls} />
          </Field>
        </div>
      </Section>

      {/* Save */}
      <div className="flex items-center justify-between p-4 bg-slate-900/60 border border-slate-700 rounded-lg">
        <div className="flex items-center gap-2">
          {dirty
            ? <><AlertCircle className="h-4 w-4 text-yellow-400" /><span className="text-yellow-300 text-sm">Unsaved changes</span></>
            : hasData
              ? <><CheckCircle2 className="h-4 w-4 text-green-400" /><span className="text-green-300 text-sm">Hub data active — document builders will auto-fill</span></>
              : <><Info className="h-4 w-4 text-slate-400" /><span className="text-slate-400 text-sm">Fill in fields above and save to enable auto-fill</span></>
          }
        </div>
        <Button onClick={handleSave} disabled={isSaving || !dirty}
          className="bg-orange-600 hover:bg-orange-700 text-white">
          {isSaving ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          {isSaving ? "Saving…" : "Save Hub"}
        </Button>
      </div>
    </div>
  );
}
