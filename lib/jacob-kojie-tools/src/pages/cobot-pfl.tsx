import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle2, Info, Users } from "lucide-react";

/**
 * ISO/TS 15066:2016 — Robots and Robotic Devices: Collaborative Robots
 * Power and Force Limiting (PFL) mode checker.
 *
 * Section 5.4.3 provides quasi-static (sustained) and transient (impact) force limits
 * for each body region, with associated permitted clamping force, pressure, and energy.
 *
 * Transient contact (short-duration):    uses vrel and effective mass
 * Quasi-static contact (sustained):      uses spring constant of end-effector + body region stiffness
 */

// ISO/TS 15066:2016 Annex A — Biomechanical limits per body region
const BODY_REGIONS = [
  { id: "skull",         label: "Skull (top, frontal)",        Fqs: 130,  Ftr: 130,  pqs: 130,  ptr: 130 },
  { id: "face",          label: "Face (general)",              Fqs: 65,   Ftr: 65,   pqs: 110,  ptr: 110 },
  { id: "neck_front",    label: "Neck — anterior",             Fqs: 145,  Ftr: 145,  pqs: 140,  ptr: 140 },
  { id: "neck_back",     label: "Neck — posterior/lateral",    Fqs: 150,  Ftr: 150,  pqs: 210,  ptr: 210 },
  { id: "back",          label: "Back/Shoulders",              Fqs: 210,  Ftr: 210,  pqs: 210,  ptr: 210 },
  { id: "chest",         label: "Chest",                       Fqs: 140,  Ftr: 140,  pqs: 180,  ptr: 180 },
  { id: "abdomen",       label: "Abdomen",                     Fqs: 110,  Ftr: 110,  pqs: 140,  ptr: 140 },
  { id: "pelvis",        label: "Pelvis",                      Fqs: 180,  Ftr: 180,  pqs: 250,  ptr: 250 },
  { id: "upper_arm",     label: "Upper Arm",                   Fqs: 150,  Ftr: 150,  pqs: 150,  ptr: 150 },
  { id: "lower_arm",     label: "Lower Arm",                   Fqs: 160,  Ftr: 160,  pqs: 180,  ptr: 180 },
  { id: "wrist",         label: "Wrist & Hand",                Fqs: 140,  Ftr: 140,  pqs: 180,  ptr: 180 },
  { id: "fingers",       label: "Fingers/Thumbs",              Fqs: 140,  Ftr: 140,  pqs: 270,  ptr: 270 },
  { id: "thigh",         label: "Thigh/Knee",                  Fqs: 220,  Ftr: 220,  pqs: 250,  ptr: 250 },
  { id: "lower_leg",     label: "Lower Leg/Foot",              Fqs: 130,  Ftr: 130,  pqs: 130,  ptr: 130 },
];

// End-effector / contact geometry stiffness presets (N/mm → N/m for SI)
const EE_STIFFNESS = [
  { id: "rigid",   label: "Rigid tool / gripper (no compliance)",   k_Nm: 50000 },
  { id: "firm",    label: "Firm rubber pad (low compliance)",        k_Nm: 5000  },
  { id: "medium",  label: "Medium foam / silicone contact",          k_Nm: 1500  },
  { id: "soft",    label: "Soft foam / compliant tip",               k_Nm: 500   },
  { id: "custom",  label: "Custom — enter stiffness below",          k_Nm: 0     },
];

function statusColor(pass: boolean) {
  return pass
    ? "text-emerald-400 bg-emerald-950/40 border-emerald-800/40"
    : "text-red-400 bg-red-950/40 border-red-800/40";
}
function statusIcon(pass: boolean) {
  return pass
    ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
    : <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />;
}

