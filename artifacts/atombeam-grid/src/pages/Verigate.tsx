import { useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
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
import { relayReceipt as relayToLedger, type RelayOutcome } from "@/lib/relay";
import { PatentBadge } from "@/components/PatentBadge";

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
  forged: {
    title: "Forged codeword",
    blurb:
      "Valid payload, but the keyed codeword tag was stamped against a substituted codebook. Caught only by CRTA. Expected: REJECTED (hard).",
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
  const [relay, setRelay] = useState<{
    pending: number;
    ok: number;
    failed: number;
    last?: RelayOutcome;
  }>({ pending: 0, ok: 0, failed: 0 });
  const issued = new Date().getFullYear();
  const reduce = useReducedMotion();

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

  // Relay every produced receipt to the durable ledger on the core (kojie.works
  // api-server), which in turn pushes it to Guardian Posse. Best-effort with a
  // bounded timeout + retry/backoff (see lib/relay): a failed relay surfaces a
  // status line but never blocks or breaks the edge demo.
  function relayReceipt(receipt: AttestationReceipt) {
    setRelay((s) => ({ ...s, pending: s.pending + 1 }));
    relayToLedger(receipt).then((outcome) => {
      setRelay((s) => ({
        pending: Math.max(0, s.pending - 1),
        ok: s.ok + (outcome.ok ? 1 : 0),
        failed: s.failed + (outcome.ok ? 0 : 1),
        last: outcome,
      }));
    });
  }

  function runAll() {
    const next = SCENARIOS.map(build);
    setRows(next);
    next.forEach((r) => relayReceipt(r.receipt));
  }

  function runOne(scenario: ScenarioKind) {
    const row = build(scenario);
    setRows((prev) => [row, ...prev].slice(0, 12));
    relayReceipt(row.receipt);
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
            <Link
              href="/pipeline"
              className="text-primary hover:text-primary/80 transition-colors font-bold"
              data-testid="link-pipeline"
            >
              ▶ Live Pipeline
            </Link>
            <Link
              href="/rtos-sdk"
              className="hover:text-foreground transition-colors"
              data-testid="link-rtos-sdk"
            >
              SDK Validator
            </Link>
            <Link
              href="/cmmc"
              className="hover:text-foreground transition-colors"
              data-testid="link-cmmc"
            >
              Readiness Map
            </Link>
            <a
              href="https://kojie.works"
              className="hover:text-foreground transition-colors"
              data-testid="link-kojie-works"
            >
              Guardian Posse™ ↗
            </a>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← AtomBeam × Energration
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
        {/* ── Document masthead / letterhead ──────────────────────── */}
        <motion.article
          className="border-2 border-border bg-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC · Verified AI Systems</span>
            <motion.span
              className="text-amber-300/90"
              animate={reduce ? undefined : { opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            >
              Unclassified // Synthetic Evidence
            </motion.span>
          </div>

          <div className="px-5 md:px-10 py-8 text-center">
            <motion.div
              className="text-[10px] font-mono uppercase tracking-[0.35em] text-primary mb-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.4 }}
            >
              Prototype · proposed for DARPA DSO Leap C
            </motion.div>
            <motion.h1
              className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              VeriGate
            </motion.h1>
            <motion.p
              className="font-serif text-base md:text-lg text-foreground/90 mt-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.45, duration: 0.5 }}
            >
              Edge Verification Gate — Technical Specification &amp; Disclosure
              of Capability
            </motion.p>
            <motion.p
              className="text-xs md:text-sm text-muted-foreground mt-2 italic"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.55, duration: 0.5 }}
            >
              for NeurPac-decoded autonomy data, at the decode boundary
            </motion.p>
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 border-t border-border divide-x divide-y md:divide-y-0 divide-border text-center">
            {[
              { k: "Document No.", v: "VG-SPEC-001" },
              { k: "Revision", v: "rev. C" },
              { k: "Issued", v: `${issued}` },
              { k: "Status", v: "Prototype" },
            ].map((m, i) => (
              <motion.div
                key={m.k}
                className="px-3 py-3"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.65 + i * 0.07, duration: 0.35 }}
              >
                <dt className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  {m.k}
                </dt>
                <dd className="font-mono text-sm font-semibold mt-0.5">
                  {m.v}
                </dd>
              </motion.div>
            ))}
          </dl>
        </motion.article>

        {/* ── Recitals / preamble ─────────────────────────────────── */}
        <motion.section
          className="mt-8"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
            Recitals
          </div>
          <div className="border-l-2 border-border pl-4 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
            <p>
              <a
                href="https://kojie.works"
                className="font-semibold text-foreground hover:text-primary transition-colors"
                data-testid="link-about-kojie-works"
              >
                Guardian Posse™
              </a>{" "}
              is the home of <strong>Verified AI Systems</strong> — a
              multi-agent verification discipline applied across
              engineering calculators, nuclear decommissioning, talent, and legal
              reasoning, where an independent layer re-derives a result before it
              is trusted. <strong>Energration</strong> is the energy- and
              grid-modernization partner; together with <strong>AtomBeam</strong>{" "}
              data compaction, the partnership pushes more data through
              constrained links at the edge.
            </p>
            <p>
              <strong>Purpose of this instrument.</strong> VeriGate applies that
              same verification discipline at the <em>decode boundary</em>: a
              deterministic edge gate that checks decoded autonomy telemetry and
              returns <span className="text-primary">verified</span> /{" "}
              <span className="text-amber-300">caveated</span> /{" "}
              <span className="text-red-300">rejected</span> before autonomy acts,
              with a tamper-evident receipt the core re-derives independently. It
              is the edge-autonomy member of the Guardian Posse™ Verified AI Systems
              family. This document specifies what is built, what is measured, and
              what is proposed — and is binding only as a statement of current
              capability, not of fielded performance.
            </p>
          </div>
        </motion.section>

        {/* ── §1 Scope & architecture ─────────────────────────────── */}
        <Article
          n="1"
          kicker="Scope of the instrument"
          title="A two-tier, latency-budgeted verification gate"
        >
          <p>
            The <strong>edge tier</strong> runs in your browser here —
            deterministic, dependency-light, sub-millisecond — and renders a
            digest-stamped attestation receipt against a measured fast-path
            budget. Flagged or rejected receipts are uplinked to the deferred{" "}
            <strong>core tier</strong> (multi-agent consensus + deterministic
            reconciliation) in the API server, off the hot path.
          </p>
          <p>
            <strong>Why two tiers.</strong> The split exists for the rule
            Guardian Posse was founded on — <strong>never act alone</strong>. The
            edge proposes a verdict; the core refuses to take it on faith and{" "}
            <strong>re-derives it from the payload</strong>, trusting the answer
            only when both derivations agree. A forged receipt has nothing to
            agree with, so it is caught.
          </p>
        </Article>

        {/* ── §2 Material limitations & honest disclosure ─────────── */}
        <Article
          n="2"
          kicker="Material limitations"
          title="Honest disclosure of scope"
          accent="border-amber-500/60"
          seal={<Seal tone="disclosure">Disclosure</Seal>}
          bodyClass="text-amber-100/90"
        >
          <p>
            Telemetry is <strong className="text-amber-200">synthetic</strong>.
            The edge checks are real and run locally — including a deterministic{" "}
            <strong className="text-amber-200">cross-field consistency</strong>{" "}
            check that flags impossible field <em>combinations</em> the per-field
            range checks accept (rules are <em>soft</em> ⇒ caveat or{" "}
            <em>hard</em> ⇒ reject; the shipped supersonic-low-altitude rule is
            soft, so it caveats). The core does{" "}
            <strong className="text-amber-200">not</strong> trust the receipt — it{" "}
            <strong className="text-amber-200">
              re-derives the verdict from the payload
            </strong>
            , so a forged receipt is caught.
          </p>
          <p>
            The receipt digest is a non-keyed checksum (tamper-evidence,{" "}
            <strong className="text-amber-200">not</strong> authentication);
            per-node signing is future work. The core &ldquo;agents&rdquo; are{" "}
            <strong className="text-amber-200">deterministic heuristics</strong>,
            not LLM-grounded; calibration is an honest pass-through. The latency
            budget is a{" "}
            <strong className="text-amber-200">measured target on this host</strong>
            , not a fielded real-time guarantee. The offline Python testbed (§5)
            produces the tamper-evident evidence behind these claims — but on{" "}
            <strong className="text-amber-200">synthetic</strong> telemetry
            through a <strong className="text-amber-200">surrogate codec</strong>,
            so its figures validate the measurement pipeline,{" "}
            <strong className="text-amber-200">not</strong> NeurPac performance.
          </p>
        </Article>

        {/* ── §3 Operating domain & customer base ─────────────────── */}
        <Article
          n="3"
          kicker="Operating domain"
          title="Intended customer base — the edge-autonomy frontier"
          accent="border-primary/60"
          seal={<Seal tone="posture">Posture</Seal>}
        >
          <p>
            <strong>Who this is for.</strong> The environments under{" "}
            <strong>pursuit</strong> — not deployment — are the ones where the
            cloud is not in the decision loop: <strong>drones and UAS</strong>,{" "}
            <strong>ground and industrial robots</strong> and AMR fleets,{" "}
            <strong>autonomous and crewed vessels</strong>,{" "}
            <strong>satellites and ISR sensors</strong>, and{" "}
            <strong>field and clinical systems</strong>. In each, latency,
            connectivity, and safety cannot be delegated upstream, so{" "}
            <em>refusing bad data</em> has to happen locally, in real time.
          </p>
          <p>
            <strong>The fit.</strong> Persistent-cognition and edge-autonomy
            platforms claim to learn at the edge and to <em>refuse when
            uncertain</em>. VeriGate is the layer that makes that refusal{" "}
            <strong>verifiable</strong>: a deterministic, no-LLM gate returning{" "}
            <span className="text-primary">verified</span> /{" "}
            <span className="text-amber-300">caveated</span> /{" "}
            <span className="text-red-300">rejected</span> on decoded data before
            autonomy acts, and emitting a receipt the core can independently
            re-derive. It is a <strong>standalone gate</strong>; architectural
            fit with a persistent-cognition stack (including AtomBeam&rsquo;s own
            edge story) is the <em>intent</em> —{" "}
            <strong>no such integration is claimed here</strong>.
          </p>
          <div className="grid gap-2 pt-1">
            <Provision tone="built">
              Deterministic, dependency-light gate —{" "}
              <strong>no model inference on the hot path</strong>; the verdict is
              a pure function of the payload and local config.
            </Provision>
            <Provision tone="built">
              <strong>Refusal is structural</strong> — hard checks reject, soft
              checks caveat; the gate falls out of the VTS math (a single hard
              failure bounds the score), not a post-hoc clamp.
            </Provision>
            <Provision tone="measured">
              Fast-path latency is{" "}
              <strong>measured against a budget on this host</strong> (tens of
              microseconds in-browser) — a measured target,{" "}
              <strong>not</strong> a fielded real-time guarantee.
            </Provision>
            <Provision tone="built">
              <strong>Tamper-evident receipt</strong> — the core re-derives the
              verdict from the payload, so a forged receipt is caught.
            </Provision>
            <Provision tone="built">
              Keyed <strong>codeword round-trip attestation</strong> (CRTA, §4)
              is <strong>built</strong> — an HMAC binding of the codeword to its
              codebook, recomputed at decode (true authentication on synthetic
              codewords with a co-located demo key).
            </Provision>
            <Provision tone="proposed">
              The receipt digest is still <strong>non-keyed</strong>
              (tamper-evidence, not authentication); per-node receipt signing and
              real per-link key provisioning are <strong>future work</strong>.
            </Provision>
            <Provision tone="synthetic">
              All telemetry here is <strong>synthetic</strong> through a surrogate
              codec; figures validate the harness, <strong>not</strong> NeurPac
              performance or any fielded deployment.
            </Provision>
          </div>
        </Article>

        {/* ── §4 Codeword Round-Trip Attestation — built ──────────── */}
        <Article
          n="4"
          kicker="Keyed authentication"
          title="Codeword Round-Trip Attestation (CRTA)"
          accent="border-sky-500/60"
          seal={<Seal tone="built">Built</Seal>}
          bodyClass="text-sky-100/90"
        >
          <PatentBadge
            className="mb-5"
            scope="Covers the keyed codeword round-trip attestation (CRTA) method described in this section. Patent record held off-site; status reflects actual filing stage."
          />
          <p>
            <strong className="text-sky-100">The gap it closes.</strong> The
            other six checks verify the <em>decoded payload</em> — codebook
            id/version, schema, value range, decode-size drift, cross-field
            consistency, and an optional self-checksum. None of them proves that
            the codebook <strong className="text-sky-100">codeword</strong> the
            decoder consumed is bit-identical to the codeword the{" "}
            <strong className="text-sky-100">encoder</strong> emitted. A drifted
            or substituted codebook can decode to a structurally valid payload
            that silently differs from the source and passes every other check.
          </p>
          <p>
            <strong className="text-sky-100">What is built.</strong> The encoder
            stamps each codeword block with a compact{" "}
            <strong className="text-sky-100">keyed HMAC-SHA256 tag</strong> over
            (codebook id, version, codeword bits, sequence). At the{" "}
            <strong className="text-sky-100">decode window</strong> the gate
            recomputes the tag from the codeword the decoder{" "}
            <em>actually</em> consumed and the codebook it believes it used, and
            accepts only when encoder-tag == decoder-recomputed-tag. A mismatch is{" "}
            <strong className="text-sky-100">
              rejected at the decode boundary
            </strong>{" "}
            as the seventh deterministic check,{" "}
            <code className="text-sky-100">codeword.roundtrip</code>, and the core
            deep-check re-derives it and surfaces it through a dedicated{" "}
            <code className="text-sky-100">codeword-auditor</code> agent. Because
            the tag is <em>keyed</em>, an adversary without the shared key cannot
            forge a matching tag — this is{" "}
            <strong className="text-sky-100">true authentication</strong> of the
            codeword&harr;codebook binding, unlike the non-keyed receipt digest.
          </p>
          <p>
            <strong className="text-sky-100">Honest scope.</strong> The keyed
            round-trip mechanism is real and runs end to end, but on{" "}
            <strong className="text-sky-100">synthetic</strong> codeword bits
            (stand-ins, not real NeurPac codewords) with a{" "}
            <strong className="text-sky-100">co-located demo key</strong>. A
            fielded deployment provisions per-link keys out of band (never shipped
            in client code) and stamps tags inside the real encoder; that
            encoder-side integration and key provisioning are{" "}
            <strong className="text-sky-100">future work</strong>.
          </p>
        </Article>

        {/* ── §5 Measurement testbed ──────────────────────────────── */}
        <Article
          n="5"
          kicker="Evidence of method"
          title="Python measurement testbed — defensible compaction evidence"
          accent="border-emerald-500/60"
          seal={<Seal tone="built">Built</Seal>}
          bodyClass="text-emerald-100/90"
        >
          <p>
            <strong className="text-emerald-50">Why Python.</strong> Trust comes
            from <em>reproducible, auditable measurement</em>, not assertions. A
            standalone Python application runs the full evaluation pipeline —{" "}
            <code className="text-emerald-100">
              corpus → encode/decode → timing/size/hash → entropy → drift →
              adversarial → report
            </code>{" "}
            — end-to-end on one command, so every figure is regenerable from raw
            inputs.
          </p>
          <p>
            <strong className="text-emerald-50">What it produces.</strong> Three
            artifacts per run: a staged{" "}
            <strong className="text-emerald-50">measurement report PDF</strong>, a{" "}
            <strong className="text-emerald-50">
              CMMC 2.0 / NIST SP 800-171 evidence-mapping PDF
            </strong>
            , and a{" "}
            <strong className="text-emerald-50">hash-chained, tamper-evident</strong>{" "}
            JSONL audit log that re-verifies its own chain. It checks{" "}
            <strong className="text-emerald-50">bit-perfect</strong> SHA-256
            round-trips, tail-percentile encode/decode timing against a fast-path
            budget, entropy-relative compaction efficiency, distribution{" "}
            <strong className="text-emerald-50">drift</strong> (Jensen-Shannon /
            KS / Wasserstein) against a stationary no-drift control, and{" "}
            <strong className="text-emerald-50">adversarial negative controls</strong>{" "}
            (random and pre-compressed inputs are correctly rejected as
            incompressible).
          </p>
          <p>
            <strong className="text-emerald-50">Honest scope.</strong> It runs on{" "}
            <strong className="text-emerald-50">synthetic</strong> telemetry
            through a{" "}
            <strong className="text-emerald-50">surrogate codec</strong> (a
            trained zstd dictionary standing in for the learned codebook). It is{" "}
            <strong className="text-emerald-50">not</strong> AtomBeam NeurPac and
            emits <strong className="text-emerald-50">no NeurPac performance
            claims</strong>; the figures are illustrative of the harness.
            Swapping the codec interface for the AtomBeam SDK leaves every
            downstream stage — metrics, drift, adversarial, report, telemetry,
            CMMC mapping — unchanged.
          </p>
          <div className="pt-1">
            <p className="mb-2">
              The CMMC 2.0 / NIST 800-171 mapping below is exercised live in the{" "}
              <Link
                href="/cmmc"
                className="text-emerald-100 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-50"
                data-testid="link-readiness-map"
              >
                control-family readiness map
              </Link>{" "}
              — a self-assessment of the codebase, not a certification.
            </p>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-200/80 mb-2">
              Schedule A — mock-run artifacts (synthetic · surrogate codec)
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
        </Article>

        {/* ── §6 Trust score method (VTS) ─────────────────────────── */}
        <Article
          n="6"
          kicker="Method — proposed for DARPA DSO Leap C"
          title="VeriGate Trust Score (VTS) — how the confidence number is computed"
          accent="border-violet-500/60"
          seal={<Seal tone="built">Built</Seal>}
          bodyClass="text-violet-100/90"
        >
          <p>
            <strong className="text-violet-50">Per-check margins.</strong> Each
            check emits more than pass/fail: a continuous <em>margin</em>{" "}
            <code className="text-violet-100">mᵢ ∈ [0,1]</code> for how comfortably
            the payload cleared it — distance inside a numeric range, or the
            decoded size&rsquo;s distance from the center of its drift window (1 =
            dead-center, 0 = at the boundary). Structural pass/fail checks
            (codebook, schema, checksum, cross-field consistency) are binary and
            carry no margin.
          </p>
          <p>
            <strong className="text-violet-50">Margin → reliability.</strong> Each
            check maps to a reliability{" "}
            <code className="text-violet-100">rᵢ ∈ [ε_hard, 1]</code>: a passing
            check with a margin gives{" "}
            <code className="text-violet-100">ρ_floor + (1−ρ_floor)·mᵢ</code>; a
            passing structural check gives{" "}
            <code className="text-violet-100">1</code> (identity); a failed check
            gives a fixed floor by severity,{" "}
            <code className="text-violet-100">ε_hard ≪ ε_soft</code>.
          </p>
          <p>
            <strong className="text-violet-50">Combine.</strong> The score is the
            weighted geometric mean of the reliabilities, evaluated in the log
            domain:
          </p>
          <div className="my-1 border border-violet-500/30 bg-background/40 px-3 py-2 text-center font-mono text-violet-100">
            T = exp( Σ wᵢ·ln rᵢ / Σ wᵢ ) ∈ [ε_hard, 1] &nbsp;·&nbsp; confidence =
            round(100·T)
          </div>
          <p>
            <strong className="text-violet-50">Provable properties.</strong> The
            method is not asserted — it is{" "}
            <strong className="text-violet-50">proven</strong> to satisfy:
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              <strong className="text-violet-50">Bounded.</strong> T always lies
              in <code className="text-violet-100">[ε_hard, 1]</code>, so
              confidence is well-defined in [0,100].
            </li>
            <li>
              <strong className="text-violet-50">Monotone.</strong> Raising any
              single check&rsquo;s margin never lowers the score — more comfort
              can only help.
            </li>
            <li>
              <strong className="text-violet-50">
                Intrinsic severity gating.
              </strong>{" "}
              A single hard failure bounds{" "}
              <code className="text-violet-100">T ≤ ε_hard^(wᵢ/Σw)</code>. Gating
              falls out of the math; it is not a post-hoc clamp on the final
              number.
            </li>
          </ol>
          <p>
            <strong className="text-violet-50">Honest scope.</strong> The combiner
            itself is <strong className="text-violet-50">classical</strong> — the
            weighted noisy-AND / log-evidence family — and is{" "}
            <strong className="text-violet-50">not</strong> claimed as a VeriGate
            invention. What is bespoke is the{" "}
            <em>per-check margin definitions</em>. Those margins are{" "}
            <strong className="text-violet-50">
              designed heuristics calibrated on synthetic data
            </strong>
            , <strong className="text-violet-50">not</strong> fielded-validated;
            the weights and floors (ρ_floor, ε_hard, ε_soft) are tunable policy,
            not empirically fitted from operational telemetry. They{" "}
            <strong className="text-violet-50">may or may not require revision</strong>{" "}
            as real deployment data arrives.
          </p>
        </Article>

        {/* ── §7 Live demonstration ───────────────────────────────── */}
        <Article
          n="7"
          kicker="Exhibit — runs locally"
          title="Live demonstration of the edge gate"
        >
          <p>
            Push synthetic telemetry through the in-browser edge tier and inspect
            the digest-stamped receipt. Uplink any receipt to the core tier to
            watch it re-derive the verdict independently.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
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

          {(relay.ok > 0 || relay.failed > 0 || relay.pending > 0) && (
            <p
              className="text-xs font-mono text-muted-foreground"
              data-testid="text-relay-status"
            >
              ledger relay — {relay.ok} ok
              {relay.failed > 0 && (
                <span className="text-destructive">, {relay.failed} failed</span>
              )}
              {relay.pending > 0 && <>, {relay.pending} in flight</>}
              {relay.last && !relay.last.ok && relay.last.error && (
                <>
                  {" "}· last error: {relay.last.error} (after{" "}
                  {relay.last.attempts} attempts)
                </>
              )}{" "}
              · best-effort, never blocks the demo
            </p>
          )}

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
                <motion.div
                  key={`${r.receiptId}-${idx}`}
                  className="border border-border bg-card p-5"
                  data-testid={`row-receipt-${idx}`}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <div>
                      <div className="font-semibold text-foreground">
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
                </motion.div>
              );
            })}
          </div>
        </Article>

        {/* ── §8 Live Pipeline — full CRTA stream in action ────────── */}
        <motion.section
          className="mt-8 pt-6 border-t border-border"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="flex items-baseline gap-3 mb-4">
            <span className="font-mono text-sm font-bold text-primary shrink-0 tabular-nums">
              §8
            </span>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  Exhibit — continuous CRTA stream
                </span>
                <span className="inline-flex shrink-0 items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest bg-emerald-500/80 text-background">
                  Built
                </span>
              </div>
              <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight leading-tight text-foreground">
                Live Pipeline — CRTA chain running now
              </h2>
            </div>
          </div>

          <div className="border-l-2 border-primary/40 pl-4 md:pl-6 space-y-4 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground mb-5">
            <p>
              The interactive demo above (§7) runs individual scenarios on demand.
              Below is the <strong>continuous pipeline</strong>: a simulated
              VxWorks RTOS telemetry stream with CRTA chain binding, processing
              frames in real time through the same edge gate — clean, drifted,
              injected, forged, and replay attacks all fire automatically. Watch
              the chain hash advance, the verdict badges flip, and the uplink
              counter accumulate receipts in the core ledger.
            </p>
            <p>
              <strong>Nothing here is pre-recorded or scripted.</strong> Each frame is
              built, stamped, and verified by the same{" "}
              <code>verifyPayload()</code> call §7 uses — the pipeline just runs
              it continuously with attack injection on a schedule.
            </p>
          </div>

          <div className="border border-primary/30 bg-background rounded overflow-hidden shadow-[0_0_40px_-12px_rgba(212,255,0,0.18)]">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2 bg-card">
              <div className="flex items-center gap-2">
                <motion.div
                  className="w-2 h-2 rounded-full bg-primary"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                />
                <span className="text-[10px] font-mono uppercase tracking-widest text-primary">
                  Live · CRTA pipeline
                </span>
              </div>
              <Link
                href="/pipeline"
                className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                Open full screen ↗
              </Link>
            </div>
            <iframe
              src={`${import.meta.env.BASE_URL}pipeline`}
              title="VeriGate CRTA Live Pipeline"
              className="w-full border-0"
              style={{ height: "640px" }}
              loading="lazy"
            />
          </div>
        </motion.section>

        {/* ── Attestation & revision block ────────────────────────── */}
        <motion.section
          className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-primary mb-3">
            Attestation &amp; revision
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-3xl">
            This specification reflects the <strong>current implementation</strong>{" "}
            of VeriGate, prototyped under a proposed DARPA DSO Leap C framing. Its methods
            are <strong>deterministic and reproducible</strong>, and its
            algorithmic properties (bounded, monotone, intrinsic severity gating)
            are <strong>proven</strong>. All quantitative figures derive from{" "}
            <strong>synthetic telemetry through a surrogate codec</strong> and are
            therefore <strong>illustrative of the harness, not of NeurPac or any
            fielded deployment</strong>. Heuristics, weights, and floors are
            tunable policy and <strong>may or may not require updates</strong> as
            operational data arrives. Nothing herein constitutes a flight-critical,
            safety-certified, or certification-ready claim without separate written
            validation per deployment.
          </p>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-t border-border pt-4">
            <div>
              <div className="font-serif text-lg text-foreground">
                Guardian Posse, LLC
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Verified AI Systems · Guardian Posse™ × Energration × AtomBeam
              </div>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground">
              VG-SPEC-001 · rev. C · {issued}
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}

