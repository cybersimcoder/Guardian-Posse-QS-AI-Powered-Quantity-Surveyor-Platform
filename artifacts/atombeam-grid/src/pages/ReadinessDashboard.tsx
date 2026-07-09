import { Link } from "wouter";
import {
  RUNGS,
  RUNG_ORDER,
  DOMAIN_META,
  ARTIFACT_KIND_META,
  ARTIFACT_STATUS_META,
  READINESS_ITEMS,
  ARTIFACTS,
  itemsByDomain,
  rungCounts,
  artifactById,
  artifactsByStatus,
  sectorRungFromRelevance,
  type ReadinessItem,
  type Domain,
} from "@/data/readiness";
import { COMPLIANCE_MAP } from "@/data/complianceMap";
import { RungBadge, RungLadder } from "@/components/RungBadge";
import oscalSummary from "@/data/oscalExport.generated.json";
import { RelayPulse } from "@/components/RelayPulse";

const BASE = import.meta.env.BASE_URL;

/**
 * How to drive the readiness toolset — honest, runnable instructions. Every row is
 * a real command or download that exists in this repo today; nothing here is
 * aspirational. Claims are scoped to what each tool actually proves.
 */
const TOOLSET: {
  name: string;
  run: string;
  does: string;
  proves: string;
}[] = [
  {
    name: "RTOS portability + codec gate",
    run: "make gate  (in native/atombeam-codec-harness)",
    does: "Compiles the freestanding core, scans symbols/headers against an allowlist, runs correctness + determinism checks, and writes build/gate-report.json.",
    proves:
      "An OS-independent portability boundary and codec correctness on the build host. Not RTOS execution or certification.",
  },
  {
    name: "OSCAL readiness export",
    run: "pnpm --filter @workspace/atombeam-grid run gen:oscal",
    does: "Transforms this dashboard's source-of-truth model into a NIST OSCAL component-definition (v1.1.2) at public/oscal/.",
    proves:
      "A machine-readable, re-derivable mirror of the on-screen posture. Self-asserted and family-level; validate with NIST oscal-cli before relying on it.",
  },
  {
    name: "VeriGate measurement testbed",
    run: "one-command Python pipeline (testbed)",
    does: "Regenerates every published figure and the compliance mapping from raw synthetic inputs.",
    proves:
      "Determinism and re-derivability of the measurements — same inputs, same outputs. Synthetic data only.",
  },
  {
    name: "Hash-chained audit self-verifier",
    run: "offline chain replay",
    does: "Re-verifies the audit log's hash chain end to end without a network.",
    proves:
      "Tamper-evidence: any edit to a record breaks the chain on replay. Single-writer integrity, non-FIPS demo key.",
  },
];

