import { useState } from "react";
import { Server, ShieldCheck, AlertTriangle, ChevronDown, ChevronUp, CheckCircle, XCircle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-tier-classifier`;

// Uptime Institute Tier Standard (2023 edition)
// Tier I: 99.671% / 28.8 hr/yr downtime
// Tier II: 99.741% / 22.0 hr/yr
// Tier III: 99.982% / 1.6 hr/yr — concurrently maintainable
// Tier IV: 99.995% / 0.4 hr/yr — fault tolerant

type Score = "yes" | "partial" | "no";

interface Criterion {
  id: string;
  label: string;
  detail: string;
  tier: 1 | 2 | 3 | 4;   // minimum tier that requires this
}

const CRITERIA: Criterion[] = [
  { id: "ups_battery",    label: "UPS with battery backup",           detail: "Static UPS with battery — covers short-duration utility failures.",                          tier: 1 },
  { id: "generator",      label: "Generator(s) on-site",             detail: "At least one standby generator to support IT load during extended utility outages.",        tier: 1 },
  { id: "n1_ups",         label: "N+1 redundant UPS modules",        detail: "One extra UPS module beyond capacity need. Loss of one module doesn't drop load.",          tier: 2 },
  { id: "n1_cooling",     label: "N+1 redundant cooling units",      detail: "One extra CRAC/CRAH/CHILLER unit. Lose one without impacting cooling.",                      tier: 2 },
  { id: "dual_utility",   label: "Dual utility feeds (2 separate substations)", detail: "Two geographically separate utility feeds. Requires utility coordination.",       tier: 3 },
  { id: "multi_path",     label: "Multiple distribution paths (all systems)", detail: "Power and cooling have multiple paths throughout. Only 1 active at a time OK for Tier III.", tier: 3 },
  { id: "concurrent",     label: "Concurrently maintainable",        detail: "Any component can be maintained/replaced without taking IT load offline.",                  tier: 3 },
  { id: "2n_ups",         label: "2N (fully redundant) UPS",         detail: "Two complete, independent UPS systems each capable of supporting 100% of IT load.",         tier: 4 },
  { id: "2n_cooling",     label: "2N (fully redundant) cooling",     detail: "Two independent, active cooling systems. Lose one entirely — no impact.",                    tier: 4 },
  { id: "fault_tolerant", label: "Fault tolerant (no SPOFs)",        detail: "No single point of failure. Any component failure is automatically handled without outage.", tier: 4 },
  { id: "compartment",    label: "Fault-zone compartmentalization",  detail: "Physical separation prevents faults in one zone from affecting another.",                   tier: 4 },
];

function computeTier(answers: Record<string, Score>): { tier: number; gaps: Criterion[]; nextTierGaps: Criterion[] } {
  let tier = 0;
  const gaps: Criterion[] = [];

  for (let t = 1; t <= 4; t++) {
    const required = CRITERIA.filter(c => c.tier === t);
    const allMet = required.every(c => answers[c.id] === "yes");
    if (allMet) {
      tier = t;
    } else {
      gaps.push(...required.filter(c => answers[c.id] !== "yes"));
      break;
    }
  }

  // Next tier gaps
  const nextTier = tier + 1;
  const nextTierGaps = nextTier <= 4
    ? CRITERIA.filter(c => c.tier === nextTier && answers[c.id] !== "yes")
    : [];

  return { tier, gaps, nextTierGaps };
}

const TIER_DATA = [
  { tier: 1, uptime: "99.671%", downtime: "28.8 hr/yr", color: "text-red-400",     bg: "bg-red-400/10 border-red-400/30",     label: "Basic Site Infrastructure" },
  { tier: 2, uptime: "99.741%", downtime: "22.0 hr/yr", color: "text-orange-400",  bg: "bg-orange-400/10 border-orange-400/30",label: "Redundant Capacity Components" },
  { tier: 3, uptime: "99.982%", downtime: "1.6 hr/yr",  color: "text-yellow-400",  bg: "bg-yellow-400/10 border-yellow-400/30",label: "Concurrently Maintainable" },
  { tier: 4, uptime: "99.995%", downtime: "0.4 hr/yr",  color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/30",label: "Fault Tolerant" },
];

export default function DataCenterTierClassifier() {
  const [answers, setAnswers] = useState<Record<string, Score>>({});
  const [showRef, setShowRef] = useState(false);
  const allAnswered = CRITERIA.every(c => answers[c.id]);

  const { tier, gaps, nextTierGaps } = allAnswered ? computeTier(answers) : { tier: 0, gaps: [], nextTierGaps: [] };
  const tierData = tier > 0 ? TIER_DATA[tier - 1] : null;

  function setAnswer(id: string, v: Score) {
    setAnswers(prev => ({ ...prev, [id]: v }));
  }

  return (
    <>
      <SiteMeta
        title="Data Center Tier Classifier — Uptime Institute Tier I–IV"
        description="Classify your data center against the Uptime Institute Tier Standard (Tier I–IV). Identifies gaps in redundancy, maintainability, and fault tolerance."
        canonical={canonical}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>DATA CENTER</span><span className="opacity-40">/</span><span>SECURITY &amp; REDUNDANCY</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Server className="text-blue-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">Data Center Tier Classifier</h1>
            <p className="text-muted-foreground mt-1">
              Uptime Institute Tier Standard (2023) — Tier I through IV. Answer 11 infrastructure questions to classify your facility and identify gaps to the next tier.
            </p>
          </div>
        </div>

        {/* Tier overview strip */}
        <div className="grid grid-cols-4 gap-2 mb-6">
          {TIER_DATA.map(t => (
            <div key={t.tier} className={`rounded-lg border p-3 text-center ${
              tier === t.tier ? `${t.bg} border-2` : "border-border bg-card"
            }`}>
              <p className={`text-lg font-bold ${tier === t.tier ? t.color : "text-muted-foreground"}`}>Tier {t.tier}</p>
              <p className="text-xs text-muted-foreground">{t.uptime}</p>
              <p className="text-xs text-muted-foreground">{t.downtime}</p>
            </div>
          ))}
        </div>

        {/* Questions by tier */}
        {[1, 2, 3, 4].map(t => (
          <div key={t} className="rounded-xl border border-border bg-card p-6 mb-4">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-3">
              TIER {t} REQUIREMENTS — {TIER_DATA[t-1].label.toUpperCase()}
            </h2>
            <div className="space-y-4">
              {CRITERIA.filter(c => c.tier === t).map(c => (
                <div key={c.id}>
                  <div className="flex items-start gap-2 mb-2">
                    <span className="text-sm font-medium flex-1">{c.label}</span>
                    {answers[c.id] === "yes"     && <CheckCircle size={16} className="text-emerald-400 shrink-0 mt-0.5" />}
                    {answers[c.id] === "no"      && <XCircle     size={16} className="text-red-400 shrink-0 mt-0.5" />}
                    {answers[c.id] === "partial" && <AlertTriangle size={16} className="text-yellow-400 shrink-0 mt-0.5" />}
                  </div>
                  <p className="text-xs text-muted-foreground mb-2">{c.detail}</p>
                  <div className="flex gap-2">
                    {(["yes","partial","no"] as Score[]).map(v => (
                      <button key={v} onClick={() => setAnswer(c.id, v)}
                        className={`px-3 py-1 rounded text-xs font-medium border transition-colors ${
                          answers[c.id] === v
                            ? v === "yes" ? "bg-emerald-400/20 border-emerald-400 text-emerald-400"
                            : v === "partial" ? "bg-yellow-400/20 border-yellow-400 text-yellow-400"
                            : "bg-red-400/20 border-red-400 text-red-400"
                            : "border-border text-muted-foreground hover:border-muted-foreground"
                        }`}
                      >
                        {v === "yes" ? "Yes" : v === "partial" ? "Partial" : "No"}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* Result */}
        {allAnswered && tierData && (
          <div className={`rounded-xl border-2 ${tierData.bg} p-6 mb-5`}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-xs text-muted-foreground">YOUR FACILITY CLASSIFICATION</p>
                <p className={`text-4xl font-display font-bold ${tierData.color}`}>Tier {tier}</p>
                <p className="text-sm text-muted-foreground">{tierData.label}</p>
              </div>
              <div className="text-right">
                <p className={`text-2xl font-mono font-bold ${tierData.color}`}>{tierData.uptime}</p>
                <p className="text-xs text-muted-foreground">availability target</p>
                <p className="text-xs text-muted-foreground">{tierData.downtime} planned + unplanned</p>
              </div>
            </div>

            {gaps.length > 0 && (
              <div className="mt-3 bg-black/20 rounded-lg p-4">
                <p className="text-xs font-semibold text-red-400 mb-2">GAPS PREVENTING HIGHER CLASSIFICATION:</p>
                <ul className="space-y-1">
                  {gaps.map(g => (
                    <li key={g.id} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <XCircle size={12} className="text-red-400 shrink-0 mt-0.5" />
                      <span><strong className="text-foreground">{g.label}</strong> — {g.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tier < 4 && nextTierGaps.length > 0 && (
              <div className="mt-3 bg-black/20 rounded-lg p-4">
                <p className="text-xs font-semibold text-yellow-400 mb-2">TO REACH TIER {tier + 1} ({TIER_DATA[tier].uptime} uptime):</p>
                <ul className="space-y-1">
                  {nextTierGaps.map(g => (
                    <li key={g.id} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <AlertTriangle size={12} className="text-yellow-400 shrink-0 mt-0.5" />
                      <span><strong className="text-foreground">{g.label}</strong> — {g.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tier === 4 && (
              <div className="mt-3 flex items-center gap-2 text-emerald-400 text-sm">
                <ShieldCheck size={16} />
                <span>Maximum Tier IV classification achieved — fault tolerant, no single points of failure.</span>
              </div>
            )}
          </div>
        )}

        {allAnswered && tier === 0 && (
          <div className="rounded-xl border border-red-400/30 bg-red-400/10 p-5 mb-5">
            <p className="text-sm text-red-400 font-medium">Below Tier I — fundamental infrastructure requirements are not met.</p>
            <p className="text-xs text-muted-foreground mt-1">Basic UPS and generator backup are the minimum requirements for Tier I classification.</p>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2 mt-4">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          Uptime Institute Tier Standard reference
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2">
            <p><strong className="text-foreground">Tier I — 99.671%:</strong> Single non-redundant path for power and cooling. N capacity. Basic site — susceptible to planned and unplanned outages. Estimated 28.8 hr/yr downtime.</p>
            <p><strong className="text-foreground">Tier II — 99.741%:</strong> Redundant capacity components (N+1) but still a single non-redundant distribution path. 22.0 hr/yr downtime.</p>
            <p><strong className="text-foreground">Tier III — 99.982%:</strong> Multiple distribution paths; only one active. Concurrently maintainable — maintenance without IT shutdown. Requires dual utility feeds. 1.6 hr/yr downtime.</p>
            <p><strong className="text-foreground">Tier IV — 99.995%:</strong> All systems are fault tolerant with multiple active distribution paths (2N power, 2N cooling). No single component failure causes an outage. 0.4 hr/yr downtime.</p>
            <p className="text-yellow-400/80">Note: This classifier assesses infrastructure criteria. Official Uptime Institute Tier Certification requires a formal site audit and documentation review.</p>
          </div>
        )}
      </div>
    </>
  );
}
