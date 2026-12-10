import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Thread Repair / Helicoil / TimeSert (Machine Shop × Pipefitters) ────────
// When a thread strips: Helicoil STI (Screw Thread Insert) — installed ID matches original
// Helicoil STI tap is one size larger OD than original thread, same TPI
// Install length options: 1D, 1.5D, 2D, 2.5D, 3D (D = nominal thread major diameter)
//
// Reference: Helicoil Product Guide · TimeSert Engineering Data · E-Z Lok installation data

interface ThreadEntry {
  thread:      string;
  major:       number;  // nominal major diameter (in)
  tpi:         number;
  stiTap:      string;  // STI tap designation
  drillIn:     string;  // tap drill (inch)
  drillMM:     string;  // tap drill (mm) where applicable
  drillDecimal:number;  // decimal inch
}

const THREAD_DATA: ThreadEntry[] = [
  // UNC
  { thread: "#4-40 UNC",  major: 0.1120, tpi: 40,  stiTap: "#4-40 STI",  drillIn: "#31",    drillMM: "3.05mm", drillDecimal: 0.1200 },
  { thread: "#6-32 UNC",  major: 0.1380, tpi: 32,  stiTap: "#6-32 STI",  drillIn: "#27",    drillMM: "3.57mm", drillDecimal: 0.1440 },
  { thread: "#8-32 UNC",  major: 0.1640, tpi: 32,  stiTap: "#8-32 STI",  drillIn: "9/64\"", drillMM: "3.57mm", drillDecimal: 0.1406 },
  { thread: "#10-24 UNC", major: 0.1900, tpi: 24,  stiTap: "#10-24 STI", drillIn: "#24",    drillMM: "3.9mm",  drillDecimal: 0.1520 },
  { thread: "#10-32 UNF", major: 0.1900, tpi: 32,  stiTap: "#10-32 STI", drillIn: "#19",    drillMM: "4.2mm",  drillDecimal: 0.1660 },
  { thread: "1/4-20 UNC", major: 0.2500, tpi: 20,  stiTap: "9/32-20 STI",drillIn: "9/32\"", drillMM: "7.1mm",  drillDecimal: 0.2813 },
  { thread: "1/4-28 UNF", major: 0.2500, tpi: 28,  stiTap: "9/32-28 STI",drillIn: "9/32\"", drillMM: "7.1mm",  drillDecimal: 0.2813 },
  { thread: "5/16-18 UNC",major: 0.3125, tpi: 18,  stiTap: "11/32-18 STI",drillIn:"23/64\"",drillMM: "9.1mm",  drillDecimal: 0.3594 },
  { thread: "3/8-16 UNC", major: 0.3750, tpi: 16,  stiTap: "7/16-16 STI",drillIn: "7/16\"", drillMM: "11.1mm", drillDecimal: 0.4375 },
  { thread: "3/8-24 UNF", major: 0.3750, tpi: 24,  stiTap: "7/16-24 STI",drillIn: "7/16\"", drillMM: "11.1mm", drillDecimal: 0.4375 },
  { thread: "7/16-14 UNC",major: 0.4375, tpi: 14,  stiTap: "1/2-14 STI", drillIn: "33/64\"",drillMM: "13.1mm", drillDecimal: 0.5156 },
  { thread: "1/2-13 UNC", major: 0.5000, tpi: 13,  stiTap: "9/16-13 STI",drillIn: "9/16\"", drillMM: "14.3mm", drillDecimal: 0.5625 },
  { thread: "9/16-12 UNC",major: 0.5625, tpi: 12,  stiTap: "5/8-12 STI", drillIn: "5/8\"",  drillMM: "15.9mm", drillDecimal: 0.6250 },
  { thread: "5/8-11 UNC", major: 0.6250, tpi: 11,  stiTap: "11/16-11 STI",drillIn:"23/32\"",drillMM: "18.0mm", drillDecimal: 0.7188 },
  { thread: "3/4-10 UNC", major: 0.7500, tpi: 10,  stiTap: "27/32-10 STI",drillIn:"27/32\"",drillMM: "21.4mm", drillDecimal: 0.8438 },
  { thread: "7/8-9 UNC",  major: 0.8750, tpi:  9,  stiTap: "63/64-9 STI", drillIn:"63/64\"",drillMM: "25.0mm", drillDecimal: 0.9844 },
  { thread: "1\"-8 UNC",  major: 1.0000, tpi:  8,  stiTap: "1-1/8-8 STI", drillIn:"1-1/8\"",drillMM: "28.6mm", drillDecimal: 1.1250 },
  // Metric
  { thread: "M4×0.7",     major: 0.1575, tpi: 36.3,stiTap: "M5×0.7 STI",  drillIn: "5.0mm",  drillMM: "5.0mm",  drillDecimal: 0.1969 },
  { thread: "M5×0.8",     major: 0.1969, tpi: 31.8,stiTap: "M6×0.8 STI",  drillIn: "6.0mm",  drillMM: "6.0mm",  drillDecimal: 0.2362 },
  { thread: "M6×1.0",     major: 0.2362, tpi: 25.4,stiTap: "M7×1.0 STI",  drillIn: "7.0mm",  drillMM: "7.0mm",  drillDecimal: 0.2756 },
  { thread: "M8×1.25",    major: 0.3150, tpi: 20.3,stiTap: "M9×1.25 STI", drillIn: "9.0mm",  drillMM: "9.0mm",  drillDecimal: 0.3543 },
  { thread: "M10×1.5",    major: 0.3937, tpi: 16.9,stiTap: "M11×1.5 STI", drillIn: "11.0mm", drillMM: "11.0mm", drillDecimal: 0.4331 },
  { thread: "M12×1.75",   major: 0.4724, tpi: 14.5,stiTap: "M13×1.75 STI",drillIn: "13.0mm", drillMM: "13.0mm", drillDecimal: 0.5118 },
  { thread: "M14×2.0",    major: 0.5512, tpi: 12.7,stiTap: "M15×2.0 STI", drillIn: "15.0mm", drillMM: "15.0mm", drillDecimal: 0.5906 },
  { thread: "M16×2.0",    major: 0.6299, tpi: 12.7,stiTap: "M17×2.0 STI", drillIn: "17.0mm", drillMM: "17.0mm", drillDecimal: 0.6693 },
];

