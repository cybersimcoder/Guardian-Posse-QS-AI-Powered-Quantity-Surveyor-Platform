/**
 * 10 CFR 20.1201 — Occupational Radiation Dose / ALARA Calculator
 *
 * Calculates individual worker dose for decommissioning operations and compares
 * against NRC annual occupational dose limits and ALARA investigation levels.
 *
 * Regulatory basis:
 * - 10 CFR 20.1201 — Occupational dose limits for adults
 * - 10 CFR 20.1207 — Occupational dose limits for minors
 * - 10 CFR 20.1301 — Dose limits for individual members of the public
 * - 10 CFR 20.2102 — Records of individual monitoring results (dosimetry)
 * - NUREG-0713 — Occupational Radiation Exposure at Commercial NPPs
 * - RG 8.8, 8.10, 8.13 — ALARA guidance for nuclear power plants
 *
 * TEDE (Total Effective Dose Equivalent) = DDE + CEDE (or CDE for 50-year committed)
 * LDE (Lens of Eye Dose Equivalent)
 * SDE (Shallow Dose Equivalent — extremity/skin)
 */

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { PlusCircle, Trash2, ChevronDown, AlertTriangle, CheckCircle2, Info, Radiation } from "lucide-react";

// ────────────────────────────────────────────────────────────────────────────
// 10 CFR 20.1201 Annual Occupational Dose Limits (rem)
// ────────────────────────────────────────────────────────────────────────────
const LIMITS = {
  tede:    5,    // rem — Total Effective Dose Equivalent (DDE + CEDE)
  lde:     15,   // rem — Lens of the Eye Dose Equivalent
  sde:     50,   // rem — Shallow Dose Equivalent (skin, extremities)
  // ALARA investigation levels (NRC Regulatory Guide 8.10)
  alara_I:   0.5,   // rem/yr TEDE — ALARA Level I (administrative)
  alara_II:  1.5,   // rem/yr TEDE — ALARA Level II (full investigation required)
  // Minor (10 CFR 20.1207) — 10% of adult limits
  minor_tede: 0.5,
  minor_lde:  1.5,
  minor_sde:  5.0,
  // Public (10 CFR 20.1301)
  public_tede: 0.1,
};

// Dose conversion factors
const UNITS: { label: string; toRem: number }[] = [
  { label: "rem",    toRem: 1 },
  { label: "mrem",   toRem: 0.001 },
  { label: "Sv",     toRem: 100 },
  { label: "mSv",    toRem: 0.1 },
  { label: "μSv",    toRem: 0.0001 },
];

// Common task types in decommissioning operations
const TASK_TYPES = [
  "Reactor vessel segmentation",
  "Spent fuel pool decontamination",
  "Primary system drain and flush",
  "Reactor internals removal",
  "Steam generator removal",
  "RW piping removal",
  "Turbine/generator decommissioning",
  "LLRW packaging and manifesting",
  "Soil excavation (radiologically impacted)",
  "MARSSIM final status survey",
  "System decontamination (manual)",
  "System decontamination (chemical)",
  "Contaminated equipment disassembly",
  "Concrete demolition (contaminated)",
  "Groundwater monitoring well sampling",
  "Ventilation system decommissioning",
  "Instrument and control removal",
  "Other / custom task",
];

interface DoseRecord {
  id: number;
  task: string;
  tede: string; tedeUnit: string;
  lde: string;  ldeUnit: string;
  sde: string;  sdeUnit: string;
  date: string;
  description: string;
}

let nextId = 10;

const defaultRecord = (): DoseRecord => ({
  id: nextId++,
  task: "MARSSIM final status survey",
  tede: "5", tedeUnit: "mrem",
  lde: "2",  ldeUnit: "mrem",
  sde: "4",  sdeUnit: "mrem",
  date: new Date().toISOString().split("T")[0],
  description: "",
});

