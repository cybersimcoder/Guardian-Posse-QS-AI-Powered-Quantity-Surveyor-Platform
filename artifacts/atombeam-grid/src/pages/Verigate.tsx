import { useState } from "react";
import { Link } from "wouter";
import {
  makeTrack,
  verifyPayload,
  SCENARIOS,
  type EdgeTiming,
  type ScenarioKind,
} from "@workspace/verigate-edge";
import {
  verifyReceiptDigest,
  type AttestationReceipt,
  type CheckResult,
  type DeepCheckResult,
  type PayloadEnvelope,
  type UplinkMessage,
  type UplinkReason,
  type Verdict,
} from "@workspace/verigate-contract";
import { API_BASE } from "@/lib/api";

const SCENARIO_LABELS: Record<ScenarioKind, { title: string; blurb: string }> = {
  clean: {
    title: "Clean track",
    blurb: "Valid Link 16-class track, current codebook. Expected: VERIFIED.",
  },
  drifted: {
    title: "Codebook drift",
    blurb: "Unknown codebook version. Expected: CAVEATED (soft).",
  },
  corrupted: {
    title: "Silent corruption",
    blurb: "Field mutated after checksum. Expected: REJECTED (hard).",
  },
  injected: {
    title: "Codeword injection",
    blurb: "Physically impossible value. Expected: REJECTED (hard).",
  },
  incoherent: {
    title: "Cross-field incoherence",
    blurb:
      "In-range fields, impossible combination (supersonic at low altitude). Expected: CAVEATED (soft consistency).",
  },
};

const TESTBED_ARTIFACTS: { file: string; kind: string; label: string }[] = [
  {
    file: "neurpac-measurement-report.pdf",
    kind: "PDF",
    label: "Measurement report",
  },
  {
    file: "neurpac-cmmc-mapping.pdf",
    kind: "PDF",
    label: "CMMC 2.0 / NIST 800-171 mapping",
  },
  {
    file: "neurpac-telemetry.jsonl",
    kind: "JSONL",
    label: "Tamper-evident audit log",
  },
];

const VERDICT_STYLE: Record<Verdict, string> = {
  verified: "border-primary/40 bg-primary/10 text-primary",
  caveated: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/40 bg-red-500/10 text-red-300",
};

// Latency tiering: which deterministic edge tier each check belongs to.
// Tier 0 = cheap admission/structural gates; Tier 1 = semantic/physical checks.
// (Tier 2 is the deferred multi-agent core consensus, run off the hot path.)
function tierOf(checkId: string): 0 | 1 {
  return checkId.startsWith("codebook") || checkId.startsWith("schema") ? 0 : 1;
}

interface Row {
  scenario: ScenarioKind;
  payload: PayloadEnvelope;
  receipt: AttestationReceipt;
  timing: EdgeTiming;
  digestValid: boolean;
  deep?: DeepCheckResult | { error: string } | "loading";
}

function reasonFor(verdict: Verdict): UplinkReason {
  if (verdict === "rejected") return "rejected";
  if (verdict === "caveated") return "flagged";
  return "sampled";
}

