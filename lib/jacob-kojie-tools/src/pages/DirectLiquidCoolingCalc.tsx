import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Droplets, AlertTriangle, Info, ChevronRight, Server } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}direct-liquid-cooling`;

/* ─── GPU / Accelerator profiles ─────────────────────────────────────────── */
const GPU_PROFILES = {
  h100_sxm:  { label: "NVIDIA H100 SXM5 — 700 W",      tdpW: 700,  gpuPerServer: 8,  rackU: 8 },
  h100_pcie: { label: "NVIDIA H100 PCIe — 400 W",       tdpW: 400,  gpuPerServer: 8,  rackU: 4 },
  h200_sxm:  { label: "NVIDIA H200 SXM5 — 1000 W",     tdpW: 1000, gpuPerServer: 8,  rackU: 8 },
  gb200:     { label: "NVIDIA GB200 Grace Blackwell",   tdpW: 1200, gpuPerServer: 4,  rackU: 10 },
  mi300x:    { label: "AMD MI300X — 750 W",             tdpW: 750,  gpuPerServer: 8,  rackU: 8 },
  gaudi3:    { label: "Intel Gaudi 3 — 600 W",          tdpW: 600,  gpuPerServer: 8,  rackU: 4 },
  custom:    { label: "Custom GPU / Accelerator",       tdpW: 700,  gpuPerServer: 8,  rackU: 8 },
};

type GpuKey = keyof typeof GPU_PROFILES;

/* ─── DLC types ──────────────────────────────────────────────────────────── */
const DLC_TYPES = {
  rdhx:      { label: "Rear-Door HX (RDHX)",           captureRate: 0.70, pressureDrop: 12, desc: "Mounts on rack rear door. Captures 70% of server heat. No server modifications required. Retrofit-friendly." },
  cdlc:      { label: "Cold Plate / Chassis DLC",       captureRate: 0.95, pressureDrop: 18, desc: "Coolant plates directly on CPU/GPU die. 95%+ heat capture. Requires server-level liquid cooling design. HPC standard." },
  immersion: { label: "Single-Phase Immersion",         captureRate: 0.99, pressureDrop: 5,  desc: "Servers submerged in dielectric fluid. Near-100% heat capture. No fans required. Highest density; highest CapEx." },
  twophase:  { label: "Two-Phase Immersion",            captureRate: 0.99, pressureDrop: 3,  desc: "Boiling dielectric fluid removes heat via phase change. No pumps needed on server side. Emerging for AI density." },
};

type DlcKey = keyof typeof DLC_TYPES;

/* ─── Standard CDU sizes (kW) ────────────────────────────────────────────── */
const CDU_KW = [50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000];
function nearestCdu(kw: number) { return CDU_KW.find(s => s >= kw) ?? Math.ceil(kw / 100) * 100; }

/* ─── Results ─────────────────────────────────────────────────────────────── */
interface Results {
  serversPerRack:  number;
  kWPerRack:       number;
  totalRacks:      number;
  totalKw:         number;
  capturedKw:      number;
  residualKw:      number;
  flowPerRackGpm:  number;
  totalFlowGpm:    number;
  supplyPsi:       number;
  manifestPipeIn:  number;
  cduKwEach:       number;
  cduCount:        number;
  cduStd:          number;
  deltaT:          number;
}

function calcDlc(
  numRacks: number, gpuKey: GpuKey, dlcKey: DlcKey,
  customTdpW: number, customGpuPerSrv: number, customRackU: number,
  supplyF: number, returnF: number
): Results {
  const gpu = gpuKey === "custom"
    ? { tdpW: customTdpW, gpuPerServer: customGpuPerSrv, rackU: customRackU }
    : GPU_PROFILES[gpuKey];
  const dlc = DLC_TYPES[dlcKey];

  // Rack density
  const maxUPerRack    = 42;
  const serversPerRack = Math.floor(maxUPerRack / gpu.rackU);
  const kWPerRack      = serversPerRack * gpu.gpuPerServer * gpu.tdpW / 1000;

  // Total load
  const totalKw    = numRacks * kWPerRack;
  const capturedKw = totalKw * dlc.captureRate;
  const residualKw = totalKw - capturedKw; // handled by air cooling / CRAC

  // Coolant flow: Q = BTU/hr / (500 × ΔT)
  const deltaT          = returnF - supplyF;
  const capturedBtu     = capturedKw * 3412.14;
  const totalFlowGpm    = capturedBtu / (500 * deltaT);
  const flowPerRackGpm  = totalFlowGpm / numRacks;

  // Pressure drop across DLC: simplified — supply PSI = loop friction + HX drop + rack
  // Rule of thumb: 15–25 PSI for a complete DLC loop at typical flow rates
  const supplyPsi = dlc.pressureDrop + 8; // HX pressure drop approx

  // Manifold pipe sizing for total flow
  // Target velocity 4–8 ft/s → pick pipe from standard table
  const velocityTarget = 5; // ft/s
  const areaFt2        = (totalFlowGpm * 0.002228) / velocityTarget;
  const diamIn         = Math.sqrt(areaFt2 * 4 / Math.PI) * 12;
  const manifoldPipeIn = [2, 3, 4, 6, 8, 10, 12, 16, 20, 24].find(d => d >= diamIn) ?? 24;

  // CDU sizing: one CDU per row or cluster of racks
  // Common: 1 CDU per 8–12 racks
  const racksPerCdu  = Math.min(12, Math.ceil(numRacks / Math.ceil(numRacks / 10)));
  const cduCount     = Math.ceil(numRacks / racksPerCdu);
  const cduKwEach    = capturedKw / cduCount;
  const cduStd       = nearestCdu(cduKwEach);

  return {
    serversPerRack, kWPerRack, totalRacks: numRacks, totalKw,
    capturedKw, residualKw,
    flowPerRackGpm, totalFlowGpm,
    supplyPsi, manifestPipeIn: manifoldPipeIn, cduKwEach, cduCount, cduStd, deltaT,
  };
}

/* ─── Component ──────────────────────────────────────────────────────────── */
export default function DirectLiquidCoolingCalc() {
  const [numRacks,      setNumRacks]       = useState("");
  const [gpuKey,        setGpuKey]         = useState<GpuKey>("h100_sxm");
  const [dlcKey,        setDlcKey]         = useState<DlcKey>("cdlc");
  const [customTdp,     setCustomTdp]      = useState("");
  const [customGpuSrv,  setCustomGpuSrv]   = useState("8");
  const [customRackU,   setCustomRackU]    = useState("8");
  const [supplyF,       setSupplyF]        = useState("65");
  const [returnF,       setReturnF]        = useState("80");
  const [result,        setResult]         = useState<Results | null>(null);
  const [error,         setError]          = useState("");

  function calculate() {
    setError(""); setResult(null);
    const racks = parseInt(numRacks);
    const sup   = parseFloat(supplyF);
    const ret   = parseFloat(returnF);
    const cTdp  = parseFloat(customTdp) || GPU_PROFILES.h100_sxm.tdpW;
    const cGpu  = parseInt(customGpuSrv) || 8;
    const cU    = parseInt(customRackU) || 8;

    if (isNaN(racks) || racks <= 0) { setError("Enter a valid rack count."); return; }
    if (isNaN(sup) || isNaN(ret))   { setError("Enter valid supply and return temperatures."); return; }
    if (ret - sup < 5)              { setError("ΔT must be ≥ 5 °F. Typical DLC range is 15–25 °F."); return; }
    if (gpuKey === "custom" && (isNaN(cTdp) || cTdp <= 0)) { setError("Enter a valid custom GPU TDP (W)."); return; }

    setResult(calcDlc(racks, gpuKey, dlcKey, cTdp, cGpu, cU, sup, ret));
  }

  const dlc = DLC_TYPES[dlcKey];
  const gpu = GPU_PROFILES[gpuKey];
  const inputs = {
    "Number of Racks":          numRacks,
    "GPU / Accelerator":        gpu.label,
    "DLC Method":               dlc.label,
    "Coolant Supply Temp (°F)": supplyF,
    "Coolant Return Temp (°F)": returnF,
  };
  const outputs = result ? {
    "kW per Rack":                result.kWPerRack.toFixed(1),
    "Total IT Load (MW)":         (result.totalKw / 1000).toFixed(2),
    "Captured Heat (kW)":         result.capturedKw.toFixed(0),
    "Residual to Air (kW)":       result.residualKw.toFixed(0),
    "Flow per Rack (GPM)":        result.flowPerRackGpm.toFixed(2),
    "Total Coolant Flow (GPM)":   result.totalFlowGpm.toFixed(0),
    "Loop Pressure Drop (PSI)":   result.supplyPsi.toFixed(0),
    "Manifold Pipe Size (in)":    result.manifestPipeIn,
    "CDU Count":                  result.cduCount,
    "CDU Rating Each (kW)":       result.cduStd,
  } : {};

  const fmt = (n: number, dec = 0) => n.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec });

  return (
    <>
      <SiteMeta
        title="Direct Liquid Cooling (DLC) Rack Calculator — AI GPU Cluster Cooling | Kojie Tools"
        description="Size direct liquid cooling systems for AI GPU clusters. H100, H200, GB200, MI300X rack density. Calculates kW/rack, CDU sizing, coolant flow (GPM), manifold pipe size, and loop pressure. RDHX, cold plate, and immersion cooling."
        canonical={canonical}
        keywords="direct liquid cooling, DLC, CDU sizing, GPU rack cooling, H100 cooling, rear door heat exchanger, cold plate, immersion cooling, AI data center"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Droplets className="w-3.5 h-3.5 text-primary" />
            Data Center · Liquid Cooling
          </div>
          <h1 className="text-2xl font-bold font-display">Direct Liquid Cooling — Rack Calculator</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Size direct liquid cooling at the rack and row level for AI GPU clusters. Supports H100 SXM5,
            H200, GB200 Grace Blackwell, AMD MI300X, and custom accelerators. Calculates rack density (kW),
            CDU sizing, coolant GPM, manifold pipe size, and loop pressure drop.
            Choose from rear-door HX, cold plate / chassis DLC, or immersion cooling.
          </p>
        </div>

        {/* Section 1 — Cluster Size */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Cluster Configuration</h2>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Number of GPU Racks <span className="text-red-400">*</span></label>
            <input type="number" value={numRacks} onChange={e => setNumRacks(e.target.value)}
              placeholder="e.g. 500"
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            <p className="text-[13px] text-muted-foreground mt-0.5">GPU-only racks. Add overhead for networking, storage, and management separately.</p>
          </div>
        </div>

        {/* Section 2 — GPU Profile */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · GPU / Accelerator Profile</h2>
          <div className="grid grid-cols-1 gap-2">
            {(Object.entries(GPU_PROFILES) as [GpuKey, typeof gpu][]).map(([k, v]) => (
              <button key={k} onClick={() => setGpuKey(k)}
                className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${gpuKey === k ? "border-primary/50 bg-primary/8" : "border-border bg-card/50 hover:border-primary/20"}`}>
                <div className="flex items-center justify-between">
                  <p className={`text-xs font-bold ${gpuKey === k ? "text-primary" : "text-foreground"}`}>{v.label}</p>
                  <div className="flex gap-4">
                    <span className="text-[13px] font-mono text-muted-foreground">{v.gpuPerServer}× GPU/server</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{v.rackU}U/server</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
          {gpuKey === "custom" && (
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">GPU TDP (W)</label>
                <input type="number" value={customTdp} onChange={e => setCustomTdp(e.target.value)}
                  placeholder="700"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">GPUs per Server</label>
                <input type="number" value={customGpuSrv} onChange={e => setCustomGpuSrv(e.target.value)}
                  placeholder="8"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Server Rack Units (U)</label>
                <input type="number" value={customRackU} onChange={e => setCustomRackU(e.target.value)}
                  placeholder="8"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
            </div>
          )}
        </div>

        {/* Section 3 — DLC Method */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">3 · Liquid Cooling Method</h2>
          <div className="grid grid-cols-1 gap-2">
            {(Object.entries(DLC_TYPES) as [DlcKey, typeof dlc][]).map(([k, v]) => (
              <button key={k} onClick={() => setDlcKey(k)}
                className={`text-left px-3 py-3 rounded-xl border transition-colors ${dlcKey === k ? "border-primary/50 bg-primary/8" : "border-border bg-card/50 hover:border-primary/20"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <p className={`text-xs font-bold ${dlcKey === k ? "text-primary" : "text-foreground"}`}>{v.label}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">{v.desc}</p>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase">Heat capture</p>
                    <p className={`text-sm font-bold font-mono ${v.captureRate >= 0.95 ? "text-green-400" : v.captureRate >= 0.80 ? "text-yellow-400" : "text-orange-400"}`}>
                      {(v.captureRate * 100).toFixed(0)}%
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Section 4 — Coolant Temps */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">4 · Coolant Temperature Design</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Coolant Supply Temp (°F)</label>
              <input type="number" value={supplyF} onChange={e => setSupplyF(e.target.value)}
                placeholder="65" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Cold plate: 60–75 °F · RDHX: 65–80 °F · Immersion: 80–95 °F</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Coolant Return Temp (°F)</label>
              <input type="number" value={returnF} onChange={e => setReturnF(e.target.value)}
                placeholder="80" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">ΔT = 15–25 °F typical for cold plate / chassis DLC</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}

        <button onClick={calculate}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/90 transition-colors">
          <Server className="w-4 h-4" />
          Size DLC System
        </button>

        {result && (
          <div className="space-y-5">
            {/* Key metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "kW per Rack",    val: `${result.kWPerRack.toFixed(1)} kW`, sub: `${result.serversPerRack} servers × ${gpuKey !== "custom" ? GPU_PROFILES[gpuKey].gpuPerServer : customGpuSrv} GPUs` },
                { label: "Total IT Load",  val: `${(result.totalKw/1000).toFixed(2)} MW`, sub: `${fmt(result.totalKw)} kW across ${result.totalRacks} racks` },
                { label: "Liquid Captured",val: `${(result.capturedKw/1000).toFixed(2)} MW`, sub: `${(DLC_TYPES[dlcKey].captureRate * 100).toFixed(0)}% heat capture` },
                { label: "Coolant Flow",   val: `${fmt(result.totalFlowGpm)} GPM`, sub: `${result.flowPerRackGpm.toFixed(1)} GPM/rack · ΔT ${result.deltaT}°F` },
              ].map(c => (
                <div key={c.label} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                  <p className="text-xl font-bold text-primary font-display">{c.val}</p>
                  <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                </div>
              ))}
            </div>

            {/* CDU & Distribution */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">CDU & Distribution</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "CDU Count",           val: String(result.cduCount),              sub: "Coolant distribution units" },
                  { label: "CDU Rating (each)",   val: `${result.cduStd} kW`,               sub: `Load: ${result.cduKwEach.toFixed(0)} kW ea.` },
                  { label: "Manifold Pipe",        val: `${result.manifestPipeIn}" dia`,     sub: "At 5 ft/s supply velocity" },
                  { label: "Loop Pressure",        val: `${result.supplyPsi} PSI`,           sub: "HX + rack pressure drop" },
                ].map(c => (
                  <div key={c.label}>
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">{c.label}</p>
                    <p className="text-lg font-bold text-foreground font-display">{c.val}</p>
                    <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Residual air cooling callout */}
            {result.residualKw > 0 && (
              <div className={`flex gap-2.5 p-3 rounded-xl border ${result.residualKw / result.totalKw > 0.15 ? "border-yellow-500/30 bg-yellow-500/5" : "border-border bg-muted/30"}`}>
                <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Residual air cooling required: {result.residualKw.toFixed(0)} kW</strong> ({(result.residualKw / result.totalKw * 100).toFixed(0)}% of total load)
                  — from server peripherals, networking, and the uncaptured fraction of GPU heat.
                  {result.residualKw / result.totalKw > 0.15
                    ? " At this level, a hybrid air+liquid cooling strategy is required. Size CRAC/CRAH units for this residual load."
                    : " Existing CRAC/CRAH supplementary cooling can typically handle this residual load at standard data center airflow rates."}
                </p>
              </div>
            )}

            {/* Scale-up: connect to CHW */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Scale to Chilled Water Plant</h3>
              <p className="text-[13px] text-muted-foreground leading-relaxed">
                The CDU secondary loop ({fmt(result.totalFlowGpm)} GPM) connects to your chilled water primary loop via a plate-frame heat exchanger.
                Use the Chilled Water System Calculator with <strong className="text-foreground">{(result.capturedKw).toFixed(0)} kW captured IT load</strong> (not total) as the plant input.
              </p>
              <a href={`${BASE}chilled-water-system?kw=${result.capturedKw.toFixed(0)}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
                Open CHW System Calculator <ChevronRight className="w-3 h-3" />
              </a>
            </div>

            {/* Connected tools */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Continue Your Cluster Design</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: "Chilled Water System",  desc: `CHW plant for ${result.capturedKw.toFixed(0)} kW DLC load`, href: `${BASE}chilled-water-system` },
                  { label: "Cooling Tower Sizing",   desc: "Size the heat rejection plant at the CHW plant",    href: `${BASE}cooling-tower-sizing` },
                  { label: "Rack Capacity Planner",  desc: "U-space, power budget & NEC 80% circuit check",    href: `${BASE}rack-capacity-planner` },
                  { label: "Grid Feasibility Suite", desc: `Confirm ${(result.totalKw/1000).toFixed(1)} MW grid interconnection`, href: `${BASE}dc-grid-feasibility` },
                ].map(t => (
                  <a key={t.label} href={t.href}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors group">
                    <div>
                      <p className="text-xs font-semibold text-foreground">{t.label}</p>
                      <p className="text-[13px] text-muted-foreground">{t.desc}</p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary flex-shrink-0" />
                  </a>
                ))}
              </div>
            </div>

            <div className="flex gap-2.5 p-3 rounded-xl border border-border bg-muted/30">
              <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted-foreground leading-relaxed">
                GPU TDP values: H100 SXM5 700 W (NVIDIA spec), H200 SXM5 1000 W, GB200 1200 W estimated, MI300X 750 W (AMD spec).
                Servers per rack calculated on 42U basis; actual configurations vary with blanking panels and OCP chassis.
                CDU sizing is preliminary — manufacturer selection must account for glycol mix, site elevation, and altitude derating.
                References: <span className="font-mono">NVIDIA H100 Architecture Whitepaper 2022</span>,
                <span className="font-mono"> ASHRAE TC9.9 Liquid Cooling Guidelines 2021</span>,
                <span className="font-mono"> OCP Cooling Solutions Specification v2.0</span>.
              </p>
            </div>

            <SaveToProject
              tool="direct-liquid-cooling"
              toolLabel="Direct Liquid Cooling Rack Calculator"
              inputs={inputs}
              outputs={outputs}
              resultSummary={`${result.totalRacks} racks · ${result.kWPerRack.toFixed(1)} kW/rack · ${(result.totalKw/1000).toFixed(2)} MW total · ${fmt(result.totalFlowGpm)} GPM · ${result.cduCount}× ${result.cduStd} kW CDUs`}
            />
          </div>
        )}
      </div>
    </>
  );
}
