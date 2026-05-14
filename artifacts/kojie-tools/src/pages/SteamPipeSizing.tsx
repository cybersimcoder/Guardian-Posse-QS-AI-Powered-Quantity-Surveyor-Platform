import { useState, useMemo } from "react";
import { Flame, ChevronDown, ChevronUp, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── Steam Pipe Sizing — ASME B31.1 / B31.3 ────────────────────────────────
// Given steam mass flow, pressure, and quality — select pipe schedule,
// check velocity limits, and compute pressure drop per 100 ft (Darcy-Weisbach + Crane TP-410)

// Saturated steam properties — ASME steam table lookup with linear interpolation
// Data: P_psia, Tsat (°F), vg (ft³/lbm) from ASME 2001 steam tables
// Returns: { Tsat_F, vg_ft3lb, rho_lbft3, P_psia }
const STEAM_SAT: { P: number; T: number; vg: number }[] = [
  { P: 1,     T: 101.7, vg: 333.6  },
  { P: 5,     T: 162.2, vg: 73.52  },
  { P: 10,    T: 193.2, vg: 38.42  },
  { P: 14.696,T: 212.0, vg: 26.80  },
  { P: 20,    T: 227.9, vg: 20.09  },
  { P: 30,    T: 250.3, vg: 13.74  },
  { P: 40,    T: 267.2, vg: 10.50  },
  { P: 50,    T: 281.0, vg: 8.515  },
  { P: 60,    T: 292.7, vg: 7.175  },
  { P: 80,    T: 312.0, vg: 5.474  },
  { P: 100,   T: 327.8, vg: 4.432  },
  { P: 120,   T: 341.2, vg: 3.730  },
  { P: 150,   T: 358.4, vg: 3.015  },
  { P: 175,   T: 370.8, vg: 2.602  },
  { P: 200,   T: 381.8, vg: 2.288  },
  { P: 250,   T: 400.9, vg: 1.845  },
  { P: 300,   T: 417.3, vg: 1.543  },
  { P: 400,   T: 444.6, vg: 1.161  },
  { P: 500,   T: 467.0, vg: 0.9278 },
  { P: 600,   T: 486.2, vg: 0.7702 },
  { P: 750,   T: 510.9, vg: 0.6154 },
  { P: 1000,  T: 544.6, vg: 0.4459 },
  { P: 1500,  T: 596.2, vg: 0.2765 },
  { P: 2000,  T: 635.8, vg: 0.1878 },
  { P: 2500,  T: 668.1, vg: 0.1307 },
  { P: 3000,  T: 695.4, vg: 0.0860 },
];

function saturatedSteamProps(P_psig: number) {
  const P_psia = Math.max(1, P_psig + 14.696);
  // Find bracketing entries for interpolation
  const tbl = STEAM_SAT;
  let lo = tbl[0], hi = tbl[tbl.length - 1];
  for (let i = 0; i < tbl.length - 1; i++) {
    if (P_psia >= tbl[i].P && P_psia <= tbl[i+1].P) { lo = tbl[i]; hi = tbl[i+1]; break; }
  }
  const frac = lo.P === hi.P ? 0 : (P_psia - lo.P) / (hi.P - lo.P);
  const Tsat_F  = lo.T  + frac * (hi.T  - lo.T);
  const vg_ft3lb = lo.vg + frac * (hi.vg - lo.vg);
  const rho_lbft3 = 1 / vg_ft3lb;
  return { Tsat_F, vg_ft3lb, rho_lbft3, P_psia };
}

// Pipe schedules: NPS → [OD_in, {sch: wall_in}]
interface PipeData { NPS: string; OD_in: number; schedules: { sch: string; t_in: number }[] }

const PIPES: PipeData[] = [
  { NPS: "1/2\"",  OD_in: 0.840, schedules: [{ sch:"40", t_in:0.109 },{ sch:"80", t_in:0.147 },{ sch:"160", t_in:0.188 }] },
  { NPS: "3/4\"",  OD_in: 1.050, schedules: [{ sch:"40", t_in:0.113 },{ sch:"80", t_in:0.154 },{ sch:"160", t_in:0.219 }] },
  { NPS: "1\"",    OD_in: 1.315, schedules: [{ sch:"40", t_in:0.133 },{ sch:"80", t_in:0.179 },{ sch:"160", t_in:0.250 }] },
  { NPS: "1-1/2\"",OD_in: 1.900, schedules: [{ sch:"40", t_in:0.145 },{ sch:"80", t_in:0.200 },{ sch:"160", t_in:0.281 }] },
  { NPS: "2\"",    OD_in: 2.375, schedules: [{ sch:"40", t_in:0.154 },{ sch:"80", t_in:0.218 },{ sch:"160", t_in:0.344 }] },
  { NPS: "3\"",    OD_in: 3.500, schedules: [{ sch:"40", t_in:0.216 },{ sch:"80", t_in:0.300 },{ sch:"160", t_in:0.438 }] },
  { NPS: "4\"",    OD_in: 4.500, schedules: [{ sch:"40", t_in:0.237 },{ sch:"80", t_in:0.337 },{ sch:"160", t_in:0.531 }] },
  { NPS: "6\"",    OD_in: 6.625, schedules: [{ sch:"40", t_in:0.280 },{ sch:"80", t_in:0.432 },{ sch:"160", t_in:0.719 }] },
  { NPS: "8\"",    OD_in: 8.625, schedules: [{ sch:"40", t_in:0.322 },{ sch:"80", t_in:0.500 },{ sch:"160", t_in:0.906 }] },
  { NPS: "10\"",   OD_in:10.750, schedules: [{ sch:"40", t_in:0.365 },{ sch:"80", t_in:0.594 },{ sch:"160", t_in:1.125 }] },
  { NPS: "12\"",   OD_in:12.750, schedules: [{ sch:"40", t_in:0.406 },{ sch:"80", t_in:0.688 },{ sch:"160", t_in:1.312 }] },
  { NPS: "16\"",   OD_in:16.000, schedules: [{ sch:"40", t_in:0.500 },{ sch:"80", t_in:0.844 }] },
  { NPS: "20\"",   OD_in:20.000, schedules: [{ sch:"20", t_in:0.375 },{ sch:"40", t_in:0.594 }] },
];

// Darcy-Weisbach pressure drop
// ΔP/L = f × ρv² / (2D) — in psi/ft from Crane TP-410 Eq. 3-5
// ΔP_per100ft (psi) = 0.0001959 × f × W² / (ρ × D^5)
// W = mass flow (lbm/hr), ρ (lbm/ft³), D (in), f = friction factor
function moody_f(Re: number, eps_over_D: number): number {
  if (Re < 2100) return 64 / Re;
  // Churchill correlation (smooth + rough):
  const A = (-2.457 * Math.log(Math.pow(7/Re, 0.9) + 0.27 * eps_over_D)) ** 16;
  const B = (37530 / Re) ** 16;
  return 8 * Math.pow(Math.pow(8/Re, 12) + Math.pow(A + B, -1.5), 1/12);
}

function pressureDrop_psi_per_100ft(W_lbhr: number, rho_lbft3: number, D_in: number, eps_in = 0.0018): number {
  if (D_in <= 0 || rho_lbft3 <= 0 || W_lbhr <= 0) return 0;
  const D_ft = D_in / 12;
  const A_ft2 = Math.PI * D_ft * D_ft / 4;
  const V_fps = (W_lbhr / 3600) / (rho_lbft3 * A_ft2);
  const mu_lbfts = 0.0000135; // steam dynamic viscosity ≈ 1.35×10⁻⁵ lbf·s/ft² at 212°F, roughly constant
  const Re = rho_lbft3 * V_fps * D_ft / mu_lbfts;
  const eps_D = eps_in / D_in;
  const f = moody_f(Re, eps_D);
  // g_c = 32.174 lbm·ft/(lbf·s²) converts lbm-based to lbf-based pressure units
  const dP_lbft2_per_ft = f * rho_lbft3 * V_fps * V_fps / (2 * D_ft * 32.174);
  return dP_lbft2_per_ft * 100 / 144; // psi per 100 ft
}

// Steam application types with velocity limits (fps)
const STEAM_SERVICES = [
  { key: "HP_main",    label: "High-pressure steam main (> 150 psig)", vMin: 100, vMax: 200, note: "ASME B31.1 typical main headers" },
  { key: "LP_main",    label: "Low-pressure steam main (15–150 psig)", vMin: 60,  vMax: 150, note: "ASME B31.1 / typical distribution headers" },
  { key: "LP_dist",    label: "Low-pressure distribution (< 15 psig)", vMin: 30,  vMax: 100, note: "Plant distribution and steam tracing" },
  { key: "sat_supply", label: "Saturated steam — process supply",       vMin: 50,  vMax: 150, note: "Process heat exchangers, autoclaves" },
  { key: "superheat",  label: "Superheated steam — turbine supply",     vMin: 150, vMax: 300, note: "Turbine inlet, high-temperature service" },
  { key: "drain",      label: "Steam drip / condensate return (hot)",   vMin: 2,   vMax: 15,  note: "Condensate headers — two-phase flash concern" },
];

const SCHEDULES = ["40", "80", "160", "XXS"];

export default function SteamPipeSizing() {
  const [flow_lbhr, setFlow]    = useState("5000");     // lbm/hr
  const [P_psig,    setPsig]    = useState("150");      // psig
  const [svcIdx,    setSvcIdx]  = useState(0);
  const [schIdx,    setSchIdx]  = useState(0);          // schedule index
  const [pipeL,     setPipeL]   = useState("200");      // ft, pipe length for total dP
  const [fitEqL,    setFitEqL]  = useState("50");       // % equivalent pipe length for fittings
  const [showRef,   setShowRef] = useState(false);

  const steam  = saturatedSteamProps(parseFloat(P_psig) || 150);
  const svc    = STEAM_SERVICES[svcIdx];
  const W      = parseFloat(flow_lbhr)  || 0;
  const L_ft   = parseFloat(pipeL)      || 0;
  const fitPct = parseFloat(fitEqL)     || 50;
  const Le_ft  = L_ft * (1 + fitPct / 100); // equivalent pipe length incl. fittings

  const results = useMemo(() => {
    if (W <= 0 || steam.rho_lbft3 <= 0) return null;

    const rho = steam.rho_lbft3;

    return PIPES.map(pipe => {
      return pipe.schedules.map(sch => {
        const ID_in  = pipe.OD_in - 2 * sch.t_in;
        const ID_ft  = ID_in / 12;
        const A_ft2  = Math.PI * ID_ft * ID_ft / 4;
        const V_fps  = (W / 3600) / (rho * A_ft2);
        const dP100  = pressureDrop_psi_per_100ft(W, rho, ID_in);
        const dP_tot = dP100 * Le_ft / 100;
        const velOK  = V_fps >= svc.vMin && V_fps <= svc.vMax;
        return { NPS: pipe.NPS, sch: sch.sch, OD_in: pipe.OD_in, ID_in, V_fps, dP100, dP_tot, velOK };
      });
    }).flat();
  }, [W, steam, svc, Le_ft]);

  // Find recommended pipe
  const recommended = results?.filter(r => r.velOK) ?? [];
  const best = recommended.length > 0 ? recommended[0] : null;

  const fmt1 = (v: number) => v.toFixed(1);
  const fmt2 = (v: number) => v.toFixed(2);
  const fmt3 = (v: number) => v.toFixed(3);

  return (
    <>
      <SiteMeta
        title="Steam Pipe Sizing Calculator — ASME B31.1 | Velocity & Pressure Drop | Kojie.works"
        description="Steam pipe sizing calculator per ASME B31.1/B31.3. Select pipe NPS and schedule based on mass flow, pressure, and steam service type. Computes steam velocity, pressure drop (Darcy-Weisbach/Crane), and flags velocity limit compliance. Saturated steam from 5–1500 psig."
        canonical={`https://kojie.works${BASE_URL}/steam-pipe-sizing`}
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">MECHANICAL · ASME B31.1 / B31.3 · CRANE TP-410</p>
          <h1 className="text-4xl font-display font-black tracking-tight">Steam Pipe Sizing</h1>
          <p className="text-lg font-display text-primary mt-1">Velocity · Pressure Drop · NPS Selection</p>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
            Size steam piping from mass flow rate, pressure, and service type. Computes saturated steam density, velocity, and Darcy-Weisbach pressure drop for every standard NPS and schedule. ASME B31.1 velocity limits flagged for each service type.
          </p>
        </div>

        {/* Steam Parameters */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Steam System Parameters</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">Mass Flow (lbm/hr)</label>
              <input type="number" min="0" step="100" value={flow_lbhr} onChange={e => setFlow(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">Steam mass flow rate</p>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">Pressure (psig)</label>
              <input type="number" min="0" max="3000" step="5" value={P_psig} onChange={e => setPsig(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">Gauge pressure at pipe inlet</p>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">Pipe Length (ft)</label>
              <input type="number" min="0" step="10" value={pipeL} onChange={e => setPipeL(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">Fittings Equiv. Length (%)</label>
              <input type="number" min="0" max="200" step="5" value={fitEqL} onChange={e => setFitEqL(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">% of straight pipe. 50% typical for moderate fittings.</p>
            </div>
          </div>

          {/* Steam properties summary */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Sat. Temperature",     val: `${fmt1(steam.Tsat_F)} °F` },
              { label: "Steam Density",         val: `${fmt3(steam.rho_lbft3)} lbm/ft³` },
              { label: "Spec. Volume (sat. vg)",val: `${fmt2(steam.vg_ft3lb)} ft³/lbm` },
            ].map(m => (
              <div key={m.label} className="bg-muted/20 rounded-lg p-3">
                <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                <p className="font-mono font-bold text-sm mt-0.5">{m.val}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Steam Service */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Steam Service Type (Velocity Limits)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {STEAM_SERVICES.map((s, i) => (
              <button key={s.key} onClick={() => setSvcIdx(i)}
                className={`text-left py-2.5 px-4 rounded-lg border text-xs transition-colors ${svcIdx === i ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/30"}`}>
                <div className="font-semibold">{s.label}</div>
                <div className="opacity-70 mt-0.5">{s.vMin}–{s.vMax} fps — {s.note}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Recommended + Results Table */}
        {results && (
          <>
            {best && (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Recommended Size</p>
                  <p className="font-bold font-mono text-2xl text-primary mt-1">NPS {best.NPS}</p>
                  <p className="text-sm text-muted-foreground">Sch. {best.sch} — ID {fmt2(best.ID_in)}"</p>
                </div>
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Steam Velocity</p>
                  <p className="font-bold font-mono text-2xl text-primary mt-1">{fmt1(best.V_fps)} fps</p>
                  <p className="text-xs text-muted-foreground">Limit: {svc.vMin}–{svc.vMax} fps</p>
                </div>
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Total Pressure Drop</p>
                  <p className="font-bold font-mono text-2xl text-primary mt-1">{fmt2(best.dP_tot)} psi</p>
                  <p className="text-xs text-muted-foreground">{fmt2(best.dP100)} psi/100 ft × {fmt1(Le_ft)} ft equiv.</p>
                </div>
              </div>
            )}

            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">All Pipe Sizes — Velocity & Pressure Drop</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border bg-muted/10 text-muted-foreground">
                      <th className="text-left py-2.5 px-4">NPS</th>
                      <th className="text-left py-2.5 px-2">Sch</th>
                      <th className="text-right py-2.5 px-3">ID (in)</th>
                      <th className="text-right py-2.5 px-3">Velocity (fps)</th>
                      <th className="text-right py-2.5 px-3">ΔP/100ft (psi)</th>
                      <th className="text-right py-2.5 px-4">Total ΔP (psi)</th>
                      <th className="text-center py-2.5 px-3">Velocity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {results.map((row, i) => (
                      <tr key={i} className={`${row.velOK ? "text-foreground" : "text-muted-foreground/60"} ${row.velOK ? "bg-green-950/10" : ""}`}>
                        <td className="py-2 px-4 font-bold">{row.NPS}</td>
                        <td className="py-2 px-2">{row.sch}</td>
                        <td className="py-2 px-3 text-right">{fmt2(row.ID_in)}</td>
                        <td className={`py-2 px-3 text-right font-bold ${row.V_fps > svc.vMax ? "text-red-400" : row.V_fps < svc.vMin ? "text-yellow-400" : "text-green-400"}`}>
                          {fmt1(row.V_fps)}
                        </td>
                        <td className="py-2 px-3 text-right">{fmt3(row.dP100)}</td>
                        <td className="py-2 px-4 text-right">{L_ft > 0 ? fmt2(row.dP_tot) : "—"}</td>
                        <td className={`py-2 px-3 text-center font-bold text-xs ${row.velOK ? "text-green-400" : row.V_fps > svc.vMax ? "text-red-400" : "text-yellow-400"}`}>
                          {row.velOK ? "PASS" : row.V_fps > svc.vMax ? "FAST" : "SLOW"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-5 py-3 border-t border-border text-xs text-muted-foreground">
                Velocity range: {svc.vMin}–{svc.vMax} fps for {svc.label}. Green = PASS, Red = too fast (erosion/noise), Yellow = too slow (condensate drainage risk).
              </div>
            </div>

            {best && (
              <SaveToProject tool="steam-pipe-sizing" toolLabel="Steam Pipe Sizing"
                inputs={{ flow_lbhr: W, P_psig: parseFloat(P_psig), service: svc.key, pipeLength: L_ft }}
                outputs={{ NPS: best.NPS, schedule: best.sch, velocity_fps: best.V_fps, dPTotal_psi: best.dP_tot }} />
            )}
          </>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-5 py-4 text-sm text-muted-foreground hover:text-foreground">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Steam Pipe Sizing Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border text-xs text-muted-foreground space-y-2 mt-3">
              <p><strong className="text-foreground">Velocity limits</strong>: Too fast ({">"} 200 fps) causes erosion, noise, and water hammer risk. Too slow ({"<"} 30 fps) means condensate may not drain and wet steam pockets form.</p>
              <p><strong className="text-foreground">Pressure drop</strong>: Use Darcy-Weisbach: ΔP/L = f × ρv²/(2D). Add equivalent lengths for fittings (elbows: 1.5–2×D, tees: 2–4×D). Crane TP-410 K-factor method is more accurate for complex systems.</p>
              <p><strong className="text-foreground">Steam density</strong>: ρ ≈ 1/vg from ASME steam tables. At 150 psig, ρ ≈ 0.40 lbm/ft³. At 15 psig (low-pressure), ρ ≈ 0.074 lbm/ft³ — much lighter, needs larger pipe for same mass flow.</p>
              <p><strong className="text-foreground">Condensate</strong>: Allow 1 steam trap per 300–600 ft on horizontal mains. Slope minimum 1/4 in per 10 ft. Size condensate return lines for two-phase flow (use Sarco or Spirax tables).</p>
              <p><strong className="text-foreground">Pipe roughness</strong>: Carbon steel (new): ε = 0.0018 in. Used with Colebrook-Churchill to get Darcy friction factor f.</p>
              <p>References: ASME B31.1 (Power Piping) · ASME B31.3 (Process Piping) · Crane TP-410M · Spirax Sarco Steam Engineering Guide</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
