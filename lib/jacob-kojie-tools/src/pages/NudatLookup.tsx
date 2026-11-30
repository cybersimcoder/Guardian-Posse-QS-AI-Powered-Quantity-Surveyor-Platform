import { useState } from "react";
import { Atom, Search, Printer, AlertTriangle, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const API = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

interface GammaLine {
  energy_keV: number;
  intensity_pct: number;
  multipolarity: string;
  unc_energy: string;
  unc_intensity: string;
}
interface DecayMode { mode: string; pct: string; }
interface NuclideData {
  symbol: string; z: number; n: number; a: number;
  jp: string; half_life: string; half_life_sec: number;
  decay_modes: DecayMode[];
  atomic_mass: string; binding_energy: string; mass_excess: string;
  gammas: GammaLine[];
  gamma_constant_approx: number;
  gamma_constant_note: string;
  source: string; retrieved: string;
}

const QUICK = ["Co-60","Cs-137","I-131","Ir-192","H-3","F-18","Ra-226","Am-241","Tc-99m","Ga-67","Lu-177","Pd-103","I-125","Sr-90","Pu-239"];

const UNIT_LABEL: Record<string, string> = {
  Y:"yr", y:"yr", D:"d", d:"d", H:"h", h:"h", M:"min", m:"min", S:"s", s:"s",
  MS:"ms", US:"μs", NS:"ns", PS:"ps", "EY":"Eyr",
};

function formatHalfLife(hl: string): string {
  if (!hl || hl === "Stable") return "Stable";
  const parts = hl.trim().split(" ");
  const val = parts[0];
  const unit = UNIT_LABEL[parts[1]] ?? parts[1] ?? "";
  const n = parseFloat(val);
  if (isNaN(n)) return hl;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)} M ${unit}`;
  if (n >= 1000) return `${(n / 1000).toFixed(2)} k${unit}`;
  return `${n} ${unit}`;
}

function decayColor(mode: string): string {
  const m = (mode || "").toLowerCase();
  if (m.includes("b-") || m.includes("beta-")) return "bg-orange-500/15 text-orange-300 border-orange-500/30";
  if (m.includes("b+") || m.includes("beta+") || m.includes("ec")) return "bg-blue-500/15 text-blue-300 border-blue-500/30";
  if (m.includes("alpha") || m.includes("a ")) return "bg-yellow-500/15 text-yellow-300 border-yellow-500/30";
  if (m.includes("it")) return "bg-violet-500/15 text-violet-300 border-violet-500/30";
  if (m.includes("sf")) return "bg-red-500/15 text-red-300 border-red-500/30";
  return "bg-primary/10 text-primary border-primary/30";
}

export default function NudatLookup() {
  const [query, setQuery] = useState("");
  const [data, setData] = useState<NuclideData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showAllGamma, setShowAllGamma] = useState(false);
  const [searched, setSearched] = useState("");

  async function lookup(sym: string) {
    const s = sym.trim();
    if (!s) return;
    setLoading(true); setError(""); setData(null); setSearched(s);
    try {
      const res = await fetch(`${API()}/nudat/nuclide?symbol=${encodeURIComponent(s)}`);
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "Not found"); return; }
      setData(json);
      setShowAllGamma(false);
    } catch { setError("Network error — check connection"); }
    finally { setLoading(false); }
  }

  const visibleGamma = showAllGamma ? data?.gammas ?? [] : (data?.gammas ?? []).slice(0, 10);

  return (
    <>
      <SiteMeta
        title="NuDat Isotope Lookup — Decay Data, Gamma Energies, Half-Life · Kojie Tools"
        description="Licensed isotope lookup for radiation protection and health physics. Provides half-life, decay mode, gamma energies and intensities, and daughter products for over 3,000 nuclides — sourced from the NNDC NuDat 3 evaluated nuclear database."
        keywords="NuDat lookup, isotope decay data, gamma energy table, half life calculator, nuclear data, NNDC, radioisotope properties"
        path="/nudat-lookup"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "NuDat Isotope Lookup",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web",
          "isAccessibleForFree": true,
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <p className="text-[13px] font-mono text-primary tracking-widest uppercase flex items-center gap-2">
            <Atom className="w-3 h-3" /> Licensed Calculator Bundle · Live IAEA Data
          </p>
          <h1 className="text-3xl font-display font-bold tracking-tight" style={{ fontVariant: "small-caps" }}>
            NuDat Live Nuclear Database
          </h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
            Search 3,300+ nuclides from the IAEA NuDat / ENSDF database — half-lives, decay modes, gamma emission energies and intensities, and approximate Γ dose rate constants. Always-current data direct from the source.
          </p>
        </div>

        {/* Search */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex gap-3">
            <input
              className="flex-1 bg-background border border-border rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary transition-colors"
              placeholder='e.g. Co-60  Cs-137  I-131  tc99m  cobalt-60'
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && lookup(query)}
            />
            <button
              onClick={() => lookup(query)}
              disabled={loading}
              className="px-5 py-3 bg-primary text-black font-bold rounded-xl text-sm flex items-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              <Search className="w-4 h-4" />
              {loading ? "Searching…" : "Look Up"}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map(s => (
              <button
                key={s}
                onClick={() => { setQuery(s); lookup(s); }}
                className="px-2.5 py-1 text-[13px] font-mono border border-border rounded-full hover:border-primary/50 hover:text-primary transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-red-400">Not found</p>
              <p className="text-xs text-muted-foreground mt-0.5">"{searched}" — check the nuclide symbol. Use format like <span className="font-mono text-foreground">Co-60</span>, <span className="font-mono text-foreground">Cs137</span>, or <span className="font-mono text-foreground">tc99m</span>.</p>
            </div>
          </div>
        )}

        {/* Results */}
        {data && (
          <div className="space-y-5 print:space-y-4" id="nudat-results">
            {/* Identity card */}
            <div className="bg-card border border-border rounded-2xl p-6 flex flex-wrap gap-6 items-start">
              <div className="w-20 h-20 rounded-2xl bg-primary/10 border-2 border-primary/30 flex flex-col items-center justify-center shrink-0">
                <span className="text-[13px] font-mono text-muted-foreground">{data.a}</span>
                <span className="text-2xl font-display font-bold text-primary leading-tight">{data.symbol}</span>
                <span className="text-[13px] font-mono text-muted-foreground">{data.z}</span>
              </div>
              <div className="flex-1 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Protons (Z)", val: data.z },
                    { label: "Neutrons (N)", val: data.n },
                    { label: "Mass Number (A)", val: data.a },
                    { label: "Spin / Parity (Jπ)", val: data.jp || "—" },
                  ].map(item => (
                    <div key={item.label} className="bg-background/60 rounded-xl p-3 text-center">
                      <p className="text-xs text-muted-foreground mb-0.5">{item.label}</p>
                      <p className="font-mono font-bold text-foreground">{item.val}</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-background/60 rounded-xl p-3">
                    <p className="text-[13px] text-muted-foreground mb-0.5">Half-Life</p>
                    <p className="font-mono font-bold text-foreground text-lg">{formatHalfLife(data.half_life)}</p>
                    {data.half_life_sec > 0 && (
                      <p className="text-[13px] text-muted-foreground mt-0.5">{data.half_life_sec.toExponential(3)} s</p>
                    )}
                  </div>
                  <div className="bg-background/60 rounded-xl p-3">
                    <p className="text-[13px] text-muted-foreground mb-1">Decay Mode(s)</p>
                    <div className="flex flex-wrap gap-1.5">
                      {data.decay_modes.filter(Boolean).map((d, i) => (
                        <span key={i} className={`px-2 py-0.5 rounded-full text-[13px] font-mono font-bold border ${decayColor(d.mode)}`}>
                          {d.mode}{d.pct && d.pct !== "100" ? ` ${d.pct}%` : ""}
                        </span>
                      ))}
                      {!data.decay_modes.filter(Boolean).length && <span className="text-sm text-green-400 font-mono font-bold">Stable</span>}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Gamma constant estimate */}
            {data.gammas.length > 0 && (
              <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-2">Approximate Γ Dose Rate Constant</p>
                <p className="text-3xl font-display font-bold text-primary">{data.gamma_constant_approx} <span className="text-base font-normal text-muted-foreground">R·cm²/(mCi·hr)</span></p>
                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{data.gamma_constant_note}</p>
              </div>
            )}

            {/* Gamma emissions */}
            {data.gammas.length > 0 ? (
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider">Gamma Emissions ({data.gammas.length} lines)</p>
                  <button onClick={() => window.print()} className="text-[13px] font-mono text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors print:hidden">
                    <Printer className="w-3 h-3" /> Print
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-background/30">
                        <th className="px-4 py-2.5 text-left font-mono text-muted-foreground">#</th>
                        <th className="px-4 py-2.5 text-left font-mono text-muted-foreground">Energy (keV)</th>
                        <th className="px-4 py-2.5 text-left font-mono text-muted-foreground">Intensity (%)</th>
                        <th className="px-4 py-2.5 text-left font-mono text-muted-foreground">Multipolarity</th>
                        <th className="px-4 py-2.5 text-left font-mono text-muted-foreground">Contribution to Γ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleGamma.map((g, i) => {
                        const contrib = 0.5 * (g.energy_keV / 1000) * (g.intensity_pct / 100);
                        return (
                          <tr key={i} className="border-b border-border/50 hover:bg-background/40 transition-colors">
                            <td className="px-4 py-2.5 font-mono text-muted-foreground">{i + 1}</td>
                            <td className="px-4 py-2.5 font-mono font-bold text-foreground">{g.energy_keV.toFixed(2)}</td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-1.5 bg-background rounded-full overflow-hidden">
                                  <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(g.intensity_pct, 100)}%` }} />
                                </div>
                                <span className="font-mono text-foreground">{g.intensity_pct.toFixed(3)}</span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-muted-foreground">{g.multipolarity || "—"}</td>
                            <td className="px-4 py-2.5 font-mono text-muted-foreground">{contrib.toExponential(3)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {data.gammas.length > 10 && (
                  <button
                    onClick={() => setShowAllGamma(v => !v)}
                    className="w-full py-2.5 text-xs font-mono text-muted-foreground hover:text-primary flex items-center justify-center gap-1.5 transition-colors border-t border-border"
                  >
                    {showAllGamma ? <><ChevronUp className="w-3 h-3" /> Show top 10 only</> : <><ChevronDown className="w-3 h-3" /> Show all {data.gammas.length} gamma lines</>}
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-orange-500/10 border border-orange-500/20 rounded-2xl p-5">
                <p className="text-sm font-bold text-orange-400">No significant gamma emissions</p>
                <p className="text-xs text-muted-foreground mt-1">This nuclide decays without significant external gamma radiation. External dose rates are negligible — internal contamination may still be hazardous (see decay mode above).</p>
              </div>
            )}

            {/* Nuclear data info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: "Atomic Mass (u)", val: data.atomic_mass || "—" },
                { label: "Binding Energy (keV/A)", val: data.binding_energy || "—" },
                { label: "Mass Excess (keV)", val: data.mass_excess || "—" },
              ].map(item => (
                <div key={item.label} className="bg-card border border-border rounded-xl p-4 text-center">
                  <p className="text-[13px] text-muted-foreground">{item.label}</p>
                  <p className="font-mono font-bold text-sm mt-0.5">{item.val}</p>
                </div>
              ))}
            </div>

            {/* Source footer */}
            <div className="flex items-center justify-between text-[13px] font-mono text-muted-foreground border-t border-border pt-3">
              <span>Source: {data.source} · Retrieved: {new Date(data.retrieved).toUTCString()}</span>
              <a href="https://www.nndc.bnl.gov/nudat3/" target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-primary transition-colors">
                NNDC NuDat 3 <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        {/* Beta-only disclaimer */}
        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed print:hidden">
          <span className="font-bold text-foreground">Note:</span> Γ constant values are estimated from IAEA decay data using the simplified formula Γ ≈ Σ(0.5 × E_MeV × I_frac). For regulatory shielding calculations, use published Γ constants from NCRP or manufacturer data sheets. Pure beta emitters (H-3, C-14, Sr-90, Pu-239) show no gamma lines and produce negligible external dose — internal contamination hazard applies.
        </div>
      </div>

      <style>{`@media print { .print\\:hidden { display: none !important; } }`}</style>
    </div>
    </>
  );
}
