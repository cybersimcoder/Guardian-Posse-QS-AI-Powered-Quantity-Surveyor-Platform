import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { listMessages, listScouts, listScoutRuns, type ScoutMessage, type Scout, type ScoutRun } from "@/lib/api";
import { Mail, GitBranch, Users, Briefcase, CheckCircle2, Clock, Calculator, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { Link, useLocation } from "wouter";

// ─────────────────────────────────────────────────────────────────────────────
//  Scorecard — clear, simple, regulation- and math-driven.
//
//  Replaces the previous Gilbert-styled W=A/B dashboard with four operator-
//  legible cards. Every metric below has an explicit formula AND an external
//  benchmark or regulatory citation, so a recruiter or auditor can verify the
//  number without reading any in-app philosophy.
//
//   1. Hero       — counts that anyone (rec, hiring mgr, contract PM) reads.
//   2. Funnel     — Little's Law (Little 1961) throughput math against current
//                   stage conversion rates. Drives "how many top-of-funnel do
//                   I need today to hit N hires by D" instead of guessing.
//   3. Outreach   — verified%, reply%, cost-per-verified — each compared to a
//                   named external benchmark (CAN-SPAM deliverability,
//                   LinkedIn 2024 InMail, Apollo per-reveal pricing).
//   4. Compliance — stuck-candidate list (>30 days in stage) flagged against
//                   OFCCP 41 CFR 60-2.17(d) "good-faith effort" timing and
//                   SHRM 2024 median time-to-fill (44 days).
//
//  Where data is missing (e.g. demographics for OFCCP 4/5ths-rule adverse-
//  impact analysis) we say so honestly instead of fabricating a number.
// ─────────────────────────────────────────────────────────────────────────────

type PipelineRow = {
  id: number | string;
  stage?: string;
  contactName?: string | null;
  contactTitle?: string | null;
  contactEmail?: string | null;
  ownerEmail?: string | null;
  lastActivityAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
};
type Contact = { id: string | number; email?: string; emailConfidence?: number | null };
type RunWithSeq = ScoutRun & { sequenceId?: number };

// Stage order matches the server's monotonic-stage guard in recruiter-agent.ts
// (CASE … new=0 contacted=1 replied=2 qualified=3 interview=4 offer=5 hired=6).
const STAGES = ["new", "contacted", "replied", "qualified", "interview", "offer", "hired"] as const;
type Stage = (typeof STAGES)[number];

const STUCK_THRESHOLD_DAYS = 30;
const SHRM_MEDIAN_TIME_TO_FILL_DAYS = 44; // SHRM Talent Acquisition Benchmarking Report, 2024.
const SHRM_CANDIDATES_PER_HIRE = 60;       // SHRM 2024 — ~60 candidates per hire across U.S. roles.
const SHRM_FALLBACK_CONV = 1 / SHRM_CANDIDATES_PER_HIRE; // ≈ 1.67%.
const LINKEDIN_INMAIL_REPLY_TARGET = 0.10; // LinkedIn Talent Solutions, 2024 — cold InMail median ~10%.
const VERIFIED_EMAIL_TARGET = 0.85;        // Hunter/Apollo "verified" deliverability floor (operational, not statutory).
const APOLLO_CREDIT_PER_REVEAL = 1;

function n(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}
function daysSince(iso?: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}
function fmtPct(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}

export default function Scorecard() {
  const [pipeline, setPipeline] = useState<PipelineRow[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [sequences, setSequences] = useState<Scout[]>([]);
  const [runs, setRuns] = useState<RunWithSeq[]>([]);
  const [messages, setMessages] = useState<ScoutMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [targetHires, setTargetHires] = useState(3);
  const [targetDays, setTargetDays] = useState(90);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      // Pipeline + contacts are guest-readable via recruitingHeaders.
      // Scouts / runs / messages are admin-gated -> use the auth-aware
      // jsonFetch wrappers (listScouts / listScoutRuns / listMessages) so the
      // queries actually return data instead of silently 401-ing.
      const [pipeRes, contactsRes, seqRes, msgRes] = await Promise.all([
        fetch(`${API_BASE}/api/recruiting/pipeline`, { headers: apiHeaders() }).then((r) => r.json()).catch(() => []),
        fetch(`${API_BASE}/api/recruiting/contacts`, { headers: apiHeaders() }).then((r) => r.json()).catch(() => []),
        listScouts().catch(() => ({ sequences: [] as Scout[] })),
        listMessages({}).catch(() => ({ messages: [] as ScoutMessage[] })),
      ]);
      if (cancelled) return;
      const seqList: Scout[] = Array.isArray((seqRes as any)?.sequences) ? (seqRes as any).sequences : [];
      setPipeline(Array.isArray(pipeRes) ? pipeRes : []);
      setContacts(Array.isArray(contactsRes) ? contactsRes : []);
      setSequences(seqList);
      setMessages(Array.isArray((msgRes as any)?.messages) ? (msgRes as any).messages : []);
      const runsByScout = await Promise.all(
        seqList.slice(0, 25).map((s) =>
          listScoutRuns(s.id)
            .then((res) => (Array.isArray(res?.runs) ? res.runs : []).map((r) => ({ ...r, sequenceId: s.id }) as RunWithSeq))
            .catch(() => [] as RunWithSeq[])
        )
      );
      if (cancelled) return;
      setRuns(runsByScout.flat());
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, []);

  // ── 1. Hero counts ────────────────────────────────────────────────────────
  const activeReqs = sequences.filter((s) => (s.status || "active") === "active").length;
  const inPipeline = pipeline.filter((p) => p.stage !== "hired" && p.stage !== "rejected").length;
  const hired90d = pipeline.filter((p) => {
    if (p.stage !== "hired") return false;
    const d = daysSince(p.updatedAt || p.lastActivityAt || p.createdAt);
    return d !== null && d <= 90;
  }).length;

  // ── 2. Funnel — count per stage + stage-to-stage conversion ────────────────
  // Conversion is computed as count(stage_i and beyond) / count(stage_{i-1} and
  // beyond). That's the right Little's-Law-friendly form: it asks "what fraction
  // of candidates that ever reached this stage made it to the next?", not "how
  // many sit there right now". Using "still in" would penalize healthy throughput.
  //
  // Rejected candidates: we don't store the stage they were rejected FROM, so
  // the safe, conservative assumption is that they all reached at least `new`
  // (true by definition) but we can't credit them to any stage beyond. Counting
  // them in `new` keeps the conversion denominator honest — otherwise high-
  // rejection scouts would falsely inflate end-to-end conversion.
  const funnel = useMemo(() => {
    const reached: Record<Stage, number> = Object.fromEntries(STAGES.map((s) => [s, 0])) as any;
    let rejected = 0;
    for (const p of pipeline) {
      const raw = (p.stage || "new").toLowerCase();
      if (raw === "rejected") {
        reached.new++;
        rejected++;
        continue;
      }
      const idx = STAGES.indexOf(raw as Stage);
      if (idx < 0) continue;
      for (let i = 0; i <= idx; i++) reached[STAGES[i]]++;
    }
    const conv: Record<Stage, number | null> = Object.fromEntries(STAGES.map((s) => [s, null])) as any;
    for (let i = 1; i < STAGES.length; i++) {
      const prev = reached[STAGES[i - 1]];
      conv[STAGES[i]] = prev > 0 ? reached[STAGES[i]] / prev : null;
    }
    return { reached, conv, rejected };
  }, [pipeline]);

  // End-to-end conversion (new → hired) for Little's Law.
  const endToEndConv = useMemo(() => {
    const top = funnel.reached.new;
    const hired = funnel.reached.hired;
    if (top <= 0) return null;
    return hired / top;
  }, [funnel]);

  // Little's Law gives us two related answers:
  //   (a) total top-of-funnel needed:  ceil( target_hires / end_to_end_conv )
  //   (b) required arrival rate (λ):   total / target_days  candidates per day
  // Together they're the "how many AND how fast" the recruiter actually needs.
  // Fallback when we have no hires yet: 1 / 60 ≈ 1.67% (SHRM 2024 — ~60 candidates
  // per hire across U.S. roles), clearly labeled in the UI.
  const requiredTopOfFunnel = useMemo(() => {
    const effectiveConv = endToEndConv && endToEndConv > 0 ? endToEndConv : SHRM_FALLBACK_CONV;
    const total = Math.ceil(targetHires / effectiveConv);
    const haveAlready = funnel.reached.new;
    const gap = Math.max(0, total - haveAlready);
    const perDay = targetDays > 0 ? total / targetDays : 0;
    const gapPerDay = targetDays > 0 ? gap / targetDays : 0;
    // Timing feasibility: SHRM 2024 median time-to-fill = 44 days. If the
    // requested window is tighter, the recruiter needs parallel pipelines
    // (multiple scouts running concurrently). We don't enforce — just flag.
    const tightTiming = targetDays < SHRM_MEDIAN_TIME_TO_FILL_DAYS;
    return {
      total,
      gap,
      perDay,
      gapPerDay,
      usedFallback: !endToEndConv || endToEndConv <= 0,
      effectiveConv,
      tightTiming,
    };
  }, [targetHires, targetDays, endToEndConv, funnel.reached.new]);

  // ── 3. Outreach efficiency ───────────────────────────────────────────────
  const outreach = useMemo(() => {
    const totalContacts = contacts.length;
    const verifiedContacts = contacts.filter((c) => c.email && n(c.emailConfidence) >= 70).length;
    const verifiedRate = totalContacts > 0 ? verifiedContacts / totalContacts : 0;

    const sentMsgs = messages.filter((m) => m.status === "sent" || m.status === "replied").length;
    const repliedMsgs = messages.filter((m) => m.status === "replied").length;
    const replyRate = sentMsgs > 0 ? repliedMsgs / sentMsgs : 0;

    const apolloCredits = runs.reduce((acc, r) => acc + n(r.candidatesFound) * APOLLO_CREDIT_PER_REVEAL, 0);
    const costPerVerified = verifiedContacts > 0 ? apolloCredits / verifiedContacts : null;

    return { totalContacts, verifiedContacts, verifiedRate, sentMsgs, repliedMsgs, replyRate, apolloCredits, costPerVerified };
  }, [contacts, messages, runs]);

  // ── 4. Compliance clock — candidates >30 days in current stage ─────────────
  // 41 CFR 60-2.17(d): contractor must take "good faith efforts" to make the
  // affirmative action program work — which the OFCCP enforces in practice as a
  // requirement that outreach be actively managed and refreshed, not allowed to
  // go dormant. Stuck candidates that are neither hired nor closed are an audit
  // signal. We list them so the recruiter can decide: nudge, qualify, or close.
  const stuck = useMemo(() => {
    return pipeline
      .map((p) => {
        const lastTouch = p.updatedAt || p.lastActivityAt || p.createdAt;
        const d = daysSince(lastTouch);
        return { ...p, daysIdle: d ?? 0 };
      })
      .filter((p) => p.stage !== "hired" && p.stage !== "rejected" && p.daysIdle >= STUCK_THRESHOLD_DAYS)
      .sort((a, b) => b.daysIdle - a.daysIdle);
  }, [pipeline]);

  // ── Per-scout performance — simple, no philosophy ─────────────────────────
  // Sort key + direction live in component state so column headers can
  // toggle them. Default sort matches the prior dead-table behavior
  // (reply rate desc) so nothing visually shifts on first load.
  type PerScoutSortKey = "name" | "found" | "sent" | "replied" | "replyRate" | "costPerReply";
  const [sortKey, setSortKey] = useState<PerScoutSortKey>("replyRate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const toggleSort = (key: PerScoutSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      // Numeric columns default to descending (bigger is more
      // interesting); the name column defaults to ascending.
      setSortDir(key === "name" ? "asc" : "desc");
    }
  };

  const perScout = useMemo(() => {
    const rows = sequences.map((s) => {
      const myRuns = runs.filter((r) => r.sequenceId === s.id);
      const myMsgs = messages.filter((m) => m.sequenceId === s.id);
      const found = myRuns.reduce((a, r) => a + n(r.candidatesFound), 0);
      const sent = myMsgs.filter((m) => m.status === "sent" || m.status === "replied").length;
      const replied = myMsgs.filter((m) => m.status === "replied").length;
      const replyRate = sent > 0 ? replied / sent : 0;
      const credits = found * APOLLO_CREDIT_PER_REVEAL;
      const costPerReply = replied > 0 ? credits / replied : null;
      return { id: s.id, name: s.name || s.roleTitle || `Scout ${s.id}`, found, sent, replied, replyRate, costPerReply };
    });
    const dir = sortDir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      if (sortKey === "name") return a.name.localeCompare(b.name) * dir;
      // costPerReply is nullable — push nulls to the bottom regardless
      // of sort direction so an empty row never claims "best" rank.
      if (sortKey === "costPerReply") {
        const av = a.costPerReply;
        const bv = b.costPerReply;
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        return (av - bv) * dir;
      }
      return ((a[sortKey] as number) - (b[sortKey] as number)) * dir;
    });
    return rows;
  }, [sequences, runs, messages, sortKey, sortDir]);

  const [, navigate] = useLocation();

  return (
    <AppLayout>
      <div className="space-y-6">
        <header className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold">Scorecard</h1>
            <p className="text-sm text-muted-foreground max-w-2xl mt-1">
              Pipeline health, funnel throughput, outreach efficiency, and compliance clock —
              all driven by counts in your own data, compared to named external benchmarks.
            </p>
          </div>
          {loading && <Badge variant="outline" className="font-mono">loading…</Badge>}
        </header>

        {/* ── 1. Hero counts ─────────────────────────────────────────────── */}
        <div className="grid sm:grid-cols-3 gap-3">
          <HeroTile icon={Briefcase} label="Active reqs" value={activeReqs} sub="scouts with status=active" />
          <HeroTile icon={Users} label="In pipeline" value={inPipeline} sub="excl. hired & rejected" />
          <HeroTile icon={CheckCircle2} label="Hired · last 90 days" value={hired90d} sub="stage=hired, updated ≤90d" />
        </div>

        {/* ── 2. Funnel + Little's Law ───────────────────────────────────── */}
        <Card className="p-6 bg-card border-border">
          <div className="flex items-center gap-2 mb-1">
            <GitBranch className="w-4 h-4 text-primary" />
            <h2 className="font-display font-bold">Funnel · throughput math</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            How many candidates ever reached each stage, and the fraction that converted to the next.
            We use cumulative "ever reached" so a healthy fast-flow funnel isn't punished for empty intermediate buckets.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 mb-5">
            {STAGES.map((stage, i) => {
              const count = funnel.reached[stage];
              const conv = funnel.conv[stage];
              const top = funnel.reached.new;
              const widthPct = top > 0 ? (count / top) * 100 : 0;
              return (
                <div key={stage} className="border border-border rounded-md p-2 bg-background/40">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground truncate">{stage}</div>
                  <div className="font-display text-xl font-bold mt-0.5">{count}</div>
                  <div className="h-1 bg-muted rounded mt-1 overflow-hidden">
                    <div className="h-full bg-primary/60" style={{ width: `${widthPct}%` }} />
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground mt-1">
                    {i === 0 ? "top" : conv === null ? "—" : `${fmtPct(conv)} from prev`}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border border-primary/30 bg-primary/5 rounded-md p-4">
            <div className="flex items-center gap-2 mb-2">
              <Calculator className="w-4 h-4 text-primary" />
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                Little's Law (Little 1961) · required top-of-funnel
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-3 mb-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="t-hires" className="text-xs">Target hires</Label>
                <Input id="t-hires" type="number" min={1} className="w-24 h-8" value={targetHires}
                  onChange={(e) => setTargetHires(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="t-days" className="text-xs">Within (days)</Label>
                <Input id="t-days" type="number" min={1} className="w-24 h-8" value={targetDays}
                  onChange={(e) => setTargetDays(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <div className="text-xs text-muted-foreground font-mono leading-tight">
                end-to-end conv = <span className="text-foreground">{fmtPct(requiredTopOfFunnel.effectiveConv, 2)}</span>
                {requiredTopOfFunnel.usedFallback && <span className="text-amber-400/80"> · using SHRM 2024 fallback</span>}
              </div>
            </div>
            <p className="text-sm leading-relaxed">
              To hit <strong className="text-foreground">{targetHires}</strong> hires within{" "}
              <strong className="text-foreground">{targetDays}</strong> days you need{" "}
              <strong className="text-primary">{requiredTopOfFunnel.total}</strong> candidates at the top of the funnel —
              an arrival rate of <strong className="text-primary">{requiredTopOfFunnel.perDay.toFixed(1)}</strong> new candidates/day.
              You already have <strong className="text-foreground">{funnel.reached.new}</strong>, so{" "}
              {requiredTopOfFunnel.gap > 0
                ? <>add <strong className="text-amber-400">{requiredTopOfFunnel.gap}</strong> more
                    (≈ <strong className="text-amber-400">{requiredTopOfFunnel.gapPerDay.toFixed(1)}/day</strong> over the window).</>
                : <span className="text-emerald-400">you're already above target.</span>}
            </p>
            <p className="text-[11px] text-muted-foreground mt-2 font-mono">
              total = ⌈ {targetHires} ÷ {requiredTopOfFunnel.effectiveConv.toFixed(4)} ⌉ = {requiredTopOfFunnel.total} ·
              λ = total ÷ {targetDays}d = {requiredTopOfFunnel.perDay.toFixed(2)}/day
            </p>
            {requiredTopOfFunnel.tightTiming && (
              <p className="text-[11px] text-amber-400/90 mt-1.5 leading-relaxed">
                ⚠ Window is tighter than SHRM 2024's {SHRM_MEDIAN_TIME_TO_FILL_DAYS}-day median time-to-fill — plan for parallel scouts and concurrent interviews.
              </p>
            )}
          </div>
        </Card>

        {/* ── 3. Outreach efficiency ─────────────────────────────────────── */}
        <Card className="p-6 bg-card border-border">
          <div className="flex items-center gap-2 mb-1">
            <Mail className="w-4 h-4 text-primary" />
            <h2 className="font-display font-bold">Outreach efficiency</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Every row shows your current number, the formula, and a named external benchmark.
          </p>
          <div className="space-y-3">
            <BenchRow
              label="Verified email rate"
              value={outreach.verifiedRate}
              fmt={(v) => fmtPct(v)}
              numer={`${outreach.verifiedContacts} verified`}
              denom={`${outreach.totalContacts} contacts`}
              target={VERIFIED_EMAIL_TARGET}
              targetLabel="≥ 85% (Hunter/Apollo verified tier)"
              cite="Operational deliverability floor — keeps unsubscribe handling under CAN-SPAM 15 USC §7704 manageable"
            />
            <BenchRow
              label="Reply rate (sent → replied)"
              value={outreach.replyRate}
              fmt={(v) => fmtPct(v, 1)}
              numer={`${outreach.repliedMsgs} replies`}
              denom={`${outreach.sentMsgs} sent`}
              target={LINKEDIN_INMAIL_REPLY_TARGET}
              targetLabel="≥ 10% (LinkedIn 2024 cold-InMail median)"
              cite="LinkedIn Talent Solutions, Global Talent Trends 2024"
            />
            <BenchRow
              label="Apollo credits spent per verified contact"
              value={outreach.costPerVerified ?? 0}
              fmt={(v) => v.toFixed(2)}
              numer={`${outreach.apolloCredits} credits`}
              denom={`${outreach.verifiedContacts} verified`}
              target={1.2}
              targetLabel="≤ 1.2 cr/verified (Apollo per-reveal pricing, 2025)"
              cite="lower-is-better — inverse comparison"
              lowerIsBetter
            />
          </div>
        </Card>

        {/* ── 4. Compliance clock ────────────────────────────────────────── */}
        <Card className="p-6 bg-card border-border">
          <div className="flex items-center gap-2 mb-1">
            <Clock className="w-4 h-4 text-primary" />
            <h2 className="font-display font-bold">Compliance clock · stuck candidates</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Operational flag (not a statutory deadline): candidates idle in any non-terminal stage for <strong>≥ {STUCK_THRESHOLD_DAYS} days</strong> get a "refresh" badge,
            and anything past SHRM 2024's median time-to-fill of <strong>{SHRM_MEDIAN_TIME_TO_FILL_DAYS} days</strong> gets escalated.
            Keeping this list short is the easiest evidence of the "good-faith effort" posture OFCCP <span className="font-mono">41 CFR 60-2.17(d)</span> expects of contractors —
            an auditor wants to see the pipeline being actively worked, not dormant.
          </p>
          {stuck.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">No stuck candidates — pipeline is current.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" aria-label="Stuck candidates table">
                <thead>
                  <tr className="text-left text-[10px] font-mono uppercase tracking-widest text-muted-foreground border-b border-border">
                    <th className="py-2 pr-3">Candidate</th>
                    <th className="py-2 pr-3 hidden md:table-cell">Title</th>
                    <th className="py-2 pr-3">Stage</th>
                    <th className="py-2 pr-3 text-right">Days idle</th>
                    <th className="py-2 pr-3 text-right">Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {stuck.slice(0, 50).map((p) => {
                    const overSHRM = p.daysIdle > SHRM_MEDIAN_TIME_TO_FILL_DAYS;
                    return (
                      <tr key={String(p.id)} className="border-b border-border/40 last:border-0">
                        <td className="py-2 pr-3 font-medium truncate max-w-[220px]" title={p.contactName || ""}>
                          {p.contactName || `Candidate #${p.id}`}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground hidden md:table-cell truncate max-w-[260px]" title={p.contactTitle || ""}>
                          {p.contactTitle || "—"}
                        </td>
                        <td className="py-2 pr-3 font-mono text-xs">{p.stage}</td>
                        <td className="py-2 pr-3 text-right font-mono">{p.daysIdle}</td>
                        <td className="py-2 pr-3 text-right">
                          <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                            overSHRM
                              ? "border-destructive/40 bg-destructive/10 text-destructive"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-400"
                          }`}>
                            {overSHRM ? "over SHRM" : "refresh"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {stuck.length > 50 && (
                <p className="text-xs text-muted-foreground mt-2 italic">Showing top 50 of {stuck.length}.</p>
              )}
            </div>
          )}
        </Card>

        {/* ── 5. Per-scout performance ────────────────────────────────────── */}
        <Card className="p-6 bg-card border-border">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-primary" />
            <h2 className="font-display font-bold">Scout performance</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-3">
            Click any column header to sort. Click a row to open that scout's brief, learned weights, and recent runs.
          </p>
          {perScout.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">
              No scouts yet. Create a sourcing brief in <span className="font-mono">/app/scouts</span>.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] font-mono uppercase tracking-widest text-muted-foreground border-b border-border">
                    <SortHeader label="Scout"          col="name"         align="left"  sortKey={sortKey} sortDir={sortDir} onClick={toggleSort} />
                    <SortHeader label="Found"          col="found"        align="right" sortKey={sortKey} sortDir={sortDir} onClick={toggleSort} />
                    <SortHeader label="Sent"           col="sent"         align="right" sortKey={sortKey} sortDir={sortDir} onClick={toggleSort} />
                    <SortHeader label="Replied"        col="replied"      align="right" sortKey={sortKey} sortDir={sortDir} onClick={toggleSort} />
                    <SortHeader label="Reply rate"     col="replyRate"    align="right" sortKey={sortKey} sortDir={sortDir} onClick={toggleSort} />
                    <SortHeader label="Credits / reply" col="costPerReply" align="right" sortKey={sortKey} sortDir={sortDir} onClick={toggleSort} />
                  </tr>
                </thead>
                <tbody>
                  {perScout.map((s) => (
                    <tr
                      key={s.id}
                      className="border-b border-border/40 last:border-0 cursor-pointer hover:bg-primary/5 transition-colors"
                      onClick={() => navigate(`/app/scouts/${s.id}`)}
                      tabIndex={0}
                      role="link"
                      aria-label={`Open ${s.name}`}
                      onKeyDown={(e) => {
                        // Keyboard parity with the click handler so the
                        // row is reachable for screen-reader / keyboard
                        // users. Space/Enter both fire navigation.
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          navigate(`/app/scouts/${s.id}`);
                        }
                      }}
                    >
                      <td className="py-2 pr-3 font-medium truncate max-w-[280px]" title={s.name}>
                        <Link
                          href={`/app/scouts/${s.id}`}
                          className="hover:text-primary transition-colors"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {s.name}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">{s.found}</td>
                      <td className="py-2 pr-3 text-right font-mono">{s.sent}</td>
                      <td className="py-2 pr-3 text-right font-mono">{s.replied}</td>
                      <td className="py-2 pr-3 text-right font-mono">
                        <span className={s.replyRate >= LINKEDIN_INMAIL_REPLY_TARGET ? "text-emerald-400" : "text-muted-foreground"}>
                          {fmtPct(s.replyRate, 1)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">{s.costPerReply === null ? "—" : s.costPerReply.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* ── Methodology & caveats ───────────────────────────────────────── */}
        <Card className="p-4 bg-card/60 border-border">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-2">
            Methodology & honest caveats
          </div>
          <ul className="text-xs text-muted-foreground space-y-1 leading-relaxed list-disc pl-5">
            <li>Funnel conversion uses <em>cumulative reached</em>, not <em>currently in</em>: count(stage_i or beyond) ÷ count(stage_{`i-1`} or beyond). Rejected rows are counted only at <span className="font-mono">new</span> since we don't store the stage they were rejected from.</li>
            <li>Little's Law: total ToF = ⌈ target_hires ÷ end_to_end_conversion ⌉ and required arrival rate λ = total ÷ target_days candidates per day.</li>
            <li>Fallback conversion when no hires yet: 1/{SHRM_CANDIDATES_PER_HIRE} ≈ <strong>{(SHRM_FALLBACK_CONV * 100).toFixed(2)}%</strong> (SHRM Talent Acquisition Benchmarking 2024: ~{SHRM_CANDIDATES_PER_HIRE} candidates per hire across U.S. roles). Replaced by your own data once any hires land.</li>
            <li>Reply-rate target <strong>10%</strong>: LinkedIn Talent Solutions, <em>Global Talent Trends 2024</em> cold-InMail median.</li>
            <li>Verified-email target <strong>85%</strong>: operational deliverability floor used by Hunter/Apollo. Below it, bounce rates rise and CAN-SPAM <span className="font-mono">15 USC §7704</span> unsubscribe handling gets harder — not a statutory threshold, a practical one.</li>
            <li>Compliance-clock flag at <strong>{STUCK_THRESHOLD_DAYS}d</strong> idle and escalation at <strong>{SHRM_MEDIAN_TIME_TO_FILL_DAYS}d</strong> (SHRM median) are operational thresholds; OFCCP <span className="font-mono">41 CFR 60-2.17(d)</span> requires good-faith effort but does not codify a specific per-stage day count.</li>
            <li>EEOC 4/5ths-rule adverse-impact analysis is <strong>not computed</strong> — we don't collect candidate demographics. For an AAP-ready report, export the pipeline and run a separate demographic audit.</li>
          </ul>
        </Card>
      </div>
    </AppLayout>
  );
}

// Sortable column header for the Scout-performance table. Renders the
// label + an arrow icon that reflects current sort state (idle / asc /
// desc) and fires `onClick(col)` when activated. Kept local to the file
// because it's the only table with sortable columns right now.
function SortHeader<K extends string>({
  label, col, align, sortKey, sortDir, onClick,
}: {
  label: string;
  col: K;
  align: "left" | "right";
  sortKey: K;
  sortDir: "asc" | "desc";
  onClick: (col: K) => void;
}) {
  const active = sortKey === col;
  const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={`py-2 pr-3 ${align === "right" ? "text-right" : "text-left"}`}>
      <button
        type="button"
        onClick={() => onClick(col)}
        aria-label={`Sort by ${label}${active ? ` (${sortDir === "asc" ? "ascending" : "descending"})` : ""}`}
        className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${active ? "text-foreground" : ""} ${align === "right" ? "flex-row-reverse" : ""}`}
      >
        <span>{label}</span>
        <Icon className={`w-3 h-3 ${active ? "opacity-100" : "opacity-40"}`} />
      </button>
    </th>
  );
}

function HeroTile({ icon: Icon, label, value, sub }:
  { icon: React.ComponentType<{ className?: string }>; label: string; value: number; sub: string }) {
  return (
    <Card className="p-4 bg-card border-border">
      <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
        <Icon className="w-3.5 h-3.5 text-primary" />
        {label}
      </div>
      <div className="font-display text-4xl font-bold mt-2">{value}</div>
      <div className="text-[11px] text-muted-foreground/80 mt-1 font-mono">{sub}</div>
    </Card>
  );
}

function BenchRow({ label, value, fmt, numer, denom, target, targetLabel, cite, lowerIsBetter }: {
  label: string;
  value: number;
  fmt: (v: number) => string;
  numer: string;
  denom: string;
  target: number;
  targetLabel: string;
  cite: string;
  lowerIsBetter?: boolean;
}) {
  // For higher-is-better metrics, "meets" = value >= target.
  // For lower-is-better metrics, "meets" = value <= target (zero is the best
  // possible value — explicitly allowed, no >0 guard).
  const meets = lowerIsBetter ? value <= target : value >= target;
  // Bar fill: percent of target. We compute the raw (uncapped) ratio so we can
  // tell when a lower-is-better metric has BLOWN THROUGH its ceiling, then cap
  // the rendered width at 100% so the bar stays inside the container.
  const rawPct = target > 0 ? (value / target) * 100 : 0;
  const displayPct = Math.min(100, rawPct);
  const overBudget = !!lowerIsBetter && rawPct > 100;
  const barColor = overBudget
    ? "bg-destructive/70"
    : meets
      ? "bg-emerald-500/70"
      : "bg-amber-500/70";
  return (
    <div className="border border-border rounded-md p-3 bg-background/40">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <div className="font-medium">{label}</div>
        <div className="flex items-baseline gap-2 font-mono">
          <span className={`text-lg ${overBudget ? "text-destructive" : meets ? "text-emerald-400" : "text-amber-400"}`}>
            {fmt(value)}
          </span>
          <span className="text-[11px] text-muted-foreground">vs {targetLabel}</span>
        </div>
      </div>
      <div className="text-[11px] font-mono text-muted-foreground mb-2">
        = {numer} ÷ {denom}
      </div>
      <div className="h-1.5 bg-muted rounded overflow-hidden">
        <div className={`h-full ${barColor}`} style={{ width: `${displayPct}%` }} />
      </div>
      <div className="text-[10px] text-muted-foreground/70 mt-1.5 italic">{cite}</div>
    </div>
  );
}
