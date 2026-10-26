import { useState, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, DollarSign, TrendingUp, Loader2, RefreshCw } from "lucide-react";

const BASE    = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}labor-rate-calculator`;
const API_BASE  = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

type FredData = {
  cpi?:    { value: number; yoyChangePct: number; date: string };
  fedFunds?: { value: number; date: string };
  treasury10yr?: { value: number; date: string };
  ppi?:    { value: number; date: string };
};

export default function LaborRateCalculator() {
  const [wage,        setWage]        = useState("");
  const [ficaPct,     setFicaPct]     = useState("7.65");

  const [fredData,    setFredData]    = useState<FredData | null>(null);
  const [fredLoading, setFredLoading] = useState(false);
  const [fredError,   setFredError]   = useState("");

  useEffect(() => { loadFred(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadFred() {
    setFredLoading(true); setFredError("");
    try {
      const r = await fetch(`${API_BASE()}/fred/indicators`);
      if (!r.ok) throw new Error("FRED unavailable");
      const json = await r.json();
      setFredData({
        cpi:          json.cpi ? { value: json.cpi.value, yoyChangePct: json.cpi.yoyChangePct, date: json.cpi.date } : undefined,
        fedFunds:     json.fedFunds ? { value: json.fedFunds.value, date: json.fedFunds.date } : undefined,
        treasury10yr: json.treasury10yr ? { value: json.treasury10yr.value, date: json.treasury10yr.date } : undefined,
        ppi:          json.ppi ? { value: json.ppi.value, date: json.ppi.date } : undefined,
      });
    } catch {
      setFredError("Live economic data unavailable — using default rates.");
    } finally {
      setFredLoading(false);
    }
  }
  const [fuiPct,      setFuiPct]      = useState("0.60");
  const [suiPct,      setSuiPct]      = useState("2.70");
  const [healthHr,    setHealthHr]    = useState("");
  const [retirePct,   setRetirePct]   = useState("3.0");
  const [wcPct,       setWcPct]       = useState("5.0");
  const [glPct,       setGlPct]       = useState("1.5");
  const [overheadPct, setOverheadPct] = useState("15");
  const [profitPct,   setProfitPct]   = useState("10");

  type Result = {
    wage: number;
    payrollTax: number; health: number; retirement: number;
    wc: number; gl: number;
    totalBurden: number; burdenedRate: number; burdenPct: number;
    overhead: number; profit: number;
    billingRate: number; markupOverWage: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const w     = parseFloat(wage);
    const fica  = parseFloat(ficaPct)     / 100;
    const fui   = parseFloat(fuiPct)      / 100;
    const sui   = parseFloat(suiPct)      / 100;
    const hlth  = parseFloat(healthHr)    || 0;
    const ret   = parseFloat(retirePct)   / 100;
    const wc    = parseFloat(wcPct)       / 100;
    const gl    = parseFloat(glPct)       / 100;
    const oh    = parseFloat(overheadPct) / 100;
    const prof  = parseFloat(profitPct)   / 100;

    if (!w || w <= 0) { setError("Enter a positive base wage."); return; }

    const payrollTax  = w * (fica + fui + sui);
    const health      = hlth;
    const retirement  = w * ret;
    const wcCost      = w * wc;
    const glCost      = w * gl;

    const totalBurden  = payrollTax + health + retirement + wcCost + glCost;
    const burdenedRate = w + totalBurden;
    const burdenPct    = (totalBurden / w) * 100;

    const overheadCost = burdenedRate * oh;
    const preBilling   = burdenedRate + overheadCost;
    const profitCost   = preBilling * prof;
    const billingRate  = preBilling + profitCost;
    const markupOverWage = ((billingRate / w) - 1) * 100;

    setResult({
      wage: w, payrollTax, health, retirement, wc: wcCost, gl: glCost,
      totalBurden, burdenedRate, burdenPct, overhead: overheadCost,
      profit: profitCost, billingRate, markupOverWage,
    });
  }

  const fmt = (n: number) => `$${n.toFixed(2)}/hr`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Labor Rate Burden Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate fully burdened labor rate and billing rate from base wage. Includes payroll taxes (FICA, FUTA, SUTA), health insurance, retirement match, workers comp, general liability, overhead, and profit markup.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Labor Rate Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is a fully burdened labor rate?", "acceptedAnswer": { "@type": "Answer", "text": "A fully burdened labor rate adds all employer costs on top of base wage: payroll taxes (FICA 7.65%, FUTA 0.6%, SUTA varies by state), health insurance, retirement match, workers compensation insurance, and general liability insurance. The burdened rate is what an hour of labor actually costs before overhead and profit." } },
          { "@type": "Question", "name": "What is a typical labor burden percentage?", "acceptedAnswer": { "@type": "Answer", "text": "Labor burden typically runs 25–45% above base wage for most industrial and construction trades. A radiation protection surveyor earning $35/hr base might carry $12–16/hr in burden costs, for a burdened rate of $47–51/hr. Adding 15% overhead and 10% profit yields a billing rate of approximately $60–65/hr." } },
          { "@type": "Question", "name": "What is the difference between burdened rate and billing rate?", "acceptedAnswer": { "@type": "Answer", "text": "Burdened rate = base wage + all direct employer costs (payroll taxes, benefits, insurance). Billing rate = burdened rate + company overhead allocation + profit markup. Burdened rate is the internal cost floor. Billing rate is what you charge the client. The difference between them covers your company's operating expenses and profit." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Labor Rate Burden Calculator | Kojie"
        description="Calculate fully burdened labor rate and billing rate. FICA, FUTA, SUTA, workers comp, health insurance, retirement, overhead, and profit — all in one step. Part of the commercially licensed calculator bundle."
        keywords="labor rate burden calculator, fully burdened rate calculator, labor burden percentage, billing rate calculator, workers comp burden, payroll tax burden"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <DollarSign className="w-3 h-3" /> LICENSED CALCULATOR BUNDLE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Labor Rate<br />
            <span className="text-primary">Burden Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Enter base wage and all employer costs to calculate the fully burdened rate and client
            billing rate — with a breakdown of every component from FICA to profit margin.
          </p>
        </div>

        {/* ── FRED Live Economic Banner ─────────────────────────────────────── */}
        {(fredData || fredLoading || fredError) && (
          <div className="rounded-xl border border-orange-400/20 bg-orange-400/5 px-4 py-3 mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-orange-400 uppercase tracking-widest flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3" /> Live Economic Data · FRED / St. Louis Fed
              </span>
              <button onClick={loadFred} className="text-muted-foreground hover:text-orange-400 transition-colors" title="Refresh FRED data">
                {fredLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              </button>
            </div>
            {fredError && <p className="text-xs text-muted-foreground">{fredError}</p>}
            {fredData && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {fredData.cpi && (
                  <div className="text-center">
                    <p className="text-[13px] text-muted-foreground uppercase tracking-wider">CPI Inflation (YoY)</p>
                    <p className={`text-lg font-bold ${fredData.cpi.yoyChangePct > 4 ? "text-orange-400" : fredData.cpi.yoyChangePct > 2 ? "text-yellow-400" : "text-orange-400"}`}>
                      {fredData.cpi.yoyChangePct > 0 ? "+" : ""}{fredData.cpi.yoyChangePct.toFixed(1)}%
                    </p>
                    <p className="text-[13px] text-muted-foreground">{fredData.cpi.date}</p>
                  </div>
                )}
                {fredData.fedFunds && (
                  <div className="text-center">
                    <p className="text-[13px] text-muted-foreground uppercase tracking-wider">Fed Funds Rate</p>
                    <p className="text-lg font-bold text-foreground">{fredData.fedFunds.value.toFixed(2)}%</p>
                    <p className="text-[13px] text-muted-foreground">{fredData.fedFunds.date}</p>
                  </div>
                )}
                {fredData.treasury10yr && (
                  <div className="text-center">
                    <p className="text-[13px] text-muted-foreground uppercase tracking-wider">10-Yr Treasury</p>
                    <p className="text-lg font-bold text-foreground">{fredData.treasury10yr.value.toFixed(2)}%</p>
                    <p className="text-[13px] text-muted-foreground">{fredData.treasury10yr.date}</p>
                  </div>
                )}
                {fredData.ppi && (
                  <div className="text-center">
                    <p className="text-[13px] text-muted-foreground uppercase tracking-wider">PPI Index</p>
                    <p className="text-lg font-bold text-foreground">{fredData.ppi.value.toFixed(1)}</p>
                    <p className="text-[13px] text-muted-foreground">{fredData.ppi.date}</p>
                  </div>
                )}
              </div>
            )}
            {fredData?.cpi && (
              <p className="text-[13px] text-muted-foreground mt-2 border-t border-border/40 pt-2">
                ℹ Inflation context: At {fredData.cpi.yoyChangePct.toFixed(1)}% CPI, a $35/hr wage from 2 years ago has lost ~${(35 * fredData.cpi.yoyChangePct / 100 * 2).toFixed(2)}/hr in real purchasing power. Consider escalating base wages to maintain competitive bids.
              </p>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Base Hourly Wage ($/hr)</Label>
            <Input type="number" min="0" step="any" placeholder="e.g. 35.00"
              value={wage} onChange={e => setWage(e.target.value)} />
          </div>

          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Payroll Taxes</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">FICA (Social Security + Medicare %)</Label>
                <Input type="number" min="0" step="any" placeholder="7.65"
                  value={ficaPct} onChange={e => setFicaPct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Fixed at 7.65% (6.2% SS + 1.45% Medicare).</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">FUTA (Federal Unemployment %)</Label>
                <Input type="number" min="0" step="any" placeholder="0.60"
                  value={fuiPct} onChange={e => setFuiPct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Typically 0.6% on first $7,000 wages.</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">SUTA (State Unemployment %)</Label>
                <Input type="number" min="0" step="any" placeholder="2.70"
                  value={suiPct} onChange={e => setSuiPct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Varies by state and experience rating.</p>
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Benefits & Insurance</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Health Insurance ($/hr)</Label>
                <Input type="number" min="0" step="any" placeholder="e.g. 4.00"
                  value={healthHr} onChange={e => setHealthHr(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Employer share ÷ 2080 hrs/yr.</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Retirement Match (%)</Label>
                <Input type="number" min="0" step="any" placeholder="3.0"
                  value={retirePct} onChange={e => setRetirePct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">% of wage matched to 401k/SIMPLE IRA.</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Workers Comp Rate (%)</Label>
                <Input type="number" min="0" step="any" placeholder="5.0"
                  value={wcPct} onChange={e => setWcPct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Varies by trade class code and state. Rad workers: 3–8%.</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">General Liability (%)</Label>
                <Input type="number" min="0" step="any" placeholder="1.5"
                  value={glPct} onChange={e => setGlPct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">GL insurance as % of payroll.</p>
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Overhead & Profit</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Overhead (%)</Label>
                <Input type="number" min="0" step="any" placeholder="15"
                  value={overheadPct} onChange={e => setOverheadPct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Office, tools, vehicle, indirect labor allocation.</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Profit Margin (%)</Label>
                <Input type="number" min="0" step="any" placeholder="10"
                  value={profitPct} onChange={e => setProfitPct(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Applied to burdened + overhead cost.</p>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Billing Rate →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-2xl border border-border bg-card/60 px-4 py-4 text-center">
                <p className="text-[13px] text-muted-foreground uppercase tracking-wider mb-1">Base Wage</p>
                <p className="text-xl font-bold text-foreground">{fmt(result.wage)}</p>
              </div>
              <div className="rounded-2xl border border-orange-400/30 bg-orange-400/10 px-4 py-4 text-center">
                <p className="text-[13px] text-orange-400 uppercase tracking-wider mb-1">Burdened Rate</p>
                <p className="text-xl font-bold text-orange-400">{fmt(result.burdenedRate)}</p>
                <p className="text-[13px] text-muted-foreground">+{result.burdenPct.toFixed(1)}% burden</p>
              </div>
              <div className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-4 text-center">
                <p className="text-[13px] text-primary uppercase tracking-wider mb-1">Billing Rate</p>
                <p className="text-xl font-bold text-primary">{fmt(result.billingRate)}</p>
                <p className="text-[13px] text-muted-foreground">+{result.markupOverWage.toFixed(1)}% over wage</p>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Full Rate Build-Up</p>
              <BRow label="Base wage"                  value={fmt(result.wage)}       />
              <BRow label="FICA / FUTA / SUTA"         value={`+ ${fmt(result.payrollTax)}`} />
              <BRow label="Health insurance"           value={`+ ${fmt(result.health)}`}     />
              <BRow label="Retirement match"           value={`+ ${fmt(result.retirement)}`} />
              <BRow label="Workers compensation"       value={`+ ${fmt(result.wc)}`}         />
              <BRow label="General liability"          value={`+ ${fmt(result.gl)}`}         />
              <div className="border-t border-border pt-2 mt-1">
                <BRow label="Fully burdened rate"      value={fmt(result.burdenedRate)} bold />
              </div>
              <BRow label={`Overhead (${overheadPct}%)`} value={`+ ${fmt(result.overhead)}`} />
              <BRow label={`Profit margin (${profitPct}%)`} value={`+ ${fmt(result.profit)}`} />
              <div className="border-t border-border pt-2 mt-1">
                <BRow label="Client billing rate"      value={fmt(result.billingRate)} bold primary />
              </div>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Annual rates: base wage × 2,080 hrs = ${(result.wage * 2080).toLocaleString("en-US",{maximumFractionDigits:0})}/yr · billing rate × 2,080 hrs = ${(result.billingRate * 2080).toLocaleString("en-US",{maximumFractionDigits:0})}/yr (billable hours). SUTA applies only on wages up to state wage base — effective rate is lower for high earners.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function BRow({ label, value, bold, primary }: { label: string; value: string; bold?: boolean; primary?: boolean }) {
  return (
    <div className="flex justify-between text-sm">
      <span className={bold ? "font-semibold text-foreground" : "text-muted-foreground"}>{label}</span>
      <span className={`font-semibold ${primary ? "text-primary" : bold ? "text-foreground" : "text-foreground"}`}>{value}</span>
    </div>
  );
}
