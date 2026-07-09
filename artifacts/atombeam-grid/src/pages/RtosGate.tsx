import { Header } from "@/components/Header";
import { EnergrationWordmark } from "@/components/EnergrationWordmark";
import { DronesCertPipeline } from "@/components/DronesCertPipeline";
import { MaritimeCertPosture } from "@/components/MaritimeCertPosture";
import {
  GATE_REPORT,
  gateTotals,
  type GateGroup,
  type GateCheck,
} from "@/data/rtosGateReport";
import {
  RTOS_TARGETS,
  ATOMBEAM_STATUS_META,
  TARGET_CERT_META,
  TIER_META,
  OVERRIDE_RULE,
  targetsByTier,
  type RtosTarget,
} from "@/data/rtosTargets";

const BASE = import.meta.env.BASE_URL;
const totals = gateTotals();

/**
 * On-target validation roadmap — the honest gap between what the host gate proves
 * and what real RTOS validation looks like. Each step references a real, public
 * conformance approach we do NOT run yet; this is a roadmap, not a claim.
 */
const ROADMAP: {
  step: string;
  status: "done" | "next" | "future";
  body: string;
  ref?: { label: string; href: string };
}[] = [
  {
    step: "Host portability boundary + correctness",
    status: "done",
    body: "Freestanding strict compile, allowlist symbol/header scan, correctness + determinism — all on the build host. This is what the static + correctness gates above prove today.",
  },
  {
    step: "Run under a real RTOS scheduler (FreeRTOS POSIX simulator)",
    status: "done",
    body: "A telemetry encode→queue→decode demonstrator runs under the actual FreeRTOS kernel scheduler via its GCC/POSIX (Linux) simulator port — real tasks, a real queue, the edge gate + reference codec in the loop — on the build host. This proves the integration and scheduling model works end to end. It is still host-side: not execution on MCU hardware, not a WCET/footprint proof, and not certification.",
    ref: {
      label: "FreeRTOS/FreeRTOS-Kernel (GCC/POSIX port)",
      href: "https://github.com/FreeRTOS/FreeRTOS-Kernel",
    },
  },
  {
    step: "Compile under each target RTOS toolchain",
    status: "next",
    body: "Build the core with the target's SDK (e.g. Zephyr west + its Newlib/Picolibc, FreeRTOS port headers) to confirm the freestanding boundary holds against that platform's libc and ABI — still a build-time proof, now on the real toolchain.",
    ref: {
      label: "zephyrproject-rtos/zephyr",
      href: "https://github.com/zephyrproject-rtos/zephyr",
    },
  },
  {
    step: "On-target conformance + RTOS API validation",
    status: "future",
    body: "Run the codec inside a target image and exercise it from the RTOS scheduler under a real conformance harness — the level of evidence ARM's CMSIS-RTOS2 validation suite and Zephyr's ztest/twister produce. We do not run these yet.",
    ref: {
      label: "ARM-software/CMSIS-RTOS2_Validation",
      href: "https://github.com/ARM-software/CMSIS-RTOS2_Validation",
    },
  },
  {
    step: "Timing & footprint characterization on hardware",
    status: "future",
    body: "Measure worst-case path timing and memory footprint on representative MCU hardware (the role of an RTOS benchmark suite). Required before any timing or determinism claim — none is made here.",
    ref: {
      label: "zephyrproject-rtos/rtos-benchmark",
      href: "https://github.com/zephyrproject-rtos/rtos-benchmark",
    },
  },
];

const ROADMAP_STATUS_META: Record<
  (typeof ROADMAP)[number]["status"],
  { label: string; badge: string; dot: string }
