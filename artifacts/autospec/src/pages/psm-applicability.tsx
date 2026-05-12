/**
 * OSHA 29 CFR 1910.119 — Process Safety Management (PSM) Applicability Tool
 *
 * PSM applies to any process containing a chemical at or above its threshold
 * quantity (TQ) per Appendix A of 1910.119. This tool evaluates each chemical
 * in the facility's inventory against its TQ and reports coverage status.
 *
 * Also cross-references EPA RMP (40 CFR Part 68) thresholds where applicable.
 *
 * OSHA 1910.119 requires 14 program elements when PSM applies:
 * (c) Employee Participation, (d) Process Safety Information, (e) PHA/HAZOP,
 * (f) Operating Procedures, (g) Training, (h) Contractors, (i) PSSR,
 * (j) Mechanical Integrity, (k) Hot Work Permits, (l) MOC,
 * (m) Incident Investigation, (n) Emergency Planning, (o) Compliance Audits,
 * (p) Trade Secrets.
 */

import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgePsm } from "@/lib/calcDataBridge";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, PlusCircle, Trash2, ChevronDown, Info, ShieldAlert, ArrowRight } from "lucide-react";
import { Link } from "wouter";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ────────────────────────────────────────────────────────────────────────────
// 29 CFR 1910.119 Appendix A — Highly Hazardous Chemicals, Toxics, Reactives
// TQ = Threshold Quantity in pounds
// rmpTQ = EPA 40 CFR Part 68 threshold (lbs) — undefined if no RMP analog
// ────────────────────────────────────────────────────────────────────────────
const HHC_TABLE: { name: string; cas: string; tq: number; rmpTQ?: number; hazard: string }[] = [
  { name: "Acetaldehyde",                     cas: "75-07-0",    tq: 2500,   rmpTQ: 10000, hazard: "Flammable / toxic" },
  { name: "Acrolein (2-Propenal)",             cas: "107-02-8",   tq: 150,    rmpTQ: 5000,  hazard: "Toxic" },
  { name: "Acrylyl chloride",                  cas: "814-68-6",   tq: 250,    hazard: "Reactive / toxic" },
  { name: "Allyl chloride",                    cas: "107-05-1",   tq: 1000,   hazard: "Flammable / toxic" },
  { name: "Ammonia, anhydrous",                cas: "7664-41-7",  tq: 10000,  rmpTQ: 10000, hazard: "Toxic / flammable" },
  { name: "Ammonia solutions (≥20% conc.)",    cas: "7664-41-7",  tq: 20000,  rmpTQ: 20000, hazard: "Toxic" },
  { name: "Arsenous trichloride",              cas: "7784-34-1",  tq: 15000,  hazard: "Toxic" },
  { name: "Arsine",                            cas: "7784-42-1",  tq: 100,    rmpTQ: 1000,  hazard: "Extremely toxic" },
  { name: "Boron trichloride",                 cas: "10294-34-5", tq: 2500,   hazard: "Reactive / toxic" },
  { name: "Bromine",                           cas: "7726-95-6",  tq: 1500,   rmpTQ: 10000, hazard: "Toxic / corrosive" },
  { name: "Carbon disulfide",                  cas: "75-15-0",    tq: 20000,  hazard: "Flammable / toxic" },
  { name: "Chlorine",                          cas: "7782-50-5",  tq: 1500,   rmpTQ: 2500,  hazard: "Extremely toxic" },
  { name: "Chlorine dioxide",                  cas: "10049-04-4", tq: 1000,   rmpTQ: 1000,  hazard: "Oxidizer / toxic" },
  { name: "Crotonaldehyde",                    cas: "4170-30-3",  tq: 20000,  hazard: "Flammable / toxic" },
  { name: "Diborane",                          cas: "19287-45-7", tq: 2500,   hazard: "Extremely toxic / flammable" },
  { name: "Dimethyldichlorosilane",            cas: "75-78-5",    tq: 5000,   hazard: "Reactive / flammable" },
  { name: "Epichlorohydrin",                   cas: "106-89-8",   tq: 20000,  hazard: "Toxic / flammable" },
  { name: "Ethyl chloride",                    cas: "75-00-3",    tq: 15000,  hazard: "Flammable" },
  { name: "Ethylene oxide",                    cas: "75-21-8",    tq: 5000,   rmpTQ: 10000, hazard: "Flammable / toxic / carcinogen" },
  { name: "Fluorine",                          cas: "7782-41-4",  tq: 1000,   rmpTQ: 1000,  hazard: "Extremely toxic / oxidizer" },
  { name: "Formaldehyde (formalin)",           cas: "50-00-0",    tq: 1000,   rmpTQ: 15000, hazard: "Toxic / carcinogen" },
  { name: "Furan",                             cas: "110-00-9",   tq: 5000,   hazard: "Flammable" },
  { name: "Hydrazine",                         cas: "302-01-2",   tq: 15000,  rmpTQ: 15000, hazard: "Flammable / toxic / carcinogen" },
  { name: "Hydrochloric acid (≥37% conc.)",    cas: "7647-01-0",  tq: 15000,  rmpTQ: 15000, hazard: "Toxic / corrosive" },
  { name: "Hydrogen chloride (anhydrous)",     cas: "7647-01-0",  tq: 5000,   rmpTQ: 5000,  hazard: "Toxic" },
  { name: "Hydrogen cyanide",                  cas: "74-90-8",    tq: 2500,   rmpTQ: 2500,  hazard: "Extremely toxic / flammable" },
  { name: "Hydrogen fluoride / HF (≥50% conc.)", cas: "7664-39-3", tq: 1000, rmpTQ: 1000,  hazard: "Extremely toxic / corrosive" },
  { name: "Hydrogen peroxide (≥52% conc.)",   cas: "7722-84-1",  tq: 7500,   rmpTQ: 7500,  hazard: "Oxidizer / reactive" },
  { name: "Hydrogen selenide",                 cas: "7783-07-5",  tq: 150,    hazard: "Extremely toxic" },
  { name: "Hydrogen sulfide",                  cas: "7783-06-4",  tq: 1500,   rmpTQ: 10000, hazard: "Extremely toxic / flammable" },
  { name: "Iron pentacarbonyl",               cas: "13463-40-6", tq: 250,    hazard: "Extremely toxic" },
  { name: "Methyl bromide",                    cas: "74-83-9",    tq: 2500,   rmpTQ: 10000, hazard: "Toxic" },
  { name: "Methyl chloride",                   cas: "74-87-3",    tq: 15000,  rmpTQ: 10000, hazard: "Flammable / toxic" },
  { name: "Methyl fluoride",                   cas: "593-53-3",   tq: 15000,  hazard: "Flammable" },
  { name: "Methyl isocyanate",                 cas: "624-83-9",   tq: 250,    rmpTQ: 10000, hazard: "Extremely toxic (Bhopal)" },
  { name: "Methyl mercaptan",                  cas: "74-93-1",    tq: 5000,   rmpTQ: 10000, hazard: "Flammable / toxic" },
  { name: "Monomethylamine",                   cas: "74-89-5",    tq: 2500,   hazard: "Flammable / toxic" },
  { name: "Nitric acid (≥94.5% conc.)",        cas: "7697-37-2",  tq: 500,    rmpTQ: 15000, hazard: "Oxidizer / corrosive" },
  { name: "Nitric oxide (NO)",                 cas: "10102-43-9", tq: 250,    rmpTQ: 10000, hazard: "Extremely toxic / oxidizer" },
  { name: "Nitrogen dioxide",                  cas: "10102-44-0", tq: 250,    rmpTQ: 2500,  hazard: "Toxic / oxidizer" },
  { name: "Nitrogen tetroxide",                cas: "10544-72-6", tq: 250,    hazard: "Toxic / oxidizer" },
  { name: "Oleum (fuming sulfuric acid)",      cas: "8014-95-7",  tq: 1000,   rmpTQ: 10000, hazard: "Corrosive / reactive" },
  { name: "Peracetic acid (≥60% conc.)",       cas: "79-21-0",    tq: 1000,   hazard: "Oxidizer / corrosive" },
  { name: "Perchloromethylmercaptan",          cas: "594-42-3",   tq: 150,    hazard: "Extremely toxic" },
  { name: "Phosgene (carbonyl chloride)",      cas: "75-44-5",    tq: 500,    rmpTQ: 500,   hazard: "Extremely toxic" },
  { name: "Phosphine",                         cas: "7803-51-2",  tq: 100,    rmpTQ: 5000,  hazard: "Extremely toxic / flammable" },
  { name: "Phosphorus oxychloride",            cas: "10025-87-3", tq: 1000,   hazard: "Reactive / toxic" },
  { name: "Phosphorus trichloride",            cas: "7719-12-2",  tq: 1000,   hazard: "Reactive / toxic" },
  { name: "Propylene oxide",                   cas: "75-56-9",    tq: 10000,  rmpTQ: 10000, hazard: "Flammable / toxic" },
  { name: "Silane",                            cas: "7803-62-5",  tq: 150,    hazard: "Pyrophoric / flammable" },
  { name: "Sodium phosphide",                  cas: "12058-85-4", tq: 15000,  hazard: "Reactive / toxic" },
  { name: "Stibine (antimony hydride)",        cas: "7803-52-3",  tq: 500,    hazard: "Extremely toxic" },
  { name: "Sulfur dioxide",                    cas: "7446-09-5",  tq: 1000,   rmpTQ: 5000,  hazard: "Toxic" },
  { name: "Sulfur trioxide",                   cas: "7446-11-9",  tq: 100,    rmpTQ: 10000, hazard: "Reactive / corrosive" },
  { name: "Tetrafluoroethylene",               cas: "116-14-3",   tq: 5000,   hazard: "Flammable" },
  { name: "Trimethylchlorosilane",             cas: "75-77-4",    tq: 3000,   hazard: "Reactive / flammable" },
  { name: "Vinyl acetate (inhibited)",         cas: "108-05-4",   tq: 15000,  hazard: "Flammable" },
  { name: "Vinyl chloride",                    cas: "75-01-4",    tq: 10000,  rmpTQ: 10000, hazard: "Flammable / carcinogen" },
  // Flammable liquids — general TQ (not in atmospheric storage, at or above flash point)
  { name: "Flammable liquids (not atmospheric storage, at/above flash point)", cas: "N/A", tq: 10000, hazard: "Flammable — general category per 1910.119(a)(1)(ii)(B)" },
];