export default function OccupationalDose() {
  const [records, setRecords] = useState<DoseRecord[]>([defaultRecord()]);
  const [workerName, setWorkerName]   = useState("");
  const [workerId,   setWorkerId]     = useState("");
  const [workerType, setWorkerType]   = useState<"adult" | "minor">("adult");
  const [priorTede,  setPriorTede]    = useState("0");   // dose from other employers/sources
  const [priorUnit,  setPriorUnit]    = useState("mrem");
  const [refPeriod,  setRefPeriod]    = useState("2026");
  const [formulaOpen, setFormulaOpen] = useState(false);

  const addRecord = () => setRecords(prev => [...prev, defaultRecord()]);
  const removeRecord = (id: number) => setRecords(prev => prev.filter(r => r.id !== id));
  const updateRecord = (id: number, field: keyof DoseRecord, value: string) =>
    setRecords(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));

  const toRem = (val: string, unit: string) =>
    (parseFloat(val) || 0) * (UNITS.find(u => u.label === unit)?.toRem ?? 1);

  const totals = useMemo(() => {
    const tede = records.reduce((s, r) => s + toRem(r.tede, r.tedeUnit), 0);
    const lde  = records.reduce((s, r) => s + toRem(r.lde,  r.ldeUnit),  0);
    const sde  = records.reduce((s, r) => s + toRem(r.sde,  r.sdeUnit),  0);
    const prior = toRem(priorTede, priorUnit);
    const totalTede = tede + prior;
    const lim = workerType === "minor" ? LIMITS.minor_tede : LIMITS.tede;
    const limLde = workerType === "minor" ? LIMITS.minor_lde : LIMITS.lde;
    const limSde = workerType === "minor" ? LIMITS.minor_sde : LIMITS.sde;
    return { tede, lde, sde, prior, totalTede, lim, limLde, limSde };
  }, [records, priorTede, priorUnit, workerType]);

  const tedePct  = totals.lim > 0 ? (totals.totalTede / totals.lim) * 100 : 0;
  const ldePct   = totals.limLde > 0 ? (totals.lde / totals.limLde) * 100 : 0;
  const sdePct   = totals.limSde > 0 ? (totals.sde / totals.limSde) * 100 : 0;

  const getStatus = (pct: number) => {
    if (pct >= 100) return { label: "EXCEEDS LIMIT", color: "red" };
    if (pct >= 30)  return { label: "ALARA Level II (≥30% limit)", color: "orange" };
    if (pct >= 10)  return { label: "ALARA Level I (≥10% limit)", color: "yellow" };
    return { label: "Within ALARA targets", color: "green" };
  };
  const tedeStatus = getStatus(tedePct);

  const statusColors: Record<string, string> = {
    red:    "text-red-300 border-red-700/60 bg-red-950/30",
    orange: "text-orange-300 border-orange-700/60 bg-orange-950/30",
    yellow: "text-yellow-300 border-yellow-700/60 bg-yellow-950/30",
    green:  "text-green-300 border-green-700/40 bg-green-950/20",
  };

  const fmt = (rem: number) =>
    rem < 0.01 ? `${(rem * 1000).toFixed(1)} mrem` : `${rem.toFixed(3)} rem`;

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="flex items-center gap-3 mb-1">
        <Radiation className="h-6 w-6 text-orange-400" />
        <div>
          <h1 className="text-2xl font-bold text-white">Occupational Dose / ALARA Calculator</h1>
          <p className="text-slate-400 text-sm">10 CFR 20.1201 annual limits · ALARA investigation levels · TEDE, LDE, SDE tracking for decommissioning workers</p>
        </div>
      </div>

      {/* Worker identification */}
      <Card className="bg-slate-900/60 border-slate-700">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-white">Worker Identification</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div><Label className="text-slate-400 text-xs">Worker Name</Label><Input value={workerName} onChange={e => setWorkerName(e.target.value)} placeholder="Last, First" className="bg-slate-800 border-slate-600 mt-1" /></div>
            <div><Label className="text-slate-400 text-xs">Badge / Employee ID</Label><Input value={workerId} onChange={e => setWorkerId(e.target.value)} placeholder="TLD-00001" className="bg-slate-800 border-slate-600 mt-1 font-mono" /></div>
            <div>
              <Label className="text-slate-400 text-xs">Worker Classification</Label>
              <Select value={workerType} onValueChange={v => setWorkerType(v as "adult" | "minor")}>
                <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="adult">Adult Worker (≥18 years)</SelectItem>
                  <SelectItem value="minor">Minor (under 18 — 10 CFR 20.1207)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label className="text-slate-400 text-xs">Monitoring Period (Year)</Label><Input value={refPeriod} onChange={e => setRefPeriod(e.target.value)} placeholder="2026" className="bg-slate-800 border-slate-600 mt-1" /></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-4">
            <div>
              <Label className="text-slate-400 text-xs">Prior TEDE (other employers this year) — 10 CFR 20.2104</Label>
              <div className="flex gap-2 mt-1">
                <Input value={priorTede} onChange={e => setPriorTede(e.target.value)} placeholder="0" className="bg-slate-800 border-slate-600 flex-1" type="number" min="0" />
                <Select value={priorUnit} onValueChange={setPriorUnit}>
                  <SelectTrigger className="bg-slate-800 border-slate-600 w-24"><SelectValue /></SelectTrigger>
                  <SelectContent>{UNITS.map(u => <SelectItem key={u.label} value={u.label}>{u.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Dose records */}
      <Card className="bg-slate-900/60 border-slate-700">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold text-white">Task Dose Records (accumulated this monitoring period)</CardTitle>
            <Button size="sm" variant="outline" onClick={addRecord} className="text-xs gap-1.5 border-slate-600">
              <PlusCircle className="h-3.5 w-3.5" />Add Task
            </Button>
          </div>
          <p className="text-xs text-slate-500">Enter dose received for each decommissioning task. TEDE = DDE + CEDE (whole body effective dose). LDE = lens of eye dose. SDE = shallow dose (skin/extremity). Source: TLD/OSL dosimetry records.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {records.map(rec => (
            <div key={rec.id} className="border border-slate-700 rounded-lg p-3 space-y-3 bg-slate-800/40">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <Label className="text-slate-400 text-xs">Task Type</Label>
                  <Select value={rec.task} onValueChange={v => updateRecord(rec.id, "task", v)}>
                    <SelectTrigger className="bg-slate-800 border-slate-600 mt-1 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{TASK_TYPES.map(t => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="flex gap-3 items-end">
                  <div className="flex-1">
                    <Label className="text-slate-400 text-xs">Date</Label>
                    <Input type="date" value={rec.date} onChange={e => updateRecord(rec.id, "date", e.target.value)} className="bg-slate-800 border-slate-600 mt-1 text-xs" />
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => removeRecord(rec.id)} className="h-9 w-9 p-0 text-slate-500 hover:text-red-400 mb-0.5">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { key: "tede", unitKey: "tedeUnit", label: "TEDE (whole body)" },
                  { key: "lde",  unitKey: "ldeUnit",  label: "LDE (lens of eye)" },
                  { key: "sde",  unitKey: "sdeUnit",  label: "SDE (skin/extremity)" },
                ].map(f => (
                  <div key={f.key}>
                    <Label className="text-slate-400 text-xs">{f.label}</Label>
                    <div className="flex gap-1 mt-1">
                      <Input
                        value={(rec as any)[f.key]}
                        onChange={e => updateRecord(rec.id, f.key as keyof DoseRecord, e.target.value)}
                        type="number" min="0" step="0.01"
                        className="bg-slate-800 border-slate-600 text-xs h-8 flex-1"
                      />
                      <Select value={(rec as any)[f.unitKey]} onValueChange={v => updateRecord(rec.id, f.unitKey as keyof DoseRecord, v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 w-16 text-xs h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>{UNITS.map(u => <SelectItem key={u.label} value={u.label} className="text-xs">{u.label}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Summary */}
      <Card className="bg-slate-900/60 border-slate-700">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-white">Annual Dose Summary — 10 CFR 20.1201 ({refPeriod})</CardTitle>
          {workerName && <p className="text-slate-400 text-xs">Worker: {workerName}{workerId ? ` · Badge: ${workerId}` : ""}</p>}
        </CardHeader>
        <CardContent className="space-y-4">
          {/* TEDE — primary metric */}
          <div className={`rounded-lg p-4 border ${statusColors[tedeStatus.color]}`}>
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="text-xs uppercase font-semibold opacity-70">TEDE — Total Effective Dose Equivalent</p>
                <p className="text-2xl font-bold font-mono">{fmt(totals.totalTede)}</p>
                <p className="text-xs opacity-80">{tedePct.toFixed(1)}% of {workerType === "minor" ? "10 CFR 20.1207" : "10 CFR 20.1201"} limit ({totals.lim} rem/yr)</p>
              </div>
              <div className="text-right">
                <Badge className={`${statusColors[tedeStatus.color]} border text-xs`}>{tedeStatus.label}</Badge>
                {totals.prior > 0 && (
                  <p className="text-xs opacity-70 mt-1">Includes {fmt(totals.prior)} prior employer dose</p>
                )}
              </div>
            </div>
            {/* Progress bar */}
            <div className="w-full bg-slate-900/40 rounded-full h-2 overflow-hidden">
              <div
                className={`h-2 rounded-full transition-all ${tedeStatus.color === "red" ? "bg-red-500" : tedeStatus.color === "orange" ? "bg-orange-500" : tedeStatus.color === "yellow" ? "bg-yellow-500" : "bg-green-500"}`}
                style={{ width: `${Math.min(tedePct, 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] opacity-50 mt-0.5">
              <span>0</span>
              <span>ALARA I ({(LIMITS.alara_I / totals.lim * 100).toFixed(0)}%)</span>
              <span>ALARA II ({(LIMITS.alara_II / totals.lim * 100).toFixed(0)}%)</span>
              <span>Limit ({totals.lim} rem)</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {[
              { label: "LDE — Lens of Eye",      val: totals.lde,  lim: totals.limLde, pct: ldePct,  reg: "20.1201(a)(2)" },
              { label: "SDE — Shallow / Extremity", val: totals.sde, lim: totals.limSde, pct: sdePct, reg: "20.1201(a)(3)" },
            ].map(m => {
              const st = getStatus(m.pct);
              return (
                <div key={m.label} className={`rounded-lg p-3 border ${statusColors[st.color]}`}>
                  <p className="text-xs opacity-70">{m.label}</p>
                  <p className="text-xl font-bold font-mono">{fmt(m.val)}</p>
                  <p className="text-xs opacity-80">{m.pct.toFixed(1)}% of {m.lim} rem limit · 10 CFR {m.reg}</p>
                </div>
              );
            })}
          </div>

          {/* ALARA investigation levels */}
          <div className="p-3 bg-blue-950/20 border border-blue-700/30 rounded text-xs text-blue-300 space-y-1">
            <p className="font-semibold text-blue-200">ALARA Investigation Levels (NRC RG 8.8/8.10)</p>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <p>Level I (administrative action): {LIMITS.alara_I * 1000} mrem/yr TEDE — {(LIMITS.alara_I / totals.lim * 100).toFixed(0)}% of limit</p>
              <p>Level II (formal investigation): {LIMITS.alara_II * 1000} mrem/yr TEDE — {(LIMITS.alara_II / totals.lim * 100).toFixed(0)}% of limit</p>
            </div>
            <p className="opacity-70 text-[10px]">Licensees are required by 10 CFR 20.1101 to use procedures reasonably designed to achieve doses that are ALARA. ALARA Level II exceedance requires formal investigation and documentation per site ALARA program.</p>
          </div>
        </CardContent>
      </Card>

      {/* Regulatory reference */}
      <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors py-2">
          <ChevronDown className={`h-4 w-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          REGULATORY REFERENCE — 10 CFR PART 20 / NRC GUIDANCE
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="bg-slate-900/60 border border-slate-700 rounded-lg p-4 space-y-3 text-xs font-mono text-slate-400 mt-2">
            <div><p className="text-slate-200 mb-1">10 CFR 20.1201 — Annual Occupational Limits (Adult)</p><p>TEDE: 5 rem (50 mSv). Lens of Eye: 15 rem (150 mSv). Skin/Extremity SDE: 50 rem (500 mSv).</p></div>
            <div><p className="text-slate-200 mb-1">TEDE Calculation — 10 CFR 20.1003 Definition</p><p>TEDE = DDE (Deep Dose Equivalent, whole body external) + CEDE (Committed Effective Dose Equivalent, 50-yr internal). For decommissioning: external dose typically dominates; internal via bioassay program.</p></div>
            <div><p className="text-slate-200 mb-1">10 CFR 20.1207 — Minors (&lt;18 years)</p><p>Limits = 10% of adult limits: TEDE 0.5 rem, LDE 1.5 rem, SDE 5 rem per year.</p></div>
            <div><p className="text-slate-200 mb-1">10 CFR 20.2102 — Records Required</p><p>Individual monitoring results (TLD/OSL/pocket dosimeters) must be recorded and retained per 10 CFR 20.2106. Results &gt;25 mrem TEDE must be recorded for occupational workers.</p></div>
            <div><p className="text-slate-200 mb-1">10 CFR 20.2104 — Prior Occupational Dose</p><p>Licensee must request prior dose records from prior employer within 30 days. Prior year dose is additive to current year dose for limit calculation.</p></div>
            <div><p className="text-slate-200 mb-1">Standards Referenced</p><p>10 CFR Part 20 · NUREG-0713 (annual occupational dose at NPPs) · NRC RG 8.8 (ALARA) · NRC RG 8.10 (worker exposure records) · ICRP Publication 103 (dose coefficients)</p></div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <div className="p-3 bg-amber-900/20 border border-amber-700/30 rounded text-xs text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5 inline mr-1" />
        This tool supports ALARA program planning and documentation. It does not replace NRC-licensed dosimetry services (TLD/OSL processing labs). Internal dose commitments from inhaled or ingested radionuclides require separate bioassay monitoring and Committed Effective Dose Equivalent (CEDE) calculation per 10 CFR 20.1202.
      </div>
    </div>
  );
}
