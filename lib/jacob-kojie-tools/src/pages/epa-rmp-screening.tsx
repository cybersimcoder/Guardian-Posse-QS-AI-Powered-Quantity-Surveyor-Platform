/**
 * EPA RMP / 40 CFR Part 68 — Risk Management Program Threshold Screening
 *
 * 40 CFR Part 68 (Clean Air Act §112(r)) requires facilities that handle
 * "regulated substances" above threshold quantities (TQ) to develop and
 * submit a Risk Management Plan (RMP). This tool covers the three
 * preliminary determinations every facility must make before RMP submission.
 *
 * Tab A — Substance Inventory & TQ Screening
 *   Multi-substance inventory log → compare each chemical against its
 *   40 CFR §68.130 threshold quantity → identify RMP-triggering substances.
 *
 * Tab B — Program Level Determination (§68.10 / §68.12)
 *   Guided worksheet → Program 1 / 2 / 3 classification based on
 *   accident history, OSHA PSM coverage, proximity to public receptors,
 *   and SIC code / NAICS applicability.
 *
 * Tab C — Worst-Case Release Scenario Summary (§68.25)
 *   Calculates worst-case release quantity per substance, identifies
 *   applicable passive mitigation credits, and provides reference ERPG-2 /
 *   IDLH toxic endpoints and 10%-yield VCE LEL radii for flammable substances.
 *   Points to RMP*Comp / PHAST for full dispersion modeling.
 *
 * Regulatory basis:
 *   • 40 CFR Part 68 (Clean Air Act §112(r)(7)) — Risk Management Programs
 *   • 40 CFR §68.130 Appendix A/B — Regulated substances and TQ list
 *   • EPA RMP Guidance for Wastewater Treatment Facilities (2017)
 *   • OSHA 29 CFR 1910.119 — PSM (Program 3 trigger reference)
 *   • EPA RMP*Comp lookup model (referenced, not replicated)
 *   • AIHA ERPG-2 values (2023 edition)
 *   • NRC NUREG/CR-6545 — Chemical source term for nuclear facility RMP
 */

import { useState, useMemo } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, FlaskConical, Layers, Wind, Plus, Trash2, XCircle } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ─── 40 CFR §68.130 Regulated Substances (representative list) ───────────────
// Source: 40 CFR Part 68 Appendix A (toxics) and Appendix B (flammables)
// TQ in lbs. ERPG-2 in ppm (or mg/m³ where noted). IDLH in ppm.

interface RegSubstance {
  cas: string;
  name: string;
  tqLbs: number;
  type: "toxic" | "flammable";
  state: "gas" | "liquid" | "aqueous";
  erpg2_ppm?: number;      // ERPG-2 in ppm (toxic)
  idlh_ppm?: number;       // NIOSH IDLH in ppm (toxic)
  lfl_pct?: number;        // Lower flammable limit vol % (flammable)
  molWeight?: number;      // g/mol (for density / unit conversions)
  notes?: string;
}

