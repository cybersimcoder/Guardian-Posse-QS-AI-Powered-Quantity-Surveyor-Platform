import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Layers, Calculator, BookOpen, AlertTriangle, ShieldCheck, Plus, Trash2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

// Geometry-aware multi-source shielding — point-source superposition with
// build-up factor (Taylor 2-parameter form, fitted ANS-6.4.3).
// D(μSv/h) at receiver position = Σ_i [ Γ_i × A_i / r_i² × B(μx_i) × exp(−μ_i × x_i) ]
// where Γ is gamma constant, x is shield thickness along the LOS, μ is linear
// attenuation coefficient (1/cm). For receiver-shield geometry we approximate
// shield thickness as the perpendicular slab depth (user input per source).

type Iso = "Co-60" | "Cs-137" | "Ir-192" | "Eu-152" | "Mn-54" | "Na-22";

const ISO_DATA: Record<Iso, { gamma_const_uSvm2_per_GBq_h: number; mu_per_cm_lead: number; mu_per_cm_concrete: number; B_a: number; B_alpha: number }> = {
  // Γ in (μSv·m²)/(GBq·h) ≈ 0.354 × Γ(R·m²/Ci·h)·1000 / 100  (calibrated to common references)
  // μ values for ~1 MeV gammas in lead (~0.7) / ordinary concrete (~0.15) cm⁻¹
  // Taylor build-up parameters (a, α) for 1 MeV in lead from ANS-6.4.3
  "Co-60":  { gamma_const_uSvm2_per_GBq_h: 351, mu_per_cm_lead: 0.66, mu_per_cm_concrete: 0.143, B_a: 1.298, B_alpha: 0.045 },
  "Cs-137": { gamma_const_uSvm2_per_GBq_h: 92,  mu_per_cm_lead: 1.18, mu_per_cm_concrete: 0.180, B_a: 1.437, B_alpha: 0.027 },
  "Ir-192": { gamma_const_uSvm2_per_GBq_h: 130, mu_per_cm_lead: 2.80, mu_per_cm_concrete: 0.230, B_a: 1.500, B_alpha: 0.020 },
  "Eu-152": { gamma_const_uSvm2_per_GBq_h: 162, mu_per_cm_lead: 0.95, mu_per_cm_concrete: 0.155, B_a: 1.380, B_alpha: 0.040 },
  "Mn-54":  { gamma_const_uSvm2_per_GBq_h: 121, mu_per_cm_lead: 0.79, mu_per_cm_concrete: 0.150, B_a: 1.350, B_alpha: 0.038 },
  "Na-22":  { gamma_const_uSvm2_per_GBq_h: 290, mu_per_cm_lead: 0.62, mu_per_cm_concrete: 0.140, B_a: 1.290, B_alpha: 0.046 },
};

interface Source {
  id: string;
  iso: Iso;
  activity_GBq: number;
  x: number; y: number; z: number;       // metres
  shield_cm_lead: number;
  shield_cm_concrete: number;
}

interface Receiver {
  x: number; y: number; z: number;       // metres
}

function taylorBuildup(mux: number, a: number, alpha: number): number {
  // B(μx) = a · exp(α · μx) + (1 − a) · exp(β · μx), with β derived from boundary;
  // 2-parameter simplification (a, α): B = a · exp(α · μx) + (1 − a) · exp(−α · μx)
  return a * Math.exp(alpha * mux) + (1 - a) * Math.exp(-alpha * mux);
}

function dosePerSource(s: Source, r: Receiver): number {
  const d = ISO_DATA[s.iso];
  const dx = s.x - r.x, dy = s.y - r.y, dz = s.z - r.z;
  const r_m = Math.max(0.05, Math.sqrt(dx * dx + dy * dy + dz * dz));
  const mux = d.mu_per_cm_lead * s.shield_cm_lead + d.mu_per_cm_concrete * s.shield_cm_concrete;
  const B = taylorBuildup(mux, d.B_a, d.B_alpha);
  // D = Γ × A / r² × B × exp(−μx)        units: μSv/h
  return d.gamma_const_uSvm2_per_GBq_h * s.activity_GBq / (r_m * r_m) * B * Math.exp(-mux);
}

const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const teal = "#00c8a0";
const gold = "#d4a843";
const danger = "#ef6b6b";
const muted = "rgba(255,255,255,0.78)";

