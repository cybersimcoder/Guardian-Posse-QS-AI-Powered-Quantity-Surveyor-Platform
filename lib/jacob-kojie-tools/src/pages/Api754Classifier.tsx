import { useState, useMemo } from "react";
import { AlertTriangle, CheckCircle, Info, Printer, FileWarning } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}api-754-classifier`;

// ─── API 754 Tier Classification Logic ─────────────────────────────────────

type OutcomeType = "fire_explosion" | "release" | "injury" | "near_miss";
type FluidClass = "flammable" | "toxic" | "highly_toxic" | "other";

interface ClassifierInput {
  outcomeType: OutcomeType;
  fluidClass: FluidClass;
  releaseKg: string;      // for release/fire scenarios
  injurySeverity: string; // "fatality" | "lost_time" | "recordable" | "first_aid"
  processRelated: boolean;
  ignited: boolean;
  plannedRelease: boolean;
}

interface TierResult {
  tier: 1 | 2 | 3 | 4 | null;
  label: string;
  description: string;
  color: string;
  border: string;
  bg: string;
  icon: React.ReactNode;
  reportingTimeline: string;
  regulatoryRef: string;
  recommendedActions: string[];
}

// Threshold tables per API 754 Table 1 (flammable) and Table 2 (toxic)
// Quantities in kg
const FLAMMABLE_TIER1_KG = 500;   // Tier 1: ≥500 kg flammable release
const FLAMMABLE_TIER2_KG = 50;    // Tier 2: ≥50 kg flammable release

const TOXIC_TIER1_KG = 50;        // Tier 1: ≥50 kg toxic (TLV ≤10 ppm)
const TOXIC_TIER2_KG = 5;         // Tier 2: ≥5 kg toxic

const HIGHLY_TOXIC_TIER1_KG = 5;  // Tier 1: ≥5 kg highly toxic (TLV <1 ppm)
const HIGHLY_TOXIC_TIER2_KG = 0.5;

function classify(inp: ClassifierInput): TierResult {
  const mass = parseFloat(inp.releaseKg) || 0;

  // ── Not process-related → not a PSE ─────────────────────────────────────
  if (!inp.processRelated) {
    return {
      tier: null, label: "Not a PSE",
      description: "This event does not meet the API 754 definition of a Process Safety Event — it is not related to the management of process hazards.",
      color: "text-muted-foreground", border: "border-border", bg: "bg-muted/10",
      icon: <CheckCircle className="w-5 h-5 text-muted-foreground" />,
      reportingTimeline: "No mandatory API 754 reporting",
      regulatoryRef: "API 754 §3.5 — Process Safety Event definition",
      recommendedActions: ["Record as occupational safety event if applicable", "Review classification with PSM team"],
    };
  }

  // ── Planned / permitted release ─────────────────────────────────────────
  if (inp.plannedRelease) {
    return {
      tier: 4, label: "Tier 4 — Planned / Permitted",
      description: "Planned or emergency permitted releases (e.g. authorised blowdown, PSV lift under test) do not count as Tier 1–3 events under API 754 but should be recorded for trend tracking.",
      color: "text-muted-foreground", border: "border-border", bg: "bg-muted/5",
      icon: <Info className="w-5 h-5 text-muted-foreground" />,
      reportingTimeline: "Record internally; no mandatory external reporting",
      regulatoryRef: "API 754 §3.18 — Planned releases excluded",
      recommendedActions: ["Confirm release was within planned parameters", "Log in PSM records for annual metrics"],
    };
  }

  // ── Fatality ─────────────────────────────────────────────────────────────
  if (inp.outcomeType === "injury" && inp.injurySeverity === "fatality") {
    return {
      tier: 1, label: "Tier 1 — Process Safety Event",
      description: "Any process-related fatality is a Tier 1 PSE. This is the most severe category and requires immediate reporting to site management, regulatory bodies, and corporate leadership.",
      color: "text-red-400", border: "border-red-500/60", bg: "bg-red-500/10",
      icon: <AlertTriangle className="w-5 h-5 text-red-400" />,
      reportingTimeline: "Immediate notification to site management and regulatory authority (typically within 1–8 hours depending on jurisdiction). OSHA 300 Log entry within 24 hrs.",
      regulatoryRef: "API 754 Table 1 Row 1 · OSHA 1910.119(e) · UK RIDDOR Regulation 6",
      recommendedActions: [
        "Preserve scene — do not disturb until regulatory inspection complete",
        "Initiate Tier 1 RCA (root cause analysis) within 48 hours",
        "Notify regulatory authority per jurisdictional requirement",
        "Activate corporate crisis management protocol",
        "Engage legal and HSE leadership immediately",
      ],
    };
  }

  // ── Fire or explosion ────────────────────────────────────────────────────
  if (inp.outcomeType === "fire_explosion") {
    return {
      tier: 1, label: "Tier 1 — Process Safety Event",
      description: "Any unplanned ignition event (fire or explosion) of a process stream above threshold quantities is classified Tier 1 under API 754.",
      color: "text-red-400", border: "border-red-500/60", bg: "bg-red-500/10",
      icon: <AlertTriangle className="w-5 h-5 text-red-400" />,
      reportingTimeline: "Immediate notification. Formal report within 24 hours to site management. Regulatory report within timeframes required by jurisdiction.",
      regulatoryRef: "API 754 Table 1 Row 3 · OSHA PSM 29 CFR 1910.119 · EPA RMP 40 CFR 68",
      recommendedActions: [
        "Isolate affected process units and confirm safe state",
        "Conduct Tier 1 incident investigation — maximum 30-day timeline",
        "Quantify hydrocarbon inventory released for regulatory reporting",
        "Review management of change records for the affected system",
        "Conduct process hazard re-analysis (PHA revalidation) if required",
      ],
    };
  }

  // ── Release scenarios ────────────────────────────────────────────────────
  if (inp.outcomeType === "release") {
    // Flammable
    if (inp.fluidClass === "flammable") {
      if (mass >= FLAMMABLE_TIER1_KG) return makeTier(1, "flammable", mass, inp.ignited);
      if (mass >= FLAMMABLE_TIER2_KG) return makeTier(2, "flammable", mass, inp.ignited);
      if (mass > 0) return makeTier(3, "flammable", mass, inp.ignited);
    }
    // Toxic
    if (inp.fluidClass === "toxic") {
      if (mass >= TOXIC_TIER1_KG) return makeTier(1, "toxic", mass, inp.ignited);
      if (mass >= TOXIC_TIER2_KG) return makeTier(2, "toxic", mass, inp.ignited);
      if (mass > 0) return makeTier(3, "toxic", mass, inp.ignited);
    }
    // Highly toxic
    if (inp.fluidClass === "highly_toxic") {
      if (mass >= HIGHLY_TOXIC_TIER1_KG) return makeTier(1, "highly_toxic", mass, inp.ignited);
      if (mass >= HIGHLY_TOXIC_TIER2_KG) return makeTier(2, "highly_toxic", mass, inp.ignited);
      if (mass > 0) return makeTier(3, "highly_toxic", mass, inp.ignited);
    }
    // Other fluid or sub-threshold
    return makeTier(4, inp.fluidClass, mass, inp.ignited);
  }

  // ── Near miss ────────────────────────────────────────────────────────────
  return {
    tier: 4, label: "Tier 4 — Near Miss / Demand on Safety System",
    description: "A demand on a safety system (HIPPS trip, PSV lift, SIS activation, or near-miss event with potential for Tier 1–3 outcome) is classified Tier 4. While no external reporting is typically required, Tier 4 events are leading indicators and must be investigated to prevent escalation.",
    color: "text-muted-foreground", border: "border-border/60", bg: "bg-muted/5",
    icon: <Info className="w-5 h-5 text-muted-foreground" />,
    reportingTimeline: "Record within 24 hours. Trend review at minimum monthly.",
    regulatoryRef: "API 754 §3.22 — Tier 4 demand / near miss",
    recommendedActions: [
      "Conduct Tier 4 investigation — identify root cause and contributing factors",
      "Review whether adequate Tier 3 / 2 barriers are in place",
      "Track in leading indicator KPI dashboard",
      "Share learnings across facility and business unit",
    ],
  };
}

function makeTier(tier: 1 | 2 | 3 | 4, fluidType: string, massKg: number, ignited: boolean): TierResult {
  const tierConfig: Record<1 | 2 | 3 | 4, { label: string; color: string; border: string; bg: string; icon: React.ReactNode; timelineBase: string }> = {
    1: { label: "Tier 1 — Process Safety Event", color: "text-red-400", border: "border-red-500/60", bg: "bg-red-500/10", icon: <AlertTriangle className="w-5 h-5 text-red-400" />, timelineBase: "Immediate notification. Formal incident report within 24 hours. RCA within 30 days." },
    2: { label: "Tier 2 — Process Safety Event", color: "text-orange-400", border: "border-orange-500/60", bg: "bg-orange-500/10", icon: <AlertTriangle className="w-5 h-5 text-orange-400" />, timelineBase: "Record within 24 hours. Full investigation report within 30 days." },
    3: { label: "Tier 3 — Process Safety Incident", color: "text-amber-400", border: "border-amber-500/60", bg: "bg-amber-500/10", icon: <FileWarning className="w-5 h-5 text-amber-400" />, timelineBase: "Record within 24 hours. Investigate within 7 days." },
    4: { label: "Tier 4 — Near Miss / Demand", color: "text-muted-foreground", border: "border-border/60", bg: "bg-muted/5", icon: <Info className="w-5 h-5 text-muted-foreground" />, timelineBase: "Record within 24 hours. Monthly trend review." },
  };
  const c = tierConfig[tier];
  const fluidDesc = fluidType === "flammable" ? "flammable" : fluidType === "toxic" ? "toxic (TLV ≤10 ppm)" : fluidType === "highly_toxic" ? "highly toxic (TLV <1 ppm)" : fluidType;
  const actions: Record<1 | 2 | 3 | 4, string[]> = {
    1: [
      "Isolate source and confirm safe state before re-entry",
      "Initiate Tier 1 RCA with cross-functional team within 48 hours",
      "Notify regulatory authority per jurisdictional requirements",
      "Quantify total release mass for environmental and regulatory reporting",
      `${ignited ? "Assess fire damage extent — conduct structural integrity survey" : "Assess ignition sources — confirm no delayed ignition risk"}`,
      "Conduct PHA revalidation for affected system within 6 months",
    ],
    2: [
      "Secure and document the scene within 4 hours",
      "Conduct formal incident investigation — assign dedicated team",
      "Review and update P&IDs and operating procedures if discrepancies found",
      "Report to corporate PSM team within 24 hours",
      "Check integrity of adjacent equipment in the same risk zone",
    ],
    3: [
      "Record full incident details including timestamp, fluid, and equipment ID",
      "Perform simplified RCA (5-Why or fishbone) within 7 days",
      "Update risk register if this scenario was not previously identified",
      "Share as learning point at shift handover and next safety meeting",
    ],
    4: [
      "Log in near-miss / leading indicator register immediately",
      "Assess whether this demand was anticipated in HAZOP / bow-tie",
      "Verify barrier integrity — confirm safety system demand was genuine and responded correctly",
      "Include in monthly leading indicator KPI dashboard",
    ],
  };

  return {
    tier, ...c,
    description: `A ${massKg.toLocaleString()} kg unplanned release of ${fluidDesc} fluid${ignited ? " that ignited" : ""} meets the API 754 ${c.label.split("—")[0].trim()} criteria.`,
    reportingTimeline: c.timelineBase,
    regulatoryRef: `API 754 Table ${tier <= 2 ? "1" : "2"} · ${tier === 1 ? "OSHA PSM 29 CFR 1910.119 · EPA RMP 40 CFR 68" : tier === 2 ? "OSHA 300 Log" : "Internal PSM records"}`,
    recommendedActions: actions[tier],
  };
}

const empty = (): ClassifierInput => ({
  outcomeType: "release", fluidClass: "flammable",
  releaseKg: "", injurySeverity: "lost_time",
  processRelated: true, ignited: false, plannedRelease: false,
});

export default function Api754Classifier() {
  const [inp, setInp] = useState<ClassifierInput>(empty());
  const [showInfo, setShowInfo] = useState(false);

  const result = useMemo(() => classify(inp), [inp]);

  const f = <K extends keyof ClassifierInput>(k: K, v: ClassifierInput[K]) =>
    setInp(i => ({ ...i, [k]: v }));

  return (
    <>
      <SiteMeta
        title="API 754 Process Safety Incident Classifier | Kojie.works"
        description="Classify oil and gas process safety events into API 754 Tier 1, 2, 3, or 4. Fire, explosion, toxic release, fatality, near miss. Reporting timelines and recommended actions."
        canonical={canonical}
      />

      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6 print:p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center">
              <FileWarning className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">API 754 Incident Classifier</h1>
              <p className="text-xs text-muted-foreground">Process Safety Event tier classification · Tier 1–4 thresholds · Reporting timelines</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowInfo(i => !i)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors">
              <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "About API 754"}
            </button>
            <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors">
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        </div>

        {showInfo && (
          <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs text-muted-foreground leading-relaxed print:hidden">
            <strong className="text-blue-400">API 754 (Process Safety Performance Indicators)</strong> is the petroleum industry standard for classifying and tracking process safety events (PSEs). It defines four tiers based on the consequence of an unplanned release or hazardous event:
            <ul className="mt-2 space-y-1 list-none pl-0">
              <li><strong className="text-red-400">Tier 1</strong> — Most severe: fatality, fire/explosion, or large hazardous release. Lagging indicator.</li>
              <li><strong className="text-orange-400">Tier 2</strong> — Significant unplanned release above lower thresholds. Lagging indicator.</li>
              <li><strong className="text-amber-400">Tier 3</strong> — Subcategory below Tier 2 thresholds; site-specific significance. Mixed indicator.</li>
              <li><strong className="text-muted-foreground">Tier 4</strong> — Leading indicators: near misses, demands on safety systems, challenges to critical safety barriers.</li>
            </ul>
            <p className="mt-2">This classifier follows the threshold tables in API 754 (3rd Ed., 2021). Always verify jurisdiction-specific regulatory requirements — OSHA PSM, EPA RMP, UK COMAH, and ADNOC OSHMS may impose additional or different reporting obligations.</p>
          </div>
        )}

        {/* Input panel */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Incident Description</p>

          {/* Outcome type */}
          <div>
            <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Outcome Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                { v: "release",        l: "Unplanned Release" },
                { v: "fire_explosion", l: "Fire / Explosion" },
                { v: "injury",         l: "Injury / Fatality" },
                { v: "near_miss",      l: "Near Miss / Demand" },
              ] as { v: OutcomeType; l: string }[]).map(o => (
                <button key={o.v} onClick={() => f("outcomeType", o.v)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${inp.outcomeType === o.v ? "border-orange-500/60 bg-orange-500/10 text-orange-400" : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/10"}`}>
                  {o.l}
                </button>
              ))}
            </div>
          </div>

          {/* Process-related toggle */}
          <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background/40">
            <div>
              <p className="text-sm text-foreground">Process-related event?</p>
              <p className="text-[13px] text-muted-foreground">Caused by or related to the management of process hazards (per API 754 §3.5)</p>
            </div>
            <button onClick={() => f("processRelated", !inp.processRelated)}
              className={`relative w-10 h-6 rounded-full transition-colors ${inp.processRelated ? "bg-orange-500" : "bg-muted"}`}>
              <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${inp.processRelated ? "translate-x-4" : ""}`} />
            </button>
          </div>

          {inp.processRelated && (
            <>
              {/* Planned release toggle */}
              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background/40">
                <div>
                  <p className="text-sm text-foreground">Planned / permitted release?</p>
                  <p className="text-[13px] text-muted-foreground">Authorised blowdown, PSV lift under test conditions, permitted purge</p>
                </div>
                <button onClick={() => f("plannedRelease", !inp.plannedRelease)}
                  className={`relative w-10 h-6 rounded-full transition-colors ${inp.plannedRelease ? "bg-orange-500" : "bg-muted"}`}>
                  <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${inp.plannedRelease ? "translate-x-4" : ""}`} />
                </button>
              </div>

              {!inp.plannedRelease && inp.outcomeType === "release" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Fluid class */}
                  <div>
                    <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Fluid Hazard Class</label>
                    {([
                      { v: "flammable",     l: "Flammable", sub: "Tier 1 ≥500 kg · Tier 2 ≥50 kg" },
                      { v: "toxic",         l: "Toxic (TLV ≤10 ppm)", sub: "Tier 1 ≥50 kg · Tier 2 ≥5 kg" },
                      { v: "highly_toxic",  l: "Highly Toxic (TLV <1 ppm)", sub: "Tier 1 ≥5 kg · Tier 2 ≥0.5 kg" },
                      { v: "other",         l: "Other / Non-regulated", sub: "Sub-threshold — Tier 3/4 only" },
                    ] as { v: FluidClass; l: string; sub: string }[]).map(fc => (
                      <button key={fc.v} onClick={() => f("fluidClass", fc.v)}
                        className={`w-full flex items-start gap-2 px-3 py-2 rounded-lg border text-left mb-1.5 transition-colors ${inp.fluidClass === fc.v ? "border-orange-500/50 bg-orange-500/5" : "border-border hover:bg-muted/5"}`}>
                        <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${inp.fluidClass === fc.v ? "bg-orange-400" : "bg-muted"}`} />
                        <div>
                          <p className={`text-xs font-medium ${inp.fluidClass === fc.v ? "text-orange-400" : "text-foreground"}`}>{fc.l}</p>
                          <p className="text-[13px] text-muted-foreground">{fc.sub}</p>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Mass + ignition */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Total Release Mass (kg)</label>
                      <input type="number" min="0" step="0.1"
                        value={inp.releaseKg}
                        onChange={e => f("releaseKg", e.target.value)}
                        placeholder="e.g. 250"
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/40" />
                      <p className="text-[13px] text-muted-foreground mt-1">Include all material released to atmosphere outside secondary containment.</p>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background/40">
                      <div>
                        <p className="text-sm text-foreground">Did release ignite?</p>
                        <p className="text-[13px] text-muted-foreground">Immediate or delayed ignition resulting in fire/flash fire/explosion</p>
                      </div>
                      <button onClick={() => f("ignited", !inp.ignited)}
                        className={`relative w-10 h-6 rounded-full transition-colors ${inp.ignited ? "bg-red-500" : "bg-muted"}`}>
                        <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${inp.ignited ? "translate-x-4" : ""}`} />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!inp.plannedRelease && inp.outcomeType === "injury" && (
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Injury Severity</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([
                      { v: "fatality",   l: "Fatality" },
                      { v: "lost_time",  l: "Lost Time Injury (LTI)" },
                      { v: "recordable", l: "Recordable Injury" },
                      { v: "first_aid",  l: "First Aid Only" },
                    ]).map(s => (
                      <button key={s.v} onClick={() => f("injurySeverity", s.v)}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${inp.injurySeverity === s.v ? "border-orange-500/60 bg-orange-500/10 text-orange-400" : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/10"}`}>
                        {s.l}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Result */}
        <div className={`rounded-xl border-2 p-6 space-y-5 ${result.border} ${result.bg}`}>
          <div className="flex items-center gap-3">
            {result.icon}
            <div>
              <h2 className={`text-lg font-bold ${result.color}`}>{result.label}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">{result.description}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg border border-border bg-background/40 space-y-1">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Reporting Timeline</p>
              <p className="text-sm text-foreground leading-relaxed">{result.reportingTimeline}</p>
            </div>
            <div className="p-4 rounded-lg border border-border bg-background/40 space-y-1">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Regulatory Reference</p>
              <p className="text-sm text-foreground leading-relaxed">{result.regulatoryRef}</p>
            </div>
          </div>

          <div>
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Recommended Actions</p>
            <ul className="space-y-1.5">
              {result.recommendedActions.map((a, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className={`w-4 h-4 rounded-full border flex items-center justify-center text-[13px] font-bold flex-shrink-0 mt-0.5 ${result.border} ${result.color}`}>{i + 1}</span>
                  <span className="text-xs text-foreground/80 leading-relaxed">{a}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Quick reference table */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="p-4 border-b border-border">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">API 754 Release Threshold Quick Reference</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/10">
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Fluid Class</th>
                  <th className="text-center px-4 py-2.5 text-red-400 font-medium">Tier 1 Threshold</th>
                  <th className="text-center px-4 py-2.5 text-orange-400 font-medium">Tier 2 Threshold</th>
                  <th className="text-center px-4 py-2.5 text-amber-400 font-medium">Tier 3</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: "Flammable liquids & gases",       t1: "≥ 500 kg",  t2: "≥ 50 kg",   t3: "< 50 kg, > 0" },
                  { label: "Toxic — TLV ≤ 10 ppm (e.g. H₂S)", t1: "≥ 50 kg",   t2: "≥ 5 kg",    t3: "< 5 kg, > 0" },
                  { label: "Highly toxic — TLV < 1 ppm",       t1: "≥ 5 kg",    t2: "≥ 0.5 kg",  t3: "< 0.5 kg, > 0" },
                  { label: "Fatality (process-related)",       t1: "Any",       t2: "—",          t3: "—" },
                  { label: "Fire / explosion (process-related)",t1: "Any",       t2: "—",          t3: "—" },
                ].map(r => (
                  <tr key={r.label} className="border-b border-border/30 hover:bg-muted/5">
                    <td className="px-4 py-2.5 text-foreground/80">{r.label}</td>
                    <td className="px-4 py-2.5 text-center font-mono text-red-400">{r.t1}</td>
                    <td className="px-4 py-2.5 text-center font-mono text-orange-400">{r.t2}</td>
                    <td className="px-4 py-2.5 text-center font-mono text-amber-400">{r.t3}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-3 border-t border-border/30 bg-muted/5">
            <p className="text-[13px] text-muted-foreground">Source: API RP 754 (3rd Ed., 2021). Thresholds apply to unplanned, uncontrolled releases to atmosphere outside secondary containment. Always verify jurisdiction-specific requirements — OSHA, EPA RMP, UK COMAH, ADNOC OSHMS may impose additional obligations.</p>
          </div>
        </div>
      </div>
    </>
  );
}
