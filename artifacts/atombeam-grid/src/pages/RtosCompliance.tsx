import { Header } from "@/components/Header";
import { EnergrationWordmark } from "@/components/EnergrationWordmark";
import {
  RTOS_TARGETS,
  ATOMBEAM_STATUS_META,
  TARGET_CERT_META,
  type RtosTarget,
} from "@/data/rtosTargets";
import { sortedVerticals, type VerticalReport } from "@/data/rtosVerticalReport";

const BASE = import.meta.env.BASE_URL;

function targetById(id: string): RtosTarget | undefined {
  return RTOS_TARGETS.find((t) => t.id === id);
}

function RecommendedTargetCard({
  rec,
}: {
  rec: VerticalReport["recommended"][number];
}) {
  const target = targetById(rec.targetId);
  if (!target) return null;
  const ab = ATOMBEAM_STATUS_META[target.atomBeamStatus];
  const cert = TARGET_CERT_META[target.targetCert];
  return (
    <div className="border border-border bg-background/40 p-5 rounded-none flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary text-xs font-mono font-bold">
              {rec.rank}
            </span>
            <span className="font-bold text-foreground">{target.name}</span>
          </div>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
            {target.vendor} · {target.license}
          </div>
        </div>
        <span className={`shrink-0 rounded px-2 py-1 text-xs font-mono uppercase tracking-widest flex items-center gap-1.5 ${ab.badge}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${ab.dot}`} />
          {ab.label}
        </span>
      </div>
      <span className={`inline-block self-start rounded px-2 py-0.5 text-xs font-mono uppercase tracking-widest ${cert.badge}`}>
        {cert.label}
      </span>
      <p className="text-sm text-muted-foreground leading-relaxed border-t border-border/40 pt-3">
        {rec.rationale}
      </p>
    </div>
  );
}