const REGULATED_SUBSTANCES: RegSubstance[] = [
  // TOXICS (40 CFR §68.130 App A)
  { cas: "7782-50-5",  name: "Chlorine",                         tqLbs: 2500,   type: "toxic",     state: "gas",     erpg2_ppm: 3,    idlh_ppm: 10,   molWeight: 70.9 },
  { cas: "7664-41-7",  name: "Ammonia (anhydrous)",              tqLbs: 10000,  type: "toxic",     state: "gas",     erpg2_ppm: 200,  idlh_ppm: 300,  molWeight: 17.0 },
  { cas: "7664-41-7a", name: "Ammonia (aqueous, ≥ 20 wt%)",     tqLbs: 20000,  type: "toxic",     state: "aqueous", erpg2_ppm: 200,  idlh_ppm: 300,  molWeight: 17.0 },
  { cas: "7446-09-5",  name: "Sulfur Dioxide",                   tqLbs: 5000,   type: "toxic",     state: "gas",     erpg2_ppm: 3,    idlh_ppm: 100,  molWeight: 64.1 },
  { cas: "7647-01-0",  name: "Hydrogen Chloride (anhydrous)",    tqLbs: 5000,   type: "toxic",     state: "gas",     erpg2_ppm: 20,   idlh_ppm: 50,   molWeight: 36.5 },
  { cas: "7664-39-3",  name: "Hydrogen Fluoride (anhydrous)",    tqLbs: 1000,   type: "toxic",     state: "liquid",  erpg2_ppm: 20,   idlh_ppm: 30,   molWeight: 20.0 },
  { cas: "74-90-8",    name: "Hydrogen Cyanide",                 tqLbs: 1000,   type: "toxic",     state: "liquid",  erpg2_ppm: 10,   idlh_ppm: 50,   molWeight: 27.0 },
  { cas: "7783-06-4",  name: "Hydrogen Sulfide",                 tqLbs: 10000,  type: "toxic",     state: "gas",     erpg2_ppm: 50,   idlh_ppm: 50,   molWeight: 34.1 },
  { cas: "75-21-8",    name: "Ethylene Oxide",                   tqLbs: 10000,  type: "toxic",     state: "gas",     erpg2_ppm: 50,   idlh_ppm: 800,  molWeight: 44.1, lfl_pct: 3.0 },
  { cas: "75-56-9",    name: "Propylene Oxide",                  tqLbs: 10000,  type: "toxic",     state: "liquid",  erpg2_ppm: 50,   idlh_ppm: 400,  molWeight: 58.1, lfl_pct: 2.0 },
  { cas: "107-30-2",   name: "Chloromethyl Methyl Ether",        tqLbs: 500,    type: "toxic",     state: "liquid",  erpg2_ppm: 0.1,  idlh_ppm: 1,    molWeight: 80.5 },
  { cas: "75-44-5",    name: "Phosgene",                         tqLbs: 500,    type: "toxic",     state: "gas",     erpg2_ppm: 0.2,  idlh_ppm: 2,    molWeight: 98.9 },
  { cas: "10049-04-4", name: "Chlorine Dioxide",                 tqLbs: 1000,   type: "toxic",     state: "gas",     erpg2_ppm: 1,    idlh_ppm: 5,    molWeight: 67.5 },
  { cas: "7697-37-2",  name: "Nitric Acid (≥ 80 wt%)",          tqLbs: 15000,  type: "toxic",     state: "liquid",  erpg2_ppm: 6,    idlh_ppm: 25,   molWeight: 63.0 },
  { cas: "584-84-9",   name: "Toluene 2,4-Diisocyanate (TDI)",  tqLbs: 10000,  type: "toxic",     state: "liquid",  erpg2_ppm: 0.5,  idlh_ppm: 2.5,  molWeight: 174.2 },
  { cas: "10102-43-9", name: "Nitric Oxide",                     tqLbs: 10000,  type: "toxic",     state: "gas",     erpg2_ppm: 25,   idlh_ppm: 35,   molWeight: 30.0 },
  { cas: "7726-95-6",  name: "Bromine",                          tqLbs: 10000,  type: "toxic",     state: "liquid",  erpg2_ppm: 0.5,  idlh_ppm: 3,    molWeight: 159.8 },
  { cas: "60-34-4",    name: "Monomethylamine",                  tqLbs: 10000,  type: "toxic",     state: "gas",     erpg2_ppm: 100,  idlh_ppm: 100,  molWeight: 31.1 },
  // FLAMMABLES (40 CFR §68.130 App B)
  { cas: "74-82-8",    name: "Methane / Natural Gas",            tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 5.0,  molWeight: 16.0 },
  { cas: "74-98-6",    name: "Propane",                          tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 2.1,  molWeight: 44.1 },
  { cas: "106-97-8",   name: "Butane",                          tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 1.8,  molWeight: 58.1 },
  { cas: "74-84-0",    name: "Ethane",                           tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 3.0,  molWeight: 30.1 },
  { cas: "75-28-5",    name: "Isobutane",                        tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 1.8,  molWeight: 58.1 },
  { cas: "115-07-1",   name: "Propylene",                        tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 2.4,  molWeight: 42.1 },
  { cas: "74-85-1",    name: "Ethylene",                         tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 2.7,  molWeight: 28.1 },
  { cas: "1333-74-0",  name: "Hydrogen (flammable)",             tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 4.0,  molWeight: 2.0 },
  { cas: "75-19-4",    name: "Cyclopropane",                     tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 2.4,  molWeight: 42.1 },
  { cas: "115-10-6",   name: "Dimethyl Ether",                   tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 3.4,  molWeight: 46.1 },
  { cas: "75-00-3",    name: "Chloroethane (Ethyl Chloride)",    tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 3.8,  molWeight: 64.5 },
  { cas: "463-82-1",   name: "Neopentane",                       tqLbs: 10000,  type: "flammable", state: "gas",     lfl_pct: 1.4,  molWeight: 72.2 },
];

// ─── Program level determination criteria ─────────────────────────────────────
// §68.10 / §68.12: P1 < P2 < P3 in terms of requirements
// P1: No accidental release reaching offsite in 5 yrs, no public receptor in worst-case endpoint
// P2: All others not subject to P3
// P3: Subject to OSHA PSM, or certain SIC codes with flammable TQ exceeded

