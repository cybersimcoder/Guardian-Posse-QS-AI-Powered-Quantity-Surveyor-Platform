import { Link } from "wouter";
import type { ReactNode } from "react";
import { ComplianceTerminal } from "@/components/ComplianceTerminal";
import { RungBadge, RungLadder } from "@/components/RungBadge";
import {
  itemsByDomain,
  rungCounts,
  RUNGS,
  RUNG_ORDER,
} from "@/data/readiness";

const DOD_ITEMS = itemsByDomain("dod");

type Status = "partial" | "notStarted" | "inherited";

interface Family {
  ref: string;
  code: string;
  name: string;
  controls: number;
  status: Status;
  built: ReactNode;
  gap: ReactNode;
}

const FAMILIES: Family[] = [
  {
    ref: "3.1",
    code: "AC",
    name: "Access Control",
    controls: 22,
    status: "partial",
    built: (
      <>
        Clerk-managed identities with JWT sessions; server-to-server routes gated
        by a <strong>constant-time API-key</strong> check; admin routes behind an{" "}
        <strong>RBAC</strong> claim; a same-origin guard protects cookie-auth
        routes against CSRF / data exfiltration.
      </>
    ),
    gap: (
      <>
        No documented account-management lifecycle, least-privilege review,
        session-lock/timeout policy, remote-access or portable-device control, or
        enforced CUI data-flow boundaries — and no CUI scope defined yet to apply
        them to.
      </>
    ),
  },
  {
    ref: "3.2",
    code: "AT",
    name: "Awareness & Training",
    controls: 3,
    status: "notStarted",
    built: <span className="text-muted-foreground/85">—</span>,
    gap: (
      <>
        Security-awareness and role-based training are organizational; no program
        in place. No code nexus.
      </>
    ),
  },
  {
    ref: "3.3",
    code: "AU",
    name: "Audit & Accountability",
    controls: 9,
    status: "partial",
    built: (
      <>
        <strong>auditMiddleware</strong> records every API request (method, path,
        status, actor, IP, latency) to an audit store; a structured{" "}
        <strong>compliance logger</strong> captures safety/quality-significant
        events with explicit regulatory citations and binds each record's{" "}
        <strong>security-significant fields</strong>, key identity, and a
        per-record nonce to a server-held key — an{" "}
        <strong>HMAC-SHA256 authenticated origin</strong> re-derived on read, so
        after-the-fact alteration of a signed record fails verification. VeriGate
        emits a <strong>hash-chained, tamper-evident</strong> log that re-verifies
        its own chain.
      </>
    ),
    gap: (
      <>
        The keyed origin is <strong>dormant until a signing key is provisioned</strong>{" "}
        out of band (no demo key is shipped; an unsigned record states so on its
        face) and uses a <strong>non-FIPS-validated</strong> HMAC. It detects
        content alteration but <strong>not replay or re-ordering</strong> — a
        copied genuine row still verifies, since a hash-chained sequence over the
        DB rows is not yet in place. No time-synchronization control, audit-review
        / reporting workflow, alerting on audit failure, or defined retention.
      </>
    ),
  },
  {
    ref: "3.4",
    code: "CM",
    name: "Configuration Management",
    controls: 9,
    status: "partial",
    built: (
      <>
        Single pinned monorepo; the API surface is{" "}
        <strong>generated from an OpenAPI spec</strong> (Zod), reducing drift;
        environment presence checks fail closed.
      </>
    ),
    gap: (
      <>
        No documented configuration baselines, formal change control,
        least-functionality / allowlisting, or security-impact analysis.
      </>
    ),
  },
  {
    ref: "3.5",
    code: "IA",
    name: "Identification & Authentication",
    controls: 11,
    status: "partial",
    built: (
      <>
        Clerk identities, JWT session signing, and{" "}
        <strong>constant-time API-key</strong> comparison for machine callers.
      </>
    ),
    gap: (
      <>
        <strong>MFA not evidenced</strong>; no authenticator/password policy,
        replay-resistant auth for privileged access, or identifier-management
        lifecycle.
      </>
    ),
  },
  {
    ref: "3.6",
    code: "IR",
    name: "Incident Response",
    controls: 3,
    status: "notStarted",
    built: <span className="text-muted-foreground/85">—</span>,
    gap: (
      <>
        Incident-response plan, testing, and reporting channels are
        organizational; none in place.
      </>
    ),
  },
  {
    ref: "3.7",
    code: "MA",
    name: "Maintenance",
    controls: 6,
    status: "notStarted",
    built: <span className="text-muted-foreground/85">—</span>,
    gap: (
      <>
        Maintenance controls (tools, personnel, remote maintenance) are
        organizational / operational; not addressed.
      </>
    ),
  },
  {
    ref: "3.8",
    code: "MP",
    name: "Media Protection",
    controls: 9,
    status: "notStarted",
    built: <span className="text-muted-foreground/85">—</span>,
    gap: (
      <>
        Media marking, handling, sanitization, and transport are organizational.
        Field-level DB encryption exists but addresses data at rest, not media
        protection per se.
      </>
    ),
  },
  {
    ref: "3.9",
    code: "PS",
    name: "Personnel Security",
    controls: 2,
    status: "notStarted",
    built: <span className="text-muted-foreground/85">—</span>,
    gap: (
      <>
        Personnel screening and transfer/termination procedures are
        organizational; not in place.
      </>
    ),
  },
  {
    ref: "3.10",
    code: "PE",
    name: "Physical Protection",
    controls: 6,
    status: "inherited",
    built: (
      <>
        Datacenter / physical security is <strong>inherited</strong> from the
        cloud hosting provider&rsquo;s controls.
      </>
    ),
    gap: (
      <>
        Inheritance must be documented (shared-responsibility matrix); any
        office/endpoint physical controls remain the organization&rsquo;s
        responsibility.
      </>
    ),
  },
  {
    ref: "3.11",
    code: "RA",
    name: "Risk Assessment",
    controls: 3,
    status: "partial",
    built: (
      <>
        The dependency-audit, SAST, and privacy-dataflow scanners have been{" "}
        <strong>run across the monorepo</strong> and the findings triaged: every
        high-severity static finding resolved to a false positive or a safe
        allowlist pattern, and a dependency-vulnerability register is tracked for
        remediation.
      </>
    ),
    gap: (
      <>
        Scanning is not yet <strong>periodic or gated in CI</strong>; there is no
        documented risk-assessment program or scored risk register, and the
        tracked third-party dependency vulnerabilities are not yet remediated.
      </>
    ),
  },
  {
    ref: "3.12",
    code: "CA",
    name: "Security Assessment",
    controls: 4,
    status: "partial",
    built: (
      <>
        This self-assessed readiness map, the reproducible VeriGate{" "}
        <strong>measurement testbed</strong>, and a <strong>performed security
        scan</strong> (dependency / SAST / dataflow) are early assessment
        artifacts.
      </>
    ),
    gap: (
      <>
        No formal <strong>System Security Plan (SSP)</strong>,{" "}
        <strong>POA&amp;M</strong>, or continuous-monitoring program; no C3PAO
        assessment.
      </>
    ),
  },
  {
    ref: "3.13",
    code: "SC",
    name: "System & Communications Protection",
    controls: 16,
    status: "partial",
    built: (
      <>
        TLS in transit (deployment-managed); same-origin guard; prompt-injection
        guard on AI routes; field-level DB encryption; SHA-256 integrity hashing.
        VeriGate adds <strong>keyed codeword integrity</strong> — a{" "}
        <strong>round-trip HMAC-SHA256 attestation</strong> (CRTA) that
        authenticates the codeword&harr;codebook binding offline and rejects any
        mismatch. The <strong>Verification Enclave</strong> build adds{" "}
        <strong>enforced default-deny egress</strong>: an application-layer guard
        intercepts <code>net</code>/<code>tls</code>/<code>dns</code>/
        <code>fetch</code> and denies + records any outbound to a non-allowlisted
        host (loopback + local DB only), proven by an automated test and exposed
        at runtime via <code>/api/enclave/status</code>; the air-gap bundle pairs
        it with an <code>internal</code> Docker network (no gateway).
      </>
    ),
    gap: (
      <>
        Codeword integrity is now <strong>keyed</strong> (CRTA), but on{" "}
        <em>synthetic</em> codewords with a co-located demo key, and{" "}
        <strong>not via a FIPS-140-validated module</strong> (explicit gap). The
        zero-egress guard is <strong>enforced and tested</strong>, but it is
        defense-in-depth — the <strong>physical air gap itself is an operator
        responsibility</strong>, not something the software provides. Session
        integrity, documented boundary protection / segmentation, and key
        management remain open; CUI in transit and at rest must use validated
        crypto with real, out-of-band keys.
      </>
    ),
  },
  {
    ref: "3.14",
    code: "SI",
    name: "System & Information Integrity",
    controls: 7,
    status: "partial",
    built: (
      <>
        <strong>VeriGate deterministic integrity gate</strong>{" "}
        (verified/caveated/rejected) with cross-field consistency and drift
        detection; tamper-evident hash-chained audit log; Zod request/response
        validation; prompt-injection guard. This is the most mature family.
      </>
    ),
    gap: (
      <>
        No malicious-code protection (AV), flaw-remediation / patch SLA, or
        security monitoring / alerting. Flaw identification is now{" "}
        <strong>performed</strong> via the RA scanners, but is not yet continuous
        or gated.
      </>
    ),
  },
];

