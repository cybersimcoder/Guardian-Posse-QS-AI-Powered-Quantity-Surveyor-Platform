/**
 * Brine Mineral & Lithium Recovery Estimator
 *
 * Byproduct-value companion to the Reactor Water-Cleaning Sizer. Given a brine
 * stream (e.g. desalination concentrate, geothermal brine, produced water),
 * estimates recoverable mineral mass and revenue per species.
 *
 *   recoverable mass (kg/day) = conc (mg/L) × volume (m³/day) × recovery% ÷ 1000
 *   revenue ($/day)           = mass (tonnes/day) × price ($/tonne)
 *
 * Concentrations and prices are user-supplied screening values. Lithium is shown
 * on an elemental (Li) basis; market lithium trades as Li₂CO₃ (LCE = Li × 5.323).
 */
import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { trackCalcUse } from "@/lib/calcTrack";
import { Gem, Droplets, DollarSign, Info, AlertTriangle, ArrowRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}brine-mineral-recovery`;
const MGD_TO_M3D = 3785.41;
const LCE_FACTOR = 5.323; // Li → Li₂CO₃ (lithium carbonate equivalent)

interface Species {
  id: number;
  name: string;
  conc: string;     // mg/L (elemental basis)
  recovery: string; // %
  price: string;    // $/tonne
  enabled: boolean;
  isLithium?: boolean;
}

// Illustrative screening defaults — actual values are highly deposit-specific.
const DEFAULTS: Species[] = [
  { id: 1, name: "Lithium (Li)", conc: "200",  recovery: "50", price: "14000", enabled: true, isLithium: true },
  { id: 2, name: "Magnesium (Mg)", conc: "1300", recovery: "30", price: "350",  enabled: true },
  { id: 3, name: "Potassium (K)",  conc: "600",  recovery: "45", price: "400",  enabled: true },
  { id: 4, name: "Boron (B)",      conc: "80",   recovery: "40", price: "800",  enabled: false },
];

function num(s: string) {
  const v = parseFloat(s);
  return isFinite(v) ? v : 0;
}

export default function BrineMineralRecovery() {
  const [volume, setVolume] = useState("100000");
  const [volumeUnit, setVolumeUnit] = useState<"m3d" | "mgd">("m3d");
  const [days, setDays] = useState("350");
  const [species, setSpecies] = useState<Species[]>(DEFAULTS);
  const [nextId, setNextId] = useState(5);

  useEffect(() => { trackCalcUse("brine-mineral-recovery"); }, []);

  function update(id: number, field: keyof Species, value: string | boolean) {
    setSpecies(s => s.map(x => x.id === id ? { ...x, [field]: value } : x));
  }
  function addRow() {
    setSpecies(s => [...s, { id: nextId, name: `Species ${nextId}`, conc: "", recovery: "50", price: "", enabled: true }]);
    setNextId(n => n + 1);
  }
  function removeRow(id: number) {
    setSpecies(s => s.filter(x => x.id !== id));
  }

  const r = useMemo(() => {
    const vRaw = num(volume);
    const volM3d = volumeUnit === "mgd" ? vRaw * MGD_TO_M3D : vRaw;
    const d = Math.min(Math.max(num(days), 0), 365);

    const rows = species.filter(x => x.enabled).map(x => {
      const conc = num(x.conc);
      const rec = Math.min(Math.max(num(x.recovery), 0), 100) / 100;
      const price = num(x.price);
      const kgDay = (conc * volM3d * rec) / 1000;
      const tDay = kgDay / 1000;            // elemental tonnes/day
      const tYr = tDay * d;
      const lceYr = x.isLithium ? tYr * LCE_FACTOR : null;
      // Lithium trades as Li₂CO₃ (LCE); price the LCE tonnage at the LCE price entered.
      const saleTYr = x.isLithium ? (lceYr ?? 0) : tYr;
      const revYr = saleTYr * price;
      const revDay = d > 0 ? revYr / d : 0;
      return { ...x, kgDay, tDay, revDay, tYr, revYr, lceYr };
    });

    const totalRevYr = rows.reduce((s, x) => s + x.revYr, 0);
    const totalTYr = rows.reduce((s, x) => s + x.tYr, 0);
    return { volM3d, rows, totalRevYr, totalTYr };
  }, [volume, volumeUnit, days, species]);

  const valid = r.volM3d > 0 && r.rows.length > 0;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Brine Mineral & Lithium Recovery Estimator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Estimate recoverable mineral mass and revenue from brine streams — desalination concentrate, geothermal brine, produced water — per species including lithium (LCE), magnesium, potassium, boron.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Brine Mineral Recovery", "item": canonical },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Brine Mineral & Lithium Recovery Estimator — Concentrate Byproduct Value | Kojie"
        description="Estimate recoverable mineral mass and revenue from brine streams: desalination concentrate, geothermal brine, produced water. Per-species lithium (LCE), magnesium, potassium, boron with editable concentration, recovery, and price."
        keywords="brine mineral recovery, lithium from brine calculator, direct lithium extraction, desalination concentrate value, geothermal brine minerals, LCE lithium carbonate equivalent, produced water minerals, ZLD byproduct revenue"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="mb-7">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full border-2 border-primary" /> FREE TOOL · BYPRODUCT-VALUE SCREENING
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Brine Mineral &amp;<br />
            <span className="text-primary">Lithium Recovery</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            What is the byproduct worth? Estimate recoverable mineral mass and revenue from a brine stream —
            desalination concentrate, geothermal brine, or produced water — per species. Pairs with the{" "}
            <Link href="/reactor-water-sizing" className="text-primary hover:underline">Reactor Water-Cleaning Sizer</Link>{" "}
            to weigh the energy cost of ZLD against the value of what you pull out.
          </p>
        </div>

        <Section icon={Droplets} title="Brine Stream">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Volume processed</Label>
              <Input type="number" min="0" step="any" value={volume} onChange={e => setVolume(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Units</Label>
              <select value={volumeUnit} onChange={e => setVolumeUnit(e.target.value as "m3d" | "mgd")}
                className="w-full rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/60">
                <option value="m3d">m³ per day</option>
                <option value="mgd">Million US gal/day (MGD)</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Operating days/yr</Label>
              <Input type="number" min="0" max="365" step="any" value={days} onChange={e => setDays(e.target.value)} />
            </div>
          </div>
          {volumeUnit === "mgd" && (
            <p className="text-[13px] text-muted-foreground mt-2">= {r.volM3d.toLocaleString("en-US", { maximumFractionDigits: 0 })} m³/day</p>
          )}
        </Section>

        <Section icon={Gem} title="Recoverable Species">
          <div className="space-y-3">
            {species.map(x => (
              <div key={x.id} className={`rounded-xl border p-3 ${x.enabled ? "border-border bg-muted/10" : "border-border/50 bg-muted/5 opacity-60"}`}>
                <div className="flex items-center gap-2 mb-2">
                  <input type="checkbox" checked={x.enabled} onChange={e => update(x.id, "enabled", e.target.checked)}
                    className="w-4 h-4 accent-[var(--primary)]" />
                  <Input value={x.name} onChange={e => update(x.id, "name", e.target.value)}
                    className="h-8 text-sm font-semibold flex-1" />
                  <button onClick={() => removeRow(x.id)} className="text-muted-foreground hover:text-red-400 text-xs px-2">remove</button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="text-[11px] text-muted-foreground mb-0.5 block">Conc. (mg/L)</Label>
                    <Input type="number" min="0" step="any" value={x.conc} onChange={e => update(x.id, "conc", e.target.value)} className="h-8 text-sm" />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground mb-0.5 block">Recovery (%)</Label>
                    <Input type="number" min="0" max="100" step="any" value={x.recovery} onChange={e => update(x.id, "recovery", e.target.value)} className="h-8 text-sm" />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground mb-0.5 block">Price ($/tonne)</Label>
                    <Input type="number" min="0" step="any" value={x.price} onChange={e => update(x.id, "price", e.target.value)} className="h-8 text-sm" />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button onClick={addRow} className="mt-3 text-sm text-primary hover:underline">+ Add species</button>
        </Section>

        {!valid ? (
          <div className="mt-6 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-400 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            Enter a positive brine volume and enable at least one species.
          </div>
        ) : (
          <div className="mt-7 space-y-4">
            <div className="rounded-2xl border border-primary/40 bg-primary/10 px-6 py-6 text-center">
              <div className="flex items-center justify-center gap-2 text-primary mb-1">
                <DollarSign className="w-6 h-6" />
                <span className="text-4xl md:text-5xl font-display font-bold">
                  ${r.totalRevYr.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </span>
              </div>
              <p className="text-sm font-semibold text-foreground">gross recoverable value / year</p>
              <p className="text-[13px] text-muted-foreground mt-1">
                {r.totalTYr.toLocaleString("en-US", { maximumFractionDigits: 0 })} tonnes/yr recovered across {r.rows.length} species
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Per-Species Recovery</p>
              <div className="space-y-3">
                {r.rows.map(x => (
                  <div key={x.id} className="border-b border-border/40 pb-2 last:border-0 last:pb-0">
                    <div className="flex justify-between text-sm mb-0.5">
                      <span className="font-semibold text-foreground">{x.name}</span>
                      <span className="font-semibold text-primary">${x.revYr.toLocaleString("en-US", { maximumFractionDigits: 0 })}/yr</span>
                    </div>
                    <div className="text-[13px] text-muted-foreground">
                      {x.tYr.toLocaleString("en-US", { maximumFractionDigits: 1 })} tonnes/yr
                      {x.lceYr != null && <> · ≈ {x.lceYr.toLocaleString("en-US", { maximumFractionDigits: 1 })} tonnes/yr Li₂CO₃ (LCE)</>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                Gross value only — excludes capital, reagent, energy, and separation cost. Concentrations, recovery, and
                prices are screening inputs and are highly deposit- and process-specific. Enter each price on the same
                basis as its concentration (element). Lithium is the exception: concentration is elemental Li, but revenue
                is computed on the Li₂CO₃ (LCE = Li × {LCE_FACTOR}) tonnage, so enter the lithium price as $/tonne LCE.
                Classic rare-earth elements (Nd, Dy, etc.) are typically mined from ore, not brine — model those
                separately if relevant.
              </span>
            </div>

            <Link href="/reactor-water-sizing" className="flex items-center justify-center gap-1.5 text-sm text-primary hover:underline">
              Size the reactors to power this brine train <ArrowRight className="w-3.5 h-3.5" />
            </Link>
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