const SIC_P3: string[] = [
  "2611 — Pulp Mills",
  "2812 — Chlor-Alkali Producers",
  "2819 — Industrial Inorganic Chemicals",
  "2821 — Plastics Materials & Synthetic Resins",
  "2865 — Cyclic Organic Crudes / Intermediates",
  "2869 — Industrial Organic Chemicals",
  "2873 — Nitrogen Fertilizers",
  "2879 — Pesticides / Agricultural Chemicals",
  "2911 — Petroleum Refining",
  "4911 — Electric Services (gas-fired generation w/ flammable TQ exceeded)",
];

// ─── Worst-case passive mitigation factors (§68.25(f)) ────────────────────────
// Passive mitigation can reduce release from max inventory
const PASSIVE_MITIGATION = [
  { id: "dike", label: "Secondary containment dike (liquid only) — reduces pool evaporation by limiting surface area" },
  { id: "enclosure", label: "Enclosed building with limited ventilation — reduces outdoor release rate" },
  { id: "underground", label: "Underground storage (soil reduces vaporization)" },
  { id: "refrigeration", label: "Refrigerated storage (lower vapor pressure reduces evaporation)" },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const uid = () => Math.random().toString(36).slice(2, 8);
const fmt2 = (n: number) => isNaN(n) || !isFinite(n) ? "—" : n.toFixed(2);
const fmtN = (n: number, d = 0) => isNaN(n) || !isFinite(n) ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: d });

interface InventoryRow {
  id: string;
  casKey: string;
  qtyLbs: string;
  location: string;
}

interface ProgramQ {
  id: string;
  q: string;
  answer: boolean | null;
  hint: string;
}

type Tab = "inventory" | "program" | "release";

// ─── Component ───────────────────────────────────────────────────────────────

