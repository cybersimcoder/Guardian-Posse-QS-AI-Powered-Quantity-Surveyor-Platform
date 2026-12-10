import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Plus, Trash2, CheckCircle, XCircle } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}conduit-fill-calculator`;

// NEC Table 5 — THHN conductor cross-section areas (in²)
const CONDUCTOR_AREAS: Record<string, number> = {
  "14 AWG":    0.0097,
  "12 AWG":    0.0133,
  "10 AWG":    0.0211,
  "8 AWG":     0.0366,
  "6 AWG":     0.0507,
  "4 AWG":     0.0824,
  "3 AWG":     0.0973,
  "2 AWG":     0.1158,
  "1 AWG":     0.1562,
  "1/0 AWG":   0.1855,
  "2/0 AWG":   0.2223,
  "3/0 AWG":   0.2679,
  "4/0 AWG":   0.3237,
  "250 kcmil": 0.3970,
  "300 kcmil": 0.4608,
  "350 kcmil": 0.5242,
  "400 kcmil": 0.6318,
  "500 kcmil": 0.7073,
};

// NEC Table 4 — Conduit internal area (in²) by type and trade size
type ConduitType = { label: string; sizes: Record<string, number> };
const CONDUIT_TYPES: ConduitType[] = [
  {
    label: "EMT (Electrical Metallic Tubing)",
    sizes: { "1/2\"": 0.304, "3/4\"": 0.533, "1\"": 0.864, "1-1/4\"": 1.496, "1-1/2\"": 2.036, "2\"": 3.356, "2-1/2\"": 5.858, "3\"": 8.846, "3-1/2\"": 11.545, "4\"": 14.753 },
  },
  {
    label: "RMC (Rigid Metal Conduit)",
    sizes: { "1/2\"": 0.302, "3/4\"": 0.533, "1\"": 0.864, "1-1/4\"": 1.496, "1-1/2\"": 2.036, "2\"": 3.408, "2-1/2\"": 5.858, "3\"": 8.846, "4\"": 14.753 },
  },
  {
    label: "IMC (Intermediate Metal Conduit)",
    sizes: { "1/2\"": 0.342, "3/4\"": 0.586, "1\"": 0.959, "1-1/4\"": 1.647, "1-1/2\"": 2.225, "2\"": 3.630, "2-1/2\"": 6.045, "3\"": 9.180, "4\"": 15.002 },
  },
  {
    label: "PVC Schedule 40",
    sizes: { "1/2\"": 0.285, "3/4\"": 0.508, "1\"": 0.832, "1-1/4\"": 1.453, "1-1/2\"": 1.986, "2\"": 3.291, "2-1/2\"": 5.453, "3\"": 8.688, "3-1/2\"": 11.258, "4\"": 14.448 },
  },
  {
    label: "PVC Schedule 80",
    sizes: { "1/2\"": 0.217, "3/4\"": 0.409, "1\"": 0.688, "1-1/4\"": 1.237, "1-1/2\"": 1.711, "2\"": 2.874, "2-1/2\"": 4.754, "3\"": 7.667, "3-1/2\"": 10.010, "4\"": 12.882 },
  },
];

type Entry = { id: number; awg: string; qty: string };
let nextId = 1;

export default function ConduitFillCalculator() {
  const [conduitType, setConduitType] = useState("EMT (Electrical Metallic Tubing)");
  const [tradeSize,   setTradeSize]   = useState("1\"");
  const [entries,     setEntries]     = useState<Entry[]>([{ id: nextId++, awg: "12 AWG", qty: "3" }]);

  type Result = { totalArea: number; conduitArea: number; fillPct: number; maxPct: number; ok: boolean; totalQty: number };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function addEntry() { setEntries(e => [...e, { id: nextId++, awg: "12 AWG", qty: "1" }]); }
  function removeEntry(id: number) { setEntries(e => e.filter(x => x.id !== id)); }
  function updateEntry(id: number, field: keyof Entry, val: string) {
    setEntries(e => e.map(x => x.id === id ? { ...x, [field]: val } : x));
  }

  function calculate() {
    setError(""); setResult(null);
    const ct = CONDUIT_TYPES.find(c => c.label === conduitType)!;
    const conduitArea = ct.sizes[tradeSize];
    if (!conduitArea) { setError("This conduit type doesn't have that trade size. Select another."); return; }

    let totalArea = 0;
    let totalQty  = 0;
    for (const e of entries) {
      const qty  = parseInt(e.qty) || 0;
      const area = CONDUCTOR_AREAS[e.awg];
      if (qty < 0) { setError("Conductor quantity cannot be negative."); return; }
      totalArea += qty * area;
      totalQty  += qty;
    }

    // NEC Chapter 9 Table 1: 1 conductor = 53%, 2 = 31%, 3+ = 40%
    const maxPct = totalQty === 1 ? 53 : totalQty === 2 ? 31 : 40;
    const fillPct = (totalArea / conduitArea) * 100;

    setResult({ totalArea, conduitArea, fillPct, maxPct, ok: fillPct <= maxPct, totalQty });
  }

  const conduitSizes = CONDUIT_TYPES.find(c => c.label === conduitType)?.sizes ?? {};

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Conduit Fill Calculator (NEC Chapter 9)",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate conduit fill percentage for EMT, RMC, IMC, PVC Schedule 40/80 conduit using NEC Chapter 9 Table 4 internal areas and Table 5 THHN conductor areas. Checks 40%, 31%, and 53% NEC fill limits.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Conduit Fill Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is the NEC conduit fill limit?", "acceptedAnswer": { "@type": "Answer", "text": "NEC Chapter 9 Table 1 specifies maximum fill percentages based on the number of conductors: 1 conductor = 53% of conduit internal area, 2 conductors = 31%, 3 or more conductors = 40%. The 40% limit for 3+ conductors provides space for pulling conductors without damage and allows for heat dissipation." } },
          { "@type": "Question", "name": "How do I calculate conduit fill?", "acceptedAnswer": { "@type": "Answer", "text": "Total conductor area (in²) = sum of each conductor's cross-sectional area × quantity. Find conductor areas in NEC Chapter 9 Table 5 for THHN/THWN-2. Find conduit internal area in NEC Chapter 9 Table 4 for your conduit type and trade size. Fill % = (total conductor area ÷ conduit area) × 100. Must be ≤ 40% for 3+ conductors." } },
          { "@type": "Question", "name": "What is the difference between EMT, RMC, and IMC conduit?", "acceptedAnswer": { "@type": "Answer", "text": "EMT (Electrical Metallic Tubing) is the thinnest and lightest — suitable for most concealed and exposed indoor applications. IMC (Intermediate Metal Conduit) has thicker walls than EMT and is suitable for outdoor and some direct burial applications. RMC (Rigid Metal Conduit) has the thickest walls and is suitable for all outdoor, underground, and corrosive environment applications. EMT has the largest internal diameter for a given trade size, so it accommodates more conductors per trade size than IMC or RMC." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Conduit Fill Calculator (NEC Chapter 9) | Kojie"
        description="Calculate conduit fill % for EMT, RMC, IMC, PVC Schedule 40/80. Uses NEC Chapter 9 Table 4 internal areas and Table 5 THHN conductor areas. Part of the commercially licensed calculator bundle."
        keywords="conduit fill calculator, NEC conduit fill, EMT conduit fill, conduit fill percentage, NEC Chapter 9 conduit, THHN conduit fill"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full border-2 border-primary" /> LICENSED CALCULATOR BUNDLE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Conduit Fill<br />
            <span className="text-primary">Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            NEC Chapter 9 Table 4 (conduit areas) and Table 5 (THHN conductor areas). Enter your
            conductors to calculate fill percentage and check against the 40% maximum for 3+ conductors.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Conduit Type</Label>
              <Select value={conduitType} onValueChange={v => { setConduitType(v); setTradeSize(Object.keys(CONDUIT_TYPES.find(c=>c.label===v)!.sizes)[0]); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CONDUIT_TYPES.map(c => <SelectItem key={c.label} value={c.label}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Trade Size</Label>
              <Select value={tradeSize} onValueChange={setTradeSize}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(conduitSizes).map(s => (
                    <SelectItem key={s} value={s}>{s} — {conduitSizes[s]} in² internal area</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Conductors</p>
              <button onClick={addEntry} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Size
              </button>
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-1 px-1">
                <p className="col-span-8 text-[13px] text-muted-foreground uppercase tracking-wider">Size (THHN)</p>
                <p className="col-span-3 text-[13px] text-muted-foreground uppercase tracking-wider">Qty</p>
              </div>
              {entries.map(e => (
                <div key={e.id} className="grid grid-cols-12 gap-1 items-center">
                  <div className="col-span-8">
                    <Select value={e.awg} onValueChange={v => updateEntry(e.id, "awg", v)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.keys(CONDUCTOR_AREAS).map(a => (
                          <SelectItem key={a} value={a}>{a} — {CONDUCTOR_AREAS[a]} in²</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Input className="col-span-3 h-8 text-xs" type="number" min="0" step="1"
                    value={e.qty} onChange={v => updateEntry(e.id, "qty", v.target.value)} />
                  <button onClick={() => removeEntry(e.id)} className="col-span-1 flex justify-center text-muted-foreground hover:text-red-400 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Fill →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${result.ok ? "border-emerald-400/30 bg-emerald-400/10" : "border-red-400/30 bg-red-400/10"}`}>
              <div className={`flex items-center gap-2 text-lg font-bold mb-3 ${result.ok ? "text-emerald-400" : "text-red-400"}`}>
                {result.ok ? <><CheckCircle className="w-5 h-5" /> Within NEC fill limit</> : <><XCircle className="w-5 h-5" /> Exceeds NEC fill limit — upsize conduit</>}
              </div>
              <div className="flex flex-wrap gap-8">
                <div>
                  <div className={`text-3xl font-bold ${result.ok ? "text-emerald-400" : "text-red-400"}`}>{result.fillPct.toFixed(1)}%</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Fill percentage</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-foreground">{result.maxPct}%</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">NEC maximum ({result.totalQty} conductor{result.totalQty !== 1 ? "s" : ""})</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Fill Calculation</p>
              {entries.map(e => {
                const qty  = parseInt(e.qty) || 0;
                const area = CONDUCTOR_AREAS[e.awg];
                return qty > 0 ? (
                  <Row key={e.id} label={`${qty}× ${e.awg}`} value={`${qty} × ${area} in² = ${(qty * area).toFixed(4)} in²`} />
                ) : null;
              })}
              <div className="border-t border-border pt-2">
                <Row label="Total conductor area"  value={`${result.totalArea.toFixed(4)} in²`} />
                <Row label="Conduit internal area" value={`${result.conduitArea.toFixed(4)} in² (${tradeSize} ${conduitType.split(" ")[0]})`} />
                <Row label="Fill percentage"       value={`${result.totalArea.toFixed(4)} ÷ ${result.conduitArea.toFixed(4)} = ${result.fillPct.toFixed(2)}%`} highlight />
              </div>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Conductor areas from NEC Chapter 9 Table 5 (THHN/THWN-2). For other insulation types, use the appropriate NEC Table 5 area column. Equipment grounding conductors (EGC) must be counted in fill calculations (NEC 314.16(B)(1) exception does not apply to conduit fill).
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
