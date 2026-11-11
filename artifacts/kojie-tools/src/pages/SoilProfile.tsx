import { useState } from "react";
import { Mountain, Search, Printer, AlertTriangle, ExternalLink, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const API = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

interface Horizon {
  name: string;
  depth_top_cm: string; depth_bot_cm: string;
  sand_pct: string; silt_pct: string; clay_pct: string;
  organic_matter_pct: string; ksat_microms: string;
  awc_cm_per_cm: string; lep: string;
  bulk_density_gcc: string; ph: string;
  texture_class: string;
}
interface SoilComponent {
  name: string; pct: number; slope_pct: string;
  drainage_class: string; horizons: Horizon[];
}
interface SoilResult {
  location: { lat: number; lon: number };
  map_unit: string; mukey: string;
  components: SoilComponent[];
  source: string; retrieved: string;
  message?: string;
}

function fmtV(v: string | null | undefined, decimals = 1, suffix = "") {
  if (v === null || v === undefined || v === "") return "—";
  const n = parseFloat(v);
  if (isNaN(n)) return v;
  return n.toFixed(decimals) + suffix;
}

function textureColor(tc: string): string {
  const t = tc.toLowerCase();
  if (t.includes("clay") && !t.includes("loam")) return "bg-red-500/15 text-red-300 border-red-500/20";
  if (t.includes("silt")) return "bg-blue-500/15 text-blue-300 border-blue-500/20";
  if (t.includes("sand")) return "bg-yellow-500/15 text-yellow-300 border-yellow-500/20";
  if (t.includes("loam")) return "bg-green-500/15 text-green-300 border-green-500/20";
  return "bg-border/30 text-muted-foreground border-border";
}

function drainageColor(dc: string): string {
  const d = (dc || "").toLowerCase();
  if (d.includes("well") || d.includes("excessively")) return "text-green-400";
  if (d.includes("moderate")) return "text-yellow-400";
  if (d.includes("poor") || d.includes("very poor")) return "text-red-400";
  if (d.includes("somewhat poor")) return "text-orange-400";
  return "text-muted-foreground";
}

function sandBar(s: string, si: string, c: string) {
  const sv = parseFloat(s); const siv = parseFloat(si); const cv = parseFloat(c);
  if (isNaN(sv) || isNaN(siv) || isNaN(cv)) return null;
  return (
    <div className="flex h-2 rounded-full overflow-hidden w-full">
      <div className="bg-yellow-400/70" style={{ width: `${sv}%` }} title={`Sand ${sv.toFixed(0)}%`} />
      <div className="bg-blue-400/70" style={{ width: `${siv}%` }} title={`Silt ${siv.toFixed(0)}%`} />
      <div className="bg-red-400/70" style={{ width: `${cv}%` }} title={`Clay ${cv.toFixed(0)}%`} />
    </div>
  );
}

export default function SoilProfile() {
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [mode, setMode] = useState<"address" | "coords">("address");
  const [result, setResult] = useState<SoilResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  async function run() {
    setLoading(true); setError(""); setResult(null);
    try {
      const params = new URLSearchParams();
      if (mode === "address") {
        if (!address.trim()) { setError("Enter a US address"); setLoading(false); return; }
        params.set("address", address);
      } else {
        if (!lat || !lon) { setError("Enter latitude and longitude"); setLoading(false); return; }
        params.set("latitude", lat);
        params.set("longitude", lon);
      }
      const res = await fetch(`${API()}/soils/profile?${params}`);
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "Query failed"); return; }
      setResult(json);
      const initExpanded: Record<string, boolean> = {};
      json.components?.forEach((_: any, i: number) => { if (i === 0) initExpanded[i] = true; });
      setExpanded(initExpanded);
    } catch { setError("Network error"); }
    finally { setLoading(false); }
  }

  return (
    <>
      <SiteMeta
        title="Soil Profile & Site Classification — ASCE 7 Site Class A–F · Kojie Tools"
        description="Licensed soil profile and ASCE 7 Site Class lookup. Classifies the site (A–F) from average shear-wave velocity (Vs30), SPT N-value, or undrained shear strength for use in seismic design ground-motion adjustment factors Fa and Fv."
        keywords="ASCE 7 site class, soil profile classification, Vs30 calculator, SPT site class, seismic site coefficient Fa Fv, geotechnical site classification"
        path="/soil-profile"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "ASCE 7 Soil Profile & Site Classification",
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
            <Mountain className="w-3 h-3" /> Licensed Calculator Bundle · Live USDA NRCS Data
          </p>
          <h1 className="text-3xl font-display font-bold tracking-tight" style={{ fontVariant: "small-caps" }}>
            Soil Profile — SSURGO
          </h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
            Official USDA NRCS Web Soil Survey data for any US site — dominant soil series, horizon-by-horizon texture, hydraulic conductivity, bulk density, pH, and available water capacity for civil and geotechnical site assessment.
          </p>
        </div>

        {/* Form */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="flex gap-2">
            {(["address","coords"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-2 rounded-lg text-xs font-mono border transition-all ${mode === m ? "bg-primary/10 border-primary/30 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                {m === "address" ? "Address" : "Lat / Lon"}
              </button>
            ))}
          </div>

          {mode === "address" ? (
            <div>
              <label className="block text-xs font-mono text-muted-foreground mb-1.5">Site Address (US)</label>
              <input
                className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
                placeholder="e.g. 101 Convention Center Dr, Russellville AR 72801"
                value={address}
                onChange={e => setAddress(e.target.value)}
                onKeyDown={e => e.key === "Enter" && run()}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">Latitude (decimal °N)</label>
                <input className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary"
                  placeholder="35.2784" value={lat} onChange={e => setLat(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">Longitude (decimal °)</label>
                <input className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary"
                  placeholder="-93.1332" value={lon} onChange={e => setLon(e.target.value)} />
              </div>
            </div>
          )}

          <button onClick={run} disabled={loading}
            className="w-full py-3 bg-primary text-black font-bold rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50">
            <Search className="w-4 h-4" />
            {loading ? "Querying USDA SSURGO…" : "Get Soil Profile"}
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        {result && (
          <div className="space-y-5" id="soil-results">

            {/* Map unit header */}
            <div className="bg-card border border-border rounded-2xl p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[13px] font-mono text-primary uppercase tracking-wider mb-1">SSURGO Map Unit</p>
                  <p className="text-xl font-display font-bold text-foreground">{result.map_unit}</p>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">
                    {result.location.lat.toFixed(4)}°N, {Math.abs(result.location.lon).toFixed(4)}°W · mukey {result.mukey}
                  </p>
                </div>
                <button onClick={() => window.print()}
                  className="text-xs font-mono text-muted-foreground hover:text-foreground flex items-center gap-1 print:hidden">
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
              {result.message && (
                <div className="mt-3 text-sm text-muted-foreground border-t border-border pt-3">{result.message}</div>
              )}
            </div>

            {/* Components */}
            {result.components.map((comp, ci) => (
              <div key={ci} className="bg-card border border-border rounded-2xl overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 hover:bg-background/30 transition-colors"
                  onClick={() => setExpanded(e => ({ ...e, [ci]: !e[ci] }))}
                >
                  <div className="flex items-center gap-3 text-left">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                      <span className="text-xs font-mono font-bold text-primary">{comp.pct}%</span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">{comp.name}</p>
                      <p className="text-xs font-mono text-muted-foreground flex items-center gap-2">
                        <span className={drainageColor(comp.drainage_class)}>{comp.drainage_class || "—"} drainage</span>
                        {comp.slope_pct && <span>· {comp.slope_pct}% slope</span>}
                        <span>· {comp.horizons.length} horizon{comp.horizons.length !== 1 ? "s" : ""}</span>
                      </p>
                    </div>
                  </div>
                  {expanded[ci] ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </button>

                {expanded[ci] && comp.horizons.length > 0 && (
                  <div className="border-t border-border overflow-x-auto">
                    <table className="w-full text-xs min-w-max">
                      <thead>
                        <tr className="border-b border-border bg-background/40">
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">Horizon</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">Depth (cm)</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">Texture</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground w-32">Sand / Silt / Clay</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">OM %</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">Ksat (μm/s)</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">AWC (cm/cm)</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">pH</th>
                          <th className="px-3 py-2.5 text-left font-mono text-muted-foreground">Bulk Den.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comp.horizons.map((hz, hi) => (
                          <tr key={hi} className="border-b border-border/40 hover:bg-background/30 transition-colors">
                            <td className="px-3 py-2.5 font-mono font-bold text-foreground">{hz.name}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{hz.depth_top_cm}–{hz.depth_bot_cm}</td>
                            <td className="px-3 py-2.5">
                              <span className={`px-2 py-0.5 rounded-full text-[13px] font-mono border ${textureColor(hz.texture_class)}`}>
                                {hz.texture_class}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 w-32">
                              <div className="space-y-1">
                                {sandBar(hz.sand_pct, hz.silt_pct, hz.clay_pct)}
                                <p className="text-[13px] font-mono text-muted-foreground">
                                  {fmtV(hz.sand_pct, 0)}% / {fmtV(hz.silt_pct, 0)}% / {fmtV(hz.clay_pct, 0)}%
                                </p>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{fmtV(hz.organic_matter_pct, 1)}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{fmtV(hz.ksat_microms, 2)}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{fmtV(hz.awc_cm_per_cm, 3)}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{fmtV(hz.ph, 1)}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{fmtV(hz.bulk_density_gcc, 2)} g/cc</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}

            <div className="flex items-center justify-between text-[13px] font-mono text-muted-foreground border-t border-border pt-3">
              <span>{result.source} · {new Date(result.retrieved).toUTCString()}</span>
              <a href="https://websoilsurvey.sc.egov.usda.gov/" target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-primary transition-colors">
                Web Soil Survey <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed print:hidden">
          <span className="font-bold text-foreground">Disclaimer:</span> SSURGO data represents survey-scale soil mapping (1:12,000 to 1:24,000) suitable for preliminary site assessment only. Site-specific geotechnical investigation by a licensed geotechnical engineer is required for foundation design, slope stability analysis, or environmental investigations. Data accuracy varies by survey vintage and method.
        </div>
      </div>
      <style>{`@media print { .print\\:hidden { display: none !important; } }`}</style>
    </div>
    </>
  );
}
