import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, Calculator, BookOpen, Activity, Hand } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

// Manipulator boot / glove-port failure dose math.
// Two contributions to the worker hand:
//   1) Through-shield component: D_intact × exp(−μ × t_remaining)
//   2) Defect-leak component: f_open × Ω_solid × Γ × A / r²
// where f_open is the fractional open area (e.g. pinhole), Ω_solid the solid-angle
// fraction relative to a hemisphere (1 for direct contact),
// and r is hand-to-source distance.
//
// Then compute extremity dose rate (mSv/h) and stay-time to a 10 CFR 20.1201
// shallow / extremity limit (50 rem/yr quarterly tier).

const ISO_GAMMA: Record<string, { gamma_const: number; mu_lead: number }> = {
  // Γ in (μSv·m²)/(GBq·h)
  "Co-60":  { gamma_const: 351, mu_lead: 0.66 },
  "Cs-137": { gamma_const: 92,  mu_lead: 1.18 },
  "Ir-192": { gamma_const: 130, mu_lead: 2.80 },
  "Tc-99m": { gamma_const: 22,  mu_lead: 2.30 },
  "Eu-152": { gamma_const: 162, mu_lead: 0.95 },
};

const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const teal = "#00c8a0";
const gold = "#d4a843";
const danger = "#ef6b6b";
const violet = "#a78bfa";
const muted = "rgba(255,255,255,0.78)";

