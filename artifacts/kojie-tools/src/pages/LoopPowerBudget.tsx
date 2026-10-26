import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, CheckCircle, XCircle, Cpu } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}loop-power-budget`;

// Resistance per 1000 ft for common cable gauges (Ω/1000ft × 2 for loop — already includes both conductors)
const CABLE_SPECS: Record<string, number> = {
  "22 AWG (loop pair)": 32.4,
  "20 AWG (loop pair)": 20.4,
  "18 AWG (loop pair)": 12.8,
  "16 AWG (loop pair)": 8.05,
  "14 AWG (loop pair)": 5.06,
};

export default function LoopPowerBudget() {
  const [supplyV,      setSupplyV]      = useState("24");
  const [txMinV,       setTxMinV]       = useState("12");
  const [barrierDrop,  setBarrierDrop]  = useState("0");
  const [rxResist,     setRxResist]     = useState("250");
  const [cableGauge,   setCableGauge]   = useState("22 AWG (loop pair)");
  const [cableFt,      setCableFt]      = useState("");

  type Result = {
    maxLoopR: number; cableR: number; totalFixed: number; availCableR: number;
    voltAtTx4: number; voltAtTx20: number; compliance4: boolean; compliance20: boolean;
    maxDistFt: number; margin: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const Vs     = parseFloat(supplyV);
    const Vtx    = parseFloat(txMinV);
    const Vbar   = parseFloat(barrierDrop)  || 0;
    const Rrx    = parseFloat(rxResist)     || 0;
    const ft     = parseFloat(cableFt)      || 0;
    const R1000  = CABLE_SPECS[cableGauge];

    if (!Vs || Vs <= 0)  { setError("Enter a positive supply voltage."); return; }
    if (!Vtx || Vtx <= 0){ setError("Enter a positive transmitter minimum voltage."); return; }
    if (Vtx >= Vs)        { setError("Transmitter minimum voltage must be less than supply voltage."); return; }

    // Max total loop resistance at 20mA: (Vs - Vtx - Vbar) / 0.020
    const maxLoopR = (Vs - Vtx - Vbar) / 0.020;

    // Cable resistance for entered distance
    const cableR   = ft > 0 ? (R1000 / 1000) * ft : 0;
    const totalFixed = Rrx + cableR;

    // Available resistance for cable (if user didn't enter cable ft yet)
    const availCableR = maxLoopR - Rrx - Vbar / 0.020;

    // Voltage at transmitter at 4mA and 20mA
    const voltAtTx20 = Vs - 0.020 * totalFixed - Vbar;
    const voltAtTx4  = Vs - 0.004 * totalFixed - Vbar;

    const compliance20 = voltAtTx20 >= Vtx;
    const compliance4  = voltAtTx4 >= Vtx;

    // Max cable distance
    const maxCableR  = maxLoopR - Rrx;
    const maxDistFt  = maxCableR > 0 ? (maxCableR / R1000) * 1000 : 0;

    // Margin at 20mA with entered cable
    const margin = voltAtTx20 - Vtx;

    setResult({ maxLoopR, cableR, totalFixed, availCableR, voltAtTx4, voltAtTx20, compliance4, compliance20, maxDistFt, margin });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "4-20mA Loop Power Budget Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate 4-20mA current loop power budget. Checks transmitter compliance voltage at 4mA and 20mA, calculates maximum cable distance for any wire gauge, and accounts for IS barriers and receiver resistance.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "4-20mA Loop Power Budget", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you calculate 4-20mA loop power budget?", "acceptedAnswer": { "@type": "Answer", "text": "Maximum loop resistance = (Supply voltage - Transmitter minimum compliance voltage - IS barrier voltage drop) ÷ 0.020 A. The transmitter compliance voltage is the minimum voltage the transmitter needs to operate correctly at 20mA. Any resistance in the loop (cable, receiver, IS barrier) must fit within this budget." } },
          { "@type": "Question", "name": "What is the maximum cable length for a 4-20mA loop?", "acceptedAnswer": { "@type": "Answer", "text": "For a 24VDC supply, 12V transmitter compliance, 250Ω receiver, 22 AWG cable: max loop resistance = (24-12)/0.020 = 600Ω. Cable resistance budget = 600 - 250 = 350Ω. At 32.4Ω/1000ft for 22 AWG loop pair, max distance = (350/32.4) × 1000 = ~10,800 feet. Most industrial 4-20mA installations easily reach 1,000–3,000 feet on 24VDC." } },
          { "@type": "Question", "name": "Why does a 4-20mA loop need a minimum of 4mA?", "acceptedAnswer": { "@type": "Answer", "text": "The 4mA offset in the 4-20mA standard serves as loop power for 2-wire transmitters and enables wire-break detection. A 0mA signal is indistinguishable from a broken wire, while a 4mA zero signal is clearly distinguishable from a fault. The 4mA floor also powers the transmitter electronics in a 2-wire (loop-powered) configuration without a separate power supply." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="4-20mA Loop Power Budget Calculator | Kojie"
        description="Calculate 4-20mA current loop power budget, transmitter compliance voltage at 4mA and 20mA, and maximum cable distance for any wire gauge. For nuclear facility and industrial instrumentation. Part of the commercially licensed calculator bundle."
        keywords="4-20mA loop calculator, loop power budget, transmitter compliance voltage, 4-20mA cable length, IS barrier loop, current loop design"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Cpu className="w-3 h-3" /> LICENSED CALCULATOR BUNDLE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            4–20mA Loop<br />
            <span className="text-primary">Power Budget Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Calculate maximum loop resistance, transmitter compliance at 4mA and 20mA, and maximum
            cable distance. Accounts for IS barriers, receiver resistance, and cable gauge.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Loop Supply Voltage (V)</Label>
              <Input type="number" min="0" step="any" placeholder="24"
                value={supplyV} onChange={e => setSupplyV(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Typically 24 VDC. Check DCS/PLC output card spec.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Transmitter Min. Compliance Voltage (V)</Label>
              <Input type="number" min="0" step="any" placeholder="12"
                value={txMinV} onChange={e => setTxMinV(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Minimum voltage at transmitter terminals for correct operation. Check datasheet (typically 10–15V).</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">IS Barrier / Isolator Voltage Drop (V)</Label>
              <Input type="number" min="0" step="any" placeholder="0"
                value={barrierDrop} onChange={e => setBarrierDrop(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Zener barrier: typically 8–9V drop. Galvanic isolator: 0V (adds resistance instead). Leave 0 if no barrier.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Receiver / Input Card Resistance (Ω)</Label>
              <Input type="number" min="0" step="any" placeholder="250"
                value={rxResist} onChange={e => setRxResist(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">250Ω = standard HART-compatible input. Check PLC/DCS I/O card spec.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Cable Gauge</Label>
              <Select value={cableGauge} onValueChange={setCableGauge}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(CABLE_SPECS).map(k => (
                    <SelectItem key={k} value={k}>{k} — {CABLE_SPECS[k]} Ω/1000ft</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Cable Run Length (ft) — optional</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 500"
                value={cableFt} onChange={e => setCableFt(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">One-way field cable length. Leave blank to see max distance.</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Loop Budget →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${
              result.compliance20
                ? "border-emerald-400/30 bg-emerald-400/10"
                : "border-red-400/30 bg-red-400/10"
            }`}>
              <div className={`flex items-center gap-2 font-bold text-lg mb-3 ${result.compliance20 ? "text-emerald-400" : "text-red-400"}`}>
                {result.compliance20
                  ? <><CheckCircle className="w-5 h-5" /> Loop compliant at 20mA</>
                  : <><XCircle className="w-5 h-5" /> Insufficient loop voltage at 20mA</>
                }
              </div>
              <div className="flex flex-wrap gap-8">
                <Stat label="Voltage at Tx @ 20mA" value={`${result.voltAtTx20.toFixed(2)} V`} ok={result.compliance20} />
                <Stat label="Voltage at Tx @ 4mA"  value={`${result.voltAtTx4.toFixed(2)} V`}  ok={result.compliance4}  />
                <Stat label="Headroom @ 20mA"       value={`${result.margin >= 0 ? "+" : ""}${result.margin.toFixed(2)} V`} ok={result.margin >= 0} />
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Loop Resistance Budget</p>
              <Row label="Max total loop resistance"       value={`${result.maxLoopR.toFixed(1)} Ω`}          highlight />
              <Row label="Receiver (input card)"           value={`${rxResist} Ω`} />
              {parseFloat(cableFt) > 0 && (
                <Row label={`Cable (${cableFt} ft, ${cableGauge})`} value={`${result.cableR.toFixed(1)} Ω`} />
              )}
              <Row label="Total fixed resistance"          value={`${result.totalFixed.toFixed(1)} Ω`} />
              <Row label="Available headroom"              value={`${(result.maxLoopR - result.totalFixed).toFixed(1)} Ω`} />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Maximum Cable Distance</p>
              {Object.entries(CABLE_SPECS).map(([gauge, r]) => {
                const budget = result.maxLoopR - parseFloat(rxResist);
                const maxFt  = budget > 0 ? (budget / r) * 1000 : 0;
                return (
                  <div key={gauge} className={`flex justify-between text-sm ${gauge === cableGauge ? "text-primary font-semibold" : "text-muted-foreground"}`}>
                    <span>{gauge}</span>
                    <span>{maxFt > 0 ? `${maxFt.toFixed(0)} ft (${(maxFt/5280).toFixed(2)} mi)` : "—"}</span>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Cable resistance values for twisted-pair loop cable (both conductors). Zener IS barriers typically add 8–9V drop; galvanic isolators add resistance (check datasheet). HART communication requires ≥250Ω in the loop. For multi-drop HART, each transmitter requires its own power budget analysis.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div>
      <div className={`text-xl font-bold ${ok === undefined ? "text-foreground" : ok ? "text-emerald-400" : "text-red-400"}`}>{value}</div>
      <div className="text-[13px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between text-sm gap-4">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={`font-semibold text-right ${highlight ? "text-primary" : "text-foreground"}`}>{value}</span>
    </div>
  );
}