export default function CobotPfl() {
  useEffect(() => { trackCalcUse("cobot-pfl"); }, []);

  // Robot / motion inputs
  const [vRel,        setVRel]        = useState<number>(0.25);   // m/s — relative speed at contact
  const [mEff,        setMEff]        = useState<number>(10);     // kg — effective mass of robot arm segment
  const [mHuman,      setMHuman]      = useState<number>(10);     // kg — equivalent human body mass for segment
  const [eePresetId,  setEePresetId]  = useState("firm");
  const [kCustom,     setKCustom]     = useState<number>(2000);   // N/m custom spring constant
  const [bodyRegionId, setBodyRegionId] = useState("upper_arm");

  // Power limits
  const [pMax,        setPMax]        = useState<number>(80);     // W — robot power at contact point

  const eePreset = EE_STIFFNESS.find(e => e.id === eePresetId)!;
  const k_Nm = eePresetId === "custom" ? kCustom : eePreset.k_Nm;
  const region = BODY_REGIONS.find(r => r.id === bodyRegionId)!;

  const results = useMemo(() => {
    const warnings: string[] = [];
    const infos: string[] = [];

    // Effective combined mass for contact
    const mEff_combined = (mEff * mHuman) / (mEff + mHuman); // reduced mass kg

    // ── Transient contact force (ISO/TS 15066 §5.4.3)
    // F_tr = sqrt(k × m_eff_combined) × v_rel   [Eq. from §5.4.3.1]
    const Ftr_N = Math.sqrt(k_Nm * mEff_combined) * vRel;

    // ── Quasi-static force (sustained clamping) — limited separately
    // For quasi-static, the limit is the Fqs table value. No direct formula —
    // it is the sustained force the drive/safety function must cap.
    // We report the configured power limit as an indicator:
    const Fqs_actual_N = pMax / Math.max(vRel, 0.001); // F = P / v (approximation at constant speed)

    const passFtr = Ftr_N <= region.Ftr;
    const passFqs = Fqs_actual_N <= region.Fqs;
    const passKinetic = (0.5 * mEff_combined * vRel * vRel) <= 0.5; // J — ISO limit 0.5 J kinetic energy

    if (vRel > 0.25 && !passFtr) {
      warnings.push("Transient force exceeds biomechanical limit. Reduce robot speed or increase end-effector compliance (lower stiffness).");
    }
    if (!passFqs) {
      warnings.push("Quasi-static force (P/v) exceeds sustained contact limit for selected body region. Reduce maximum power or increase approach speed cap.");
    }
    if (!passKinetic) {
      warnings.push(`Kinetic energy (½mv²) = ${(0.5 * mEff_combined * vRel * vRel).toFixed(2)} J exceeds the 0.5 J ISO/TS 15066 kinetic energy limit. Reduce effective mass or velocity.`);
    }
    if (k_Nm > 10000) {
      warnings.push("End-effector stiffness > 10 000 N/m — very rigid. Consider adding compliance to reduce impact force.");
    }
    if (vRel > 0.5) {
      infos.push("Speed > 0.5 m/s at contact point. Ensure robot speed monitoring (SS1/SS2) caps speed reliably at this value in collaborative mode.");
    }
    infos.push("Power and force limiting requires the safety function to be SIL 2 / PLd or higher per ISO/TS 15066 §5.4.2.");

    return {
      mEff_combined,
      Ftr_N,
      Fqs_actual_N,
      kineticJ: 0.5 * mEff_combined * vRel * vRel,
      passFtr,
      passFqs,
      passKinetic,
      warnings,
      infos,
    };
  }, [vRel, mEff, mHuman, eePresetId, k_Nm, pMax, bodyRegionId]);

  const overallPass = results.passFtr && results.passFqs && results.passKinetic;

  const numInp = (val: number, set: (n: number) => void, step = 0.01, min = 0) => (
    <Input
      type="number"
      value={val}
      step={step}
      min={min}
      onChange={e => set(parseFloat(e.target.value) || 0)}
      className="bg-muted/40 border-border/60 font-mono text-sm h-9"
    />
  );

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight text-foreground uppercase">
          Cobot PFL Checker
        </h1>
        <p className="text-muted-foreground text-sm mt-2 border-l-2 border-primary pl-3 leading-relaxed">
          ISO/TS 15066:2016 — Power &amp; Force Limiting mode. Transient and quasi-static contact force
          vs. biomechanical limits by body region.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Inputs */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground">Contact Scenario</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">Body Region</Label>
                <Select value={bodyRegionId} onValueChange={setBodyRegionId}>
                  <SelectTrigger className="bg-muted/40 border-border/60 font-mono text-sm h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BODY_REGIONS.map(r => (
                      <SelectItem key={r.id} value={r.id} className="font-mono text-xs">{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="grid grid-cols-2 gap-2 mt-2 text-xs font-mono text-muted-foreground/70 bg-muted/20 rounded p-2 border border-border/30">
                  <div>Transient limit: <span className="text-foreground font-semibold">{region.Ftr} N</span></div>
                  <div>Quasi-static: <span className="text-foreground font-semibold">{region.Fqs} N</span></div>
                  <div>Pressure (tr): <span className="text-foreground font-semibold">{region.ptr} N/cm²</span></div>
                  <div>Pressure (qs): <span className="text-foreground font-semibold">{region.pqs} N/cm²</span></div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">
                  Relative Speed at Contact — v_rel (m/s)
                </Label>
                {numInp(vRel, setVRel, 0.01, 0.01)}
                <p className="text-xs text-muted-foreground/60">Robot TCP speed at the moment of contact. Do not use maximum speed — use speed at contact point.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">Robot Eff. Mass m_r (kg)</Label>
                  {numInp(mEff, setMEff, 0.5, 0.1)}
                  <p className="text-xs text-muted-foreground/60">Effective mass of moving arm segment. From robot datasheet (payload + arm segment mass).</p>
                </div>
                <div className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">Human Seg. Mass m_h (kg)</Label>
                  {numInp(mHuman, setMHuman, 0.5, 0.1)}
                  <p className="text-xs text-muted-foreground/60">Equivalent body segment mass. Hand ≈ 0.6 kg, forearm ≈ 1.6 kg, head ≈ 4.4 kg, trunk ≈ 40 kg.</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">End-Effector Stiffness</Label>
                <Select value={eePresetId} onValueChange={setEePresetId}>
                  <SelectTrigger className="bg-muted/40 border-border/60 font-mono text-sm h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EE_STIFFNESS.map(e => (
                      <SelectItem key={e.id} value={e.id} className="font-mono text-xs">{e.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {eePresetId !== "custom" && (
                  <p className="text-xs text-muted-foreground/60">{eePreset.k_Nm.toLocaleString()} N/m</p>
                )}
              </div>

              {eePresetId === "custom" && (
                <div className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">Custom Stiffness k (N/m)</Label>
                  {numInp(kCustom, setKCustom, 100, 0)}
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">
                  Maximum Contact Power P_max (W)
                </Label>
                {numInp(pMax, setPMax, 1, 0)}
                <p className="text-xs text-muted-foreground/60">The power monitoring threshold set in the safety function. ISO/TS 15066 §5.4.3.2 defines max power = 80 W as the commonly used limit.</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Results */}
        <div className="lg:col-span-7 space-y-6">
          {/* Overall status */}
          <div className={`flex items-center gap-3 rounded-lg px-5 py-4 border ${overallPass ? "bg-emerald-950/30 border-emerald-800/40" : "bg-red-950/30 border-red-800/40"}`}>
            {statusIcon(overallPass)}
            <div>
              <div className={`font-mono font-bold text-sm ${overallPass ? "text-emerald-300" : "text-red-300"}`}>
                {overallPass ? "COMPLIANT — All limits satisfied" : "NON-COMPLIANT — One or more limits exceeded"}
              </div>
              <div className="text-xs font-mono text-muted-foreground mt-0.5">ISO/TS 15066:2016 §5.4.3 PFL mode check</div>
            </div>
          </div>

          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground">Force &amp; Energy Results</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Intermediate */}
              <div className="bg-muted/20 rounded-lg p-3 border border-border/30 grid grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <div className="text-muted-foreground uppercase tracking-wider">Reduced mass m_eff</div>
                  <div className="text-foreground font-semibold text-sm mt-0.5">{results.mEff_combined.toFixed(2)} kg</div>
                  <div className="text-muted-foreground/60 text-[10px] mt-0.5">(m_r × m_h) / (m_r + m_h)</div>
                </div>
                <div>
                  <div className="text-muted-foreground uppercase tracking-wider">Spring constant k</div>
                  <div className="text-foreground font-semibold text-sm mt-0.5">{(k_Nm).toLocaleString()} N/m</div>
                </div>
              </div>

              {/* Three checks */}
              {[
                {
                  label: "Transient Contact Force F_tr",
                  formula: "√(k × m_eff) × v_rel",
                  actual: `${results.Ftr_N.toFixed(1)} N`,
                  limit: `${region.Ftr} N`,
                  pass: results.passFtr,
                  note: "Impact force during short-duration contact. Limited by ISO/TS 15066 Annex A.",
                },
                {
                  label: "Quasi-Static Force (P_max / v_rel)",
                  formula: "P_max ÷ v_rel",
                  actual: `${results.Fqs_actual_N.toFixed(1)} N`,
                  limit: `${region.Fqs} N`,
                  pass: results.passFqs,
                  note: "Sustained clamping force at configured power limit. Must stay below quasi-static limit.",
                },
                {
                  label: "Kinetic Energy ½m_eff·v²",
                  formula: "½ × m_eff × v²",
                  actual: `${results.kineticJ.toFixed(3)} J`,
                  limit: "0.500 J",
                  pass: results.passKinetic,
                  note: "Energy available for transfer at contact. 0.5 J is the ISO/TS 15066 general energy limit.",
                },
              ].map(({ label, formula, actual, limit, pass, note }) => (
                <div key={label} className={`rounded-lg border p-4 ${statusColor(pass)}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {statusIcon(pass)}
                      <div className="font-mono text-xs font-bold uppercase tracking-wider">{label}</div>
                    </div>
                    <div className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${pass ? "bg-emerald-900/50" : "bg-red-900/50"}`}>
                      {pass ? "PASS" : "FAIL"}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 mt-3 text-xs font-mono">
                    <div>
                      <div className="text-muted-foreground uppercase tracking-wider text-[10px]">Formula</div>
                      <div className="text-foreground/70 mt-0.5">{formula}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground uppercase tracking-wider text-[10px]">Calculated</div>
                      <div className="text-foreground font-bold mt-0.5">{actual}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground uppercase tracking-wider text-[10px]">Limit</div>
                      <div className="mt-0.5">{limit}</div>
                    </div>
                  </div>
                  <p className="text-[10px] text-muted-foreground/60 mt-2 leading-relaxed">{note}</p>
                </div>
              ))}

              {results.warnings.map((w, i) => (
                <div key={i} className="flex gap-2.5 bg-amber-950/30 border border-amber-800/40 rounded-lg p-3">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-200 leading-relaxed">{w}</p>
                </div>
              ))}

              {results.infos.map((info, i) => (
                <div key={i} className="flex gap-2.5 bg-muted/20 border border-border/30 rounded-lg p-3">
                  <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-muted-foreground leading-relaxed">{info}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" /> Standard Reference
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-xs font-mono">
                <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-muted-foreground">
                  <span className="text-foreground font-semibold">ISO/TS 15066:2016</span>
                  <span>Robots and robotic devices — Collaborative robots — PFL mode §5.4</span>
                  <span className="text-foreground font-semibold">Annex A</span>
                  <span>Biomechanical limits by body region: transient (Ftr) and quasi-static (Fqs) in Newtons</span>
                  <span className="text-foreground font-semibold">§5.4.3.1</span>
                  <span>Transient: F = √(k · m_eff) · v_rel — spring-mass impact model</span>
                  <span className="text-foreground font-semibold">§5.4.3.2</span>
                  <span>Power limit: 80 W maximum at contact; quasi-static force = P/v</span>
                  <span className="text-foreground font-semibold">ISO 10218-2</span>
                  <span>Robot system integrator requirements — collaborative workspace design</span>
                </div>
                <div className="border-t border-border/30 pt-3 text-muted-foreground/60 leading-relaxed">
                  This tool provides estimation for design-phase cobot cell assessment. Final PFL verification requires robot-specific stopping performance data and risk assessment per ISO 12100. Contact the robot manufacturer for certified m_eff values and measurement methodology per ISO/TS 15066 §5.4.3.
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