export default function Verigate() {
  const [rows, setRows] = useState<Row[]>([]);

  function build(scenario: ScenarioKind): Row {
    const payload = makeTrack(scenario);
    const { receipt, timing } = verifyPayload(payload);
    return {
      scenario,
      payload,
      receipt,
      timing,
      digestValid: verifyReceiptDigest(receipt),
    };
  }

  function runAll() {
    setRows(SCENARIOS.map(build));
  }

  function runOne(scenario: ScenarioKind) {
    setRows((prev) => [build(scenario), ...prev].slice(0, 12));
  }

  async function deepCheck(idx: number) {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, deep: "loading" } : r)),
    );
    const row = rows[idx];
    const msg: UplinkMessage = {
      receipt: row.receipt,
      reason: reasonFor(row.receipt.verdict),
      payload: row.payload,
    };
    try {
      const res = await fetch(`${API_BASE}verigate/deep-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(msg),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: DeepCheckResult = await res.json();
      setRows((prev) =>
        prev.map((r, i) => (i === idx ? { ...r, deep: data } : r)),
      );
    } catch (e) {
      setRows((prev) =>
        prev.map((r, i) =>
          i === idx ? { ...r, deep: { error: (e as Error).message } } : r,
        ),
      );
    }
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              verigate
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <a
              href="https://kojie.works"
              className="hover:text-foreground transition-colors"
              data-testid="link-kojie-works"
            >
              Kojie.Works ↗
            </a>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← AtomBeam × Energration
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-5xl">
        <div className="mb-8 border border-border bg-card px-4 py-4 text-sm">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
            Kojie.Works × Energration
          </div>
          <p className="leading-relaxed text-muted-foreground">
            <a
              href="https://kojie.works"
              className="font-semibold text-foreground hover:text-primary transition-colors"
              data-testid="link-about-kojie-works"
            >
              Kojie.Works
            </a>{" "}
            is the home of <strong className="text-foreground">Verified AI Systems</strong>{" "}
            by Guardian Posse, LLC — a multi-agent verification discipline applied
            across engineering calculators, nuclear decommissioning, talent, and
            legal reasoning, where an independent layer re-derives a result before
            it is trusted.{" "}
            <strong className="text-foreground">Energration</strong> is our
            energy- and grid-modernization partner; together with{" "}
            <strong className="text-foreground">AtomBeam</strong> data compaction,
            the partnership pushes more data through constrained links at the edge.
          </p>
          <p className="leading-relaxed text-muted-foreground mt-2">
            <strong className="text-foreground">What VeriGate does here.</strong>{" "}
            This page applies that same verification discipline at the{" "}
            <em>decode boundary</em>: a deterministic edge gate that checks decoded
            autonomy telemetry and returns{" "}
            <span className="text-primary">verified</span> /{" "}
            <span className="text-amber-300">caveated</span> /{" "}
            <span className="text-red-300">rejected</span> before autonomy acts,
            with a tamper-evident receipt the core re-derives independently. It is
            the edge-autonomy member of the Kojie.Works Verified AI Systems family.
          </p>
        </div>

        <div className="mb-8">
          <p className="text-xs font-mono tracking-widest text-primary uppercase mb-3">
            DARPA DSO · Leap C prototype
          </p>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">
            Edge verification gate for NeurPac-decoded autonomy data
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            A two-tier latency-tiered gate. The{" "}
            <strong className="text-foreground">edge tier</strong> runs in your
            browser here — deterministic, dependency-light, sub-millisecond — and
            renders a digest-stamped attestation receipt against a measured
            fast-path budget. Flagged or rejected receipts are uplinked to the
            deferred <strong className="text-foreground">core tier</strong>{" "}
            (multi-agent consensus + deterministic reconciliation) in the API
            server, off the hot path.
          </p>

          <div className="mt-5 border-l-2 border-primary/60 pl-4">
            <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">
              Why two tiers · Family
            </p>
            <p className="text-sm leading-relaxed text-foreground max-w-3xl">
              The split exists for the rule Guardian Posse was founded on —{" "}
              <strong>never act alone.</strong> The edge proposes a verdict; the
              core refuses to take it on faith and{" "}
              <strong>re-derives it from the payload</strong>, trusting the
              answer only when both derivations agree. A forged receipt has
              nothing to agree with, so it is caught.
            </p>
          </div>

          <div className="mt-5 border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-100">
            <strong className="text-amber-200">Honesty note.</strong> Telemetry
            is <strong>synthetic</strong>. The edge checks are real and run
            locally — including a deterministic{" "}
            <strong>cross-field consistency</strong> check that flags
            impossible field <em>combinations</em> the per-field range checks
            accept (rules are <em>soft</em> ⇒ caveat or <em>hard</em> ⇒ reject;
            the shipped supersonic-low-altitude rule is soft, so it caveats).
            The core does <strong>not</strong> trust the receipt — it{" "}
            <strong>re-derives the verdict from the payload</strong>, so a forged
            receipt is caught. The receipt digest is a non-keyed checksum
            (tamper-evidence, <strong>not</strong> authentication); per-node
            signing is future work. The core "agents" are{" "}
            <strong>deterministic heuristics</strong>, not LLM-grounded;
            calibration is an honest pass-through. The latency budget is a{" "}
            <strong>measured target on this host</strong>, not a fielded
            real-time guarantee. Separately, an offline{" "}
            <strong>Python measurement testbed</strong> (below) produces the
            tamper-evident evidence behind these claims — but on{" "}
            <strong>synthetic</strong> telemetry through a{" "}
            <strong>surrogate codec</strong>, so its figures validate the
            measurement pipeline, <strong>not</strong> NeurPac performance.
          </div>

          <div className="mt-4 border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center bg-primary text-primary-foreground px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest">
                Posture
              </span>
              <strong className="text-foreground">
                Where VeriGate operates — the edge-autonomy customer base
              </strong>
            </div>
            <p className="leading-relaxed text-muted-foreground">
              <strong className="text-foreground">Who this is for.</strong> The
              environments we are <strong>pursuing</strong> — not deployed in —
              are the ones where the cloud is not in the decision loop:{" "}
              <strong>drones and UAS</strong>,{" "}
              <strong>ground and industrial robots</strong> and AMR fleets,{" "}
              <strong>autonomous and crewed vessels</strong>,{" "}
              <strong>satellites and ISR sensors</strong>, and{" "}
              <strong>field and clinical systems</strong>. In each, latency,
              connectivity, and safety cannot be delegated upstream, so{" "}
              <em>refusing bad data</em> has to happen locally, in real time.
            </p>
            <p className="leading-relaxed text-muted-foreground mt-2">
              <strong className="text-foreground">The fit.</strong>{" "}
              Persistent-cognition and edge-autonomy platforms claim to learn at
              the edge and to <em>refuse when uncertain</em>. VeriGate is the
              layer that makes that refusal <strong>verifiable</strong>: a
              deterministic, no-LLM gate that returns{" "}
              <span className="text-primary">verified</span> /{" "}
              <span className="text-amber-300">caveated</span> /{" "}
              <span className="text-red-300">rejected</span> on decoded data
              before autonomy acts, and emits a receipt the core can
              independently re-derive. It is a <strong>standalone gate</strong>;
              architectural fit with a persistent-cognition stack (including
              AtomBeam's own edge story) is the <em>intent</em> —{" "}
              <strong>no such integration is claimed here</strong>.
            </p>
            <div className="mt-3 grid gap-1.5 text-muted-foreground">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex shrink-0 items-center bg-emerald-500/80 text-background px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest">
                  Built
                </span>
                <span>
                  Deterministic, dependency-light gate —{" "}
                  <strong>no model inference on the hot path</strong>; the
                  verdict is a pure function of the payload and local config.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex shrink-0 items-center bg-emerald-500/80 text-background px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest">
                  Built
                </span>
                <span>
                  <strong>Refusal is structural</strong> — hard checks reject,
                  soft checks caveat; the gate falls out of the VTS math (a
                  single hard failure bounds the score), not a post-hoc clamp.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex shrink-0 items-center bg-primary text-primary-foreground px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest">
                  Measured
                </span>
                <span>
                  Fast-path latency is{" "}
                  <strong>measured against a budget on this host</strong> (tens
                  of microseconds in-browser) — a measured target,{" "}
                  <strong>not</strong> a fielded real-time guarantee.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex shrink-0 items-center bg-emerald-500/80 text-background px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest">
                  Built
                </span>
                <span>
                  <strong>Tamper-evident receipt</strong> — the core re-derives
                  the verdict from the payload, so a forged receipt is caught.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex shrink-0 items-center bg-sky-500/80 text-background px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest">
                  Proposed
                </span>
                <span>
                  The receipt digest is <strong>non-keyed</strong>
                  (tamper-evidence, not authentication). Per-node signing and
                  keyed codeword attestation (CRTA, below) are{" "}
                  <strong>future work</strong>.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex shrink-0 items-center bg-amber-500/80 text-background px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest">
                  Synthetic
                </span>
                <span>
                  All telemetry here is <strong>synthetic</strong> through a
                  surrogate codec; figures validate the harness,{" "}
                  <strong>not</strong> NeurPac performance or any fielded
                  deployment.
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 border border-sky-500/30 bg-sky-500/5 px-4 py-3 text-sm text-sky-100">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center bg-sky-500/80 text-background px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest">
                Proposed
              </span>
              <strong className="text-sky-100">
                Codeword Round-Trip Attestation (CRTA) — Guardian Posse, LLC
              </strong>
            </div>
            <p className="leading-relaxed">
              <strong>The gap.</strong> Today the gate verifies the{" "}
              <em>decoded payload</em> — codebook id/version, schema, value
              range, decode-size drift, cross-field consistency, and an optional
              self-checksum. It does <strong>not</strong> yet prove that the
              codebook <strong>codeword</strong> the decoder consumed is
              bit-identical to the codeword the <strong>encoder</strong> emitted.
              A drifted or substituted codebook can decode to a structurally
              valid payload that silently differs from the source and passes
              every current check.
            </p>
            <p className="leading-relaxed mt-2">
              <strong>The proposal.</strong> The encoder stamps each codeword
              block with a compact <em>keyed</em> tag over (codebook id, version,
              codeword bits, sequence). At the{" "}
              <strong>decode window</strong> — in real time, not against an
              at-rest document — verigate's multi-agent layer recomputes the tag
              from the codeword the decoder <em>actually</em> consumed and
              reaches consensus that encoder-tag == decoder-recomputed-tag. Any
              mismatch is <strong>rejected at the decode boundary</strong> before
              the payload is acted on. This becomes a seventh check:{" "}
              <code className="font-mono text-sky-100">codeword.roundtrip</code>.
            </p>
            <p className="leading-relaxed mt-2">
              <strong>Honest scope.</strong> CRTA requires encoder-side
              cooperation to emit the tag and a shared key (true authentication,
              unlike today's non-keyed digest). It is a{" "}
              <strong>proposal</strong> here, <strong>not built</strong>.
            </p>
          </div>

          <div className="mt-4 border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-100">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center bg-emerald-500/80 text-background px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest">
                Built
              </span>
              <strong className="text-emerald-50">
                Python measurement testbed — defensible compaction evidence
              </strong>
            </div>
            <p className="leading-relaxed">
              <strong>Why Python.</strong> Trust comes from{" "}
              <em>reproducible, auditable measurement</em>, not assertions. A
              standalone Python application runs the full evaluation pipeline —{" "}
              <code className="font-mono text-emerald-100">
                corpus → encode/decode → timing/size/hash → entropy → drift →
                adversarial → report
              </code>{" "}
              — end-to-end on one command, so every figure is regenerable from
              raw inputs.
            </p>
            <p className="leading-relaxed mt-2">
              <strong>What it produces.</strong> Three artifacts per run: a
              staged <strong>measurement report PDF</strong>, a{" "}
              <strong>CMMC 2.0 / NIST SP 800-171 evidence-mapping PDF</strong>,
              and a <strong>hash-chained, tamper-evident</strong> JSONL audit log
              that re-verifies its own chain. It checks{" "}
              <strong>bit-perfect</strong> SHA-256 round-trips, tail-percentile
              encode/decode timing against a fast-path budget, entropy-relative
              compaction efficiency, distribution <strong>drift</strong>{" "}
              (Jensen-Shannon / KS / Wasserstein) against a stationary no-drift
              control, and <strong>adversarial negative controls</strong> (random
              and pre-compressed inputs are correctly rejected as
              incompressible).
            </p>
            <p className="leading-relaxed mt-2">
              <strong>Honest scope.</strong> It runs on{" "}
              <strong>synthetic</strong> telemetry through a{" "}
              <strong>surrogate codec</strong> (a trained zstd dictionary
              standing in for the learned codebook). It is{" "}
              <strong>not</strong> AtomBeam NeurPac and emits{" "}
              <strong>no NeurPac performance claims</strong>; the figures are
              illustrative of the harness. Swapping the codec interface for the
              AtomBeam SDK leaves every downstream stage — metrics, drift,
              adversarial, report, telemetry, CMMC mapping — unchanged.
            </p>
            <div className="mt-3 border-t border-emerald-500/20 pt-3">
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-200/80 mb-2">
                Mock-run artifacts (synthetic · surrogate codec)
              </div>
              <div className="flex flex-wrap gap-2">
                {TESTBED_ARTIFACTS.map((a) => (
                  <a
                    key={a.file}
                    href={`${import.meta.env.BASE_URL}testbed/${a.file}`}
                    download
                    className="inline-flex items-center gap-1.5 border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-100 transition-colors"
                    data-testid={`link-artifact-${a.file}`}
                  >
                    <span className="font-mono text-[10px] text-emerald-300">
                      {a.kind}
                    </span>
                    {a.label}
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 border border-violet-500/30 bg-violet-500/5 px-4 py-3 text-sm text-violet-100">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center bg-violet-500/80 text-background px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest">
                Built
              </span>
              <strong className="text-violet-50">
                VeriGate Trust Score (VTS) — how the confidence number is computed
              </strong>
            </div>
            <p className="leading-relaxed">
              <strong>Per-check margins.</strong> Each check emits more than
              pass/fail: a continuous <em>margin</em>{" "}
              <code className="font-mono text-violet-100">mᵢ ∈ [0,1]</code> for how
              comfortably the payload cleared it — distance inside a numeric range,
              or the decoded size's distance from the center of its drift window
              (1 = dead-center, 0 = at the boundary). Structural pass/fail checks
              (codebook, schema, checksum, cross-field consistency) are binary and
              carry no margin.
            </p>
            <p className="leading-relaxed mt-2">
              <strong>Margin → reliability.</strong> Each check maps to a
              reliability{" "}
              <code className="font-mono text-violet-100">rᵢ ∈ [ε_hard, 1]</code>:
              a passing check with a margin gives{" "}
              <code className="font-mono text-violet-100">
                ρ_floor + (1−ρ_floor)·mᵢ
              </code>
              ; a passing structural check gives{" "}
              <code className="font-mono text-violet-100">1</code> (identity); a
              failed check gives a fixed floor by severity,{" "}
              <code className="font-mono text-violet-100">ε_hard ≪ ε_soft</code>.
            </p>
            <p className="leading-relaxed mt-2">
              <strong>Combine.</strong> The score is the weighted geometric mean of
              the reliabilities, evaluated in the log domain:
            </p>
            <div className="my-2 border border-violet-500/30 bg-background/40 px-3 py-2 text-center font-mono text-violet-100">
              T = exp( Σ wᵢ·ln rᵢ / Σ wᵢ ) ∈ [ε_hard, 1] &nbsp;·&nbsp; confidence =
              round(100·T)
            </div>
            <p className="leading-relaxed">
              <strong>Provable properties.</strong>
            </p>
            <ol className="list-decimal pl-5 mt-1 space-y-1">
              <li>
                <strong>Bounded.</strong> T always lies in{" "}
                <code className="font-mono text-violet-100">[ε_hard, 1]</code>, so
                confidence is well-defined in [0,100].
              </li>
              <li>
                <strong>Monotone.</strong> Raising any single check's margin never
                lowers the score — more comfort can only help.
              </li>
              <li>
                <strong>Intrinsic severity gating.</strong> A single hard failure
                bounds{" "}
                <code className="font-mono text-violet-100">
                  T ≤ ε_hard^(wᵢ/Σw)
                </code>
                . Gating falls out of the math; it is not a post-hoc clamp on the
                final number.
              </li>
            </ol>
            <p className="leading-relaxed mt-2">
              <strong>Honest scope.</strong> The combiner itself is{" "}
              <strong>classical</strong> — the weighted noisy-AND / log-evidence
              family — and is <strong>not</strong> claimed as a VeriGate invention.
              What is bespoke is the <em>per-check margin definitions</em>. Those
              margins are{" "}
              <strong>designed heuristics calibrated on synthetic data</strong>,{" "}
              <strong>not</strong> fielded-validated; the weights and floors
              (ρ_floor, ε_hard, ε_soft) are tunable policy, not empirically fitted
              from operational telemetry.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mb-8">
          <button
            type="button"
            onClick={runAll}
            className="inline-flex items-center bg-primary text-primary-foreground text-sm font-bold uppercase tracking-wide h-9 px-4 hover:bg-primary/90 transition-colors"
            data-testid="button-run-all"
          >
            Run all scenarios
          </button>
          {SCENARIOS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => runOne(s)}
              className="inline-flex items-center border border-border text-sm font-medium h-9 px-4 hover:bg-muted transition-colors"
              data-testid={`button-run-${s}`}
            >
              {SCENARIO_LABELS[s].title}
            </button>
          ))}
        </div>

        {rows.length === 0 && (
          <div className="border border-dashed border-border p-10 text-center text-muted-foreground">
            Run a scenario to push synthetic telemetry through the edge gate.
          </div>
        )}

        <div className="space-y-4">
          {rows.map((row, idx) => {
            const r = row.receipt;
            const failed = r.checksRun.filter((c) => !c.passed);
            return (
              <div
                key={`${r.receiptId}-${idx}`}
                className="border border-border bg-card p-5"
                data-testid={`row-receipt-${idx}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="font-semibold">
                      {SCENARIO_LABELS[row.scenario].title}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {SCENARIO_LABELS[row.scenario].blurb}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center border px-3 py-1 text-xs font-bold uppercase tracking-widest ${VERDICT_STYLE[r.verdict]}`}
                    data-testid={`badge-verdict-${idx}`}
                  >
                    {r.verdict}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm mb-3">
                  <Metric label="Confidence" value={`${r.confidence}`} />
                  <Metric
                    label="Edge latency"
                    value={`${r.latencyMicros} µs`}
                  />
                  <Metric
                    label="Digest"
                    value={row.digestValid ? "intact" : "TAMPERED"}
                  />
                  <Metric label="Checks" value={`${r.checksRun.length}`} />
                </div>

                <TierBar timing={row.timing} checks={r.checksRun} />

                {failed.length > 0 && (
                  <ul className="my-3 space-y-1 text-xs">
                    {failed.map((c) => (
                      <li key={c.checkId} className="text-muted-foreground">
                        <span className="font-mono text-[10px] text-muted-foreground/70 mr-1">
                          T{tierOf(c.checkId)}
                        </span>
                        <span
                          className={`font-mono ${c.severity === "hard" ? "text-red-400" : "text-amber-300"}`}
                        >
                          [{c.severity}] {c.checkId}
                        </span>{" "}
                        — {c.detail}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-3">
                  <code className="font-mono">
                    hash {r.inputHash.slice(0, 16)}… · digest{" "}
                    {r.digest.slice(0, 16)}…
                  </code>
                </div>

                <div className="mt-4 border-t border-border pt-4">
                  <button
                    type="button"
                    onClick={() => deepCheck(idx)}
                    disabled={row.deep === "loading"}
                    className="inline-flex items-center border border-border text-xs font-medium h-8 px-3 hover:bg-muted transition-colors disabled:opacity-50"
                    data-testid={`button-deepcheck-${idx}`}
                  >
                    {row.deep === "loading"
                      ? "Running core consensus…"
                      : `Uplink to core — Tier 2 (${reasonFor(r.verdict)})`}
                  </button>

                  {row.deep && row.deep !== "loading" && (
                    <DeepPanel deep={row.deep} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="font-mono font-medium">{value}</div>
    </div>
  );
}

function TierBar({
  timing,
  checks,
}: {
  timing: EdgeTiming;
  checks: CheckResult[];
}) {
  const t0 = checks.filter((c) => tierOf(c.checkId) === 0).length;
  const t1 = checks.filter((c) => tierOf(c.checkId) === 1).length;
  return (
    <div className="border border-border/60 bg-background/40 px-3 py-2 text-[11px] font-mono flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="uppercase tracking-widest text-muted-foreground">
        Fast path
      </span>
      <span>
        <span className="text-muted-foreground">T0 admission</span> {t0}
      </span>
      <span>
        <span className="text-muted-foreground">T1 semantic</span> {t1}
      </span>
      <span>
        <span className="text-muted-foreground">latency</span>{" "}
        {timing.totalMicros} / {timing.budgetMicros} µs
      </span>
      <span
        className={
          timing.withinBudget ? "text-primary" : "text-red-400"
        }
        data-testid="badge-budget"
      >
        {timing.withinBudget ? "within budget" : "over budget"}
      </span>
    </div>
  );
}

function DeepPanel({
  deep,
}: {
  deep: DeepCheckResult | { error: string };
}) {
  if ("error" in deep) {
    return (
      <div className="mt-3 border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
        Core deep-check failed: {deep.error}
      </div>
    );
  }
  return (
    <div className="mt-3 border border-border bg-background/40 p-3">
      <div className="flex flex-wrap items-center gap-4 text-xs mb-3">
        <span>
          <span className="text-muted-foreground">Reconciled:</span>{" "}
          <strong className="uppercase">{deep.reconciledVerdict}</strong>
        </span>
        <span>
          <span className="text-muted-foreground">Calibrated conf:</span>{" "}
          <strong>{deep.calibratedConfidence}</strong>
        </span>
        <span>
          <span className="text-muted-foreground">Replay stable:</span>{" "}
          <strong>{deep.stable ? "yes" : "no"}</strong>
        </span>
      </div>
      <div className="space-y-2">
        {deep.agents.map((a) => (
          <div key={a.agentId} className="text-xs">
            <span
              className={`font-mono ${a.passed ? "text-primary" : "text-red-400"}`}
            >
              {a.passed ? "✓" : "✗"} {a.agentId}
            </span>{" "}
            <span className="text-muted-foreground">({a.confidence}) </span>
            <span>{a.rationale}</span>
          </div>
        ))}
      </div>
      {deep.notes && (
        <p className="mt-3 text-[11px] italic text-muted-foreground">
          {deep.notes}
        </p>
      )}
    </div>
  );
}