export default function ManipulatorFailureDose() {
  const [, nav] = useLocation();
  const [iso, setIso] = useState<keyof typeof ISO_GAMMA>("Co-60");
  const [activity, setActivity] = useState("0.5");          // GBq
  const [bootThicknessMm, setBootThicknessMm] = useState("3"); // mm Pb-equivalent
  const [defectAreaPct, setDefectAreaPct] = useState("0.5");  // %
  const [handDist_cm, setHandDist_cm] = useState("8");        // cm
  const [taskDuration_min, setTaskDuration_min] = useState("30");

  const result = useMemo(() => {
    const A = Math.max(0, parseFloat(activity) || 0);
    const t_mm = Math.max(0, parseFloat(bootThicknessMm) || 0);
    const f = Math.min(1, Math.max(0, (parseFloat(defectAreaPct) || 0) / 100));
    const r_m = Math.max(0.005, (parseFloat(handDist_cm) || 0) / 100);
    const dur_h = Math.max(0, parseFloat(taskDuration_min) || 0) / 60;
    const data = ISO_GAMMA[iso];

    // Unshielded contact-style dose at the hand position
    const D_unshielded = data.gamma_const * A / (r_m * r_m); // μSv/h

    // 1) Through-shield through the intact part of boot
    const mux = data.mu_lead * (t_mm / 10); // mm → cm
    const D_throughShield = (1 - f) * D_unshielded * Math.exp(-mux);

    // 2) Direct leak through the defect
    const D_leak = f * D_unshielded;

    const D_total = D_throughShield + D_leak;            // μSv/h
    const D_total_mSvh = D_total / 1000;                 // mSv/h

    const dose_task_mSv = D_total_mSvh * dur_h;          // task extremity dose

    // 10 CFR 20.1201(a)(2)(ii): annual extremity (shallow-dose to skin/extremity) limit = 500 mSv/yr.
    // The 125 mSv/quarter figure below is a typical *site administrative control* (¼ of annual),
    // not a regulatory hard limit. We display both so the user sees the gating clearly.
    const limit_admin_quarter_mSv = 125;
    const limit_annual_mSv = 500;
    const stayTime_h_to_quarter = D_total_mSvh > 0 ? limit_admin_quarter_mSv / D_total_mSvh : Infinity;
    const stayTime_h_to_annual = D_total_mSvh > 0 ? limit_annual_mSv / D_total_mSvh : Infinity;

    // Verdict
    const pctOfQuarter = (dose_task_mSv / limit_admin_quarter_mSv) * 100;

    const pctOfAnnual = (dose_task_mSv / limit_annual_mSv) * 100;
    return {
      D_unshielded, D_throughShield, D_leak, D_total, D_total_mSvh,
      dose_task_mSv, stayTime_h_to_quarter, stayTime_h_to_annual,
      pctOfQuarter, pctOfAnnual, dur_h, mux,
    };
  }, [iso, activity, bootThicknessMm, defectAreaPct, handDist_cm, taskDuration_min]);

  const verdictColor = result.pctOfAnnual >= 100 ? danger
    : result.pctOfQuarter >= 100 ? danger
    : result.pctOfQuarter >= 25 ? gold : teal;
  const verdict = result.pctOfAnnual >= 100
    ? "STOP — task exceeds 10 CFR 20.1201 annual extremity limit (500 mSv)"
    : result.pctOfQuarter >= 100
    ? `STOP (admin) — task exceeds 25 %/quarter administrative tier (125 mSv)`
    : result.pctOfQuarter >= 25
    ? `CAUTION — task uses ${result.pctOfQuarter.toFixed(0)} % of admin quarterly tier (125 mSv); ${result.pctOfAnnual.toFixed(1)} % of annual limit (500 mSv)`
    : `GO — task uses ${result.pctOfQuarter.toFixed(1)} % of admin quarterly tier; ${result.pctOfAnnual.toFixed(2)} % of annual limit`;

  return (
    <>
      <SiteMeta
        title="Manipulator / Glove-Port Failure Dose — Hot Cell ALARA | Kojie"
        description="Project worker hand and wrist dose from a degraded master-slave boot or compromised glove-port — through-shield plus defect-leak superposition, with extremity-dose limit gating."
        canonical="https://kojie.works/kojie-tools/manipulator-failure-dose"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest"
               style={{ borderColor: `${violet}55`, color: violet, background: `${violet}11` }}>
            <Hand className="w-3 h-3" /> Hot Cell Math · Innovation Series
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Manipulator / Glove-Port Failure Dose</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            Master-slave boots tear, glove-port gaskets crack, and the resulting pinhole turns a designed-shield contact task
            into an unshielded direct-exposure event for the worker's hand. We model both contributions and tell you whether
            the planned task survives the 10 CFR 20.1201 extremity limit.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${border}` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4" /> Inputs</h2>
            <label className="block">
              <span className="text-xs text-muted-foreground font-mono uppercase">Source isotope</span>
              <select value={iso} onChange={e => setIso(e.target.value as any)}
                className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground" style={{ borderColor: border }}>
                {Object.keys(ISO_GAMMA).map(k => <option key={k}>{k}</option>)}
              </select>
            </label>
            {[
              { l: "Source activity (GBq)", v: activity, set: setActivity },
              { l: "Boot Pb-equivalent thickness (mm)", v: bootThicknessMm, set: setBootThicknessMm, h: "Per manufacturer spec — typical Wedeco / Central Research master-slave boot is 2–4 mm Pb-eq" },
              { l: "Defect open area (%)", v: defectAreaPct, set: setDefectAreaPct, h: "Pinhole, tear, or worn-thru region as fraction of total boot area" },
              { l: "Hand-to-source distance (cm)", v: handDist_cm, set: setHandDist_cm },
              { l: "Task duration (minutes)", v: taskDuration_min, set: setTaskDuration_min },
            ].map(f => (
              <label key={f.l} className="block">
                <span className="text-xs text-muted-foreground font-mono uppercase">{f.l}</span>
                <input type="number" step="any" value={f.v} onChange={e => f.set(e.target.value)}
                  className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground" style={{ borderColor: border }} />
                {f.h && <span className="text-[13px] text-muted-foreground/70">{f.h}</span>}
              </label>
            ))}
          </div>

          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${verdictColor}33` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2" style={{ color: verdictColor }}>
              <Activity className="w-4 h-4" /> Extremity dose verdict
            </h2>
            <div className="p-4 rounded-xl border" style={{ borderColor: `${verdictColor}55`, background: `${verdictColor}11` }}>
              <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>Recommendation</div>
              <div className="text-lg font-bold mt-1" style={{ color: verdictColor }}>{verdict}</div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { l: "Through-shield component", v: `${result.D_throughShield.toFixed(1)} μSv/h`, c: teal },
                { l: "Defect-leak component", v: `${result.D_leak.toFixed(1)} μSv/h`, c: danger },
                { l: "Total extremity dose-rate", v: `${result.D_total_mSvh.toFixed(3)} mSv/h`, c: gold },
                { l: "Task dose (this duration)", v: `${result.dose_task_mSv.toFixed(2)} mSv`, c: gold },
                { l: "Time to admin quarterly tier (125 mSv)", v: isFinite(result.stayTime_h_to_quarter) ? `${result.stayTime_h_to_quarter.toFixed(1)} h` : "—", c: violet },
                { l: "Time to annual limit (500 mSv, regulatory)", v: isFinite(result.stayTime_h_to_annual) ? `${result.stayTime_h_to_annual.toFixed(1)} h` : "—", c: violet },
                { l: "Boot transmission factor", v: `${(Math.exp(-result.mux) * 100).toFixed(1)} %`, c: muted },
              ].map(s => (
                <div key={s.l} className="p-3 rounded-lg bg-background/40 border" style={{ borderColor: border }}>
                  <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>{s.l}</div>
                  <div className="text-sm font-mono font-bold mt-0.5" style={{ color: s.c }}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><AlertTriangle className="w-4 h-4" style={{ color: gold }} /> Honesty & limits</h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
            <li>Defect leak treated as a uniform open area — pinholes that align with the source line-of-sight will dose the hand at the unshielded rate over the pinhole's solid-angle fraction.</li>
            <li>Build-up through the boot is approximated as 1 (boots are thin); for thicker shielding use the Multi-Source Shielding tool with build-up factors.</li>
            <li>Hand-to-source distance assumes the hand is in the manipulator grip; if the hand is back from the boot interior, model with the receiver geometry tool.</li>
            <li>Limits cited are 10 CFR 20.1201 (annual extremity 500 mSv) divided into quarterly tiers; site ALARA action levels are typically 25 % of these.</li>
          </ul>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BookOpen className="w-4 h-4" style={{ color: gold }} /> Citations</h3>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            10 CFR 20.1201 (occupational dose limits — extremity, lens, shallow) ·
            NRC RG 8.36 (radiation dose to embryo / fetus) ·
            ICRP 60 / 103 (extremity dose definitions) ·
            ANSI/HPS N43.6 (hot-cell facility design)
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button onClick={() => nav("/multi-source-shielding")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>← Multi-Source Shielding</button>
            <button onClick={() => nav("/dose-rate-stay-time")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Dose Rate Stay-Time →</button>
            <button onClick={() => nav("/hot-cell-decommissioning")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Hot Cell Hub →</button>
          </div>
        </div>
      </div>
    </>
  );
}