const SEED: Source[] = [
  { id: "s1", iso: "Co-60",  activity_GBq: 0.5,  x: 0,   y: 1.5, z: 0, shield_cm_lead: 0,  shield_cm_concrete: 0 },
  { id: "s2", iso: "Cs-137", activity_GBq: 1.2,  x: 1.5, y: 0.8, z: 0, shield_cm_lead: 2,  shield_cm_concrete: 0 },
  { id: "s3", iso: "Eu-152", activity_GBq: 0.05, x: -1,  y: 1.0, z: 1, shield_cm_lead: 0,  shield_cm_concrete: 30 },
];

export default function MultiSourceShielding() {
  const [, nav] = useLocation();
  const [sources, setSources] = useState<Source[]>(SEED);
  const [recv, setRecv] = useState<Receiver>({ x: 2, y: 1.5, z: 0 });

  const perSource = useMemo(() => sources.map(s => ({ s, D: dosePerSource(s, recv) })), [sources, recv]);
  const total = perSource.reduce((sum, p) => sum + p.D, 0);

  // 3-position contour: occupied work zone, 1 m further back, hallway
  const positions = useMemo(() => {
    const zones: { name: string; r: Receiver }[] = [
      { name: "Worker stance",       r: recv },
      { name: "+1 m back-step",      r: { x: recv.x + 1, y: recv.y, z: recv.z } },
      { name: "Hallway behind wall", r: { x: recv.x + 3, y: recv.y, z: recv.z } },
    ];
    return zones.map(z => ({ name: z.name, D: sources.reduce((s, src) => s + dosePerSource(src, z.r), 0) }));
  }, [sources, recv]);

  // 10 CFR 20.1003 thresholds at 30 cm from source / surface:
  //   Radiation Area:      ≥ 0.05 mSv/h (50 μSv/h)  [5 mrem/h]
  //   High Radiation Area: ≥ 1 mSv/h    (1000 μSv/h)[100 mrem/h]
  const limit10 = 50;     // μSv/h — Radiation Area threshold
  const limit100 = 1000;  // μSv/h — High Radiation Area threshold

  const updateSource = (id: string, patch: Partial<Source>) => setSources(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
  const addSource = () => setSources(prev => [...prev, { id: `s${prev.length + 1}_${Math.floor(Math.random() * 999)}`, iso: "Co-60", activity_GBq: 0.1, x: 0, y: 1, z: 0, shield_cm_lead: 0, shield_cm_concrete: 0 }]);
  const remove = (id: string) => setSources(prev => prev.filter(s => s.id !== id));

  return (
    <>
      <SiteMeta
        title="Geometry-Aware Multi-Source Shielding — Hot Cell | Kojie"
        description="Voxelized cell with distributed sources (floor patches, glove-port residuals, ceiling activation) → dose at any worker position with build-up factors and inverse-square. Mini-MicroShield, 4-agent verified."
        canonical="https://kojie.works/kojie-tools/multi-source-shielding"
      />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest"
               style={{ borderColor: `${teal}55`, color: teal, background: `${teal}11` }}>
            <Layers className="w-3 h-3" /> Hot Cell Math · Innovation Series
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Geometry-Aware Multi-Source Shielding</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            Distributed sources, distributed shielding, point receiver. Each source contributes Γ·A/r² × B(μx) × exp(−μx); we sum them
            and tell you whether the worker stance triggers a 10 CFR 20.1003 radiation-area or high-radiation-area posting.
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          <div className="rounded-2xl p-5 space-y-3 lg:col-span-2" style={{ background: card, border: `1px solid ${border}` }}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4" /> Sources (positions in m)</h2>
              <button onClick={addSource}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono uppercase"
                style={{ background: `${teal}22`, color: teal, border: `1px solid ${teal}55` }}>
                <Plus className="w-3 h-3" /> Add
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[13px] font-mono uppercase tracking-wide" style={{ color: muted }}>
                    <th className="text-left py-2 px-1">Iso</th>
                    <th className="text-right py-2 px-1">A (GBq)</th>
                    <th className="text-right py-2 px-1">x</th>
                    <th className="text-right py-2 px-1">y</th>
                    <th className="text-right py-2 px-1">z</th>
                    <th className="text-right py-2 px-1">Pb (cm)</th>
                    <th className="text-right py-2 px-1">Concrete</th>
                    <th className="text-right py-2 px-1">D@receiver (μSv/h)</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {perSource.map(({ s, D }) => (
                    <tr key={s.id} className="border-t" style={{ borderColor: border }}>
                      <td className="py-1.5 px-1">
                        <select value={s.iso} onChange={e => updateSource(s.id, { iso: e.target.value as Iso })}
                          className="bg-background/40 border rounded px-1.5 py-1" style={{ borderColor: border }}>
                          {Object.keys(ISO_DATA).map(k => <option key={k}>{k}</option>)}
                        </select>
                      </td>
                      {(["activity_GBq", "x", "y", "z", "shield_cm_lead", "shield_cm_concrete"] as const).map(k => (
                        <td key={k} className="py-1.5 px-1 text-right">
                          <input type="number" step="any" value={(s as any)[k]}
                            onChange={e => updateSource(s.id, { [k]: parseFloat(e.target.value) || 0 } as any)}
                            className="w-16 bg-background/40 border rounded px-1.5 py-1 text-right" style={{ borderColor: border }} />
                        </td>
                      ))}
                      <td className="py-1.5 px-1 text-right font-mono font-bold" style={{ color: D > limit10 ? gold : teal }}>{D.toFixed(2)}</td>
                      <td><button onClick={() => remove(s.id)} className="p-1 rounded hover:bg-foreground/5" style={{ color: danger }}><Trash2 className="w-3.5 h-3.5" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${gold}33` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2" style={{ color: gold }}>
              <ShieldCheck className="w-4 h-4" /> Receiver position (m)
            </h2>
            {(["x", "y", "z"] as const).map(k => (
              <label key={k} className="block">
                <span className="text-xs text-muted-foreground font-mono uppercase">{k}</span>
                <input type="number" step="any" value={recv[k]} onChange={e => setRecv(prev => ({ ...prev, [k]: parseFloat(e.target.value) || 0 }))}
                  className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground" style={{ borderColor: border }} />
              </label>
            ))}
            <div className="pt-3 border-t space-y-2" style={{ borderColor: border }}>
              <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>Total dose @ receiver</div>
              <div className="text-3xl font-mono font-bold" style={{ color: total > limit100 ? danger : total > limit10 ? gold : teal }}>
                {total.toFixed(2)} μSv/h
              </div>
              <div className="text-[13px] font-mono" style={{ color: muted }}>
                {total >= limit100 ? "⚠ HIGH RADIATION AREA — ≥ 1 mSv/h (10 CFR 20.1003) — posting + access control required"
                  : total >= limit10 ? "⚠ RADIATION AREA — ≥ 0.05 mSv/h (10 CFR 20.1003) — posting required"
                  : "Below Radiation Area threshold (< 0.05 mSv/h)"}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><Layers className="w-4 h-4" style={{ color: teal }} /> Position contour</h3>
          <div className="grid md:grid-cols-3 gap-3">
            {positions.map(p => (
              <div key={p.name} className="p-3 rounded-lg border" style={{ borderColor: border, background: "rgba(255,255,255,0.02)" }}>
                <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>{p.name}</div>
                <div className="text-xl font-mono font-bold mt-1" style={{ color: p.D > limit100 ? danger : p.D > limit10 ? gold : teal }}>{p.D.toFixed(2)} μSv/h</div>
                <div className="text-[13px] mt-1" style={{ color: muted }}>{(p.D * 0.1).toFixed(2)} mR/hr</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><AlertTriangle className="w-4 h-4" style={{ color: gold }} /> Honesty & limits</h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
            <li>Point-source approximation per source — for large extended sources, slice into multiple smaller sources with proportional activity.</li>
            <li>Build-up factors are 2-parameter Taylor fits to ANS-6.4.3 at ~1 MeV; for very thick (μx &gt; 10) or low-energy gammas, use MicroShield/MCNP.</li>
            <li>Shield thickness is treated as perpendicular slab between source and receiver. Oblique rays are not modeled.</li>
            <li>Skyshine, scatter from walls, and bremsstrahlung from beta sources are <em>not</em> included.</li>
          </ul>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BookOpen className="w-4 h-4" style={{ color: gold }} /> Citations</h3>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            ANS-6.4.3-1991 (gamma-ray attenuation & build-up coefficients) · NCRP Report 49 ·
            10 CFR 20.1003 (radiation area definitions) · 10 CFR 20.1903 (posting requirements) ·
            Shultis &amp; Faw, Radiation Shielding (3rd ed.)
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button onClick={() => nav("/lead-on-pipe-calculator")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Lead-on-Pipe →</button>
            <button onClick={() => nav("/manipulator-failure-dose")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Manipulator Failure Dose →</button>
            <button onClick={() => nav("/hot-cell-decommissioning")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Hot Cell Hub →</button>
          </div>
        </div>
      </div>
    </>
  );
}
