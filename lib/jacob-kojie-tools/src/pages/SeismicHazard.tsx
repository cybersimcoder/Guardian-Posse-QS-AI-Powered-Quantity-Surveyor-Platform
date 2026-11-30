import { useState } from "react";
import { MapPin, Search, Printer, AlertTriangle, ExternalLink, Activity } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const API = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

interface SeismicResult {
  edition: string;
  location: { latitude: number; longitude: number; address: string };
  site_class: string;
  risk_category: string;
  parameters: {
    pgam: number | null; ss: number | null; s1: number | null;
    sms: number | null; sm1: number | null; sds: number | null;
    sd1: number | null; sdc: string | null; t_l: number | null;
    cr1: number | null; crs: number | null; cv: number | null;
  };
  design_spectrum: Array<{ T: number; Sa: number }>;
  source: string; retrieved: string;
}

const SITE_CLASSES = [
  { val: "A", label: "A — Hard Rock (Vs30 > 1500 m/s)" },
  { val: "B", label: "B — Rock (760–1500 m/s)" },
  { val: "BC", label: "BC — Very Dense / Soft Rock (530–760 m/s)" },
  { val: "C", label: "C — Very Dense Soil/Soft Rock (365–530 m/s)" },
  { val: "CD", label: "CD — Stiff Soil (260–365 m/s)" },
  { val: "D", label: "D — Soft Clay / Loose Sand (180–260 m/s)" },
  { val: "DE", label: "DE — Soft Soil (<180 m/s)" },
  { val: "E", label: "E — Very Soft Soil (<150 m/s with thick soft clay)" },
];

const RISK_CATS = ["I","II","III","IV"];
const EDITIONS = [
  { val: "asce7-22", label: "ASCE 7-22 (Current)" },
  { val: "asce7-16", label: "ASCE 7-16" },
  { val: "asce7-10", label: "ASCE 7-10" },
];

function sdcColor(sdc: string | null) {
  if (!sdc) return "text-muted-foreground";
  const s = sdc.toUpperCase();
  if (s === "A") return "text-green-400";
  if (s === "B") return "text-green-300";
  if (s === "C") return "text-yellow-400";
  if (s === "D") return "text-orange-400";
  if (s >= "E") return "text-red-400";
  return "text-foreground";
}

function fmtG(v: number | null): string {
  if (v === null || v === undefined) return "—";
  return v.toFixed(3) + " g";
}
function fmtStr(v: string | null): string { return v ?? "—"; }