interface ProductRec {
  product:   string;
  materials: string;
  notes:     string;
  color:     string;
}
const PRODUCT_RECS: ProductRec[] = [
  { product: "Helicoil Standard (STI)",    materials: "Aluminum, magnesium, zinc, titanium, soft alloys", notes: "Most common. Wire coil increases load distribution. Drill-Tap-Insert process.", color: "text-amber-400" },
  { product: "TimeSert (solid insert)",    materials: "Cast iron, hard steel, stainless, high-cycle joints", notes: "Solid insert — higher strength than Helicoil. Preferred for critical fasteners.", color: "text-blue-400" },
  { product: "E-Z Lok Threaded Insert",    materials: "Wood, HDPE, plywood, plastic, composites",          notes: "Flanged or hex-drive; taps own hole when driven. No STI tap needed in wood.", color: "text-green-400" },
  { product: "Loctite Threadlocker + rethread", materials: "Mildly stripped steel — slight oversize only", notes: "Emergency-only: apply threadlocker and run original fastener. Temporary fix.", color: "text-orange-400" },
];

type InsertLen = "1D" | "1.5D" | "2D" | "2.5D" | "3D";
const INSERT_LENGTHS: InsertLen[] = ["1D", "1.5D", "2D", "2.5D", "3D"];

