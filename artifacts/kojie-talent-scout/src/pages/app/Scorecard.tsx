import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { STYLES, STYLE_LIST, loadStyle, saveStyle, weightedA, type StyleId } from "@/lib/recruiterStyles";
import { Gauge, Layers, ThumbsUp, GitBranch, Mail, BookOpen, Sparkles, Activity, User } from "lucide-react";

type PipelineRow = { id: string; stage?: string; createdAt?: string; updatedAt?: string };
type Contact = { id: string; email?: string; emailConfidence?: number; createdAt?: string };
type Sequence = { id: string; name?: string; roleTitle?: string };
type Run = { id: string; sequenceId?: string; createdAt?: string; candidatesFound?: number; draftsCreated?: number };

const HIRE_STAGES = ["hired", "offer", "offer-out", "interview", "interview-scheduled", "onsite"];
const APOLLO_CREDIT_COST_PER_REVEAL = 1;
const MINUTES_PER_PIPELINE_CHANGE = 2;
const MINUTES_PER_MANUAL_SEARCH = 3;

function n(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export default function Scorecard() {
  const [pipeline, setPipeline] = useState<PipelineRow[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [sequences, setSequences] = useState<Sequence[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [styleId, setStyleId] = useState<StyleId>(() => loadStyle());
  const style = STYLES[styleId];

  function pickStyle(id: StyleId) {
    setStyleId(id);
    saveStyle(id);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [pipeRes, contactsRes, seqRes] = await Promise.all([
        fetch(`${API_BASE}/api/recruiting/pipeline`, { headers: apiHeaders() }).then((r) => r.json()).catch(() => []),
        fetch(`${API_BASE}/api/recruiting/contacts`, { headers: apiHeaders() }).then((r) => r.json()).catch(() => []),
        fetch(`${API_BASE}/api/recruiter/sequences`, { headers: apiHeaders() }).then((r) => r.json()).catch(() => []),
      ]);
      if (cancelled) return;
      const seqList: Sequence[] = Array.isArray(seqRes) ? seqRes : [];
      setPipeline(Array.isArray(pipeRes) ? pipeRes : []);
      setContacts(Array.isArray(contactsRes) ? contactsRes : []);
      setSequences(seqList);

      const runsByScout = await Promise.all(
        seqList.slice(0, 25).map((s) =>
          fetch(`${API_BASE}/api/recruiter/sequences/${s.id}/runs`, { headers: apiHeaders() })
            .then((r) => r.json())
            .then((rows: Run[]) => (Array.isArray(rows) ? rows : []).map((r) => ({ ...r, sequenceId: s.id })))
            .catch(() => [] as Run[])
        )
      );
      if (cancelled) return;
      setRuns(runsByScout.flat());
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const accomplishments = useMemo(() => {
    const verifiedContacts = contacts.filter((c) => c.email && n(c.emailConfidence) >= 70).length;
    const totalContacts = contacts.length;
    const stagedCandidates = pipeline.length;
    const advancedCandidates = pipeline.filter((p) => HIRE_STAGES.includes((p.stage || "").toLowerCase())).length;
    const scoutsDefined = sequences.length;
    const totalRuns = runs.length;
    const draftsProduced = runs.reduce((acc, r) => acc + n(r.draftsCreated), 0);
    return { verifiedContacts, totalContacts, stagedCandidates, advancedCandidates, scoutsDefined, totalRuns, draftsProduced };
  }, [contacts, pipeline, sequences, runs]);

  const behavior = useMemo(() => {
    const apolloCredits = runs.reduce((acc, r) => acc + n(r.candidatesFound) * APOLLO_CREDIT_COST_PER_REVEAL, 0);
    const manualSearchMinutes = Math.max(0, contacts.length - runs.reduce((acc, r) => acc + n(r.candidatesFound), 0)) * MINUTES_PER_MANUAL_SEARCH;
    const pipelineMinutes = pipeline.length * MINUTES_PER_PIPELINE_CHANGE;
    const totalMinutes = manualSearchMinutes + pipelineMinutes;
    const totalCost = apolloCredits + totalMinutes;
    return { apolloCredits, manualSearchMinutes, pipelineMinutes, totalMinutes, totalCost };
  }, [contacts.length, pipeline.length, runs]);

  const A = useMemo(() => weightedA(accomplishments, style), [accomplishments, style]);

  const W = useMemo(() => {
    if (behavior.totalCost <= 0) return null;
    return A / behavior.totalCost;
  }, [A, behavior.totalCost]);

  const headlineValue = useMemo(() => style.headline.compute(accomplishments, behavior), [style, accomplishments, behavior]);

  // Global verification rate, used to discount per-Scout "found" into an
  // estimated verified count. Per-Scout endpoint doesn't expose email
  // confidence, so without this discount a noisy high-volume Scout would
  // beat a careful low-volume Scout on W — exactly the wrong incentive.
  const verifyRate = useMemo(() => {
    if (accomplishments.totalContacts <= 0) return 1;
    return accomplishments.verifiedContacts / accomplishments.totalContacts;
  }, [accomplishments.totalContacts, accomplishments.verifiedContacts]);

  const perScout = useMemo(() => {
    return sequences
      .map((s) => {
        const myRuns = runs.filter((r) => r.sequenceId === s.id);
        const found = myRuns.reduce((acc, r) => acc + n(r.candidatesFound), 0);
        const drafts = myRuns.reduce((acc, r) => acc + n(r.draftsCreated), 0);
        // Re-weight per active style so the PIP exemplar shifts when the recruiter
        // switches motives. `found` is discounted by the global verification rate
        // before being weighted as a verified contact.
        const estimatedVerified = found * verifyRate;
        const aScout = estimatedVerified * style.weights.verifiedContact + drafts * style.weights.draftProduced;
        const bScout = found * APOLLO_CREDIT_COST_PER_REVEAL + myRuns.length * 2;
        const wScout = bScout > 0 ? aScout / bScout : 0;
        return { id: s.id, name: s.name || s.roleTitle || s.id, runs: myRuns.length, found, drafts, a: aScout, b: bScout, w: wScout };
      })
      .sort((a, b) => b.w - a.w);
  }, [sequences, runs, style, verifyRate]);

  const exemplar = perScout[0];
  const exemplarW = exemplar?.w || 0;

  // Gilbert's PIP headline = exemplary / typical. We use median W as "typical"
  // so a single outlier doesn't deflate the ratio.
  const pipRatio = useMemo(() => {
    const active = perScout.filter((s) => s.w > 0);
    if (active.length < 2 || exemplarW <= 0) return null;
    const sorted = [...active].map((s) => s.w).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    if (median <= 0) return null;
    return { ratio: exemplarW / median, median, sampleSize: active.length };
  }, [perScout, exemplarW]);

  // Per-Scout stakes: cost the recruiter would reclaim if this Scout produced
  // its current A at exemplar W. Stakes = currentB − A/exemplarW. Units are
  // credit-minutes (Apollo credits + estimated recruiter minutes, 1:1 weighted).
  const totalStakes = useMemo(() => {
    if (exemplarW <= 0) return 0;
    return perScout
      .filter((s) => s.id !== exemplar?.id && s.a > 0)
      .reduce((acc, s) => acc + Math.max(0, s.b - s.a / exemplarW), 0);
  }, [perScout, exemplar, exemplarW]);

  function scoutStakes(a: number, b: number, isExemplar: boolean): number | null {
    if (isExemplar || exemplarW <= 0 || a <= 0) return null;
    return Math.max(0, b - a / exemplarW);
  }

  const bemCells: { cell: string; column: string; question: string; status: "live" | "partial" | "planned" }[] = [
    { cell: "Data", column: "Environment · Information", question: "Live A/B ratio with deltas the recruiter can see", status: "live" },
    { cell: "Instruments", column: "Environment · Tools", question: "Lead Finder, Pipeline, Scout briefs, Job aggregator", status: "live" },
    { cell: "Incentives", column: "Environment · Motivation", question: "$ saved, time reclaimed, exemplary-scout badge", status: "partial" },
    { cell: "Knowledge", column: "Person · Information", question: "BEM rubric per Scout, audit replay, llms.txt", status: "partial" },
    { cell: "Capacity", column: "Person · Tools", question: "Bulk reveal, keyboard shortcuts, paste-and-go", status: "partial" },
    { cell: "Motives", column: "Person · Motivation", question: "Visible win/loss, weights ledger, board posts", status: "live" },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        <header className="flex items-end justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
              Gilbert · Worthy Performance · W = A / B
            </div>
            <h1 className="text-3xl font-display font-bold">Scorecard</h1>
            <p className="text-sm text-muted-foreground max-w-2xl mt-2">
              Accomplishments left behind after the behavior stops, divided by what it cost to produce them. We engineer
              for the ratio, not for activity.
            </p>
          </div>
          {loading && <Badge variant="outline" className="font-mono">loading…</Badge>}
        </header>

        <Card className="p-4 bg-card border-border">
          <div className="flex items-center gap-2 mb-3">
            <User className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
              Your recruiting style · weights the ledger to your motives
            </span>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Recruiting style">
            {STYLE_LIST.map((s) => {
              const active = s.id === styleId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => pickStyle(s.id)}
                  aria-pressed={active}
                  aria-label={`Recruiting style: ${s.label} — ${s.tagline}`}
                  className={`text-left rounded-md border px-3 py-2 transition-colors flex-1 min-w-[180px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? "border-primary/60 bg-primary/10 text-foreground"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/30 hover:text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="font-display font-semibold text-sm">{s.label}</div>
                    {active && <span className="text-[10px] font-mono uppercase tracking-widest text-primary">active</span>}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 leading-snug">{s.tagline}</div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground/80 mt-3 leading-relaxed">
            <strong className="text-foreground">{style.label}'s motive:</strong> {style.motiveQuote} BEM lever: <span className="font-mono">{style.bemLever}</span>.
          </p>
        </Card>

        <Card className="p-6 bg-card border-border">
          <div className="grid md:grid-cols-3 gap-6">
            <div className="md:col-span-1 flex flex-col justify-center">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-1">
                {style.label} headline · {style.headline.label}
              </div>
              <div className="flex items-baseline gap-3">
                <Gauge className="w-7 h-7 text-primary" />
                <div className="text-5xl font-display font-bold text-foreground">
                  {headlineValue === null ? "—" : style.headline.format(headlineValue)}
                </div>
              </div>
              <div className="text-xs text-muted-foreground mt-2 font-mono">{style.headline.unit}</div>
              <div className="text-[11px] text-muted-foreground/70 mt-3 border-t border-border pt-2 font-mono">
                W = {W === null ? "—" : W.toFixed(2)} <span className="opacity-60">A/B always-on</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-3">
                A · Accomplishments produced ({style.label} weights)
              </div>
              <ul className="space-y-2 text-sm">
                <Row icon={Sparkles} label="Verified contacts (email ≥ 70%)" value={accomplishments.verifiedContacts} weight={`×${style.weights.verifiedContact}`} />
                <Row icon={GitBranch} label="Candidates staged" value={accomplishments.stagedCandidates} weight={`×${style.weights.stagedCandidate}`} />
                <Row icon={ThumbsUp} label="Candidates advanced to interview/hire" value={accomplishments.advancedCandidates} weight={`×${style.weights.advancedCandidate}`} />
                <Row icon={BookOpen} label="Sourcing briefs defined" value={accomplishments.scoutsDefined} weight={`×${style.weights.scoutDefined}`} />
                <Row icon={Mail} label="Outreach drafts produced" value={accomplishments.draftsProduced} weight={`×${style.weights.draftProduced}`} />
              </ul>
              <div className="text-xs font-mono text-muted-foreground mt-3 border-t border-border pt-2">
                Weighted A = {A}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-3">
                B · Behavior cost spent
              </div>
              <ul className="space-y-2 text-sm">
                <Row icon={Activity} label="Apollo / Hunter credits" value={behavior.apolloCredits} weight="credits" />
                <Row icon={Activity} label="Manual-search minutes (est.)" value={behavior.manualSearchMinutes} weight="min" />
                <Row icon={Activity} label="Pipeline-change minutes (est.)" value={behavior.pipelineMinutes} weight="min" />
                <Row icon={Activity} label="Scout runs triggered" value={runs.length} weight="runs" />
              </ul>
              <div className="text-xs font-mono text-muted-foreground mt-3 border-t border-border pt-2">
                Total B = {behavior.totalCost} (credits + minutes)
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6 bg-card border-border">
          <div className="flex items-center gap-2 mb-1">
            <Layers className="w-4 h-4 text-primary" />
            <h2 className="font-display font-bold">Behavior Engineering Model — six cells</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Gilbert: ~75% of performance comes from the environment row. Fix Data / Instruments / Incentives first.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {bemCells.map((c) => {
              const isLever = c.cell === style.bemLever;
              return (
                <div
                  key={c.cell}
                  className={`border rounded-md p-3 transition-colors ${
                    isLever ? "border-primary bg-primary/10 ring-1 ring-primary/40" : "border-border bg-background/50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{c.column}</div>
                    <div className="flex items-center gap-1">
                      {isLever && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/30">
                          {style.label} lever
                        </span>
                      )}
                      <StatusBadge status={c.status} />
                    </div>
                  </div>
                  <div className="font-display font-semibold text-sm">{c.cell}</div>
                  <div className="text-xs text-muted-foreground mt-1 leading-relaxed">{c.question}</div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-6 bg-card border-border">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display font-bold">PIP · Potential for Improving Performance</h2>
              <p className="text-xs text-muted-foreground mt-1">
                Gap between this Scout and your exemplary Scout. PIP = W<sub>exemplar</sub> / W<sub>this</sub>.
                A 3.0 means an existing Scout produces 3× the accomplishments per unit cost.
              </p>
            </div>
            {exemplar && (
              <Badge className="font-mono bg-primary/10 text-primary border-primary/30 border">
                Exemplar: {exemplar.name} · W={exemplar.w.toFixed(2)}
              </Badge>
            )}
          </div>

          {(pipRatio || totalStakes > 0) && (
            <div className="grid sm:grid-cols-2 gap-3 mb-4">
              {pipRatio && (
                <div className="border border-primary/40 bg-primary/5 rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-1">
                    PIP · exemplar ÷ median
                  </div>
                  <div className="font-display text-2xl font-bold text-foreground">
                    {pipRatio.ratio.toFixed(1)}×
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Your top Scout produces <strong className="text-foreground">{pipRatio.ratio.toFixed(1)}×</strong> the worthy performance of the median Scout
                    <span className="opacity-70"> (n={pipRatio.sampleSize})</span>.
                  </div>
                </div>
              )}
              {totalStakes > 0 && (
                <div className="border border-border bg-background/50 rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-1">
                    Stakes · if every Scout matched the exemplar
                  </div>
                  <div className="font-display text-2xl font-bold text-foreground">
                    {Math.round(totalStakes).toLocaleString()} <span className="text-sm font-mono text-muted-foreground">credit-min</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Cost reclaimed by closing the gap on the Scouts below — Gilbert's call to action.
                  </div>
                </div>
              )}
            </div>
          )}

          {perScout.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">
              No Scouts yet. Create a sourcing brief in <span className="font-mono">/app/scouts</span> to start the ledger.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" aria-label="Per-Scout PIP table">
                <thead>
                  <tr className="text-left text-[10px] font-mono uppercase tracking-widest text-muted-foreground border-b border-border">
                    <th className="py-2 pr-3">Scout</th>
                    <th className="py-2 pr-3 text-right hidden sm:table-cell">Runs</th>
                    <th className="py-2 pr-3 text-right hidden md:table-cell">Found</th>
                    <th className="py-2 pr-3 text-right hidden md:table-cell">Drafts</th>
                    <th className="py-2 pr-3 text-right">W</th>
                    <th className="py-2 pr-3 text-right">PIP</th>
                    <th className="py-2 pr-3 text-right" title="Credit-minutes reclaimed if this Scout matched exemplar W">Stakes</th>
                  </tr>
                </thead>
                <tbody>
                  {perScout.map((s) => {
                    const pip = s.w > 0 ? exemplarW / s.w : null;
                    const isExemplar = s.id === exemplar?.id;
                    const stakes = scoutStakes(s.a, s.b, isExemplar);
                    return (
                      <tr key={s.id} className="border-b border-border/40 last:border-0">
                        <td className="py-2 pr-3 font-medium truncate max-w-[280px]" title={s.name}>
                          {isExemplar && <span className="mr-2 text-primary" aria-label="exemplar scout">★</span>}
                          {s.name}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono hidden sm:table-cell">{s.runs}</td>
                        <td className="py-2 pr-3 text-right font-mono hidden md:table-cell">{s.found}</td>
                        <td className="py-2 pr-3 text-right font-mono hidden md:table-cell">{s.drafts}</td>
                        <td className="py-2 pr-3 text-right font-mono">{s.w.toFixed(2)}</td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {isExemplar ? "—" : pip === null ? "∞" : pip.toFixed(2) + "×"}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {stakes === null ? "—" : Math.round(stakes).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 text-center pt-4">
          Source: Gilbert (1978) Human Competence — Engineering Worthy Performance.
          Spec in <span className="text-muted-foreground">/GILBERT_WORTHY_PERFORMANCE.md</span>
        </p>
      </div>
    </AppLayout>
  );
}

function Row({ icon: Icon, label, value, weight }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number; weight: string }) {
  return (
    <li className="flex items-center justify-between gap-2 border-b border-border/40 last:border-0 pb-2 last:pb-0">
      <span className="flex items-center gap-2 text-foreground">
        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
        <span>{label}</span>
      </span>
      <span className="font-mono">
        <span className="text-foreground font-medium">{value}</span>
        <span className="text-muted-foreground ml-1">{weight}</span>
      </span>
    </li>
  );
}

function StatusBadge({ status }: { status: "live" | "partial" | "planned" }) {
  const map = {
    live: { label: "live", cls: "bg-primary/10 text-primary border-primary/30" },
    partial: { label: "partial", cls: "bg-amber-500/10 text-amber-500 border-amber-500/30" },
    planned: { label: "planned", cls: "bg-muted text-muted-foreground border-border" },
  } as const;
  const m = map[status];
  return <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${m.cls}`}>{m.label}</span>;
}
