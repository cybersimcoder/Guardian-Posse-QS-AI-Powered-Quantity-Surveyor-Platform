import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Server, Zap, DollarSign, Cpu } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}containerized-dc-power-balance`;

/* ─── GPU rack presets ───────────────────────────────────────────────────── */
const GPU_RACKS = {
  h100_sxm5:   { label: "NVIDIA H100 SXM5 (8-GPU rack)",  kw: 10.2,  gpusPerRack: 8,  tflops: 3.958, rentPerHrPerGpu: 3.50, desc: "Standard 10kW DLC rack. HGX H100. Most common in 2024–2025." },
  h100_nvl:    { label: "NVIDIA H100 NVL (4-GPU half rack)",kw: 5.6,  gpusPerRack: 4,  tflops: 1.979, rentPerHrPerGpu: 3.20, desc: "PCIe variant. Lower power. Often in air-cooled racks." },
  h200_sxm5:   { label: "NVIDIA H200 SXM5 (8-GPU rack)",  kw: 10.8,  gpusPerRack: 8,  tflops: 3.958, rentPerHrPerGpu: 4.50, desc: "HBM3e memory upgrade. 2× memory bandwidth over H100." },
  gb200_nvl72: { label: "NVIDIA GB200 NVL72 (72-GPU rack)",kw: 120.0, gpusPerRack: 72, tflops: 71.856, rentPerHrPerGpu: 6.00, desc: "GB200 Grace Blackwell. 120 kW/rack liquid-cooled. 2025 delivery." },
  mi300x:      { label: "AMD Instinct MI300X (8-GPU rack)", kw: 9.6,  gpusPerRack: 8,  tflops: 5.227, rentPerHrPerGpu: 3.00, desc: "192 GB HBM3 memory. Strong for LLM inference. Lower rental rate." },
  gaudi3:      { label: "Intel Gaudi 3 (8-GPU rack)",       kw: 7.5,  gpusPerRack: 8,  tflops: 2.483, rentPerHrPerGpu: 2.00, desc: "Lower CAPEX. Better $/TFLOP for training workloads. Less common." },
};
type RackKey = keyof typeof GPU_RACKS;

const fmt  = (n: number, d = 1) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtM = (n: number)        => n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : `$${(n / 1_000).toFixed(0)}K`;

export default function ContainerizedDCPowerBalance() {
  /* ─── Inputs ──────────────────────────────────────────────────────────── */
  const [genMw,        setGenMw]        = useState(15);
  const [deratePct,    setDeratePct]    = useState(5);     // altitude/temp derate %
  const [reservePct,   setReservePct]   = useState(15);    // spinning reserve %
  const [pue,          setPue]          = useState(1.20);
  const [rackKey,      setRackKey]      = useState<RackKey>("h100_sxm5");
  const [utilPct,      setUtilPct]      = useState(80);    // GPU utilization %
  const [gasCostMmbtu, setGasCostMmbtu] = useState(3.50);  // $/MMBTU fuel cost
  const [heatRate,     setHeatRate]     = useState(9800);  // BTU/kWh for the gen-set

  const r = useMemo(() => {
    const rack = GPU_RACKS[rackKey];

    // Power chain: generator → derate → spinning reserve → PUE overhead
    const netGenMw     = genMw * (1 - deratePct / 100);
    const itLoadMw     = netGenMw * (1 - reservePct / 100) / pue;
    const rackCount    = Math.floor((itLoadMw * 1_000) / rack.kw); // kW / kW per rack
    const gpuCount     = rackCount * rack.gpusPerRack;
    const tflopsTotal  = gpuCount * (rack.tflops / rack.gpusPerRack); // TFLOPS per GPU
    const actualItMw   = (rackCount * rack.kw) / 1_000;
    const totalMwDrawn = actualItMw * pue;
    const reserveMw    = netGenMw - totalMwDrawn;

    // Fuel cost: $/MWh = heatRate BTU/kWh × $/MMBTU / 1000 kWh/MWh × 1000 BTU/MMBTU... 
    // $/kWh = heatRate (BTU/kWh) × gasCostMmbtu ($/MMBTU) / 1_000_000 BTU/MMBTU
    const fuelCostPerKwh  = (heatRate * gasCostMmbtu) / 1_000_000;
    const fuelCostPerMwh  = fuelCostPerKwh * 1_000;

    // Annual costs & revenue
    const annualKwh        = totalMwDrawn * 1_000 * 8_760;
    const annualFuelCost   = annualKwh * fuelCostPerKwh;
    const annualRentRev    = gpuCount * rack.rentPerHrPerGpu * (utilPct / 100) * 8_760;
    const annualNetRevenue = annualRentRev - annualFuelCost;
    const revenuePerMw     = annualRentRev / Math.max(actualItMw, 0.001);

    // Payback: rough CapEx at $700/kW NG recip + $15K/kW GPU infra
    const genCapex    = genMw * 1_000 * 700;
    const rackCapex   = rackCount * rack.kw * 15_000; // $15/W for containerized GPU
    const totalCapex  = genCapex + rackCapex;
    const paybackYrs  = annualNetRevenue > 0 ? totalCapex / annualNetRevenue : Infinity;

    // Monthly
    const monthlyFuel = annualFuelCost / 12;
    const monthlyRev  = annualRentRev / 12;

    return {
      netGenMw, itLoadMw, rackCount, gpuCount, tflopsTotal, actualItMw, totalMwDrawn, reserveMw,
      fuelCostPerMwh, annualFuelCost, annualRentRev, annualNetRevenue, revenuePerMw,
      genCapex, rackCapex, totalCapex, paybackYrs, monthlyFuel, monthlyRev, rack,
    };
  }, [genMw, deratePct, reservePct, pue, rackKey, utilPct, gasCostMmbtu, heatRate]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Containerized DC Power Balance — Kojie.works"
        description="Match available on-site gas generation (MW) to containerized GPU rack count, compute capacity, revenue potential, and power cost for stranded gas AI data center projects."
        canonical={canonical}
      />
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
        {/* Header */}
        <div>
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">Data Center · Stranded Gas</p>
          <h1 className="text-3xl font-display font-black text-foreground tracking-tight flex items-center gap-3">
            <Server className="w-8 h-8 text-primary" />
            Containerized DC Power Balance
          </h1>
          <p className="text-muted-foreground mt-2 text-sm max-w-2xl">
            Enter your available on-site generation capacity and GPU rack type to find the maximum deployable compute, GPU count, TFLOPS, rental revenue potential, and payback period. Links directly to the Wellhead Gas to Power and On-Site Generation calculators.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ── Left: Inputs ── */}
          <div className="space-y-5">

            {/* Power supply */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
                <Zap className="w-4 h-4" /> 1 · Available Power Supply
              </h2>
              <Row label="Generator Output (MW)" hint="Total nameplate from on-site gas generation. Use the Wellhead Gas to Power or On-Site Generation calc.">
                <NumInput value={genMw} min={0.5} max={2000} step={0.5} onChange={setGenMw} unit="MW" />
              </Row>
              <Row label="Altitude / Temperature Derate" hint="Reduce nameplate by 1% per 1,000 ft elevation + 0.5% per °C above 15°C ambient. Abilene TX summer: ~5–8%.">
                <NumInput value={deratePct} min={0} max={25} step={0.5} onChange={setDeratePct} unit="%" />
              </Row>
              <Row label="Spinning Reserve Margin" hint="Capacity held back for frequency regulation and N+1 redundancy. Recommend 10–20%.">
                <NumInput value={reservePct} min={5} max={40} step={1} onChange={setReservePct} unit="%" />
              </Row>
              <Row label="Power Usage Effectiveness (PUE)" hint="Total facility power / IT load. Best-in-class liquid-cooled: 1.08. Typical containerized: 1.15–1.25.">
                <NumInput value={pue} min={1.05} max={2.5} step={0.01} onChange={setPue} unit="PUE" decimals={2} />
              </Row>
              <Row label="Generator Fuel Cost" hint="Wellhead or delivered natural gas cost. Permian Basin associated gas often $1–4/MMBTU.">
                <NumInput value={gasCostMmbtu} min={0} max={20} step={0.25} onChange={setGasCostMmbtu} unit="$/MMBTU" decimals={2} />
              </Row>
              <Row label="Generator Heat Rate" hint="BTU per kWh. NG recip: 9,200–10,200. Simple cycle turbine: 10,000–11,500. Combined cycle: 6,200–7,000.">
                <NumInput value={heatRate} min={5000} max={15000} step={100} onChange={setHeatRate} unit="BTU/kWh" />
              </Row>
            </section>

            {/* GPU rack selection */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
                <Cpu className="w-4 h-4" /> 2 · GPU Rack Type
              </h2>
              <div className="space-y-2">
                {(Object.entries(GPU_RACKS) as [RackKey, typeof GPU_RACKS[RackKey]][]).map(([key, g]) => (
                  <button key={key} onClick={() => setRackKey(key)}
                    className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors ${rackKey === key ? "bg-primary/10 border-primary" : "border-border hover:bg-muted"}`}>
                    <div className={`text-xs font-bold ${rackKey === key ? "text-primary" : "text-foreground"}`}>{g.label}</div>
                    <div className="text-[13px] text-muted-foreground mt-0.5 flex gap-3 font-mono flex-wrap">
                      <span>{g.kw} kW/rack</span>
                      <span>{g.gpusPerRack} GPUs/rack</span>
                      <span>${g.rentPerHrPerGpu}/hr/GPU</span>
                    </div>
                    <div className="text-[13px] text-muted-foreground/70 mt-0.5">{g.desc}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* GPU utilization */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">3 · Utilization</h2>
              <Row label="GPU Utilization / Occupancy" hint="% of time GPUs are rented and generating revenue. Cloud providers target 75–95%.">
                <NumInput value={utilPct} min={1} max={100} step={1} onChange={setUtilPct} unit="%" />
              </Row>
            </section>
          </div>

          {/* ── Right: Results ── */}
          <div className="space-y-5">

            {/* Power chain */}
            <section className="bg-card border border-primary/30 rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Power Chain</h2>
              <div className="space-y-1.5">
                <PowerRow label="Generator nameplate"    value={`${fmt(genMw)} MW`} />
                <PowerRow label={`− Derate (${deratePct}%)`}       value={`${fmt(genMw - r.netGenMw, 2)} MW`} sub />
                <PowerRow label="= Net generation"       value={`${fmt(r.netGenMw)} MW`} />
                <PowerRow label={`− Spinning reserve (${reservePct}%)`}  value={`${fmt(r.netGenMw * reservePct / 100, 2)} MW`} sub />
                <PowerRow label="= Available for facility" value={`${fmt(r.netGenMw * (1 - reservePct / 100))} MW`} />
                <PowerRow label={`÷ PUE (${pue})`}       value="" />
                <PowerRow label="= Deployable IT load"   value={`${fmt(r.itLoadMw, 2)} MW`} highlight />
              </div>
            </section>

            {/* Compute */}
            <section className="bg-card border border-primary/30 rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Deployable Compute</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="GPU Racks" value={`${r.rackCount.toLocaleString()}`} big highlight />
                <Stat label="Total GPUs" value={r.gpuCount.toLocaleString()} big />
                <Stat label="AI Compute" value={`${fmt(r.tflopsTotal, 0)} TFLOPS`} hint="BF16" />
                <Stat label="IT Power Draw" value={`${fmt(r.actualItMw, 2)} MW`} />
                <Stat label="Total Facility Load" value={`${fmt(r.totalMwDrawn, 2)} MW`} />
                <Stat label="Reserve Headroom" value={`${fmt(r.reserveMw, 2)} MW`} />
              </div>
            </section>

            {/* Economics */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
                <DollarSign className="w-4 h-4" /> Economics
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Fuel Cost" value={`$${fmt(r.fuelCostPerMwh, 2)}/MWh`} />
                <Stat label="Monthly Fuel" value={fmtM(r.monthlyFuel)} />
                <Stat label="Monthly GPU Revenue" value={fmtM(r.monthlyRev)} hint={`${utilPct}% util`} />
                <Stat label="Annual Net Revenue" value={fmtM(r.annualNetRevenue)} highlight />
                <Stat label="Revenue per IT MW" value={fmtM(r.revenuePerMw)} hint="/yr" />
                <Stat label="Revenue per GPU/day" value={`$${fmt(r.rack.rentPerHrPerGpu * 24 * (utilPct / 100), 2)}`} />
              </div>
            </section>

            {/* CapEx / Payback */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">CapEx & Payback</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Generation CapEx" value={fmtM(r.genCapex)} hint="~$700/kW NG recip" />
                <Stat label="GPU Infra CapEx" value={fmtM(r.rackCapex)} hint="~$15/W containerized" />
                <Stat label="Total CapEx" value={fmtM(r.totalCapex)} big />
                <Stat label="Simple Payback" value={isFinite(r.paybackYrs) ? `${fmt(r.paybackYrs, 1)} years` : "N/A"} color={r.paybackYrs < 4 ? "text-green-400" : r.paybackYrs < 7 ? "text-yellow-400" : "text-red-400"} />
              </div>
              <p className="text-[13px] text-muted-foreground pt-1 border-t border-border/40">
                CapEx excludes land, civil works, and networking. GPU rack cost assumes containerized modular deployment.
                Revenue based on {r.rack.label} at ${r.rack.rentPerHrPerGpu}/GPU/hr spot pricing.
              </p>
            </section>

            <SaveToProject tool="containerized-dc-power-balance" toolLabel="Containerized DC Power Balance" inputs={{ genMw, deratePct, reservePct, pue, rackType: rackKey, utilPct, gasCostMmbtu }} outputs={{ rackCount: r.rackCount, gpuCount: r.gpuCount, annualNetRevenue: r.annualNetRevenue, paybackYrs: r.paybackYrs }} />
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

function PowerRow({ label, value, sub, highlight }: { label: string; value: string; sub?: boolean; highlight?: boolean }) {
  return (
    <div className={`flex items-center justify-between py-1 ${sub ? "pl-4 opacity-70" : ""} ${highlight ? "border-t border-primary/30 pt-2 mt-1" : ""}`}>
      <span className={`text-xs font-mono ${highlight ? "text-primary font-bold" : sub ? "text-muted-foreground" : "text-foreground"}`}>{label}</span>
      <span className={`text-xs font-mono font-bold ${highlight ? "text-primary" : "text-foreground"}`}>{value}</span>
    </div>
  );
}

function Stat({ label, value, big, highlight, hint, color }: {
  label: string; value: string; big?: boolean; highlight?: boolean; hint?: string; color?: string;
}) {
  return (
    <div className={`rounded-lg px-3 py-2.5 ${highlight ? "bg-primary/10 border border-primary/30" : "bg-muted/30 border border-border/40"}`}>
      <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}{hint && <span className="ml-1 normal-case opacity-60">{hint}</span>}</div>
      <div className={`font-mono font-bold mt-0.5 ${big ? "text-lg" : "text-sm"} ${highlight ? "text-primary" : color ?? "text-foreground"}`}>{value}</div>
    </div>
  );
}
