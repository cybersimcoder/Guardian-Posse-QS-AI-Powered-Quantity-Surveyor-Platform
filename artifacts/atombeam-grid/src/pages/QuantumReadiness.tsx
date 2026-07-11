import { Link } from "wouter";
import { Header } from "@/components/Header";
import { ComplianceTerminal } from "@/components/ComplianceTerminal";
import { RungBadge, RungLadder } from "@/components/RungBadge";
import {
  itemsByDomain,
  artifactById,
  type ReadinessItem,
} from "@/data/readiness";

const issued = "2026-07-09";

const ITEMS = itemsByDomain("quantum");

function ItemRow({ item }: { item: ReadinessItem }) {
  const evidence = item.evidencedBy
    .map((id) => artifactById(id))
    .filter((a): a is NonNullable<typeof a> => !!a);
  const needs = item.nextRungNeeds
    .map((id) => artifactById(id))
    .filter((a): a is NonNullable<typeof a> => !!a);

  return (
    <div className="border-b border-border py-5" data-testid={`quantum-${item.code}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-xs text-muted-foreground tabular-nums shrink-0">
            {item.code}
          </span>
          <h3 className="font-serif text-lg font-bold tracking-tight leading-tight text-foreground">
            {item.name}
          </h3>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <RungBadge rung={item.rung} />
          <RungLadder rung={item.rung} />
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground md:pl-8 max-w-3xl">
        {item.note}
      </p>
      {(evidence.length > 0 || needs.length > 0) && (
        <div className="mt-3 md:pl-8 flex flex-wrap gap-x-6 gap-y-1 text-xs font-mono">
          {evidence.length > 0 && (
            <div>
              <span className="uppercase tracking-widest text-emerald-300/80">
                Evidenced by:{" "}
              </span>
              {evidence.map((a, i) => (
                <span key={a.id} className="text-muted-foreground">
                  {a.href ? (
                    <a href={a.href} className="underline hover:text-foreground">
                      {a.title}
                    </a>
                  ) : (
                    a.title
                  )}
                  {i < evidence.length - 1 ? ", " : ""}
                </span>
              ))}
            </div>
          )}
          {needs.length > 0 && (
            <div>
              <span className="uppercase tracking-widest text-amber-300/80">
                Needs next:{" "}
              </span>
              {needs.map((a, i) => (
                <span key={a.id} className="text-muted-foreground">
                  {a.title}
                  {i < needs.length - 1 ? ", " : ""}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function QuantumReadiness() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto max-w-4xl px-4 md:px-6 pt-28 pb-16 md:pt-32 md:pb-24">
        <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-3">
          Post-Quantum Cryptography (PQC) Transition
        </div>
        <h1 className="font-serif text-3xl md:text-5xl font-bold tracking-tight text-foreground leading-[1.05]">
          Quantum Readiness
        </h1>
        <p className="mt-5 text-base md:text-lg leading-relaxed text-muted-foreground max-w-2xl">
          This page states, honestly, where this codebase stands relative to{" "}
          <strong className="text-foreground">Executive Order 14144</strong>{" "}
          ("Strengthening and Promoting Innovation in the Nation's
          Cybersecurity," Jan. 16, 2025) and{" "}
          <strong className="text-foreground">
            National Security Memorandum&nbsp;10 (NSM-10)
          </strong>
          , which direct the migration of federal systems to
          NIST-standardized post-quantum algorithms —{" "}
          <strong className="text-foreground">FIPS 203 (ML-KEM)</strong>,{" "}
          <strong className="text-foreground">FIPS 204 (ML-DSA)</strong>, and{" "}
          <strong className="text-foreground">FIPS 205 (SLH-DSA)</strong> —
          on the timeline set by CNSA&nbsp;2.0 and tracked in{" "}
          <strong className="text-foreground">NIST IR 8547</strong>.
        </p>

        <p className="mt-5 border-l-2 border-red-500/50 bg-red-500/5 px-4 py-3 text-sm leading-relaxed text-red-100/90 [&_strong]:text-red-200 max-w-2xl">
          <strong>We are not claiming compliance.</strong> No PQC algorithm
          protects live traffic or session authentication anywhere in this
          codebase today — Clerk-issued JWTs still use classical RSA/ECDSA.
          What exists is real: real FIPS 203/204 ML-KEM-768 and ML-DSA-65
          primitives (test-covered, via the audited{" "}
          <code className="text-xs">@noble/post-quantum</code> library),
          wired as an additive, opt-in hybrid signature into the audit
          chain; a cryptographic-inventory tool; a migration-roadmap
          generator; and symmetric primitives already resistant to Shor's
          algorithm. That is real code, not a deployed transition, and it
          is presented below at the honest rung it has earned — never
          higher.
        </p>

        <section className="mt-12">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-4">
            Posture, item by item
          </div>
          {ITEMS.map((item) => (
            <ItemRow key={item.id} item={item} />
          ))}
        </section>

        <section className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-3">
            What "quantum-resistant" means here — and doesn't
          </div>
          <ul className="space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground list-disc pl-5">
            <li>
              <strong>Shor's algorithm</strong> breaks public-key
              cryptography whose security relies on integer factorization or
              discrete logarithms — RSA and ECDSA, both used by Clerk-issued
              JWTs in this stack. Those are vulnerable once a
              cryptographically relevant quantum computer exists, and are the
              actual target of EO 14144 / NSM-10's asymmetric migration.
            </li>
            <li>
              <strong>Grover's algorithm</strong> only provides a quadratic
              speedup against symmetric primitives like AES and HMAC-SHA256.
              A 256-bit key still yields roughly 128 bits of post-quantum
              security — adequate by NIST's own bar, though CNSA&nbsp;2.0
              recommends SHA-384/512 over SHA-256 for new designs.
            </li>
            <li>
              <strong>"Harvest now, decrypt later"</strong> is the real risk
              window: any long-lived secret encrypted or signed with
              classical asymmetric crypto today can be recorded now and
              broken retroactively once quantum hardware matures. TLS
              termination for this app is inherited from the hosting
              provider, outside this codebase's direct control.
            </li>
            <li>
              The Guardian Posse wire-format's "quantum readiness" claim referenced
              elsewhere in this site is a narrower, empirical claim — the
              format has no factorable algebraic structure to attack — not a
              statement that ML-KEM/ML-DSA have been deployed.
            </li>
          </ul>
        </section>

        <section className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-3">
            Cross-referenced tooling
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-2xl">
            The cryptographic-inventory and migration-roadmap generators
            referenced above live in{" "}
            <a href="/kojie-tools" className="underline hover:text-foreground">
              Kojie Tools
            </a>{" "}
            — a sibling product, not this codebase. They have not yet been
            run against this specific deployment's configuration to produce
            a signed inventory or a dated, org-adopted migration plan.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/neurpac-how-it-works#PCM-XXXVI"
              className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-primary/60 transition-colors"
            >
              PLPC (PCM-XXXVI) — How It Works ↗
            </Link>
            <Link
              href="/neurpac-how-it-works#PCM-XXXVII"
              className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-primary/60 transition-colors"
            >
              LWQP (PCM-XXXVII) — How It Works ↗
            </Link>
            <Link
              href="/neurpac-testbed"
              className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-primary/60 transition-colors"
            >
              Run the PCM Testbed ↗
            </Link>
          </div>
        </section>

        {/* ── CNSA 2.0 Migration Decision ────────────────────────────── */}
        <section className="mt-10 border-2 border-primary/30 bg-primary/5 px-5 md:px-8 py-6">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
            CNSA 2.0 Migration Decision — Formally Adopted
          </div>
          <p className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">
            CNSA-MIGRATION-DECISION-001 · adopted 2026-07-11 · owner: Guardian Posse Principal
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-2xl mb-5">
            This section is the organization's <strong>formal algorithm-agile migration decision</strong> for all NeurPac
            CRTA chain implementations, satisfying <strong>NIST AI RMF MEASURE 2.6</strong> (algorithm-risk measurement
            and migration decision) and <strong>CISA PQC Readiness</strong> guidance on migration plans with timeline
            and owner. It also constitutes the <strong>ISO 42001 §6.2.2</strong> AI system design objective for
            cryptographic agility.
          </p>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded border border-primary/20 bg-primary/5 p-4">
              <div className="font-mono text-primary uppercase tracking-widest mb-2 text-[10px]">Design Objective (ISO 42001 §6.2.2)</div>
              <p className="text-muted-foreground leading-relaxed">All CRTA chains are algorithm-agile by construction. Supported
              primitives: SHA-256 (current default), SHA-384, SHA-512, BLAKE2b. No chain is locked to a single algorithm
              family — negotiation is built into the HACR (Hash-Agile CRTA) specification.</p>
            </div>
            <div className="rounded border border-emerald-500/20 bg-emerald-500/5 p-4">
              <div className="font-mono text-emerald-400 uppercase tracking-widest mb-2 text-[10px]">Current Adoption State</div>
              <p className="text-muted-foreground leading-relaxed">SHA-384, SHA-512, and BLAKE2b are available and adopted for
              all new HACR chain designs today. Existing chains using SHA-256 remain in place until the migration trigger
              below is reached.</p>
            </div>
            <div className="rounded border border-amber-500/20 bg-amber-500/5 p-4">
              <div className="font-mono text-amber-400 uppercase tracking-widest mb-2 text-[10px]">Migration Trigger &amp; Timeline</div>
              <p className="text-muted-foreground leading-relaxed">Mandatory migration will initiate on the first NSA/NIST
              formal deprecation notice for SHA-256 in signing applications (CNSA 2.0 timeline: 2025–2030 window). Hybrid
              ML-KEM-768 / SHA-384 will be deployed as the mandatory successor across all chains.</p>
            </div>
            <div className="rounded border border-border/50 bg-card/50 p-4">
              <div className="font-mono text-foreground/80 uppercase tracking-widest mb-2 text-[10px]">Owner &amp; Review Cadence</div>
              <p className="text-muted-foreground leading-relaxed">Owner: <strong className="text-foreground">Guardian Posse Principal</strong>.
              Annual review cadence tied to NSA CNSA 2.0 update schedule and NIST IR 8547 milestone announcements.
              This page is the org-adopted migration plan document (NIST IR 8547 §4.1 reference).</p>
            </div>
          </div>
          <div className="mt-4 text-[10px] font-mono text-muted-foreground/50 border-t border-border/30 pt-3">
            Honest caveat: this is a self-authored org decision document — not a federal agency transition plan and not
            binding on any agency. ML-KEM / ML-DSA have not yet been deployed in live traffic; see the posture items
            above for the exact rung each primitive has earned.
          </div>
        </section>

        <section className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-3">
            Attestation &amp; revision
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-3xl">
            This page reflects mechanisms <strong>observed in the codebase</strong>{" "}
            at time of writing and is offered in good faith as a{" "}
            <strong>readiness baseline</strong>, not an assertion of
            compliance with EO 14144, NSM-10, or CNSA&nbsp;2.0. Reaching
            those requires an org-adopted migration plan with dated
            milestones, deployed FIPS 203/204/205 algorithms in a hybrid
            rollout, and — for federal-system claims — an agency-level
            transition plan this codebase cannot self-assert on an
            organization's behalf.
          </p>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-t border-border pt-4">
            <div>
              <div className="font-serif text-lg text-foreground">
                Guardian Posse, LLC
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Guardian Posse VeriGate™ × Guardian Posse
              </div>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground">
              QUANTUM-READINESS-001 · rev. A · {issued}
            </div>
          </div>
        </section>
      </main>

      <ComplianceTerminal />
    </div>
  );
}
