import { useState } from "react";
import { Zap, ShieldCheck, RotateCcw, Check, X } from "lucide-react";

export interface UtilityScenario {
  id: string; title: string; asset: string; event: string; proposal: string;
  inputs: { label: string; value: string; source: string }[];
  steps: string[]; nerc: string;
}

export const UTILITY_SCENARIOS: UtilityScenario[] = [
  { id: "substation", title: "Substation transformer warning", asset: "Synthetic: Ridgeview 161/69 kV Substation, T2",
    event: "Top-oil temperature trending above synthetic alarm band with rising dissolved-gas indicator.",
    proposal: "Recommend reducing T2 loading to 62 MW and scheduling inspection.",
    inputs: [{ label: "Top-oil temp", value: "93.4 °C", source: "SYN-RV-T2-OIL" }, { label: "Loading", value: "78.2 MW", source: "SYN-RV-T2-MW" }, { label: "HV bus", value: "161.6 kV", source: "SYN-RV-HV-KV" }, { label: "Ambient", value: "31 °C", source: "SYN-RV-AMB" }],
    steps: ["Synthetic event raised", "Evidence assembled", "Human decision", "Local record"],
    nerc: "Applicability review: asset category and access-control evidence (e.g. CIP-005/007 areas) for an entity's own review." },
  { id: "plant", title: "Generation plant maintenance", asset: "Synthetic: Calder Fork Unit 3 (combined cycle)",
    event: "Vibration on turbine bearing 2 near synthetic advisory limit during planned outage window.",
    proposal: "Recommend moving bearing inspection into the next outage; hold unit at 210 MW.",
    inputs: [{ label: "Output", value: "210 MW", source: "SYN-CF3-MW" }, { label: "Bearing vib.", value: "6.8 mm/s", source: "SYN-CF3-VIB2" }, { label: "Exhaust temp", value: "587 °C", source: "SYN-CF3-EXH" }, { label: "Gen. terminal", value: "18.1 kV", source: "SYN-CF3-KV" }],
    steps: ["Synthetic event raised", "Evidence assembled", "Human decision", "Local record"],
    nerc: "Applicability review: change-management and maintenance evidence for the entity to assess; not a compliance determination." },
  { id: "outage", title: "Distribution outage restoration review", asset: "Synthetic: Feeder 12-04, Maple Hollow",
    event: "Breaker lockout on feeder; 1,840 synthetic customers out. Tie switch could restore 1,210 via Feeder 12-07.",
    proposal: "Recommend closing tie switch TS-7 after crew confirms fault isolation.",
    inputs: [{ label: "Feeder voltage", value: "0.0 kV (locked out)", source: "SYN-F1204-KV" }, { label: "Tie feeder load", value: "6.4 MW of 9.0 MW cap", source: "SYN-F1207-MW" }, { label: "Nominal", value: "12.47 kV", source: "SYN-NOM" }, { label: "Crew ETA", value: "35 min", source: "SYN-CREW" }],
    steps: ["Synthetic event raised", "Evidence assembled", "Human decision", "Local record"],
    nerc: "Applicability review: operating-procedure and incident evidence for the entity to assess." },
];

type Decision = "approved" | "denied" | null;