function VerticalSection({ v, n }: { v: VerticalReport; n: number }) {
  return (
    <article>
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">§{n}</span>
        {v.label}
      </h2>
      <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-4">
        {v.tagline}
      </p>
      <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">{v.summary}</p>

      <h3 className="text-sm font-mono uppercase tracking-widest text-foreground border-b border-border pb-2 mb-4">
        Recommended targets, ranked
      </h3>
      <div className="grid md:grid-cols-2 gap-4 mb-8">
        {v.recommended.map((rec) => (
          <RecommendedTargetCard key={rec.targetId} rec={rec} />
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-8">
        <div>
          <h3 className="text-sm font-mono uppercase tracking-widest text-foreground border-b border-border pb-2 mb-4">
            Regulation / standard mapping
          </h3>
          <ul className="space-y-3">
            {v.regulations.map((r) => (
              <li key={r.code} className="border border-border bg-background/40 p-4">
                <div className="font-bold text-sm text-foreground">{r.code}</div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                  {r.authority}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{r.governs}</p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-mono uppercase tracking-widest text-foreground border-b border-border pb-2 mb-4">
            Patent mapping
          </h3>
          <ul className="space-y-3">
            {v.patents.map((p) => (
              <li key={p.num} className="border border-border bg-background/40 p-4">
                <div className="font-bold text-sm text-foreground">
                  Invention #{String(p.num).padStart(2, "0")} — {p.title}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed mt-1.5">{p.relevance}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4 mb-6">
        <div className="border-l-2 border-sky-500/50 bg-sky-500/5 pl-4 py-3 text-sm">
          <p className="text-sky-200/90 font-semibold mb-1">Docker integration posture</p>
          <p className="text-muted-foreground leading-relaxed">{v.dockerPosture}</p>
        </div>
        <div className="border-l-2 border-sky-500/50 bg-sky-500/5 pl-4 py-3 text-sm">
          <p className="text-sky-200/90 font-semibold mb-1">SDK integration posture</p>
          <p className="text-muted-foreground leading-relaxed">{v.sdkPosture}</p>
        </div>
      </div>

      <div className="border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl text-sm">
        <p className="text-amber-200/90 font-semibold mb-1">Honest gap.</p>
        <p className="text-muted-foreground leading-relaxed">{v.honestGap}</p>
      </div>
    </article>
  );
}

export default function RtosCompliance() {
  const verticals = sortedVerticals();
  return (
    <div className="min-h-screen w-full flex flex-col font-sans bg-background">
      <Header />

      {/* Masthead */}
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
            RTOS Compliance — Vertical Recommendation Report
          </h1>
          <p className="text-muted-foreground text-lg max-w-3xl leading-relaxed">
            Which real-time operating system fits which vertical, based on this codebase&rsquo;s
            actual software stack, harness evidence, and Docker/SDK integration capability &mdash;
            ordered Maritime, then DoD / Federal, then FreeRTOS commercial use cases. Every
            recommendation cites the regulation it targets and the patent that provides its
            evidence mechanism. This page is the single, consolidated entry point for RTOS
            research previously scattered across this artifact; it does not duplicate the
            underlying gate report or SDK validator &mdash; it cites and links them.
          </p>
          <div className="mt-8 grid grid-cols-2 md:grid-cols-3 gap-px bg-border border border-border text-center">
            <div className="bg-background px-4 py-4">
              <div className="text-2xl font-bold text-primary">{verticals.length}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Verticals covered</div>
            </div>
            <div className="bg-background px-4 py-4">
              <div className="text-2xl font-bold text-foreground">{RTOS_TARGETS.length}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">RTOS targets surveyed</div>
            </div>
            <div className="bg-background px-4 py-4">
              <div className="text-2xl font-bold text-foreground">2026-07-09</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Last cross-checked vs. rtosTargets.ts</div>
            </div>
          </div>
        </div>
      </section>

      <main className="container mx-auto px-6 max-w-5xl py-12 flex flex-col gap-16">
        {/* Article 1 — how to read this */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-4">
            <span className="text-primary font-mono text-base mr-3">§1</span>
            How to read this report
          </h2>
          <div className="space-y-4 text-muted-foreground leading-relaxed max-w-3xl">
            <p>
              Each vertical below lists RTOS targets <strong className="text-foreground">ranked by fit</strong>,
              not by certification AtomBeam holds. The colored badge on each target card is{" "}
              <strong className="text-foreground">AtomBeam&rsquo;s honest position</strong> toward
              that target today (boundary / precondition / unproven / conditional) &mdash; identical
              to the status shown on the{" "}
              <a href={`${BASE}rtos`} className="underline hover:text-foreground text-primary/90">
                RTOS Portability &amp; Target-Compliance Specification
              </a>
              . The gray-labeled badge underneath is the <em>target&rsquo;s own</em> certification
              posture, reproduced as the regime a deployment would have to clear.
            </p>
            <p>
              A named customer&rsquo;s required RTOS always overrides this shortlist &mdash; see the{" "}
              <strong className="text-foreground">Override Rule</strong> on the full specification
              page. This report is a default starting recommendation, not an exhaustive or fixed
              commitment.
            </p>
            <div className="border-l-2 border-red-500/50 bg-red-500/5 pl-4 py-3 text-sm">
              <p className="text-red-200/90 font-semibold mb-1">
                Nothing here is a certification, qualification, or on-target claim.
              </p>
              <p>
                Every recommendation rests on a build-host structural or (for embedded Linux and
                FreeRTOS) real-scheduler harness proof. No target has been built with its licensed
                vendor toolchain, run on representative hardware, or measured for timing/footprint
                in this repo. See each vertical&rsquo;s &ldquo;Honest gap&rdquo; note below.
              </p>
            </div>
          </div>
        </article>

        {verticals.map((v, i) => (
          <VerticalSection key={v.id} v={v} n={i + 2} />
        ))}

        {/* Consolidated source links */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-4">
            <span className="text-primary font-mono text-base mr-3">§{verticals.length + 2}</span>
            Consolidated source material
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            This report is built on the following re-derivable artifacts. Nothing in this codebase
            duplicates their content &mdash; this page cites and summarizes them by vertical.
          </p>
          <div className="grid md:grid-cols-2 gap-4">
            <a
              href={`${BASE}rtos`}
              className="border border-border bg-background/40 p-5 hover:border-primary/50 transition-colors block"
            >
              <div className="font-bold text-foreground mb-1">
                RTOS Portability &amp; Target-Compliance Specification →
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The live, machine-checked gate report (correctness, static + runtime portability,
                FreeRTOS demonstrator, SafeRTOS-subset conformance + run), the full per-target
                posture table, the on-target validation roadmap, and the VxWorks-drones /
                maritime-edge pipelines in full detail.
              </p>
            </a>
            <a
              href={`${BASE}rtos-sdk`}
              className="border border-border bg-background/40 p-5 hover:border-primary/50 transition-colors block"
            >
              <div className="font-bold text-foreground mb-1">
                SDK → RTOS Compatibility Validator →
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Upload SDK source for a deterministic static scan against every target in this
                report, plus an advisory step-by-step porting plan and a VeriGate Connect panel for
                per-device key provisioning.
              </p>
            </a>
            <a
              href={`${BASE}verigate-integration`}
              className="border border-border bg-background/40 p-5 hover:border-primary/50 transition-colors block"
            >
              <div className="font-bold text-foreground mb-1">Integration Testbed →</div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                §4 documents the Raspberry Pi + Docker deployment pattern (volume-mounted .cb
                codebook files, CRTA_KEY as a Docker secret) referenced by the Maritime and
                DoD/Federal Docker-posture notes above.
              </p>
            </a>
            <a
              href={`${BASE}accreditation`}
              className="border border-border bg-background/40 p-5 hover:border-primary/50 transition-colors block"
            >
              <div className="font-bold text-foreground mb-1">Accreditation Matrix →</div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Cross-vertical accreditation status (target / feasibility / partial) referenced by
                the VxWorks and QNX structural-harness entries above.
              </p>
            </a>
          </div>
        </article>

        {/* Attestation */}
        <article>
          <h2 className="font-serif text-2xl font-bold mb-4">
            <span className="text-primary font-mono text-base mr-3">§{verticals.length + 3}</span>
            Attestation
          </h2>
          <div className="border border-border bg-background/40 p-5 max-w-3xl text-sm text-muted-foreground leading-relaxed space-y-3">
            <p>
              <strong className="text-foreground">Built &amp; measured:</strong> the harness proofs
              cited in this report (structural compile+run for VxWorks/QNX/INTEGRITY-178, a real
              pthread run for embedded Linux, a real FreeRTOS-scheduler run plus a SafeRTOS-subset
              compile+run) are re-derivable from{" "}
              <code className="font-mono text-xs text-foreground">native/atombeam-codec-harness</code>,{" "}
              <code className="font-mono text-xs text-foreground">native/vxworks-harness</code>,{" "}
              <code className="font-mono text-xs text-foreground">native/qnx-harness</code>,{" "}
              <code className="font-mono text-xs text-foreground">native/integrity-178c-harness</code>, and{" "}
              <code className="font-mono text-xs text-foreground">native/maritime-linux-harness</code>.
            </p>
            <p>
              <strong className="text-foreground">Not represented:</strong> nothing in this report is
              a certification, qualification, type approval, ATO, or safety-level claim for any
              vertical. RTOS-specific regulatory regimes named above are each target&rsquo;s own
              posture, reproduced as gate criteria &mdash; never an AtomBeam claim. Patent stages
              (submitted / preparing) reflect this portfolio&rsquo;s actual USPTO filing status as
              of 2026-07-09.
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
            href={`${BASE}rtos`}
            className="inline-flex px-7 py-3.5 border border-border bg-background/50 text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            Full RTOS specification →
          </a>
          <a
            href={`${BASE}verigate`}
            className="inline-flex px-7 py-3.5 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
          >
            ← Edge Verification Gate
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
          This report re-projects rtosTargets.ts by vertical. It proves no on-target execution or
          certification for any RTOS; regulatory regimes named above are each target&rsquo;s own
          posture, reproduced as gate criteria &mdash; not AtomBeam claims.
        </div>
      </footer>
    </div>
  );
}
