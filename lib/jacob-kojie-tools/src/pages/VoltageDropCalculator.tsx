import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, CheckCircle, XCircle } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}voltage-drop-calculator`;

type ConductorSpec = { label: string; rCu: number; rAl: number };

const CONDUCTORS: ConductorSpec[] = [
  { label: "14 AWG",    rCu: 3.140,  rAl: 5.170  },
  { label: "12 AWG",    rCu: 1.980,  rAl: 3.250  },
  { label: "10 AWG",    rCu: 1.240,  rAl: 2.040  },
  { label: "8 AWG",     rCu: 0.778,  rAl: 1.280  },
  { label: "6 AWG",     rCu: 0.491,  rAl: 0.808  },
  { label: "4 AWG",     rCu: 0.308,  rAl: 0.508  },
  { label: "3 AWG",     rCu: 0.245,  rAl: 0.403  },
  { label: "2 AWG",     rCu: 0.194,  rAl: 0.319  },
  { label: "1 AWG",     rCu: 0.154,  rAl: 0.253  },
  { label: "1/0 AWG",   rCu: 0.122,  rAl: 0.201  },
  { label: "2/0 AWG",   rCu: 0.0967, rAl: 0.159  },
  { label: "3/0 AWG",   rCu: 0.0766, rAl: 0.126  },
  { label: "4/0 AWG",   rCu: 0.0608, rAl: 0.100  },
  { label: "250 kcmil", rCu: 0.0515, rAl: 0.0847 },
  { label: "300 kcmil", rCu: 0.0429, rAl: 0.0706 },
  { label: "350 kcmil", rCu: 0.0367, rAl: 0.0605 },
  { label: "400 kcmil", rCu: 0.0321, rAl: 0.0529 },
  { label: "500 kcmil", rCu: 0.0258, rAl: 0.0424 },
];

export default function VoltageDropCalculator() {
  const [amps,     setAmps]     = useState("");
  const [distFt,   setDistFt]   = useState("");
  const [voltage,  setVoltage]  = useState("120");
  const [phases,   setPhases]   = useState("single");
  const [material, setMaterial] = useState("copper");
  const [awg,      setAwg]      = useState("12 AWG");

  type Result = {
    vDrop: number; vDropPct: number; vEnd: number;
    resistanceOhm: number; ok: boolean; rec5pct: boolean;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const I    = parseFloat(amps);
    const dist = parseFloat(distFt);
    const V    = parseFloat(voltage);
    if (!I || I <= 0)    { setError("Enter a positive load current."); return; }
    if (!dist || dist <= 0) { setError("Enter a positive one-way distance."); return; }
    if (!V || V <= 0)    { setError("Enter a positive voltage."); return; }

    const cond  = CONDUCTORS.find(c => c.label === awg)!;
    const R1000 = material === "copper" ? cond.rCu : cond.rAl;
    const R     = (R1000 / 1000) * dist;

    const factor = phases === "single" ? 2 : Math.sqrt(3);
    const vDrop  = I * R * factor;
    const vDropPct = (vDrop / V) * 100;
    const vEnd   = V - vDrop;

    setResult({
      vDrop,
      vDropPct,
      vEnd,
      resistanceOhm: R * factor,
      ok:        vDropPct <= 3,
      rec5pct:   vDropPct <= 5,
    });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Voltage Drop Calculator (NEC)",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate voltage drop for any conductor size, distance, and load using NEC conductor resistance tables. Checks against the 3% branch circuit and 5% total system recommendations.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Voltage Drop Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is the NEC voltage drop recommendation?", "acceptedAnswer": { "@type": "Answer", "text": "NEC 210.19(A) informational note recommends keeping voltage drop on branch circuits to 3% or less, and the combined feeder + branch circuit drop to 5% or less. These are recommendations, not hard requirements — but exceeding 5% total drop will cause equipment performance problems and may void equipment warranties." } },
          { "@type": "Question", "name": "How do I calculate voltage drop?", "acceptedAnswer": { "@type": "Answer", "text": "For single-phase: V_drop = 2 × I × R × L, where I is current (amps), R is conductor resistance per foot (Ω/ft from NEC tables), and L is one-way run length in feet. The factor of 2 accounts for both the hot and neutral conductors. For 3-phase: V_drop = √3 × I × R × L." } },
          { "@type": "Question", "name": "What wire gauge should I use to reduce voltage drop?", "acceptedAnswer": { "@type": "Answer", "text": "To reduce voltage drop, use a larger conductor (lower AWG number = larger wire). Going from 12 AWG to 10 AWG reduces resistance by 37%. For long runs (over 100 feet), it is common to upsize one or two AWG from the minimum ampacity-required size to keep voltage drop within 3%." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Voltage Drop Calculator (NEC) | Kojie"
        description="Calculate voltage drop for any wire size, run length, and load current. Single-phase and 3-phase. Checks NEC 3% branch circuit and 5% total system recommendations. Part of the commercially licensed calculator bundle."
        keywords="voltage drop calculator, NEC voltage drop, wire voltage drop, cable voltage drop 3 phase, AWG voltage drop, electrical wire drop calculator"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full border-2 border-primary" /> LICENSED CALCULATOR BUNDLE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Voltage Drop<br />
            <span className="text-primary">Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Enter your conductor size, run length, load, and system voltage to calculate voltage drop
            and check against the NEC 3% branch circuit and 5% total system recommendations.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Load Current (A)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 20"
                value={amps} onChange={e => setAmps(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">One-Way Run Length (ft)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 150"
                value={distFt} onChange={e => setDistFt(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Distance from panel to load — not round-trip.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">System Voltage (V)</Label>
              <Select value={voltage} onValueChange={setVoltage}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="120">120V (1-phase)</SelectItem>
                  <SelectItem value="208">208V (1-phase or 3-phase)</SelectItem>
                  <SelectItem value="240">240V (1-phase)</SelectItem>
                  <SelectItem value="277">277V (1-phase from 480V 3-phase)</SelectItem>
                  <SelectItem value="480">480V (3-phase)</SelectItem>
                  <SelectItem value="600">600V (3-phase)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Phase Configuration</Label>
              <Select value={phases} onValueChange={setPhases}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Single-phase (×2 factor)</SelectItem>
                  <SelectItem value="three">Three-phase (×√3 factor)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Conductor Material</Label>
              <Select value={material} onValueChange={setMaterial}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="copper">Copper</SelectItem>
                  <SelectItem value="aluminum">Aluminum</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Conductor Size</Label>
              <Select value={awg} onValueChange={setAwg}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CONDUCTORS.map(c => (
                    <SelectItem key={c.label} value={c.label}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Voltage Drop →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${
              result.ok ? "border-emerald-400/30 bg-emerald-400/10"
              : result.rec5pct ? "border-yellow-400/30 bg-yellow-400/10"
              : "border-red-400/30 bg-red-400/10"
            }`}>
              <div className={`flex items-center gap-2 font-bold text-lg mb-1 ${
                result.ok ? "text-emerald-400" : result.rec5pct ? "text-yellow-400" : "text-red-400"
              }`}>
                {result.ok
                  ? <><CheckCircle className="w-5 h-5" /> Within NEC 3% recommendation</>
                  : result.rec5pct
                  ? <><AlertTriangle className="w-5 h-5" /> Between 3–5% — check total system drop</>
                  : <><XCircle className="w-5 h-5" /> Exceeds NEC 5% recommendation</>
                }
              </div>
              <div className="flex flex-wrap gap-8 mt-3">
                <Stat label="Voltage drop" value={`${result.vDrop.toFixed(2)} V`} />
                <Stat label="Drop %" value={`${result.vDropPct.toFixed(2)}%`} />
                <Stat label="Voltage at load" value={`${result.vEnd.toFixed(1)} V`} />
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Calculation Detail</p>
              <Row label="Conductor"     value={`${awg} ${material} — ${(CONDUCTORS.find(c=>c.label===awg)![material==="copper"?"rCu":"rAl"]).toFixed(4)} Ω/1000ft`} />
              <Row label="Run length"    value={`${distFt} ft one-way (${(parseFloat(distFt)*2).toFixed(0)} ft round trip for single-phase)`} />
              <Row label="Phase factor"  value={phases === "single" ? "×2 (single-phase)" : "×√3 = ×1.732 (three-phase)"} />
              <Row label="Total circuit resistance" value={`${result.resistanceOhm.toFixed(4)} Ω`} />
              <Row label="V_drop = I × R" value={`${amps} A × ${result.resistanceOhm.toFixed(4)} Ω = ${result.vDrop.toFixed(3)} V`} highlight />
            </div>

            {!result.ok && (
              <div className="rounded-xl border border-yellow-400/20 bg-yellow-400/10 px-4 py-3 text-xs text-yellow-400 flex gap-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                To reduce drop: upsize to the next conductor ({CONDUCTORS[Math.min(CONDUCTORS.findIndex(c=>c.label===awg)+1,CONDUCTORS.length-1)].label}), reduce run length, or split load across two circuits.
              </div>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Resistance values from NEC Chapter 9, Table 9 at 75°C. NEC 210.19(A) informational note recommends ≤3% on branch circuits, ≤5% combined feeder + branch. These are recommendations, not mandatory limits.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xl font-bold text-foreground">{value}</div>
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
