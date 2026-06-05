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
  type Rung,
  type ReadinessItem,
  type Domain,
} from "@/data/readiness";
import { COMPLIANCE_MAP } from "@/data/complianceMap";

function RungBadge({ rung }: { rung: Rung }) {
  const m = RUNGS[rung];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest ${m.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.key} · {m.label}
    </span>
  );
}

/** A small five-segment ladder bar showing the earned rung. */
function RungLadder({ rung }: { rung: Rung }) {
  return (
    <div className="flex items-center gap-0.5" aria-hidden="true">
      {RUNG_ORDER.map((r) => (
        <span
          key={r}
          className={`h-1.5 w-5 rounded-sm ${
            r <= rung ? RUNGS[rung].bar : "bg-border"
          }`}
        />
      ))}
    </div>
  );
}

function ArtifactChip({ id }: { id: string }) {
  const a = artifactById(id);
  if (!a) return null;
  const sm = ARTIFACT_STATUS_META[a.status];
  const inner = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] ${sm.badge}`}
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
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
            Evidenced by
          </div>
          {item.evidencedBy.length ? (
            <div className="flex flex-wrap gap-1.5">
              {item.evidencedBy.map((id) => (
                <ArtifactChip key={id} id={id} />
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground/60">
              — no published evidence yet
            </span>
          )}
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
            To reach next rung
          </div>
          {item.nextRungNeeds.length ? (
            <div className="flex flex-wrap gap-1.5">
              {item.nextRungNeeds.map((id) => (
                <ArtifactChip key={id} id={id} />
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground/60">— top rung</span>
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
        compliance claim. <span className="text-foreground/80">Evidenced</span>{" "}
        maps to L2, <span className="text-foreground/80">governs</span> to L1,
        and <span className="text-foreground/80">gated</span> stays at L0 until a
        separate written validation exists.
      </p>
      <div className="mt-4 grid gap-5">
        {COMPLIANCE_MAP.map((sector) => (
          <div key={sector.id}>
            <div className="text-[11px] font-mono uppercase tracking-widest text-primary mb-2">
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
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC · Verified AI Systems</span>
            <span className="text-amber-300/90">
              Unclassified // Start-at-Minimum Posture
            </span>
          </div>
          <div className="px-5 md:px-10 py-8 text-center">
            <div className="text-[10px] font-mono uppercase tracking-[0.35em] text-primary mb-4">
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
                <dt className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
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

        <DomainSection domain="cmmc" />
        <DomainSection domain="enclave" />
        <SectorSection />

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
                <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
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
                            className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest ${sm.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${sm.dot}`} />
                            {sm.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {a.note}
                        </p>
                        <div className="mt-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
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
            <strong className="text-foreground/80">Honesty note.</strong> This is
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
        <div className="container mx-auto px-4 md:px-8 py-6 text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span>Guardian Posse, LLC · Kojie.Works</span>
          <span>Readiness Dashboard · READY-MAP-001</span>
        </div>
      </footer>
    </div>
  );
}