const PSM_ELEMENTS = [
  { code: "(c)", title: "Employee Participation",       desc: "Written action plan; employees involved in PHAs, audits, and incident investigations" },
  { code: "(d)", title: "Process Safety Information",   desc: "P&IDs, process chemistry, MSDSs/SDSs, equipment design codes, electrical ratings" },
  { code: "(e)", title: "Process Hazard Analysis",      desc: "HAZOP, FMEA, What-If, or Checklist; revalidated every 5 years" },
  { code: "(f)", title: "Operating Procedures",         desc: "Step-by-step for normal/upset operations; reviewed annually" },
  { code: "(g)", title: "Training",                     desc: "Initial training + 3-year refresher for all employees in PSM-covered processes" },
  { code: "(h)", title: "Contractors",                  desc: "Safety performance tracking; safety briefing before work; contractor injury log" },
  { code: "(i)", title: "Pre-Startup Safety Review",    desc: "PSSR before startup of new or modified processes; verifies P&ID accuracy" },
  { code: "(j)", title: "Mechanical Integrity",         desc: "Written program for PSVs, piping, vessels, emergency shutdowns, controls" },
  { code: "(k)", title: "Hot Work Permits",             desc: "Permits for fire-ignition work in or near covered process area" },
  { code: "(l)", title: "Management of Change",         desc: "Documented review of all proposed changes except in-kind replacement" },
  { code: "(m)", title: "Incident Investigation",       desc: "Investigation of incidents with potential for catastrophic release; report within 5 years" },
  { code: "(n)", title: "Emergency Planning",           desc: "Emergency action plan per 1910.38 and coordination with community response" },
  { code: "(o)", title: "Compliance Audits",            desc: "Certification of compliance every 3 years; retain last 2 audit reports" },
  { code: "(p)", title: "Trade Secrets",                desc: "Employee right to know info needed for safe work; confidentiality agreements allowed" },
];