export default function UtilityPowerDemo() {
  const [sel, setSel] = useState(UTILITY_SCENARIOS[0].id);
  const [examined, setExamined] = useState(false);
  const [decision, setDecision] = useState<{ d: Decision; at: string; seq: number } | null>(null);
  const [count, setCount] = useState(0);
  const sc = UTILITY_SCENARIOS.find(s => s.id === sel)!;

  const reset = (id = sel) => { setSel(id); setExamined(false); setDecision(null); };
  const decide = (d: Decision) => { setCount(c => c + 1); setDecision({ d, at: new Date().toLocaleTimeString(), seq: count + 1 }); };
  const stage = decision ? 3 : examined ? 2 : 1;

  return (
    <div className="min-h-screen">
      <section className="py-10 border-b border-border/30">
        <div className="container mx-auto px-6 max-w-7xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 text-xs font-mono font-bold uppercase tracking-widest text-cyan-300">
            <Zap className="w-3 h-3" /> ETEBA · Knoxville, TN · October 27–29, 2026
          </span>
          <h1 className="text-4xl lg:text-5xl font-bold mt-4 mb-3">Governed AI for <span className="text-cyan-400">Electric Utilities &amp; Power</span></h1>
          <p className="text-muted-foreground max-w-2xl">An operator-facing engineering demonstration: an AI recommendation waits for a human decision, and the decision is recorded locally.</p>
          <div data-testid="banner-synthetic" role="note" className="mt-5 p-3 rounded border border-amber-500/40 bg-amber-500/10 text-sm text-amber-200">
            <strong>Synthetic scenarios only.</strong> No live data, no SCADA connection, no commands issued, no external writes. Nothing here is NERC CIP certification, a savings guarantee, or a signed or verified chain.
          </div>
        </div>
      </section>
      <section className="py-8">
        <div className="container mx-auto px-6 max-w-7xl grid lg:grid-cols-[280px_1fr] gap-6">
          <div className="space-y-2" role="tablist" aria-label="Scenarios">
            {UTILITY_SCENARIOS.map(s => (
              <button key={s.id} role="tab" aria-selected={sel === s.id} data-testid={`button-scenario-${s.id}`}
                onClick={() => reset(s.id)}
                className={`w-full text-left p-3 rounded border text-sm ${sel === s.id ? "border-cyan-400 bg-cyan-500/10 text-cyan-200" : "border-border text-muted-foreground hover:border-cyan-500/40"}`}>{s.title}</button>
            ))}
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-6 space-y-5" data-testid="panel-scenario">
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">{sc.asset}</div>
              <h2 className="text-2xl font-bold" data-testid="text-scenario-title">{sc.title}</h2>
            </div>
            <ol className="flex flex-wrap gap-2" aria-label="State flow">
              {sc.steps.map((s, i) => (
                <li key={s} data-testid={`step-${i + 1}`} data-active={i + 1 <= stage}
                  className={`px-2.5 py-1 rounded text-xs font-mono border ${i + 1 <= stage ? "border-cyan-400 text-cyan-300 bg-cyan-500/10" : "border-border text-muted-foreground/60"}`}>{i + 1}. {s}</li>
              ))}
            </ol>
            <p className="text-sm">{sc.event}</p>
            {!examined ? (
              <button data-testid="button-examine" onClick={() => setExamined(true)} className="px-4 py-2 rounded border border-cyan-400 text-cyan-300 text-sm font-mono">Examine event</button>
            ) : (
              <div className="space-y-4" data-testid="panel-evidence">
                <div className="grid sm:grid-cols-2 gap-3">
                  {sc.inputs.map(i => (
                    <div key={i.source} className="p-3 rounded border border-border/60">
                      <div className="text-xs text-muted-foreground">{i.label}</div>
                      <div className="text-lg font-mono text-cyan-300">{i.value}</div>
                      <div className="text-[10px] font-mono text-muted-foreground/60">{i.source} · synthetic</div>
                    </div>
                  ))}
                </div>
                <div className="p-3 rounded border border-violet-500/30 bg-violet-500/5 text-sm"><strong>Proposed action (illustrative):</strong> {sc.proposal}</div>
                <div className="text-xs text-muted-foreground flex gap-2"><ShieldCheck className="w-4 h-4 shrink-0" /> {sc.nerc} This is not certification.</div>
                {!decision && (
                  <div className="flex gap-2">
                    <button data-testid="button-approve" onClick={() => decide("approved")} className="px-4 py-2 rounded bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-sm flex items-center gap-1"><Check className="w-4 h-4" />Approve (demo)</button>
                    <button data-testid="button-deny" onClick={() => decide("denied")} className="px-4 py-2 rounded bg-rose-500/20 border border-rose-400 text-rose-300 text-sm flex items-center gap-1"><X className="w-4 h-4" />Deny (demo)</button>
                  </div>
                )}
              </div>
            )}
            {decision && (
              <div data-testid="panel-receipt" className="p-4 rounded border border-border font-mono text-xs space-y-1">
                <div data-testid="text-outcome" className="text-sm text-cyan-200">
                  {decision.d === "approved" ? "Illustrative outcome: recommendation approved. No command was sent to any system." : "Illustrative outcome: recommendation denied. No change made; asset left as is."}
                </div>
                <div>Local demo record #{decision.seq} · {decision.at} · scenario {sc.id} · decision {decision.d}</div>
                <div className="text-muted-foreground">Stored in this browser session only. Unsigned and unverified; not an audit record.</div>
              </div>
            )}
            <button data-testid="button-reset" onClick={() => reset()} className="px-3 py-1.5 rounded border border-border text-xs font-mono flex items-center gap-1 text-muted-foreground"><RotateCcw className="w-3 h-3" />Reset scenario</button>
          </div>
        </div>
      </section>
    </div>
  );
}