const TOTAL_CONTROLS = FAMILIES.reduce((s, f) => s + f.controls, 0);

/** Earned rung per family, sourced from the shared readiness model so this map,
 * the dashboard, and the terminal all speak the same ladder. */
const CMMC_RUNG_COUNTS = rungCounts(itemsByDomain("cmmc"));
const RUNG_BY_CODE = new Map(
  itemsByDomain("cmmc").map((i) => [i.code, i.rung] as const),
);

/**
 * Cross-cutting "offline software test" security posture. Each property is a
 * real characteristic of how verification + measurement run (no network, no LLM,
 * deterministic, re-derivable) and the 800-171 practice families it *supports*
 * (evidences) — deliberately not "satisfies" (see honesty note in the section).
 */
interface Posture {
  title: string;
  detail: ReactNode;
  supports: string[];
}

const OFFLINE_POSTURE: Posture[] = [
  {
    title: "No network egress at verification",
    detail: (
      <>
        The edge checks and the deep-check core are{" "}
        <strong>deterministic local functions</strong> over the payload and uplink
        metadata — no outbound calls, no LLM, no third-party service in the
        decision path. An air-gapped decoder can run the full gate.
      </>
    ),
    supports: ["SC 3.13", "CM 3.4", "SI 3.14"],
  },
  {
    title: "Deterministic re-derivation",
    detail: (
      <>
        The core never trusts the uplinked receipt; it{" "}
        <strong>re-runs the verifier</strong> on the raw payload and accepts only
        when the re-derived hash, verdict, and checks agree. Same input always
        yields the same verdict.
      </>
    ),
    supports: ["SI 3.14", "CA 3.12"],
  },
  {
    title: "Keyed codeword authentication (CRTA)",
    detail: (
      <>
        Each codeword block carries a <strong>keyed HMAC-SHA256 tag</strong> bound
        to (codebook id, version, codeword bits, sequence); the gate recomputes it
        offline and rejects any mismatch — true authentication of the
        codeword&harr;codebook binding, not a checksum.
      </>
    ),
    supports: ["SC 3.13", "SI 3.14", "AU 3.3"],
  },
  {
    title: "Tamper-evident audit trail",
    detail: (
      <>
        Every run appends to a <strong>hash-chained</strong> JSONL log that{" "}
        re-verifies its own chain offline; any edit breaks the chain and is
        detected on replay.
      </>
    ),
    supports: ["AU 3.3", "CA 3.12"],
  },
  {
    title: "Reproducible measurement testbed",
    detail: (
      <>
        A standalone Python pipeline <strong>regenerates every figure</strong> from
        raw inputs in one command — bit-perfect SHA-256 round-trips, tail-percentile
        timing — so an assessor can re-derive the evidence on a disconnected host.
      </>
    ),
    supports: ["CA 3.12", "SI 3.14", "AU 3.3"],
  },
  {
    title: "Synthetic-only test data",
    detail: (
      <>
        The test path carries <strong>synthetic stand-ins, never CUI</strong>. No
        controlled data transits the offline harness, so the harness itself stays
        outside the CUI boundary.
      </>
    ),
    supports: ["MP 3.8", "SC 3.13"],
  },
];