type SealTone =
  | "built"
  | "measured"
  | "proposed"
  | "synthetic"
  | "disclosure"
  | "posture";

const SEAL_STYLE: Record<SealTone, string> = {
  built: "bg-emerald-500/80 text-background",
  measured: "bg-primary text-primary-foreground",
  proposed: "bg-sky-500/80 text-background",
  synthetic: "bg-amber-500/80 text-background",
  disclosure: "bg-amber-500/80 text-background",
  posture: "bg-primary text-primary-foreground",
};

function Seal({ tone, children }: { tone: SealTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}
    >
      {children}
    </span>
  );
}

function Provision({
  tone,
  children,
}: {
  tone: SealTone;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 text-muted-foreground">
      <span
        className={`mt-0.5 inline-flex shrink-0 items-center px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}
      >
        {tone}
      </span>
      <span>{children}</span>
    </div>
  );
}

function Article({
  n,
  title,
  kicker,
  accent = "border-border",
  seal,
  bodyClass = "",
  children,
}: {
  n: string;
  title: string;
  kicker?: string;
  accent?: string;
  seal?: ReactNode;
  bodyClass?: string;
  children: ReactNode;
}) {
  return (
    <motion.section
      className="mt-8 pt-6 border-t border-border"
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.45, ease: "easeOut" }}
    >
      <div className="flex items-baseline gap-3 mb-4">
        <span className="font-mono text-sm font-bold text-primary shrink-0 tabular-nums">
          §{n}
        </span>
        <div>
          <div className="flex items-center gap-2 mb-1">
            {kicker && (
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                {kicker}
              </span>
            )}
            {seal}
          </div>
          <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight leading-tight text-foreground">
            {title}
          </h2>
        </div>
      </div>
      <div
        className={`border-l-2 ${accent} pl-4 md:pl-6 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_code]:font-mono [&_code]:text-xs ${bodyClass}`}
      >
        {children}
      </div>
    </motion.section>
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
        className={timing.withinBudget ? "text-primary" : "text-red-400"}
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
