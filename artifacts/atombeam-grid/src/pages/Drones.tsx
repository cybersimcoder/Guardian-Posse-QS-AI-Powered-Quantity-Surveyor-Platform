import { Header } from "@/components/Header";
import { EnergrationWordmark } from "@/components/EnergrationWordmark";
import { DronesCertPipeline } from "@/components/DronesCertPipeline";
import { ValidationMethod } from "@/components/ValidationMethod";
import { gateTotals } from "@/data/rtosGateReport";
import { pipelineCounts } from "@/data/dronesCert";

const BASE = import.meta.env.BASE_URL;
const totals = gateTotals();
const counts = pipelineCounts();

/**
 * What the drones path inherits from the VeriGate work. Each item is something
 * that is REAL and re-derivable on the build host today — the honest precondition
 * for a VxWorks port — not a claim of on-target execution or certification.
 */
const FOUNDATION: { title: string; body: string; href: string; cta: string }[] = [
  {
    title: "The freestanding portable core",
    body:
      "The codec VeriGate verifies is the same OS-independent C/C++ core the drones path would port. It compiles freestanding — no host libc, no dynamic allocation on the hot path — which is the precondition every avionics RTOS toolchain demands before anything else.",
    href: "rtos",
    cta: "RTOS portability gate",
  },
  {
    title: "A machine-checked portability proof",
    body:
      `The boundary is not asserted — it is proved by "make gate": a freestanding strict compile, an allowlist symbol/header scan, and codec correctness + determinism. ${totals.failed === 0 ? `All ${totals.total} checks pass` : `${totals.total - totals.failed}/${totals.total} checks pass`} on the build host. A skipped check never reads as a pass.`,
    href: "rtos-sdk",
    cta: "SDK readiness check",
  },
  {
    title: "The re-derivation discipline",
    body:
      "VeriGate trusts a decode boundary only when two independent derivations agree. That same multi-agent verification discipline is what a drone program's evidence package is built from — applied to the codec boundary, not bolted on after the fact.",
    href: "verigate",
    cta: "Edge Verification Gate",
  },
  {
    title: "Accountable receipts",
    body:
      "Each verdict is persisted to a durable evidence ledger and wired to the Guardian Posse\u2122 relay — which stays dormant until a live session is configured. The record-keeping is real; the live exchange begins only when a program turns it on.",
    href: "pipeline",
    cta: "Live pipeline",
  },
];

export function Drones() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="container mx-auto px-6 pt-32 pb-20 flex flex-col gap-16">
        {/* Hero */}
        <header className="max-w-3xl">
          <div className="font-mono text-xs uppercase tracking-[0.3em] text-primary/80 mb-4">
            Drones vertical · VxWorks avionics · honest posture
          </div>
          <h1 className="font-serif text-4xl md:text-5xl font-bold leading-tight mb-5">
            From the VeriGate core to a VxWorks drone &mdash; the honest path
          </h1>
          <p className="text-muted-foreground text-lg leading-relaxed">
            The drones vertical takes everything proven in VeriGate &mdash; the freestanding codec,
            the machine-checked portability boundary, the re-derivation discipline &mdash; and traces
            it toward <strong className="text-foreground">VxWorks</strong> (Wind River), the primary
            commercial avionics RTOS. This page shows what is genuinely re-derivable today, what is a
            committed scaffold, and what every drone certification regime still requires &mdash; with
            the owner of each gap named.
          </p>
        </header>

        {/* Honest boundary — stated up front */}
        <div className="border-l-2 border-amber-500/50 bg-amber-500/5 pl-5 py-4 max-w-3xl">
          <p className="text-amber-200/90 font-semibold mb-1 text-sm uppercase tracking-widest font-mono">
            Read this first
          </p>
          <p className="text-muted-foreground leading-relaxed text-sm">
            There is <strong className="text-foreground">no licensed Wind River toolchain</strong> and{" "}
            <strong className="text-foreground">no certification run</strong> in this repo. Nothing here
            is &ldquo;VxWorks-built,&rdquo; &ldquo;certified,&rdquo; &ldquo;qualified,&rdquo; or
            &ldquo;airworthy.&rdquo; The VxWorks build profiles are reviewable{" "}
            <strong className="text-foreground">templates</strong>; each certification is described by
            that regime&rsquo;s <em>own</em> requirements, paired with AtomBeam&rsquo;s honest earned
            posture, the explicit gap, and who owns it. A precondition is real engineering &mdash; never
            compliance, a Design Assurance Level, or a safety level.
          </p>
        </div>

        {/* At-a-glance counts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-border border border-border text-center max-w-2xl">
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-primary">{counts.proven}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Proven on host
            </div>
          </div>
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-sky-300">{counts.scaffolded}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Scaffolded
            </div>
          </div>
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-amber-300">{counts["not-started"]}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Honestly ahead
            </div>
          </div>
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-foreground">
              {totals.total - totals.failed}/{totals.total}
            </div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Gate checks pass
            </div>
          </div>
        </div>

        {/* §1 — The VeriGate foundation */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§1</span>
            What the drones path inherits from VeriGate
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The drones vertical is not a fresh start. Everything below is real and re-derivable on the
            build host today &mdash; the honest precondition a VxWorks port builds on. None of it is
            execution on, or certification for, VxWorks.
          </p>
          <div className="grid md:grid-cols-2 gap-4">
            {FOUNDATION.map((f) => (
              <div
                key={f.title}
                className="border border-border bg-background/40 p-5 flex flex-col gap-3"
              >
                <div className="font-bold text-foreground">{f.title}</div>
                <p className="text-sm text-muted-foreground leading-relaxed flex-1">{f.body}</p>
                <a
                  href={`${BASE}${f.href}`}
                  className="font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
                >
                  {f.cta} &rarr;
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* §2 — Pipeline + cert matrix + SDK kit (shared component) */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§2</span>
            VxWorks pipeline, certification matrix &amp; SDK kit
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The path from the proven core to a VxWorks deployment, AtomBeam&rsquo;s earned posture toward
            each certification a drone program carries &mdash; DO-178C (+DO-330/331), DO-326A/356A,
            DO-254, IEC 61508, and CMMC / NIST 800-171 &mdash; and the reviewable SDK templates that
            need a licensed toolchain to build.
          </p>
          <DronesCertPipeline />
        </section>

        {/* §3 — The validation method + context-aware path forward */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§3</span>
            The validation method &amp; the path forward
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-8">
            The matrix above shows <em>where this repo stands</em>. This shows{" "}
            <em>how the work is supposed to be done</em> &mdash; a repeatable validation method any SDK
            can be run through to produce the same kind of regime-grounded evidence, followed by an
            honest, context-aware projection of the path forward.
          </p>
          <ValidationMethod />
        </section>

        {/* CTA / cross-links */}
        <div className="flex flex-wrap gap-4 pt-6 border-t border-border">
          <a
            href="https://energration.com/contact"
            target="_blank"
            rel="noreferrer"
            className="inline-flex px-7 py-3.5 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(0,229,255,0.2)]"
          >
            Scope a VxWorks drones proof
          </a>
          <a
            href={`${BASE}rtos`}
            className="inline-flex px-7 py-3.5 border border-border bg-background/50 text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            RTOS portability gate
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
          The portability gate proves an OS-independent boundary and codec correctness on the build host
          only. It is not execution on, or certification for, VxWorks or any RTOS. The certification
          regimes named here are each program&rsquo;s own requirements, reproduced as criteria &mdash;
          not AtomBeam claims.
        </div>
      </footer>
    </div>
  );
}

export default Drones;