export default function CmmcReadiness() {
  const issued = new Date().getFullYear();

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              readiness map
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link
              href="/readiness"
              className="hover:text-foreground transition-colors"
              data-testid="link-readiness"
            >
              Readiness Dashboard
            </Link>
            <Link
              href="/verigate"
              className="hover:text-foreground transition-colors"
              data-testid="link-verigate"
            >
              VeriGate Spec
            </Link>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← AtomBeam × Energration
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
        {/* Masthead */}
        <article className="border-2 border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC · Verified AI Systems</span>
            <span className="text-amber-300/90">
              Unclassified // Self-Assessed Readiness
            </span>
          </div>
          <div className="px-5 md:px-10 py-8 text-center">
            <div className="text-xs font-mono uppercase tracking-[0.35em] text-primary mb-4">
              NIST SP 800-171 rev. 2 · CMMC 2.0 Level 2
            </div>
            <h1 className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]">
              Control-Family Readiness Map
            </h1>
            <p className="font-serif text-base md:text-lg text-foreground/90 mt-2">
              Self-assessed posture of the Guardian Posse™ codebase against the 110
              practices
            </p>
            <p className="text-xs md:text-sm text-muted-foreground mt-2 italic">
              what the code plausibly supports vs. what remains organizational
            </p>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 border-t border-border divide-x divide-y md:divide-y-0 divide-border text-center">
            {[
              { k: "Document No.", v: "CMMC-MAP-001" },
              { k: "Revision", v: "rev. C" },
              { k: "Issued", v: `${issued}` },
              { k: "Basis", v: `${TOTAL_CONTROLS} practices` },
            ].map((m) => (
              <div key={m.k} className="px-3 py-3">
                <dt className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  {m.k}
                </dt>
                <dd className="font-mono text-sm font-semibold mt-0.5">{m.v}</dd>
              </div>
            ))}
          </dl>
        </article>

        {/* Honesty banner */}
        <div className="mt-8 border-l-2 border-amber-500/60 bg-amber-500/5 px-4 py-3 text-sm leading-relaxed text-amber-100/90 [&_strong]:text-amber-200">
          <strong>Honesty note.</strong> This is a{" "}
          <strong>self-assessment of the codebase</strong>, not a certification
          and not a C3PAO assessment. It is scored at the{" "}
          <strong>control-family level</strong>, not per-practice, and reflects
          technical mechanisms that <em>exist in the repository</em> — it is{" "}
          <strong>not</strong> an SPRS score. CMMC certifies an{" "}
          <em>organization handling CUI</em>; most of the gap below is
          organizational (policy, an SSP/POA&amp;M, MFA, FIPS-validated crypto,
          scanning, training, incident response) and a defined{" "}
          <strong>CUI enclave</strong>, not application code. NIST 800-171 rev. 3
          reorganizes these families; this map uses <strong>rev. 2</strong>, the
          basis CMMC 2.0 currently assesses against. A{" "}
          <strong>CMMC class is scheduled for July 13–17, 2026</strong> — a
          preparation step toward assessment, <strong>not</strong> a
          certification.
        </div>

        {/* Offline Verification Enclave */}
        <div className="mt-4 border-l-2 border-emerald-500/60 bg-emerald-500/5 px-4 py-3 text-sm leading-relaxed text-emerald-100/90 [&_strong]:text-emerald-200">
          <strong>Offline Verification Enclave.</strong> A defined air-gap-capable
          boundary now exists for the <strong>verification core only</strong>
          {" "}(VeriGate edge+core, CRTA, keyed audit, local Postgres) — LLM
          grounding and external lookups are deliberately{" "}
          <strong>outside</strong> it. Egress is{" "}
          <strong>default-deny, enforced and tested</strong> (an application-layer
          guard plus an <code>internal</code> Docker network with no gateway), and
          the live posture is attested at <code>/api/enclave/status</code>. The
          process mapping and 800-171 / CMMC L2 control mapping live in{" "}
          <code>docs/compliance/rmf-process.md</code> and{" "}
          <code>docs/compliance/enclave-control-mapping.md</code>. This narrows the
          assessable surface; it is <strong>not</strong> a certification, and the
          physical air gap remains an operator responsibility.
        </div>

        {/* Summary — by earned rung, from the shared readiness model */}
        <div className="mt-4 grid grid-cols-3 md:grid-cols-5 gap-px bg-border border border-border">
          {RUNG_ORDER.map((r) => (
            <div key={r} className="bg-card px-4 py-4 text-center">
              <div className="font-mono text-2xl font-bold text-foreground">
                {CMMC_RUNG_COUNTS[r]}
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
                {RUNGS[r].key} · {RUNGS[r].label}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
          No family is assessed as fully met. The technical{" "}
          <strong className="text-foreground">integrity (SI)</strong>,{" "}
          <strong className="text-foreground">audit (AU)</strong>, and{" "}
          <strong className="text-foreground">authentication (AC/IA)</strong>{" "}
          families are the most mature; the dominant remaining effort is
          organizational.
        </p>

        {/* Legend — the shared readiness ladder */}
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-mono uppercase tracking-widest text-muted-foreground">
          {RUNG_ORDER.map((r) => (
            <span key={r} className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${RUNGS[r].dot}`} />
              {RUNGS[r].key} · {RUNGS[r].label}
            </span>
          ))}
        </div>

        {/* Family rows */}
        <div className="mt-4 border-t border-border">
          {FAMILIES.map((f) => (
            <FamilyRow key={f.code} family={f} />
          ))}
        </div>

        {/* Offline-test security posture */}
        <section className="mt-10 border border-primary/30 bg-primary/[0.04]">
          <div className="flex items-center justify-between gap-3 border-b border-primary/20 px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
            <span className="text-primary/90">
              Distinctive posture — offline software test
            </span>
            <span className="inline-flex items-center border border-primary/40 bg-primary/10 px-2 py-0.5 text-primary">
              Built · deterministic · no network
            </span>
          </div>
          <div className="px-5 md:px-8 py-6">
            <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight text-foreground">
              How the offline software test maps to 800-171
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              Verification and measurement run as an{" "}
              <strong>offline software test</strong> — no network, no external
              model, fully deterministic and re-derivable. That posture is itself a
              security control: it shrinks the attack surface and produces evidence
              an assessor can recompute on a disconnected host. Each property below
              <strong> supports</strong> (evidences) the listed 800-171 practice
              families — it does not on its own satisfy them.
            </p>

            <div className="mt-5 grid sm:grid-cols-2 gap-px bg-primary/10 border border-primary/15">
              {OFFLINE_POSTURE.map((p) => (
                <div
                  key={p.title}
                  className="bg-card px-4 py-4"
                  data-testid={`posture-${p.title.split(" ")[0].toLowerCase()}`}
                >
                  <div className="font-serif text-base font-bold tracking-tight text-foreground">
                    {p.title}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_em]:text-foreground/90 [&_em]:not-italic">
                    {p.detail}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-primary/92 mr-1">
                      Supports
                    </span>
                    {p.supports.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-xs font-mono font-semibold tracking-wide text-primary"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-100/80 [&_strong]:text-amber-200 [&_em]:text-amber-100">
              <strong>Honesty note.</strong> An offline-test posture{" "}
              <em>evidences and supports</em> these practices; it does not{" "}
              <em>satisfy</em> them. The keyed tag uses HMAC-SHA256 but{" "}
              <strong>not a FIPS-140-validated module</strong>, and the codewords
              and key here are <strong>synthetic / demo</strong>. Satisfying
              800-171 for real CUI still requires a defined enclave,
              FIPS-validated crypto with out-of-band keys, an SSP/POA&amp;M, and a
              C3PAO assessment.
            </p>
          </div>
        </section>

        {/* Federal contract / DoD obligations */}
        <section className="mt-10 border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
            <span className="text-foreground/90">
              Federal contract / DoD obligations
            </span>
            <span className="inline-flex items-center border border-zinc-500/40 bg-zinc-500/10 px-2 py-0.5 text-zinc-300">
              Contractual — not a code posture
            </span>
          </div>
          <div className="px-5 md:px-8 py-6">
            <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              CMMC/800-171 above is the <strong>technical control posture</strong>.
              A real DoD contract adds obligations that sit on top of it and are{" "}
              <strong>not satisfied by application code</strong> — each starts at
              its honest earned rung below.
            </p>
            <div className="mt-5 grid sm:grid-cols-2 gap-px bg-border border border-border">
              {DOD_ITEMS.map((it) => (
                <div key={it.id} className="bg-card px-4 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base font-bold tracking-tight text-foreground">
                      {it.code}
                    </span>
                    <RungBadge rung={it.rung} />
                  </div>
                  <div className="mt-0.5 text-xs font-mono uppercase tracking-widest text-muted-foreground">
                    {it.name}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {it.note}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-100/80 [&_strong]:text-amber-200">
              <strong>Honesty note.</strong> None of these four items has a code
              nexus by definition — DFARS is a contract clause, SPRS is a
              submission, ITAR/EAR is an export-control determination, and
              FedRAMP is a hosting-provider authorization. This site cannot earn
              any of them past L1 on its own; each needs an actual contract,
              submission, counsel determination, or hosting decision from the
              organization. See the{" "}
              <Link href="/readiness" className="underline">
                Unified Readiness Dashboard
              </Link>{" "}
              for the full breakdown and draft artifacts.
            </p>
          </div>
        </section>

        {/* Partner relay */}
        <section className="mt-10 border border-emerald-500/30 bg-emerald-500/[0.04]">
          <div className="flex items-center justify-between gap-3 border-b border-emerald-500/20 px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
            <span className="text-emerald-300/90">
              Closing the gap — partner platform
            </span>
            <span className="inline-flex items-center border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-200">
              Partner-stated · relay wired (dormant)
            </span>
          </div>
          <div className="px-5 md:px-8 py-6">
            <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight text-foreground">
              Guardian Posse — Provable Cybersecurity
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              The organizational and assessment gaps above are the remit of our
              sister platform,{" "}
              <a
                href="https://gpcybersecurity.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-200"
                data-testid="link-gpcyber"
              >
                gpcybersecurity.com
              </a>
              , which already names <strong>kojie.works</strong> as a
              cross-platform partner for the nuclear vertical. This codebase now{" "}
              <strong>implements that relay</strong>: every VeriGate attestation
              receipt is written to a durable ledger here, and a push path carries
              it to that platform&rsquo;s compliance surface. The push runs in{" "}
              <strong>no-op / local-only mode</strong> &mdash; it is{" "}
              <strong>wired but dormant</strong>, exchanging no live evidence until
              Guardian Posse&rsquo;s ingest endpoint is configured and confirmed.
            </p>

            <div className="mt-5 text-xs font-mono uppercase tracking-widest text-emerald-300/70 mb-2">
              What the partner platform claims to provide
            </div>
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              <li>
                <strong>220 deterministic CI checks</strong> across 28 regression
                suites, recomputed per commit — presented as addressing the
                scanning/assessment evidence needs in <strong>RA</strong> and{" "}
                <strong>CA</strong>.
              </li>
              <li>
                <strong>SHA-256 deploy receipts</strong> an auditor can re-derive —
                offered as external corroboration alongside our (still non-keyed){" "}
                <strong>AU</strong> hash-chain.
              </li>
              <li>
                <strong>10-lens crosswalk auditor</strong> (CMMC L2/L3, 800-171,
                800-53, RMF) — positioned as the machine-citable crosswalk an{" "}
                <strong>SSP</strong> needs (<strong>CA</strong>).
              </li>
              <li>
                Boot-time corpus-parity self-check — claimed as a
                continuous-monitoring posture supporting <strong>SI</strong> /{" "}
                <strong>CA</strong>.
              </li>
            </ul>

            <p className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-100/80 [&_strong]:text-amber-200">
              <strong>Honesty note.</strong> The claims above are{" "}
              <strong>Guardian Posse&rsquo;s own representations</strong> about its
              platform, not measurements made by this codebase. A partner platform
              does not by itself satisfy any 800-171 practice for{" "}
              <em>this</em> system — it still requires a defined CUI enclave, an
              SSP/POA&amp;M, MFA, FIPS-validated crypto, and a C3PAO assessment.
              Guardian Posse itself marks HIPAA, SOC&nbsp;2, ISO&nbsp;27001, and EU
              AI Act as roadmap, not shipped. The relay reduces effort; it does not
              confer certification.
            </p>
          </div>
        </section>

        {/* Attestation */}
        <section className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-3">
            Attestation &amp; revision
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-3xl">
            This map reflects mechanisms <strong>observed in the codebase</strong>{" "}
            at time of writing and is offered in good faith as a{" "}
            <strong>readiness baseline</strong>, not an assertion of compliance.
            Family statuses are coarse and <strong>may or may not require
            revision</strong> as a CUI boundary is defined, controls are
            implemented, and evidence is collected. Achieving CMMC Level 2 will
            require a defined enclave, an SSP and POA&amp;M, organizational
            policy and process, and a third-party (C3PAO) assessment. Nothing
            here constitutes certification, an ATO, or authorization to process
            CUI.
          </p>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-t border-border pt-4">
            <div>
              <div className="font-serif text-lg text-foreground">
                Guardian Posse, LLC
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Guardian Posse VeriGate™ × AtomBeam
              </div>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground">
              CMMC-MAP-001 · rev. C · {issued}
            </div>
          </div>
        </section>
      </main>

      <ComplianceTerminal />
    </div>
  );
}

function FamilyRow({ family }: { family: Family }) {
  const rung = RUNG_BY_CODE.get(family.code) ?? 0;
  return (
    <div
      className="border-b border-border py-5"
      data-testid={`family-${family.code}`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-xs text-muted-foreground tabular-nums shrink-0">
            {family.ref}
          </span>
          <div>
            <h2 className="font-serif text-lg md:text-xl font-bold tracking-tight leading-tight text-foreground">
              {family.code} — {family.name}
            </h2>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
              {family.controls} practices
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <RungBadge rung={rung} />
          <RungLadder rung={rung} />
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-x-6 gap-y-3 md:pl-8">
        <div className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
          <div className="text-xs font-mono uppercase tracking-widest text-emerald-300/80 mb-1">
            In the codebase
          </div>
          {family.built}
        </div>
        <div className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
          <div className="text-xs font-mono uppercase tracking-widest text-amber-300/80 mb-1">
            Still required
          </div>
          {family.gap}
        </div>
      </div>
    </div>
  );
}
