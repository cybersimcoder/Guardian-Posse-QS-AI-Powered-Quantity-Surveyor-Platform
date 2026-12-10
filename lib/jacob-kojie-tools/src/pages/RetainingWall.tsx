import { useState, useMemo } from "react";
import { Layers, Info, ChevronDown, ChevronUp, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }

export default function RetainingWall() {
  const params = useCalcParams();
  const [H, setH]         = useState(params.H ?? "8");      // wall height, ft or m
  const [B, setB]         = useState(params.B ?? "6");      // base width, ft or m
  const [t_stem, setTstem] = useState(params.t_stem ?? "1"); // stem thickness at base, ft or m
  const [t_base, setTbase] = useState(params.t_base ?? "1.2"); // base slab thickness
  const [phi, setPhi]     = useState(params.phi ?? "30");   // backfill friction angle
  const [gamma, setGamma] = useState(params.gamma ?? "120"); // soil unit weight, pcf or kN/m³
  const [gamma_c, setGammac] = useState(params.gamma_c ?? "150"); // concrete, pcf or kN/m³
  const [beta, setBeta]   = useState(params.beta ?? "0");   // backfill slope angle, °
  const [mu, setMu]       = useState(params.mu ?? "0.45");  // sliding friction coeff
  const [q_allow, setQallow] = useState(params.q_allow ?? "3"); // allowable bearing, ksf or kPa/10
  const [units, setUnits] = useState<"us" | "si">("us");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const H_v  = parseFloat(H)       || 0;
    const B_v  = parseFloat(B)       || 0;
    const ts   = parseFloat(t_stem)  || 0;
    const tb   = parseFloat(t_base)  || 0;
    const phi_v = parseFloat(phi)    || 30;
    const g_s  = parseFloat(gamma)   || (units === "us" ? 120 : 18.85);
    const g_c  = parseFloat(gamma_c) || (units === "us" ? 150 : 23.6);
    const beta_v = parseFloat(beta)  || 0;
    const mu_v = parseFloat(mu)      || 0.45;
    const qa   = parseFloat(q_allow) || 3;

    if (H_v <= 0 || B_v <= 0) return null;

    const phi_r = phi_v * Math.PI / 180;
    const beta_r = beta_v * Math.PI / 180;

    // Active earth pressure coefficient Ka (Rankine, sloped backfill)
    const Ka = Math.pow(
      (Math.cos(beta_r) - Math.sqrt(Math.cos(beta_r) ** 2 - Math.cos(phi_r) ** 2)) /
      (Math.cos(beta_r) + Math.sqrt(Math.cos(beta_r) ** 2 - Math.cos(phi_r) ** 2)),
      1
    ) * Math.cos(beta_r);

    // Effective retained height (measured to top of base)
    const H_eff = H_v + tb;

    // Horizontal and vertical components of active earth pressure resultant
    const Pa   = 0.5 * Ka * g_s * H_eff * H_eff;
    const Pa_H = Pa * Math.cos(beta_r);  // horizontal thrust
    const Pa_V = Pa * Math.sin(beta_r);  // vertical component (sloped backfill)

    // ── Weight components ─────────────────────────────────────────────────────
    // Assume: toe length Ltoe = B - ts - (B-ts)/2, heel = rest
    const Ltoe = B_v * 0.35;     // approximate toe = 35% of base
    const Lheel = B_v - ts - Ltoe;

    // W1: stem weight (simplified rectangle)
    const W1 = g_c * ts * H_v;
    const x1 = Ltoe + ts / 2;   // moment arm from toe

    // W2: base slab weight
    const W2 = g_c * B_v * tb;
    const x2 = B_v / 2;

    // W3: soil on heel slab
    const W3 = g_s * Lheel * H_v;
    const x3 = Ltoe + ts + Lheel / 2;

    // W4: vertical component of earth pressure
    const W4 = Pa_V;
    const x4 = B_v;   // acts at back of heel

    const W_total = W1 + W2 + W3 + W4;
    const M_resist = W1 * x1 + W2 * x2 + W3 * x3 + W4 * x4;

    // Overturning moment (about toe)
    const M_OT = Pa_H * (H_eff / 3);

    // ── Stability checks ──────────────────────────────────────────────────────
    const FS_OT = M_resist / M_OT;  // Factor of safety — overturning

    const F_slide_resist = mu_v * W_total;
    const FS_slide = F_slide_resist / Pa_H;  // sliding

    // Eccentricity of resultant
    const x_bar = (M_resist - M_OT) / W_total;
    const e = B_v / 2 - x_bar;  // eccentricity from centroid
    const e_limit = B_v / 6;    // kern limit

    // Bearing pressure
    const q_max = (W_total / B_v) * (1 + 6 * e / B_v);
    const q_min = (W_total / B_v) * (1 - 6 * e / B_v);

    const pUnit = units === "us" ? "ksf" : "kPa";
    const q_max_disp = units === "us" ? q_max / 1000 : q_max;
    const q_min_disp = units === "us" ? q_min / 1000 : q_min;
    const qa_disp    = qa;

    return {
      Ka, Pa_H, Pa_V, W_total, M_resist, M_OT, FS_OT, FS_slide,
      e, e_limit, q_max: q_max_disp, q_min: q_min_disp, qa: qa_disp,
      pUnit,
      ok_OT:     FS_OT >= 2.0,
      ok_slide:  FS_slide >= 1.5,
      ok_bear:   q_max_disp <= qa_disp,
      ok_kern:   e <= e_limit,
    };
  }, [H, B, t_stem, t_base, phi, gamma, gamma_c, beta, mu, q_allow, units]);

  function StatusIcon({ ok }: { ok: boolean }) {
    return ok
      ? <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />
      : <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
  }

  return (
    <>
      <SiteMeta
        title="Retaining Wall Stability Calculator | Kojie.works"
        description="Check overturning, sliding, and bearing capacity stability for gravity and cantilever retaining walls using Rankine active earth pressure. Licensed civil engineering tool."
        canonical={`${BASE_URL}/retaining-wall`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Layers className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Retaining Wall Stability Check</h1>
            <p className="text-muted-foreground">Checks overturning (FS ≥ 2.0), sliding (FS ≥ 1.5), bearing capacity, and resultant eccentricity (kern) for cantilever/gravity retaining walls using Rankine's active pressure.</p>
          </div>

          <div className="flex gap-2 items-center">
            <span className="text-sm text-muted-foreground">Units:</span>
            {(["us", "si"] as const).map(u => (
              <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${units === u ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                {u === "us" ? "US (ft, pcf, ksf)" : "SI (m, kN/m³, kPa)"}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Wall & Soil Parameters — per unit length</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: `Wall Height H (${units === "us" ? "ft" : "m"})`,           val: H,     set: setH,      hint: "Exposed stem height above finished grade at toe." },
                { label: `Base Width B (${units === "us" ? "ft" : "m"})`,            val: B,     set: setB,      hint: "Total footing base width. Typical: 0.5–0.7 × H." },
                { label: `Stem Thickness at Base (${units === "us" ? "ft" : "m"})`,  val: t_stem, set: setTstem, hint: "Stem thickness at base. For concrete: ≥ H/12." },
                { label: `Base Slab Thickness (${units === "us" ? "ft" : "m"})`,     val: t_base, set: setTbase, hint: "Footing/base slab thickness. Typical: 0.1–0.12 × H." },
                { label: "Backfill Friction Angle φ (°)",                             val: phi,   set: setPhi,   hint: "Internal friction angle of retained soil. Sand: 28–36°." },
                { label: "Backfill Slope Angle β (°)",                               val: beta,  set: setBeta,  hint: "Angle of backfill slope from horizontal. Level = 0°." },
                { label: `Soil Unit Weight γs (${units === "us" ? "pcf" : "kN/m³"})`, val: gamma, set: setGamma, hint: units === "us" ? "Moist backfill: 110–130 pcf." : "Moist backfill: 17–21 kN/m³." },
                { label: `Concrete Unit Weight γc (${units === "us" ? "pcf" : "kN/m³"})`, val: gamma_c, set: setGammac, hint: units === "us" ? "Normal weight concrete: 150 pcf." : "Normal weight: 23–24 kN/m³." },
                { label: "Sliding Friction Coeff. μ",                                val: mu,    set: setMu,    hint: "Concrete-on-soil. Sand: 0.4–0.5, clay: 0.3–0.4. Add key for μ < 0.4." },
                { label: `Allowable Bearing (${units === "us" ? "ksf" : "kPa"})`,    val: q_allow, set: setQallow, hint: units === "us" ? "From geotechnical report. Typical: 1.5–6 ksf." : "Typical: 75–300 kPa." },
              ].map(({ label, val, set, hint }) => (
                <div key={label} className="space-y-1">
                  <label className="text-sm font-medium">{label}</label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                  <input value={val} onChange={e => set(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              ))}
            </div>
          </div>

          {r && (
            <div className="space-y-4">
              {/* Stability summary */}
              <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Stability Summary</h2>
                {[
                  { label: "Overturning (FS ≥ 2.0)",  value: `FS = ${fmt2(r.FS_OT)}`,     ok: r.ok_OT },
                  { label: "Sliding (FS ≥ 1.5)",       value: `FS = ${fmt2(r.FS_slide)}`,   ok: r.ok_slide },
                  { label: `Bearing (q_max ≤ ${r.qa} ${r.pUnit})`, value: `q_max = ${fmt2(r.q_max)} ${r.pUnit}`, ok: r.ok_bear },
                  { label: "Kern (e ≤ B/6)",            value: `e = ${fmt2(r.e)} | B/6 = ${fmt2(r.e_limit)}`, ok: r.ok_kern },
                ].map(m => (
                  <div key={m.label} className={`flex items-center justify-between rounded-xl border px-4 py-3 ${m.ok ? "border-green-500/20 bg-green-500/5" : "border-red-500/30 bg-red-500/10"}`}>
                    <div className="flex items-center gap-2">
                      <StatusIcon ok={m.ok} />
                      <span className="text-sm font-medium">{m.label}</span>
                    </div>
                    <span className={`text-sm font-mono font-bold ${m.ok ? "text-green-400" : "text-red-400"}`}>{m.value}</span>
                  </div>
                ))}
              </div>

              {/* Detailed results */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: "Active Ka (Rankine)", value: fmt2(r.Ka) },
                  { label: `Horiz. Thrust Pa_H`, value: `${fmt2(units === "us" ? r.Pa_H / 1000 : r.Pa_H)} ${units === "us" ? "kips/ft" : "kN/m"}` },
                  { label: `Total Weight W`,      value: `${fmt2(units === "us" ? r.W_total / 1000 : r.W_total)} ${units === "us" ? "kips/ft" : "kN/m"}` },
                  { label: `q_min (heel)`,        value: `${fmt2(r.q_min)} ${r.pUnit}` },
                  { label: `q_max (toe)`,         value: `${fmt2(r.q_max)} ${r.pUnit}` },
                  { label: "Resultant eccentricity", value: `${fmt2(r.e)} ${units === "us" ? "ft" : "m"}` },
                ].map(m => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className="text-base font-bold font-mono text-foreground mt-1">{m.value}</p>
                  </div>
                ))}
              </div>

              <SaveToProject
                tool="retaining-wall"
                toolLabel="Retaining Wall Stability Calculator"
                inputs={{ H, B, phi, beta, gamma, mu, q_allow, units }}
                outputs={{ Ka: fmt2(r.Ka), FS_OT: fmt2(r.FS_OT), FS_slide: fmt2(r.FS_slide), qMax: fmt2(r.q_max), ok: r.ok_OT && r.ok_slide && r.ok_bear && r.ok_kern }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Retaining Wall Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">Ka = cos β × [(cos β − √(cos²β − cos²φ)) / (cos β + √(cos²β − cos²φ))]</span> (Rankine sloped backfill)</p>
                <p><span className="text-foreground font-mono">Pa = ½ Ka γ H²</span> (resultant acts at H/3 from base)</p>
                <p>FS overturning ≥ 2.0 (IBC/ASCE 7). FS sliding ≥ 1.5. Eccentricity e must be within middle third (B/6) to prevent tension in footing. Add shear key to improve sliding resistance.</p>
                <p>Seismic: apply Mononobe-Okabe method for high seismic zones. Drainage: weep holes every 5–10 ft plus granular backfill to eliminate hydrostatic pressure. Standards: ACI 318-19, ASCE 7-22, NCMA TEK 15-4B.</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. Retaining wall stability is a life-safety concern. All designs must be reviewed, stamped, and sealed by a licensed Structural or Civil PE in the applicable jurisdiction prior to construction. Site-specific soil testing is required.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
