import { useState } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Droplets, ExternalLink } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}hf-byproduct-hazard-screen`;

const M_HF = 20.0064;   // g/mol
const M_F  = 18.9984;

/* Exposure limits for hydrogen fluoride (gas) — verifiable published values:
   OSHA PEL  3 ppm TWA (2.5 mg/m³ as F) · 29 CFR 1910.1000 Table Z-1
   NIOSH REL 3 ppm TWA, 6 ppm 15-min ceiling · IDLH 30 ppm (NIOSH Pocket Guide) */
const OSHA_PEL = 3;   // ppm TWA
const NIOSH_STEL = 6; // ppm 15-min ceiling
const IDLH = 30;      // ppm

const fmt = (n: number, d = 1): string => {
  if (!isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e6 || abs < 0.001) return n.toExponential(3);
  return n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
};

export default function HfByproductHazardScreen() {
  const [mass, setMass]   = useState("");
  const [unit, setUnit]   = useState<"kg" | "g">("g");
  const [vol, setVol]     = useState("");
  const [temp, setTemp]   = useState("25");
  const [frac, setFrac]   = useState("1");

  type Result = {
    massG: number; mol: number; fMass: number;
    released: number; roomPpm: number; vm: number;
    ratioPel: number; severity: "ok" | "pel" | "stel" | "idlh";
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error, setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const massG = parseFloat(mass) * (unit === "kg" ? 1000 : 1);
    const roomM3 = parseFloat(vol);
    const t = parseFloat(temp);
    const releaseFrac = parseFloat(frac);
    if (!massG || massG <= 0)       { setError("Enter a positive HF mass."); return; }
    if (!roomM3 || roomM3 <= 0)     { setError("Enter a positive enclosure volume."); return; }
    if (isNaN(t) || t < -50 || t > 200) { setError("Temperature must be −50 to 200 °C."); return; }
    if (isNaN(releaseFrac) || releaseFrac <= 0 || releaseFrac > 1) { setError("Release fraction must be 0–1."); return; }

    const mol  = massG / M_HF;
    const fMass = massG * (M_F / M_HF);
    // Molar volume of ideal gas at T (°C), 1 atm: 22.414 L × (T+273.15)/273.15
    const vm = 22.414 * (t + 273.15) / 273.15;       // L/mol
    const released = mol * releaseFrac;
    const vHF = released * vm;                         // L of HF vapour
    const roomL = roomM3 * 1000;
    const roomPpm = (vHF / roomL) * 1e6;              // ppm (v/v)

    const ratioPel = roomPpm / OSHA_PEL;
    const severity: Result["severity"] =
      roomPpm >= IDLH ? "idlh" : roomPpm >= NIOSH_STEL ? "stel" : roomPpm > OSHA_PEL ? "pel" : "ok";

    setResult({ massG, mol, fMass, released, roomPpm, vm, ratioPel, severity });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "HF Byproduct Hazard Screen",
        "applicationCategory": "EngineeringApplication",
        "url": canonical,
        "description": "Hydrogen fluoride byproduct screen: moles, fluoride mass, idealized airborne ppm vs OSHA PEL (3 ppm), NIOSH STEL (6 ppm) and IDLH (30 ppm), plus storage-compatibility and acute-toxicity context.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "HF Byproduct Hazard Screen", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is the OSHA exposure limit for hydrogen fluoride?", "acceptedAnswer": { "@type": "Answer", "text": "OSHA's permissible exposure limit (PEL) for hydrogen fluoride is 3 ppm as an 8-hour time-weighted average (2.5 mg/m³ as fluorine), per 29 CFR 1910.1000 Table Z-1. NIOSH adds a 6 ppm 15-minute ceiling, and the IDLH (immediately dangerous to life or health) value is 30 ppm." } },
          { "@type": "Question", "name": "Can anhydrous HF be stored in steel?", "acceptedAnswer": { "@type": "Answer", "text": "Yes — dry anhydrous hydrogen fluoride is stored and shipped in carbon steel, which forms a protective fluoride film. HF aggressively attacks glass, silica and ceramics, and reacts with many metals to release flammable hydrogen when water is present. Always follow the product SDS." } },
        ],
      },
    ],
  };

  const sev = result?.severity;
  const sevColor =
    sev === "idlh" ? "border-red-500/40 bg-red-500/10 text-red-300" :
    sev === "stel" ? "border-orange-500/40 bg-orange-500/10 text-orange-300" :
    sev === "pel"  ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-300" :
                     "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";

  return (
    <>
      <SiteMeta
        title="HF Byproduct Hazard Screen — Hydrogen Fluoride Exposure & Storage | Kojie"
        description="Screen anhydrous HF byproduct: moles, fluoride mass, idealized airborne ppm against the OSHA 3 ppm PEL, NIOSH 6 ppm ceiling and 30 ppm IDLH, plus storage compatibility and acute-toxicity context. Free, browser-only."
        keywords="hydrogen fluoride hazard, anhydrous HF, OSHA HF PEL 3 ppm, HF IDLH, HF storage carbon steel, hydrofluoric acid exposure, HF byproduct uranium deconversion"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Droplets className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED · HSE SCREEN
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            HF Byproduct<br />
            <span className="text-primary">Hazard Screen</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Uranium-conversion and deconversion steps liberate <strong className="text-foreground">anhydrous
            hydrogen fluoride (HF)</strong> — acutely toxic and corrosive. Estimate the airborne concentration from a
            release and compare it to published occupational limits, with storage-compatibility and acute-toxicity context.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">HF Mass</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 50"
                value={mass} onChange={e => setMass(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Mass Unit</Label>
              <Select value={unit} onValueChange={v => setUnit(v as "kg" | "g")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="g">grams (g)</SelectItem>
                  <SelectItem value="kg">kilograms (kg)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Enclosure Volume (m³)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 60"
                value={vol} onChange={e => setVol(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Temperature (°C)</Label>
              <Input type="number" step="any" placeholder="25"
                value={temp} onChange={e => setTemp(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Release Fraction (0–1)</Label>
              <Input type="number" min="0" max="1" step="any" placeholder="1"
                value={frac} onChange={e => setFrac(e.target.value)} />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Screen HF Hazard →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${sevColor}`}>
              <p className="text-xs font-mono uppercase tracking-widest mb-1 opacity-80">Idealized Airborne Concentration</p>
              <div className="text-3xl font-bold">{fmt(result.roomPpm, 1)} ppm</div>
              <div className="text-[13px] mt-1 opacity-80">
                {sev === "idlh" && `≥ IDLH (30 ppm) — immediately dangerous to life or health. ${fmt(result.ratioPel, 0)}× the OSHA PEL.`}
                {sev === "stel" && `Exceeds the NIOSH 6 ppm 15-min ceiling. ${fmt(result.ratioPel, 0)}× the OSHA PEL.`}
                {sev === "pel"  && `Exceeds the OSHA 3 ppm PEL (${fmt(result.ratioPel, 1)}×). Respiratory protection and ventilation required.`}
                {sev === "ok"   && `At or below the OSHA 3 ppm PEL (${fmt(result.ratioPel, 2)}×). Still treat as hazardous — HF has no reliable odor warning at low ppm.`}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Quantities</p>
              <Row label="Moles HF" value={`${fmt(result.mol, 2)} mol`} />
              <Row label="Released to air" value={`${fmt(result.released, 2)} mol`} />
              <Row label="Fluoride (as F)" value={`${fmt(result.fMass, 1)} g`} />
              <Row label="Molar volume at temperature" value={`${fmt(result.vm, 2)} L/mol`} />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Published Exposure Limits (gas)</p>
              <Row label="OSHA PEL (8-h TWA) · 29 CFR 1910.1000" value={`${OSHA_PEL} ppm`} />
              <Row label="NIOSH ceiling (15-min)" value={`${NIOSH_STEL} ppm`} />
              <Row label="IDLH" value={`${IDLH} ppm`} highlight />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-2 text-sm">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-2">Storage &amp; Material Compatibility</p>
              <p className="text-muted-foreground"><strong className="text-foreground">Compatible:</strong> dry carbon steel (forms protective fluoride film), PTFE/PFA, polyethylene. Anhydrous HF is shipped in steel cylinders/tanks.</p>
              <p className="text-muted-foreground"><strong className="text-foreground">Incompatible:</strong> glass, silica, ceramics, concrete (etched/dissolved); many metals when water is present — reacts to release flammable hydrogen. Keep strictly anhydrous and dry.</p>
            </div>

            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 flex gap-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span><strong>Acute toxicity (reference, not medical advice).</strong> HF causes deep, delayed-onset tissue burns and systemic fluoride toxicity (hypocalcemia, cardiac effects). Large-area or concentrated skin contact can be life-threatening. Calcium gluconate is the standard first-aid antidote; have it on hand wherever HF is handled. Follow the product SDS, 29 CFR 1910.1000 and your site emergency plan.</span>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                <strong>Basis &amp; honest scope.</strong> Moles and fluoride mass are exact. The airborne ppm is an
                <em> idealized worst-case</em>: it assumes the released fraction fully volatilizes and mixes uniformly into the
                stated volume as an ideal gas, with no ventilation, deposition, or reaction with moisture. Real concentrations
                depend on ventilation rate, surface uptake, and humidity. Exposure limits (OSHA 3 ppm PEL, NIOSH 6 ppm ceiling,
                30 ppm IDLH) are published values for screening only — they do not replace air monitoring, a qualified industrial
                hygiene assessment, or the SDS.
              </span>
            </div>

            <Link href="/duf6-deconversion-mass-balance" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink className="w-3 h-3" /> Estimate HF byproduct mass with the DUF₆ Deconversion calculator →
            </Link>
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
