import { type ReactNode } from "react";
import { Link } from "wouter";
import { Header } from "@/components/Header";
import type { Verdict } from "@workspace/verigate-contract";

/**
 * VeriGate Bridge — PROPOSED visual demonstration.
 *
 * HONESTY: this page is a *design proposal*, not a working feature. Nothing here
 * calls any live service. Every number is illustrative. The actual end-to-end
 * chain it depicts is already runnable today as a CLI (`pnpm demo:verigate`);
 * this page only proposes how that chain would be visualized in-browser. The
 * "proposed" / "illustrative" framing is repeated deliberately throughout.
 */

// ── Illustrative (NON-LIVE) data ──────────────────────────────────────────────
// These mirror the shape of real outputs but are hand-authored sample values for
// the mockup. They are NOT produced by the edge library or the core API here.
interface SampleScenario {
  kind: string;
  label: string;
  verdict: Verdict;
  confidence: number;
  latencyMicros: number;
  note: string;
}

const SAMPLE_SCENARIOS: SampleScenario[] = [
  { kind: "clean", label: "Clean track", verdict: "verified", confidence: 92, latencyMicros: 211, note: "Valid track, current codebook." },
  { kind: "drifted", label: "Codebook drift", verdict: "caveated", confidence: 86, latencyMicros: 404, note: "Unknown codebook version (soft flag)." },
  { kind: "corrupted", label: "Silent corruption", verdict: "rejected", confidence: 20, latencyMicros: 170, note: "Field mutated after checksum (hard)." },
  { kind: "injected", label: "Codeword injection", verdict: "rejected", confidence: 21, latencyMicros: 146, note: "Physically impossible value (hard)." },
  { kind: "incoherent", label: "Cross-field incoherence", verdict: "caveated", confidence: 90, latencyMicros: 153, note: "Supersonic at low altitude (soft)." },
  { kind: "forged", label: "Forged codeword", verdict: "rejected", confidence: 21, latencyMicros: 383, note: "CRTA tag mismatch — caught only by round-trip." },
];

const SAMPLE_AGENTS: { role: string; passed: boolean; confidence: number }[] = [
  { role: "Receipt digest, payload availability & re-derivation agreement", passed: true, confidence: 96 },
  { role: "Codebook drift / version & cross-field consistency", passed: true, confidence: 90 },
  { role: "Adversarial mismatch / codeword injection", passed: true, confidence: 88 },
  { role: "Codeword round-trip attestation (CRTA)", passed: true, confidence: 94 },
  { role: "Audit-trail assembly & confidence proposal", passed: true, confidence: 92 },
];

const VERDICT_STYLE: Record<Verdict, string> = {
  verified: "border-primary/40 bg-primary/10 text-primary",
  caveated: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/40 bg-red-500/10 text-red-300",
};

