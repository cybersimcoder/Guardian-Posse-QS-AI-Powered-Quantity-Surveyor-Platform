import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, Thermometer } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-cooling-calculator`;

const CRAC_TIERS = [
  { label: "Small CRAC/CRAH unit",      tons: [5, 10]  },
  { label: "Standard CRAC/CRAH unit",   tons: [15, 25] },
  { label: "Large CRAH / in-row unit",  tons: [30, 50] },
  { label: "Chiller + AHU plant",       tons: [50, 999]},
];

function getCracTier(totalTons: number, units: number) {
  const tonsPerUnit = totalTons / units;
  return CRAC_TIERS.find(t => tonsPerUnit >= t.tons[0] && tonsPerUnit < t.tons[1])
    ?? CRAC_TIERS[CRAC_TIERS.length - 1];
}

export default function DCCoolingCalculator() {
  const [itKw,       setItKw]       = useState("");
  const [upsLossPct, setUpsLossPct] = useState("6");
  const [lightingW,  setLightingW]  = useState("");
  const [people,     setPeople]     = useState("5");
  const [cracUnits,  setCracUnits]  = useState("2");
  const [result, setResult] = useState<null | {
    itBtu: number; upsBtu: number; lightBtu: number; peopleBtu: number;
    totalBtu: number; totalTons: number; cfm: number; tonsPerUnit: number; cracTier: string;
    safetyTons: number;
  }>(null);
  const [error, setError] = useState("");

  function calculate() {
    setError(""); setResult(null);
    const it     = parseFloat(itKw);
    const ups    = parseFloat(upsLossPct) / 100;
    const light  = parseFloat(lightingW)  || 0;
    const ppl    = parseInt(people)       || 0;
    const units  = parseInt(cracUnits)    || 1;

    if (!it || it <= 0) { setError("Enter a positive IT load."); return; }
    if (ups < 0 || ups > 0.5) { setError("UPS loss should be between 0% and 50%."); return; }

    const kWtoBtu = 3_412.14;
    const itBtu     = it * kWtoBtu;
    const upsBtu    = it * ups * kWtoBtu;
    const lightBtu  = light * 3.412;
    const peopleBtu = ppl * 500;
    const totalBtu  = itBtu + upsBtu + lightBtu + peopleBtu;
    const totalTons = totalBtu / 12_000;
    const safetyTons = totalTons * 1.15;
    const cfm       = (totalBtu / 60) / (1.085 * 20);
    const tonsPerUnit = safetyTons / units;
    const cracTier  = getCracTier(safetyTons, units).label;

    setResult({ itBtu, upsBtu, lightBtu, peopleBtu, totalBtu, totalTons, cfm, tonsPerUnit, cracTier, safetyTons });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Data Center Cooling Load Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate total data center cooling load in BTU/hr and tons of cooling. Get CRAC/CRAH unit sizing, required airflow (CFM), and a 15% safety margin recommendation.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Data Center Cooling Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you calculate data center cooling load?", "acceptedAnswer": { "@type": "Answer", "text": "Total cooling load (BTU/hr) = IT load + UPS losses + lighting heat + occupant heat. IT load: 1 kW = 3,412 BTU/hr. UPS losses: typically 5–10% of IT load. Lighting: 1 watt = 3.41 BTU/hr. Occupants: ~500 BTU/hr each. Add 15% safety margin for CRAC/CRAH sizing." } },
          { "@type": "Question", "name": "How many tons of cooling does a data center need?", "acceptedAnswer": { "@type": "Answer", "text": "Divide total heat load (BTU/hr) by 12,000 to get tons of cooling. A 500 kW IT load generates about 142 tons of heat — requiring roughly 163 tons of installed cooling capacity (with 15% safety margin). Size your CRAC/CRAH units to reach that total." } },
          { "@type": "Question", "name": "What is the ASHRAE recommendation for data center airflow?", "acceptedAnswer": { "@type": "Answer", "text": "ASHRAE Thermal Guidelines recommend maintaining server inlet temperatures between 64.4°F and 80.6°F (18–27°C) for Class A1 equipment. Required airflow in CFM can be estimated as: CFM = BTU/hr ÷ (60 × 1.085 × ΔT), where ΔT is the designed supply-to-return temperature rise (typically 15–25°F)." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Data Center Cooling Load Calculator | Kojie"
        description="Calculate data center cooling load in BTU/hr and tons. Get CRAC/CRAH unit sizing, required airflow in CFM, and a 15% safety margin — free, no login."
        keywords="data center cooling load calculator, CRAC sizing, BTU per ton, data center cooling tons, CRAH sizing, data center airflow CFM"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Thermometer className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Data Center<br />
            <span className="text-primary">Cooling Load Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Enter your IT load, UPS losses, lighting, and occupancy to get total heat load in BTU/hr and
            tons of cooling — with CRAC/CRAH unit sizing and required airflow (CFM).
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">IT Equipment Load (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 500"
                value={itKw} onChange={e => setItKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Total server, storage, and networking power draw.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">UPS System Loss (%)</Label>
              <Input type="number" min="0" max="50" step="any" placeholder="e.g. 6"
                value={upsLossPct} onChange={e => setUpsLossPct(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Typical: 5–10% at partial load. Check UPS efficiency curve.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Lighting Load (W)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 2000"
                value={lightingW} onChange={e => setLightingW(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Total lighting in the data hall. Leave blank if negligible.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Occupants (persons)</Label>
              <Input type="number" min="0" step="1" placeholder="e.g. 5"
                value={people} onChange={e => setPeople(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">500 BTU/hr per person (seated light work, ASHRAE).</p>
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Number of CRAC/CRAH Units</Label>
            <Input type="number" min="1" step="1" placeholder="e.g. 2"
              value={cracUnits} onChange={e => setCracUnits(e.target.value)} />
            <p className="text-[10px] text-muted-foreground mt-1">Units you plan to install — tool will calculate tons required per unit.</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Cooling Load →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-orange-400/30 bg-orange-400/10 px-6 py-5">
              <p className="text-xs font-mono text-orange-400 uppercase tracking-widest mb-2">Total Heat Load</p>
              <div className="flex flex-wrap gap-6">
                <Stat label="BTU/hr" value={result.totalBtu.toLocaleString("en-US", { maximumFractionDigits: 0 })} />
                <Stat label="Tons of cooling" value={result.totalTons.toFixed(1)} />
                <Stat label="Tons w/ 15% margin" value={result.safetyTons.toFixed(1)} bold />
                <Stat label="Required airflow" value={`${result.cfm.toFixed(0)} CFM`} />
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Heat Source Breakdown</p>
              <Row label="IT Equipment"           value={`${result.itBtu.toLocaleString("en-US", { maximumFractionDigits: 0 })} BTU/hr`}     pct={result.itBtu / result.totalBtu * 100} />
              <Row label="UPS Losses"             value={`${result.upsBtu.toLocaleString("en-US", { maximumFractionDigits: 0 })} BTU/hr`}     pct={result.upsBtu / result.totalBtu * 100} />
              <Row label="Lighting"               value={`${result.lightBtu.toLocaleString("en-US", { maximumFractionDigits: 0 })} BTU/hr`}   pct={result.lightBtu / result.totalBtu * 100} />
              <Row label="Occupants"              value={`${result.peopleBtu.toLocaleString("en-US", { maximumFractionDigits: 0 })} BTU/hr`}  pct={result.peopleBtu / result.totalBtu * 100} />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">CRAC/CRAH Sizing</p>
              <RowPlain label="Tons required per unit (w/ margin)" value={`${result.tonsPerUnit.toFixed(1)} tons`} />
              <RowPlain label="Recommended unit type"              value={result.cracTier} />
              <RowPlain label="Unit count specified"               value={`${cracUnits} units`} />
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Airflow estimate uses ΔT = 20°F supply-to-return (ASHRAE A1 design point). CRAC sizing includes N+1 redundancy planning — verify with mechanical engineer of record.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div>
      <div className={`text-xl font-bold ${bold ? "text-primary" : "text-foreground"}`}>{value}</div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}

function Row({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label} <span className="text-[10px]">({pct.toFixed(1)}%)</span></span>
      <span className="font-semibold text-foreground">{value}</span>
    </div>
  );
}

function RowPlain({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold text-foreground">{value}</span>
    </div>
  );
}
