import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Activity } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}loop-scaling-calculator`;

// mA = 4 + (PV - LRV) / (URV - LRV) × 16
// PV = LRV + (mA - 4) / 16 × (URV - LRV)

type Mode = "pvToMA" | "mAToPV";

export default function LoopScalingCalculator() {
  const [lrv,    setLrv]    = useState("");
  const [urv,    setUrv]    = useState("");
  const [units,  setUnits]  = useState("");
  const [mode,   setMode]   = useState<Mode>("mAToPV");
  const [maIn,   setMaIn]   = useState("");
  const [pvIn,   setPvIn]   = useState("");
  const [loRange, setLoRange] = useState("4");
  const [hiRange, setHiRange] = useState("20");

  type Result = { ma: number; pv: number; pctSpan: number; pctRange: number };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const L  = parseFloat(lrv);
    const U  = parseFloat(urv);
    const lo = parseFloat(loRange) || 4;
    const hi = parseFloat(hiRange) || 20;
    const span = hi - lo;

    if (isNaN(L) || isNaN(U))   { setError("Enter transmitter LRV and URV."); return; }
    if (U === L)                 { setError("URV and LRV cannot be equal."); return; }
    if (isNaN(lo) || isNaN(hi) || lo >= hi) { setError("Signal range must have lo < hi."); return; }

    if (mode === "mAToPV") {
      const ma = parseFloat(maIn);
      if (isNaN(ma))             { setError("Enter a loop current value."); return; }
      if (ma < lo || ma > hi)    { setError(`Current must be between ${lo} and ${hi} mA.`); return; }
      const pv = L + ((ma - lo) / span) * (U - L);
      const pctSpan  = ((ma - lo) / span) * 100;
      const pctRange = ((pv - L) / (U - L)) * 100;
      setResult({ ma, pv, pctSpan, pctRange });
    } else {
      const pv = parseFloat(pvIn);
      if (isNaN(pv)) { setError("Enter a process variable value."); return; }
      const ma = lo + ((pv - L) / (U - L)) * span;
      const pctSpan  = ((ma - lo) / span) * 100;
      const pctRange = ((pv - L) / (U - L)) * 100;
      setResult({ ma, pv, pctSpan, pctRange });
    }
  }

  const L  = parseFloat(lrv) || 0;
  const U  = parseFloat(urv) || 100;
  const lo = parseFloat(loRange) || 4;
  const hi = parseFloat(hiRange) || 20;
  const span = hi - lo;
  const tablePoints = [lo, lo + span * 0.25, lo + span * 0.5, lo + span * 0.75, hi];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "4-20mA Loop Scaling Calculator",
        "applicationCategory": "UtilitiesApplication",
        "url": canonical,
        "description": "Convert 4-20mA loop current to engineering units and back. Enter transmitter LRV and URV to calculate process variable from mA reading or mA output from process variable. Supports any signal range.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Loop Scaling Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you convert 4-20mA to engineering units?", "acceptedAnswer": { "@type": "Answer", "text": "Process Variable = LRV + ((mA − 4) / 16) × (URV − LRV). For example: a 0–500 GPM transmitter reading 12 mA: PV = 0 + ((12 − 4) / 16) × 500 = 0 + 0.5 × 500 = 250 GPM. The 4mA signal represents the LRV (low range value) and 20mA represents the URV (upper range value)." } },
          { "@type": "Question", "name": "How do you convert a process variable to 4-20mA?", "acceptedAnswer": { "@type": "Answer", "text": "mA = 4 + ((PV − LRV) / (URV − LRV)) × 16. For example: a 0–1000 PSI transmitter with process at 350 PSI: mA = 4 + (350 / 1000) × 16 = 4 + 5.6 = 9.6 mA. This is the reverse of the measurement conversion and is used when configuring transmitter ranges or verifying calibration." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="4-20mA Loop Scaling Calculator — mA to Engineering Units | Kojie"
        description="Convert 4-20mA loop current to engineering units (GPM, PSI, °C, %) and reverse. Enter LRV, URV, and mA reading — instant conversion with full span table. Part of the commercially licensed calculator bundle."
        keywords="4-20mA to engineering units, mA to process variable, loop scaling calculator, 4-20mA conversion, transmitter range scaling, mA to psi calculator"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Activity className="w-3 h-3" /> LICENSED CALCULATOR BUNDLE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Loop Scaling<br />
            <span className="text-primary">Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Convert 4-20mA to engineering units and back. Enter transmitter LRV and URV — works for
            any process variable and any signal range (4-20mA, 1-5V, 0-10V, custom).
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Transmitter Range</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">LRV (Low Range Value)</Label>
                <Input type="number" step="any" placeholder="e.g. 0"
                  value={lrv} onChange={e => setLrv(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">URV (High Range Value)</Label>
                <Input type="number" step="any" placeholder="e.g. 500"
                  value={urv} onChange={e => setUrv(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Engineering Units (optional)</Label>
                <Input type="text" placeholder="e.g. GPM, PSI, °C, %"
                  value={units} onChange={e => setUnits(e.target.value)} />
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Signal Range</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Low Signal (mA)</Label>
                <Input type="number" step="any" placeholder="4"
                  value={loRange} onChange={e => setLoRange(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">High Signal (mA)</Label>
                <Input type="number" step="any" placeholder="20"
                  value={hiRange} onChange={e => setHiRange(e.target.value)} />
              </div>
            </div>
            <p className="text-[13px] text-muted-foreground mt-1">Leave at 4/20 for standard 4-20mA. Change for 1-5V, 0-10V, or split-range configurations.</p>
          </div>

          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Conversion</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Direction</Label>
                <Select value={mode} onValueChange={v => { setMode(v as Mode); setResult(null); setError(""); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mAToPV">mA → Engineering Units</SelectItem>
                    <SelectItem value="pvToMA">Engineering Units → mA</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                {mode === "mAToPV" ? (
                  <>
                    <Label className="text-xs text-muted-foreground mb-1 block">Loop Current (mA)</Label>
                    <Input type="number" step="any" placeholder="e.g. 12.4"
                      value={maIn} onChange={e => setMaIn(e.target.value)} />
                  </>
                ) : (
                  <>
                    <Label className="text-xs text-muted-foreground mb-1 block">Process Variable {units ? `(${units})` : ""}</Label>
                    <Input type="number" step="any" placeholder="e.g. 247.5"
                      value={pvIn} onChange={e => setPvIn(e.target.value)} />
                  </>
                )}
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
            Convert →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-primary/30 bg-primary/10 px-5 py-4">
                <p className="text-[13px] text-primary uppercase tracking-wider mb-1">Loop Current</p>
                <p className="text-3xl font-bold text-primary">{result.ma.toFixed(4)} mA</p>
              </div>
              <div className="rounded-2xl border border-orange-400/30 bg-orange-400/10 px-5 py-4">
                <p className="text-[13px] text-orange-400 uppercase tracking-wider mb-1">Process Variable</p>
                <p className="text-3xl font-bold text-orange-400">{result.pv.toFixed(4)} {units}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Position in Span</p>
              <div className="relative h-3 rounded-full bg-muted/40 overflow-hidden">
                <div
                  className="absolute left-0 top-0 h-full bg-primary rounded-full transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, result.pctSpan))}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{loRange} mA / {lrv} {units}</span>
                <span className="font-semibold text-primary">{result.pctSpan.toFixed(2)}% of span</span>
                <span>{hiRange} mA / {urv} {units}</span>
              </div>
            </div>

            {lrv !== "" && urv !== "" && !isNaN(L) && !isNaN(U) && (
              <div className="rounded-2xl border border-border bg-card/60 p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Full Span Table</p>
                <div className="space-y-1">
                  <div className="grid grid-cols-3 text-[13px] text-muted-foreground uppercase tracking-wider pb-1 border-b border-border/40">
                    <span>mA</span><span className="text-center">% Span</span><span className="text-right">{units || "PV"}</span>
                  </div>
                  {tablePoints.map(ma => {
                    const pv = L + ((ma - lo) / span) * (U - L);
                    const active = Math.abs(ma - result.ma) < 0.0001;
                    return (
                      <div key={ma} className={`grid grid-cols-3 text-sm py-0.5 ${active ? "text-primary font-semibold" : "text-foreground"}`}>
                        <span>{ma.toFixed(2)} mA</span>
                        <span className="text-center">{(((ma - lo) / span) * 100).toFixed(1)}%</span>
                        <span className="text-right">{pv.toFixed(4)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Formula: PV = LRV + ((mA − {loRange}) / {span}) × (URV − LRV) · Reverse: mA = {loRange} + ((PV − LRV) / (URV − LRV)) × {span}. For elevated zero ranges (e.g. 50–150 PSI), LRV and URV can be any values — including negative.
            </div>
          </div>
        )}
      </div>
    </>
  );
}
