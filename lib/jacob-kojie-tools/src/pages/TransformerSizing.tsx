import { useState } from "react";
import { Zap, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}transformer-sizing`;

// Standard kVA ratings (ANSI C57.12)
const STD_KVA_1PH = [0.5,1,1.5,2,3,5,7.5,10,15,25,37.5,50,75,100,167,250,333,500];
const STD_KVA_3PH = [3,6,9,15,30,45,75,112.5,150,225,300,500,750,1000,1500,2000,2500];

// Standard breaker sizes (NEC 240.6)
const STD_BREAKERS = [15,20,25,30,35,40,45,50,60,70,80,90,100,110,125,150,175,200,225,250,300,350,400,450,500,600,800,1000,1200,1600,2000];

function nextKVA(kva: number, phase: string): number {
  const list = phase === "1" ? STD_KVA_1PH : STD_KVA_3PH;
  return list.find(s => s >= kva) ?? kva * 1.25;
}
function nextBreaker(amps: number): number {
  return STD_BREAKERS.find(b => b >= amps) ?? Math.ceil(amps / 100) * 100;
}

interface Result {
  S_required: number; kVA_std: number;
  // Primary
  I_primary: number; I_pri_protection: number; primary_breaker: number;
  // Secondary
  I_secondary: number; I_sec_protection: number; secondary_breaker: number;
  // LV fault current
  I_fault_LV: number;
  // Impedance
  Zpu: number;
  // Nameplate data
  phase: string; HV: number; LV: number;
}

export default function TransformerSizing() {
  const [phase,  setPhase]  = useState("3");
  const [HV,     setHV]     = useState("480");     // primary voltage
  const [LV,     setLV]     = useState("208");     // secondary voltage
  const [load,   setLoad]   = useState("");         // load kW
  const [PF,     setPF]     = useState("0.85");
  const [Zimpct, setZimpct] = useState("5.75");    // % impedance
  const [protSch,setProtSch]= useState("primary"); // primary-only or both
  const [showRef, setShowRef] = useState(false);
  const [result,  setResult]  = useState<Result | null>(null);
  const [error,   setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const P   = parseFloat(load);
    const pf  = parseFloat(PF) || 0.85;
    const hv  = parseFloat(HV);
    const lv  = parseFloat(LV);
    const Zpct= parseFloat(Zimpct) || 5.75;

    if (!P || P <= 0)         { setError("Enter connected load (kW)"); return; }
    if (!hv || !lv || hv <= 0 || lv <= 0) { setError("Enter valid primary and secondary voltages"); return; }
    if (pf <= 0 || pf > 1)   { setError("Power factor must be between 0 and 1"); return; }

    const S_required = P / pf;  // kVA
    const kVA_std    = nextKVA(S_required, phase);
    const sqr3       = phase === "3" ? Math.sqrt(3) : 1;

    // Primary rated current (using standard kVA)
    const I_primary  = (kVA_std * 1000) / (sqr3 * hv);
    // Secondary rated current
    const I_secondary = (kVA_std * 1000) / (sqr3 * lv);

    // NEC 450.3(B) overcurrent protection
    // Primary-only: max 125% × I_primary, or next standard
    const I_pri_protection  = I_primary  * 1.25;
    const I_sec_protection  = I_secondary * 1.25;
    const primary_breaker   = nextBreaker(I_pri_protection);
    const secondary_breaker = nextBreaker(I_sec_protection);

    // LV available fault current: Isc = kVA × 1000 / (√3 × VLV × Z%)
    const Zpu = Zpct / 100;
    const I_fault_LV = (kVA_std * 1000) / (sqr3 * lv * Zpu);

    setResult({
      S_required, kVA_std,
      I_primary,  I_pri_protection,  primary_breaker,
      I_secondary, I_sec_protection, secondary_breaker,
      I_fault_LV, Zpu,
      phase, HV: hv, LV: lv,
    });
  }

  return (
    <>
      <SiteMeta
        title="Transformer Sizing Calculator — NEC 450 · kVA, Primary & Secondary Protection"
        description="Size distribution transformers per NEC Article 450. Connected load kVA, standard size selection, primary and secondary overcurrent protection, and available LV fault current."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>ELECTRICAL</span><span className="opacity-40">/</span><span>DISTRIBUTION</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Zap className="text-yellow-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">Transformer Sizing</h1>
            <p className="text-muted-foreground mt-1">
              NEC Article 450 — connected load → standard kVA rating, primary and secondary overcurrent protection per NEC 450.3(B), and available fault current at the LV bus.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Phase</label>
              <div className="flex gap-2">
                {(["3","1"]).map(p => (
                  <button key={p} onClick={() => { setPhase(p); setResult(null); }}
                    className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                      phase === p ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                    }`}>
                    {p}Ø
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Primary Voltage (V)</label>
              <select value={HV} onChange={e => { setHV(e.target.value); setResult(null); }}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {phase === "3"
                  ? ["208","240","277","480","600","2400","4160","12470","13800"].map(v => <option key={v} value={v}>{v}V</option>)
                  : ["120","208","240","277","480"].map(v => <option key={v} value={v}>{v}V</option>)
                }
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Secondary Voltage (V)</label>
              <select value={LV} onChange={e => { setLV(e.target.value); setResult(null); }}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {phase === "3"
                  ? ["120","208","240","480"].map(v => <option key={v} value={v}>{v}V</option>)
                  : ["120","240"].map(v => <option key={v} value={v}>{v}V</option>)
                }
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Connected Load (kW)</label>
              <input type="number" min="0" step="any" value={load} onChange={e => setLoad(e.target.value)}
                placeholder="e.g. 75"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Sum of all connected loads — apply demand factors before entering</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Load Power Factor</label>
              <input type="number" min="0.1" max="1" step="0.01" value={PF} onChange={e => setPF(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Use 0.85 if unknown</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Transformer %Z (Impedance)</label>
              <input type="number" min="0.1" max="20" step="0.25" value={Zimpct} onChange={e => setZimpct(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Typical: 2% for &lt;75 kVA, 5.75% for 75–500 kVA, 5.5–6% for 1000+ kVA</p>
            </div>
          </div>

          {error && (
            <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
            </div>
          )}
          <button onClick={calculate}
            className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors">
            Size Transformer →
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* kVA selection */}
            <div className="rounded-xl border border-yellow-400/30 bg-yellow-400/5 p-6">
              <p className="text-xs font-mono text-yellow-400 uppercase tracking-widest mb-3">ANSI C57.12 Standard Rating</p>
              <div className="flex items-baseline gap-3 mb-1">
                <p className="text-4xl font-mono font-bold text-yellow-400">{result.kVA_std} kVA</p>
                <p className="text-sm text-muted-foreground">{result.phase}Ø · {result.HV}V → {result.LV}V</p>
              </div>
              <p className="text-xs text-muted-foreground">
                Required = {result.S_required.toFixed(1)} kVA (from {load} kW ÷ PF {PF}). Next standard: {result.kVA_std} kVA.
              </p>
            </div>

            {/* Primary & secondary protection */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Primary — {result.HV}V</p>
                <p className="text-xs text-muted-foreground">Rated current: <span className="text-foreground font-mono font-bold">{result.I_primary.toFixed(1)} A</span></p>
                <p className="text-xs text-muted-foreground">125% = {result.I_pri_protection.toFixed(1)} A</p>
                <p className="text-lg font-mono font-bold text-primary mt-2">{result.primary_breaker} A CB</p>
                <p className="text-xs text-muted-foreground">NEC 450.3(B) — primary-only protection</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Secondary — {result.LV}V</p>
                <p className="text-xs text-muted-foreground">Rated current: <span className="text-foreground font-mono font-bold">{result.I_secondary.toFixed(1)} A</span></p>
                <p className="text-xs text-muted-foreground">125% = {result.I_sec_protection.toFixed(1)} A</p>
                <p className="text-lg font-mono font-bold text-primary mt-2">{result.secondary_breaker} A CB</p>
                <p className="text-xs text-muted-foreground">NEC 450.3(B) — secondary OCP</p>
              </div>
            </div>

            {/* LV fault current */}
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Available LV Fault Current</p>
              <p className="text-3xl font-mono font-bold text-foreground">
                {(result.I_fault_LV / 1000).toFixed(2)} kA
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Based on transformer impedance Z = {Zimpct}% ({result.Zpu.toFixed(4)} p.u.) — infinite bus assumption.
                Actual fault current will be lower due to system impedance and cable runs.
                Verify that all downstream protective devices have interrupting ratings ≥ {Math.ceil(result.I_fault_LV / 1000)} kA RMS sym.
              </p>
            </div>

            <div className="flex gap-2 text-xs text-muted-foreground border border-border rounded-xl p-3">
              <Info size={12} className="shrink-0 mt-0.5"/>
              For NEMA Premium efficiency transformers (DOE 2016 mandate): specify TP-1 / NEMA TP-2 or DOE 2016 efficiency at 35% load. Dry-type preferred for indoor locations per NEC 450.21. Verify SCCR and KAIC ratings on the secondary distribution board.
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          NEC 450 / ANSI C57.12 basis
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">kVA required:</strong> S = P_kW / PF. Select next standard size per ANSI C57.12.91.</p>
            <p><strong className="text-foreground">Rated current:</strong> I = kVA × 1000 / (√3 × V) for 3Ø; I = kVA × 1000 / V for 1Ø.</p>
            <p><strong className="text-foreground">NEC 450.3(B) OCP:</strong> Primary-only: max 125% of rated primary current (NEC Table 450.3(B) — must not exceed). Both primary + secondary: primary max 250%, secondary max 125%.</p>
            <p><strong className="text-foreground">LV fault current:</strong> Isc = kVA × 1000 / (√3 × VLV × Z_pu). This is the maximum available symmetrical short-circuit current assuming an infinite primary bus. Per NFPA 70E and NEC 110.9, all equipment must have an interrupting rating at least equal to this value.</p>
            <p><strong className="text-foreground">%Z notes:</strong> Higher %Z limits fault current but increases voltage regulation. Lower %Z improves regulation but increases fault exposure. Typical dry-type 75–500 kVA: 5.75% per IEEE C57.12.51.</p>
          </div>
        )}
      </div>
    </>
  );
}
