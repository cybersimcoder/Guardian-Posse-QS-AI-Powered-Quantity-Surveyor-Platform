import { useState } from "react";
import { CloudRain, Search, ExternalLink, AlertTriangle, Info, Loader2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const API = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;
const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}precipitation-idf`;

// Runoff coefficients C by land cover — ASCE MOP 36 / TR-55
const RUNOFF_COEFFS: { label: string; C: number; group: string }[] = [
  { group: "Developed",   label: "Downtown business (85-95% imp.)",   C: 0.90 },
  { group: "Developed",   label: "Neighborhood business (70-85% imp.)",C: 0.75 },
  { group: "Developed",   label: "Single-family residential",          C: 0.40 },
  { group: "Developed",   label: "Multi-unit residential (attached)",  C: 0.65 },
  { group: "Developed",   label: "Industrial, light",                  C: 0.55 },
  { group: "Developed",   label: "Industrial, heavy",                  C: 0.70 },
  { group: "Developed",   label: "Parking lots, driveways",            C: 0.85 },
  { group: "Developed",   label: "Lawns — flat, sandy (2% slope)",     C: 0.10 },
  { group: "Developed",   label: "Lawns — flat, heavy soil (2% slope)",C: 0.17 },
  { group: "Developed",   label: "Lawns — steep, heavy soil (7%+)",    C: 0.35 },
  { group: "Undeveloped", label: "Wooded / forest",                    C: 0.15 },
  { group: "Undeveloped", label: "Cultivated fields",                  C: 0.35 },
  { group: "Undeveloped", label: "Meadows / prairie",                  C: 0.25 },
  { group: "Undeveloped", label: "Bare soil / gravel",                 C: 0.60 },
];

const RETURN_PERIODS = ["2yr","5yr","10yr","25yr","50yr","100yr"];
const DISPLAY_DURATIONS = ["5-min","10-min","15-min","30-min","60-min","2-hr","3-hr","6-hr","12-hr","24-hr"];

// Tc methods
function kirpich(L_ft: number, S_ftft: number): number {
  // Tc (min) = 0.0078 × L^0.77 × S^-0.385 — Kirpich (1940)
  return 0.0078 * Math.pow(L_ft, 0.77) * Math.pow(S_ftft, -0.385);
}
function faa(C: number, L_ft: number, H_ft: number): number {
  // Tc (min) = 1.8(1.1 - C) × L^0.5 / H^0.333 — FAA Airport Drainage
  return 1.8 * (1.1 - C) * Math.pow(L_ft, 0.5) / Math.pow(H_ft, 0.333);
}

interface IDFResult {
  location: { lat: number; lon: number; address: string };
  idf: Record<string, Record<string, { depth_in: number; intensity_inh: number }>>;
  return_periods_yr: number[];
  noaa_url: string;
  retrieved: string;
}

function durationToHours(dur: string): number {
  if (dur.includes("min")) return parseInt(dur) / 60;
  if (dur.includes("hr"))  return parseInt(dur);
  if (dur.includes("day")) return parseInt(dur) * 24;
  return 1;
}

function findBestIntensity(idf: IDFResult["idf"], tcMin: number, returnPeriod: string): number | null {
  // Find the duration closest to tc
  const tcHr = tcMin / 60;
  let bestDur = "";
  let bestDiff = Infinity;
  for (const dur of DISPLAY_DURATIONS) {
    const diff = Math.abs(durationToHours(dur) - tcHr);
    if (diff < bestDiff) { bestDiff = diff; bestDur = dur; }
  }
  return idf[bestDur]?.[returnPeriod]?.intensity_inh ?? null;
}

export default function PrecipitationIDF() {
  const [address, setAddress] = useState("");
  const [lat, setLat]         = useState("");
  const [lon, setLon]         = useState("");
  const [mode, setMode]       = useState<"address"|"coords">("address");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [result, setResult]   = useState<IDFResult | null>(null);
  const [selectedRP, setSelectedRP] = useState("10yr");

  // Rational Method state
  const [area, setArea]       = useState("");       // acres
  const [cVal, setCVal]       = useState("");       // manual C
  const [cPreset, setCPreset] = useState("");       // preset index
  const [tcMethod, setTcMethod] = useState<"manual"|"kirpich"|"faa">("manual");
  const [tcManual, setTcManual] = useState("");
  const [L, setL]             = useState("");       // ft
  const [S, setS]             = useState("");       // ft/ft slope
  const [H, setH]             = useState("");       // ft vertical drop (FAA)
  const [qResult, setQResult] = useState<null|{ Q: number; i: number; C: number; tc: number; area: number }>(null);
  const [qError, setQError]   = useState("");

  async function fetchIDF() {
    setLoading(true); setError(""); setResult(null); setQResult(null);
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
      const r = await fetch(`${API()}/noaa/precipitation-idf?${params}`);
      const json = await r.json();
      if (!r.ok) {
        setError(json.error ?? json.message ?? "NOAA lookup failed");
        return;
      }
      setResult(json);
    } catch {
      setError("Could not reach the precipitation API — check network connection");
    } finally {
      setLoading(false);
    }
  }

  function computeRational() {
    setQError(""); setQResult(null);
    if (!result) { setQError("Fetch IDF data for the site first"); return; }
    const A    = parseFloat(area);
    const Cnum = parseFloat(cVal) || (cPreset ? RUNOFF_COEFFS[parseInt(cPreset)].C : NaN);
    if (!A || A <= 0)              { setQError("Enter drainage area (acres)"); return; }
    if (isNaN(Cnum) || Cnum <= 0) { setQError("Enter or select runoff coefficient C"); return; }

    let tc = 0;
    if (tcMethod === "manual") {
      tc = parseFloat(tcManual);
      if (!tc || tc <= 0) { setQError("Enter time of concentration (minutes)"); return; }
    } else if (tcMethod === "kirpich") {
      const Ln = parseFloat(L); const Sn = parseFloat(S);
      if (!Ln || !Sn) { setQError("Enter flow path length and slope"); return; }
      tc = kirpich(Ln, Sn);
    } else if (tcMethod === "faa") {
      const Ln = parseFloat(L); const Hn = parseFloat(H);
      if (!Ln || !Hn) { setQError("Enter flow path length and vertical drop"); return; }
      tc = faa(Cnum, Ln, Hn);
    }

    // Find intensity at Tc from IDF
    const i = findBestIntensity(result.idf, tc, selectedRP);
    if (i === null) { setQError("Could not find IDF intensity for this Tc and return period"); return; }

    const Q = Cnum * i * A;
    setQResult({ Q, i, C: Cnum, tc, area: A });
  }

  const fmt = (v: number, d = 3) => v.toFixed(d);

  return (
    <>
      <SiteMeta
        title="NOAA Atlas 14 Precipitation IDF + Rational Method — Any US Location"
        description="Live NOAA Atlas 14 precipitation intensity-duration-frequency (IDF) data for any US address. Includes Rational Method stormwater peak flow calculator Q = CiA."
        canonical={canonical}
      />

      <div className="max-w-4xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>CIVIL</span><span className="opacity-40">/</span><span>HYDROLOGY</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <CloudRain className="text-emerald-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">NOAA Precipitation IDF + Rational Method</h1>
            <p className="text-muted-foreground mt-1">
              Live NOAA Atlas 14 intensity-duration-frequency data for any US location — then size your storm drain or detention basin with Q = CiA.
            </p>
          </div>
        </div>

        {/* ── Location Input ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-4">PROJECT LOCATION</h2>
          <div className="flex gap-2 mb-4">
            {(["address","coords"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                  mode === m ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                }`}>
                {m === "address" ? "US Address" : "Lat / Lon"}
              </button>
            ))}
          </div>
          {mode === "address" ? (
            <input value={address} onChange={e => setAddress(e.target.value)}
              onKeyDown={e => e.key === "Enter" && fetchIDF()}
              placeholder="123 Main St, Little Rock, AR 72201"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <input value={lat} onChange={e => setLat(e.target.value)} placeholder="Latitude (e.g. 34.746)"
                className="bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <input value={lon} onChange={e => setLon(e.target.value)} placeholder="Longitude (e.g. -92.289)"
                className="bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          )}
          <button onClick={fetchIDF} disabled={loading}
            className="mt-3 flex items-center gap-2 bg-primary text-black font-semibold px-5 py-2 rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-60">
            {loading ? <Loader2 size={16} className="animate-spin"/> : <Search size={16}/>}
            {loading ? "Fetching NOAA data…" : "Fetch Precipitation IDF"}
          </button>
          {error && (
            <div className="mt-3 flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <AlertTriangle size={16} className="shrink-0 mt-0.5"/>
              {error}
            </div>
          )}
        </div>

        {/* ── IDF Table ── */}
        {result && (
          <div className="rounded-xl border border-emerald-400/30 bg-card p-6 mb-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">PRECIPITATION FREQUENCY — NOAA ATLAS 14</h2>
                <p className="text-sm text-foreground mt-1">{result.location.address}</p>
                <p className="text-xs text-muted-foreground">{result.location.lat.toFixed(4)}°N, {Math.abs(result.location.lon).toFixed(4)}°W · {new Date(result.retrieved).toLocaleDateString()}</p>
              </div>
              <a href={result.noaa_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-emerald-400 hover:underline">
                <ExternalLink size={12}/> NOAA PFDS
              </a>
            </div>

            {/* Return period selector */}
            <div className="flex gap-2 mb-4 flex-wrap">
              <span className="text-xs text-muted-foreground self-center mr-1">Return period:</span>
              {RETURN_PERIODS.map(rp => (
                <button key={rp} onClick={() => setSelectedRP(rp)}
                  className={`px-3 py-1 rounded text-xs font-medium border transition-colors ${
                    selectedRP === rp ? "border-emerald-400 bg-emerald-400/10 text-emerald-400" : "border-border text-muted-foreground hover:border-muted-foreground"
                  }`}>
                  {rp.replace("yr"," yr")}
                </button>
              ))}
            </div>

            {/* IDF table — intensity rows */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left px-3 py-2 text-muted-foreground font-mono uppercase tracking-wider">Duration</th>
                    {RETURN_PERIODS.map(rp => (
                      <th key={rp} className={`text-right px-3 py-2 font-mono uppercase tracking-wider ${rp === selectedRP ? "text-emerald-400" : "text-muted-foreground"}`}>
                        {rp.replace("yr","-yr")}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DISPLAY_DURATIONS.filter(d => result.idf[d]).map(dur => (
                    <tr key={dur} className="border-b border-border/50 hover:bg-muted/20">
                      <td className="px-3 py-2 font-medium text-foreground">{dur}</td>
                      {RETURN_PERIODS.map(rp => {
                        const row = result.idf[dur]?.[rp];
                        return (
                          <td key={rp} className={`text-right px-3 py-2 font-mono ${rp === selectedRP ? "text-emerald-400 font-bold" : "text-muted-foreground"}`}>
                            {row ? `${fmt(row.intensity_inh)} in/hr` : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex gap-2 text-xs text-muted-foreground">
              <Info size={12} className="shrink-0 mt-0.5"/>
              Values shown are rainfall intensity (in/hr) = depth / duration. Source: NOAA Atlas 14 (partial duration series). Use for hydraulic design per local drainage criteria.
            </div>
          </div>
        )}

        {/* ── Rational Method ── */}
        {result && (
          <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">RATIONAL METHOD — Q = CiA</h2>
            <p className="text-xs text-muted-foreground">
              Using live NOAA IDF data for this site. Select return period above, then enter drainage basin parameters.
            </p>

            {/* Runoff coefficient */}
            <div>
              <label className="block text-sm font-medium mb-1">Runoff Coefficient (C)</label>
              <div className="grid grid-cols-2 gap-3">
                <select value={cPreset} onChange={e => { setCPreset(e.target.value); if (e.target.value) setCVal(String(RUNOFF_COEFFS[parseInt(e.target.value)].C)); }}
                  className="bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                  <option value="">Select land cover preset…</option>
                  {RUNOFF_COEFFS.map((r, i) => (
                    <option key={i} value={i}>{r.label} (C={r.C})</option>
                  ))}
                </select>
                <div className="flex gap-2 items-center">
                  <input type="number" min="0" max="1" step="0.01" value={cVal} onChange={e => { setCVal(e.target.value); setCPreset(""); }}
                    placeholder="e.g. 0.65"
                    className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                  <span className="text-sm text-muted-foreground shrink-0">manual C</span>
                </div>
              </div>
            </div>

            {/* Area */}
            <div>
              <label className="block text-sm font-medium mb-1">Drainage Area (acres)</label>
              <input type="number" min="0" step="any" value={area} onChange={e => setArea(e.target.value)}
                placeholder="e.g. 25"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>

            {/* Tc method */}
            <div>
              <label className="block text-sm font-medium mb-2">Time of Concentration Method</label>
              <div className="flex gap-2 flex-wrap mb-3">
                {(["manual","kirpich","faa"] as const).map(m => (
                  <button key={m} onClick={() => setTcMethod(m)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      tcMethod === m ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-muted-foreground"
                    }`}>
                    {m === "manual" ? "Manual entry" : m === "kirpich" ? "Kirpich (1940)" : "FAA Drainage"}
                  </button>
                ))}
              </div>

              {tcMethod === "manual" && (
                <div className="flex gap-3 items-center">
                  <input type="number" min="1" step="1" value={tcManual} onChange={e => setTcManual(e.target.value)}
                    placeholder="minutes"
                    className="w-40 bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                  <span className="text-sm text-muted-foreground">minutes</span>
                </div>
              )}

              {(tcMethod === "kirpich" || tcMethod === "faa") && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Flow Path Length (ft)</label>
                    <input type="number" min="0" step="1" value={L} onChange={e => setL(e.target.value)}
                      placeholder="ft"
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                  </div>
                  {tcMethod === "kirpich" ? (
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Average Slope (ft/ft)</label>
                      <input type="number" min="0" step="0.001" value={S} onChange={e => setS(e.target.value)}
                        placeholder="e.g. 0.01"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                      <p className="text-xs text-muted-foreground mt-1">e.g. 1 ft drop per 100 ft = 0.01</p>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Vertical Drop H (ft)</label>
                      <input type="number" min="0" step="0.1" value={H} onChange={e => setH(e.target.value)}
                        placeholder="ft"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                    </div>
                  )}
                </div>
              )}
            </div>

            <button onClick={computeRational}
              className="w-full bg-emerald-500 text-black font-bold py-2.5 rounded-xl hover:bg-emerald-400 transition-colors">
              Calculate Peak Flow Q
            </button>

            {qError && (
              <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
                <AlertTriangle size={14} className="shrink-0 mt-0.5"/>
                {qError}
              </div>
            )}

            {qResult && (
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-5">
                <div className="grid grid-cols-3 gap-4 text-center mb-3">
                  <div className="bg-black/20 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground mb-1">Peak Flow Q</p>
                    <p className="text-2xl font-mono font-bold text-emerald-400">{qResult.Q.toFixed(1)} cfs</p>
                    <p className="text-xs text-muted-foreground">{(qResult.Q * 448.83).toFixed(0)} gpm</p>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground mb-1">Design Intensity i</p>
                    <p className="text-xl font-mono font-bold text-foreground">{fmt(qResult.i)} in/hr</p>
                    <p className="text-xs text-muted-foreground">NOAA · {selectedRP.replace("yr"," yr")} storm</p>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground mb-1">Tc</p>
                    <p className="text-xl font-mono font-bold text-foreground">{qResult.tc.toFixed(1)} min</p>
                    <p className="text-xs text-muted-foreground">C={qResult.C} · A={qResult.area} ac</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground text-center">Q = C × i × A = {qResult.C} × {fmt(qResult.i)} × {qResult.area} ac = {qResult.Q.toFixed(2)} cfs</p>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-3 text-xs text-muted-foreground bg-muted/20 border border-border rounded-xl p-4 mt-4">
          <Info size={14} className="shrink-0 mt-0.5"/>
          <div>
            <p className="text-foreground font-medium mb-1">NOAA Atlas 14 — data coverage</p>
            <p>Contiguous US, Hawaii, Puerto Rico, and US Virgin Islands. Alaska uses NOAA Atlas 14 Volume 7. The Rational Method (Q=CiA) is valid for drainage areas typically &lt;200 acres. For larger basins, use TR-55/TR-20 or HEC-HMS.</p>
          </div>
        </div>
      </div>
    </>
  );
}
