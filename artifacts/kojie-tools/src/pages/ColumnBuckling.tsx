import { useState, useMemo } from "react";
import { Activity, Printer, AlertTriangle, ChevronDown, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}column-buckling`;

// AISC 360-22 Chapter E — Column Buckling
// W-shapes: [label, Ag (in²), rx (in), ry (in), d (in)]
const W_SHAPES: { label: string; Ag: number; rx: number; ry: number }[] = [
  { label: "W4×13",   Ag:  3.83, rx: 1.72, ry: 0.99 },
  { label: "W6×15",   Ag:  4.43, rx: 2.56, ry: 1.46 },
  { label: "W6×25",   Ag:  7.34, rx: 2.70, ry: 1.52 },
  { label: "W8×31",   Ag:  9.12, rx: 3.47, ry: 2.02 },
  { label: "W8×48",   Ag: 14.1,  rx: 3.61, ry: 2.08 },
  { label: "W10×33",  Ag:  9.71, rx: 4.19, ry: 1.94 },
  { label: "W10×49",  Ag: 14.4,  rx: 4.35, ry: 2.54 },
  { label: "W10×77",  Ag: 22.6,  rx: 4.49, ry: 2.60 },
  { label: "W12×40",  Ag: 11.8,  rx: 5.13, ry: 1.94 },
  { label: "W12×53",  Ag: 15.6,  rx: 5.23, ry: 2.48 },
  { label: "W12×96",  Ag: 28.2,  rx: 5.44, ry: 3.09 },
  { label: "W14×48",  Ag: 14.1,  rx: 5.85, ry: 1.91 },
  { label: "W14×68",  Ag: 20.0,  rx: 6.01, ry: 2.46 },
  { label: "W14×82",  Ag: 24.0,  rx: 6.05, ry: 2.48 },
  { label: "W14×120", Ag: 35.3,  rx: 6.24, ry: 3.74 },
  { label: "W14×193", Ag: 56.8,  rx: 6.50, ry: 4.05 },
  { label: "W16×57",  Ag: 16.8,  rx: 6.72, ry: 1.60 },
  { label: "W18×86",  Ag: 25.3,  rx: 7.77, ry: 2.15 },
  { label: "W24×76",  Ag: 22.4,  rx: 9.69, ry: 2.19 },
  { label: "Custom",  Ag:  0,    rx:  0,   ry:  0    },
];

const K_CASES = [
  { label: "Pinned–Pinned (K = 1.0)",         K: 1.00 },
  { label: "Fixed–Pinned (K = 0.7)",          K: 0.70 },
  { label: "Fixed–Fixed (K = 0.65)",          K: 0.65 },
  { label: "Fixed–Free / Cantilever (K = 2.0)", K: 2.00 },
  { label: "Fixed–Pinned, Translation Free (K = 1.2)", K: 1.20 },
  { label: "Custom K",                        K:  0   },
];

export default function ColumnBuckling() {
  const [sectionIdx, setSectionIdx] = useState(11); // W14×48
  const [customAg,   setCustomAg]   = useState("24.0");
  const [customRx,   setCustomRx]   = useState("6.05");
  const [customRy,   setCustomRy]   = useState("2.48");
  const [axis,       setAxis]       = useState<"x" | "y">("y");
  const [kCaseIdx,   setKCaseIdx]   = useState(0);
  const [customK,    setCustomK]    = useState("1.0");
  const [Lft,        setLft]        = useState("14");
  const [Fy,         setFy]         = useState("50");
  const [E,          setE]          = useState("29000");
  const [showTable,  setShowTable]  = useState(false);

  const res = useMemo(() => {
    const sec = W_SHAPES[sectionIdx];
    const Ag = sectionIdx === W_SHAPES.length - 1 ? parseFloat(customAg) : sec.Ag;
    const r  = sectionIdx === W_SHAPES.length - 1
      ? (axis === "x" ? parseFloat(customRx) : parseFloat(customRy))
      : (axis === "x" ? sec.rx : sec.ry);
    const K  = kCaseIdx === K_CASES.length - 1 ? parseFloat(customK) : K_CASES[kCaseIdx].K;
    const L  = parseFloat(Lft) * 12; // inches
    const fy = parseFloat(Fy);
    const e  = parseFloat(E);

    if (!Ag || !r || !K || !L || !fy || !e || Ag <= 0 || r <= 0) return null;

    const KL_r = (K * L) / r;
    const Fe   = (Math.PI ** 2 * e) / (KL_r ** 2);
    const lim  = 4.71 * Math.sqrt(e / fy);
    const Fcr  = KL_r <= lim
      ? Math.pow(0.658, fy / Fe) * fy
      : 0.877 * Fe;
    const Fcr_use = Math.min(Fcr, fy);
    const Pn   = Fcr_use * Ag;
    const phiPn = 0.90 * Pn;
    const PnOmega = Pn / 1.67;
    const mode  = KL_r <= lim ? "Inelastic (AISC E3)" : "Elastic / Euler (AISC E3)";
    const ok    = KL_r <= 200;

    return { KL_r, Fe, lim, Fcr: Fcr_use, Pn, phiPn, PnOmega, mode, ok };
  }, [sectionIdx, customAg, customRx, customRy, axis, kCaseIdx, customK, Lft, Fy, E]);

  const isCustomSec = sectionIdx === W_SHAPES.length - 1;
  const isCustomK   = kCaseIdx   === K_CASES.length   - 1;

  return (
    <>
      <SiteMeta
        title="Column Buckling Calculator — AISC 360-22 Chapter E | Kojie Tools"
        description="Steel column compressive strength per AISC 360-22 Chapter E. Calculate KL/r slenderness ratio, critical stress Fcr, nominal strength Pn, LRFD φcPn, and ASD Pn/Ωc for any W-shape or custom section."
        keywords="column buckling calculator, AISC 360-22 column design, KL/r slenderness ratio, Fcr critical stress, LRFD column design, steel column capacity, Euler buckling, inelastic buckling"
        canonical={canonical}
        jsonLd={[{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Kojie Tools", item: "https://kojie.works/kojie-tools/" },
            { "@type": "ListItem", position: 2, name: "Column Buckling", item: canonical },
          ],
        }]}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-3xl mx-auto px-4 py-10">

          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <Activity className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest">Civil & Structural</p>
                <h1 className="text-2xl font-bold text-foreground">Column Buckling Calculator</h1>
              </div>
            </div>
            <p className="text-muted-foreground text-sm mt-1">
              AISC 360-22 Chapter E — nominal compressive strength for W-shapes and custom steel sections.
              Covers inelastic buckling (E3 low-slenderness) and elastic/Euler buckling (E3 high-slenderness).
            </p>
          </div>

          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-6 mb-6 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-1">Section & Material</h2>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Steel Section</label>
              <select
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                value={sectionIdx}
                onChange={e => setSectionIdx(Number(e.target.value))}
              >
                {W_SHAPES.map((s, i) => (
                  <option key={i} value={i}>{s.label}{i < W_SHAPES.length - 1 ? ` — Ag=${s.Ag} in², ry=${s.ry} in` : ""}</option>
                ))}
              </select>
            </div>

            {isCustomSec && (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Ag (in²)</label>
                  <input type="number" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={customAg} onChange={e => setCustomAg(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">rx (in)</label>
                  <input type="number" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={customRx} onChange={e => setCustomRx(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">ry (in)</label>
                  <input type="number" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={customRy} onChange={e => setCustomRy(e.target.value)} />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Buckling Axis</label>
              <div className="flex gap-3">
                {(["y", "x"] as const).map(a => (
                  <button key={a} onClick={() => setAxis(a)}
                    className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${axis === a ? "bg-emerald-500/10 border-emerald-500/50 text-emerald-400" : "border-border text-muted-foreground hover:border-emerald-500/30"}`}>
                    {a === "y" ? "Weak-axis (y) — governs for most W-shapes" : "Strong-axis (x)"}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Yield Strength F<sub>y</sub> (ksi)</label>
                <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={Fy} onChange={e => setFy(e.target.value)}>
                  <option value="36">36 — A36 (older shapes)</option>
                  <option value="50">50 — A992 / A572 Gr50 (standard W)</option>
                  <option value="55">55 — A572 Gr55</option>
                  <option value="60">60 — A572 Gr60 / A709 Gr60</option>
                  <option value="65">65 — A572 Gr65</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Elastic Modulus E (ksi)</label>
                <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={E} onChange={e => setE(e.target.value)}>
                  <option value="29000">29,000 — Steel (standard)</option>
                  <option value="29500">29,500 — ASTM A913</option>
                  <option value="10000">10,000 — Aluminum alloy</option>
                </select>
              </div>
            </div>

            <div className="border-t border-border pt-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-3">Column Geometry</h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Unbraced Length L (ft)</label>
                  <input type="number" min="1" max="100" step="0.5"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                    value={Lft} onChange={e => setLft(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Effective Length Factor K</label>
                  <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={kCaseIdx} onChange={e => setKCaseIdx(Number(e.target.value))}>
                    {K_CASES.map((k, i) => <option key={i} value={i}>{k.label}</option>)}
                  </select>
                </div>
              </div>
              {isCustomK && (
                <div className="mt-3">
                  <label className="block text-xs text-muted-foreground mb-1">Custom K value</label>
                  <input type="number" step="0.01" min="0.1" max="3.0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                    value={customK} onChange={e => setCustomK(e.target.value)} />
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          {res && (
            <div className="bg-card border border-border rounded-xl p-6 mb-6">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-4">Results — AISC 360-22 §E3</h2>

              {!res.ok && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-4 text-red-400 text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  KL/r = {res.KL_r.toFixed(1)} exceeds AISC limit of 200 — redesign required.
                </div>
              )}

              <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-3 mb-4 text-xs text-emerald-400">
                Buckling mode: <strong>{res.mode}</strong>
                {" · "}Limit 4.71√(E/F<sub>y</sub>) = {res.lim.toFixed(1)}
              </div>

              <div className="grid grid-cols-2 gap-3 mb-4">
                {[
                  { label: "KL/r — Slenderness Ratio", value: res.KL_r.toFixed(1), unit: "", note: res.ok ? "≤ 200 ✓" : "EXCEEDS 200 LIMIT" },
                  { label: "Fe — Euler Elastic Stress", value: res.Fe.toFixed(1), unit: "ksi" },
                  { label: "Fcr — Critical Stress", value: res.Fcr.toFixed(2), unit: "ksi" },
                  { label: "Pn — Nominal Strength", value: (res.Pn / 1000).toFixed(3), unit: "kips", note: `${res.Pn.toFixed(0)} kips` },
                ].map(r => (
                  <div key={r.label} className="bg-muted/30 rounded-lg p-3">
                    <div className="text-xs text-muted-foreground mb-1">{r.label}</div>
                    <div className="text-xl font-bold text-foreground">{r.value} <span className="text-sm font-normal text-muted-foreground">{r.unit}</span></div>
                    {r.note && <div className="text-xs text-muted-foreground mt-0.5">{r.note}</div>}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-primary/10 border border-primary/30 rounded-lg p-4">
                  <div className="text-xs text-primary uppercase tracking-widest mb-1">LRFD Design Strength</div>
                  <div className="text-3xl font-bold text-primary">{res.phiPn.toFixed(0)}</div>
                  <div className="text-sm text-muted-foreground">φ<sub>c</sub>P<sub>n</sub> kips (φ = 0.90)</div>
                </div>
                <div className="bg-secondary/10 border border-secondary/20 rounded-lg p-4">
                  <div className="text-xs text-secondary uppercase tracking-widest mb-1">ASD Allowable Strength</div>
                  <div className="text-3xl font-bold text-secondary">{res.PnOmega.toFixed(0)}</div>
                  <div className="text-sm text-muted-foreground">P<sub>n</sub>/Ω<sub>c</sub> kips (Ω = 1.67)</div>
                </div>
              </div>

              <div className="flex items-start gap-2 bg-muted/20 rounded-lg p-3 mt-4 text-xs text-muted-foreground">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  AISC 360-22 §E3. Local buckling (λ-check per Table B4.1a) not included — verify slender element provisions for built-up or light shapes. Torsional and flexural-torsional buckling (§E4) should be checked for singly-symmetric and unsymmetric sections.
                </span>
              </div>
            </div>
          )}

          {/* KL/r Table */}
          <div className="bg-card border border-border rounded-xl mb-6">
            <button
              className="w-full flex items-center justify-between px-6 py-4 text-sm font-medium text-foreground"
              onClick={() => setShowTable(t => !t)}
            >
              <span>AISC Effective Length Factor K Reference</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showTable ? "rotate-180" : ""}`} />
            </button>
            {showTable && (
              <div className="px-6 pb-5 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="pb-2 pr-4 font-medium">End Condition</th>
                      <th className="pb-2 pr-4 font-medium">Theoretical K</th>
                      <th className="pb-2 font-medium">Design K (Recommended)</th>
                    </tr>
                  </thead>
                  <tbody className="text-foreground/80">
                    {[
                      ["Both ends pinned",                 "1.0", "1.0"],
                      ["Both ends fixed",                  "0.5", "0.65"],
                      ["One fixed, one pinned",            "0.7", "0.80"],
                      ["One fixed, one free (cantilever)", "2.0", "2.10"],
                      ["One fixed, one pinned, sway",      "1.0", "1.20"],
                    ].map(([cond, th, des]) => (
                      <tr key={cond} className="border-b border-border/50 last:border-0">
                        <td className="py-2 pr-4">{cond}</td>
                        <td className="py-2 pr-4 font-mono">{th}</td>
                        <td className="py-2 font-mono">{des}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-muted-foreground mt-3">
                  Use recommended design K values (right column) per AISC Commentary to Chapter C. The theoretical values assume ideal boundary conditions rarely achieved in practice.
                </p>
              </div>
            )}
          </div>

          <DownloadGate toolName="column-buckling">
            <button
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              onClick={() => window.print()}
            >
              <Printer className="w-4 h-4" />
              Print / Save PDF
            </button>
          </DownloadGate>

          <p className="text-xs text-muted-foreground text-center mt-4">
            AISC 360-22 §E3 · Verify local buckling per Table B4.1a · Not for use on life-safety structures without licensed EOR review.
          </p>
        </div>
      </div>
    </>
  );
}