export default function MachinistThreadRepair() {
  const [search,    setSearch]    = useState("");
  const [selIdx,    setSelIdx]    = useState(5); // 1/4-20
  const [insertLen, setInsertLen] = useState<InsertLen>("1.5D");

  const filtered = THREAD_DATA.filter(t =>
    t.thread.toLowerCase().includes(search.toLowerCase())
  );
  const sel = THREAD_DATA[selIdx];
  const lenFactor = parseFloat(insertLen);
  const insertLenIn = sel.major * lenFactor;

  return (
    <>
      <SiteMeta
        title="Thread Repair Calculator — Helicoil STI Tap Drill & Insert Length | Kojie Tools"
        description="Thread repair calculator for Helicoil STI, TimeSert, and E-Z Lok inserts. Tap drill size, insert length (1D–3D), material selection. UNC, UNF, and metric threads. Licensed machinist tool."
        slug="machinist-thread-repair"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-amber-400 uppercase">Machine Shop</span>
            <span className="text-zinc-500">×</span>
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Thread Repair — Helicoil / TimeSert / E-Z Lok</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            STI tap drill · insert length · product selection — UNC, UNF, and metric threads
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Thread selection */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">Select Stripped Thread</h2>
            <input
              type="text" placeholder="Search thread… e.g. 1/4-20 or M6"
              value={search} onChange={e => setSearch(e.target.value)}
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm"
            />
            <div className="overflow-y-auto max-h-64 space-y-1 pr-1">
              {(search ? filtered : THREAD_DATA).map((t, i) => {
                const actualIdx = THREAD_DATA.indexOf(t);
                return (
                  <button key={i} onClick={() => setSelIdx(actualIdx)}
                    className={`w-full text-left text-xs px-3 py-2 rounded border font-mono transition-colors ${
                      actualIdx === selIdx
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    <span className="font-semibold">{t.thread}</span>
                    <span className="float-right text-foreground/60">Drill: {t.drillIn}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Insert Length</label>
              <div className="flex gap-2">
                {INSERT_LENGTHS.map(l => (
                  <button key={l} onClick={() => setInsertLen(l)}
                    className={`flex-1 text-xs py-1.5 rounded border font-mono transition-colors ${
                      l === insertLen
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60"
                    }`}>{l}</button>
                ))}
              </div>
              <p className="text-xs text-foreground/60 mt-1">
                1D = light duty · 1.5D = standard · 2D = heavy/vibration · 3D = critical
              </p>
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">
              Results — {sel.thread}
            </h2>

            <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-foreground/60">Helicoil STI Tap</p>
                  <p className="text-base font-mono font-bold text-amber-200">{sel.stiTap}</p>
                </div>
                <div>
                  <p className="text-xs text-foreground/60">Tap Drill</p>
                  <p className="text-base font-mono font-bold text-amber-200">{sel.drillIn}</p>
                </div>
                <div>
                  <p className="text-xs text-foreground/60">Drill Decimal</p>
                  <p className="text-sm font-mono text-muted-foreground">{sel.drillDecimal.toFixed(4)}"</p>
                </div>
                <div>
                  <p className="text-xs text-foreground/60">Drill (metric)</p>
                  <p className="text-sm font-mono text-muted-foreground">{sel.drillMM}</p>
                </div>
              </div>
              <div className="border-t border-amber-500/20 pt-3">
                <p className="text-xs text-foreground/60">Insert Length ({insertLen})</p>
                <p className="text-xl font-mono font-bold text-amber-100">{insertLenIn.toFixed(3)}" ({insertLenIn.toFixed(2)}")</p>
                <p className="text-xs text-foreground/60 mt-0.5">
                  D = {sel.major.toFixed(4)}" × {lenFactor} = {insertLenIn.toFixed(4)}"
                </p>
              </div>
            </div>

            <div className="bg-zinc-800/30 border border-border rounded-lg p-3 text-xs text-foreground/60 space-y-1">
              <p className="font-semibold text-muted-foreground">Drill depth = Insert length + {(sel.major * 0.5).toFixed(3)}" clearance</p>
              <p className="font-mono">Min drill depth: {(insertLenIn + sel.major * 0.5).toFixed(3)}"</p>
              <p>After tapping with STI tap, install insert flush to 1/4 turn below surface. Break off tang.</p>
            </div>
          </div>
        </div>

        {/* Product selection guide */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400 mb-3">Insert Product Selection Guide</h2>
          <div className="grid md:grid-cols-2 gap-3">
            {PRODUCT_RECS.map(p => (
              <div key={p.product} className="border border-border rounded-lg p-4">
                <p className={`text-sm font-semibold ${p.color}`}>{p.product}</p>
                <p className="text-xs text-foreground/60 mt-1 font-semibold">{p.materials}</p>
                <p className="text-xs text-foreground/60 mt-1">{p.notes}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Process:</strong> Drill → Tap with STI tap → Install insert flush → Break tang → Run original fastener</p>
          <p>Helicoil STI tap drill = one size larger than original thread (same TPI). Installed ID matches original thread specification.</p>
          <p>Reference: Helicoil Product Catalog · TimeSert Engineering Data · E-Z Lok installation instructions</p>
        </div>
      </div>
    </>
  );
}