interface ChemEntry { id: number; chemIdx: number; qty: string; qtyUnit: string; }

const UNITS: { label: string; toLbs: number }[] = [
  { label: "lbs",    toLbs: 1 },
  { label: "kg",     toLbs: 2.20462 },
  { label: "tons (short)", toLbs: 2000 },
  { label: "metric tonnes", toLbs: 2204.62 },
  { label: "gallons (water density)", toLbs: 8.34 },
];

let nextId = 1;

export default function PsmApplicability() {
  const [chemicals, setChemicals] = useState<ChemEntry[]>([{ id: nextId++, chemIdx: 4, qty: "12000", qtyUnit: "lbs" }]);
  const [facilityName, setFacilityName] = useState("");
  const [formulaOpen, setFormulaOpen] = useState(false);

  const addChemical = () => setChemicals(prev => [...prev, { id: nextId++, chemIdx: 0, qty: "", qtyUnit: "lbs" }]);
  const removeChemical = (id: number) => setChemicals(prev => prev.filter(c => c.id !== id));
  const updateChem = (id: number, field: keyof ChemEntry, value: string | number) =>
    setChemicals(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));

  const results = useMemo(() => {
    return chemicals.map(entry => {
      const chem = HHC_TABLE[entry.chemIdx];
      const unit = UNITS.find(u => u.label === entry.qtyUnit) ?? UNITS[0];
      const qtyLbs = (parseFloat(entry.qty) || 0) * unit.toLbs;
      const pct = chem.tq > 0 ? (qtyLbs / chem.tq) * 100 : 0;
      const triggers = qtyLbs >= chem.tq;
      return { chem, qtyLbs, pct, triggers };
    });
  }, [chemicals]);

  const psmTriggered = results.some(r => r.triggers);
  const rmpTriggered = results.some(r => r.triggers && r.chem.rmpTQ !== undefined && r.qtyLbs >= (r.chem.rmpTQ ?? Infinity));

  const triggeredChems = results.filter(r => r.triggers).map(r => r.chem.name);

  useMemo(() => {
    if (psmTriggered) trackCalcUse("psm-applicability");
  }, [psmTriggered]);

  // ── Guardian Compliance bridge ────────────────────────────────────────────
  // Push PSM/RMP applicability state into Guardian QS so the Compliance
  // dashboard reflects whether the facility is covered under 29 CFR 1910.119
  // (and the parallel EPA 40 CFR Part 68 RMP rule).
  useEffect(() => {
    bridgePsm.save({
      facilityName:   facilityName,
      psmTriggered:   psmTriggered,
      rmpTriggered:   rmpTriggered,
      triggeredChems: triggeredChems,
      totalChemicals: chemicals.length,
    });
  }, [facilityName, psmTriggered, rmpTriggered, triggeredChems, chemicals.length]);

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="border-l-2 border-red-500 pl-4">
        <h1 className="text-2xl font-bold font-mono tracking-tight uppercase">PSM Applicability Checker</h1>
        <p className="text-muted-foreground text-sm mt-1">
          OSHA 29 CFR 1910.119 — Process Safety Management of Highly Hazardous Chemicals · Appendix A threshold quantities
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
        {[
          { label: "Regulation",  value: "29 CFR 1910.119" },
          { label: "Agency",      value: "OSHA (US DOL)" },
          { label: "Scope",       value: "Any process ≥ TQ per App. A" },
        ].map(b => (
          <div key={b.label} className="border border-border/50 rounded p-3 bg-card/50">
            <p className="text-muted-foreground uppercase text-[10px] mb-1">{b.label}</p>
            <p className="font-semibold text-foreground">{b.value}</p>
          </div>
        ))}
      </div>

      {/* Coverage status banner */}
      <div className={`rounded-lg p-4 border flex items-start gap-3 ${psmTriggered ? "bg-red-950/40 border-red-700/60" : "bg-green-950/30 border-green-700/40"}`}>
        {psmTriggered
          ? <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
          : <CheckCircle2 className="h-5 w-5 text-green-400 shrink-0 mt-0.5" />
        }
        <div>
          <p className={`font-bold ${psmTriggered ? "text-red-300" : "text-green-300"}`}>
            {psmTriggered
              ? `PSM COVERAGE REQUIRED — 14 program elements mandatory (1910.119)`
              : "No PSM threshold exceeded — not covered under 29 CFR 1910.119"}
          </p>
          {psmTriggered && (
            <div className="mt-1 space-y-2">
              <p className="text-red-400/80 text-xs">
                Triggered by: {triggeredChems.join(", ")}
              </p>
              {rmpTriggered && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-orange-400/80">EPA RMP (40 CFR Part 68) also triggered — worst-case and alternative release scenario modelling required.</span>
                  <Link href="/epa-rmp-screening">
                    <Button size="sm" variant="outline" className="text-xs h-6 px-2 gap-1 border-orange-500/40 text-orange-400 hover:bg-orange-500/10">
                      EPA RMP Screening <ArrowRight className="w-3 h-3" />
                    </Button>
                  </Link>
                </div>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                <Link href="/lopa">
                  <Button size="sm" variant="outline" className="text-xs h-6 px-2 gap-1 border-border">
                    LOPA Calculator <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
                <span className="text-xs text-muted-foreground">Quantify risk reduction required for SIL-rated SIS per ISA-61511 §9</span>
              </div>
            </div>
          )}
          {!psmTriggered && (
            <p className="text-green-400/70 text-xs mt-1">
              Add chemicals and quantities to check coverage. Flammable liquid general category (≥10,000 lbs above flash point) is also included in Appendix A.
            </p>
          )}
        </div>
      </div>

      {/* Chemical inventory */}
      <Card className="border-border/50">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-mono uppercase tracking-widest">Chemical Inventory</CardTitle>
            <Button size="sm" variant="outline" onClick={addChemical} className="text-xs gap-1.5">
              <PlusCircle className="h-3.5 w-3.5" />Add Chemical
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Select each highly hazardous chemical present in the process. Quantities are compared against 29 CFR 1910.119 Appendix A threshold quantities. Use the maximum intended inventory, not average.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {chemicals.map((entry, idx) => {
            const res = results[idx];
            return (
              <div key={entry.id} className={`rounded-lg border p-3 space-y-2 ${res?.triggers ? "border-red-700/60 bg-red-950/20" : "border-border/50 bg-card/30"}`}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-1">
                    <Label className="text-xs text-muted-foreground">Chemical (29 CFR 1910.119 App. A)</Label>
                    <Select value={String(entry.chemIdx)} onValueChange={v => updateChem(entry.id, "chemIdx", Number(v))}>
                      <SelectTrigger className="bg-background border-border mt-1 text-xs h-8"><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-60">
                        {HHC_TABLE.map((c, i) => (
                          <SelectItem key={i} value={String(i)} className="text-xs">{c.name} — TQ: {c.tq.toLocaleString()} lbs</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Quantity in Process</Label>
                    <Input value={entry.qty} onChange={e => updateChem(entry.id, "qty", e.target.value)} placeholder="Enter amount" className="bg-background border-border mt-1 text-xs h-8" type="number" min="0" />
                  </div>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Label className="text-xs text-muted-foreground">Unit</Label>
                      <Select value={entry.qtyUnit} onValueChange={v => updateChem(entry.id, "qtyUnit", v)}>
                        <SelectTrigger className="bg-background border-border mt-1 text-xs h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {UNITS.map(u => <SelectItem key={u.label} value={u.label} className="text-xs">{u.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-end pb-0.5">
                      <Button size="sm" variant="ghost" onClick={() => removeChemical(entry.id)} className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
                {res && entry.qty && (
                  <div className="flex items-center gap-3 text-xs font-mono flex-wrap">
                    <span className="text-muted-foreground">CAS: {res.chem.cas}</span>
                    <span className="text-muted-foreground">TQ: {res.chem.tq.toLocaleString()} lbs</span>
                    <span className="text-muted-foreground">Inventory: {res.qtyLbs.toLocaleString(undefined, {maximumFractionDigits: 0})} lbs ({res.pct.toFixed(1)}% of TQ)</span>
                    {res.chem.rmpTQ && <span className="text-muted-foreground">EPA RMP TQ: {res.chem.rmpTQ.toLocaleString()} lbs</span>}
                    <span className="text-muted-foreground">Hazard: {res.chem.hazard}</span>
                    {res.triggers
                      ? <Badge className="bg-red-700/40 text-red-300 border-red-700/40 text-[10px]">PSM TRIGGERED ≥ TQ</Badge>
                      : <Badge className="bg-green-900/30 text-green-400 border-green-700/30 text-[10px]">Below TQ</Badge>
                    }
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* PSM Program Elements */}
      {psmTriggered && (
        <Card className="border-red-700/40 bg-red-950/10">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-mono uppercase tracking-widest text-red-300">Required PSM Program Elements — 29 CFR 1910.119</CardTitle>
            <p className="text-xs text-muted-foreground">All 14 elements below are legally required once any chemical inventory triggers PSM coverage. Initial compliance may require 1–3 years for full program implementation.</p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {PSM_ELEMENTS.map(el => (
                <div key={el.code} className="flex gap-3 p-3 rounded border border-red-900/40 bg-red-950/20">
                  <span className="font-mono text-xs text-red-400 shrink-0 w-6 pt-0.5">{el.code}</span>
                  <div>
                    <p className="text-xs font-semibold text-white">{el.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{el.desc}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 bg-amber-950/30 border border-amber-700/40 rounded text-xs text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 inline mr-1.5" />
              <strong>Note on Process Hazard Analysis (§(e)):</strong> PHA (typically HAZOP) must be completed within 3 years of PSM applicability determination. For existing processes, the PHA schedule is staggered: at least 25% of covered processes within 1 year, 50% within 2 years, and all by 3 years. OSHA allows HAZOP, FMEA, What-If, Checklist, or Fault Tree methods.
            </div>
            <div className="mt-3 p-3 bg-blue-950/30 border border-blue-700/40 rounded text-xs text-blue-300">
              <Info className="h-3.5 w-3.5 inline mr-1.5" />
              <strong>EPA RMP Interaction:</strong> If the EPA RMP threshold is also exceeded, a separate Risk Management Plan (40 CFR Part 68) is required, including worst-case and alternative release scenario modeling (OCA). OSHA PSM and EPA RMP have parallel requirements — most program elements satisfy both regulations simultaneously.
            </div>
          </CardContent>
        </Card>
      )}

      {/* Formula reference */}
      <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2 w-full">
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          REGULATORY REFERENCE — 29 CFR 1910.119 / 40 CFR PART 68
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="border-border/50 bg-card/50 mt-2">
            <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-3">
              <div><p className="text-foreground mb-1">Applicability Trigger — 1910.119(a)(1)(i)</p><p>A process is covered if it contains a chemical at or above its threshold quantity listed in Appendix A. The TQ applies to the total quantity in the process, not individual storage containers.</p></div>
              <div><p className="text-foreground mb-1">Flammable Liquids — 1910.119(a)(1)(ii)(B)</p><p>TQ = 10,000 lbs for flammable liquids not in atmospheric storage and stored at or above their flash point. Does not apply to atmospheric storage of flammable liquids (covered by NFPA 30).</p></div>
              <div><p className="text-foreground mb-1">Mixture Exemption — 1910.119(a)(1)(i)</p><p>For mixtures: if a listed chemical makes up less than 1% of the mixture by weight AND is not classified as a highly hazardous chemical in the mixture's SDS, it need not be counted toward the TQ.</p></div>
              <div><p className="text-foreground mb-1">Key Definitions</p><p>Process: any activity involving HHC including use, storage, manufacture, handling, or on-site movement. Connected vessels and piping are a single "process" regardless of physical location.</p></div>
              <div><p className="text-foreground mb-1">Standards Referenced</p><p>OSHA 29 CFR 1910.119 · EPA 40 CFR Part 68 · CCPS "Guidelines for Chemical Process Quantitative Risk Analysis" · AIChE DIERS · NFPA 652 (combustible dust)</p></div>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
      <div className="flex justify-end pt-1">
        <CitationExport
          toolName="PSM Applicability Checker"
          standard="Process Safety Management of Highly Hazardous Chemicals"
          standardCode="OSHA 29 CFR 1910.119 / EPA 40 CFR Part 68"
          calcSummary={psmTriggered ? `PSM REQUIRED — triggered by: ${triggeredChems.slice(0,3).join(", ")}${triggeredChems.length > 3 ? ` +${triggeredChems.length-3} more` : ""}` : "No PSM threshold exceeded"}
        />
      </div>

      <AutoSpecAIPanel
        toolId="psm-applicability"
        context={`Facility: "${facilityName || "unnamed"}". ${chemicals.length} chemicals entered. PSM triggered: ${psmTriggered}. ${psmTriggered ? `Triggers: ${triggeredChems.join(", ")}.` : "No thresholds exceeded."}`}
      />
    </div>
  );
}
