import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Cpu, Thermometer, AlertTriangle, CheckCircle, Info, Droplets } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}ai-rack-density-cooling`;

const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parseStrict(s: string): { ok: boolean; value: number; reason?: string } {
  const raw = (s ?? "").trim();
  if (raw === "") return { ok: false, value: NaN, reason: "required" };
  if (!STRICT_NUM.test(raw)) return { ok: false, value: NaN, reason: `not a valid number: "${raw}"` };
  const v = Number(raw);
  if (!isFinite(v)) return { ok: false, value: NaN, reason: "not finite" };
  return { ok: true, value: v };
}

type RackType = "h100-dgx" | "h200-dgx" | "gb200-nvl72" | "mi300x" | "cpu-1u" | "cpu-2u" | "custom";

// Vendor TDPs (W per accelerator) and per-rack densities published by NVIDIA / AMD reference architectures.
// Sources: NVIDIA DGX H100/H200/GB200 NVL72 system datasheets (2024–2025); AMD Instinct MI300X platform brief.
const RACK_PROFILES: Record<RackType, { label: string; kw_per_rack: number; cooling_required: ("air" | "rdhx" | "dlc" | "immersion")[]; note: string }> = {
  "h100-dgx":      { label: "NVIDIA H100 DGX (8× H100, 6.5 kW/server, ≈5 per rack)",       kw_per_rack: 35,  cooling_required: ["rdhx", "dlc", "immersion"], note: "DGX H100 datasheet: 10.2 kW typical." },
  "h200-dgx":      { label: "NVIDIA H200 DGX (8× H200, 7.2 kW/server, ≈5 per rack)",       kw_per_rack: 40,  cooling_required: ["rdhx", "dlc", "immersion"], note: "H200 SXM TDP 700 W; rack 36–42 kW depending on packing." },
  "gb200-nvl72":   { label: "NVIDIA GB200 NVL72 (72× Blackwell in one liquid-cooled rack)", kw_per_rack: 132, cooling_required: ["dlc"],                       note: "NVL72 is DLC-only by design; 132 kW per rack (NVIDIA spec)." },
  "mi300x":        { label: "AMD MI300X platform (8× MI300X, ≈10 kW/server)",              kw_per_rack: 30,  cooling_required: ["rdhx", "dlc", "immersion"], note: "MI300X TDP 750 W; rack density similar to H100 class." },
  "cpu-1u":        { label: "CPU-only 1U enterprise (≈400 W / U, 42 servers)",             kw_per_rack: 12,  cooling_required: ["air", "rdhx", "dlc"],        note: "Modern dual-socket Xeon/EPYC at typical SPEC load." },
  "cpu-2u":        { label: "CPU-only 2U storage (≈600 W / 2U, 20 servers)",               kw_per_rack: 8,   cooling_required: ["air", "rdhx", "dlc"],        note: "Storage-heavy rack; lower power density." },
  "custom":        { label: "Custom rack density (enter kW/rack)",                          kw_per_rack: 0,   cooling_required: ["air", "rdhx", "dlc", "immersion"], note: "User-defined." },
};

type CoolingArch = "air" | "rdhx" | "dlc" | "immersion";
const COOLING: Record<CoolingArch, {
  label: string;
  maxKwPerRack: number;
  pueTarget: number;
  wue_L_per_kWh_IT: number;
  inletTempBand_C: string;
  ashraeClass: string;
  note: string;
}> = {
  air:        { label: "Air (CRAC/CRAH + hot/cold aisle containment)", maxKwPerRack: 30,  pueTarget: 1.55, wue_L_per_kWh_IT: 1.80, inletTempBand_C: "18–27 °C", ashraeClass: "A1/A2", note: "Falls apart > 25–30 kW/rack even with perfect containment." },
  rdhx:       { label: "Rear-door heat exchanger (chilled water)",      maxKwPerRack: 50,  pueTarget: 1.30, wue_L_per_kWh_IT: 1.40, inletTempBand_C: "18–27 °C", ashraeClass: "A1/A2", note: "Hybrid step — keeps facility air-cooled while raising rack density." },
  dlc:        { label: "Direct-to-chip liquid (cold plate)",            maxKwPerRack: 180, pueTarget: 1.15, wue_L_per_kWh_IT: 0.40, inletTempBand_C: "32–45 °C", ashraeClass: "W17/W27/W32 (ASHRAE liquid)", note: "ASHRAE TC 9.9 4th ed. liquid classes. Warm-water DLC enables dry coolers." },
  immersion:  { label: "Single- or two-phase immersion",                maxKwPerRack: 250, pueTarget: 1.05, wue_L_per_kWh_IT: 0.10, inletTempBand_C: "40–60 °C tank", ashraeClass: "W40+",   note: "Highest density; dielectric fluid supply chain is the constraint, not the heat physics." },
};

export default function AIRackDensityCoolingSizer() {
  const [rackType, setRackType] = useState<RackType>("gb200-nvl72");
  const [customKw, setCustomKw] = useState("60");
  const [nRacks, setNRacks] = useState("48");
  const [cooling, setCooling] = useState<CoolingArch>("dlc");
  const [climate, setClimate] = useState<"hot-humid" | "temperate" | "cold-dry">("temperate");

  const kw_per_rack = rackType === "custom" ? (parseStrict(customKw).ok ? parseStrict(customKw).value : 0) : RACK_PROFILES[rackType].kw_per_rack;
  const nR = parseStrict(nRacks);

  const errs: string[] = [];
  if (rackType === "custom") {
    const r = parseStrict(customKw);
    if (!r.ok) errs.push(`kW/rack: ${r.reason}`);
    else if (r.value <= 0 || r.value > 500) errs.push("kW/rack: must be in (0, 500]");
  }
  if (!nR.ok) errs.push(`Rack count: ${nR.reason}`);
  else if (nR.value <= 0 || nR.value > 10000 || !Number.isInteger(nR.value)) errs.push("Rack count: positive integer ≤ 10000");

  // Fail-closed compatibility check: chosen cooling must support the rack density.
  const compatibility = useMemo(() => {
    if (errs.length > 0) return null;
    const max = COOLING[cooling].maxKwPerRack;
    if (kw_per_rack > max)
      return { ok: false, msg: `Cooling architecture "${COOLING[cooling].label}" tops out at ${max} kW/rack but you are loading ${kw_per_rack} kW/rack. Upgrade cooling or split rack.` };
    if (rackType !== "custom" && !RACK_PROFILES[rackType].cooling_required.includes(cooling))
      return { ok: false, msg: `${RACK_PROFILES[rackType].label} requires one of: ${RACK_PROFILES[rackType].cooling_required.join(", ")}. ${RACK_PROFILES[rackType].note}` };
    return { ok: true, msg: "" };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rackType, customKw, cooling, kw_per_rack, errs.length]);

  const result = useMemo(() => {
    if (errs.length > 0 || !compatibility?.ok || !nR.ok) return null;
    const N = nR.value;
    const it_kw     = kw_per_rack * N;
    const it_mw     = it_kw / 1000;
    const pue       = COOLING[cooling].pueTarget * (climate === "hot-humid" ? 1.06 : climate === "cold-dry" ? 0.95 : 1.0);
    const total_kw  = it_kw * pue;
    const cool_kw   = total_kw - it_kw;
    const wue       = COOLING[cooling].wue_L_per_kWh_IT * (climate === "hot-humid" ? 1.25 : climate === "cold-dry" ? 0.55 : 1.0);
    const water_L_per_day = wue * it_kw * 24;
    const water_MGD = water_L_per_day / 1000 / 3.785 / 1e6;
    const annual_water_AF = (water_L_per_day * 365) / 1233481.84;
    // Cooling capacity for sizing: include 15% design margin per ASHRAE 90.4.
    const cool_design_kw = cool_kw * 1.15;
    const cool_design_tons = cool_design_kw / 3.517;
    return { N, it_kw, it_mw, pue, total_kw, cool_kw, cool_design_kw, cool_design_tons, wue, water_L_per_day, water_MGD, annual_water_AF };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kw_per_rack, nR.value, cooling, climate, compatibility?.ok, errs.length]);

  const tenantability = useMemo(() => {
    if (!result) return null;
    if (kw_per_rack >= 60) return { tag: `AI-TRAINING TENANTABLE — ${kw_per_rack} kW/rack supports H100/H200/GB200/MI300X-class workloads`, cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30", Icon: CheckCircle };
    if (kw_per_rack >= 30) return { tag: `AI-INFERENCE TENANTABLE — ${kw_per_rack} kW/rack supports inference and mid-density GPU`, cls: "text-primary bg-primary/10 border-primary/30", Icon: CheckCircle };
    if (kw_per_rack >= 10) return { tag: `ENTERPRISE TENANTABLE — ${kw_per_rack} kW/rack is conventional cloud/colo density`, cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30", Icon: AlertTriangle };
    return { tag: `LOW-DENSITY ONLY — ${kw_per_rack} kW/rack is legacy / archival storage profile (Gate G3 risk)`, cls: "text-red-400 bg-red-400/10 border-red-400/30", Icon: AlertTriangle };
  }, [result, kw_per_rack]);

  const fmt = (n: number, d = 1) => n.toLocaleString("en-US", { maximumFractionDigits: d });

  return (
    <>
      <SiteMeta
        title="AI Rack Density & Cooling Sizer — kW/rack → cooling load → PUE / WUE | Kojie"
        description="Map AI rack density (kW/rack) to cooling architecture (air, rear-door HX, direct liquid cooling, immersion) per ASHRAE TC 9.9 thermal envelopes. Outputs cooling capacity (tons), PUE, water-use effectiveness, and tenantability verdict for Gate G3."
        keywords="AI rack density, GPU cooling, direct liquid cooling, immersion cooling, ASHRAE TC 9.9, GB200 cooling, H100 cooling, datacenter PUE WUE"
        canonical={canonical}
      />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5" /> SITE UNDERWRITING · GATE G3 (TENANTABILITY)
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          AI Rack Density &<br /><span className="text-primary">Cooling Sizer</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          Validates whether a site can host AI training / inference workloads. Maps rack density (kW/rack) → required
          cooling architecture per ASHRAE TC 9.9 air & liquid envelopes → cooling capacity (tons), PUE, WUE
          (L/kWh<sub>IT</sub>) and annual water demand (MGD, acre-feet). Fail-closed when cooling cannot support
          chosen rack density.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Label className="text-xs">Rack profile</Label>
              <Select value={rackType} onValueChange={(v: RackType) => setRackType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(RACK_PROFILES).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {rackType === "custom" && (
              <div>
                <Label className="text-xs">Custom kW per rack</Label>
                <Input value={customKw} onChange={e => setCustomKw(e.target.value)} />
              </div>
            )}
            <div>
              <Label className="text-xs">Rack count</Label>
              <Input value={nRacks} onChange={e => setNRacks(e.target.value)} className={!nR.ok ? "border-red-500" : ""} />
            </div>
            <div>
              <Label className="text-xs">Cooling architecture</Label>
              <Select value={cooling} onValueChange={(v: CoolingArch) => setCooling(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(COOLING).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label} · ≤{v.maxKwPerRack} kW/rack · PUE {v.pueTarget}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Climate band</Label>
              <Select value={climate} onValueChange={(v: "hot-humid" | "temperate" | "cold-dry") => setClimate(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cold-dry">Cold &amp; dry (e.g. WV mountains, upstate NY)</SelectItem>
                  <SelectItem value="temperate">Temperate (e.g. Ohio, Pennsylvania, Kentucky)</SelectItem>
                  <SelectItem value="hot-humid">Hot &amp; humid (e.g. Gulf coast, southern AZ)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">Modifies PUE ±5% and WUE ±45% via cooling-tower evaporation rate.</p>
            </div>
          </div>

          {errs.length > 0 && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="inline w-4 h-4 mr-2" /> {errs.join(" · ")}
            </div>
          )}
          {compatibility && !compatibility.ok && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="inline w-4 h-4 mr-2" /> {compatibility.msg}
            </div>
          )}
        </div>

        {result && tenantability && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${tenantability.cls}`}>
              <div className="flex items-center gap-2 text-lg font-bold">
                <tenantability.Icon className="w-5 h-5" />
                {tenantability.tag}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {result.N} racks × {kw_per_rack} kW = <strong>{fmt(result.it_mw, 2)} MW IT load</strong> + <strong>{fmt(result.cool_kw, 0)} kW cooling</strong> = {fmt(result.total_kw, 0)} kW total facility (PUE {result.pue.toFixed(2)}).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-border bg-card/60 p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5"><Thermometer className="w-3.5 h-3.5" /> Cooling sizing</p>
                <Row label="Cooling load (computed)"           value={`${fmt(result.cool_kw, 0)} kW`} />
                <Row label="Design capacity (×1.15 per ASHRAE 90.4)" value={`${fmt(result.cool_design_kw, 0)} kW`} />
                <Row label="Tons of refrigeration"             value={`${fmt(result.cool_design_tons, 0)} tons`} />
                <Row label="ASHRAE envelope"                   value={COOLING[cooling].ashraeClass} />
                <Row label="Inlet temperature band"            value={COOLING[cooling].inletTempBand_C} />
              </div>
              <div className="rounded-2xl border border-border bg-card/60 p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5"><Droplets className="w-3.5 h-3.5" /> Water demand</p>
                <Row label="WUE (climate-adjusted)"            value={`${fmt(result.wue, 2)} L / kWh_IT`} />
                <Row label="Daily water"                       value={`${fmt(result.water_L_per_day / 1000, 1)} kL/day`} />
                <Row label="Peak demand"                       value={`${fmt(result.water_MGD, 3)} MGD`} />
                <Row label="Annual demand"                     value={`${fmt(result.annual_water_AF, 0)} acre-feet/yr`} />
                <p className="text-[11px] text-muted-foreground mt-3">Compare to local utility allocation and any state water-rights threshold (e.g. TCEQ 10,000 ac-ft trigger).</p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Methodology &amp; sources</p>
              <p>· <strong>ASHRAE TC 9.9</strong> <em>Thermal Guidelines for Data Processing Environments</em> (5th ed., 2021) — air classes A1–A4 set the 18–27 °C recommended inlet band; the 2021 liquid addendum defines W17/W27/W32/W40 warm-water classes used for DLC and immersion.</p>
              <p>· <strong>Rack power profiles</strong> are from vendor reference architectures: NVIDIA DGX H100/H200 system datasheets, NVIDIA GB200 NVL72 spec (132 kW DLC-only), AMD Instinct MI300X platform brief.</p>
              <p>· <strong>PUE targets</strong> are climate-adjusted (±5%) and represent realistic steady-state operating PUE, not nameplate. Air-cooled hyperscale typically delivers 1.50–1.65 in practice (Uptime Institute 2024 survey); DLC achieves 1.10–1.20 with warm-water rejection.</p>
              <p>· <strong>WUE</strong> per <em>The Green Grid WP-49</em>. Evaporative cooling towers consume the most water; dry coolers / adiabatic units consume the least. Immersion at WUE ≈ 0.1 is essentially water-free.</p>
              <p>· <strong>Fail-closed compatibility</strong>: the tool refuses to compute a result if the chosen cooling cannot physically handle the rack density. This prevents producing a non-conservative tenantability verdict.</p>
              <p>· The 15% cooling design margin follows <strong>ASHRAE 90.4-2022</strong> guidance for data center cooling load oversizing.</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold text-foreground font-mono">{value}</span>
    </div>
  );
}
