// ─── RP Scenario Decision Engine — the "logic" tab of /rp ────────────────────
//
// Field RP techs don't want to *read* the reg — they want the reg to tell them
// what to do. This engine takes a measured radiological scenario (isotope,
// dose rate, surface contamination, airborne concentration, stay time) and
// deterministically returns the governing outcome:
//
//   • Area posting category (Radiation / High Radiation / Very High Radiation /
//     Contamination / High Contamination / Airborne Radioactivity Area)
//   • Required controls + whether a Radiological Work Permit (RWP) is triggered
//   • The occupational dose limits that apply to the selected worker category
//   • A projected dose (external + inhalation CEDE) and an ALARA tier
//
// EVERY numeric threshold is real DOE 10 CFR 835 law, cited to the subsection.
// Isotope-specific numbers (DAC, App D surface group) come from the shared
// `@/ontology` — the same regulatory source of truth the other nuclear
// calculators use, never re-keyed here. Administrative ALARA trigger points
// (which are site-set, NOT federal numbers) are clearly labelled as such and
// are user-configurable. Nothing here is fabricated regulatory law.
//
// Pure client-side: no API/corpus dependency, so it works even before the
// LANL P121 corpus is ingested. Each citation chip calls `onCite(query)` so
// the parent page can surface the matching ingested section via full-text
// search.

import React, { useEffect, useMemo, useState } from "react";
import {
  Radiation, AlertTriangle, ShieldAlert, ShieldCheck, Wind, Gauge,
  Activity, ChevronDown, ChevronRight, ScrollText, FileWarning,
} from "lucide-react";
import { NUCLIDES, findNuclide } from "@/ontology";
import type { SurfaceGroup } from "@/ontology";

// ── 10 CFR 835 Appendix D — surface contamination values (dpm/100 cm²) ───────
// Fixed federal table, keyed by the four App D groups carried on each nuclide.
const APP_D: Record<SurfaceGroup, { label: string; removable: number; totalAvg: number; totalMax: number; examples: string }> = {
  "tru-alpha":   { label: "Transuranics / restrictive α", removable: 20,   totalAvg: 500,  totalMax: 1500,  examples: "TRU, I-125, I-129, Ac-227, Ra-226/228, Th-228/230, Pa-231" },
  "other-alpha": { label: "Th-nat / Sr-90 group",          removable: 200,  totalAvg: 1000, totalMax: 3000,  examples: "Th-nat, Sr-90, I-126/131/133, Ra-223/224, U-232, Th-232" },
  "u-natural":   { label: "U-natural / other α",            removable: 1000, totalAvg: 5000, totalMax: 15000, examples: "U-nat, U-235, U-238 + decay products, α not listed above" },
  "beta-gamma":  { label: "Beta-gamma emitters",            removable: 1000, totalAvg: 5000, totalMax: 15000, examples: "β/γ emitters except Sr-90 and the groups noted above" },
};

// ── Area-posting thresholds ──────────────────────────────────────────────────
// The NUMERIC trigger values are fixed in the 10 CFR 835.2 area definitions
// (Radiation / High Radiation / Very High Radiation / Contamination / High
// Contamination / Airborne Radioactivity Area). 10 CFR 835.603 then mandates
// the posting/sign wording — it does not itself set the numbers.
const RADIATION_AREA_MREM_HR      = 5;        // >5 mrem/hr at 30 cm     · def. 835.2
const HIGH_RADIATION_AREA_MREM_HR = 100;      // >100 mrem/hr at 30 cm   · def. 835.2
const VHRA_MREM_HR_AT_1M          = 500_000;  // >500 rad/hr at 100 cm   · def. 835.2  (rad≈rem for photons)

