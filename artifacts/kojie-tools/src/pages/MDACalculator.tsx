import { useState, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, Activity } from "lucide-react";
import { bridgeMda } from "@/lib/calcDataBridge";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}mda-calculator`;

export default function MDACalculator() {
  const [background, setBackground] = useState("");
  const [countTime,  setCountTime]  = useState("");
  const [efficiency, setEfficiency] = useState("");
  const [yield_,     setYield_]     = useState("1.0");
  const [blanks,     setBlanks]     = useState("1");

  type Result = {
    Nb: number; Ld: number; Lc: number; MDA_cpm: number;
    MDA_dpm: number; MDA_Bq: number; MDA_pCi: number;
    decisCpm: number; decisDpm: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  const [dcglBridge, setDcglBridge] = useState<null | { isotope: string; dcglW: number; unit: string }>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kojie_bridge_dcgl");
      if (raw) {
        const parsed = JSON.parse(raw);
        setDcglBridge(parsed);
      }
    } catch {}
  }, []);

  function calculate() {
    setError(""); setResult(null);
    const Rb  = parseFloat(background);
    const t   = parseFloat(countTime);
    const E   = parseFloat(efficiency) / 100;
    const Y   = parseFloat(yield_);
    const n   = parseInt(blanks) || 1;

    if (!Rb || Rb < 0)  { setError("Enter a non-negative background count rate."); return; }
    if (!t  || t <= 0)  { setError("Enter a positive counting time."); return; }
    if (!E  || E <= 0 || E > 1) { setError("Detector efficiency must be between 0 and 100%."); return; }
    if (!Y  || Y <= 0 || Y > 1) { setError("Radiation yield must be between 0.01 and 1.0."); return; }

    const Nb = Rb * t;
    const Lc = 2.33 * Math.sqrt(Nb * (1 + 1/n));
    const Ld = 4.65 * Math.sqrt(Nb * (1 + 1/n)) + 2.71;

    const MDA_cpm = Ld / t;
    const MDA_dpm = MDA_cpm / (E * Y);
    const MDA_Bq  = MDA_dpm / 60;
    const MDA_pCi = MDA_dpm / 2.22;

    const decisCpm = Lc / t;
    const decisDpm = decisCpm / (E * Y);

    const r = { Nb, Ld, Lc, MDA_cpm, MDA_dpm, MDA_Bq, MDA_pCi, decisCpm, decisDpm };
    setResult(r);

    bridgeMda.save({ mdaDpm: MDA_dpm, lcDpm: decisDpm, efficiency: E, yieldFraction: Y });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Radiation Detector MDA Calculator (Minimum Detectable Activity)",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate Minimum Detectable Activity (MDA) and decision threshold (Lc) for radiation detectors using the Currie/ANSI N13.30 method. Results in dpm, Bq, and pCi.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "MDA Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is Minimum Detectable Activity (MDA)?", "acceptedAnswer": { "@type": "Answer", "text": "MDA is the smallest amount of radioactive material that a measurement system can reliably detect. It is defined statistically as the activity level that would yield a true positive detection result at least 95% of the time (95% detection probability), with a 5% false positive rate. The MDA depends on background count rate, counting time, detector efficiency, and radiation yield." } },
          { "@type": "Question", "name": "How is MDA calculated?", "acceptedAnswer": { "@type": "Answer", "text": "Using the Currie (1968) formula standardized in ANSI N13.30 and MARLAP (EPA 402-B-04-001C): MDA counts = 4.65 × √(Nb) + 2.71, where Nb is the number of background counts during the counting period. Convert to activity: MDA (dpm) = (MDA count rate in cpm) ÷ (detector efficiency × radiation yield)." } },
          { "@type": "Question", "name": "What is the difference between MDA and decision threshold (Lc)?", "acceptedAnswer": { "@type": "Answer", "text": "The decision threshold (Lc, also called the critical level) is the net count above which you declare a detection — it controls the false positive rate. MDA (Ld, also called the detection limit) is the activity level that your system can reliably detect — it controls the false negative rate. Every measurement system has both: Lc is for deciding if something is present; Ld/MDA is for characterizing the system's sensitivity." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Radiation Detector MDA Calculator (Minimum Detectable Activity) | Kojie"
        description="Calculate MDA and decision threshold (Lc) for radiation detectors using Currie/ANSI N13.30. Results in dpm, Bq, and pCi — free, no login."
        keywords="MDA calculator, minimum detectable activity, radiation detector sensitivity, Currie MDA formula, ANSI N13.30 MDA, MARLAP detection limit"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <NuclearAIPanel
        toolName="MDA Calculator"
        context="Currie (1968) / ANSI N13.30 / MARLAP Minimum Detectable Activity formula. Key concepts: background count rate (Rb), counting time (t), detector efficiency (E), radiation yield (Y). Lc = 2.33√Nb; Ld = 4.65√Nb + 2.71. MDA (dpm) = Ld/t / (E×Y). Regulatory refs: MARLAP Chapter 20, ANSI N13.30, NUREG-1575 §6.6. After calculating MDA, compare it to DCGL_W — if MDA > DCGL_W/3 your instrument may be too insensitive for MARSSIM clearance surveys."
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Activity className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            MDA Calculator<br />
            <span className="text-primary">Minimum Detectable Activity</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Currie (1968) / ANSI N13.30 / MARLAP method. Enter detector background, counting time,
            and efficiency to calculate MDA and decision threshold (Lc) in dpm, Bq, and pCi.
          </p>
        </div>

        {dcglBridge && (
          <CrossCalcBanner
            tool="DCGL Calculator"
            detail={`${dcglBridge.isotope} DCGL_W = ${dcglBridge.dcglW.toLocaleString()} ${dcglBridge.unit} — compare your MDA against this clearance limit`}
            storageKey="mda_dcgl_banner"
            onLoad={() => {}}
          />
        )}

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Background Count Rate (cpm)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 40"
                value={background} onChange={e => setBackground(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Gross count rate with no sample present.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Count Time (minutes)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 1"
                value={countTime} onChange={e => setCountTime(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Sample counting time in minutes.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Detector Efficiency (%)</Label>
              <Input type="number" min="0" max="100" step="any" placeholder="e.g. 25"
                value={efficiency} onChange={e => setEfficiency(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Absolute or intrinsic efficiency for the geometry being used.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Radiation Yield (fraction)</Label>
              <Input type="number" min="0.001" max="1" step="0.001" placeholder="1.0"
                value={yield_} onChange={e => setYield_(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Emissions per disintegration (0–1). Beta/gamma abundance.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Background Blanks (n)</Label>
              <Input type="number" min="1" step="1" placeholder="1"
                value={blanks} onChange={e => setBlanks(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Number of blank measurements for background estimate.</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate MDA →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Minimum Detectable Activity (MDA)</p>
              <div className="flex flex-wrap gap-6">
                <Stat label="MDA (dpm)"  value={result.MDA_dpm.toFixed(1)}  />
                <Stat label="MDA (Bq)"   value={result.MDA_Bq.toFixed(3)}   />
                <Stat label="MDA (pCi)"  value={result.MDA_pCi.toFixed(3)}  />
              </div>
            </div>

            <div className="rounded-2xl border border-orange-400/30 bg-orange-400/10 px-6 py-4">
              <p className="text-xs font-mono text-orange-400 uppercase tracking-widest mb-3">Decision Threshold (Lc)</p>
              <div className="flex flex-wrap gap-6">
                <Stat label="Lc (dpm)"  value={result.decisDpm.toFixed(1)} color="text-orange-400" />
                <Stat label="Lc (cpm net)" value={result.decisCpm.toFixed(2)} color="text-orange-400" />
              </div>
              <p className="text-xs text-muted-foreground mt-2">Any net count rate above Lc triggers a positive detection declaration (α = 5%).</p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Currie Formula Calculation</p>
              <Row label="Background count time"             value={`${background} cpm × ${countTime} min = ${result.Nb.toFixed(1)} counts`} />
              <Row label="Decision threshold Lc"            value={`2.33 × √(${result.Nb.toFixed(1)}) = ${result.Lc.toFixed(2)} counts`} />
              <Row label="MDA count signal (Ld)"            value={`4.65 × √(${result.Nb.toFixed(1)}) + 2.71 = ${result.Ld.toFixed(2)} counts`} />
              <Row label="MDA net count rate"               value={`${result.Ld.toFixed(2)} ÷ ${countTime} min = ${result.MDA_cpm.toFixed(3)} cpm`} />
              <Row label="MDA activity"                     value={`${result.MDA_cpm.toFixed(3)} ÷ (E=${parseFloat(efficiency)/100} × Y=${yield_}) = ${result.MDA_dpm.toFixed(2)} dpm`} highlight />
            </div>

            <div className="rounded-xl border border-secondary/20 bg-secondary/5 px-4 py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-foreground">Compare MDA to your site DCGL_W</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">NUREG-1575 §6.6 requires MDA ≤ DCGL_W / 3 for MARSSIM clearance surveys. Use the DCGL Calculator to determine your site-specific limit.</p>
              </div>
              <a
                href={`${BASE}dcgl-calculator`}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/20 text-secondary text-xs font-bold hover:bg-secondary/20 transition-colors whitespace-nowrap"
              >
                DCGL Calculator →
              </a>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Currie (1968) paired observation model with equal sample and background count times. Reference: MARLAP (EPA 402-B-04-001C) Chapter 20, ANSI N13.30. For paired counting (separate sample and background counts with different count times), use the paired-count variant of the formula.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <div className={`text-2xl font-bold ${color ?? "text-primary"}`}>{value}</div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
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