export default function BridgeDemo() {
  const issued = new Date().getFullYear();
  const featured = SAMPLE_SCENARIOS[0]; // "clean" → VERIFIED, used in the walkthrough

  return (
    <div className="min-h-screen bg-background text-foreground bg-grid">
      <Header />

      {/* Persistent proposed-design banner */}
      <div className="sticky top-20 z-40 border-y border-sky-500/40 bg-sky-500/10 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-6 py-2 flex items-center gap-3 text-[11px] md:text-xs font-mono uppercase tracking-widest text-sky-200">
          <Seal tone="proposed">Proposed visual</Seal>
          <span className="text-sky-100/80">
            The pipeline visualization (§1–§3) is a concept with illustrative values · the RTOS demonstrator (§4) is real &amp; runnable
          </span>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-6 pt-10 pb-24">
        {/* Masthead */}
        <section className="border border-border bg-card/40 p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
                Design proposal · concept mockup
              </div>
              <h1 className="font-serif text-2xl md:text-4xl font-bold tracking-tight leading-tight">
                VeriGate Bridge — Proposed Visual Demonstration
              </h1>
              <p className="mt-3 text-sm text-muted-foreground max-w-2xl leading-relaxed">
                A proposed in-browser view of the full attestation chain:{" "}
                <strong className="text-foreground">edge gate → ledger uplink → independent core re-derivation → Guardian Posse bridge</strong>.
                This page is a <strong className="text-foreground">design only</strong> — it is{" "}
                <strong className="text-foreground">not wired to any live service</strong>.
              </p>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground shrink-0">
              <div>VG-BRIDGE-DESIGN</div>
              <div>rev. A · {issued}</div>
              <div className="mt-1 text-sky-300">Visual: Proposed</div>
              <div className="text-primary">RTOS demo (§4): Real</div>
            </div>
          </div>

          <div className="mt-6 border-l-2 border-sky-500/40 pl-4 text-sm text-muted-foreground leading-relaxed">
            <strong className="text-foreground">What is real today.</strong> The chain depicted
            below is already runnable as a command-line demo against the real edge
            library and the real core API:
            <code className="mx-1 px-1.5 py-0.5 bg-background/60 text-foreground text-xs">pnpm demo:verigate</code>.
            This page proposes how that same flow <em>could</em> be presented
            visually. The visual integration shown here has{" "}
            <strong className="text-foreground">not been built</strong>.{" "}
            A separate part <em>is</em> real and runnable: the encode→queue→decode
            pipeline now runs under the actual FreeRTOS scheduler (simulator mode, build
            host) — see{" "}
            <Link href="/rtos" className="text-primary hover:underline">the working RTOS demo</Link>.
          </div>
        </section>

        {/* Pipeline overview */}
        <Article n="1" title="The proposed pipeline" kicker="Concept" seal={<Seal tone="proposed">Proposed</Seal>}>
          <p>
            Four stages, left to right. Each stage would render the real artifact
            it produces. The layout below is a wireframe; the arrows show data
            flow, not a live connection.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            {[
              { n: "1", name: "EDGE", desc: "Synthetic telemetry → deterministic gate → digest-stamped receipt" },
              { n: "2", name: "UPLINK", desc: "POST receipt to the core ledger (/verigate/receipts)" },
              { n: "3", name: "CORE", desc: "Independent re-derivation from payload (multi-agent consensus)" },
              { n: "4", name: "BRIDGE", desc: "Guardian Posse relay status (live or dormant)" },
            ].map((s, i) => (
              <div key={s.n} className="relative border border-dashed border-border bg-background/40 p-3">
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  Stage {s.n}
                </div>
                <div className="font-mono font-bold text-primary mt-0.5">{s.name}</div>
                <div className="text-xs mt-1 leading-snug">{s.desc}</div>
                {i < 3 && (
                  <div className="hidden md:block absolute -right-2.5 top-1/2 -translate-y-1/2 text-border text-lg">›</div>
                )}
              </div>
            ))}
          </div>
        </Article>

        {/* Walkthrough of the featured scenario */}
        <Article
          n="2"
          title="Stage-by-stage walkthrough (illustrative)"
          kicker={`Sample scenario: ${featured.label}`}
          seal={<Seal tone="proposed">Proposed</Seal>}
        >
          <p>
            A worked example using illustrative figures for the{" "}
            <strong className="text-foreground">clean track</strong> scenario.
            None of these values are computed live on this page.
          </p>

          {/* Stage 1 — EDGE */}
          <StageCard step="1" name="EDGE" subtitle="Deterministic gate on the build host">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest border ${VERDICT_STYLE[featured.verdict]}`}>
                {featured.verdict}
              </span>
              <Metric label="confidence" value={String(featured.confidence)} />
              <Metric label="latency" value={`${featured.latencyMicros} µs`} />
              <Metric label="digest" value="sha256: 7e1a…(illustrative)" />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              The receipt <code>digest</code> is a non-keyed SHA-256 — it detects
              corruption, not forgery.
            </p>
          </StageCard>

          {/* Stage 2 — UPLINK */}
          <StageCard step="2" name="UPLINK" subtitle="Receipt persisted to the core ledger">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <Metric label="ledger" value="ok = true" />
              <Metric label="receipt id" value="rcpt-…-0 (illustrative)" />
              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest bg-amber-500/80 text-background">
                stored locally
              </span>
            </div>
          </StageCard>

          {/* Stage 3 — CORE */}
          <StageCard step="3" name="CORE" subtitle="Re-derived from payload — receipt is not trusted">
            <div className="flex flex-wrap items-center gap-3 mb-3 text-xs">
              <span className="inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest border border-primary/40 bg-primary/10 text-primary">
                verified
              </span>
              <Metric label="calibrated" value="92" />
              <Metric label="replay" value="stable" />
              <span className="text-primary text-xs">agrees with edge</span>
            </div>
            <div className="space-y-1.5">
              {SAMPLE_AGENTS.map((a) => (
                <div key={a.role} className="text-xs flex items-start gap-2">
                  <span className={`font-mono ${a.passed ? "text-primary" : "text-red-400"}`}>
                    {a.passed ? "✓" : "✗"}
                  </span>
                  <span className="text-muted-foreground">
                    {a.role} <span className="text-foreground">({a.confidence})</span>
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] italic text-muted-foreground">
              Agents are deterministic heuristics, not LLM-grounded; calibration
              is an honest pass-through (no fitted golden set).
            </p>
          </StageCard>

          {/* Stage 4 — BRIDGE */}
          <StageCard step="4" name="BRIDGE" subtitle="External Guardian Posse relay">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <Metric label="platform" value="gpcybersecurity.com" />
              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest bg-amber-500/80 text-background">
                Dormant · local-only
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              The bridge stays dormant until <code>CROSS_PLATFORM_SSO_SECRET</code>{" "}
              is set on the core <em>and</em> the remote Fleet API accepts the
              session. Until the remote endpoint is configured to accept the relay
              (it currently declines with HTTP 403, "Fleet API not configured"),
              the honest state is local-only.
            </p>
          </StageCard>
        </Article>

        {/* Scenario spread */}
        <Article
          n="3"
          title="Proposed scenario board (illustrative)"
          kicker="Verdict spread"
          seal={<Seal tone="proposed">Proposed</Seal>}
        >
          <p>
            The visual would run a battery of scenarios and show the verdict
            spread. Sample outcomes below are illustrative, not live.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            {SAMPLE_SCENARIOS.map((s) => (
              <div key={s.kind} className="border border-dashed border-border bg-background/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm text-foreground">{s.label}</span>
                  <span className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest border ${VERDICT_STYLE[s.verdict]}`}>
                    {s.verdict}
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-mono text-muted-foreground">
                  conf {s.confidence} · {s.latencyMicros} µs
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{s.note}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 text-xs font-mono text-muted-foreground">
            illustrative tally: verified=1 · caveated=2 · rejected=3
          </div>
        </Article>

        {/* Working RTOS demo + live-data swap (REAL, not proposed) */}
        <Article
          n="4"
          title="The working RTOS demo — and how live data swaps in"
          kicker="Real & runnable"
          seal={<Seal tone="built">Real demo</Seal>}
        >
          <p>
            Everything above is a <strong>proposed picture</strong>. This part is
            different — it is <strong>real and runs today</strong>. The{" "}
            encode → queue → decode pipeline now runs under the{" "}
            <strong>actual FreeRTOS scheduler</strong> (in its &ldquo;simulator&rdquo;
            mode on a normal build computer). One task encodes telemetry and puts each
            message on a real RTOS queue; a second task takes it off, runs the gate,
            decodes, and checks the message came back bit-for-bit exact — and damaged
            or faked messages are caught on purpose.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link
              href="/rtos"
              data-testid="link-rtos-demo"
              className="inline-flex items-center border border-primary/50 bg-primary/10 hover:bg-primary/20 transition-colors px-3 py-2 font-mono text-xs uppercase tracking-widest text-primary"
            >
              → See the working RTOS demo
            </Link>
            <code className="px-1.5 py-0.5 bg-background/60 text-foreground text-xs">
              make -C native/atombeam-codec-harness gate
            </code>
          </div>

          <div className="mt-5 border-l-2 border-primary/40 pl-4">
            <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
              The one doorway — how we plug in live data
            </div>
            <p>
              Going live does not mean rebuilding the system. All the encoding and
              decoding goes through <strong>one small doorway</strong> (a single adapter
              file, <code>neurpac_codec.h</code>). Today a{" "}
              <strong>stand-in codec</strong> sits behind that doorway. To go live you
              swap <em>only</em> what stands behind it — three things:
            </p>
            <ul className="mt-2 space-y-1.5 list-none">
              <li className="flex gap-2">
                <span className="text-primary font-mono">1.</span>
                <span>The <strong>decoder</strong> sends its <strong>real</strong> decoded fields instead of made-up tracks.</span>
              </li>
              <li className="flex gap-2">
                <span className="text-primary font-mono">2.</span>
                <span>The <strong>encoder</strong> sends its <strong>real</strong> keyed stamp (the CRTA) instead of made-up bits.</span>
              </li>
              <li className="flex gap-2">
                <span className="text-primary font-mono">3.</span>
                <span>The <strong>codebook</strong> is the one the codec <strong>actually used</strong>, not a value typed in by hand.</span>
              </li>
            </ul>
            <p className="mt-2">
              Everything in front of the doorway — the queue, the gate, the checks, the
              receipts — stays exactly the same. That is why this demo already proves the
              plumbing: when AtomBeam sends the real codec and codebook, you add one file
              behind the doorway and relink, and nothing else changes.
            </p>
          </div>

          <div className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 text-xs">
            <p className="text-amber-200/90 font-semibold mb-1">Honest limit — and where this fits.</p>
            <p className="text-muted-foreground">
              This uses the <strong className="text-foreground">real FreeRTOS scheduler</strong>, but in{" "}
              <strong className="text-foreground">simulator mode on a normal computer</strong> — not a real
              small device, not a timing or memory proof, and not a safety certificate.
              Used this way, FreeRTOS is <strong className="text-foreground">free</strong>, which fits grid and
              industrial-edge telemetry well. A safety-certified job (for example drones
              under DO-178C) needs a <strong className="text-foreground">paid, certified</strong> RTOS such as
              SafeRTOS or VxWorks Cert Edition. Because SafeRTOS is largely
              API-compatible with FreeRTOS, this free demo is the on-ramp: prove it here for free, and
              graduate to the paid certified version when a funded program exists.
            </p>
          </div>
        </Article>

        {/* Downloads: integration white paper + freestanding edge gate */}
        <Article
          n="5"
          title="Integration white paper & freestanding edge gate"
          kicker="Engineering reference"
          seal={<Seal tone="built">Real files</Seal>}
        >
          <p>
            The engineering work behind this proposed visual is written up as a
            downloadable white paper with a concrete, per-team integration
            checklist (decoder, encoder, SDK/keys, core/ops) and the RTOS port
            requirements. These are <strong className="text-foreground">real files in the repository</strong>, not mockups.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="block border border-primary/40 bg-primary/5 hover:bg-primary/10 transition-colors p-4 group">
              <a
                href="/atombeam-grid/bridge/VeriGate-Bridge-Integration-Whitepaper.pdf"
                download
                data-testid="link-download-whitepaper"
                className="block"
              >
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  VG-BRIDGE-WP · rev. A
                </div>
                <div className="mt-1 font-mono font-bold text-primary group-hover:underline">
                  ↓ Download white paper + checklist (PDF)
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Print-ready PDF: a plain-language big-picture explainer, the wire
                  contract, a per-team checklist, and the RTOS validation ladder.
                </div>
              </a>
              <a
                href="/atombeam-grid/bridge/VeriGate-Bridge-Integration-Whitepaper.md"
                download
                data-testid="link-download-whitepaper-md"
                className="mt-2 inline-block font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
              >
                or get the Markdown source
              </a>
            </div>
            <div className="block border border-border bg-background/40 p-4">
              <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Freestanding edge gate · implemented & wired
              </div>
              <div className="mt-1 font-mono font-bold text-foreground">
                abgate.hpp + abgate.cpp
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                In-repo at{" "}
                <code>native/atombeam-codec-harness/{"{include/abgate/abgate.hpp, src/abgate.cpp}"}</code>.
                A real freestanding implementation — no heap, no exceptions, no OS
                or libc dependency beyond the {"<cstdint>/<cstddef>"} allowlist; crypto
                and math are caller-injected vtables. It compiles under the same
                strict freestanding flags as the codec core and is wired into the
                portability gate: the harness exercises it with clean / stale /
                corrupted / forged / incoherent inputs and the gate verifies the
                verdicts and confidence ordering on every run. It pins the on-target
                API shape and logic, and it now also runs inside the FreeRTOS
                demonstrator under the real scheduler (simulator mode, build host) — it
                still does not execute on real device hardware.
              </div>
            </div>
          </div>
        </Article>

        {/* Honesty footer */}
        <Article n="6" title="Honesty & status" kicker="Disclosure" seal={<Seal tone="disclosure">Disclosure</Seal>}>
          <Provision tone="proposed">
            The in-browser bridge <strong>visualization (§1–§3)</strong> is a{" "}
            <strong>proposed design</strong> and is <strong>not implemented</strong>.
          </Provision>
          <Provision tone="synthetic">
            All telemetry and figures shown are <strong>synthetic / illustrative</strong>,
            authored for the mockup — not produced by the edge library or core API here.
          </Provision>
          <Provision tone="built">
            The underlying chain is real and runnable today as a CLI:{" "}
            <code>pnpm demo:verigate</code>.
          </Provision>
          <Provision tone="built">
            The <strong>RTOS demonstrator (§4)</strong> is real and runnable — the
            encode→queue→decode pipeline runs under the FreeRTOS scheduler (simulator
            mode, build host) via{" "}
            <code>make -C native/atombeam-codec-harness gate</code>.
          </Provision>
          <Provision tone="disclosure">
            The receipt digest is corruption-evidence, <strong>not authentication</strong>.
            The Guardian Posse bridge is dormant until keyed and accepted by the
            remote platform.
          </Provision>

          <div className="mt-6 flex flex-wrap gap-4 text-sm">
            <Link href="/verigate" className="text-primary hover:underline font-mono uppercase tracking-widest text-xs">
              → VeriGate specification
            </Link>
            <Link href="/" className="text-muted-foreground hover:text-primary font-mono uppercase tracking-widest text-xs">
              → Home
            </Link>
          </div>
        </Article>

        <div className="mt-10 pt-6 border-t border-border text-xs font-mono uppercase tracking-widest text-muted-foreground text-right">
          VG-BRIDGE-DESIGN · rev. A · {issued} · Visual proposed — RTOS demo (§4) real
        </div>
      </main>
    </div>
  );
}