// ── Occupational dose limits — 10 CFR 835.202 / .206 / .207 / .208 (rem/yr) ──
const DOSE_LIMITS = [
  { key: "worker",   label: "Occupational — whole body (TEDE)", rem: 5,    period: "per year",       cite: "10 CFR 835.202(a)(1)" },
  { key: "lens",     label: "Lens of the eye",                  rem: 15,   period: "per year",       cite: "10 CFR 835.202(a)(3)" },
  { key: "skin",     label: "Skin / extremity (SDE)",           rem: 50,   period: "per year",       cite: "10 CFR 835.202(a)(4)" },
  { key: "pregnant", label: "Declared pregnant worker (embryo/fetus)", rem: 0.5, period: "gestation period", cite: "10 CFR 835.206" },
  { key: "minor",    label: "Minor / student (< 18)",           rem: 0.1,  period: "per year",       cite: "10 CFR 835.207" },
  { key: "public",   label: "Member of the public",             rem: 0.1,  period: "per year",       cite: "10 CFR 835.208" },
] as const;

const ADMIN_CONTROL_REM = 2; // DOE administrative control level (sub-limit of the 5 rem/yr legal limit)

// Inhalation conversion: 2000 DAC-hours = 1 ALI = 5 rem CEDE  →  1 DAC-hour = 2.5 mrem CEDE.
const MREM_PER_DAC_HOUR = 2.5;

type WorkerCat = "worker" | "pregnant" | "minor" | "public";

