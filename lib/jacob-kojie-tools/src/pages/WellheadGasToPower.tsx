import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Flame, AlertTriangle, Info, Zap, Droplets } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}wellhead-gas-to-power`;

/* ─── Generator options ─────────────────────────────────────────────────── */
const GEN_OPTIONS = {
  ng_recip_small: { label: "NG Recip Engine — Small (CAT G3516, 1–2 MW)", heatRate: 9500, unitMw: 1.5, startupMin: 1, leadTimeMonths: 9,  capexPerKw: 700,  omPerKwh: 0.012, gasPsiMin: 15,  gasPsiMax: 120 },
  ng_recip_mid:   { label: "NG Recip Engine — Mid (CAT G3616, 4–5 MW)",   heatRate: 9800, unitMw: 4.5, startupMin: 2, leadTimeMonths: 12, capexPerKw: 720,  omPerKwh: 0.010, gasPsiMin: 20,  gasPsiMax: 150 },
  ng_recip_large: { label: "NG Recip Engine — Large (Wärtsilä 20V31, 9–11 MW)", heatRate: 8900, unitMw: 10.0, startupMin: 5, leadTimeMonths: 18, capexPerKw: 680,  omPerKwh: 0.009, gasPsiMin: 30,  gasPsiMax: 200 },
  gt_simple:      { label: "Simple Cycle Gas Turbine (GE LM6000, 40–50 MW)", heatRate: 10500, unitMw: 42.0, startupMin: 10, leadTimeMonths: 54, capexPerKw: 950, omPerKwh: 0.006, gasPsiMin: 200, gasPsiMax: 600 },
};
type GenKey = keyof typeof GEN_OPTIONS;

/* ─── Conditioning requirements ─────────────────────────────────────────── */
function conditioningNeeded(h2sPpm: number, co2Pct: number, wet: boolean, wellPsi: number, deliveryPsi: number) {
  const items: { label: string; cost: string; reason: string }[] = [];
  if (h2sPpm > 4)    items.push({ label: "Amine Sweetening Unit",   cost: "$800K–$3M",  reason: `H₂S ${h2sPpm} ppm > 4 ppm pipeline spec` });
  else if (h2sPpm > 0.5) items.push({ label: "Iron Sponge Sweetener", cost: "$50K–$200K", reason: `H₂S ${h2sPpm} ppm > 0.5 ppm — gen-set limit` });
  if (co2Pct > 2)    items.push({ label: "CO₂ Membrane Separator",  cost: "$200K–$1M",  reason: `CO₂ ${co2Pct}% degrades heating value & may cause knock` });
  if (wet)           items.push({ label: "Glycol Dehydration Unit",  cost: "$100K–$500K", reason: "Saturated gas — moisture causes corrosion & hydrates" });
  if (deliveryPsi > wellPsi + 10) items.push({ label: "Gas Compressor Package", cost: "$150K–$800K/stage", reason: `Need to boost from ${wellPsi} to ${deliveryPsi} PSIG` });
  return items;
}

/* ─── Helpers ────────────────────────────────────────────────────────────── */
const fmt   = (n: number, d = 1) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtM  = (n: number)        => `$${(n / 1_000_000).toFixed(2)}M`;
const fmtK  = (n: number)        => `$${(n / 1_000).toFixed(0)}K`;
const label  = "Wellhead Gas to Power";

export default function WellheadGasToPower() {
  /* ─── Inputs ──────────────────────────────────────────────────────────── */
  const [flowMscfd,    setFlowMscfd]    = useState(500);
  const [btuPerScf,    setBtuPerScf]    = useState(1020);
  const [wellPsi,      setWellPsi]      = useState(80);
  const [deliveryPsi,  setDeliveryPsi]  = useState(150);
  const [h2sPpm,       setH2sPpm]       = useState(2);
  const [co2Pct,       setCo2Pct]       = useState(1.5);
  const [wet,          setWet]          = useState(false);
  const [genKey,       setGenKey]       = useState<GenKey>("ng_recip_mid");
  const [gasPriceScf,  setGasPriceScf]  = useState(0.003); // $/SCF wellhead (~$3/MSCF)

  /* ─── Core math ─────────────────────────────────────────────────────────
   *  flowMscfd = thousand SCF / day
   *  1 MSCF = 1 000 SCF
   *  Energy = flowMscfd × 1 000 SCF/MSCF × btuPerScf BTU/SCF
   *         = flowMscfd × btuPerScf × 1 000 BTU/day
   *  Convert to MMBTU/day: ÷ 1 000 000
   *  → mmbtuDay = flowMscfd × btuPerScf / 1 000
   * ─────────────────────────────────────────────────────────────────────── */
  const results = useMemo(() => {
    const gen       = GEN_OPTIONS[genKey];
    const netBtu    = btuPerScf * (1 - co2Pct / 100 * 0.4); // CO2 dilution reduces BTU modestly
    const mmbtuDay  = flowMscfd * netBtu / 1_000;
    const mmbtuHr   = mmbtuDay / 24;

    // Gross MW from heat rate
    const grossMw   = (mmbtuHr * 1_000_000) / (gen.heatRate * 1_000); // MW = MMBTU/hr × 1e6 BTU/MMBTU ÷ heatRate BTU/kWh ÷ 1000 kW/MW

    // Compression power if needed (adiabatic, ~4% per pressure doubling, simplified)
    const pressureRatio = Math.max(1, deliveryPsi / Math.max(wellPsi, 1));
    const compressionPctLoad = pressureRatio > 1.1 ? Math.log2(pressureRatio) * 0.025 : 0;
    const compressionMw = grossMw * compressionPctLoad;
    const netMw      = Math.max(0, grossMw - compressionMw);

    // Unit count (N+1 for reliability)
    const unitsRequired  = Math.ceil(netMw / gen.unitMw);
    const unitsNPlus1    = unitsRequired + 1;
    const totalNameplate = unitsNPlus1 * gen.unitMw;

    // CapEx
    const capexTotal = totalNameplate * 1_000 * gen.capexPerKw; // kW × $/kW

    // Fuel cost per day at wellhead price
    const scfPerDay = flowMscfd * 1_000;
    const fuelCostDay = scfPerDay * gasPriceScf;

    // Flare offset: if gas was flared it releases ~CO2 only; if vented it's methane (25× GWP)
    // Assume flaring: CO2 emission factor = 117 lb CO2/MMBTU (same as combustion)
    // But flare efficiency is ~98%, so ~2% unburned CH4 → simplify to combustion CO2
    const co2TonneDay = mmbtuDay * 117 * 0.000453592; // lb→tonne
    // Venting equivalent (if not flared/burned) = 100% CH4, GWP 25× CO2
    // Methane density ~0.0423 lb/SCF at STP
    const ch4LbDay    = flowMscfd * 1_000 * 0.0423;
    const ventingCO2eDay = ch4LbDay * 25 * 0.000453592; // tonnes CO2e if vented

    // O&M annual
    const annualKwh   = netMw * 1_000 * 8_760;
    const annualOM    = annualKwh * gen.omPerKwh;

    // Revenue avoidance (vs flaring royalty, but also: power value vs grid ~$0.07/kWh)
    const annualPowerValue = annualKwh * 0.065; // $0.065/kWh blended

    const conditioning = conditioningNeeded(h2sPpm, co2Pct, wet, wellPsi, deliveryPsi);
    const condCapex     = conditioning.length * 400_000; // rough average

    return {
      netBtu, mmbtuDay, mmbtuHr, grossMw, compressionMw, netMw,
      unitsRequired, unitsNPlus1, totalNameplate,
      capexTotal, fuelCostDay, co2TonneDay, ventingCO2eDay,
      annualOM, annualPowerValue, condCapex,
      conditioning, gen,
    };
  }, [flowMscfd, btuPerScf, wellPsi, deliveryPsi, h2sPpm, co2Pct, wet, genKey, gasPriceScf]);

  const r = results;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Wellhead Gas to Power Calculator — Kojie.works"
        description="Convert raw wellhead gas production (MSCFD) to MW electrical output. Covers gas conditioning, compression, heat rate, unit sizing, CapEx, and flare-offset CO₂."
        canonical={canonical}
      />
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
        {/* Header */}
        <div>
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">Data Center · Stranded Gas</p>
          <h1 className="text-3xl font-display font-black text-foreground tracking-tight flex items-center gap-3">
            <Flame className="w-8 h-8 text-primary" />
            Wellhead Gas to Power Calculator
          </h1>
          <p className="text-muted-foreground mt-2 text-sm max-w-2xl">
            Convert raw wellhead gas flow (MSCFD) into deployable MW. Models gas conditioning requirements, compression, heat rate, generator unit count, CapEx, and the CO₂ difference between power generation and flaring. Built for Permian, Eagle Ford, and Abilene-area stranded gas projects.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ── Left: Inputs ── */}
          <div className="space-y-5">

            {/* Gas Supply */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
                <Flame className="w-4 h-4" /> 1 · Gas Supply
              </h2>
              <Row label="Gas Flow Rate (MSCFD)" hint="Thousand standard cubic feet per day at wellhead">
                <NumInput value={flowMscfd} min={1} max={50000} step={50} onChange={setFlowMscfd} unit="MSCFD" />
              </Row>
              <Row label="Gross Heating Value (BTU/SCF)" hint="Typical pipeline: 1,020 BTU/SCF. Rich gas: 1,100–1,200. Lean gas: 900–950.">
                <NumInput value={btuPerScf} min={700} max={1400} step={10} onChange={setBtuPerScf} unit="BTU/SCF" />
              </Row>
              <Row label="Wellhead Gas Pressure" hint="Flowing wellhead pressure in PSIG">
                <NumInput value={wellPsi} min={5} max={2000} step={5} onChange={setWellPsi} unit="PSIG" />
              </Row>
              <Row label="Generator Inlet Pressure Required" hint="Generator fuel supply pressure spec. NG recips: 15–150 PSIG. Turbines: 200–600 PSIG.">
                <NumInput value={deliveryPsi} min={10} max={800} step={5} onChange={setDeliveryPsi} unit="PSIG" />
              </Row>
              <Row label="Wellhead Gas Price" hint="$/SCF at the wellhead. Typical Permian: $0.001–$0.005/SCF. Enter 0 for flared/vented gas.">
                <NumInput value={gasPriceScf} min={0} max={0.02} step={0.0005} onChange={setGasPriceScf} unit="$/SCF" decimals={4} />
              </Row>
            </section>

            {/* Gas Composition */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
                <Droplets className="w-4 h-4" /> 2 · Gas Composition
              </h2>
              <Row label="H₂S Content" hint="Hydrogen sulfide. Gen-set limit: 0.5 ppm. Pipeline limit: 4 ppm. Above 4 ppm requires amine sweetening.">
                <NumInput value={h2sPpm} min={0} max={50000} step={0.5} onChange={setH2sPpm} unit="ppm" decimals={1} />
              </Row>
              <Row label="CO₂ Content" hint="Carbon dioxide percentage. Above 2% reduces heating value; above 10% requires CO₂ removal for most engines.">
                <NumInput value={co2Pct} min={0} max={30} step={0.1} onChange={setCo2Pct} unit="%" decimals={1} />
              </Row>
              <Row label="Gas Moisture" hint="Saturated wet gas requires glycol dehydration. Dry gas from separator typically adequate.">
                <div className="flex gap-3">
                  {[["Dry / Conditioned", false], ["Saturated / Wet", true]].map(([lbl, val]) => (
                    <button key={String(val)} onClick={() => setWet(val as boolean)}
                      className={`flex-1 text-xs rounded-lg px-3 py-2 border transition-colors ${wet === val ? "bg-primary/10 border-primary text-primary font-bold" : "border-border text-muted-foreground hover:bg-muted"}`}>
                      {lbl as string}
                    </button>
                  ))}
                </div>
              </Row>
            </section>

            {/* Generator Selection */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
                <Zap className="w-4 h-4" /> 3 · Prime Mover
              </h2>
              <div className="space-y-2">
                {(Object.entries(GEN_OPTIONS) as [GenKey, typeof GEN_OPTIONS[GenKey]][]).map(([key, g]) => (
                  <button key={key} onClick={() => setGenKey(key)}
                    className={`w-full text-left rounded-lg border px-3 py-3 transition-colors ${genKey === key ? "bg-primary/10 border-primary" : "border-border hover:bg-muted"}`}>
                    <div className={`text-xs font-bold ${genKey === key ? "text-primary" : "text-foreground"}`}>{g.label}</div>
                    <div className="text-[13px] text-muted-foreground mt-0.5 flex gap-3 font-mono flex-wrap">
                      <span>{g.heatRate.toLocaleString()} BTU/kWh</span>
                      <span>{g.unitMw} MW/unit</span>
                      <span className={g.leadTimeMonths >= 48 ? "text-red-400 font-bold" : "text-green-400"}>
                        {g.leadTimeMonths < 12 ? `${g.leadTimeMonths}mo lead` : `${(g.leadTimeMonths/12).toFixed(1)}yr lead`}
                      </span>
                      <span>${g.capexPerKw}/kW</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* ── Right: Results ── */}
          <div className="space-y-5">

            {/* Energy summary */}
            <section className="bg-card border border-primary/30 rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Gas Energy</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Net Heating Value" value={`${fmt(r.netBtu)} BTU/SCF`} />
                <Stat label="Energy Flow" value={`${fmt(r.mmbtuDay)} MMBTU/day`} />
                <Stat label="Thermal Rate" value={`${fmt(r.mmbtuHr)} MMBTU/hr`} />
                <Stat label="Fuel Cost/Day" value={r.fuelCostDay > 0 ? `$${fmt(r.fuelCostDay, 0)}/day` : "Flared / Free"} />
              </div>
            </section>

            {/* Power output */}
            <section className="bg-card border border-primary/30 rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Power Output</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Gross Electrical Output" value={`${fmt(r.grossMw)} MW`} big />
                <Stat label="Compression Parasitic" value={`${fmt(r.compressionMw, 2)} MW`} dim />
                <Stat label="Net Deliverable Power" value={`${fmt(r.netMw)} MW`} big highlight />
                <Stat label="Generator Heat Rate" value={`${r.gen.heatRate.toLocaleString()} BTU/kWh`} />
              </div>
            </section>

            {/* Unit count */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Fleet Sizing (N+1)</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Units at Load (N)"   value={`${r.unitsRequired} units`} />
                <Stat label="With Spare (N+1)"     value={`${r.unitsNPlus1} units`} />
                <Stat label="Total Nameplate"      value={`${fmt(r.totalNameplate)} MW`} />
                <Stat label="Lead Time"            value={r.gen.leadTimeMonths < 12 ? `${r.gen.leadTimeMonths} months` : `${(r.gen.leadTimeMonths/12).toFixed(1)} years`} color={r.gen.leadTimeMonths >= 48 ? "text-red-400" : "text-green-400"} />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-border/40">
                <Stat label="Total CapEx"          value={fmtM(r.capexTotal)} />
                <Stat label="Annual O&M"           value={`$${fmt(r.annualOM / 1_000, 0)}K/yr`} />
                <Stat label="Annual Power Value"   value={fmtM(r.annualPowerValue)} hint="At $0.065/kWh" />
                <Stat label="Startup Time"         value={`< ${r.gen.startupMin} min`} />
              </div>
            </section>

            {/* Emissions */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Emissions vs Flaring / Venting</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="CO₂ if Combusted"     value={`${fmt(r.co2TonneDay)} t/day`} />
                <Stat label="CO₂e if Vented (CH₄)" value={`${fmt(r.ventingCO2eDay)} t CO₂e/day`} color="text-red-400" hint="GWP 25× CH₄" />
              </div>
              <p className="text-[13px] text-muted-foreground">Combusting wellhead gas for power produces ~{fmt((1 - r.co2TonneDay / Math.max(r.ventingCO2eDay, 0.01)) * -100, 0)}% the climate impact of uncontrolled methane venting.</p>
            </section>

            {/* Gas Conditioning */}
            {r.conditioning.length > 0 && (
              <section className="bg-orange-500/5 border border-orange-500/30 rounded-xl p-5 space-y-3">
                <h2 className="text-xs font-mono font-bold text-orange-400 uppercase tracking-widest flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" /> Conditioning Required
                </h2>
                <div className="space-y-2">
                  {r.conditioning.map((c, i) => (
                    <div key={i} className="rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-2">
                      <div className="text-xs font-bold text-orange-300">{c.label} <span className="font-normal text-orange-400/80">{c.cost}</span></div>
                      <div className="text-[13px] text-muted-foreground mt-0.5">{c.reason}</div>
                    </div>
                  ))}
                  <div className="text-xs text-muted-foreground pt-1">Estimated conditioning CapEx: <span className="text-foreground font-mono">{fmtK(r.condCapex)}–{fmtM(r.condCapex * 3)}</span></div>
                </div>
              </section>
            )}

            {r.conditioning.length === 0 && (
              <section className="bg-green-500/5 border border-green-500/30 rounded-xl p-5">
                <p className="text-xs text-green-400 font-mono font-bold flex items-center gap-2">
                  <Info className="w-4 h-4" /> Gas composition is within spec — no major conditioning required for NG reciprocating engines.
                </p>
              </section>
            )}

            <SaveToProject tool="wellhead-gas-to-power" toolLabel={label} inputs={{ flowMscfd, btuPerScf, wellPsi, deliveryPsi, h2sPpm, co2Pct, wet, genType: genKey }} outputs={{ netMw: r.netMw, unitCount: r.unitsNPlus1, capex: r.capexTotal, annualPowerValue: r.annualPowerValue }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Sub-components ──────────────────────────────────────────────────────── */
function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">{label}</label>
      {hint && <p className="text-[13px] text-muted-foreground/70 mb-1.5">{hint}</p>}
      {children}
    </div>
  );
}

function NumInput({ value, min, max, step, onChange, unit, decimals = 0 }: {
  value: number; min: number; max: number; step: number;
  onChange: (n: number) => void; unit?: string; decimals?: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <input type="number" min={min} max={max} step={step}
        value={decimals > 0 ? value : Math.round(value)}
        onChange={e => onChange(parseFloat(e.target.value) || 0)}
        className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary" />
      {unit && <span className="text-xs text-muted-foreground font-mono w-20 shrink-0">{unit}</span>}
    </div>
  );
}

function Stat({ label, value, big, dim, highlight, hint, color }: {
  label: string; value: string; big?: boolean; dim?: boolean; highlight?: boolean; hint?: string; color?: string;
}) {
  return (
    <div className={`rounded-lg px-3 py-2.5 ${highlight ? "bg-primary/10 border border-primary/30" : "bg-muted/30 border border-border/40"}`}>
      <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}{hint && <span className="ml-1 normal-case not-italic opacity-60">{hint}</span>}</div>
      <div className={`font-mono font-bold mt-0.5 ${big ? "text-lg" : "text-sm"} ${highlight ? "text-primary" : dim ? "text-muted-foreground" : color ?? "text-foreground"}`}>{value}</div>
    </div>
  );
}