// ── Local presentational components (match the VeriGate document aesthetic) ────
type SealTone = "built" | "measured" | "proposed" | "synthetic" | "disclosure" | "posture";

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
    <span className={`inline-flex shrink-0 items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}>
      {children}
    </span>
  );
}

function Provision({ tone, children }: { tone: SealTone; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-muted-foreground">
      <span className={`mt-0.5 inline-flex shrink-0 items-center px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}>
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
  seal,
  children,
}: {
  n: string;
  title: string;
  kicker?: string;
  seal?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-8 pt-6 border-t border-border">
      <div className="flex items-baseline gap-3 mb-4">
        <span className="font-mono text-sm font-bold text-primary shrink-0 tabular-nums">§{n}</span>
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
      <div className="border-l-2 border-border pl-4 md:pl-6 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_code]:font-mono [&_code]:text-xs">
        {children}
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="font-mono font-medium text-sm">{value}</div>
    </div>
  );
}

function StageCard({
  step,
  name,
  subtitle,
  children,
}: {
  step: string;
  name: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-4 border border-dashed border-border bg-background/40 p-4">
      <div className="flex items-baseline gap-2 mb-3">
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Stage {step}</span>
        <span className="font-mono font-bold text-primary">{name}</span>
        <span className="text-xs text-muted-foreground">— {subtitle}</span>
      </div>
      {children}
    </div>
  );
}
