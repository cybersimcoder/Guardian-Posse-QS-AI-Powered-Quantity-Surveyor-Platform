import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Zap } from "lucide-react";
import NuclearAIPanel from "@/components/NuclearAIPanel";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}radiation-unit-converter`;

// ─── DOSE RATE ───────────────────────────────────────────────────────────────
// Basis: 1 Sv = 100 rem; 1 Gy = 100 rad; In soft tissue (γ/X-ray): 1 R ≈ 0.877 rem ≈ 8.77 mGy
// All stored internally in µSv/hr

type DoseUnit = { label: string; toMicroSv: number };
const DOSE_UNITS: DoseUnit[] = [
  { label: "µSv/hr",   toMicroSv: 1        },
  { label: "mSv/hr",   toMicroSv: 1000     },
  { label: "Sv/hr",    toMicroSv: 1e6      },
  { label: "mrem/hr",  toMicroSv: 10       },
  { label: "rem/hr",   toMicroSv: 10000    },
  { label: "µR/hr",    toMicroSv: 0.00877  }, // 1 R = 0.877 rem = 8.77 mSv  in tissue
  { label: "mR/hr",    toMicroSv: 8.77     },
  { label: "R/hr",     toMicroSv: 8770     },
  { label: "µGy/hr",   toMicroSv: 1        }, // assuming W_R = 1 (photons)
  { label: "mGy/hr",   toMicroSv: 1000     },
  { label: "Gy/hr",    toMicroSv: 1e6      },
];

// ─── ACTIVITY ─────────────────────────────────────────────────────────────────
// All stored internally in Bq
type ActUnit = { label: string; toBq: number };
const ACT_UNITS: ActUnit[] = [
  { label: "Bq",    toBq: 1         },
  { label: "kBq",   toBq: 1e3       },
  { label: "MBq",   toBq: 1e6       },
  { label: "GBq",   toBq: 1e9       },
  { label: "TBq",   toBq: 1e12      },
  { label: "dpm",   toBq: 1/60      },
  { label: "dps",   toBq: 1         },
  { label: "pCi",   toBq: 0.037     },
  { label: "nCi",   toBq: 37        },
  { label: "µCi",   toBq: 3.7e4     },
  { label: "mCi",   toBq: 3.7e7     },
  { label: "Ci",    toBq: 3.7e10    },
];

const fmt = (n: number): string => {
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e12 || abs < 0.0001) return n.toExponential(5);
  if (abs >= 1e6) return n.toLocaleString("en-US", { maximumSignificantDigits: 7 });
  return n.toPrecision(7).replace(/\.?0+$/, "");
};

export default function RadiationUnitConverter() {
  const [tab,       setTab]       = useState<"dose" | "activity">("dose");
  const [doseVal,   setDoseVal]   = useState("");
  const [doseFrom,  setDoseFrom]  = useState("mrem/hr");
  const [actVal,    setActVal]    = useState("");
  const [actFrom,   setActFrom]   = useState("µCi");

  const [doseResult,  setDoseResult]  = useState<Record<string, number> | null>(null);
  const [actResult,   setActResult]   = useState<Record<string, number> | null>(null);
  const [error,       setError]       = useState("");

  function convertDose() {
    setError(""); setDoseResult(null);
    const v = parseFloat(doseVal);
    if (isNaN(v) || v < 0) { setError("Enter a non-negative dose rate."); return; }
    const srcUnit = DOSE_UNITS.find(u => u.label === doseFrom)!;
    const inMicroSv = v * srcUnit.toMicroSv;
    const out: Record<string, number> = {};
    DOSE_UNITS.forEach(u => { out[u.label] = inMicroSv / u.toMicroSv; });
    setDoseResult(out);
  }

  function convertActivity() {
    setError(""); setActResult(null);
    const v = parseFloat(actVal);
    if (isNaN(v) || v < 0) { setError("Enter a non-negative activity value."); return; }
    const srcUnit = ACT_UNITS.find(u => u.label === actFrom)!;
    const inBq = v * srcUnit.toBq;
    const out: Record<string, number> = {};
    ACT_UNITS.forEach(u => { out[u.label] = inBq / u.toBq; });
    setActResult(out);
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Radiation Unit Converter — Dose Rate & Activity",
        "applicationCategory": "UtilitiesApplication",
        "url": canonical,
        "description": "Convert between radiation dose rate units (mrem/hr, µSv/hr, R/hr, mGy/hr) and activity units (Bq, dpm, pCi, µCi, Ci, MBq). All conversions in one step. Free, no login.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Radiation Unit Converter", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you convert mrem/hr to µSv/hr?", "acceptedAnswer": { "@type": "Answer", "text": "1 mrem = 10 µSv. To convert mrem/hr to µSv/hr, multiply by 10. Example: 2.5 mrem/hr × 10 = 25 µSv/hr. The relationship: 1 rem = 10 mSv = 10,000 µSv. For gamma and X-ray radiation in tissue, the dose equivalent numerically equals the absorbed dose (Q = 1)." } },
          { "@type": "Question", "name": "How do you convert µCi to Bq?", "acceptedAnswer": { "@type": "Answer", "text": "1 µCi = 37,000 Bq = 37 kBq. The curie (Ci) is defined as 3.7 × 10¹⁰ disintegrations per second (the activity of 1 gram of Ra-226). So 1 µCi = 3.7 × 10⁴ Bq = 37,000 Bq. Also: 1 pCi = 0.037 Bq = 2.22 dpm." } },
          { "@type": "Question", "name": "What is the difference between mrem/hr and mR/hr?", "acceptedAnswer": { "@type": "Answer", "text": "mR (milliroentgen) is an exposure unit (charge per unit mass in air). mrem is a dose equivalent unit (absorbed energy × quality factor in tissue). For gamma and X-ray radiation in air, 1 R produces approximately 0.877 rad absorbed dose in soft tissue (the f-factor). With Q=1 for photons, 1 R ≈ 0.877 rem. In practical radiation protection, mrem/hr and mR/hr are often used interchangeably because the ratio is close to 1 for common gamma energies." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Radiation Unit Converter — Dose Rate & Activity | Kojie"
        description="Convert mrem/hr ↔ µSv/hr ↔ R/hr ↔ mGy/hr and Bq ↔ dpm ↔ pCi ↔ µCi ↔ Ci ↔ MBq in one step. For radiation protection professionals. Free, no login."
        keywords="radiation unit converter, mrem to microsievert, Bq to Ci converter, dpm to Bq, pCi to Bq, mrem per hour to µSv, radiation dose converter"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Zap className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Radiation Unit<br />
            <span className="text-primary">Converter</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Convert dose rate units (mrem/hr, µSv/hr, R/hr, mGy/hr) and activity units
            (Bq, dpm, pCi, µCi, mCi, Ci, MBq) — all conversions in one step.
          </p>
        </div>

        <div className="flex rounded-xl border border-border bg-card/30 p-1 gap-1 mb-6">
          {(["dose","activity"] as const).map(t => (
            <button key={t} onClick={() => { setTab(t); setError(""); }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
                tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}>
              {t === "dose" ? "Dose Rate" : "Activity"}
            </button>
          ))}
        </div>

        {tab === "dose" ? (
          <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Value</Label>
                <Input type="number" min="0" step="any" placeholder="e.g. 2.5"
                  value={doseVal} onChange={e => setDoseVal(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">From Unit</Label>
                <Select value={doseFrom} onValueChange={setDoseFrom}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DOSE_UNITS.map(u => <SelectItem key={u.label} value={u.label}>{u.label}</SelectItem>)}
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
            <Button onClick={convertDose} className="w-full font-semibold">Convert →</Button>

            {doseResult && (
              <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-2 mt-2">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">All Dose Rate Units</p>
                {DOSE_UNITS.map(u => (
                  <div key={u.label} className={`flex justify-between text-sm py-1 border-b border-border/20 last:border-0 ${u.label === doseFrom ? "text-primary font-bold" : "text-foreground"}`}>
                    <span className={u.label === doseFrom ? "text-primary" : "text-muted-foreground"}>{u.label}</span>
                    <span>{fmt(doseResult[u.label])}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Dose rate conversions use 1 R = 0.877 rem (f-factor for soft tissue, gamma/X-ray). For neutrons or heavy particles, the quality factor Q differs — consult ICRP 103. Gy and Sv are numerically equal only for photons and electrons (W_R = 1).
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Value</Label>
                <Input type="number" min="0" step="any" placeholder="e.g. 10"
                  value={actVal} onChange={e => setActVal(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">From Unit</Label>
                <Select value={actFrom} onValueChange={setActFrom}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ACT_UNITS.map(u => <SelectItem key={u.label} value={u.label}>{u.label}</SelectItem>)}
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
            <Button onClick={convertActivity} className="w-full font-semibold">Convert →</Button>

            {actResult && (
              <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-2 mt-2">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">All Activity Units</p>
                {ACT_UNITS.map(u => (
                  <div key={u.label} className={`flex justify-between text-sm py-1 border-b border-border/20 last:border-0 ${u.label === actFrom ? "text-primary font-bold" : "text-foreground"}`}>
                    <span className={u.label === actFrom ? "text-primary" : "text-muted-foreground"}>{u.label}</span>
                    <span>{fmt(actResult[u.label])}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              1 Ci = 3.7 × 10¹⁰ Bq (activity of 1 g Ra-226). 1 pCi = 0.037 Bq = 2.22 dpm. 1 dps = 1 Bq. dpm = disintegrations per minute (60 × Bq).
            </div>
            {(doseResult !== null || actResult !== null) && (
              <NuclearAIPanel
                calculator="radiation-unit-converter"
                inputs={{ conversionType: tab, fromUnit: tab === "dose" ? doseFrom : actFrom, value: tab === "dose" ? doseVal : actVal }}
                outputs={tab === "dose" ? { convertedDose: doseResult } : { convertedActivity: actResult }}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}