function num(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function fmt(n: number, digits = 0): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

interface Props {
  onCite: (query: string) => void;
}

export default function RpScenarioEngine({ onCite }: Props) {
  // ── Inputs ────────────────────────────────────────────────────────────────
  const [nuclideId, setNuclideId] = useState<string>("Cs-137");
  const [groupOverride, setGroupOverride] = useState<SurfaceGroup | null>(null);
  const [doseRate30, setDoseRate30] = useState("");   // mrem/hr at 30 cm
  const [doseRate100, setDoseRate100] = useState(""); // mrem/hr at 100 cm (VHRA check)
  const [removable, setRemovable] = useState("");     // dpm/100 cm²
  const [totalCont, setTotalCont] = useState("");     // dpm/100 cm² (fixed + removable)
  const [airborneConc, setAirborneConc] = useState(""); // µCi/mL
  const [stayHours, setStayHours] = useState("");     // hours
  const [workerCat, setWorkerCat] = useState<WorkerCat>("worker");

  // Administrative (site-set) ALARA trigger points — NOT federal law.
  const [showAlara, setShowAlara] = useState(false);
  const [preJobMrem, setPreJobMrem] = useState("100");
  const [formalMrem, setFormalMrem] = useState("500");

  const nuclide = useMemo(() => findNuclide(nuclideId), [nuclideId]);
  // Reset any manual App D override when the nuclide changes so the selector
  // re-prefills from that nuclide's ontology classification.
  useEffect(() => { setGroupOverride(null); }, [nuclideId]);
  // Effective App D group: a manual override wins; otherwise the nuclide's
  // ontology classification; otherwise fall to the most restrictive group so an
  // unclassified nuclide can never SILENTLY under-post contamination.
  const ontologyGroup = nuclide?.surfaceGroup ?? null;
  const surfaceGroup: SurfaceGroup = groupOverride ?? ontologyGroup ?? "tru-alpha";
  const groupSource: "override" | "ontology" | "fallback" =
    groupOverride ? "override" : ontologyGroup ? "ontology" : "fallback";
  const appD = APP_D[surfaceGroup];

  const result = useMemo(() => {
    const dr30 = num(doseRate30);
    const dr100 = num(doseRate100);
    const rem = num(removable);
    const tot = num(totalCont);
    const conc = num(airborneConc);
    const hrs = num(stayHours);

    // ── Area postings ────────────────────────────────────────────────────────
    const postings: { name: string; sign: string; cite: string; signCite: string; tone: "rose" | "amber" | "yellow" }[] = [];

    // Radiation-level posting (highest single applicable)
    if (dr100 !== null && dr100 > VHRA_MREM_HR_AT_1M) {
      postings.push({ name: "Very High Radiation Area", sign: "GRAVE DANGER — VERY HIGH RADIATION AREA", cite: "10 CFR 835.2", signCite: "10 CFR 835.603", tone: "rose" });
    } else if (dr30 !== null && dr30 > HIGH_RADIATION_AREA_MREM_HR) {
      postings.push({ name: "High Radiation Area", sign: "DANGER — HIGH RADIATION AREA", cite: "10 CFR 835.2", signCite: "10 CFR 835.603", tone: "rose" });
    } else if (dr30 !== null && dr30 > RADIATION_AREA_MREM_HR) {
      postings.push({ name: "Radiation Area", sign: "CAUTION — RADIATION AREA", cite: "10 CFR 835.2", signCite: "10 CFR 835.603", tone: "amber" });
    }

    // Contamination posting
    let contam: "none" | "contamination" | "high" = "none";
    if (rem !== null && rem > 100 * appD.removable) {
      contam = "high";
      postings.push({ name: "High Contamination Area", sign: "DANGER — HIGH CONTAMINATION AREA", cite: "10 CFR 835.2", signCite: "10 CFR 835.603", tone: "rose" });
    } else if ((rem !== null && rem > appD.removable) || (tot !== null && tot > appD.totalAvg)) {
      contam = "contamination";
      postings.push({ name: "Contamination Area", sign: "CAUTION — CONTAMINATION AREA", cite: "10 CFR 835.2", signCite: "10 CFR 835.603", tone: "amber" });
    }

    // Airborne posting
    const dac = nuclide?.dac_uCi_mL;
    const dacFraction = conc !== null && dac ? conc / dac : null;
    // Numeric trigger is the 10 CFR 835.2 "airborne radioactivity area" definition
    // (≥ 1 DAC, OR an area where a worker could receive > 12 DAC-hours in a week);
    // 10 CFR 835.603 governs only the posting/sign wording.
    // The weekly-intake clause needs a weekly occupancy; we apply the standard
    // 40-hr work week (the same 2000-hr/yr basis DAC itself is defined on), so the
    // > 12 DAC-hr/wk test reduces to > 0.3 DAC. This is a conservative standard-week
    // heuristic, surfaced to the user in the Airborne assessment note below.
    const STANDARD_WORK_WEEK_HR = 40;
    const weeklyDacHours = dacFraction !== null ? dacFraction * STANDARD_WORK_WEEK_HR : null;
    let airborne = false;
    if (dacFraction !== null && (dacFraction >= 1 || (weeklyDacHours !== null && weeklyDacHours > 12))) {
      airborne = true;
      postings.push({ name: "Airborne Radioactivity Area", sign: "CAUTION — AIRBORNE RADIOACTIVITY AREA", cite: "10 CFR 835.2", signCite: "10 CFR 835.603", tone: "amber" });
    }

    const radPosting = postings.find((p) => p.name.includes("Radiation Area"))?.name ?? null;
    const isHRA = radPosting === "High Radiation Area" || radPosting === "Very High Radiation Area";
    const isVHRA = radPosting === "Very High Radiation Area";

    // ── Required controls / RWP triggers ──────────────────────────────────────
    const controls: { text: string; cite: string }[] = [];
    let rwp = false;
    if (isHRA) {
      rwp = true;
      controls.push({ text: "High Radiation Area entry controls — positive control of access, audible/visual alarm or barrier, and a Radiological Work Permit.", cite: "10 CFR 835.502" });
    }
    if (isVHRA) {
      controls.push({ text: "Very High Radiation Area — additional physical controls to prevent unauthorized entry and inadvertent exposure to the high radiation field.", cite: "10 CFR 835.502" });
    }
    if (contam !== "none") {
      rwp = true;
      controls.push({ text: "Contamination controls — protective clothing, step-off pad, contamination surveys on exit, and an RWP defining the protective measures.", cite: "10 CFR 835.1102" });
    }
    if (airborne) {
      rwp = true;
      controls.push({ text: "Airborne Radioactivity Area — respiratory protection program, air sampling, and intake/dose assessment under an RWP.", cite: "10 CFR 835.209 / .1102" });
    }

    // ── Dose projection (external + inhalation CEDE) ──────────────────────────
    const externalMrem = dr30 !== null && hrs !== null ? dr30 * hrs : null;
    const cedeMrem = dacFraction !== null && hrs !== null ? dacFraction * hrs * MREM_PER_DAC_HOUR : null;
    const tedeMrem = externalMrem !== null || cedeMrem !== null
      ? (externalMrem ?? 0) + (cedeMrem ?? 0)
      : null;

    // RWP also triggered if projected dose meets the site pre-job ALARA review point.
    const preJob = num(preJobMrem) ?? 100;
    const formal = num(formalMrem) ?? 500;
    if (tedeMrem !== null && tedeMrem >= preJob) rwp = true;

    // ── ALARA tier ────────────────────────────────────────────────────────────
    let alaraTier: { label: string; tone: "green" | "amber" | "rose"; detail: string } | null = null;
    if (tedeMrem !== null) {
      if (tedeMrem >= ADMIN_CONTROL_REM * 1000) {
        alaraTier = { label: "Approaching / exceeds DOE administrative control level", tone: "rose", detail: `Projected ${fmt(tedeMrem)} mrem ≥ ${ADMIN_CONTROL_REM} rem admin control. Requires formal dose-reduction plan and management authorization before proceeding.` };
      } else if (tedeMrem >= formal) {
        alaraTier = { label: "Formal ALARA review required", tone: "rose", detail: `Projected ${fmt(tedeMrem)} mrem ≥ site formal-review point (${fmt(formal)} mrem). Document an ALARA plan with dose-reduction options.` };
      } else if (tedeMrem >= preJob) {
        alaraTier = { label: "Pre-job ALARA briefing required", tone: "amber", detail: `Projected ${fmt(tedeMrem)} mrem ≥ site pre-job point (${fmt(preJob)} mrem). Hold an ALARA briefing and document the work plan.` };
      } else {
        alaraTier = { label: "Routine RP coverage", tone: "green", detail: `Projected ${fmt(tedeMrem)} mrem is below the site pre-job ALARA point (${fmt(preJob)} mrem).` };
      }
    }

    return {
      postings, controls, rwp, contam, airborne, dacFraction, weeklyDacHours,
      externalMrem, cedeMrem, tedeMrem, alaraTier, radPosting,
      anyInput: dr30 !== null || dr100 !== null || rem !== null || tot !== null || conc !== null,
    };
  }, [doseRate30, doseRate100, removable, totalCont, airborneConc, stayHours, nuclide, appD, preJobMrem, formalMrem]);

  const govLimit = DOSE_LIMITS.find((l) => l.key === workerCat) ?? DOSE_LIMITS[0];

  // ── Render helpers ──────────────────────────────────────────────────────────
  const Cite = ({ id }: { id: string }) => (
    <button
      type="button"
      onClick={() => onCite(id)}
      title="Find this reference in the ingested corpus"
      className="inline-flex items-center gap-1 text-[10px] font-mono text-rose-300 hover:text-rose-200 hover:underline whitespace-nowrap"
    >
      <ScrollText className="w-3 h-3" /> {id}
    </button>
  );

  const toneCls = (t: string) =>
    t === "rose" ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
    : t === "amber" || t === "yellow" ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200";

  const field = "bg-background border border-border rounded-md px-3 py-2 text-sm w-full";
  const lbl = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] gap-6">
      {/* ── INPUTS ──────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-5">
        <div className="flex items-center gap-2">
          <Radiation className="w-5 h-5 text-rose-400" />
          <h3 className="font-semibold">Scenario inputs</h3>
        </div>

        <div>
          <label className={lbl}>Radionuclide</label>
          <select value={nuclideId} onChange={(e) => setNuclideId(e.target.value)} className={field}>
            {NUCLIDES.map((n) => (
              <option key={n.id} value={n.id}>{n.label}</option>
            ))}
          </select>
          <div className="mt-1.5 text-[11px] text-muted-foreground">
            {nuclide?.dac_uCi_mL
              ? <>DAC <span className="font-mono">{nuclide.dac_uCi_mL.toExponential(0)} µCi/mL</span></>
              : <span className="text-amber-300">No DAC on record — airborne check disabled.</span>}
          </div>
        </div>

        {/* App D surface group — always shown and overridable so the exact
            contamination limits applied are auditable, never silently assumed. */}
        <div>
          <label className={lbl}>10 CFR 835 App D surface group</label>
          <select value={surfaceGroup} onChange={(e) => setGroupOverride(e.target.value as SurfaceGroup)} className={field}>
            {(Object.keys(APP_D) as SurfaceGroup[]).map((g) => (
              <option key={g} value={g}>{APP_D[g].label} — removable {fmt(APP_D[g].removable)} dpm/100cm²</option>
            ))}
          </select>
          <div className="mt-1.5 text-[11px] text-muted-foreground">
            {groupSource === "ontology" && <span>Pre-filled from this nuclide's App D classification. </span>}
            {groupSource === "override" && <span className="text-amber-300">Manually overridden. </span>}
            {groupSource === "fallback" && <span className="text-amber-300">Not classified in ontology — defaulted to the most restrictive group; confirm before relying on it. </span>}
            Limits applied: removable <span className="font-mono">{fmt(appD.removable)}</span> · total avg <span className="font-mono">{fmt(appD.totalAvg)}</span> · max <span className="font-mono">{fmt(appD.totalMax)}</span> dpm/100cm².
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Dose rate @ 30 cm (mrem/hr)</label>
            <input value={doseRate30} onChange={(e) => setDoseRate30(e.target.value)} inputMode="decimal" placeholder="e.g. 45" className={field} />
          </div>
          <div>
            <label className={lbl}>Dose rate @ 100 cm (mrem/hr)</label>
            <input value={doseRate100} onChange={(e) => setDoseRate100(e.target.value)} inputMode="decimal" placeholder="VHRA check (opt.)" className={field} />
          </div>
          <div>
            <label className={lbl}>Removable contam. (dpm/100cm²)</label>
            <input value={removable} onChange={(e) => setRemovable(e.target.value)} inputMode="decimal" placeholder="e.g. 1200" className={field} />
          </div>
          <div>
            <label className={lbl}>Total contam. (dpm/100cm²)</label>
            <input value={totalCont} onChange={(e) => setTotalCont(e.target.value)} inputMode="decimal" placeholder="fixed + removable (opt.)" className={field} />
          </div>
          <div>
            <label className={lbl}>Airborne conc. (µCi/mL)</label>
            <input value={airborneConc} onChange={(e) => setAirborneConc(e.target.value)} inputMode="decimal" placeholder="e.g. 6e-8" className={field} />
          </div>
          <div>
            <label className={lbl}>Stay time (hours)</label>
            <input value={stayHours} onChange={(e) => setStayHours(e.target.value)} inputMode="decimal" placeholder="e.g. 4" className={field} />
          </div>
        </div>

        <div>
          <label className={lbl}>Worker category (for governing dose limit)</label>
          <select value={workerCat} onChange={(e) => setWorkerCat(e.target.value as WorkerCat)} className={field}>
            <option value="worker">Occupational radiological worker</option>
            <option value="pregnant">Declared pregnant worker</option>
            <option value="minor">Minor / student (&lt; 18)</option>
            <option value="public">Member of the public</option>
          </select>
        </div>

        {/* Administrative ALARA points — clearly flagged as site-set, not federal */}
        <div className="border-t border-border pt-3">
          <button type="button" onClick={() => setShowAlara((s) => !s)} className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
            {showAlara ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            Administrative ALARA trigger points (site-set, not federal law)
          </button>
          {showAlara && (
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div>
                <label className={lbl}>Pre-job briefing point (mrem)</label>
                <input value={preJobMrem} onChange={(e) => setPreJobMrem(e.target.value)} inputMode="decimal" className={field} />
              </div>
              <div>
                <label className={lbl}>Formal ALARA review (mrem)</label>
                <input value={formalMrem} onChange={(e) => setFormalMrem(e.target.value)} inputMode="decimal" className={field} />
              </div>
              <p className="col-span-2 text-[11px] text-muted-foreground">
                These thresholds are administrative dose-reduction action levels set by the site RP program, not numbers fixed in 10 CFR 835. The federal legal limit ({DOSE_LIMITS[0].rem} rem/yr) and the DOE administrative control level ({ADMIN_CONTROL_REM} rem/yr) below are fixed.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── OUTPUTS ─────────────────────────────────────────────────────────── */}
      <div className="space-y-4">
        {!result.anyInput ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Enter at least one measured quantity (dose rate, contamination, or airborne concentration) to evaluate the scenario.
          </div>
        ) : (
          <>
            {/* Postings */}
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <h3 className="font-semibold text-sm uppercase tracking-wider">Required area postings</h3>
              </div>
              {result.postings.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-emerald-300">
                  <ShieldCheck className="w-4 h-4" /> No radiological area posting triggered by these values.
                </div>
              ) : (
                <ul className="space-y-2">
                  {result.postings.map((p, i) => (
                    <li key={i} className={`rounded-lg border px-3 py-2.5 ${toneCls(p.tone)}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-sm">{p.name}</div>
                          <div className="font-mono text-[11px] mt-0.5 opacity-90">“{p.sign}”</div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="flex items-center gap-1"><span className="text-[9px] uppercase tracking-wide opacity-70">def</span><Cite id={p.cite} /></span>
                          <span className="flex items-center gap-1"><span className="text-[9px] uppercase tracking-wide opacity-70">post</span><Cite id={p.signCite} /></span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* RWP + controls */}
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <h3 className="font-semibold text-sm uppercase tracking-wider">Controls &amp; work authorization</h3>
              </div>
              <div className={`rounded-lg border px-3 py-2.5 mb-3 ${result.rwp ? "border-rose-500/40 bg-rose-500/10 text-rose-200" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"}`}>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-sm inline-flex items-center gap-2">
                    <FileWarning className="w-4 h-4" />
                    {result.rwp ? "Radiological Work Permit (RWP) required" : "No RWP triggered by these conditions"}
                  </span>
                  <Cite id="10 CFR 835.501" />
                </div>
              </div>
              {result.controls.length > 0 && (
                <ul className="space-y-2">
                  {result.controls.map((c, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 text-sm border-b border-border pb-2 last:border-0">
                      <span className="text-foreground/85 leading-relaxed">{c.text}</span>
                      <Cite id={c.cite} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Dose projection + ALARA */}
            {(result.tedeMrem !== null) && (
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Gauge className="w-4 h-4 text-rose-400" />
                  <h3 className="font-semibold text-sm uppercase tracking-wider">Projected dose &amp; ALARA tier</h3>
                </div>
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <Stat label="External" value={result.externalMrem !== null ? `${fmt(result.externalMrem, 1)}` : "—"} unit="mrem" />
                  <Stat label="Inhalation CEDE" value={result.cedeMrem !== null ? `${fmt(result.cedeMrem, 1)}` : "—"} unit="mrem" />
                  <Stat label="Projected TEDE" value={`${fmt(result.tedeMrem, 1)}`} unit="mrem" strong />
                </div>
                {result.alaraTier && (
                  <div className={`rounded-lg border px-3 py-2.5 ${toneCls(result.alaraTier.tone)}`}>
                    <div className="font-semibold text-sm">{result.alaraTier.label}</div>
                    <div className="text-[12px] mt-0.5 opacity-90 leading-relaxed">{result.alaraTier.detail}</div>
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground mt-2">
                  External dose = dose rate @ 30 cm × stay time (conservative point-source geometry). Inhalation CEDE = DAC-fraction × hours × {MREM_PER_DAC_HOUR} mrem/DAC-hr (2000 DAC-hr = 1 ALI = 5 rem). Indicative only — actual dosimetry governs.
                </p>
              </div>
            )}

            {/* Airborne detail */}
            {result.dacFraction !== null && (
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Wind className="w-4 h-4 text-rose-400" />
                  <h3 className="font-semibold text-sm uppercase tracking-wider">Airborne assessment</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Fraction of DAC" value={result.dacFraction.toFixed(result.dacFraction < 1 ? 2 : 1)} unit="DAC" strong={result.airborne} />
                  <Stat label="≈ Weekly intake (40 hr)" value={result.weeklyDacHours !== null ? result.weeklyDacHours.toFixed(1) : "—"} unit="DAC-hr/wk" />
                </div>
                <p className="text-[11px] text-muted-foreground mt-2">
                  Airborne Radioactivity Area is posted at ≥ 1 DAC, or where a worker could receive &gt; 12 DAC-hours in a week (≈ 0.3 DAC over a 40-hr week) — per the 10 CFR 835.2 airborne-area definition; posting wording per 10 CFR 835.603. Many sites set a continuous-air-monitor / posting action level at 0.1 DAC.
                </p>
              </div>
            )}

            {/* Dose limits */}
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="w-4 h-4 text-rose-400" />
                <h3 className="font-semibold text-sm uppercase tracking-wider">Applicable dose limits</h3>
              </div>
              <ul className="divide-y divide-border">
                {DOSE_LIMITS.map((l) => {
                  const isGov = l.key === govLimit.key;
                  return (
                    <li key={l.key} className={`flex items-center justify-between gap-3 py-2 px-2 -mx-2 rounded ${isGov ? "bg-rose-400/10" : ""}`}>
                      <span className={`text-sm ${isGov ? "text-foreground font-medium" : "text-muted-foreground"}`}>{l.label}</span>
                      <span className="flex items-center gap-3">
                        <span className={`text-sm font-mono ${isGov ? "text-rose-300 font-semibold" : "text-foreground/70"}`}>{l.rem} rem / {l.period.replace("per ", "").replace(" period", "")}</span>
                        <Cite id={l.cite} />
                      </span>
                    </li>
                  );
                })}
                <li className="flex items-center justify-between gap-3 py-2 px-2 -mx-2">
                  <span className="text-sm text-muted-foreground">DOE administrative control level</span>
                  <span className="text-sm font-mono text-foreground/70">{ADMIN_CONTROL_REM} rem / year</span>
                </li>
              </ul>
              <p className="text-[11px] text-muted-foreground mt-2">
                Highlighted row is the governing limit for the selected worker category. The administrative control level is a DOE sub-limit below the {DOSE_LIMITS[0].rem} rem/yr legal limit.
              </p>
            </div>
          </>
        )}

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-[11px] text-amber-200/90 leading-relaxed">
          Decision support only. Posting, RWP, and dose-control determinations are governed by the site Radiation Protection Program and qualified RP staff. Thresholds reflect 10 CFR 835 (DOE); NRC licensees use the parallel values in 10 CFR 20.1003 / 20.1201. Verify against the controlling document for your facility.
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, unit, strong }: { label: string; value: string; unit: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2 text-center">
      <div className={`font-mono ${strong ? "text-rose-300 text-lg font-bold" : "text-foreground text-base"}`}>{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground mt-0.5">{label}</div>
      <div className="text-[10px] text-muted-foreground/70">{unit}</div>
    </div>
  );
}
