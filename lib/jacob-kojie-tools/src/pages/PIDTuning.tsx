import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Settings2 } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}pid-tuning`;

function Gain({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className="text-2xl font-mono font-bold text-sky-400">{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1">{label}</p>
    </div>
  );
}

type PIDResult = { kp: number; ki: number; kd: number; ti: number; td: number; method: string; };

function tuneIMC(Kp: number, tau: number, theta: number, tauC: number): PIDResult {
  const Kc = (tau + theta / 2) / (Kp * (tauC + theta / 2));
  const Ti  = tau + theta / 2;
  const Td  = (tau * theta) / (2 * tau + theta);
  return { kp: Kc, ki: Kc / Ti, kd: Kc * Td, ti: Ti, td: Td, method: "IMC-PID" };
}

function tuneZNOpenLoop(Kp: number, tau: number, theta: number): { P: PIDResult; PI: PIDResult; PID: PIDResult } {
  const KpP   = 1 / (Kp * theta / tau);
  const KpPI  = 0.9 / (Kp * theta / tau);
  const KpPID = 1.2 / (Kp * theta / tau);
  const TiPI  = 3.33 * theta;
  const TiPID = 2 * theta;
  const TdPID = 0.5 * theta;
  return {
    P:   { kp: KpP,   ki: 0,           kd: 0,           ti: Infinity, td: 0,     method: "Z-N Open Loop — P" },
    PI:  { kp: KpPI,  ki: KpPI / TiPI, kd: 0,           ti: TiPI,     td: 0,     method: "Z-N Open Loop — PI" },
    PID: { kp: KpPID, ki: KpPID/TiPID, kd: KpPID*TdPID, ti: TiPID,   td: TdPID, method: "Z-N Open Loop — PID" },
  };
}

function tuneZNClosedLoop(Ku: number, Pu: number): { P: PIDResult; PI: PIDResult; PID: PIDResult } {
  return {
    P:   { kp: 0.5*Ku,   ki: 0,                     kd: 0,                     ti: Infinity, td: 0,         method: "Z-N Ultimate Gain — P" },
    PI:  { kp: 0.45*Ku,  ki: 0.45*Ku / (0.833*Pu),  kd: 0,                     ti: 0.833*Pu, td: 0,         method: "Z-N Ultimate Gain — PI" },
    PID: { kp: 0.6*Ku,   ki: 0.6*Ku / (0.5*Pu),     kd: 0.6*Ku * 0.125*Pu,    ti: 0.5*Pu,   td: 0.125*Pu, method: "Z-N Ultimate Gain — PID" },
  };
}

function tuneCohenCoon(Kp: number, tau: number, theta: number): { PI: PIDResult; PID: PIDResult } {
  const r = theta / tau;
  const KcPI  = (1/Kp) * (tau/theta) * (0.9 + r/12);
  const TiPI  = theta * (30 + 3*r) / (9 + 20*r);
  const KcPID = (1/Kp) * (tau/theta) * (4/3 + r/4);
  const TiPID = theta * (32 + 6*r) / (13 + 8*r);
  const TdPID = theta * 4 / (11 + 2*r);
  return {
    PI:  { kp: KcPI,  ki: KcPI / TiPI,   kd: 0,             ti: TiPI,  td: 0,     method: "Cohen-Coon — PI" },
    PID: { kp: KcPID, ki: KcPID / TiPID, kd: KcPID * TdPID, ti: TiPID, td: TdPID, method: "Cohen-Coon — PID" },
  };
}

export default function PIDTuning() {
  const [mode, setMode] = useState<"fopdt" | "ultimate">("fopdt");
  const [Kp,    setKpField]  = useState("2.0");
  const [tau,   setTau]      = useState("60");
  const [theta, setTheta]    = useState("10");
  const [tauC,  setTauC]     = useState("20");
  const [Ku,    setKu]       = useState("");
  const [Pu,    setPu]       = useState("");
  const [results, setResults] = useState<PIDResult[] | null>(null);
  const [error, setError]    = useState("");

  function calculate() {
    setError(""); setResults(null);
    if (mode === "fopdt") {
      const kp    = parseFloat(Kp);
      const t     = parseFloat(tau);
      const th    = parseFloat(theta);
      const tc    = parseFloat(tauC) || t * 0.2;
      if (!kp || kp <= 0)  { setError("Process gain must be > 0."); return; }
      if (!t  || t  <= 0)  { setError("Time constant τ must be > 0."); return; }
      if (!th || th <= 0)  { setError("Dead time θ must be > 0."); return; }
      if (th >= t)          { setError("Dead time should be < time constant for typical control loops."); return; }
      const zn = tuneZNOpenLoop(kp, t, th);
      const cc = tuneCohenCoon(kp, t, th);
      const imc = tuneIMC(kp, t, th, tc);
      setResults([zn.PID, zn.PI, cc.PID, cc.PI, imc]);
    } else {
      const ku = parseFloat(Ku);
      const pu = parseFloat(Pu);
      if (!ku || ku <= 0) { setError("Ultimate gain Ku must be > 0."); return; }
      if (!pu || pu <= 0) { setError("Ultimate period Pu must be > 0."); return; }
      const zn = tuneZNClosedLoop(ku, pu);
      setResults([zn.PID, zn.PI, zn.P]);
    }
  }

  return (
    <>
      <SiteMeta
        title="PID Tuning Calculator — Ziegler-Nichols, IMC-PID, Cohen-Coon"
        description="Calculate PID gains (Kp, Ki, Kd) from FOPDT process model or ultimate gain using Ziegler-Nichols open/closed loop, IMC-PID, and Cohen-Coon tuning methods."
        keywords="PID tuning calculator, Ziegler-Nichols, IMC PID, Cohen-Coon, control loop, process control, Kp Ki Kd"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "PID Tuning Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Settings2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">PID Tuning Calculator</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">Calculate Kp, Ki, Kd from a FOPDT process model (open-loop step test) or ultimate gain/period (closed-loop). Compares Ziegler-Nichols, IMC-PID, and Cohen-Coon side by side.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="flex gap-2">
            {(["fopdt", "ultimate"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${mode === m ? "bg-sky-400/20 text-sky-400 border border-sky-400/30" : "border border-border text-muted-foreground hover:text-foreground"}`}>
                {m === "fopdt" ? "FOPDT Process Model (Step Test)" : "Ultimate Gain / Period"}
              </button>
            ))}
          </div>

          {mode === "fopdt" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Process Gain Kp (PV change / MV change)</Label>
                <Input value={Kp} onChange={e => setKpField(e.target.value)} placeholder="e.g. 2.0" />
                <p className="text-xs text-muted-foreground">ΔPV ÷ ΔMV at steady state from open-loop step test</p>
              </div>
              <div className="space-y-1.5">
                <Label>Time Constant τ (same unit as θ)</Label>
                <Input value={tau} onChange={e => setTau(e.target.value)} placeholder="e.g. 60 sec" />
                <p className="text-xs text-muted-foreground">Time to reach 63.2% of final PV change after step</p>
              </div>
              <div className="space-y-1.5">
                <Label>Dead Time θ (same unit as τ)</Label>
                <Input value={theta} onChange={e => setTheta(e.target.value)} placeholder="e.g. 10 sec" />
                <p className="text-xs text-muted-foreground">Lag before PV begins to respond to step change</p>
              </div>
              <div className="space-y-1.5">
                <Label>Desired Closed-Loop τc (IMC only)</Label>
                <Input value={tauC} onChange={e => setTauC(e.target.value)} placeholder="e.g. 20 sec (blank = 2θ)" />
                <p className="text-xs text-muted-foreground">Larger τc → slower, more conservative; smaller → faster, aggressive</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Ultimate Gain Ku</Label>
                <Input value={Ku} onChange={e => setKu(e.target.value)} placeholder="e.g. 5.0" />
                <p className="text-xs text-muted-foreground">Proportional gain that causes sustained oscillation</p>
              </div>
              <div className="space-y-1.5">
                <Label>Ultimate Period Pu (sec)</Label>
                <Input value={Pu} onChange={e => setPu(e.target.value)} placeholder="e.g. 40 sec" />
                <p className="text-xs text-muted-foreground">Period of sustained oscillation at ultimate gain</p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Calculate PID Gains
          </Button>
        </div>

        {results && (
          <div className="space-y-4">
            {results.map(r => (
              <div key={r.method} className="bg-card border border-border rounded-2xl p-5">
                <p className="text-xs font-mono text-sky-400 uppercase tracking-widest mb-3">{r.method}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <Gain label="Kp — Proportional" value={r.kp.toFixed(4)} />
                  <Gain label="Ki — Integral (1/s)" value={r.ki > 0 ? r.ki.toFixed(6) : "—"} sub={r.ti !== Infinity && r.ti > 0 ? `Ti = ${r.ti.toFixed(2)}s` : "no integral"} />
                  <Gain label="Kd — Derivative (s)" value={r.kd > 0 ? r.kd.toFixed(4) : "—"} sub={r.td > 0 ? `Td = ${r.td.toFixed(2)}s` : "no derivative"} />
                </div>
                <p className="text-xs text-muted-foreground mt-3 font-mono">
                  PID form: u(t) = {r.kp.toFixed(3)}·e + {r.ki > 0 ? r.ki.toFixed(5) : "0"}·∫e dt + {r.kd > 0 ? r.kd.toFixed(4) : "0"}·de/dt
                </p>
              </div>
            ))}

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest">Standard Reference</p>
              <p>Ziegler-Nichols open-loop rules (1942). Cohen-Coon (1953) adds dead-time correction. IMC-PID from Rivera, Morari & Skogestad (1986) — τc is your one tuning knob. Ki = Kp/Ti, Kd = Kp·Td. For parallel PID form (ISA standard): output = Kp·e + Ki·∫e + Kd·de/dt. Always validate against actual process — Z-N produces quarter-decay response which may be too aggressive for your application.</p>
            </div>
            <SaveToProject
              tool="pid-tuning"
              toolLabel="PID Tuning Calculator"
              inputs={{ mode, Kp, tau, theta, tauC, Ku, Pu }}
              outputs={results[0] ? { method: results[0].method, kp: +results[0].kp.toFixed(4), ki: +results[0].ki.toFixed(6), kd: +results[0].kd.toFixed(4) } : {}}
              resultSummary={results[0] ? `${results[0].method} Kp=${results[0].kp.toFixed(3)}` : undefined}
            />
          </div>
        )}
      </div>
    </>
  );
}
