import { Link } from "wouter";
import { ArrowRight, Brain, CheckCircle2, FileText, Sigma, Tag } from "lucide-react";
import { KojieLogo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import SiteMeta from "@/components/SiteMeta";
import { findVertical, type VerticalSlug } from "@/data/verticals";
import NotFound from "@/pages/not-found";
import { SdvosbBadge } from "@/components/SdvosbBadge";

// Vertical landing page — fully data-driven from src/data/verticals.ts.
// Each vertical (nuclear-dd, reactor-engineering, ics-cybersecurity, medical)
// gets its own indexable URL with:
//   • a long-form H1 + 25-word tagline (above-the-fold for SERP snippets)
//   • role examples (typed, not generic)
//   • a six-cell BEM rubric example tuned to the vertical
//   • an ACORN good/bad accomplishment contrast
//   • a worked W=A/B example with concrete numbers
//   • visible SEO keyword chips
//   • CTAs into the Jobs board (discipline-filtered) and /auth
//
// Naming convention: every vertical page mentions "The Worthy Lattice™" —
// the proper-noun brand we're applying to the math→keyword ontology bridge.
// This is the single place we tie the Gilbert math (W=A/B + BEM + ACORN) to
// the typed keyword ontology (src/ontology) that recruiters actually see.

export default function Vertical({ slug }: { slug: VerticalSlug | string }) {
  const v = findVertical(slug as VerticalSlug);
  if (!v) return <NotFound />;

  const canonical = `https://kojie.works/talent-scout/vertical/${v.slug}`;
  const jobsHref = v.ontologyDisciplineId
    ? `/jobs?discipline=${v.ontologyDisciplineId}`
    : `/jobs?q=${encodeURIComponent(v.label)}`;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteMeta
        title={v.metaTitle}
        description={v.metaDescription}
        canonical={canonical}
        keywords={v.metaKeywords}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Kojie Talent Scout", item: "https://kojie.works/talent-scout/" },
              { "@type": "ListItem", position: 2, name: "Verticals", item: "https://kojie.works/talent-scout/" },
              { "@type": "ListItem", position: 3, name: v.label, item: canonical },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "Service",
            name: `${v.label} recruiting — Kojie Talent Scout`,
            description: v.metaDescription,
            provider: { "@type": "Organization", name: "Guardian Posse, LLC", url: "https://kojie.works/" },
            areaServed: "United States",
            serviceType: v.occupationalCategory,
            url: canonical,
          },
        ]}
      />

      {/* Public nav — matches Home/Jobs so verticals look like first-class pages. */}
      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/"><KojieLogo size="md" /></Link>
          <div className="flex items-center gap-4">
            <Link href="/jobs" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Job Board</Link>
            <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Sign in</Link>
            <Link href="/sign-in">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pt-16">
        {/* Hero — H1 carries the long-tail keyword phrase; tagline is the snippet. */}
        <section className="relative py-16 md:py-24 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-medium uppercase tracking-wider mb-6">
              <Tag className="w-3.5 h-3.5" />
              <span>Vertical · {v.label}</span>
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-display font-bold mb-5 leading-[1.1]">
              {v.h1}
            </h1>
            <p className="text-lg text-muted-foreground max-w-3xl leading-relaxed mb-8">
              {v.tagline}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href={jobsHref}>
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 group">
                  Open the {v.label} job board
                  <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
              <Link href="/sign-in">
                <Button size="lg" variant="outline" className="bg-card">Start a {v.label} scout</Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Roles + Regulatory anchors — twin columns. */}
        <section className="px-6 pb-8">
          <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-6">
            <div className="bg-card border border-border rounded-xl p-6">
              <div className="flex items-center gap-2 mb-4 text-primary">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-xs font-mono uppercase tracking-wider">Starter scouts ship for</span>
              </div>
              <ul className="space-y-2">
                {v.roleExamples.map((r) => (
                  <li key={r} className="flex gap-2 text-sm text-foreground/90 leading-7">
                    <span className="text-primary mt-2 shrink-0">▸</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-card border border-border rounded-xl p-6">
              <div className="flex items-center gap-2 mb-4 text-secondary">
                <FileText className="w-4 h-4" />
                <span className="text-xs font-mono uppercase tracking-wider">Regulatory + framework anchors</span>
              </div>
              <ul className="space-y-2">
                {v.regulatoryAnchors.map((r) => (
                  <li key={r} className="flex gap-2 text-sm text-foreground/90 leading-7">
                    <span className="text-secondary mt-2 shrink-0">▸</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* The Worthy Lattice — branded math→keyword bridge section. Same on every vertical
            so search engines and visitors see the same proper-noun branding consistently. */}
        <section className="px-6 py-16 md:py-20">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center gap-2 mb-3 text-primary">
              <Sigma className="w-4 h-4" />
              <span className="text-xs font-mono uppercase tracking-wider">The Worthy Lattice™ · math → keyword ontology</span>
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
              How {v.label} candidates are scored.
            </h2>
            <p className="text-muted-foreground max-w-3xl leading-relaxed mb-10">
              The Worthy Lattice — formally the Worthy-Performance Ontology (WPO) — is the bridge
              between Thomas Gilbert's worthy-performance math (W = A / B) and the typed keyword
              ontology recruiters see. Every vertical reuses the same six-cell BEM rubric and
              ACORN gate; only the vocabulary changes.
            </p>

            {/* Six-cell BEM example */}
            <div className="bg-card border border-border rounded-xl p-6 mb-8">
              <p className="text-xs font-mono text-primary uppercase tracking-wider mb-4">
                BEM · Six engineered cells (Gilbert 1978, ch. 3) · tuned for {v.label}
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {v.bemExample.cells.map((c) => (
                  <div
                    key={c.cell}
                    className={`rounded-md border p-3 ${
                      c.row === "ENV"
                        ? "border-secondary/30 bg-secondary/5"
                        : "border-primary/20 bg-primary/5"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[10px] font-mono font-bold ${c.row === "ENV" ? "text-secondary" : "text-primary"}`}>
                        {c.cell} · {c.row}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                        {c.label}
                      </span>
                    </div>
                    <p className="text-xs text-foreground/90 leading-snug">{c.example}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* ACORN good/bad */}
            <div className="grid md:grid-cols-2 gap-4 mb-8">
              <div className="bg-primary/5 border border-primary/30 rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Brain className="w-4 h-4 text-primary" />
                  <p className="text-xs font-mono text-primary uppercase tracking-wider">ACORN — passes the gate</p>
                </div>
                <p className="text-sm text-foreground/90 leading-relaxed">{v.acornExamples.good}</p>
              </div>
              <div className="bg-destructive/5 border border-destructive/30 rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Brain className="w-4 h-4 text-destructive" />
                  <p className="text-xs font-mono text-destructive uppercase tracking-wider">ACORN — drops out</p>
                </div>
                <p className="text-sm text-foreground/90 leading-relaxed">{v.acornExamples.bad}</p>
              </div>
            </div>

            {/* Worked W=A/B */}
            <div className="bg-card border border-border rounded-xl p-6">
              <p className="text-xs font-mono text-secondary uppercase tracking-wider mb-3">
                Worthy-Performance Kernel · W = A / B · worked example
              </p>
              <p className="text-sm text-foreground/90 leading-relaxed">{v.worthyExample}</p>
            </div>
          </div>
        </section>

        {/* SEO chip strip — visible keyword anchors. */}
        <section className="px-6 pb-16">
          <div className="max-w-5xl mx-auto">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">
              Searched for · {v.label}
            </p>
            <div className="flex flex-wrap gap-2">
              {v.seoChips.map((k) => (
                <Link key={k} href={jobsHref}>
                  <span className="inline-block text-xs rounded-full border border-border bg-card hover:bg-muted hover:border-primary/40 text-muted-foreground hover:text-foreground px-3 py-1.5 transition-colors cursor-pointer">
                    {k}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Cross-vertical footer nav so crawlers and humans can hop between siblings. */}
        <section className="border-t border-border bg-card/30 px-6 py-12">
          <div className="max-w-5xl mx-auto">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-4">
              Other verticals on the Worthy Lattice
            </p>
            <div className="flex flex-wrap gap-3">
              {(["nuclear-dd", "reactor-engineering", "ics-cybersecurity", "medical"] as const)
                .filter((s) => s !== v.slug)
                .map((s) => {
                  const sibling = findVertical(s)!;
                  return (
                    <Link key={s} href={`/vertical/${s}`}>
                      <Button variant="outline" size="sm" className="bg-card">
                        {sibling.label} →
                      </Button>
                    </Link>
                  );
                })}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-background border-t border-border py-8 px-6 text-center text-xs text-muted-foreground">
        <div className="flex justify-center mb-4"><SdvosbBadge /></div>
        © {new Date().getFullYear()} Guardian Posse, LLC · Kojie Talent Scout ·{" "}
        <Link href="/legal" className="hover:text-primary">Legal Center</Link>
      </footer>
    </div>
  );
}