> = {
  done: {
    label: "Proven today",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  next: {
    label: "Next step",
    badge: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
  future: {
    label: "Not done yet",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
};

function CheckRow({ check }: { check: GateCheck }) {
  return (
    <div className="flex items-start gap-3 py-2 border-b border-border/40 last:border-0">
      <span
        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          check.ok
            ? "bg-primary/15 text-primary"
            : "bg-red-500/15 text-red-300"
        }`}
        aria-hidden
      >
        {check.ok ? "✓" : "✕"}
      </span>
      <div className="min-w-0">
        <div className="font-mono text-xs text-foreground">{check.name}</div>
        <div className="text-xs text-muted-foreground">{check.detail}</div>
      </div>
    </div>
  );
}

function GateColumn({ group }: { group: GateGroup }) {
  const passed = group.total - group.failed;
  const clean = group.failed === 0;
  return (
    <div className="border border-border bg-background/40 rounded-none">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <div className="text-sm font-bold">{group.title}</div>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
            {group.kind === "static"
              ? "Static analysis"
              : group.kind === "runtime-sim"
                ? "FreeRTOS POSIX simulator"
                : "Runtime execution"}
          </div>
        </div>
        <span
          className={`shrink-0 rounded px-2 py-1 text-xs font-mono uppercase tracking-widest ${
            clean
              ? "border border-primary/40 bg-primary/10 text-primary"
              : "border border-red-500/40 bg-red-500/10 text-red-300"
          }`}
        >
          {passed}/{group.total}
        </span>
      </div>
      <div className="px-4 py-2">
        {group.checks.map((c) => (
          <CheckRow key={c.name} check={c} />
        ))}
      </div>
    </div>
  );
}

function TargetCard({ target }: { target: RtosTarget }) {
  const ab = ATOMBEAM_STATUS_META[target.atomBeamStatus];
  const cert = TARGET_CERT_META[target.targetCert];
  return (
    <div className="border border-border bg-background/40 p-5 rounded-none flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-bold text-foreground">{target.name}</div>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
            {target.vendor} · {target.license}
          </div>
        </div>
        <span className={`shrink-0 rounded px-2 py-1 text-xs font-mono uppercase tracking-widest flex items-center gap-1.5 ${ab.badge}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${ab.dot}`} />
          {ab.label}
        </span>
      </div>

      <div>
        <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
          Target&rsquo;s own posture
        </div>
        <span className={`inline-block rounded px-2 py-0.5 text-xs font-mono uppercase tracking-widest ${cert.badge}`}>
          {cert.label}
        </span>
        <ul className="mt-2 space-y-1">
          {target.standards.map((s) => (
            <li key={s} className="text-xs text-muted-foreground flex gap-2">
              <span className="text-primary/88">·</span>
              <span>{s}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed border-t border-border/40 pt-3">
        {target.note}
      </p>
    </div>
  );
}

export default function RtosGate() {
  return (
    <div className="min-h-screen w-full flex flex-col font-sans bg-background">
      <Header />

      {/* Masthead / letterhead */}
      <section className="pt-32 pb-12 border-b border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10" />
        <div className="container mx-auto px-6 max-w-5xl relative z-10">
          <div className="flex items-center gap-3 text-xs font-mono uppercase tracking-widest text-muted-foreground mb-6">
            <span className="font-bold text-foreground">AtomBeam</span>
            <span>×</span>
            <span>Energration</span>
            <span className="text-primary">·</span>
            <span>Edge Verification Gate</span>
          </div>
          <h1 className="font-serif text-4xl md:text-5xl font-bold leading-tight mb-4">
            RTOS Portability &amp; Target-Compliance Specification
          </h1>
          <p className="text-muted-foreground text-lg max-w-3xl leading-relaxed">
            A formal specification of what the verification harness proves about the
            codec&rsquo;s portability boundary, and an honest posture toward each
            real-time operating system a deployment might target.
          </p>

          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-px bg-border border border-border text-center">
            <div className="bg-background px-4 py-4">
              <div className="text-2xl font-bold text-primary">{totals.passed}/{totals.total}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Gate checks</div>
            </div>
            <div className="bg-background px-4 py-4">
              <div className="text-2xl font-bold text-foreground uppercase">{GATE_REPORT.overall}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Overall</div>
            </div>
            <div className="bg-background px-4 py-4">
              <div className="text-2xl font-bold text-foreground">4</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Gate families: correctness · portability · FreeRTOS demo · SafeRTOS subset</div>
            </div>
            <div className="bg-background px-4 py-4">
              <div className="text-2xl font-bold text-foreground">{RTOS_TARGETS.length}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Targets surveyed</div>
            </div>
          </div>
        </div>
      </section>

      <main className="container mx-auto px-6 max-w-5xl py-12 flex flex-col gap-16">
        {/* Article 1 — Scope */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-4">
            <span className="text-primary font-mono text-base mr-3">§1</span>
            Scope &amp; honest boundary
          </h2>
          <div className="space-y-4 text-muted-foreground leading-relaxed max-w-3xl">
            <p>
              The harness builds an <strong className="text-foreground">OS-independent C++ reference codec</strong> and
              subjects it to two gates: <strong className="text-foreground">Correctness</strong> (round-trip identity,
              tamper detection, deterministic fuzz, known-answer tests for SHA-256 / HMAC-SHA256 / CRC-32) and
              <strong className="text-foreground"> RTOS Portability</strong> (freestanding strict compile of the core under
              two C++ standard revisions, a symbol scan proving no heap / OS / libc dependency, no OS headers, a same-host
              byte-identical reproducible build, zero mutable global state with no pre-main static initializers, runtime determinism, bounded
              output, and a clean run under AddressSanitizer&nbsp;+ UndefinedBehaviorSanitizer). A third gate, the
              <strong className="text-foreground"> FreeRTOS telemetry demonstrator</strong>, then builds and runs an
              encode→queue→decode telemetry pipeline under the real FreeRTOS scheduler via its GCC/POSIX simulator port on
              the build host — a portability + functional proof, still host-side and never on-target, WCET, or certified.
              A fifth gate, <strong className="text-foreground">SafeRTOS-subset conformance</strong>, proves the codec + edge-gate
              RTOS integration stays inside the SafeRTOS-safe API subset (static-only allocation, no task deletion, no
              dynamic task/queue/timer creation, bounded resources), enforced both by a compile against a dynamic-allocation-disabled
              config and by an allowlist scanner. A sixth gate then <strong className="text-foreground">builds and runs that
              same subset source under static allocation</strong> — static tasks and a static queue, no kernel heap, no timers —
              under the real FreeRTOS scheduler via its GCC/POSIX simulator, proving the subset version actually round-trips
              telemetry and exercises the edge gate, not merely that it compiles. Together they are a portability precondition for
              a flight-critical DO-178C + SafeRTOS port — not SafeRTOS itself, not on-target, not WCET, not certification.
            </p>
            <div className="border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 text-sm">
              <p className="text-amber-200/90 font-semibold mb-1">What this proves — and what it does not.</p>
              <p>{GATE_REPORT.disclaimer}</p>
            </div>
            <div className="border-l-2 border-red-500/50 bg-red-500/5 pl-4 py-3 text-sm">
              <p className="text-red-200/90 font-semibold mb-1">
                Cryptographic algorithm choice is out of scope for this gate.
              </p>
              <p>
                This harness proves portability and codec correctness — it does not select,
                validate, or migrate any cryptographic primitive. The reference codec&rsquo;s
                integrity check here is CRC-32 / SHA-256 / HMAC-SHA256, unrelated to the
                asymmetric-crypto migration <strong className="text-foreground">Executive
                Order&nbsp;14144</strong> and <strong className="text-foreground">NSM-10</strong>{" "}
                direct (RSA/ECDSA&nbsp;→ FIPS&nbsp;203/204/205). No RTOS target below has been
                assessed against, or updated for, that migration. See{" "}
                <a
                  href={`${BASE}quantum-readiness`}
                  className="underline hover:text-foreground"
                >
                  Quantum Readiness
                </a>{" "}
                for this codebase&rsquo;s honest PQC posture — which today lives entirely in the
                audit chain (api-server), not in this RTOS pipeline.
              </p>
            </div>
          </div>
        </article>

        {/* Article 2 — Live gate report */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§2</span>
            Machine-checked gate report
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            Emitted by <code className="font-mono text-xs text-foreground">make gate</code> in{" "}
            <code className="font-mono text-xs text-foreground">native/atombeam-codec-harness</code>. Static portability
            checks run under the compiler, <code className="font-mono text-xs text-foreground">nm</code>,{" "}
            <code className="font-mono text-xs text-foreground">size</code> and{" "}
            <code className="font-mono text-xs text-foreground">readelf</code>; correctness and runtime checks run the
            compiled harness, including a pass instrumented with AddressSanitizer&nbsp;+ UndefinedBehaviorSanitizer. This
            page renders that same report verbatim.
          </p>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            <GateColumn group={GATE_REPORT.gates.correctness} />
            <GateColumn group={GATE_REPORT.gates.portability_static} />
            <GateColumn group={GATE_REPORT.gates.portability_runtime} />
            <GateColumn group={GATE_REPORT.gates.freertos_sim} />
            <GateColumn group={GATE_REPORT.gates.safertos_conformance} />
            <GateColumn group={GATE_REPORT.gates.safertos_run} />
          </div>

          <div className="mt-4 border-l-2 border-sky-500/50 bg-sky-500/5 pl-4 py-3 max-w-3xl text-sm">
            <p className="text-sky-200/90 font-semibold mb-1">
              The FreeRTOS column runs a real scheduler — on the build host.
            </p>
            <p className="text-muted-foreground">
              The fourth gate builds and runs a telemetry encode→queue→decode
              demonstrator under the actual FreeRTOS kernel scheduler via its GCC/POSIX
              (&ldquo;Linux simulator&rdquo;) port using pthreads. It exercises real FreeRTOS
              tasks, a real queue, and the edge gate + reference codec in the loop. This is a
              portability + functional proof only: it is <strong className="text-foreground">not</strong>{" "}
              execution on MCU hardware, <strong className="text-foreground">not</strong> a
              WCET/footprint measurement, and <strong className="text-foreground">not</strong>{" "}
              certification. Latency figures it reports are host wall-clock under the
              simulator — an ordering/functional signal, never a timing guarantee.
            </p>
          </div>

          <div className="mt-4 border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl text-sm">
            <p className="text-amber-200/90 font-semibold mb-1">
              The SafeRTOS column proves an API boundary — it is not SafeRTOS.
            </p>
            <p className="text-muted-foreground">
              The fifth gate proves the codec + edge-gate RTOS integration stays inside
              the <strong className="text-foreground">SafeRTOS-safe API subset</strong>:
              static-only allocation (<code className="font-mono text-xs text-foreground">xTaskCreateStatic</code>
              {" / "}<code className="font-mono text-xs text-foreground">xQueueCreateStatic</code> over
              caller-owned storage), no task deletion, no dynamic task/queue/timer
              creation, and bounded resources. It enforces this two ways: the reference
              integration is <strong className="text-foreground">compiled</strong> against a config with
              dynamic allocation disabled — so the kernel headers compile out{" "}
              <code className="font-mono text-xs text-foreground">xTaskCreate</code>,{" "}
              <code className="font-mono text-xs text-foreground">xQueueCreate</code>,{" "}
              <code className="font-mono text-xs text-foreground">vTaskDelete</code> and{" "}
              <code className="font-mono text-xs text-foreground">pvPortMalloc</code>, and any violation
              fails to compile — and an allowlist scanner independently confirms the subset.{" "}
              <strong className="text-foreground">This is not SafeRTOS.</strong> SafeRTOS
              (WITTENSTEIN high integrity systems) is a licensed, pre-certified kernel; it
              cannot be built against or certified here. This gate proves a portability{" "}
              <em>precondition</em> for a flight-critical DO-178C&nbsp;+ SafeRTOS port — it is{" "}
              <strong className="text-foreground">not</strong> on-target execution,{" "}
              <strong className="text-foreground">not</strong> a WCET proof, and{" "}
              <strong className="text-foreground">not</strong> certification.
            </p>
          </div>

          <div className="mt-4 border-l-2 border-primary/50 bg-primary/5 pl-4 py-3 max-w-3xl text-sm">
            <p className="text-primary/90 font-semibold mb-1">
              The sixth column proves the subset version actually runs — under static allocation.
            </p>
            <p className="text-muted-foreground">
              The static conformance gate proves the subset boundary; the sixth gate
              proves the <strong className="text-foreground">same SafeRTOS-safe source
              actually runs</strong>, not merely that it compiles. It is built with{" "}
              <strong className="text-foreground">static allocation only</strong> —{" "}
              <code className="font-mono text-xs text-foreground">xTaskCreateStatic</code>
              {" / "}<code className="font-mono text-xs text-foreground">xQueueCreateStatic</code>{" "}
              over caller-owned buffers, with{" "}
              <strong className="text-foreground">no kernel heap</strong> (no{" "}
              <code className="font-mono text-xs text-foreground">heap_*.c</code> linked),
              no software timers, and no task deletion — then run under the real FreeRTOS
              scheduler via the GCC/POSIX simulator. It round-trips telemetry
              (encode&rarr;static queue&rarr;decode) and exercises the edge gate,
              including a tampered-frame negative control. This is a functional /
              portability signal only: still <strong className="text-foreground">not</strong>{" "}
              SafeRTOS, <strong className="text-foreground">not</strong> on-target,{" "}
              <strong className="text-foreground">not</strong> a WCET/timing proof, and{" "}
              <strong className="text-foreground">not</strong> certification. The
              integration allocates nothing dynamically; the POSIX port&rsquo;s own thread
              plumbing still uses host libc, which a real target port would not.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs font-mono text-muted-foreground">
            <span>tool: {GATE_REPORT.tool}</span>
            <span>generated: {GATE_REPORT.generatedAt}</span>
            <span>host: {GATE_REPORT.host.system}/{GATE_REPORT.host.machine}</span>
            <span>compiler: {GATE_REPORT.host.compiler}</span>
          </div>

          <div className="mt-4 border-l-2 border-primary/40 bg-primary/5 pl-4 py-3 max-w-3xl text-sm text-muted-foreground">
            <span className="font-mono uppercase tracking-widest text-xs text-foreground/90 mr-2">
              Run it yourself
            </span>
            Clone the repo and run{" "}
            <code className="font-mono text-xs text-foreground">make gate</code> in{" "}
            <code className="font-mono text-xs text-foreground">native/atombeam-codec-harness</code>.
            It fails hard if the compiler, <code className="font-mono text-xs text-foreground">nm</code>,{" "}
            <code className="font-mono text-xs text-foreground">size</code>,{" "}
            <code className="font-mono text-xs text-foreground">readelf</code>,{" "}
            <code className="font-mono text-xs text-foreground">cmp</code>,{" "}
            <code className="font-mono text-xs text-foreground">grep</code>, or{" "}
            <code className="font-mono text-xs text-foreground">python3</code> is missing — a
            skipped check never reads as a pass — and it republishes this exact report. The same
            command also builds and runs both the FreeRTOS telemetry demonstrator (
            <code className="font-mono text-xs text-foreground">make run</code>) and the
            SafeRTOS-subset static-allocation run (
            <code className="font-mono text-xs text-foreground">make safertos-run</code>) in{" "}
            <code className="font-mono text-xs text-foreground">native/atombeam-codec-harness/freertos</code>,
            failing hard if <code className="font-mono text-xs text-foreground">make</code> or either run does.
          </div>
        </article>

        {/* Article 3 — RTOS target posture */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§3</span>
            RTOS-target compliance posture
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-4">
            Each target below lists <em>its own</em> certification posture — the regime that platform carries or pursues —
            reproduced as the gate criteria a deployment would have to clear. The colored status is{" "}
            <strong className="text-foreground">AtomBeam&rsquo;s honest position</strong> toward that target today, not a
            claim that any regime has been satisfied.
          </p>

          {/* Status legend */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
            {(["boundary", "precondition", "unproven", "conditional"] as const).map((s) => {
              const m = ATOMBEAM_STATUS_META[s];
              return (
                <div key={s} className="border border-border bg-background/40 p-3">
                  <span className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-mono uppercase tracking-widest ${m.badge}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                    {m.label}
                  </span>
                  <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{m.blurb}</p>
                </div>
              );
            })}
          </div>

          {targetsByTier().map(({ tier, targets }) => (
            <div key={tier} className="mb-8 last:mb-0">
              <h3 className="text-sm font-mono uppercase tracking-widest text-foreground border-b border-border pb-2 mb-4">
                {TIER_META[tier].label}
              </h3>
              <div className="grid md:grid-cols-2 gap-4">
                {targets.map((t) => (
                  <TargetCard key={t.id} target={t} />
                ))}
              </div>
            </div>
          ))}
        </article>

        {/* Article 4 — On-target validation roadmap */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§4</span>
            On-target validation roadmap
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The gate above proves a host-side boundary. Real RTOS validation is a
            ladder beyond it. Each step below names a public, real-world conformance
            approach &mdash; the steps marked <em>not done yet</em> are honestly
            outside what this harness establishes today, and would proceed under
            separate written validation per deployment.
          </p>

          <div className="mb-6 border border-primary/30 bg-primary/5 p-5 flex flex-wrap items-center justify-between gap-3 max-w-3xl">
            <div className="text-sm text-muted-foreground">
              <span className="font-bold text-foreground">
                Porting your own SDK?
              </span>{" "}
              Upload its source to the SDK → RTOS Compatibility Validator for a
              deterministic signal scan plus an advisory step-by-step plan.
            </div>
            <a
              href={`${BASE}rtos-sdk`}
              className="shrink-0 inline-flex items-center gap-2 rounded bg-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Open validator →
            </a>
          </div>

          <ol className="space-y-3">
            {ROADMAP.map((r, i) => {
              const m = ROADMAP_STATUS_META[r.status];
              return (
                <li
                  key={r.step}
                  className="border border-border bg-background/40 p-5 flex gap-4"
                >
                  <div className="font-mono text-sm text-muted-foreground/85 pt-0.5">
                    {String(i + 1).padStart(2, "0")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-foreground">{r.step}</span>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-mono uppercase tracking-widest ${m.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                        {m.label}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      {r.body}
                    </p>
                    {r.ref && (
                      <a
                        href={r.ref.href}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
                      >
                        {r.ref.label} ↗
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </article>

        {/* Article 5 — VxWorks drones pipeline + certification */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§5</span>
            VxWorks drones vertical — pipeline &amp; certification posture
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The drones vertical targets <strong className="text-foreground">VxWorks</strong> (Wind
            River), the primary commercial avionics RTOS. This section traces the path from SDK to a
            VxWorks deployment and AtomBeam&rsquo;s honest, earned posture toward each certification a
            drone program carries &mdash; DO-178C (+DO-330/331), DO-326A/356A, DO-254, IEC 61508, and
            CMMC / NIST 800-171. A precondition is real engineering a regime credits; it is never
            compliance, a Design Assurance Level, or a safety level.
          </p>
          <DronesCertPipeline />
        </article>

        {/* Article 6 — Maritime edge vertical */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§6</span>
            Maritime edge vertical — pipeline &amp; standards posture
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The maritime vertical targets <strong className="text-foreground">shipboard,
            unmanned-maritime, and tactical-terminal embedded nodes</strong>, where a naval-grade
            RTOS (e.g., VxWorks or INTEGRITY) or embedded Linux applies. The same freestanding
            boundary the gate proves is the shared starting point; everything maritime-specific is
            honestly <em>earlier</em> than the drones path &mdash; there are no committed maritime
            toolchain templates yet, and AtomBeam has performed no maritime build, run, or
            measurement. The maritime transport / C4ISR posture (Link 16, SATCOM, CANES / NIEF,
            PMW 160) is detailed separately in the{" "}
            <a
              href={`${BASE}#maritime`}
              className="font-mono text-sm text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
            >
              maritime C4ISR section
            </a>
            .
          </p>
          <MaritimeCertPosture />
        </article>

        {/* Article 7 — Override rule */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-4">
            <span className="text-primary font-mono text-base mr-3">§7</span>
            Override rule
          </h2>
          <div className="border-l-2 border-primary/50 bg-primary/5 pl-4 py-3 max-w-3xl">
            <p className="text-muted-foreground leading-relaxed">{OVERRIDE_RULE}</p>
          </div>
        </article>

        {/* Article 8 — Attestation */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-4">
            <span className="text-primary font-mono text-base mr-3">§8</span>
            Attestation
          </h2>
          <div className="border border-border bg-background/40 p-5 max-w-3xl text-sm text-muted-foreground leading-relaxed space-y-3">
            <p>
              <strong className="text-foreground">Built &amp; measured:</strong> the codec core, the verification harness,
              and the gate report on this page are real and re-derivable from{" "}
              <code className="font-mono text-xs text-foreground">native/atombeam-codec-harness</code> via{" "}
              <code className="font-mono text-xs text-foreground">make gate</code>.
            </p>
            <p>
              <strong className="text-foreground">Synthetic / reference:</strong> the reference codec is a demonstration of
              the verification methodology — it is <em>not</em> AtomBeam&rsquo;s proprietary codec. The CRTA tag uses a
              demonstration HMAC key and a non-FIPS software HMAC-SHA256.
            </p>
            <p>
              <strong className="text-foreground">Not represented:</strong> nothing here is represented as flight-critical,
              deterministic on, RTOS-certified, or safety-certified for any vertical. Targeting a named customer RTOS may or
              may not require updates as the real deployment platform and operational data arrive, and would proceed under
              separate written validation per deployment.
            </p>
          </div>
        </article>

        <div className="flex flex-wrap gap-4 pt-4 border-t border-border">
          <a
            href="https://energration.com/contact"
            target="_blank"
            rel="noreferrer"
            className="inline-flex px-7 py-3.5 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(0,229,255,0.2)]"
          >
            Scope a target RTOS proof
          </a>
          <a
            href={`${BASE}verigate`}
            className="inline-flex px-7 py-3.5 border border-border bg-background/50 text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            ← Edge Verification Gate
          </a>
          <a
            href={`${BASE}readiness`}
            className="inline-flex px-7 py-3.5 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
          >
            Readiness dashboard
          </a>
        </div>
      </main>

      <footer className="py-10 border-t border-border bg-background text-center text-xs font-mono text-muted-foreground flex flex-col items-center gap-4">
        <div className="flex items-center gap-3 text-sm uppercase tracking-wider">
          <span className="font-bold text-foreground">Guardian Posse&trade;</span>
          <span className="text-muted-foreground">×</span>
          <span className="font-bold text-foreground">Ark-Tos</span>
          <span className="text-primary">×</span>
          <EnergrationWordmark className="text-sm" showTM={false} />
        </div>
        <div className="opacity-80 max-w-3xl px-6">
          The portability gate proves an OS-independent boundary and codec correctness on the build host only. It is not
          execution on, or certification for, any RTOS. RTOS certification regimes named above are each target&rsquo;s own
          posture, reproduced as gate criteria — not AtomBeam claims.
        </div>
      </footer>
    </div>
  );
}