export default function EpaRmpScreening() {
  const [tab, setTab] = useState<Tab>("inventory");

  // ── Tab A: Inventory ──────────────────────────────────────────────────────
  const [facilityName, setFacilityName] = useState("");
  const [naics, setNaics]               = useState("");
  const [inventory, setInventory]       = useState<InventoryRow[]>([
    { id: uid(), casKey: "7782-50-5",  qtyLbs: "",  location: "Chlorination building" },
    { id: uid(), casKey: "74-98-6",    qtyLbs: "",  location: "LPG storage tank" },
  ]);

  const addRow = () => setInventory(r => [...r, { id: uid(), casKey: REGULATED_SUBSTANCES[0].cas, qtyLbs: "", location: "" }]);
  const delRow = (id: string) => setInventory(r => r.filter(x => x.id !== id));
  const updateRow = (id: string, field: keyof InventoryRow, value: string) =>
    setInventory(r => r.map(x => x.id === id ? { ...x, [field]: value } : x));

  const screeningResults = useMemo(() => {
    return inventory.map(row => {
      const sub = REGULATED_SUBSTANCES.find(s => s.cas === row.casKey);
      const qty = parseFloat(row.qtyLbs);
      if (!sub) return null;
      const exceeds = !isNaN(qty) && qty >= sub.tqLbs;
      return { row, sub, qty, exceeds };
    }).filter(Boolean) as { row: InventoryRow; sub: RegSubstance; qty: number; exceeds: boolean }[];
  }, [inventory]);

  const rmpTriggers = screeningResults.filter(r => r.exceeds);

  // ── Tab B: Program Level ──────────────────────────────────────────────────
  const [programQs, setProgramQs] = useState<ProgramQ[]>([
    { id: "p1_noaccident",   q: "Has the facility had NO accidental release in the past 5 years that caused offsite death, injury, or property damage?", answer: null, hint: "§68.10(b)(1) — If yes (no accidents), proceed to next P1 criteria." },
    { id: "p1_noreceptor",   q: "Does the worst-case toxic / flammable release endpoint NOT reach a public receptor or environmental receptor offsite?",   answer: null, hint: "§68.10(b)(2) — Use RMP*Comp or PHAST modeling. If endpoint stays onsite, P1 is possible." },
    { id: "p1_ercompliant",  q: "Is the facility in compliance with all applicable state and local emergency response program requirements?",               answer: null, hint: "§68.10(b)(3) — Must coordinate with LEPC per EPCRA §301–303." },
    { id: "p3_osha_psm",     q: "Is the facility subject to OSHA PSM (29 CFR 1910.119) for the regulated substance(s)?",                                   answer: null, hint: "§68.12(d)(1) — Facilities covered under PSM are automatically Program 3." },
    { id: "p3_sic_code",     q: "Does the facility fall under one of the 10 SIC codes listed in §68.10(d)(2) (petroleum refining, chemical mfg, etc.)?",   answer: null, hint: "§68.10(d)(2) — See SIC code list in Regulatory Reference." },
    { id: "p2_statereq",     q: "Does the facility's state have additional requirements that override Program 1 determination?",                            answer: null, hint: "Some states (CA, NJ, etc.) have Cal/ARP or TCPA that require higher program levels." },
  ]);

  const updateQ = (id: string, value: boolean | null) =>
    setProgramQs(qs => qs.map(q => q.id === id ? { ...q, answer: value } : q));

  const programLevel = useMemo((): { level: number | null; reason: string } => {
    const ans = Object.fromEntries(programQs.map(q => [q.id, q.answer]));
    if (ans.p3_osha_psm === true)  return { level: 3, reason: "Subject to OSHA PSM (§68.12(d)(1))" };
    if (ans.p3_sic_code === true)  return { level: 3, reason: "Covered SIC/NAICS code per §68.10(d)(2)" };
    if (ans.p1_noaccident === false) return { level: 2, reason: "Accidental release with offsite impact in past 5 years (§68.10(b)(1) not met)" };
    if (ans.p1_noreceptor === false) return { level: 2, reason: "Worst-case endpoint reaches public receptor (§68.10(b)(2) not met)" };
    if (ans.p1_ercompliant === false) return { level: 2, reason: "Not in compliance with ER requirements (§68.10(b)(3) not met)" };
    if (ans.p2_statereq === true)  return { level: 2, reason: "State-level requirement supersedes Program 1" };
    if (ans.p1_noaccident === true && ans.p1_noreceptor === true && ans.p1_ercompliant === true && rmpTriggers.length > 0) {
      return { level: 1, reason: "All §68.10(b) criteria met — no accident, no offsite receptor in endpoint, ER compliant" };
    }
    return { level: null, reason: "Answer all questions to determine Program level" };
  }, [programQs, rmpTriggers]);

  const PROG_META: Record<number, { color: string; bg: string; icon: string; reqs: string[] }> = {
    1: { color: "text-green-400",  bg: "bg-green-500/10 border-green-500/20",  icon: "✅", reqs: ["Certify no accident in 5 yrs", "No offsite consequence analysis needed", "No emergency response program required", "Submit RMP with certification only"] },
    2: { color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/20", icon: "⚠️", reqs: ["5-year accident history", "Offsite consequence analysis (OCA)", "Prevention program §68.65–68.87", "Emergency response program §68.95", "RMP submission with prevention / ER info"] },
    3: { color: "text-red-400",    bg: "bg-red-500/10 border-red-500/20",      icon: "🔴", reqs: ["All Program 2 elements plus:", "Full OSHA PSM integration", "Process hazard analysis (PHA)", "Operating procedures aligned with §1910.119", "Incident investigation, audits, PSSR", "Emergency coordination with LEPC / SERC"] },
  };

  // ── Tab C: Worst-Case Release ──────────────────────────────────────────────
  const [wcrSubKey, setWcrSubKey]         = useState("7782-50-5");
  const [wcrInventoryLbs, setWcrInventoryLbs] = useState("");
  const [wcrMitigations, setWcrMitigations] = useState<string[]>([]);
  const [wcrDuration, setWcrDuration]     = useState("10");  // minutes

  const toggleMitigation = (id: string) =>
    setWcrMitigations(m => m.includes(id) ? m.filter(x => x !== id) : [...m, id]);

  const wcrResult = useMemo(() => {
    const sub = REGULATED_SUBSTANCES.find(s => s.cas === wcrSubKey);
    const invLbs = parseFloat(wcrInventoryLbs);
    if (!sub || isNaN(invLbs) || invLbs <= 0) return null;

    // §68.25 worst-case: for liquids above bp, instantaneous release of largest vessel
    // For gases: release entire quantity
    // Passive mitigation credit allowed per §68.25(f) — dike reduces pool area → reduces rate
    // Active mitigation NOT creditable for worst case

    // Simplified: release quantity = full inventory (worst case = no mitigation for toxic gas)
    // For diked liquid: EPA allows reduction based on active pool area if diked
    // For a quick screen we apply a factor:
    const hasDike = wcrMitigations.includes("dike") && sub.state === "liquid";
    const hasEnclosure = wcrMitigations.includes("enclosure");
    const hasRefrig = wcrMitigations.includes("refrigeration") && sub.state === "liquid";

    // Mitigation reduction factors (conservative — actual values from RMP*Comp)
    let mitigFactor = 1.0;
    if (hasDike)      mitigFactor *= 0.5;  // reduces evaporation area
    if (hasEnclosure) mitigFactor *= 0.5;  // reduces outdoor release rate
    if (hasRefrig)    mitigFactor *= 0.7;  // lower vapor pressure

    const releaseQtyLbs = invLbs * mitigFactor;

    // Release rate (lb/min) over assumed duration
    const durationMin = parseFloat(wcrDuration) || 10;
    const releaseRateLbMin = sub.state === "gas" ? releaseQtyLbs / durationMin : releaseQtyLbs / 60; // liquid: 1-hr pool

    // Simple worst-case flag: is this above TQ?
    const aboveTq = invLbs >= sub.tqLbs;

    return { sub, invLbs, mitigFactor, releaseQtyLbs, releaseRateLbMin, aboveTq, hasDike, hasEnclosure, hasRefrig };
  }, [wcrSubKey, wcrInventoryLbs, wcrMitigations, wcrDuration]);

  const citationData = {
    toolName: "EPA RMP / 40 CFR Part 68 Threshold Screening",
    inputs: { facilityName, naics, chemicalCount: String(inventory.length) },
    outputs: {
      triggeringSubstances: String(rmpTriggers.length),
      programLevel: programLevel.level ? `Program ${programLevel.level}` : "—",
    },
    standards: [
      "40 CFR Part 68 (CAA §112(r)(7))", "40 CFR §68.130 App A/B",
      "OSHA 29 CFR 1910.119", "EPA RMP Guidance (2017)", "AIHA ERPG-2 (2023)",
    ],
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="font-mono flex items-center gap-2 text-foreground">
            <FlaskConical className="w-5 h-5 text-green-400" />
            EPA RMP / 40 CFR Part 68 — Threshold Screening
          </CardTitle>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            40 CFR Part 68 (CAA §112(r)(7)) · App A/B TQ List | OSHA 29 CFR 1910.119 | EPA RMP Guidance 2017
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-1">
            Determine whether your facility is subject to RMP requirements, classify the applicable program level
            (Program 1 / 2 / 3), and estimate worst-case release quantities for covered substances.
            Full dispersion modeling requires RMP*Comp or PHAST.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Tab bar */}
          <div className="flex gap-1 bg-muted rounded-xl p-1">
            {([
              { id: "inventory", icon: <FlaskConical className="w-3.5 h-3.5" />, label: "A · Inventory Screening" },
              { id: "program",   icon: <Layers className="w-3.5 h-3.5" />,      label: "B · Program Level" },
              { id: "release",   icon: <Wind className="w-3.5 h-3.5" />,        label: "C · Worst-Case Release" },
            ] as const).map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold py-2 rounded-lg transition-colors ${tab === t.id ? "bg-card text-foreground border border-border shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>

          {/* ── TAB A: Inventory ─────────────────────────────────────── */}
          {tab === "inventory" && (
            <div className="space-y-5">
              <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                <p className="text-green-300 leading-relaxed">
                  <strong>40 CFR §68.115</strong> — A facility is subject to RMP if it holds a regulated substance
                  at or above its threshold quantity in a single process. Enter your maximum quantity at any time
                  during the previous year (or planned operations) for each substance.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Facility Name</Label>
                  <Input className="font-mono" placeholder="e.g. South Plant — Chlorination Unit" value={facilityName} onChange={e => setFacilityName(e.target.value)} />
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>NAICS Code</Label>
                  <Input className="font-mono" placeholder="e.g. 221310 (water supply)" value={naics} onChange={e => setNaics(e.target.value)} />
                </div>
              </div>

              {/* Inventory table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-bold">Regulated Substance Inventory</Label>
                  <button onClick={addRow} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 font-semibold">
                    <Plus className="w-3.5 h-3.5" /> Add Chemical
                  </button>
                </div>
                <div className="space-y-2">
                  {inventory.map(row => {
                    const sub = REGULATED_SUBSTANCES.find(s => s.cas === row.casKey);
                    const qty = parseFloat(row.qtyLbs);
                    const exceeds = sub && !isNaN(qty) && qty >= sub.tqLbs;
                    return (
                      <div key={row.id} className={`bg-muted rounded-lg p-3 border ${exceeds ? "border-red-500/30" : "border-border"}`}>
                        <div className="flex gap-2 items-start">
                          <div className="flex-1 grid grid-cols-2 gap-2">
                            <div className="space-y-1 col-span-2">
                              <Label className="text-[10px]">Regulated Substance (40 CFR §68.130)</Label>
                              <Select value={row.casKey} onValueChange={v => updateRow(row.id, "casKey", v)}>
                                <SelectTrigger className="font-mono text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  {REGULATED_SUBSTANCES.filter(s => s.type === "toxic").map((s, i) => (
                                    <SelectItem key={s.cas} value={s.cas}>{i === 0 ? "🧪 " : ""}{s.name} (TQ: {s.tqLbs.toLocaleString()} lb)</SelectItem>
                                  ))}
                                  {REGULATED_SUBSTANCES.filter(s => s.type === "flammable").map((s, i) => (
                                    <SelectItem key={s.cas} value={s.cas}>{i === 0 ? "🔥 " : ""}{s.name} (TQ: {s.tqLbs.toLocaleString()} lb)</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px]">Max Quantity On-Site (lbs)</Label>
                              <Input className="font-mono text-xs" placeholder="lbs" value={row.qtyLbs} onChange={e => updateRow(row.id, "qtyLbs", e.target.value)} />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px]">Location / Process Unit</Label>
                              <Input className="font-mono text-xs" placeholder="e.g. Tank T-101" value={row.location} onChange={e => updateRow(row.id, "location", e.target.value)} />
                            </div>
                          </div>
                          <button onClick={() => delRow(row.id)} className="text-muted-foreground hover:text-red-400 mt-6">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {sub && !isNaN(qty) && (
                          <div className={`mt-2 rounded p-2 flex items-center gap-2 text-xs ${exceeds ? "bg-red-500/10 text-red-300" : "bg-green-500/10 text-green-300"}`}>
                            {exceeds ? <AlertTriangle className="w-3 h-3 shrink-0" /> : <CheckCircle2 className="w-3 h-3 shrink-0" />}
                            {exceeds
                              ? `${qty.toLocaleString()} lb ≥ TQ ${sub.tqLbs.toLocaleString()} lb — RMP REQUIRED. Type: ${sub.type.toUpperCase()}, State: ${sub.state}`
                              : `${qty.toLocaleString()} lb < TQ ${sub.tqLbs.toLocaleString()} lb — Below threshold for this substance`}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Summary */}
              {screeningResults.length > 0 && (
                <Card className="bg-muted border-border">
                  <CardContent className="pt-4 space-y-0">
                    {[
                      { label: "Substances Screened",           value: String(screeningResults.length) },
                      { label: "Substances Above TQ (RMP triggers)", value: String(rmpTriggers.length), warn: rmpTriggers.length > 0 },
                      { label: "Toxic Triggers",                value: String(rmpTriggers.filter(r => r.sub.type === "toxic").length), warn: rmpTriggers.some(r => r.sub.type === "toxic") },
                      { label: "Flammable Triggers",            value: String(rmpTriggers.filter(r => r.sub.type === "flammable").length), warn: rmpTriggers.some(r => r.sub.type === "flammable") },
                    ].map(({ label, value, warn }) => (
                      <div key={label} className={`flex justify-between py-1.5 border-b border-border last:border-0 ${warn ? "text-red-400" : ""}`}>
                        <span className="text-sm text-muted-foreground">{label}</span>
                        <span className="text-sm font-mono font-bold">{value}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {rmpTriggers.length > 0 && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex gap-2 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                  <p className="text-red-300 leading-relaxed">
                    <strong>{rmpTriggers.length} substance(s) exceed TQ</strong> — this facility is subject to 40 CFR Part 68
                    Risk Management Program requirements. Proceed to Program Level determination and file RMP with EPA
                    at RMP*eSubmit within 3 years of triggering or before start of operations. Ref: §68.10(a).
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── TAB B: Program Level ─────────────────────────────────── */}
          {tab === "program" && (
            <div className="space-y-5">
              <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                <p className="text-green-300 leading-relaxed">
                  <strong>40 CFR §68.10</strong> — Program 3 has the most stringent requirements; Program 1 the least.
                  A covered process is Program 3 if OSHA PSM applies or certain SIC codes apply.
                  It is Program 1 only if all three §68.10(b) criteria are satisfied.
                  All other covered processes are Program 2.
                </p>
              </div>

              {rmpTriggers.length === 0 && (
                <div className="bg-muted rounded-lg p-3 text-xs text-muted-foreground">
                  No substances are above TQ. Complete Tab A with inventory quantities first.
                </div>
              )}

              <div className="space-y-3">
                {programQs.map((q, i) => (
                  <div key={q.id} className={`border rounded-xl p-4 space-y-2 ${
                    q.answer === null ? "border-border" : q.answer ? "border-green-500/20" : "border-red-500/20"
                  }`}>
                    <div className="flex gap-2 items-start">
                      <span className="text-xs font-mono font-bold text-primary w-5 shrink-0 mt-0.5">{i+1}.</span>
                      <p className="text-sm text-foreground flex-1">{q.q}</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground pl-5">{q.hint}</p>
                    <div className="flex gap-2 pl-5">
                      {([true, false] as const).map(v => (
                        <button key={String(v)} onClick={() => updateQ(q.id, q.answer === v ? null : v)}
                          className={`text-xs font-bold px-3 py-1 rounded transition-colors ${
                            q.answer === v
                              ? v ? "bg-green-600 text-white" : "bg-red-600 text-white"
                              : "bg-border text-muted-foreground hover:text-foreground"
                          }`}>
                          {v ? "YES" : "NO"}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {programLevel.level !== null && (() => {
                const meta = PROG_META[programLevel.level];
                return (
                  <div className={`rounded-xl p-4 border space-y-3 ${meta.bg}`}>
                    <p className={`text-xl font-mono font-bold ${meta.color}`}>{meta.icon} Program {programLevel.level}</p>
                    <p className="text-sm text-foreground">{programLevel.reason}</p>
                    <ul className="text-xs space-y-1">
                      {meta.reqs.map(r => <li key={r} className="text-muted-foreground flex items-start gap-1.5"><span className="text-primary mt-0.5">•</span>{r}</li>)}
                    </ul>
                  </div>
                );
              })()}

              {/* P3 SIC code list */}
              <Collapsible>
                <CollapsibleTrigger className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <ChevronDown className="w-3 h-3" /> §68.10(d)(2) SIC codes that trigger Program 3
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="mt-2 space-y-1">
                    {SIC_P3.map(s => <p key={s} className="text-xs text-muted-foreground pl-3">• {s}</p>)}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </div>
          )}

          {/* ── TAB C: Worst-Case Release ──────────────────────────── */}
          {tab === "release" && (
            <div className="space-y-5">
              <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                <p className="text-green-300 leading-relaxed">
                  <strong>40 CFR §68.25</strong> — Worst-case scenario: instantaneous release of the largest vessel contents
                  at grade level, F stability class, 1.5 m/s wind speed. Only <em>passive</em> mitigation is credited.
                  Active mitigation (monitors, shut-offs, sprays) is NOT credited for worst-case. Use this tool
                  for screening; perform RMP*Comp or PHAST for full EPA submittal.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 col-span-2">
                  <Label>Substance for Worst-Case Analysis</Label>
                  <Select value={wcrSubKey} onValueChange={setWcrSubKey}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {REGULATED_SUBSTANCES.map(s => (
                        <SelectItem key={s.cas} value={s.cas}>{s.name} ({s.type.toUpperCase()}, TQ {s.tqLbs.toLocaleString()} lb)</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Largest Vessel Inventory (lbs)</Label>
                  <Input className="font-mono" placeholder="e.g. 10000" value={wcrInventoryLbs} onChange={e => setWcrInventoryLbs(e.target.value)} />
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Assumed Release Duration (min)</Label>
                  <Input className="font-mono" placeholder="10" value={wcrDuration} onChange={e => setWcrDuration(e.target.value)} />
                  <p className="text-[10px] text-muted-foreground">Gas releases: 10 min typical; liquid pools: 60 min</p>
                </div>
              </div>

              {/* Passive mitigation */}
              <div className="border border-border rounded-lg p-4 space-y-3">
                <Label className="text-sm font-bold">Passive Mitigation Credits (§68.25(f))</Label>
                <div className="space-y-2">
                  {PASSIVE_MITIGATION.map(m => {
                    const checked = wcrMitigations.includes(m.id);
                    return (
                      <div key={m.id} className="flex gap-2 items-start">
                        <input type="checkbox" id={m.id} checked={checked}
                          onChange={() => toggleMitigation(m.id)} className="mt-0.5" />
                        <label htmlFor={m.id} className="text-xs cursor-pointer leading-relaxed">{m.label}</label>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Note: Active mitigation (automated shutoffs, detection systems) is NOT creditable for worst-case per §68.25(d).
                </p>
              </div>

              {wcrResult && (() => {
                const s = wcrResult.sub;
                return (
                  <div className="space-y-3">
                    <Card className="bg-muted border-border">
                      <CardContent className="pt-4 space-y-0">
                        {[
                          { label: "Substance",               v: s.name },
                          { label: "Type",                    v: `${s.type.toUpperCase()} — ${s.state}` },
                          { label: "Threshold Quantity",      v: `${s.tqLbs.toLocaleString()} lb` },
                          { label: "Facility Inventory",      v: `${wcrResult.invLbs.toLocaleString()} lb` },
                          { label: "Passive Mitigation Factor", v: `${((1 - wcrResult.mitigFactor) * 100).toFixed(0)}% reduction` },
                          { label: "Worst-Case Release Qty",  v: `${fmtN(wcrResult.releaseQtyLbs)} lb` },
                          { label: "Avg Release Rate",        v: `${fmt2(wcrResult.releaseRateLbMin)} lb/min` },
                        ].map(({ label, v }) => (
                          <div key={label} className="flex justify-between py-1.5 border-b border-border last:border-0">
                            <span className="text-sm text-muted-foreground">{label}</span>
                            <span className="text-sm font-mono font-bold text-foreground">{v}</span>
                          </div>
                        ))}
                      </CardContent>
                    </Card>

                    {/* Toxic endpoint reference */}
                    {s.type === "toxic" && (s.erpg2_ppm || s.idlh_ppm) && (
                      <div className="bg-muted rounded-lg p-3 space-y-1 text-xs">
                        <p className="font-bold text-muted-foreground mb-1.5">Toxic Endpoint Reference (from substance data)</p>
                        {s.erpg2_ppm && <p className="text-foreground">• <strong>ERPG-2:</strong> {s.erpg2_ppm} ppm — used by EPA as primary toxic endpoint for RMP OCA (§68.22(a))</p>}
                        {s.idlh_ppm && <p className="text-foreground">• <strong>IDLH:</strong> {s.idlh_ppm} ppm — NIOSH value (used if ERPG-2 unavailable)</p>}
                        <p className="text-muted-foreground mt-1.5 border-t border-border pt-1.5">
                          Endpoint distances require dispersion modeling. Use <strong>EPA RMP*Comp</strong> (free, EPA download)
                          or PHAST / SAFETI for detailed OCA. RMP*Comp uses pre-computed lookup tables from the EPA
                          RMP Guidance Appendix B.
                        </p>
                      </div>
                    )}

                    {/* Flammable reference */}
                    {s.type === "flammable" && s.lfl_pct && (
                      <div className="bg-muted rounded-lg p-3 space-y-1 text-xs">
                        <p className="font-bold text-muted-foreground mb-1.5">Flammable Endpoint Reference</p>
                        <p className="text-foreground">• <strong>LFL:</strong> {s.lfl_pct} vol% — worst-case endpoint is the LFL boundary for vapor cloud explosion</p>
                        <p className="text-foreground">• <strong>VCE Yield:</strong> EPA uses 10% TNT-equivalent for worst case (§68.25(b))</p>
                        <p className="text-muted-foreground mt-1.5 border-t border-border pt-1.5">
                          For the VCE overpressure distance (1 psi endpoint), use RMP*Comp "flammable" module with
                          your worst-case release quantity. Equation: d(ft) ≈ 0.28 × (E_tnt × 0.1)^(1/3) where E_tnt in BTU.
                        </p>
                      </div>
                    )}

                    {!wcrResult.aboveTq && (
                      <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex gap-2 text-xs">
                        <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                        <p className="text-yellow-300">Inventory is below TQ — worst-case release analysis not required per §68.25 unless state requirements apply.</p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Regulatory Reference */}
          <Collapsible>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors w-full mt-2">
              <ChevronDown className="w-3 h-3" /> Regulatory Reference
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { r: "40 CFR §68.115",       d: "Threshold determination — quantity held in a single process above TQ triggers RMP applicability" },
                  { r: "40 CFR §68.130 App A",  d: "List of regulated toxic substances and threshold quantities (TQs in lbs)" },
                  { r: "40 CFR §68.130 App B",  d: "List of regulated flammable substances and TQs — all 10,000 lb unless otherwise noted" },
                  { r: "40 CFR §68.10(b/d)",    d: "Program level determination — P1 criteria (no accident, no offsite receptor), P3 triggers (OSHA PSM, SIC codes)" },
                  { r: "40 CFR §68.25",         d: "Worst-case release scenario — instantaneous release, F/1.5m/s weather, passive mitigation only" },
                  { r: "40 CFR §68.28",         d: "Alternative release scenario — more likely scenario, active mitigation creditable, D/3m/s weather" },
                  { r: "OSHA 29 CFR 1910.119",  d: "PSM applicability — if PSM applies to the covered chemical in the process, Program 3 applies" },
                  { r: "NRC NUREG/CR-6545",     d: "RMP applicability for NRC-licensed facilities — chlorine, ammonia at nuclear sites require RMP if above TQ" },
                ].map(({ r, d }) => (
                  <div key={r} className="bg-muted rounded-lg p-2.5">
                    <p className="font-mono font-bold text-primary mb-0.5">{r}</p>
                    <p className="text-muted-foreground">{d}</p>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>

          <CitationExport data={citationData} />
        </CardContent>
      </Card>

      <AutoSpecAIPanel context="EPA RMP 40 CFR Part 68 threshold screening, regulated substances, worst-case release scenario, Program 1/2/3 determination, ERPG-2 toxic endpoint, VCE flammable endpoint" />
    </div>
  );
}
