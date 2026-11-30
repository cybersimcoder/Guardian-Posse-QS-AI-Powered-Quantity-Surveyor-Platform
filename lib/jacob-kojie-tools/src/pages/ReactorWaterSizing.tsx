/**
 * Nuclear Reactor Water-Cleaning Sizer
 *
 * Screening tool: how many reactors are needed to power a water-cleaning train
 * (seawater RO, brackish RO, or high-salinity hot-brine thermal) and, optionally,
 * drive the concentrate to ultra-clean / Zero-Liquid-Discharge (ZLD) solids.
 *
 * Energy-balance model:
 *   demand (MW)         = volume (m³/day) × net specific energy (kWh/m³) ÷ 24 ÷ 1000
 *   per-reactor (MW)    = nameplate MWe × capacity factor × allocation fraction
 *   reactors            = ceil( demand ÷ per-reactor )
 *
 * Specific-energy bands are screening literature values; site engineering governs.
 */
import { useState, useMemo, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { trackCalcUse } from "@/lib/calcTrack";
import { Atom, Droplets, Zap, FlaskConical, Info, AlertTriangle, Flame, Gauge } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}reactor-water-sizing`;

const MGD_TO_M3D = 3785.41; // 1 million US gallons/day → m³/day

// Specific-energy screening bands (kWh/m³ of product/feed). Site design governs.
const PROCESSES = {
  "seawater-ro": {
    label: "Seawater RO",
    energy: 3.5,
    thermal: false,
    note: "Reverse osmosis on ~35 g/L seawater. Literature 3–4 kWh/m³ for modern SWRO with energy recovery.",
  },
  "brackish-ro": {
    label: "Brackish / low-salinity RO",
    energy: 1.5,
    thermal: false,
    note: "Lower-pressure RO on brackish feed. Literature ~1–2 kWh/m³.",
  },
  "hi-sal-thermal": {
    label: "High-salinity hot brine — thermal (MED / MVC)",
    energy: 18,
    thermal: true,
    note: "Thermal/mechanical-vapor processes handle brines past the RO osmotic-pressure ceiling. Literature ~10–25 kWh/m³ (electrical-equivalent).",
  },
} as const;
type ProcessKey = keyof typeof PROCESSES;

const REACTORS = {
  micro: { label: "Microreactor (~5 MWe)", mwe: 5 },
  smr: { label: "SMR (~80 MWe)", mwe: 80 },
  "smr-large": { label: "Large SMR (~300 MWe)", mwe: 300 },
  pwr: { label: "Large PWR — AP1000-class (~1,000 MWe)", mwe: 1000 },
} as const;
type ReactorKey = keyof typeof REACTORS;

const WATER_CP_KWH = 1.16; // kWh per m³ per °C  (≈ 4.18 kJ/kg·K × 1000 kg/m³)

function num(s: string) {
  const v = parseFloat(s);
  return isFinite(v) ? v : 0;
}

export default function ReactorWaterSizing() {
  const [volume, setVolume] = useState("100000");
  const [volumeUnit, setVolumeUnit] = useState<"m3d" | "mgd">("m3d");

  const [processKey, setProcessKey] = useState<ProcessKey>("hi-sal-thermal");
  const [energy, setEnergy] = useState(String(PROCESSES["hi-sal-thermal"].energy));

  // Hot-brine sensible-heat credit (thermal processes only)
  const [brineTemp, setBrineTemp] = useState("90");
  const [ambientTemp, setAmbientTemp] = useState("25");
  const [recoveryPct, setRecoveryPct] = useState("30");

  // ZLD / ultra-clean polishing
  const [zld, setZld] = useState(true);
  const [zldEnergy, setZldEnergy] = useState("25");
  const [salinity, setSalinity] = useState("120");

  // Reactor
  const [reactorKey, setReactorKey] = useState<ReactorKey>("smr");
  const [reactorMwe, setReactorMwe] = useState(String(REACTORS.smr.mwe));
  const [capacityFactor, setCapacityFactor] = useState("92");
  const [allocation, setAllocation] = useState("100");

  useEffect(() => {
    trackCalcUse("reactor-water-sizing");
  }, []);

  const process = PROCESSES[processKey];

  function selectProcess(key: ProcessKey) {
    setProcessKey(key);
    setEnergy(String(PROCESSES[key].energy));
  }
  function selectReactor(key: ReactorKey) {
    setReactorKey(key);
    setReactorMwe(String(REACTORS[key].mwe));
  }

  const r = useMemo(() => {
    const vRaw = num(volume);
    const volM3d = volumeUnit === "mgd" ? vRaw * MGD_TO_M3D : vRaw;

    const procEnergy = num(energy);
    const zldAdd = zld ? num(zldEnergy) : 0;

    // Hot-brine sensible-heat credit only applies to thermal processes
    let rawCredit = 0;
    if (process.thermal) {
      const dT = Math.max(0, num(brineTemp) - num(ambientTemp));
      rawCredit = dT * WATER_CP_KWH * (num(recoveryPct) / 100);
    }
    const grossEnergy = procEnergy + zldAdd;
    const credit = Math.min(rawCredit, grossEnergy); // cannot offset below zero
    const creditCapped = rawCredit > grossEnergy;
    const netEnergy = Math.max(0, grossEnergy - credit);

    const dailyKwh = volM3d * netEnergy;
    const demandMW = dailyKwh / 24 / 1000;

    const mwe = num(reactorMwe);
    const cf = num(capacityFactor) / 100;
    const alloc = num(allocation) / 100;
    const perReactorMW = mwe * cf * alloc;

    const reactorsExact = perReactorMW > 0 ? demandMW / perReactorMW : 0;
    const reactorsNeeded = Math.ceil(reactorsExact);
    const lastUtilPct = reactorsNeeded > 0 ? (reactorsExact / reactorsNeeded) * 100 : 0;

    const annualWaterM3 = volM3d * 365;
    const annualGWh = (dailyKwh * 365) / 1e6;

    const solidsTonnesDay = zld ? (volM3d * num(salinity)) / 1000 : 0;

    return {
      volM3d, procEnergy, zldAdd, rawCredit, credit, creditCapped, netEnergy,
      grossEnergy, dailyKwh, demandMW, perReactorMW, reactorsExact, reactorsNeeded,
      lastUtilPct, annualWaterM3, annualGWh, solidsTonnesDay,
    };
  }, [volume, volumeUnit, energy, zld, zldEnergy, process.thermal, brineTemp, ambientTemp, recoveryPct, reactorMwe, capacityFactor, allocation, salinity]);

  const valid = r.volM3d > 0 && r.perReactorMW > 0 && r.netEnergy > 0;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Nuclear Reactor Water-Cleaning Sizer",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Estimate how many nuclear reactors are needed to power a water-cleaning train — seawater RO, brackish RO, or high-salinity hot-brine thermal — including Zero-Liquid-Discharge (ZLD) to ultra-clean solids.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Reactor Water-Cleaning Sizer", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How many reactors does it take to desalinate water?", "acceptedAnswer": { "@type": "Answer", "text": "It depends on volume and process. A single large (~1,000 MWe) reactor running seawater RO at ~3.5 kWh/m³ can power roughly 6 million m³/day of clean water. You only need multiple reactors at very large throughput or when driving high-salinity brine all the way to Zero-Liquid-Discharge solids, which can add 15–40 kWh/m³." } },
          { "@type": "Question", "name": "Why does high-salinity hot brine need more energy?", "acceptedAnswer": { "@type": "Answer", "text": "Brine past the osmotic-pressure ceiling of reverse osmosis must be treated thermally (MED/MVC), which costs roughly 10–25 kWh/m³ electrical-equivalent. Driving it to Zero-Liquid-Discharge solids adds another 15–40 kWh/m³ for crystallization." } },
          { "@type": "Question", "name": "Does hot brine reduce the energy needed?", "acceptedAnswer": { "@type": "Answer", "text": "Yes. Incoming hot brine carries sensible heat (about 1.16 kWh/m³ per °C above ambient). A fraction of that can be recovered to preheat the thermal process, reducing net energy demand and therefore reactor count." } },
        ],
      },
    ],
  };

  const reactorWord = r.reactorsNeeded === 1 ? "reactor" : "reactors";

  return (
    <>
      <SiteMeta
        title="Nuclear Reactor Water-Cleaning Sizer — Desalination, Brine & ZLD | Kojie"
        description="Estimate how many nuclear reactors power a water-cleaning train: seawater RO, brackish RO, or high-salinity hot-brine thermal, with Zero-Liquid-Discharge to ultra-clean solids. Energy-balance screening with hot-brine heat credit."
        keywords="nuclear desalination calculator, reactors to clean water, ZLD energy calculator, high salinity brine treatment, SMR desalination sizing, kWh per m3 desalination, nuclear powered water treatment, zero liquid discharge nuclear"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="mb-7">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full border-2 border-primary" /> FREE TOOL · ENERGY-BALANCE SCREENING
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Reactor<br />
            <span className="text-primary">Water-Cleaning Sizer</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            How many reactors does it take to clean a given volume of water — including high-salinity hot brine —
            and drive the concentrate to ultra-clean Zero-Liquid-Discharge (ZLD) output? This screens the
            electrical energy balance: demand (m³/day × kWh/m³) against per-reactor delivered power.
          </p>
        </div>

        {/* ── Water demand ─────────────────────────────────────────────── */}
        <Section icon={Droplets} title="Water Demand">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Volume to treat</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 100000"
                value={volume} onChange={e => setVolume(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Units</Label>
              <select value={volumeUnit} onChange={e => setVolumeUnit(e.target.value as "m3d" | "mgd")}
                className="w-full rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/60">
                <option value="m3d">m³ per day</option>
                <option value="mgd">Million US gal/day (MGD)</option>
              </select>
              <p className="text-[13px] text-muted-foreground mt-1">
                {volumeUnit === "mgd" ? `= ${r.volM3d.toLocaleString("en-US", { maximumFractionDigits: 0 })} m³/day` : `1 MGD = 3,785 m³/day`}
              </p>
            </div>
          </div>
        </Section>

        {/* ── Treatment process ────────────────────────────────────────── */}
        <Section icon={FlaskConical} title="Treatment Process">
          <div className="grid sm:grid-cols-3 gap-3 mb-4">
            {(Object.entries(PROCESSES) as [ProcessKey, typeof PROCESSES[ProcessKey]][]).map(([key, p]) => (
              <button key={key} onClick={() => selectProcess(key)}
                className={`rounded-xl border p-3 text-left transition-all ${processKey === key ? "border-primary/50 bg-primary/10" : "border-border bg-muted/10 hover:bg-muted/20"}`}>
                <div className={`font-bold text-sm ${processKey === key ? "text-primary" : "text-foreground"}`}>{p.label}</div>
                <div className="text-[13px] font-mono text-muted-foreground mt-1">{p.energy} kWh/m³ default</div>
              </button>
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground mb-4">{process.note}</p>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Process specific energy (kWh/m³)</Label>
            <Input type="number" min="0" step="any" value={energy} onChange={e => setEnergy(e.target.value)} />
          </div>
        </Section>

        {/* ── Hot-brine heat credit (thermal only) ─────────────────────── */}
        {process.thermal && (
          <Section icon={Flame} title="Hot-Brine Heat Credit">
            <p className="text-[13px] text-muted-foreground mb-4">
              Incoming hot brine carries sensible heat (~1.16 kWh/m³ per °C above ambient). A recoverable
              fraction preheats the thermal train, lowering net energy demand.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Brine inlet temp (°C)</Label>
                <Input type="number" min="0" step="any" value={brineTemp} onChange={e => setBrineTemp(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Ambient feed temp (°C)</Label>
                <Input type="number" min="0" step="any" value={ambientTemp} onChange={e => setAmbientTemp(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Recoverable fraction (%)</Label>
                <Input type="number" min="0" max="100" step="any" value={recoveryPct} onChange={e => setRecoveryPct(e.target.value)} />
              </div>
            </div>
            <p className="text-[13px] text-muted-foreground mt-3">
              Heat credit: <span className="font-mono text-foreground">{r.credit.toFixed(1)} kWh/m³</span>
              {r.creditCapped && <span className="text-yellow-400"> (capped — exceeds gross process energy)</span>}
            </p>
          </Section>
        )}

        {/* ── ZLD / ultra-clean ────────────────────────────────────────── */}
        <Section icon={Droplets} title="Ultra-Clean / Zero-Liquid-Discharge">
          <label className="flex items-center gap-3 mb-4 cursor-pointer select-none">
            <input type="checkbox" checked={zld} onChange={e => setZld(e.target.checked)}
              className="w-4 h-4 accent-[var(--primary)]" />
            <span className="text-sm text-foreground">Drive concentrate to ZLD solids (crystallizer / evaporator)</span>
          </label>
          {zld && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">ZLD add-on energy (kWh/m³)</Label>
                <Input type="number" min="0" step="any" value={zldEnergy} onChange={e => setZldEnergy(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Literature ~15–40 kWh/m³ for crystallization to dry solids.</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Feed salinity / TDS (g/L)</Label>
                <Input type="number" min="0" step="any" value={salinity} onChange={e => setSalinity(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Seawater ≈ 35 g/L · hot brines 70–250+ g/L. Sets recovered-solids mass.</p>
              </div>
            </div>
          )}
        </Section>

        {/* ── Reactor ──────────────────────────────────────────────────── */}
        <Section icon={Atom} title="Reactor">
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            {(Object.entries(REACTORS) as [ReactorKey, typeof REACTORS[ReactorKey]][]).map(([key, rc]) => (
              <button key={key} onClick={() => selectReactor(key)}
                className={`rounded-xl border p-3 text-left transition-all ${reactorKey === key ? "border-primary/50 bg-primary/10" : "border-border bg-muted/10 hover:bg-muted/20"}`}>
                <div className={`font-bold text-sm ${reactorKey === key ? "text-primary" : "text-foreground"}`}>{rc.label}</div>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Nameplate (MWe)</Label>
              <Input type="number" min="0" step="any" value={reactorMwe} onChange={e => setReactorMwe(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Capacity factor (%)</Label>
              <Input type="number" min="0" max="100" step="any" value={capacityFactor} onChange={e => setCapacityFactor(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Allocation to water (%)</Label>
              <Input type="number" min="0" max="100" step="any" value={allocation} onChange={e => setAllocation(e.target.value)} />
            </div>
          </div>
        </Section>

        {/* ── Results ──────────────────────────────────────────────────── */}
        {!valid ? (
          <div className="mt-6 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-400 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            Enter a positive water volume, a non-zero net specific energy, and a reactor with non-zero delivered power.
          </div>
        ) : (
          <div className="mt-7 space-y-4">
            <div className="rounded-2xl border border-primary/40 bg-primary/10 px-6 py-6 text-center">
              <div className="flex items-center justify-center gap-2 text-primary mb-1">
                <Atom className="w-6 h-6" />
                <span className="text-5xl font-display font-bold">{r.reactorsNeeded.toLocaleString()}</span>
              </div>
              <p className="text-sm font-semibold text-foreground">
                {REACTORS[reactorKey].label.split(" (")[0]} {reactorWord} required
              </p>
              <p className="text-[13px] text-muted-foreground mt-1">
                Exact load = {r.reactorsExact.toFixed(2)} reactors · last unit at {r.lastUtilPct.toFixed(0)}% utilization
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" /> Energy Balance
              </p>
              <Row label="Gross specific energy" value={`${r.grossEnergy.toFixed(1)} kWh/m³`} />
              {process.thermal && <Row label="Hot-brine heat credit" value={`− ${r.credit.toFixed(1)} kWh/m³`} />}
              <Row label="Net specific energy" value={`${r.netEnergy.toFixed(1)} kWh/m³`} highlight />
              <Row label="Continuous power demand" value={`${r.demandMW.toLocaleString("en-US", { maximumFractionDigits: 1 })} MW`} />
              <Row label="Per-reactor delivered power" value={`${r.perReactorMW.toLocaleString("en-US", { maximumFractionDigits: 1 })} MW`} />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5" /> Throughput
              </p>
              <Row label="Clean water" value={`${r.volM3d.toLocaleString("en-US", { maximumFractionDigits: 0 })} m³/day`} />
              <Row label="Annual water" value={`${(r.annualWaterM3 / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })} million m³/yr`} />
              <Row label="Annual electrical energy" value={`${r.annualGWh.toLocaleString("en-US", { maximumFractionDigits: 0 })} GWh/yr`} />
              {zld && <Row label="Recovered solids (ZLD)" value={`${r.solidsTonnesDay.toLocaleString("en-US", { maximumFractionDigits: 0 })} tonnes/day`} highlight />}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                Screening estimate using electrical energy balance and literature specific-energy bands — not a process
                design. One large (~1,000 MWe) reactor on seawater RO (~3.5 kWh/m³) can power roughly 6 million m³/day;
                "multiple reactors" only appears at very large throughput or full high-salinity ZLD. Real designs must
                account for thermal vs. electric coupling, recovery ratio, pretreatment, and concentrate handling.
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Section({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-6 mb-5">
      <h2 className="font-display font-bold text-base text-foreground mb-4 flex items-center gap-2">
        <Icon className="w-4 h-4 text-primary" /> {title}
      </h2>
      {children}
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={highlight ? "font-semibold text-primary" : "font-semibold text-foreground"}>{value}</span>
    </div>
  );
}
