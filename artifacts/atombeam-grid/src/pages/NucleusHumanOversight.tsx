import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Users, RotateCcw, UserCheck, Shield, CheckCircle2, ChevronRight, Play, AlertTriangle, ArrowRight, Clock, ExternalLink } from "lucide-react";
import { PATENT_417, PATENT_418, PATENT_419, PATENT_420 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";
import { PcmCellGrid } from "@/components/PcmCellGrid";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

type Decision = "APPROVE" | "REJECT" | "ESCALATE";

interface HorEntry   { seq: number; runId: string; reviewer: string; decision: Decision; tag: string }
interface MrevEntry  { seq: number; date: string; gap: number; postureSummary: string; tag: string; gapFlag: boolean }
interface AcctEntry  { seq: number; owner: string; role: string; tag: string; gap?: boolean }
interface HoResult {
  scenario: "compliant" | "gap";
  deployment: string;
  hor: HorEntry[];
  mrev: MrevEntry[];
  acct: AcctEntry[];
  hogrRoot: string; gcertRef: string;
  mrevChain: string; acctChain: string;
  compRoot: string;
  ms: number;
}

async function runHumanOversight(scenario: "compliant" | "gap"): Promise<HoResult> {
  const t0 = performance.now();
  const deployment = "hermes3-legal-ai-2026-jul";

  // HOR — human oversight receipts
  const decisions: Decision[] = ["APPROVE", "REJECT", "APPROVE", scenario === "gap" ? "APPROVE" : "ESCALATE"];
  let prevHor = "0000000000000000";
  const hor: HorEntry[] = await Promise.all(decisions.map(async (decision, i) => {
    const runId = await h(`run-id:${i}:${deployment}`);
    const reviewer = [`dr.smith@hospital.org`, `judge.lee@court.gov`, `dr.smith@hospital.org`, `ethics.board@hospital.org`][i]!;
    const tag = await h(`hor:prev=${prevHor}:run=${runId}:reviewer=${reviewer}:decision=${decision}:issued=2026-07-${String(i * 5 + 1).padStart(2, "0")}`);
    prevHor = tag;
    return { seq: i + 1, runId: runId.slice(0, 8), reviewer, decision, tag };
  }));

  // MREV — monitoring review chain (scenario=gap has a 95-day gap exceeding 90-day auth)
  const reviewIntervals = scenario === "gap" ? [30, 95, 28] : [30, 29, 31];
  let prevMrev = "0000000000000000";
  const mrev: MrevEntry[] = await Promise.all(reviewIntervals.map(async (gap, i) => {
    const gapFlag = gap > 90;
    const date = `2026-0${i + 4}-15`;
    const postureSummary = await h(`posture:review${i}:deployment=${deployment}:hor-head=${prevHor}`);
    const tag = await h(`mrev:prev=${prevMrev}:reviewer=compliance-officer:posture=${postureSummary}:next-due=+90d:gap=${gap}:flag=${gapFlag}`);
    prevMrev = tag;
    return { seq: i + 1, date, gap, postureSummary: postureSummary.slice(0, 8), tag, gapFlag };
  }));

  // ACCT — accountability chain
  const owners = scenario === "gap"
    ? [{ owner: "dr.smith@hospital.org", role: "AI Clinical Lead" }, { owner: "(vacant)", role: "AI Clinical Lead", gap: true }, { owner: "dr.jones@hospital.org", role: "AI Clinical Lead" }]
    : [{ owner: "dr.smith@hospital.org", role: "AI Clinical Lead" }, { owner: "dr.smith@hospital.org", role: "AI Clinical Lead" }, { owner: "dr.jones@hospital.org", role: "AI Clinical Lead" }];
  let prevAcct = "0000000000000000";
  const acct: AcctEntry[] = await Promise.all(owners.map(async (o, i) => {
    const tag = o.gap ? await h(`acct:prev=${prevAcct}:owner=VACANT:role=${o.role}:GAP=true`) : await h(`acct:prev=${prevAcct}:owner=${o.owner}:role=${o.role}:transition-ack=true`);
    prevAcct = tag;
    return { seq: i + 1, owner: o.owner, role: o.role, tag, gap: (o as { gap?: boolean }).gap };
  }));

  const hogrRoot = await h(`hogr:deploy=${deployment}:hor-head=${hor[hor.length - 1]!.tag}:mrev-head=${mrev[mrev.length - 1]!.tag}:acct-head=${acct[acct.length - 1]!.tag}`);
  const gcertRef  = await h(`gcert-evidence:hogr=${hogrRoot}:deploy=${deployment}`);
  const mrevChain = mrev[mrev.length - 1]!.tag;
  const acctChain = acct[acct.length - 1]!.tag;
  const compRoot  = await h(`comp:hogr=${hogrRoot}:mrev=${mrevChain}:acct=${acctChain}:period=2026-Q3:posture=COMPLIANT`);

  return { scenario, deployment, hor, mrev, acct, hogrRoot, gcertRef, mrevChain, acctChain, compRoot, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { id: "HOR", pcm: "PCM-XLI",  gp: "GP-#61", title: "Human Oversight Receipt", desc: "CRTA-chained receipt for human oversight decisions. When a reviewer approves, rejects, or escalates a flagged AI run, that decision is bound into an unforgeable chain-linked HMAC tag. EU AI Act Art. 22.", color: "text-primary" },
  { id: "MRR", pcm: "PCM-XLII", gp: "GP-#62", title: "Monitoring Review Receipt", desc: "CRTA chain of scheduled AI system monitoring reviews. Each review binds the chain-head snapshot at review time. Review cadence is machine-verifiable. ISO 42001 §9.1.", color: "text-cyan-300" },
  { id: "AAR", pcm: "PCM-XLIII",gp: "GP-#63", title: "Accountability Assignment Receipt", desc: "CRTA-chained accountability assignment. Role, owner, scope, and handoff are bound into a tamper-evident chain. NIST AI RMF GOVERN 2.2/2.4/2.5.", color: "text-green-400" },
  { id: "CLC", pcm: "PCM-XLIV", gp: "GP-#64", title: "Compliance Lifecycle Chain", desc: "Composition of PCEB × HOR: what the AI decided + what the human decided after reviewing it, in one chain-linked artifact. Per-run compliance proof.", color: "text-amber-300" },
];

const FAM_HO = [
  { pcm: "PCM-CCCIV", id: "HOGR-CR", gp: "GP-#417", patent: PATENT_417, icon: Users,     color: "text-primary",    border: "border-primary/30",   bg: "bg-primary/5",
    title: "Human Oversight Governance Root",
    subtitle: "Aggregates HOR + MRR + AAR + PCEB into a single Nucleus governance root — the bridge from per-decision oversight receipts to GCERT-CR",
    what: "HOR, MRR, and AAR exist as standalone CRTA-chained receipts. No mechanism aggregates them into a Nucleus governance root that can be referenced from GCERT-CR, authorised by AUTH-CR, or archived in LONG-CR. HOGR-CR is that aggregation: binds the latest HOR chain head (human decision on the most recent flagged run) + the latest MRR chain head (monitoring review cadence) + the current AAR (accountability assignment) + the PCEB compliance state into a single Nucleus governance root. For EU AI Act Art. 22 compliance: a GCERT-CR that references a HOGR-CR proves that human oversight is not just claimed — it is cryptographically evidenced.",
    claims: ["HOGR.1 — HOR+MRR+AAR aggregation (oversight posture in one root)", "HOGR.2 — GCERT-CR reference binding (oversight evidence in governance chain)", "HOGR.3 — oversight cadence binding (review schedule from MRR)", "HOGR.4 — accountability binding (role + owner from AAR)"],
    standards: ["EU AI Act Art. 14/22 · NIST AI RMF GOVERN 6.1/6.2 · OMB M-24-10", "ISO/IEC 42001 §9.1 · DoD AI governance framework"] },
  { pcm: "PCM-CCCV",  id: "MREV-CR", gp: "GP-#418", patent: PATENT_418, icon: RotateCcw, color: "text-cyan-300",  border: "border-cyan-500/30",  bg: "bg-cyan-500/5",
    title: "Monitoring Review Chain Receipt",
    subtitle: "Chains consecutive MRR receipts with a temporal gap verifier — a missed or overdue review is a first-class governance event feeding BDRFT-CR",
    what: "The MRR proves a single monitoring review event. But governance requires proof that the review cadence itself has been maintained — no review was skipped, every review explicitly acknowledged the current governance posture, and the gap between reviews never exceeded the AUTH-CR authorized interval. MREV-CR chains consecutive MRR receipts with a temporal gap verifier: any gap exceeding the authorized interval produces a gap flag that feeds into BDRFT-CR as a human oversight cadence dimension. A missed review is now a first-class governance event, not a silent audit gap.",
    claims: ["MREV.1 — consecutive MRR chain binding (gaps detectable)", "MREV.2 — cadence gap flag (feeds BDRFT-CR as oversight dimension)", "MREV.3 — AUTH-CR interval binding (review period tied to authorization)", "MREV.4 — EMRG-CR trigger on gap exceeded"],
    standards: ["EU AI Act Art. 9/14 · ISO/IEC 42001 §9.1 · NIST AI RMF GOVERN 4.1", "DoD AI ATO continuous monitoring requirement"] },
  { pcm: "PCM-CCCVI", id: "ACCT-CR", gp: "GP-#419", patent: PATENT_419, icon: UserCheck, color: "text-green-400", border: "border-green-500/30", bg: "bg-green-500/5",
    title: "Accountability Chain Receipt",
    subtitle: "Consecutive AAR chain with role-gap verifier — any period without an assigned accountable human is a provable governance deficiency",
    what: "The AAR proves a single accountability assignment. But governance requires proof that accountability has been continuously maintained — no role gap (system operating without an assigned accountable human), no unauthorized role transition. ACCT-CR chains consecutive AAR receipts with a role gap verifier and transition binding: each handoff binds the outgoing AAR head + incoming owner acknowledgment + transition rationale hash. Any period where no AAR is active is a provable accountability gap feeding into HOGR-CR as a governance deficiency.",
    claims: ["ACCT.1 — consecutive AAR chain binding (transitions and gaps detectable)", "ACCT.2 — role gap flag (no active AAR = governance deficiency)", "ACCT.3 — transition acknowledgment binding (handoff proof)", "ACCT.4 — HOGR-CR integration (accountability feeds oversight governance root)"],
    standards: ["EU AI Act Art. 16/25/28 · NIST AI RMF GOVERN 2.2/2.4/2.5 · OMB M-24-10", "ISO/IEC 42001 §5.3 (roles, responsibilities, authorities)"] },
  { pcm: "PCM-CCCVII",id: "COMP-CR", gp: "GP-#420", patent: PATENT_420, icon: Shield,    color: "text-violet-400",border: "border-violet-500/30",bg: "bg-violet-500/5",
    title: "Compliance Lifecycle Seal",
    subtitle: "Annual governance seal aggregating HOGR + MREV + ACCT — replaces the annual compliance self-assessment letter with a cryptographic artifact",
    what: "The CLC is a per-run artifact. Governance requires a session-level or annual compliance seal that aggregates all CLCs within a governance period into a single machine-verifiable compliance posture. COMP-CR is that seal: binds the HOGR-CR root + MREV-CR review cadence proof + ACCT-CR accountability continuity + PCEB compliance state snapshot. The COMP-CR root replaces the annual compliance self-assessment letter with a cryptographic artifact that any auditor can verify in one check. Combined with ZKAG-CR: auditor sees posture, regulator sees receipts, court sees full chain.",
    claims: ["COMP.1 — HOGR+MREV+ACCT aggregation (annual compliance posture seal)", "COMP.2 — LONG-CR archival path (seal in governance chain)", "COMP.3 — auditor disclosure path (COMP-CR root is the compliance presentation artifact)", "COMP.4 — ZKAG-CR tiered disclosure (regulator / IG / subpoena tiers)"],
    standards: ["EU AI Act Art. 43/49/52 · ISO/IEC 42001 §9/10 · NIST AI RMF GOVERN", "SOC 2 Type II · OMB M-24-10 · DoD AI ATO annual review"] },
];

type Tab = "oversight" | "cadence" | "accountability" | "seal";

function HumanOversightDemo() {
  const [result, setResult] = useState<HoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"compliant" | "gap">("compliant");
  const [tab, setTab] = useState<Tab>("oversight");

  const run = useCallback(async (s: "compliant" | "gap") => {
    setRunning(true); setResult(null); setTab("oversight");
    setResult(await runHumanOversight(s));
    setRunning(false);
  }, []);

  const TABS: { id: Tab; label: string }[] = [
    { id: "oversight",      label: "HOR chain" },
    { id: "cadence",        label: "MREV-CR cadence" },
    { id: "accountability", label: "ACCT-CR chain" },
    { id: "seal",           label: "HOGR-CR + COMP-CR seal" },
  ];

  const decColor = (d: Decision) => ({ APPROVE: "text-green-400", REJECT: "text-red-400", ESCALATE: "text-amber-300" }[d]);
  const decBorder = (d: Decision) => ({ APPROVE: "border-green-500/20 bg-green-500/5", REJECT: "border-red-500/20 bg-red-500/5", ESCALATE: "border-amber-500/20 bg-amber-500/5" }[d]);

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
          <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/60 bg-primary/5">Hermes 3 Legal AI · Radiology Review Board</span>
        </div>
        <div className="text-sm text-muted-foreground">Human oversight governance chain — HOR → MRR → AAR → HOGR-CR → COMP-CR → GCERT-CR</div>
      </div>
      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-2 items-center">
        {(["compliant", "gap"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${scenario === s ? (s === "compliant" ? "text-primary border-primary/40 bg-primary/10" : "text-amber-300 border-amber-500/40 bg-amber-500/10") : "text-muted-foreground border-border/40 hover:border-border"}`}>
            {s === "compliant" ? "Compliant cadence" : "Missed review + accountability gap"}
          </button>
        ))}
        <button onClick={() => run(scenario)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50">
          <Play className="w-3 h-3" />{running ? "Computing…" : "Run chain"}
        </button>
      </div>
      {!result && !running && <div className="px-5 py-8 text-center text-sm text-muted-foreground">Press <span className="text-primary font-mono">Run chain</span> to generate the human oversight governance receipt chain.</div>}
      {running && <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">Building oversight governance chain…</div>}
      {result && (
        <div>
          <div className="flex overflow-x-auto border-b border-border/30">
            {TABS.map(t => <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${tab === t.id ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t.label}</button>)}
          </div>
          <div className="p-5 space-y-4">
            {tab === "oversight" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">HOR — Human Oversight Receipt chain</div>
                {result.hor.map(e => (
                  <div key={e.seq} className={`rounded border p-3 text-xs space-y-1 ${decBorder(e.decision)}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold">Decision {e.seq}</span>
                      <span className={`font-mono font-semibold ${decColor(e.decision)}`}>{e.decision}</span>
                      <span className="text-muted-foreground/60">{e.reviewer}</span>
                    </div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-16 shrink-0">Run ID</span><span className="font-mono text-foreground/70">{e.runId}…</span></div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-16 shrink-0">HOR tag</span><span className="font-mono text-foreground/70">{e.tag}</span></div>
                  </div>
                ))}
              </>
            )}
            {tab === "cadence" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">MREV-CR — Monitoring review cadence chain</div>
                {result.mrev.map(e => (
                  <div key={e.seq} className={`rounded border p-3 text-xs space-y-1 ${e.gapFlag ? "border-red-500/30 bg-red-500/8" : "border-green-500/20 bg-green-500/5"}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold">Review {e.seq}</span>
                      <span className="text-muted-foreground/60">{e.date}</span>
                      <span className={`font-mono font-semibold ${e.gapFlag ? "text-red-400" : "text-green-400"}`}>
                        {e.gap}d gap {e.gapFlag ? "⚠ exceeds 90d AUTH-CR interval" : "✓"}
                      </span>
                    </div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-16 shrink-0">Posture</span><span className="font-mono text-foreground/70">{e.postureSummary}…</span></div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-16 shrink-0">MREV tag</span><span className="font-mono text-foreground/70">{e.tag}</span></div>
                    {e.gapFlag && (
                      <div className="text-red-400 text-[13px] pt-1">→ Feeds BDRFT-CR (oversight cadence dimension) → EMRG-CR evaluation</div>
                    )}
                  </div>
                ))}
              </>
            )}
            {tab === "accountability" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">ACCT-CR — Accountability chain</div>
                {result.acct.map(e => (
                  <div key={e.seq} className={`rounded border p-3 text-xs space-y-1 ${e.gap ? "border-red-500/30 bg-red-500/8" : "border-green-500/20 bg-green-500/5"}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold">Period {e.seq}</span>
                      {e.gap
                        ? <span className="text-red-400 font-mono font-semibold">⚠ ACCOUNTABILITY GAP — no assigned owner</span>
                        : <span className="text-green-400">{e.owner}</span>}
                      <span className="text-muted-foreground/60">{e.role}</span>
                    </div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-16 shrink-0">ACCT tag</span><span className="font-mono text-foreground/70">{e.tag}</span></div>
                    {e.gap && <div className="text-red-400 text-[13px]">→ Role gap flag → HOGR-CR governance deficiency → EMRG-CR trigger</div>}
                  </div>
                ))}
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-3 text-xs">
                  <div className="text-[13px] font-mono text-primary uppercase tracking-wider">HOGR-CR — Human Oversight Governance Root</div>
                  {[["Deployment", result.deployment], ["HOR chain head", result.hor[result.hor.length - 1]!.tag], ["MREV chain head", result.mrevChain], ["ACCT chain head", result.acctChain]].map(([k, v]) => (
                    <div key={k} className="flex gap-2"><span className="text-muted-foreground/50 w-24 shrink-0">{k}</span><span className="font-mono text-foreground/80 break-all">{v}</span></div>
                  ))}
                  <div className="rounded border border-primary/30 bg-background/60 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">HOGR-CR: </span><span className="text-primary">{result.hogrRoot}</span>
                  </div>
                  <div className="rounded border border-primary/20 bg-background/40 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">GCERT-CR ref: </span><span className="text-primary/70">{result.gcertRef}</span>
                  </div>
                </div>
                <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4 space-y-2 text-xs">
                  <div className="text-[13px] font-mono text-violet-400 uppercase tracking-wider">COMP-CR — Annual Compliance Lifecycle Seal</div>
                  <div className="text-muted-foreground">HOGR-CR + MREV-CR + ACCT-CR + PCEB state aggregated into the Q3 2026 compliance posture seal — replacing the annual self-assessment letter.</div>
                  <div className="rounded border border-violet-500/20 bg-background/40 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">COMP-CR: </span><span className="text-violet-300">{result.compRoot}</span>
                  </div>
                  {result.scenario === "gap" && (
                    <div className="rounded border border-amber-500/20 bg-amber-500/5 p-3 space-y-1">
                      <div className="text-amber-300 font-semibold flex items-center gap-1.5"><AlertTriangle className="w-3 h-3" />Compliance seal generated with governance deficiencies:</div>
                      {["95-day review gap (MREV-CR flag) — BDRFT-CR updated", "Accountability gap: Period 2 — no assigned owner (ACCT-CR flag)"].map(s => (
                        <div key={s} className="flex items-center gap-2 text-muted-foreground text-[13px]"><ArrowRight className="w-3 h-3 text-amber-300 shrink-0" />{s}</div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
            <div className="text-[13px] font-mono text-muted-foreground/40">Generated in {result.ms}ms · Web Crypto HMAC-SHA-256</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NucleusHumanOversight() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [showFoundation, setShowFoundation] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Human Oversight Governance — FAM-HO · Guardian Posse" description="Four submitted oversight receipt inventions bridged into the Nucleus governance chain — making human approval decisions a cryptographically evidenced, machine-verifiable dimension of GCERT-CR." path="/nucleus-human-oversight" />
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            {["FAM-HO", "GUARDIAN POSSE IP"].map(t => <span key={t} className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{t}</span>)}
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">GP-#417–#420 · PREPARING</span>
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCCIV–CCCVII</span>
            <span className="text-[13px] font-mono border border-green-500/30 rounded px-1.5 py-0.5 text-green-400/70 bg-green-500/5">HOR/MRR/AAR/CLC · SUBMITTED</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">Human Oversight Governance</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">Four submitted inventions capture human oversight decisions — who approved an AI run, when the system was reviewed, who is accountable. FAM-HO bridges all four into the Nucleus governance chain, making human oversight a cryptographically evidenced, machine-verifiable dimension of GCERT-CR.</p>
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-primary mb-2">The integration gap</div>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>HOR/MRR/AAR/CLC prove human oversight at the receipt level. But a Nucleus GCERT-CR has no way to reference them — oversight decisions float free of the governance chain.</div>
              <div className="font-mono text-xs mt-2 space-y-0.5">
                <div><span className="text-muted-foreground/50">Before FAM-HO:</span> "We have human oversight" is a claim, not a cryptographic fact.</div>
                <div><span className="text-primary">After FAM-HO:</span> HOGR-CR → GCERT-CR → AUTH-CR. EU AI Act Art. 22 compliance is machine-verifiable.</div>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-image-gov" className="text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">← Image Gov</Link>
            <Link href="/nucleus-embedded-ai" className="text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">Embedded AI Gov →</Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-amber-400 border border-amber-500/30 rounded px-3 py-1.5 hover:bg-amber-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Human Oversight Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        <div>
          <button onClick={() => setShowFoundation(v => !v)} className="w-full flex items-center justify-between py-2 text-left">
            <h2 className="text-xl font-bold">Oversight Receipt Foundation <span className="text-sm font-normal text-green-400 ml-2">· 4 inventions · HOR/MRR/AAR/CLC · submitted</span></h2>
            <ChevronRight className={`w-5 h-5 text-muted-foreground transition-transform ${showFoundation ? "rotate-90" : ""}`} />
          </button>
          {showFoundation && (
            <div className="mt-3 grid sm:grid-cols-2 gap-3">
              {FOUNDATION.map(f => (
                <div key={f.id} className="rounded-lg border border-border/40 bg-background/40 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-mono font-bold ${f.color}`}>{f.id}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.pcm} · {f.gp}</span>
                    <span className="text-[13px] font-mono border border-green-500/30 rounded px-1 py-0.5 text-green-400 bg-green-500/5">SUBMITTED</span>
                  </div>
                  <div className="text-sm font-semibold">{f.title}</div>
                  <div className="text-xs text-muted-foreground">{f.desc}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
        <div>
          <h2 className="text-xl font-bold mb-5">FAM-HO — Four Human Oversight Governance Bridge Inventions</h2>
          <div className="space-y-3">
            {FAM_HO.map((inv, i) => {
              const Icon = inv.icon; const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button onClick={() => setOpenIdx(open ? null : i)} className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left">
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}><Icon className={`w-4 h-4 ${inv.color}`} /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">PREPARING</span>
                      </div>
                      <div className="font-semibold">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4 pt-4">
                      <p className="text-sm text-muted-foreground">{inv.what}</p>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1">{inv.claims.map(c => <div key={c} className="text-xs font-mono text-foreground/80 flex gap-2"><span className={inv.color}>·</span>{c}</div>)}</div>
                        <div className="space-y-1">{inv.standards.map(s => <div key={s} className="text-xs text-muted-foreground flex gap-2"><span className={inv.color}>·</span>{s}</div>)}</div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <h2 className="text-xl font-bold mb-2">Live Human Oversight Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">Radiology review board — Legal AI session. Four tabs: HOR decision chain, MREV-CR review cadence, ACCT-CR accountability chain, and HOGR-CR + COMP-CR seal. Switch to "Missed review + accountability gap" to see governance deficiencies cascade through the chain.</p>
          <HumanOversightDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">FAM-HO Patent Record</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_HO.map(inv => (
              <div key={inv.id} className="flex items-center gap-2 text-[13px]">
                <span className={`font-mono w-16 shrink-0 ${inv.color}`}>{inv.id}</span>
                <span className="font-mono text-muted-foreground/50 text-[13px] w-24 shrink-0">{inv.pcm}</span>
                <span className="text-foreground/70 truncate">{inv.title}</span>
                <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px] shrink-0">PREPARING</span>
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-muted-foreground border-t border-border/20 pt-3">Next free: <span className="font-mono text-primary/70">GP-#421 · PCM-CCCVIII</span></div>
        </div>
        </ScrollReveal>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-image-gov" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">← Image Gov</Link>
          <Link href="/nucleus-embedded-ai" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">Embedded AI Gov →</Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">Full PCM Portfolio →</Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Human Oversight Governance"
          subtitle="FAM-HO · GP-#417–#420 · Nucleus AI Governance Chain"
          accent="amber"
          items={[
            { label: "HOGR-CR", desc: "Human Oversight Governance Root — aggregates all HOR/MRR/AAR/CLC receipts into a single GCERT-CR anchor proving human oversight occurred with cryptographic traceability." },
            { label: "MREV-CR", desc: "Model Review Cadence Receipt — certifies that scheduled human review sessions occurred at the required frequency with the required principals and documented decisions." },
            { label: "ACCT-CR", desc: "Accountability Chain Receipt — cryptographic binding between AI system output, human reviewer identity, and accountability decision; EU AI Act Art. 22 compliance artifact." },
            { label: "COMP-CR", desc: "Oversight Compliance Seal — final EU AI Act Art. 22 compliance artifact proving human oversight was machine-verifiable, not merely procedural or self-reported." },
          ]}
        />
      </div>
    </div>
  );
}
