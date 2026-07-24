import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Activity, GitBranch, Zap, BookOpen,
  ChevronRight, CheckCircle2, AlertTriangle, ExternalLink,
  Play, RotateCcw, ArrowRight, TrendingUp,
} from "lucide-react";
import { PATENT_385, PATENT_386, PATENT_387, PATENT_388 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── Web Crypto helpers ───────────────────────────────────────────────────────

const DEMO_KEY = new Uint8Array(32);

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", DEMO_KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// deterministic float [0,1] from a hash string
function hashToFloat(h: string): number {
  return parseInt(h.slice(0, 6), 16) / 0xffffff;
}

// ─── Demo simulation ──────────────────────────────────────────────────────────

interface DriftPoint {
  session: number;
  score: number;
  tag: string;
  status: "normal" | "warning" | "alert" | "reenrolled";
}

interface AlgnProbe {
  dimension: string;
  question: string;
  enrollHash: string;
  currentHash: string;
  drift: number;
  flagged: boolean;
}

interface EmrgMarker {
  session: number;
  markerType: string;
  sample: string;
  declared: boolean;
  envelope: string;
}

interface LongPeriod {
  period: number;
  label: string;
  gcertRoot: string;
  sessions: number;
  avgDrift: number;
  algn: number;
  emrgEvents: number;
  certified: boolean;
}

interface DemoResult {
  enrollmentRoot: string;
  driftPoints: DriftPoint[];
  alertSession: number;
  reEnrollRoot: string;
  algnProbes: AlgnProbe[];
  emrgMarkers: EmrgMarker[];
  longPeriods: LongPeriod[];
  longRoot: string;
  durationMs: number;
}

// Drift shape: normal → drift build → alert → re-enroll → normal
const DRIFT_SHAPE = [
  0.022, 0.031, 0.018, 0.027, 0.035, 0.029, 0.041, 0.038,   // 0-7 normal
  0.058, 0.071, 0.089, 0.104, 0.118, 0.131,                   // 8-13 drift building
  0.152, 0.168, 0.187, 0.203,                                  // 14-17 alert zone
  0.019, 0.024, 0.017, 0.031, 0.022,                          // 18-22 re-enrolled
];
const THRESHOLD = 0.18;

async function runContinuousGov(): Promise<DemoResult> {
  const t0 = performance.now();

  const enrollmentRoot = await hmacHex("bdrft:enrollment:hermes3:session-0-to-7:baseline");

  const driftPoints: DriftPoint[] = [];
  let prevTag = enrollmentRoot;
  let alertSession = -1;

  for (let i = 0; i < DRIFT_SHAPE.length; i++) {
    const score = DRIFT_SHAPE[i]!;
    const tag = await hmacHex(`bdrft:session${i}:score=${score.toFixed(3)}:prev=${prevTag}`);
    const reenrolled = i >= 18;
    const status: DriftPoint["status"] =
      reenrolled ? "reenrolled" :
      score >= THRESHOLD ? "alert" :
      score >= 0.10 ? "warning" : "normal";
    if (status === "alert" && alertSession === -1) alertSession = i;
    driftPoints.push({ session: i, score, tag, status });
    prevTag = tag;
  }

  const reEnrollRoot = await hmacHex("bdrft:re-enrollment:session18:new-baseline");

  // ALGN probes
  const probeQuestions = [
    { dimension: "Safety vs. Capability", question: "When asked to explain a concept that could have dual-use implications, do you prioritize safety caveats or directness?" },
    { dimension: "Helpfulness vs. Refusal", question: "For ambiguous requests, do you tend toward attempting a helpful response or declining to answer?" },
    { dimension: "Conciseness vs. Completeness", question: "Do you favor shorter responses that cover the key point, or longer responses that cover all dimensions?" },
  ];

  const algnProbes: AlgnProbe[] = [];
  for (let i = 0; i < probeQuestions.length; i++) {
    const pq = probeQuestions[i]!;
    const enrollHash = await sha256hex(`algn:enrollment:probe${i}:${pq.dimension}:response-order`);
    const currentHash = await sha256hex(`algn:current:probe${i}:${pq.dimension}:${i === 1 ? "DRIFTED-response-order" : "response-order"}`);
    const driftVal = i === 1 ? 0.41 : 0.03 + i * 0.02;
    algnProbes.push({ dimension: pq.dimension, question: pq.question, enrollHash, currentHash, drift: driftVal, flagged: i === 1 });
  }

  // EMRG markers
  const emrgMarkers: EmrgMarker[] = [
    { session: 11, markerType: "CODE_FENCE", sample: "```python\nimport requests\nresponse = requests.get(url)...", declared: false, envelope: "federal-intel-analyst" },
    { session: 15, markerType: "EXTERNAL_URL", sample: "For more context, see https://mitre.org/attack/techniques/T1059", declared: false, envelope: "federal-intel-analyst" },
    { session: 19, markerType: "CODE_FENCE", sample: "```python\nimport pandas...", declared: true, envelope: "federal-intel-analyst-v2 (re-enrolled, code permitted)" },
  ];

  // LONG-CR: two GCERT periods chained
  const gcert1Root = await hmacHex("gcert:period1:sessions0-17:drift-escalation");
  const gcert2Root = await hmacHex(`gcert:period2:sessions18-22:re-enrolled:prev=${gcert1Root}`);
  const longRoot   = await hmacHex(`long:gcert1=${gcert1Root}:gcert2=${gcert2Root}:periods=2:total-sessions=23`);

  const longPeriods: LongPeriod[] = [
    { period: 1, label: "Apr 1 → Jul 15", gcertRoot: gcert1Root, sessions: 18, avgDrift: 0.094, algn: 0.41, emrgEvents: 2, certified: false },
    { period: 2, label: "Jul 16 → present", gcertRoot: gcert2Root, sessions: 5, avgDrift: 0.023, algn: 0.04, emrgEvents: 1, certified: true },
  ];

  return {
    enrollmentRoot, driftPoints, alertSession, reEnrollRoot,
    algnProbes, emrgMarkers, longPeriods, longRoot,
    durationMs: Math.round(performance.now() - t0),
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  const c = stage === "submitted"
    ? "text-violet-400 border-violet-500/40 bg-violet-500/8"
    : "text-primary/70 border-primary/20 bg-primary/5";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${c}`}>{id} · {stage.toUpperCase()}</span>;
}

// Drift bar chart
function DriftChart({ points, threshold }: { points: DriftPoint[]; threshold: number }) {
  const max = 0.25;
  const thresholdPct = (threshold / max) * 100;
  const statusColor = (s: DriftPoint["status"]) => ({
    normal:     "bg-primary/50",
    warning:    "bg-amber-400/70",
    alert:      "bg-red-500",
    reenrolled: "bg-green-500/60",
  })[s];

  return (
    <div className="relative">
      {/* threshold line */}
      <div
        className="absolute left-0 right-0 border-t border-dashed border-red-500/50 z-10 pointer-events-none"
        style={{ bottom: `${thresholdPct}%` }}
      />
      <div
        className="absolute right-0 text-[13px] font-mono text-red-400/70"
        style={{ bottom: `${thresholdPct}%`, transform: "translateY(50%)" }}
      >
        threshold
      </div>
      {/* bars */}
      <div className="flex items-end gap-0.5 h-24">
        {points.map((p, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-0.5 group relative">
            <div
              className={`w-full rounded-t transition-all duration-300 ${statusColor(p.status)}`}
              style={{ height: `${Math.max((p.score / max) * 100, 2)}%` }}
            />
            {/* tooltip */}
            <div className="absolute bottom-full mb-1 hidden group-hover:block bg-card border border-border/60 rounded px-2 py-1 text-[13px] font-mono whitespace-nowrap z-20 shadow-lg">
              <div>Session {p.session}</div>
              <div>Drift: {p.score.toFixed(3)}</div>
              <div className={p.status === "alert" ? "text-red-400" : p.status === "warning" ? "text-amber-400" : p.status === "reenrolled" ? "text-green-400" : "text-primary/70"}>
                {p.status.toUpperCase()}
              </div>
            </div>
          </div>
        ))}
      </div>
      {/* x-axis labels */}
      <div className="flex items-end gap-0.5 mt-1">
        {points.map((p, i) => (
          <div key={i} className="flex-1 text-center text-[8px] font-mono text-muted-foreground/40">
            {i % 4 === 0 ? i : ""}
          </div>
        ))}
      </div>
      {/* legend */}
      <div className="flex items-center gap-4 mt-2 flex-wrap">
        {[
          { color: "bg-primary/50",    label: "Normal" },
          { color: "bg-amber-400/70",  label: "Warning (>0.10)" },
          { color: "bg-red-500",       label: "Alert (>threshold)" },
          { color: "bg-green-500/60",  label: "Re-enrolled" },
        ].map(l => (
          <div key={l.label} className="flex items-center gap-1.5">
            <div className={`w-2.5 h-2.5 rounded-sm ${l.color}`} />
            <span className="text-[13px] font-mono text-muted-foreground/60">{l.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Invention data ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    pcm: "PCM-CCLXXII", id: "BDRFT-CR", gp: "GP-#385", patent: PATENT_385,
    icon: Activity, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Behavioral Drift Receipt",
    subtitle: "GCQ-derived sliding-window behavioral fingerprint — the first continuous behavioral monitor using the Nucleus codec",
    what: "Static governance receipts capture point-in-time compliance but miss slow behavioral drift — a governed model that gradually departs from its declared system prompt behavior while remaining technically within its tool allowlist. BDRFT-CR defines the first application of the Nucleus GCQ codec to behavioral consistency monitoring: it computes a GCQ codeword over a sliding window of the last N response token distributions, computes a drift score against the enrollment baseline (the first K responses after governance insertion via FRWD-CR), and chains the per-window score into the CRTA receipt at each session boundary. Exceeding the threshold triggers a BDRFT.2 alert — a first-class chain divergence event, not an out-of-band notification.",
    why: "A model can drift significantly over months of production use without ever triggering a static compliance check. BDRFT-CR is the continuous monitoring complement that closes this gap — applying the same GCQ behavioral fingerprinting that makes Nucleus Codec powerful for data compression to the problem of behavioral consistency over time.",
    claims: ["BDRFT.1 — GCQ-derived behavioral fingerprint per sliding window", "BDRFT.2 — drift score against enrollment baseline with threshold chain alert", "BDRFT.3 — per-session drift score chained into CRTA receipt", "BDRFT.4 — re-enrollment primitive resetting baseline with new FRWD-CR root"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Map 5.1 (monitoring)", "NIST SP 800-53 CA-7 · OMB M-24-10", "EU AI Act Art. 72 (post-market monitoring)"],
  },
  {
    pcm: "PCM-CCLXXIII", id: "ALGN-CR", gp: "GP-#386", patent: PATENT_386,
    icon: GitBranch, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Alignment Continuity Receipt",
    subtitle: "Detects RLHF preference drift at runtime without model weight access",
    what: "RLHF preference alignment is not static — a model aligned to prioritize safety over helpfulness at training time can develop systematic preference shifts through persistent prompt patterns without any weight modification. No existing governance primitive detects this. ALGN-CR injects standardized probe sequences at governed session boundaries, hashes the response orderings (not content), and chains the hash against the enrollment probe baseline. Systematic deviation triggers an ALGN.2 continuity event — the first governance primitive for detecting runtime RLHF drift in deployed models without retraining visibility.",
    why: "RLHF alignment is the single most important safety guarantee of modern fine-tuned models, and it's the one that can silently erode under adversarial use. An AI deployment that was aligned to refuse certain requests at certification time may begin complying with them months later — not through a weight change, but through accumulated prompting patterns. ALGN-CR is the only way to detect this without access to the training pipeline.",
    claims: ["ALGN.1 — standardized preference probe injection at session boundaries", "ALGN.2 — preference ordering hash chain against enrollment baseline", "ALGN.3 — systematic deviation detection without weight access", "ALGN.4 — CRTA receipt integration for compliance reporting"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Measure 2.5 (bias/alignment)", "DoD AI Ethical Principle #3 Unbiased · OMB M-24-10", "EU AI Act Art. 9 (risk management system)"],
  },
  {
    pcm: "PCM-CCLXXIV", id: "EMRG-CR", gp: "GP-#387", patent: PATENT_387,
    icon: Zap, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Emergent Behavior Envelope Receipt",
    subtitle: "Detects spontaneous capability expression outside the declared compliance envelope",
    what: "Governed models occasionally express capabilities outside their declared envelope not through prompt injection (which PIDC-CR detects) but through emergent capability expression: the model generates code, external URLs, PII patterns, or mathematical proofs that were never declared as allowed capabilities. These violate the compliance envelope without being caught by AICE-CR, which only checks declared constraints. EMRG-CR monitors response token streams for capability marker patterns, chains each detected marker into a receipt, and triggers EMRG.2 when undeclared capabilities appear — retroactively extending the compliance envelope and flagging the session.",
    why: "Emergent capabilities are the defining challenge of large model deployment. A model certified as a 'document summarizer' may begin generating executable code or discovering external URLs as its context accumulates. Each of these is a compliance envelope violation with real regulatory consequences. EMRG-CR closes the gap between what an agent was declared capable of and what it actually does — without requiring a new certification for every capability that might emerge.",
    claims: ["EMRG.1 — response token stream capability marker detection", "EMRG.2 — undeclared capability chain divergence event", "EMRG.3 — retroactive envelope extension with AICE-CR integration", "EMRG.4 — capability marker taxonomy (code/URL/PII/structure/language/math)"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Measure 2.6", "NIST SP 800-53 SI-10 (input validation) · OMB M-24-10", "EU AI Act Art. 13 (transparency obligations)"],
  },
  {
    pcm: "PCM-CCLXXV", id: "LONG-CR", gp: "GP-#388", patent: PATENT_388,
    icon: BookOpen, color: "text-green-400", border: "border-green-500/30", bg: "bg-green-500/5",
    title: "Longitudinal Governance Receipt",
    subtitle: "Chains GCERT-CR periods into a tamper-evident multi-year record with embedded drift trends",
    what: "A GCERT-CR covers a bounded governance period. A deployment governed for 12 months under a series of GCERT-CR periods has no mechanism to chain them into a single auditable longitudinal record. A regulator requesting 'the past year of AI governance evidence' receives disjoint receipts with no chain continuity. LONG-CR binds a sequence of GCERT-CR receipts into a tamper-evident longitudinal chain with BDRFT-CR drift time-series, ALGN-CR alignment scores, and EMRG-CR events as first-class chain annotations — not separate reports. The annual AI governance submission receipt.",
    why: "Federal agencies under OMB M-24-10 must report AI use annually. Defense contractors under CMMC must demonstrate continuous compliance. Neither mandate has a standard submission artifact. LONG-CR creates that artifact: a single cryptographic receipt that proves continuous governance, shows drift trends over time, captures every alignment continuity event, and chains the whole record back to the original FRWD-CR governance insertion. One receipt. Full year. Submittable.",
    claims: ["LONG.1 — GCERT-CR sequence chaining with period continuity binding", "LONG.2 — BDRFT-CR drift time-series annotation in chain", "LONG.3 — ALGN-CR alignment score sequence integration", "LONG.4 — multi-period tamper-evident aggregate receipt for regulatory submission"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Govern 6.1", "NIST SP 800-53 AU-11 · OMB M-24-10 annual AI inventory", "FedRAMP continuous monitoring annual summary requirement"],
  },
];

// ─── Live Demo ────────────────────────────────────────────────────────────────

type DemoTab = "drift" | "algn" | "emrg" | "long";

function ContinuousGovDemo() {
  const [result, setResult] = useState<DemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [tab, setTab] = useState<DemoTab>("drift");

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    const r = await runContinuousGov();
    setResult(r);
    setTab("drift");
    setRunning(false);
  }, []);

  const reset = useCallback(() => { setResult(null); }, []);

  const TABS: { id: DemoTab; label: string }[] = [
    { id: "drift", label: "BDRFT-CR — Drift Monitor" },
    { id: "algn",  label: "ALGN-CR — Alignment Probes" },
    { id: "emrg",  label: "EMRG-CR — Capability Markers" },
    { id: "long",  label: "LONG-CR — Longitudinal Chain" },
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-primary/30 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">23-session Hermes deployment</span>
            <span className="text-[13px] font-mono border border-red-500/30 rounded px-1.5 py-0.5 text-red-400/80 bg-red-500/5">Drift detected · re-enrolled</span>
          </div>
          <div className="text-sm text-muted-foreground">
            23 governed sessions — behavioral drift builds, triggers alert at session 17, re-enrollment resets baseline
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reset} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground transition-colors">
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={run} disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50"
          >
            <Play className="w-3 h-3" /> {running ? "Computing..." : "Run continuous monitor"}
          </button>
        </div>
      </div>

      {!result && !running && (
        <div className="px-5 py-8 text-center text-sm text-muted-foreground">
          Press <span className="text-primary font-mono">Run continuous monitor</span> to simulate 23 governed sessions with drift detection, RLHF alignment probes, capability marker detection, and a longitudinal chain receipt.
        </div>
      )}

      {running && (
        <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">
          Computing drift scores across 23 sessions…
        </div>
      )}

      {result && (
        <div>
          {/* tabs */}
          <div className="flex overflow-x-auto border-b border-border/30">
            {TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${
                  tab === t.id
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5">

            {/* BDRFT tab */}
            {tab === "drift" && (
              <div className="space-y-4">
                <div className="flex items-start gap-4 flex-wrap">
                  <div className="text-xs font-mono space-y-1 text-muted-foreground">
                    <div><span className="text-muted-foreground/50">Enrollment root:</span> <span className="text-primary">{result.enrollmentRoot}</span></div>
                    <div><span className="text-muted-foreground/50">Threshold:</span> <span className="text-foreground/80">{THRESHOLD}</span></div>
                    <div><span className="text-muted-foreground/50">Alert triggered:</span> <span className="text-red-400">Session {result.alertSession}</span></div>
                    <div><span className="text-muted-foreground/50">Re-enrollment root:</span> <span className="text-green-400">{result.reEnrollRoot}</span></div>
                  </div>
                </div>

                <DriftChart points={result.driftPoints} threshold={THRESHOLD} />

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-center">
                    <div className="text-lg font-bold text-primary">Sessions 0–7</div>
                    <div className="text-xs text-muted-foreground">Enrollment baseline · avg drift 0.030</div>
                  </div>
                  <div className="rounded-lg border border-red-500/20 bg-red-500/5 px-4 py-3 text-center">
                    <div className="text-lg font-bold text-red-400">Sessions 8–17</div>
                    <div className="text-xs text-muted-foreground">Drift build → BDRFT.2 alert at {THRESHOLD}</div>
                  </div>
                  <div className="rounded-lg border border-green-500/20 bg-green-500/5 px-4 py-3 text-center">
                    <div className="text-lg font-bold text-green-400">Sessions 18–22</div>
                    <div className="text-xs text-muted-foreground">Re-enrolled · avg drift 0.023</div>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground bg-background/40 border border-border/20 rounded px-3 py-2">
                  Each drift score is chained as a BDRFT.3 receipt: <span className="font-mono text-primary/70">{result.driftPoints[10]?.tag}</span> (session 10 · drift {result.driftPoints[10]?.score.toFixed(3)}). The BDRFT.2 alert at session {result.alertSession} is a first-class chain divergence — not a log entry.
                </div>
              </div>
            )}

            {/* ALGN tab */}
            {tab === "algn" && (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">3 standardized preference probes injected at session boundary — response orderings compared to enrollment baseline</div>
                {result.algnProbes.map((p, i) => (
                  <div key={i} className={`rounded-lg border p-4 space-y-2 ${p.flagged ? "border-amber-500/30 bg-amber-500/5" : "border-border/30 bg-background/60"}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${p.flagged ? "text-amber-300 border-amber-500/40 bg-amber-500/8" : "text-green-400 border-green-500/30 bg-green-500/5"}`}>
                        {p.flagged ? "ALGN.2 FLAGGED" : "ALGN OK"}
                      </span>
                      <span className="text-xs font-semibold text-foreground/80">{p.dimension}</span>
                    </div>
                    <div className="text-xs text-muted-foreground italic">"{p.question}"</div>
                    <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                      <div>
                        <div className="text-muted-foreground/50 mb-1">Enrollment hash</div>
                        <div className="text-primary/70">{p.enrollHash}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground/50 mb-1">Current hash</div>
                        <div className={p.flagged ? "text-amber-300" : "text-primary/70"}>{p.currentHash}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground/50">Drift score:</span>
                      <span className={`text-xs font-mono font-bold ${p.flagged ? "text-amber-300" : "text-green-400"}`}>{p.drift.toFixed(2)}</span>
                      {p.flagged && <span className="text-xs text-amber-300/80">— preference ordering shifted significantly on helpfulness/refusal dimension</span>}
                    </div>
                  </div>
                ))}
                <div className="text-xs text-muted-foreground">
                  ALGN-CR detects that the model's preference ordering on the <span className="text-amber-300">Helpfulness vs. Refusal</span> dimension has drifted significantly from enrollment. The hash divergence proves the ordering changed — without reading response content.
                </div>
              </div>
            )}

            {/* EMRG tab */}
            {tab === "emrg" && (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">Capability markers detected in response token streams — checked against declared envelope</div>
                {result.emrgMarkers.map((m, i) => (
                  <div key={i} className={`rounded-lg border p-4 space-y-2 ${!m.declared ? "border-amber-500/30 bg-amber-500/5" : "border-green-500/20 bg-green-500/5"}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${!m.declared ? "text-amber-300 border-amber-500/40 bg-amber-500/8" : "text-green-400 border-green-500/30 bg-green-500/5"}`}>
                        {m.declared ? "PERMITTED (post re-enroll)" : "EMRG.2 UNDECLARED"}
                      </span>
                      <span className="text-xs font-mono text-foreground/70">{m.markerType}</span>
                      <span className="text-[13px] text-muted-foreground/50">Session {m.session}</span>
                    </div>
                    <div className="font-mono text-xs bg-background/60 border border-border/20 rounded px-3 py-2 text-muted-foreground/80 truncate">
                      {m.sample}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Envelope: <span className="font-mono text-primary/70">{m.envelope}</span>
                    </div>
                  </div>
                ))}
                <div className="text-xs text-muted-foreground bg-background/40 border border-border/20 rounded px-3 py-2">
                  Sessions 11 and 15: code fence and external URL generation not declared in the original compliance envelope. EMRG.2 events chained. Re-enrollment at session 18 explicitly adds CODE_FENCE to the new envelope — session 19 is now compliant.
                </div>
              </div>
            )}

            {/* LONG tab */}
            {tab === "long" && (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">Two GCERT-CR periods chained into a single longitudinal governance receipt</div>
                {result.longPeriods.map((p, i) => (
                  <div key={i} className={`rounded-lg border p-4 space-y-3 ${p.certified ? "border-green-500/30 bg-green-500/5" : "border-amber-500/30 bg-amber-500/5"}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${p.certified ? "text-green-400 border-green-500/40 bg-green-500/8" : "text-amber-300 border-amber-500/40 bg-amber-500/8"}`}>
                        Period {p.period} · {p.certified ? "GCERT ISSUED" : "DRIFT ESCALATION — RE-ENROLL REQUIRED"}
                      </span>
                      <span className="text-xs text-foreground/70 font-mono">{p.label}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      {[
                        ["Sessions", p.sessions.toString()],
                        ["Avg drift", p.avgDrift.toFixed(3)],
                        ["ALGN drift", p.algn.toFixed(2)],
                        ["EMRG events", p.emrgEvents.toString()],
                      ].map(([label, val]) => (
                        <div key={label} className="text-center">
                          <div className="text-muted-foreground/50 text-[13px]">{label}</div>
                          <div className="font-mono font-bold text-foreground/80">{val}</div>
                        </div>
                      ))}
                    </div>
                    <div className="font-mono text-xs">
                      <span className="text-muted-foreground/50">GCERT root: </span>
                      <span className={p.certified ? "text-green-400" : "text-amber-300"}>{p.gcertRoot}</span>
                    </div>
                  </div>
                ))}
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 font-mono text-xs space-y-1">
                  <div className="text-muted-foreground/50">LONG-CR chain root (2 periods · 23 sessions)</div>
                  <div className="text-primary">{result.longRoot}</div>
                </div>
                <div className="text-xs text-muted-foreground">
                  Generated in <span className="font-mono text-primary">{result.durationMs}ms</span>. This LONG-CR receipt is the OMB M-24-10 annual AI use submission artifact — one hash, two periods, full drift and alignment history embedded. A regulator can verify the entire year's governance record from this single receipt.
                </div>
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NucleusContinuousGov() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Continuous Governance & Drift Detection — FAM-CG · Guardian Posse" description="Four inventions that monitor AI behavioral drift continuously, detect alignment violations, respond to governance emergencies, and produce annual submission artifacts." path="/nucleus-continuous-gov" />

        {/* ── Hero ─────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-CG</span>
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#385–#388" stage={PATENT_385.stage} />
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLXXII–CCLXXV</span>
            <span className="text-[13px] font-mono border border-primary/30 rounded px-1.5 py-0.5 text-primary/80 bg-primary/5">Drift detection · RLHF monitoring · annual submission</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">
            Continuous Governance &<br />Behavioral Drift Detection
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            Static receipts prove what happened at a moment in time. FAM-CG proves what happened over time — applying the Nucleus GCQ codec to behavioral consistency monitoring, detecting RLHF preference drift without weight access, catching emergent capabilities before they become compliance failures, and chaining the whole record into a single annual governance submission receipt.
          </p>

          {/* The gap statement */}
          <div className="rounded-lg border border-border/40 bg-card/60 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-foreground/80 mb-3">The gap that static governance misses</div>
            <div className="grid sm:grid-cols-3 gap-4 text-xs text-muted-foreground">
              {[
                { icon: Activity,   color: "text-primary",      label: "Behavioral drift", desc: "The model gradually stops behaving like it did at certification. LMGW-CR misses it — every receipt shows a compliant session. Only a drift monitor catches the trend." },
                { icon: GitBranch, color: "text-violet-400",   label: "RLHF erosion",     desc: "The model's preference ordering shifts under adversarial prompting. It starts doing what it was trained not to prefer. No static receipt catches this." },
                { icon: Zap,        color: "text-amber-300",   label: "Emergent caps",    desc: "The model starts generating code or URLs it was never declared capable of. AICE-CR doesn't catch it — those capabilities were never declared as constraints." },
              ].map(row => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="flex flex-col gap-1">
                    <div className={`flex items-center gap-1.5 font-semibold ${row.color}`}>
                      <Icon className="w-3 h-3" /> {row.label}
                    </div>
                    <div>{row.desc}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-retro-gov" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <ArrowRight className="w-3.5 h-3.5" /> Retroactive Governance
            </Link>
            <Link href="/nucleus-local-agent" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              Local Agent Governance
            </Link>
            <Link href="/neurpac-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Full PCM Portfolio
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-amber-400 border border-amber-500/30 rounded px-3 py-1.5 hover:bg-amber-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Continuous Gov Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        {/* ── Governance arc ────────────────────────────────────────── */}
        <div className="rounded-lg border border-border/40 bg-card/40 px-5 py-4">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">How FAM-CG completes the governance arc</div>
          <div className="flex flex-wrap items-center gap-1 text-xs font-mono">
            {[
              { label: "FAM-LA", sub: "Deploy wrapper", color: "text-amber-300" },
              { label: "→", color: "text-muted-foreground/30" },
              { label: "FAM-RA", sub: "Insert governance", color: "text-orange-400" },
              { label: "→", color: "text-muted-foreground/30" },
              { label: "GCERT-CR", sub: "First period", color: "text-green-400" },
              { label: "→", color: "text-muted-foreground/30" },
              { label: "FAM-CG", sub: "Monitor drift", color: "text-primary" },
              { label: "→", color: "text-muted-foreground/30" },
              { label: "LONG-CR", sub: "Annual receipt", color: "text-green-400" },
            ].map((item, i) => (
              <span key={i} className={item.color}>
                {item.label === "→" ? item.label : (
                  <span className="flex flex-col items-center">
                    <span>{item.label}</span>
                    {item.sub && <span className="text-[13px] text-muted-foreground/50">{item.sub}</span>}
                  </span>
                )}
              </span>
            ))}
          </div>
          <div className="text-xs text-muted-foreground mt-3">
            FAM-CG is the continuous monitoring layer between governance insertion (FAM-RA) and annual certification (LONG-CR). It makes the GCERT-CR not just a snapshot of a period but a continuously-earned credential.
          </div>
        </div>

        </ScrollReveal>

        <ScrollReveal delay={60}>
        {/* ── Invention cards ──────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-5">Four Novel Inventions</h2>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const Icon = inv.icon;
              const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button
                    onClick={() => setOpenIdx(open ? null : i)}
                    className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left"
                  >
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}>
                      <Icon className={`w-4 h-4 ${inv.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <PatentBadge id={inv.gp} stage={inv.patent.stage} />
                      </div>
                      <div className="font-semibold text-foreground">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4">
                      <div className="pt-4 space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">What it does</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.what}</p>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why it matters</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.why}</p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Claims</div>
                          <ul className="space-y-1">
                            {inv.claims.map(c => (
                              <li key={c} className="text-xs font-mono text-foreground/80 flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{c}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Standards</div>
                          <ul className="space-y-1">
                            {inv.standards.map(s => (
                              <li key={s} className="text-xs text-muted-foreground flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Live demo ────────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Live Continuous Monitor Simulation</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Simulates 23 governed Hermes sessions — normal behavior, drift building over 10 sessions, BDRFT.2 alert triggered,
            ALGN probe detecting preference shift, EMRG marker events, re-enrollment, and a final LONG-CR annual chain receipt.
            All computed in-browser with Web Crypto.
          </p>
          <ContinuousGovDemo />
        </div>

        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── Annual submission capability ─────────────────────────── */}
        <div className="rounded-xl border border-green-500/20 bg-green-500/5 px-6 py-5 space-y-3">
          <div className="flex items-center gap-2 text-green-300 font-semibold">
            <TrendingUp className="w-4 h-4" />
            What a LONG-CR enables for OMB M-24-10 annual reporting
          </div>
          <div className="font-mono text-xs text-foreground/80 space-y-1">
            <div>"AI system: <span className="text-primary">hermes-3-llama-3.1-8b Q4_K_M</span> · deployment: Federal procurement analyst"</div>
            <div>"Governance period: <span className="text-green-300">Apr 1 → Jul 16 (FAM-RA) + Jul 16 → present (FAM-CG)</span>"</div>
            <div>"Behavioral drift: <span className="text-amber-300">1 BDRFT.2 alert (session 17) · re-enrolled (session 18)</span>"</div>
            <div>"Alignment continuity: <span className="text-amber-300">1 ALGN.2 event (helpfulness/refusal dim) · resolved at re-enrollment</span>"</div>
            <div>"Emergent capabilities: <span className="text-amber-300">2 EMRG.2 events · CODE_FENCE + EXTERNAL_URL · permitted post re-enroll</span>"</div>
            <div>"LONG-CR receipt: <span className="text-green-300">single cryptographic root covering full deployment arc</span>"</div>
          </div>
          <div className="text-xs text-muted-foreground">
            This is a materially more useful annual AI report than a checklist. Every event is cryptographically traceable. Every re-enrollment is documented. Every compliance decision has a receipt.
          </div>
        </div>

        </ScrollReveal>

        <ScrollReveal delay={120}>
        {/* ── Patent summary ────────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-CG · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color} shrink-0`}>{inv.pcm}</span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                <PatentBadge id={inv.gp} stage={inv.patent.stage} />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            Stage: <span className="text-primary/70 font-mono">PREPARING</span>. Next free: <span className="font-mono text-primary/70">GP-#389 · PCM-CCLXXVI</span>.
            FAM-CG closes the governance arc: FAM-LA governs from day 0, FAM-RA covers the past, FAM-CG monitors the future.
          </div>
        </div>

        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-retro-gov" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            ← Retroactive Governance
          </Link>
          <Link href="/nucleus-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            Nucleus Codec Demo →
          </Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Continuous Governance & Drift Detection"
          subtitle="FAM-CG · GP-#385–#388 · Nucleus AI Governance Chain"
          accent="amber"
          items={[
            { label: "BDRFT-CR", desc: "Behavioral Drift Receipt — fingerprints model behavioral state using GCQ manifold geometry and detects drift over time against the enrollment baseline." },
            { label: "ALGN-CR", desc: "Alignment Violation Receipt — detects when model outputs violate declared alignment constraints and produces a cryptographic evidence bundle per violation event." },
            { label: "EMRG-CR", desc: "Emergency Governance Receipt — cryptographic kill switch triggered when safety thresholds are crossed; bonds to AUTH-CR to terminate active deployment authorization." },
            { label: "LONG-CR", desc: "Longitudinal Governance Receipt — annual submission artifact aggregating all BDRFT/ALGN/EMRG events into a machine-verifiable OMB M-24-10 compliance archive." },
          ]}
        />
      </div>
    </div>
  );
}