export default function SeismicHazard() {
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [siteClass, setSiteClass] = useState("D");
  const [riskCat, setRiskCat] = useState("II");
  const [edition, setEdition] = useState("asce7-22");
  const [mode, setMode] = useState<"address" | "coords">("address");
  const [result, setResult] = useState<SeismicResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setLoading(true); setError(""); setResult(null);
    try {
      const params = new URLSearchParams({ siteClass, riskCategory: riskCat, edition });
      if (mode === "address") {
        if (!address.trim()) { setError("Enter a US address"); setLoading(false); return; }
        params.set("address", address);
      } else {
        if (!lat || !lon) { setError("Enter latitude and longitude"); setLoading(false); return; }
        params.set("latitude", lat);
        params.set("longitude", lon);
      }
      const res = await fetch(`${API()}/seismic/hazard?${params}`);
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "Query failed"); return; }
      setResult(json);
    } catch { setError("Network error"); }
    finally { setLoading(false); }
  }

  const maxSa = result?.design_spectrum?.length
    ? Math.max(...result.design_spectrum.map(p => p.Sa))
    : 0;

  return (
    <>
      <SiteMeta
        title="Seismic Hazard Lookup — USGS PGA, Ss, S1 by Site · Kojie Tools"
        description="Licensed seismic hazard lookup tool. Returns USGS Peak Ground Acceleration (PGA), short-period (Ss) and 1-second (S1) mapped spectral accelerations for any site, used for ASCE 7 and IBC seismic design."
        keywords="seismic hazard lookup, USGS PGA, ASCE 7 Ss S1, mapped spectral acceleration, IBC seismic design, design ground motion"
        path="/seismic-hazard"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "USGS Seismic Hazard Lookup",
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
            <Activity className="w-3 h-3" /> Licensed Calculator Bundle · Live USGS Data
          </p>
          <h1 className="text-3xl font-display font-bold tracking-tight" style={{ fontVariant: "small-caps" }}>
            ASCE 7 Seismic Hazard
          </h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
            Live seismic design parameters from the USGS Hazard Design Web Services for any US site. Returns Ss, S1, SMS, SM1, SDS, SD1, Seismic Design Category (SDC), and the 5%-damped design response spectrum per ASCE 7-22/16/10.
          </p>
        </div>

        {/* Form */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          {/* Mode toggle */}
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
                placeholder="e.g. 1 Nuclear Plant Rd, Russellville AR 72801"
                value={address}
                onChange={e => setAddress(e.target.value)}
                onKeyDown={e => e.key === "Enter" && run()}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">Latitude (decimal °N)</label>
                <input className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary transition-colors"
                  placeholder="35.2784" value={lat} onChange={e => setLat(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">Longitude (decimal °W)</label>
                <input className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary transition-colors"
                  placeholder="-93.1332" value={lon} onChange={e => setLon(e.target.value)} />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono text-muted-foreground mb-1.5">Site Class</label>
              <select className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
                value={siteClass} onChange={e => setSiteClass(e.target.value)}>
                {SITE_CLASSES.map(s => <option key={s.val} value={s.val}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-muted-foreground mb-1.5">Risk Category</label>
              <select className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
                value={riskCat} onChange={e => setRiskCat(e.target.value)}>
                {RISK_CATS.map(r => <option key={r} value={r}>Category {r}{r==="II"?" (Typical)":" "}{r==="IV"?" (Essential/Nuclear)":""}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-muted-foreground mb-1.5">Standard Edition</label>
              <select className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
                value={edition} onChange={e => setEdition(e.target.value)}>
                {EDITIONS.map(e => <option key={e.val} value={e.val}>{e.label}</option>)}
              </select>
            </div>
          </div>

          <button onClick={run} disabled={loading}
            className="w-full py-3 bg-primary text-black font-bold rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50">
            <Search className="w-4 h-4" />
            {loading ? "Querying USGS…" : "Get Seismic Parameters"}
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        {result && (
          <div className="space-y-5" id="seismic-results">

            {/* Location + SDC badge */}
            <div className="bg-card border border-border rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <MapPin className="w-5 h-5 text-primary shrink-0" />
                <div>
                  <p className="text-sm font-bold text-foreground">{result.location.address}</p>
                  <p className="text-xs font-mono text-muted-foreground">{result.location.latitude.toFixed(4)}°N, {Math.abs(result.location.longitude).toFixed(4)}°W · Site Class {result.site_class} · Risk Cat {result.risk_category}</p>
                </div>
              </div>
              <div className="text-center">
                <p className="text-[13px] font-mono text-muted-foreground">Seismic Design Category</p>
                <p className={`text-5xl font-display font-bold ${sdcColor(result.parameters.sdc)}`}>{result.parameters.sdc ?? "—"}</p>
              </div>
            </div>

            {/* MCE Parameters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: "PGA (MCEg)", val: fmtG(result.parameters.pgam), note: "Peak Ground Acceleration" },
                { label: "Ss (MCEr)", val: fmtG(result.parameters.ss), note: "0.2-sec Spectral Acc." },
                { label: "S1 (MCEr)", val: fmtG(result.parameters.s1), note: "1.0-sec Spectral Acc." },
                { label: "SMS (Site-adj)", val: fmtG(result.parameters.sms), note: "0.2-sec × Fa" },
                { label: "SM1 (Site-adj)", val: fmtG(result.parameters.sm1), note: "1.0-sec × Fv" },
                { label: "TL (Long-Period)", val: result.parameters.t_l !== null ? `${result.parameters.t_l} s` : "—", note: "Long-period transition" },
              ].map(p => (
                <div key={p.label} className="bg-card border border-border rounded-xl p-4 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground">{p.label}</p>
                  <p className="text-muted-foreground text-[13px] leading-tight">{p.note}</p>
                  <p className="font-mono font-bold text-foreground text-lg mt-1">{p.val}</p>
                </div>
              ))}
            </div>

            {/* Design Parameters */}
            <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-[13px] font-mono text-primary uppercase tracking-wider mb-0.5">SDS (Design)</p>
                <p className="text-3xl font-display font-bold text-foreground">{fmtG(result.parameters.sds)}</p>
                <p className="text-[13px] text-muted-foreground">0.2-sec design Ss = ⅔ SMS</p>
              </div>
              <div>
                <p className="text-[13px] font-mono text-primary uppercase tracking-wider mb-0.5">SD1 (Design)</p>
                <p className="text-3xl font-display font-bold text-foreground">{fmtG(result.parameters.sd1)}</p>
                <p className="text-[13px] text-muted-foreground">1.0-sec design S1 = ⅔ SM1</p>
              </div>
              <div>
                <p className="text-[13px] font-mono text-primary uppercase tracking-wider mb-0.5">SDC</p>
                <p className={`text-3xl font-display font-bold ${sdcColor(result.parameters.sdc)}`}>{fmtStr(result.parameters.sdc)}</p>
                <p className="text-[13px] text-muted-foreground">Seismic Design Category</p>
              </div>
            </div>

            {/* Design spectrum chart */}
            {result.design_spectrum.length > 0 && (
              <div className="bg-card border border-border rounded-2xl p-5">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-4">5%-Damped MCEg Design Response Spectrum</p>
                <div className="relative h-48 border-l border-b border-border">
                  <svg className="w-full h-full" viewBox="0 0 800 200" preserveAspectRatio="none">
                    {result.design_spectrum.map((p, i) => {
                      if (i === 0) return null;
                      const prev = result.design_spectrum[i - 1];
                      const maxT = Math.max(...result.design_spectrum.map(pt => pt.T), 4);
                      const x1 = (prev.T / maxT) * 800;
                      const y1 = 200 - (prev.Sa / (maxSa * 1.1)) * 190;
                      const x2 = (p.T / maxT) * 800;
                      const y2 = 200 - (p.Sa / (maxSa * 1.1)) * 190;
                      return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--clr-ok)" strokeWidth="2" />;
                    })}
                  </svg>
                  <div className="absolute bottom-0 left-0 right-0 flex justify-between px-1 text-[13px] font-mono text-muted-foreground translate-y-4">
                    <span>0 s</span><span>1 s</span><span>2 s</span><span>3 s</span><span>4 s</span>
                  </div>
                  <div className="absolute top-0 left-0 bottom-0 flex flex-col justify-between pr-1 text-[13px] font-mono text-muted-foreground -translate-x-8">
                    <span>{(maxSa * 1.1).toFixed(2)}g</span><span>{(maxSa * 0.55).toFixed(2)}g</span><span>0</span>
                  </div>
                </div>
                <p className="text-[13px] text-muted-foreground mt-6">Period T (seconds) — Spectral Acceleration Sa (g)</p>
              </div>
            )}

            <div className="flex items-center justify-between text-[13px] font-mono text-muted-foreground border-t border-border pt-3">
              <span>{result.source} · {new Date(result.retrieved).toUTCString()}</span>
              <button onClick={() => window.print()} className="flex items-center gap-1 hover:text-primary transition-colors print:hidden">
                <Printer className="w-3 h-3" /> Print Report
              </button>
            </div>
          </div>
        )}

        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed print:hidden">
          <span className="font-bold text-foreground">Disclaimer:</span> Values computed from the USGS National Seismic Hazard Model and are for preliminary assessment only. Site-specific geotechnical investigation and a licensed structural engineer are required for design. Nuclear facilities (Risk Category IV) require enhanced ASCE 7 treatment and NRC 10 CFR 50 Appendix S seismic review.
        </div>
      </div>
      <style>{`@media print { .print\\:hidden { display: none !important; } }`}</style>
    </div>
    </>
  );
}
