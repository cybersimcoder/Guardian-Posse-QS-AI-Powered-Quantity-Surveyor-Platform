import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, CheckCircle, Zap } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}wire-sizing-calculator`;

type Conductor = { label: string; amps75Cu: number; amps75Al: number };

const CONDUCTORS: Conductor[] = [
  { label: "14 AWG",     amps75Cu: 15,  amps75Al: 0   },
  { label: "12 AWG",     amps75Cu: 20,  amps75Al: 15  },
  { label: "10 AWG",     amps75Cu: 30,  amps75Al: 25  },
  { label: "8 AWG",      amps75Cu: 50,  amps75Al: 40  },
  { label: "6 AWG",      amps75Cu: 65,  amps75Al: 50  },
  { label: "4 AWG",      amps75Cu: 85,  amps75Al: 65  },
  { label: "3 AWG",      amps75Cu: 100, amps75Al: 75  },
  { label: "2 AWG",      amps75Cu: 115, amps75Al: 90  },
  { label: "1 AWG",      amps75Cu: 130, amps75Al: 100 },
  { label: "1/0 AWG",    amps75Cu: 150, amps75Al: 120 },
  { label: "2/0 AWG",    amps75Cu: 175, amps75Al: 135 },
  { label: "3/0 AWG",    amps75Cu: 200, amps75Al: 155 },
  { label: "4/0 AWG",    amps75Cu: 230, amps75Al: 180 },
  { label: "250 kcmil",  amps75Cu: 255, amps75Al: 205 },
  { label: "300 kcmil",  amps75Cu: 285, amps75Al: 230 },
  { label: "350 kcmil",  amps75Cu: 310, amps75Al: 250 },
  { label: "400 kcmil",  amps75Cu: 335, amps75Al: 270 },
  { label: "500 kcmil",  amps75Cu: 380, amps75Al: 310 },
];

const TEMP_FACTORS: { maxC: number; factor: number }[] = [
  { maxC: 25, factor: 1.08 },
  { maxC: 30, factor: 1.00 },
  { maxC: 35, factor: 0.91 },
  { maxC: 40, factor: 0.82 },
  { maxC: 45, factor: 0.71 },
  { maxC: 50, factor: 0.58 },
];

const FILL_FACTORS: { max: number; factor: number }[] = [
  { max: 3,   factor: 1.00 },
  { max: 6,   factor: 0.80 },
  { max: 9,   factor: 0.70 },
  { max: 20,  factor: 0.50 },
  { max: 30,  factor: 0.45 },
  { max: 40,  factor: 0.40 },
  { max: 999, factor: 0.35 },
];

function getTempFactor(ambientC: number) {
  return TEMP_FACTORS.find(t => ambientC <= t.maxC)?.factor ?? 0.41;
}
function getFillFactor(count: number) {
  return FILL_FACTORS.find(f => count <= f.max)?.factor ?? 0.35;
}

export default function WireSizingCalculator() {
  const [loadAmps,  setLoadAmps]  = useState("");
  const [material,  setMaterial]  = useState("copper");
  const [ambientC,  setAmbientC]  = useState("30");
  const [conductors, setConductors] = useState("3");
  const [continuous, setContinuous] = useState("yes");

  type Result = {
    requiredAmps: number; tempFactor: number; fillFactor: number;
    minAwg: string; recAwg: string; minAmpacity: number; recAmpacity: number;
    necTable: string;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const load  = parseFloat(loadAmps);
    const temp  = parseFloat(ambientC)  || 30;
    const count = parseInt(conductors)  || 3;
    if (!load || load <= 0) { setError("Enter a positive load current."); return; }

    const contFactor = continuous === "yes" ? 1.25 : 1.0;
    const requiredAmps = load * contFactor;
    const tempFactor   = getTempFactor(temp);
    const fillFactor   = getFillFactor(count);
    const combinedDerate = tempFactor * fillFactor;

    const col = material === "copper" ? "amps75Cu" : "amps75Al";

    const minIdx = CONDUCTORS.findIndex(c => {
      const adj = (c[col as keyof Conductor] as number) * combinedDerate;
      return adj >= requiredAmps;
    });

    if (minIdx === -1) { setError("Load exceeds 500 kcmil capacity. Use parallel conductors."); return; }

    const recIdx = Math.min(minIdx + 1, CONDUCTORS.length - 1);
    const minC   = CONDUCTORS[minIdx];
    const recC   = CONDUCTORS[recIdx];

    setResult({
      requiredAmps,
      tempFactor,
      fillFactor,
      minAwg:      minC.label,
      recAwg:      recC.label,
      minAmpacity: (minC[col as keyof Conductor] as number) * combinedDerate,
      recAmpacity: (recC[col as keyof Conductor] as number) * combinedDerate,
      necTable:    "NEC 310.15(B)(16) @ 75°C column",
    });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Wire Sizing & Ampacity Calculator (NEC 310)",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate minimum wire size (AWG or kcmil) for any load current using NEC 310.15(B)(16) ampacity tables. Applies ambient temperature and conduit fill derating factors automatically.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Wire Sizing Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do I calculate what wire size I need?", "acceptedAnswer": { "@type": "Answer", "text": "For continuous loads (operating 3+ hours), multiply the load current by 1.25 (NEC 215.2). Find the conductor in NEC Table 310.15(B)(16) whose 75°C ampacity, after derating for ambient temperature and conduit fill, is at or above the adjusted load. Use copper THHN/THWN-2 for most applications." } },
          { "@type": "Question", "name": "What is the NEC 125% rule for continuous loads?", "acceptedAnswer": { "@type": "Answer", "text": "NEC 215.2 and 210.20 require that the overcurrent protection device (breaker) and conductor be rated at 125% of the continuous load current. If your load is 80A continuous, your conductor and breaker must be rated for at least 100A. This tool applies the 1.25 factor automatically when you select a continuous load." } },
          { "@type": "Question", "name": "When do I need to derate wire ampacity?", "acceptedAnswer": { "@type": "Answer", "text": "Derate when: (1) ambient temperature exceeds 86°F/30°C — use the correction factors in NEC Table 310.15(B)(1)(a); (2) more than 3 current-carrying conductors are in the same conduit — use the adjustment factors in NEC 310.15(C)(1). Both factors apply simultaneously (multiply them)." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Wire Sizing & Ampacity Calculator (NEC 310) | Kojie"
        description="Calculate minimum wire size (AWG/kcmil) from NEC 310.15(B)(16) ampacity tables with automatic temperature and conduit fill derating. Part of the commercially licensed calculator bundle."
        keywords="wire sizing calculator, NEC ampacity calculator, wire gauge calculator, conductor ampacity NEC 310, cable sizing AWG, conduit fill derating"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Zap className="w-3 h-3" /> LICENSED CALCULATOR BUNDLE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Wire Sizing &<br />
            <span className="text-primary">Ampacity Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            NEC 310.15(B)(16) ampacity lookup with automatic ambient temperature and conduit
            fill derating. Returns minimum and recommended AWG or kcmil for copper or aluminum conductors.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Load Current (A)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 80"
                value={loadAmps} onChange={e => setLoadAmps(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Actual load amps — the 125% continuous factor is applied automatically.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Conductor Material</Label>
              <Select value={material} onValueChange={setMaterial}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="copper">Copper (THHN/THWN-2)</SelectItem>
                  <SelectItem value="aluminum">Aluminum (XHHW-2 / USE-2)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Ambient Temperature (°C)</Label>
              <Input type="number" min="21" max="70" step="1" placeholder="30"
                value={ambientC} onChange={e => setAmbientC(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">In conduit or cable tray location.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Current-Carrying Conductors in Conduit</Label>
              <Input type="number" min="1" step="1" placeholder="3"
                value={conductors} onChange={e => setConductors(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Neutral counts if unbalanced. EGC does not count.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Continuous Load?</Label>
              <Select value={continuous} onValueChange={setContinuous}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Yes — 3+ hours (×1.25 NEC 215.2)</SelectItem>
                  <SelectItem value="no">No — intermittent</SelectItem>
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
            Calculate Wire Size →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-primary/30 bg-primary/10 px-5 py-4">
                <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">Minimum Size</p>
                <p className="text-3xl font-bold text-primary">{result.minAwg}</p>
                <p className="text-xs text-muted-foreground mt-1">Adj. ampacity: {result.minAmpacity.toFixed(1)} A</p>
              </div>
              <div className="rounded-2xl border border-orange-400/30 bg-orange-400/10 px-5 py-4">
                <p className="text-xs font-mono text-orange-400 uppercase tracking-widest mb-1">Recommended Size</p>
                <p className="text-3xl font-bold text-orange-400">{result.recAwg}</p>
                <p className="text-xs text-muted-foreground mt-1">Adj. ampacity: {result.recAmpacity.toFixed(1)} A</p>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Calculation Summary</p>
              <Row label="Load current"                    value={`${loadAmps} A`} />
              <Row label={`NEC 125% factor ${continuous === "yes" ? "(continuous load)" : "(not applied)"}`}
                   value={continuous === "yes" ? `× 1.25 = ${result.requiredAmps.toFixed(1)} A required` : "× 1.00"} />
              <Row label="Temperature correction factor"   value={`× ${result.tempFactor.toFixed(2)} (${ambientC}°C ambient)`} />
              <Row label="Conduit fill correction factor"  value={`× ${result.fillFactor.toFixed(2)} (${conductors} conductors)`} />
              <Row label="Combined derate"                 value={`× ${(result.tempFactor * result.fillFactor).toFixed(3)}`} highlight />
              <Row label="NEC reference"                   value={result.necTable} />
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Based on NEC 310.15(B)(16), 75°C insulation column (THHN/THWN-2 copper, XHHW-2 aluminum). Verify overcurrent protection device rating matches selected conductor. For 60°C terminals, verify equipment terminal rating before using 75°C conductor tables.
            </div>
          </div>
        )}
      </div>
    </>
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
