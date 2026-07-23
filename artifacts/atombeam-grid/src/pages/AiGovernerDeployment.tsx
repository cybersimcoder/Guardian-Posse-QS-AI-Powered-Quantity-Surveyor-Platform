/**
 * /ai-governer-deployment
 * FAM-GDV: AI Governer Deployment Verification
 * GP-#754–#758 · PCM-DCXLI–DCXLV
 *
 * AIGR proves every inference was governed.
 * AMAR records who authorized the AI mission.
 * Neither records who authorized the governer itself —
 * the instance that issues AIGR receipts. FAM-GDV
 * closes that gap with five receipt families that
 * extend AI Governer governance from deployment
 * authorization through succession.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  Shield, ShieldCheck, ChevronDown, ChevronUp, Layers,
  Network, RotateCcw, ArrowRightLeft, AlertTriangle, Lock,
  CheckCircle2, ArrowRight, FileText
} from "lucide-react";
import { IPNotice } from "@/components/IPNotice";

// ── Five invention families ───────────────────────────────────────────────────

const INVENTIONS = [
  {
    id: "AGSV-CR",
    gp: "GP-#754",
    pcm: "PCM-DCXLI",
    icon: <Shield className="w-5 h-5" />,
    color: "text-cyan-400",
    border: "border-cyan-500/20",
    bg: "bg-cyan-500/5",
    dot: "bg-cyan-400",
    title: "AI Governer Sovereignty Receipt",
    thesis: "The birth certificate of a deployed AI Governer instance.",
    gap: "AIGR chains prove every inference was governed — but who authorized the governer that issues AIGR receipts? An adversary substituting an unauthorized governer instance is invisible to the downstream AIGR chain. The governer's own deployment is the one governance event with no receipt.",
    answer: "AGSV-CR seals the full deployment authority at governer instantiation: operator credential, model identity + version hash, jurisdiction scope hash, and deployment environment hash. Every downstream AIGR receipt references asgvTag — an inference chain without an AGSV-CR predecessor has an ungoverned governer origin. The governer cannot be silently replaced; model substitution post-deployment breaks every downstream AIGR tag.",
    fields: [
      { f: "operatorCredential",   note: "Authorizing operator hash — who had authority to deploy this governer instance" },
      { f: "modelId + versionHash", note: "Model identity at deployment — model substitution post-deployment is chain-detectable" },
      { f: "jurisdictionScopeHash", note: "Authorized governance scope — out-of-scope events detectable by scope mismatch" },
      { f: "deploymentEnvHash",    note: "Hardware + OS + RTOS platform binding — governer in unauthorized environment is chain-detectable" },
    ],
    claims: ["Operator credential binding — unauthorized governer instantiation produces a distinct AGSV-CR", "Model identity commitment — model substitution post-deployment breaks the AIGR chain", "Jurisdiction scope enforcement — out-of-scope governance events are chain-detectable", "Environment binding — governer running outside authorized platform is chain-detectable"],
    standards: ["NIST AI RMF GOVERN 1.1", "EU AI Act Article 9 (risk management system)", "DoD AI Ethical Principles (accountability)", "NIST SP 800-53 CM-8 (component inventory)"],
  },
  {
    id: "AGHM-CR",
    gp: "GP-#755",
    pcm: "PCM-DCXLII",
    icon: <AlertTriangle className="w-5 h-5" />,
    color: "text-amber-400",
    border: "border-amber-500/20",
    bg: "bg-amber-500/5",
    dot: "bg-amber-400",
    title: "AI Governer Health Monitor Receipt",
    thesis: "Who governs the governer? Per-heartbeat health receipts detect governer drift before it becomes undetectable.",
    gap: "The AI Governer governs AI inference — but if the governer itself degrades (increasing latency, verdict distribution shift, circuit breaker accumulation), there is no chain detecting that malfunction. A governer silently drifting toward CAVEATED verdicts is indistinguishable from a governer accurately detecting higher-risk inferences — until retrospective audit.",
    answer: "AGHM-CR is issued per heartbeat: p50/p95/p99 reasoning latency, verdictDistribution (VERIFIED/CAVEATED/REJECTED ratios), circuitBreakerEvents, gateFalsePositiveRate, and lastKnownGoodStateHash for rollback target verification. A verdict distribution delta exceeding the baseline threshold triggers GOVERNER_DRIFT — requiring operator review before the drift is treated as accurate detection rather than governer malfunction.",
    fields: [
      { f: "p50/p95/p99 latency",      note: "Reasoning latency distribution per heartbeat — degradation is chain-detectable before it impacts verdicts" },
      { f: "verdictDistribution",        note: "VERIFIED / CAVEATED / REJECTED ratios — delta from AGSV-CR baseline triggers GOVERNER_DRIFT" },
      { f: "circuitBreakerEvents",       note: "Each open/close event produces its own AGHM-CR — circuit breaker state cannot be retroactively suppressed" },
      { f: "lastKnownGoodStateHash",     note: "LKG state hash — rollback target verification via AGRB-CR cross-references this field" },
    ],
    claims: ["Per-heartbeat health receipt — governer malfunction cannot be concealed between heartbeats", "Verdict distribution drift detection — delta from baseline triggers GOVERNER_DRIFT governance event", "Circuit breaker governance — each open/close event produces its own receipt", "LKG state binding — enables verified rollback target selection via AGRB-CR"],
    standards: ["NIST AI RMF MEASURE 2.6 (ongoing risk monitoring)", "ISO/IEC 42001 §9.1 performance evaluation", "EU AI Act Article 12 (logging)", "NIST SP 800-53 SI-6 (security function verification)"],
  },
  {
    id: "AGFC-CR",
    gp: "GP-#756",
    pcm: "PCM-DCXLIII",
    icon: <Network className="w-5 h-5" />,
    color: "text-violet-400",
    border: "border-violet-500/20",
    bg: "bg-violet-500/5",
    dot: "bg-violet-400",
    title: "AI Governer Federated Coordination Receipt",
    thesis: "When multiple AI Governer instances produce conflicting verdicts, AGFC-CR seals who resolved the conflict and at what consensus authority.",
    gap: "Production deployments span multiple AI Governer instances: edge governer (sub-ms RTOS), cloud governer (semantic validation), legal governer (attorney scope), mission governer (AMAR authority). When these produce conflicting verdicts on the same payload, no receipt records which instances participated, what authority resolved the conflict, or whether the binding verdict reached the authorized consensus threshold.",
    answer: "AGFC-CR seals cross-governer federation events: participantIds[] (AGSV-CR hashes of each governer), coordinationAuthority credential, consensusThreshold (e.g., 3-of-4), per-governer votes, conflictProtocol, bindingVerdict, and dissentRecord. The binding verdict becomes the authoritative chain head for all downstream governance events. Unauthorized governer participation in the federation is detectable — any participantId not traceable to a valid AGSV-CR breaks the federation chain.",
    fields: [
      { f: "participantIds[]",        note: "AGSV-CR hashes of each participating governer — unauthorized participation is chain-detectable" },
      { f: "consensusThreshold",      note: "Required agreement level (e.g., 3-of-4) — threshold cannot be retroactively reduced" },
      { f: "dissentRecord",           note: "Minority verdicts committed — dissent cannot be retroactively suppressed" },
      { f: "bindingVerdict + agfcTag", note: "Authoritative chain head — downstream AIGR receipts must reference AGFC-CR on federated decisions" },
    ],
    claims: ["Federated consensus binding — threshold cannot be retroactively reduced", "Conflict resolution evidence — minority verdict cannot be retroactively suppressed", "Cross-domain authority verification — unauthorized governer participation is chain-detectable", "Binding verdict supremacy — AGFC-CR is the authoritative chain head for federated decisions"],
    standards: ["NIST AI RMF GOVERN 6.1 (organizational policies and oversight)", "DoD AI Ethical Principles (accountability)", "EU AI Act Article 14 (human oversight on high-risk systems)", "NIST SP 800-53 CA-6 (authorization)"],
  },
  {
    id: "AGRB-CR",
    gp: "GP-#757",
    pcm: "PCM-DCXLIV",
    icon: <RotateCcw className="w-5 h-5" />,
    color: "text-rose-400",
    border: "border-rose-500/20",
    bg: "bg-rose-500/5",
    dot: "bg-rose-400",
    title: "AI Governer Rollback Authority Receipt",
    thesis: "When a deployed AI Governer must be rolled back, the rollback authority chain, affected inference window, and target state are all on record.",
    gap: "When a governer is rolled back (performance degradation, breach, policy change), no receipt records who had rollback authority, what triggered it, which AIGR receipts were issued during the affected period, or where the rollback target (last-known-good state) was verified. Without AGRB-CR, the rollback window is a reconstruction — every AIGR receipt in the window is questionable but the window boundaries are not on record.",
    answer: "AGRB-CR seals the full rollback authority chain: triggerCondition (PERFORMANCE_DEGRADATION / BREACH / POLICY_CHANGE), rollbackAuthority credential, lkgStateHash (cross-references AGHM-CR lastKnownGoodState — rollback target is verified, not chosen ad hoc), affectedWindowStart / affectedWindowEnd (first and last AIGR receipt in the rollback window), rollbackTimestamp. Window boundaries cannot be retroactively expanded to suppress receipts outside them.",
    fields: [
      { f: "triggerCondition",          note: "PERFORMANCE_DEGRADATION / BREACH / POLICY_CHANGE — trigger committed at rollback time, not reconstructed" },
      { f: "rollbackAuthority",         note: "Credential of the operator who ordered the rollback — unauthorized rollback is chain-detectable" },
      { f: "lkgStateHash",              note: "Cross-references AGHM-CR lastKnownGoodState — rollback to unauthorized target is chain-detectable" },
      { f: "affectedWindowStart/End",   note: "First and last AIGR receipt in rollback window — window cannot be retroactively expanded or contracted" },
    ],
    claims: ["Rollback authorization chain — unauthorized rollback is chain-detectable", "Affected-inferences window binding — window boundaries cannot be retroactively modified", "Rollback target verification — lkgStateHash cross-references AGHM-CR", "Remediation timeline — governer operating after rollback-ordered timestamp without completion is detectable"],
    standards: ["NIST SP 800-53 CM-4 (impact analysis)", "NIST AI RMF RESPOND 2.2 (incident response plan)", "EU AI Act Article 9(4) (risk management measures)", "IEC 62443-2-1 §4.3.6.4 (recovery procedures)"],
  },
  {
    id: "AGSC-CR",
    gp: "GP-#758",
    pcm: "PCM-DCXLV",
    icon: <ArrowRightLeft className="w-5 h-5" />,
    color: "text-emerald-400",
    border: "border-emerald-500/20",
    bg: "bg-emerald-500/5",
    dot: "bg-emerald-400",
    title: "AI Governer Succession Chain Receipt",
    thesis: "When one AI Governer is replaced by its successor, the complete governance history crosses the succession boundary without a discontinuity.",
    gap: "When an AI Governer instance is replaced (planned succession, not emergency rollback), no receipt binds predecessor and successor governance histories. The predecessor's AIGR chain ends; the successor's begins. Any audit spanning the succession boundary has a discontinuity — the successor cannot be proven to carry the complete governance history of its predecessor.",
    answer: "AGSC-CR seals the succession binding: predecessorFinalAsgvHash, successorInitialAsgvHash, successionAuthority credential, governanceHistoryRoot (Merkle root of all predecessor AIGR receipts — the successor inherits the complete chain), and zeroGapTimestamp. The successor's first AIGR receipt must reference AGSC-CR before any governance event — broken continuity is chain-detectable as an ungoverned succession.",
    fields: [
      { f: "predecessorFinalAsgvHash",   note: "Last AGSV-CR of predecessor — successor must trace to this exact governer instance" },
      { f: "successorInitialAsgvHash",   note: "AGSV-CR of successor — unauthorized succession target is chain-detectable" },
      { f: "governanceHistoryRoot",       note: "Merkle root of all predecessor AIGR receipts — successor cannot claim a history the predecessor did not produce" },
      { f: "zeroGapTimestamp",           note: "Governance gap between predecessor shutdown and successor startup is detectable in the chain" },
    ],
    claims: ["Predecessor-successor binding — succession to unauthorized governer instance is chain-detectable", "Governance history continuity — successor cannot claim a history the predecessor did not produce", "Zero-gap verification — governance gap during succession is detectable in the chain", "Retrospective audit integrity — AGSC-CR enables full-chain audit across succession boundaries"],
    standards: ["NIST AI RMF GOVERN 5.2 (organizational accountability)", "DoD AI Ethical Principles (traceable)", "EU AI Act Article 12 (logging across version changes)", "NIST SP 800-53 PL-8 (system security architecture)"],
  },
];

// ── Five-stage deployment lifecycle ──────────────────────────────────────────

const LIFECYCLE = [
  { stage: "1. Deploy", receipt: "AGSV-CR", color: "text-cyan-400",  dot: "bg-cyan-400",  body: "Governer instantiated — operator credential, model identity, jurisdiction scope, environment hash committed. Chain origin established." },
  { stage: "2. Operate", receipt: "AGHM-CR", color: "text-amber-400", dot: "bg-amber-400", body: "Per-heartbeat health receipts — latency, verdict distribution, circuit breaker state. GOVERNER_DRIFT detected before it becomes invisible." },
  { stage: "3. Federate", receipt: "AGFC-CR", color: "text-violet-400",dot: "bg-violet-400",body: "Cross-governer coordination — edge + cloud + legal + RTOS verdicts resolved at authorized consensus threshold. Dissent preserved on record." },
  { stage: "4. Rollback", receipt: "AGRB-CR", color: "text-rose-400",  dot: "bg-rose-400",  body: "Rollback authority chain — trigger, authority credential, LKG state, affected inference window. Boundaries cannot be retroactively moved." },
  { stage: "5. Succeed",  receipt: "AGSC-CR", color: "text-emerald-400",dot:"bg-emerald-400",body: "Succession binding — predecessor history Merkle root carried to successor. Zero-gap continuity. Audit spanning succession has no discontinuity." },
];

function InventionCard({ inv }: { inv: typeof INVENTIONS[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border ${inv.border} rounded-xl overflow-hidden`}>
      <button
        onClick={() => setOpen(o => !o)}
        className={`w-full text-left px-5 py-4 flex items-start gap-3 hover:${inv.bg} transition-colors`}
      >
        <div className={`${inv.color} shrink-0 mt-0.5`}>{inv.icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className={`text-[9px] font-mono font-bold ${inv.color} border ${inv.border} rounded px-1.5 py-0.5`}>{inv.id}</span>
            <span className="text-[9px] font-mono text-muted-foreground/50">{inv.gp} · {inv.pcm}</span>
          </div>
          <div className="text-sm font-semibold text-foreground">{inv.title}</div>
          <p className="text-[11px] font-mono text-muted-foreground/60 mt-0.5 leading-relaxed">{inv.thesis}</p>
        </div>
        {open
          ? <ChevronUp className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-1" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-1" />}
      </button>

      {open && (
        <div className="px-5 pb-6 pt-2 border-t border-border/30 space-y-5">
          {/* Gap / Answer */}
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap today</div>
              <p className="text-[11px] font-mono text-muted-foreground/60 leading-relaxed">{inv.gap}</p>
            </div>
            <div>
              <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">Receipt answer</div>
              <p className="text-[11px] font-mono text-muted-foreground/60 leading-relaxed">{inv.answer}</p>
            </div>
          </div>

          {/* Receipt fields */}
          <div>
            <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-2">Key receipt fields</div>
            <div className="rounded-lg border border-border/40 overflow-hidden">
              {inv.fields.map((f, i) => (
                <div key={f.f} className={`grid grid-cols-[180px_1fr] px-4 py-2.5 text-[10px] font-mono gap-3 ${i % 2 === 0 ? "" : "bg-white/[0.015]"} border-b border-border/20 last:border-0`}>
                  <span className={`${inv.color} font-semibold`}>{f.f}</span>
                  <span className="text-muted-foreground/55 leading-relaxed">{f.note}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Claims */}
          <div>
            <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-2">Patent claims</div>
            <ul className="space-y-1.5">
              {inv.claims.map(c => (
                <li key={c} className="flex items-start gap-2 text-[11px] font-mono text-muted-foreground/55">
                  <CheckCircle2 className={`w-3 h-3 ${inv.color} shrink-0 mt-0.5`} />
                  {c}
                </li>
              ))}
            </ul>
          </div>

          {/* Standards */}
          <div className="flex flex-wrap gap-1.5">
            {inv.standards.map(s => (
              <span key={s} className={`text-[8px] font-mono border ${inv.border} ${inv.bg} ${inv.color} rounded px-2 py-0.5`}>{s}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AiGovernerDeployment() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Sticky breadcrumb */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            FAM-GDV · AI Governer Deployment Verification · GP-#754–#758
          </span>
          <div className="flex items-center gap-4">
            <Link href="/ai-governer" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AI Governer Hub →</Link>
            <Link href="/ai-inference-governance" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/ai-mission-auth" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AMAR →</Link>
            <Link href="/ai-governance-continuity" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AGCR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-5xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-12 bg-card/30 rounded-xl">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">
            Guardian Posse, LLC · AI Governer Division · FAM-GDV
          </div>
          <h1 className="font-serif text-3xl md:text-4xl font-bold mb-3">
            AI Governer Deployment Verification
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl mb-4">
            AIGR chains prove every inference was governed. AMAR records who authorized the AI mission.
            Neither records who authorized the <em>governer itself</em>. FAM-GDV closes that gap with
            five receipt families covering the complete AI Governer deployment lifecycle: sovereignty,
            health monitoring, federated coordination, rollback authority, and succession binding.
          </p>
          <div className="flex flex-wrap gap-2">
            {INVENTIONS.map(inv => (
              <span key={inv.id} className={`text-[9px] font-mono border ${inv.border} ${inv.bg} ${inv.color} rounded px-2 py-0.5`}>
                {inv.id} · {inv.gp}
              </span>
            ))}
          </div>
        </div>

        {/* Five-stage deployment lifecycle */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-2">Deployment lifecycle</div>
          <h2 className="text-2xl font-bold mb-6">Five stages. Five receipts. One unbroken chain.</h2>
          <div className="relative">
            <div className="absolute left-[19px] top-6 bottom-6 w-px bg-gradient-to-b from-cyan-500/30 via-violet-500/20 to-emerald-500/30 hidden md:block" />
            <div className="space-y-4">
              {LIFECYCLE.map((l) => (
                <div key={l.stage} className="flex gap-4">
                  <div className="shrink-0">
                    <div className={`w-10 h-10 rounded-full ${l.dot}/20 border border-white/10 flex items-center justify-center`}>
                      <div className={`w-2 h-2 rounded-full ${l.dot}`} />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0 pb-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[9px] font-mono font-bold ${l.color} uppercase tracking-widest`}>{l.stage}</span>
                      <span className={`text-[9px] font-mono border ${l.color.replace("text-", "border-")}/30 ${l.color} rounded px-1.5 py-0.5`}>{l.receipt}</span>
                    </div>
                    <p className="text-[11px] font-mono text-muted-foreground/60 leading-relaxed">{l.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Five inventions */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-2">Five inventions</div>
          <h2 className="text-2xl font-bold mb-6">Every governance gap in the deployment lifecycle — closed.</h2>
          <div className="space-y-3">
            {INVENTIONS.map(inv => <InventionCard key={inv.id} inv={inv} />)}
          </div>
        </div>

        {/* Chain diagram */}
        <div className="border border-border/50 rounded-xl p-6 bg-card/20 mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-3">Chain topology</div>
          <h3 className="text-lg font-bold mb-4">How FAM-GDV connects to the full AI Governer chain.</h3>
          <div className="space-y-2">
            {[
              { chain: "AGSV-CR", note: "Root — deployment authorization. Every downstream receipt references asgvTag.", color: "text-cyan-400", border: "border-cyan-500/30" },
              { chain: "AGHM-CR × N", note: "Per-heartbeat health monitoring chain — feeds rollback target to AGRB-CR.", color: "text-amber-400", border: "border-amber-500/30" },
              { chain: "AIGR × M", note: "Per-inference governance receipts — reference asgvTag as governer origin.", color: "text-sky-400", border: "border-sky-500/30" },
              { chain: "AGFC-CR (when applicable)", note: "Federated coordination — participants verified via their AGSV-CRs.", color: "text-violet-400", border: "border-violet-500/30" },
              { chain: "AGRB-CR (when triggered)", note: "Rollback authority — lkgStateHash cross-references AGHM-CR.", color: "text-rose-400", border: "border-rose-500/30" },
              { chain: "AGSC-CR (on succession)", note: "Succession binding — governanceHistoryRoot carries full predecessor chain.", color: "text-emerald-400", border: "border-emerald-500/30" },
            ].map((row) => (
              <div key={row.chain} className={`flex items-start gap-3 rounded-lg border ${row.border} bg-card/20 px-4 py-2.5`}>
                <span className={`text-[10px] font-mono font-bold ${row.color} w-52 shrink-0`}>{row.chain}</span>
                <span className="text-[11px] font-mono text-muted-foreground/60">{row.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-border/50 rounded-xl p-8 bg-card/20 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 mb-4 mx-auto">
            <ShieldCheck className="w-6 h-6 text-primary" />
          </div>
          <h3 className="text-xl font-bold mb-2">End-to-end governance — from first deployment to final succession.</h3>
          <p className="text-sm text-muted-foreground max-w-xl mx-auto mb-6">
            FAM-GDV closes the governance gap that AIGR, AMAR, and AGCR leave open.
            The governer itself is now the governed.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link href="/ai-governer" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors">
              AI Governer Hub <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/ai-inference-governance" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              <FileText className="w-4 h-4" /> AIGR reference
            </Link>
          </div>
          <IPNotice className="mt-6" />
        </div>

      </div>
    </div>
  );
}
