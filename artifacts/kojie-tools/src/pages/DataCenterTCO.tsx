import { useState, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, DollarSign, Zap, Loader2, TrendingUp } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}data-center-tco`;
const API = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

const US_STATES = [
  ["US","National Avg"],["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],
  ["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],
  ["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],
  ["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],
  ["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],
  ["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],
  ["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],
  ["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],
  ["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],
  ["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],
];

export default function DataCenterTCO() {
  const [capex,      setCapex]      = useState("");
  const [itKw,       setItKw]       = useState("");
  const [pue,        setPue]        = useState("1.5");
  const [rateUsd,    setRateUsd]    = useState("0.10");
  const [staffCost,  setStaffCost]  = useState("");
  const [maintPct,   setMaintPct]   = useState("3");
  const [years,      setYears]      = useState("5");

  const [eiaState,   setEiaState]   = useState("TX");
  const [eiaSector,  setEiaSector]  = useState("commercial");
  const [eiaLoading, setEiaLoading] = useState(false);
  const [eiaInfo,    setEiaInfo]    = useState<{ period: string; state: string; sector: string } | null>(null);
  const [eiaError,   setEiaError]   = useState("");

  const [fredData, setFredData] = useState<{
    ppi: { value: number; yoyChangePct: number; date: string } | null;
    treasury10yr: { value: number; date: string } | null;
  } | null>(null);

  useEffect(() => {
    fetch(`${API()}/fred/indicators`)
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j && !j.error) setFredData({ ppi: j.ppi ?? null, treasury10yr: j.treasury10yr ?? null }); })
      .catch(() => {});
  }, []);

  type YearRow = { yr: number; energy: number; maintenance: number; staff: number; depreciation: number; total: number };
  const [result, setResult] = useState<null | {
    rows: YearRow[]; grandTotal: number; costPerKw: number; costPerKwh: number; annualEnergy: number;
  }>(null);
  const [error, setError] = useState("");

  async function loadLiveRate() {
    setEiaLoading(true); setEiaError(""); setEiaInfo(null);
    try {
      const r = await fetch(`${API()}/eia/electricity-rate?state=${eiaState}&sector=${eiaSector}`);
      const json = await r.json();
      if (!r.ok) {
        if (json.fallback_rate_usd_per_kwh) {
          setEiaError(`EIA API key not configured. Using fallback rate $${json.fallback_rate_usd_per_kwh}/kWh. ${json.message}`);
          setRateUsd(String(json.fallback_rate_usd_per_kwh));
        } else {
          setEiaError(json.message ?? json.error ?? "EIA lookup failed");
        }
        return;
      }
      setRateUsd(json.price_usd_per_kwh.toFixed(4));
      setEiaInfo({ period: json.period, state: json.statename ?? json.state, sector: eiaSector });
    } catch (e: any) {
      setEiaError("Could not reach EIA API — check network");
    } finally {
      setEiaLoading(false);
    }
  }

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
        "description": "Calculate data center total cost of ownership (TCO) with live EIA electricity rates by state. Includes energy cost at PUE, maintenance, staffing, and depreciation.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Data Center TCO Calculator", "item": canonical },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Data Center TCO Calculator | Live EIA Electricity Rates | Kojie"
        description="Calculate data center N-year total cost of ownership with live EIA electricity rates by US state. Energy at PUE, maintenance, staffing, depreciation — cost per kW and kWh."
        keywords="data center TCO calculator, total cost of ownership data center, data center cost per kW, EIA electricity rates data center"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <nav className="text-xs text-muted-foreground mb-3 flex items-center gap-1.5">
            <span>DATA CENTER</span><span className="opacity-40">/</span><span>ECONOMICS</span>
          </nav>
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <DollarSign className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Data Center<br />
            <span className="text-primary">TCO Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            N-year total cost of ownership — energy at your PUE, maintenance, staffing, and depreciation.
            Pull live commercial electricity rates by US state from EIA.
          </p>
        </div>

        {/* ── Live EIA Rate Panel ── */}
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 mb-5">
          <div className="flex items-center gap-2 mb-3">
            <Zap size={14} className="text-primary" />
            <p className="text-xs font-semibold text-primary tracking-widest">LIVE EIA ELECTRICITY RATE</p>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">State</label>
              <select value={eiaState} onChange={e => setEiaState(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-primary">
                {US_STATES.map(([code, name]) => (
                  <option key={code} value={code}>{code} — {name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Sector</label>
              <select value={eiaSector} onChange={e => setEiaSector(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-primary">
                <option value="commercial">Commercial</option>
                <option value="industrial">Industrial</option>
                <option value="residential">Residential</option>
              </select>
            </div>
            <div className="flex items-end">
              <button onClick={loadLiveRate} disabled={eiaLoading}
                className="w-full flex items-center justify-center gap-1.5 bg-primary text-black text-sm font-semibold py-1.5 px-3 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-60">
                {eiaLoading ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                {eiaLoading ? "Loading…" : "Load Rate"}
              </button>
            </div>
          </div>
          {eiaInfo && (
            <p className="text-xs text-emerald-400">
              EIA rate loaded for {eiaInfo.state} ({eiaInfo.sector}) — {eiaInfo.period}. Rate applied below.
            </p>
          )}
          {eiaError && (
            <p className="text-xs text-yellow-400">{eiaError}</p>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            Source: EIA Retail Electricity Sales (Form EIA-861). Requires{" "}
            <a href="https://www.eia.gov/opendata/register.php" target="_blank" rel="noopener noreferrer"
              className="text-primary hover:underline">EIA_API_KEY ↗</a>{" "}
            environment variable (free registration).
          </p>
        </div>

        {/* ── FRED Economic Context Banner ── */}
        {fredData && (fredData.ppi || fredData.treasury10yr) && (
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 mb-1">
            <div className="flex items-center gap-2 mb-1.5">
              <TrendingUp size={12} className="text-amber-400" />
              <p className="text-[13px] font-semibold text-amber-400 tracking-widest">FRED — COST ESCALATION CONTEXT</p>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              {fredData.ppi && (
                <span>
                  PPI (Producer Price Index):{" "}
                  <strong className={fredData.ppi.yoyChangePct > 5 ? "text-red-400" : fredData.ppi.yoyChangePct > 2 ? "text-yellow-400" : "text-emerald-400"}>
                    +{fredData.ppi.yoyChangePct.toFixed(1)}% YoY
                  </strong>{" "}
                  <span className="text-[13px] opacity-60">({fredData.ppi.date})</span>
                </span>
              )}
              {fredData.treasury10yr && (
                <span>
                  10-yr Treasury:{" "}
                  <strong className="text-foreground">{fredData.treasury10yr.value.toFixed(2)}%</strong>{" "}
                  <span className="text-[13px] opacity-60">({fredData.treasury10yr.date})</span>
                </span>
              )}
            </div>
            {fredData.ppi && (
              <p className="text-[13px] text-muted-foreground/70 mt-1.5">
                Escalation context: At +{fredData.ppi.yoyChangePct.toFixed(1)}% PPI, hardware and maintenance costs are rising above typical budget assumptions — consider applying an annual escalation factor to maintenance % in multi-year projections.
              </p>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Total CapEx ($)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 5000000"
                value={capex} onChange={e => setCapex(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">UPS, cooling, generator, PDUs, raised floor, buildout. Leave blank if OpEx only.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">IT Equipment Load (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 500"
                value={itKw} onChange={e => setItKw(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Servers, storage, networking power draw.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">PUE</Label>
              <Input type="number" min="1" step="0.01" placeholder="e.g. 1.5"
                value={pue} onChange={e => setPue(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Use the PUE Calculator if you don't know your current PUE.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">
                Electricity Rate ($/kWh)
                {eiaInfo && <span className="ml-2 text-emerald-400 text-[13px]">· EIA live rate</span>}
              </Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 0.10"
                value={rateUsd} onChange={e => { setRateUsd(e.target.value); setEiaInfo(null); }} />
              <p className="text-[13px] text-muted-foreground mt-1">Blended rate from utility bill, or load live rate above.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Annual Staff Cost ($)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 150000"
                value={staffCost} onChange={e => setStaffCost(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">DC technicians + facilities management.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Maintenance Rate (% of CapEx/yr)</Label>
              <Input type="number" min="0" max="20" step="0.5" placeholder="e.g. 3"
                value={maintPct} onChange={e => setMaintPct(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Typical: 2–4% for UPS + cooling + generator.</p>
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
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Total {years}-yr TCO</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground">{fmt(result.costPerKw)}</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Per kW-year of IT load</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground">${result.costPerKwh.toFixed(4)}</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Per kWh delivered to IT</div>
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