function ToolsetSection() {
  return (
    <section className="mt-12" data-testid="toolset-section">
      <h2 className="font-serif text-2xl font-bold tracking-tight">
        How to use this readiness toolset
      </h2>
      <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
        Each tool below is real and runnable in this repository today. The
        &ldquo;proves&rdquo; column is deliberately narrow — it states exactly
        what the tool establishes and, just as importantly, what it does not.
      </p>

      <div className="mt-4 border border-primary/30 bg-primary/5 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground max-w-2xl">
          <span className="font-bold text-foreground">VxWorks drones vertical.</span> The RTOS
          page now carries the full SDK-to-VxWorks pipeline and an honest, earned posture toward
          each drone certification (DO-178C, DO-326A/356A, DO-254, IEC 61508, CMMC / 800-171).
        </div>
        <a
          href={`${BASE}rtos`}
          className="shrink-0 inline-flex items-center gap-2 rounded bg-primary px-4 py-2 text-xs font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Open the pipeline →
        </a>
      </div>

      <div className="mt-4 grid gap-2">
        {TOOLSET.map((t) => (
          <div
            key={t.name}
            className="border border-border bg-card/40 p-4"
            data-testid={`toolset-${t.name}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{t.name}</span>
              <code className="font-mono text-xs text-primary/90 bg-primary/5 border border-primary/20 rounded px-2 py-0.5">
                {t.run}
              </code>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{t.does}</p>
            <p className="mt-1.5 text-xs text-muted-foreground/90">
              <span className="font-mono uppercase tracking-widest text-xs text-foreground/90 mr-1.5">
                Proves
              </span>
              {t.proves}
            </p>
          </div>
        ))}
      </div>

      {/* OSCAL export download */}
      <div className="mt-5 border border-primary/30 bg-primary/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold">
              Machine-readable export · NIST OSCAL
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              component-definition v{oscalSummary.oscalVersion} ·{" "}
              {oscalSummary.familyCount} families ·{" "}
              {oscalSummary.evidenceLinkCount} evidence links · generated{" "}
              {oscalSummary.generatedAt.slice(0, 10)}
            </div>
          </div>
          <a
            href={`${BASE}oscal/atombeam-cmmc-oscal.json`}
            download
            className="inline-flex items-center gap-2 rounded bg-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90"
            data-testid="link-oscal-download"
          >
            Download OSCAL JSON
          </a>
        </div>
        <p className="mt-3 text-xs text-muted-foreground/90 max-w-3xl">
          Self-asserted and family-level — generated from the same model this page
          renders by re-running <code className="font-mono text-xs">gen:oscal</code>,
          so it mirrors the on-screen posture as of its last generation (regenerate
          after any model change to keep them aligned). It is not a System Security
          Plan, not per-practice, and not validated by NIST oscal-cli in this
          environment. No control is exported at L4 (independently validated).
        </p>
      </div>
    </section>
  );
}

function ArtifactChip({ id }: { id: string }) {
  const a = artifactById(id);
  if (!a) return null;
  const sm = ARTIFACT_STATUS_META[a.status];
  const inner = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs ${sm.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${sm.dot}`} />
      {a.title}
    </span>
  );
  if (a.href) {
    return (
      <a href={a.href} className="hover:opacity-80 transition-opacity">
        {inner}
      </a>
    );
  }
  return inner;
}

function ItemRow({ item }: { item: ReadinessItem }) {
  return (
    <div
      className="border border-border bg-card/40 p-4"
      data-testid={`readiness-item-${item.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs text-muted-foreground">
            {item.code}
          </span>
          <span className="font-semibold">{item.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <RungLadder rung={item.rung} />
          <RungBadge rung={item.rung} />
        </div>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{item.note}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
            Evidenced by
          </div>
          {item.evidencedBy.length ? (
            <div className="flex flex-wrap gap-1.5">
              {item.evidencedBy.map((id) => (
                <ArtifactChip key={id} id={id} />
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground/85">
              — no published evidence yet
            </span>
          )}
        </div>
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
            To reach next rung
          </div>
          {item.nextRungNeeds.length ? (
            <div className="flex flex-wrap gap-1.5">
              {item.nextRungNeeds.map((id) => (
                <ArtifactChip key={id} id={id} />
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground/85">— top rung</span>
          )}
        </div>
      </div>
    </div>
  );
}

function DomainSection({ domain }: { domain: Domain }) {
  const meta = DOMAIN_META[domain];
  const items = itemsByDomain(domain);
  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl font-bold tracking-tight">
        {meta.label}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground max-w-3xl">{meta.blurb}</p>
      <div className="mt-4 grid gap-3">
        {items.map((it) => (
          <ItemRow key={it.id} item={it} />
        ))}
      </div>
    </section>
  );
}

/** Sector standards, derived from the live compliance map onto the ladder. */
function SectorSection() {
  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl font-bold tracking-tight">
        Sector standards · Ask Kojie compliance terminal
      </h2>
      <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
        Derived from the live deterministic compliance map. These describe how
        AtomBeam sits relative to standards that govern each sector — not a
        compliance claim. <span className="text-foreground/93">Evidenced</span>{" "}
        maps to L2, <span className="text-foreground/93">governs</span> to L1,
        and <span className="text-foreground/93">gated</span> stays at L0 until a
        separate written validation exists.
      </p>
      <div className="mt-4 grid gap-5">
        {COMPLIANCE_MAP.map((sector) => (
          <div key={sector.id}>
            <div className="text-xs font-mono uppercase tracking-widest text-primary mb-2">
              {sector.label}
            </div>
            <div className="grid gap-2">
              {sector.standards.map((s) => {
                const rung = sectorRungFromRelevance(s.relevance);
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 border border-border bg-card/40 px-4 py-2.5"
                    data-testid={`sector-std-${sector.id}-${s.id}`}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold">{s.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {s.citation}
                      </span>
                    </div>
                    <RungBadge rung={rung} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ReadinessDashboard() {
  const issued = new Date().getFullYear();
  const counts = rungCounts(READINESS_ITEMS);
  const published = artifactsByStatus("published");
  const missing = artifactsByStatus("missing");
  const draft = artifactsByStatus("draft");

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              readiness dashboard
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link
              href="/cmmc"
              className="hover:text-foreground transition-colors"
              data-testid="link-cmmc"
            >
              Control-Family Map
            </Link>
            <Link
              href="/verigate"
              className="hover:text-foreground transition-colors"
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
              Unclassified // Start-at-Minimum Posture
            </span>
          </div>
          <div className="px-5 md:px-10 py-8 text-center">
            <div className="text-xs font-mono uppercase tracking-[0.35em] text-primary mb-4">
              Unified Readiness · earned, not asserted
            </div>
            <h1 className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]">
              Readiness Dashboard
            </h1>
            <p className="font-serif text-base md:text-lg text-foreground/90 mt-2">
              Every item starts at the minimum rung and climbs only when a named
              artifact earns it
            </p>
            <p className="text-xs md:text-sm text-muted-foreground mt-2 italic">
              no artifact, no rung — the gap to the next rung is always visible
            </p>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 border-t border-border divide-x divide-y md:divide-y-0 divide-border text-center">
            {[
              { k: "Document No.", v: "READY-MAP-001" },
              { k: "Revision", v: "rev. A" },
              { k: "Issued", v: `${issued}` },
              {
                k: "Artifacts",
                v: `${published.length} live · ${missing.length} to create`,
              },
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

        {/* Ladder legend */}
        <section className="mt-8">
          <h2 className="font-serif text-2xl font-bold tracking-tight">
            The readiness ladder
          </h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {RUNG_ORDER.map((r) => (
              <div
                key={r}
                className="border border-border bg-card/40 p-3"
                data-testid={`rung-legend-${RUNGS[r].key}`}
              >
                <div className="flex items-center justify-between">
                  <RungBadge rung={r} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {counts[r]} items
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {RUNGS[r].blurb}
                </p>
              </div>
            ))}
          </div>
        </section>

        <RelayPulse />
        <DomainSection domain="cmmc" />
        <DomainSection domain="dod" />
        <DomainSection domain="enclave" />
        <DomainSection domain="quantum" />
        <SectorSection />
        <ToolsetSection />

        {/* Artifact backlog */}
        <section className="mt-12">
          <h2 className="font-serif text-2xl font-bold tracking-tight">
            Artifact register
          </h2>
          <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
            The named evidence that earns rungs. Published artifacts exist and
            are re-derivable today; "to create" is the explicit backlog that
            moves items up the ladder.
          </p>

          {[
            { title: "Published", list: published },
            { title: "Draft", list: draft },
            { title: "To create", list: missing },
          ]
            .filter((g) => g.list.length > 0)
            .map((g) => (
              <div key={g.title} className="mt-5">
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
                  {g.title} · {g.list.length}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {g.list.map((a) => {
                    const sm = ARTIFACT_STATUS_META[a.status];
                    return (
                      <div
                        key={a.id}
                        className="border border-border bg-card/40 p-3"
                        data-testid={`artifact-${a.id}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm">
                            {a.href ? (
                              <a
                                href={a.href}
                                className="hover:text-primary transition-colors"
                              >
                                {a.title}
                              </a>
                            ) : (
                              a.title
                            )}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-mono uppercase tracking-widest ${sm.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${sm.dot}`} />
                            {sm.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {a.note}
                        </p>
                        <div className="mt-2 text-xs font-mono uppercase tracking-widest text-muted-foreground/88">
                          {ARTIFACT_KIND_META[a.kind].label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
        </section>

        {/* Honesty footer */}
        <section className="mt-12 border-t border-border pt-6">
          <p className="text-xs text-muted-foreground italic max-w-3xl">
            <strong className="text-foreground/93">Honesty note.</strong> This is
            a self-assessed <strong>readiness baseline</strong>, not an assertion
            of compliance or certification. Rungs are earned only from a real
            code nexus (L2) or a published, re-derivable artifact (L3); L4 is
            reserved for independent third-party validation, of which none is
            claimed. The start-at-minimum rule means absence of evidence is shown
            as L0, never silently assumed away.
          </p>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="container mx-auto px-4 md:px-8 py-6 text-xs font-mono uppercase tracking-widest text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span>Guardian Posse™, LLC</span>
          <span>Readiness Dashboard · READY-MAP-001</span>
        </div>
      </footer>
    </div>
  );
}
