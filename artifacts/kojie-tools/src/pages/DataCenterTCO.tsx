import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, DollarSign } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}data-center-tco`;

export default function DataCenterTCO() {
  const [capex,      setCapex]      = useState("");
  const [itKw,       setItKw]       = useState("");
  const [pue,        setPue]        = useState("1.5");
  const [rateUsd,    setRateUsd]    = useState("0.10");
  const [staffCost,  setStaffCost]  = useState("");
  const [maintPct,   setMaintPct]   = useState("3");
  const [years,      setYears]      = useState("5");

  type YearRow = { yr: number; energy: number; maintenance: number; staff: number; depreciation: number; total: number };
  const [result, setResult] = useState<null | {
    rows: YearRow[]; grandTotal: number; costPerKw: number; costPerKwh: number; annualEnergy: number;
  }>(null);
  const [error, setError] = useState("");

  function calculate() {
    setError(""); setResult(null);
    const cap     = parseFloat(capex)     || 0;
    const it      = parseFloat(itKw);
    const pueVal  = parseFloat(pue);
    const rate    = parseFloat(rateUsd);
    const staff   = parseFloat(staffCost) || 0;
    const maint   = parseFloat(maintPct)  / 100;
    const yrs     = parseInt(years)       || 5;

    if (!it || it <= 0)      { setError("Enter a positive IT load."); return; }
    if (pueVal < 1)          { setError("PUE must be 1.0 or higher."); return; }
    if (!rate || rate <= 0)  { setError("Enter a valid electricity rate."); return; }
    if (yrs < 1 || yrs > 20) { setError("Years must be between 1 and 20."); return; }

    const totalFacilityKw  = it * pueVal;
    const annualKwh        = totalFacilityKw * 8_760;
    const annualEnergy     = annualKwh * rate;
    const annualMaint      = cap * maint;
    const depreciation     = cap > 0 ? cap / yrs : 0;

    const rows: YearRow[] = [];
    let grand = 0;
    for (let yr = 1; yr <= yrs; yr++) {
      const row: YearRow = {
        yr,
        energy:      annualEnergy,
        maintenance: annualMaint,
        staff:       staff,
        depreciation,
        total:       annualEnergy + annualMaint + staff + depreciation,
      };
      rows.push(row);
      grand += row.total;
    }

    const costPerKw  = grand / (it * yrs);
    const costPerKwh = grand / (it * 8_760 * yrs);

    setResult({ rows, grandTotal: grand, costPerKw, costPerKwh, annualEnergy });
  }

  const fmt = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Data Center TCO Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate 5-year data center total cost of ownership (TCO). Includes energy cost at PUE, maintenance, staffing, and depreciation — with cost per kW and cost per kWh delivered.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Data Center TCO Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is included in data center TCO?", "acceptedAnswer": { "@type": "Answer", "text": "Data center total cost of ownership (TCO) includes: capital expenditure (CapEx) for infrastructure — UPS, cooling, generators, PDUs, raised floor, fire suppression; energy cost (IT load × PUE × electricity rate × hours); maintenance (typically 2–4% of CapEx per year); staffing (data center technicians and facilities management); and depreciation of capital assets over the analysis period." } },
          { "@type": "Question", "name": "What is a typical data center cost per kW?", "acceptedAnswer": { "@type": "Answer", "text": "Colocation pricing for enterprise data centers typically ranges from $150–$500/month per kW of IT load, or $1,800–$6,000/kW/year. Built-to-suit enterprise data centers with CapEx of $10–15M per MW of IT capacity typically have a 5-year TCO of $3,000–$6,000 per kW of IT load when all energy, staffing, and maintenance costs are included." } },
          { "@type": "Question", "name": "How does PUE affect data center TCO?", "acceptedAnswer": { "@type": "Answer", "text": "PUE directly multiplies the IT energy cost — a PUE of 2.0 doubles the energy bill compared to a PUE of 1.0. For a 500 kW IT load at $0.10/kWh, reducing PUE from 2.0 to 1.5 saves $219,000/year in energy costs — over $1 million in 5-year TCO. Improving PUE is typically the highest-ROI investment in data center efficiency." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Data Center TCO Calculator | Kojie"
        description="Calculate data center 5-year total cost of ownership (TCO). Energy at PUE, maintenance, staffing, depreciation — with cost per kW and per kWh delivered. Free, no login."
        keywords="data center TCO calculator, total cost of ownership data center, data center cost per kW, data center 5 year cost, colocation vs build TCO"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <DollarSign className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Data Center<br />
            <span className="text-primary">TCO Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Calculate N-year total cost of ownership — energy at your PUE, maintenance, staffing,
            and depreciation — with cost per kW and cost per kWh delivered to IT equipment.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Total CapEx ($)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 5000000"
                value={capex} onChange={e => setCapex(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">UPS, cooling, generator, PDUs, raised floor, buildout. Leave blank if OpEx only.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">IT Equipment Load (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 500"
                value={itKw} onChange={e => setItKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Servers, storage, networking power draw.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">PUE</Label>
              <Input type="number" min="1" step="0.01" placeholder="e.g. 1.5"
                value={pue} onChange={e => setPue(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Use the PUE Calculator if you don't know your current PUE.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Electricity Rate ($/kWh)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 0.10"
                value={rateUsd} onChange={e => setRateUsd(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Blended rate from utility bill.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Annual Staff Cost ($)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 150000"
                value={staffCost} onChange={e => setStaffCost(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">DC technicians + facilities management.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Maintenance Rate (% of CapEx/yr)</Label>
              <Input type="number" min="0" max="20" step="0.5" placeholder="e.g. 3"
                value={maintPct} onChange={e => setMaintPct(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Typical: 2–4% for UPS + cooling + generator.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Analysis Period (years)</Label>
              <Input type="number" min="1" max="20" step="1" placeholder="e.g. 5"
                value={years} onChange={e => setYears(e.target.value)} />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate TCO →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">{years}-Year Total Cost of Ownership</p>
              <div className="flex flex-wrap gap-8">
                <div>
                  <div className="text-2xl font-bold text-primary">{fmt(result.grandTotal)}</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Total {years}-yr TCO</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground">{fmt(result.costPerKw)}</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Per kW-year of IT load</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground">${result.costPerKwh.toFixed(4)}</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Per kWh delivered to IT</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 overflow-hidden">
              <div className="px-5 pt-4 pb-2">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Year-by-Year Breakdown</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      {["Year", "Energy", "Maintenance", "Staff", "Depreciation", "Total"].map(h => (
                        <th key={h} className="px-4 py-2 text-left text-muted-foreground font-mono uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map(r => (
                      <tr key={r.yr} className="border-b border-border/50 hover:bg-muted/20">
                        <td className="px-4 py-2 font-semibold text-foreground">Yr {r.yr}</td>
                        <td className="px-4 py-2 text-muted-foreground">{fmt(r.energy)}</td>
                        <td className="px-4 py-2 text-muted-foreground">{fmt(r.maintenance)}</td>
                        <td className="px-4 py-2 text-muted-foreground">{fmt(r.staff)}</td>
                        <td className="px-4 py-2 text-muted-foreground">{fmt(r.depreciation)}</td>
                        <td className="px-4 py-2 font-semibold text-foreground">{fmt(r.total)}</td>
                      </tr>
                    ))}
                    <tr className="bg-muted/30">
                      <td className="px-4 py-2 font-bold text-foreground">Total</td>
                      <td className="px-4 py-2 font-semibold text-foreground">{fmt(result.rows.reduce((a, r) => a + r.energy, 0))}</td>
                      <td className="px-4 py-2 font-semibold text-foreground">{fmt(result.rows.reduce((a, r) => a + r.maintenance, 0))}</td>
                      <td className="px-4 py-2 font-semibold text-foreground">{fmt(result.rows.reduce((a, r) => a + r.staff, 0))}</td>
                      <td className="px-4 py-2 font-semibold text-foreground">{fmt(result.rows.reduce((a, r) => a + r.depreciation, 0))}</td>
                      <td className="px-4 py-2 font-bold text-primary">{fmt(result.grandTotal)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Annual energy = IT load × PUE × 8,760 hrs × rate = {fmt(result.annualEnergy)}/yr. Depreciation uses straight-line over the analysis period. Does not include network connectivity, colocation fees, or real estate costs.
            </div>
          </div>
        )}
      </div>
    </>
  );
}
