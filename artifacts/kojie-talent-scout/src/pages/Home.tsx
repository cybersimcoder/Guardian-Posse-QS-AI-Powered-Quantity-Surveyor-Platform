import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { KojieLogo } from "@/components/Logo";
import SiteMeta from "@/components/SiteMeta";
import { CheckCircle2, Shield, ArrowRight, BrainCircuit, Activity, Lock, Layers, ThumbsUp, Gauge } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteMeta
        title="Kojie Talent Scout — AI Sourcing for Nuclear, Medical, and Specialized Recruiting"
        description="AI-powered candidate sourcing and recruiting workspace built for any specialized vertical — nuclear decommissioning, medical (physicians, NPs, hospitalists), engineering, instrumentation, and ICS cybersecurity hiring. Starter scouts ship for nuclear and medical out of the box; new verticals (legal, finance, life sciences) spin up without a code change. Public job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus a feedback-driven AI scout that learns your roles."
        path="/"
        keywords="nuclear engineering recruiting, medical physician recruiting, hospitalist sourcing, AI candidate sourcing, MARSSIM jobs, ICS cybersecurity recruiting, multi-vertical recruiting platform, public job board aggregator, Greenhouse Lever Workable aggregator, AI recruiting agent, Apollo Hunter sourcing"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Kojie.works", item: "https://kojie.works/" },
              { "@type": "ListItem", position: 2, name: "Talent Scout", item: "https://kojie.works/talent-scout/" },
            ],
          },
        ]}
      />
      {/* Nav */}
      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/">
            <KojieLogo size="md" />
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/auth" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Sign in
            </Link>
            <Link href="/auth">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pt-16">
        {/* Section 1: Hero */}
        <section className="py-24 md:py-32 px-6 relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-primary/20 blur-[120px] rounded-full pointer-events-none" />
          
          <div className="max-w-4xl mx-auto text-center relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-sm font-medium mb-8">
              <BrainCircuit className="w-4 h-4" />
              <span>Engineered on Gilbert's Worthy Performance · W = A / B</span>
            </div>

            <h1 className="text-5xl md:text-7xl font-display font-bold mb-6 leading-tight">
              Verified contacts. <br className="hidden md:block" />
              Staged candidates. <span className="gold-text italic">Audited</span> outcomes.
            </h1>

            <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto font-sans leading-relaxed">
              Kojie Talent Scout is engineered against Thomas Gilbert's worthy-performance ratio:
              the durable accomplishments you produce, divided by the credits and minutes spent producing them.
              Organized by <span className="text-primary font-medium">vertical</span> — starter scouts ship for
              nuclear D&amp;D, reactor engineering, ICS cybersecurity, and now medical (physicians, hospitalists,
              NPs) — with the same typed model underneath, so two recruiters in two professions see the same
              candidate the same way and a third vertical (legal, finance, life sciences) spins up without a
              code change.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mb-10">
              <span className="text-xs rounded-full border border-primary/40 bg-primary/10 text-primary px-3 py-1">Nuclear D&amp;D</span>
              <span className="text-xs rounded-full border border-primary/40 bg-primary/10 text-primary px-3 py-1">Medical</span>
              <span className="text-xs rounded-full border border-border bg-card text-muted-foreground px-3 py-1">Engineering</span>
              <span className="text-xs rounded-full border border-border bg-card text-muted-foreground px-3 py-1">ICS cybersecurity</span>
              <span className="text-xs rounded-full border border-dashed border-border bg-card/50 text-muted-foreground/70 px-3 py-1">+ your vertical</span>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/auth">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 text-base px-8 h-14 w-full sm:w-auto">
                  Open my Scorecard <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>
              <Button
                size="lg"
                variant="outline"
                className="text-base px-8 h-14 bg-card w-full sm:w-auto"
                onClick={() => {
                  document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                Read the spec
              </Button>
            </div>
          </div>
        </section>

        {/* Section 2: Accomplishment ledger strip */}
        <section className="border-y border-border bg-card/50 py-6 px-6">
          <div className="max-w-7xl mx-auto flex flex-wrap justify-center gap-8 md:gap-16 text-sm font-mono text-muted-foreground">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-primary" />
              <span>Accomplishments &gt; activity</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary" />
              <span>Every verified contact shows its source</span>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary" />
              <span>No conversation opened without your click</span>
            </div>
          </div>
        </section>

        {/* Section 3: The Philosophy */}
        <section id="how-it-works" className="py-24 px-6 bg-background">
          <div className="max-w-7xl mx-auto">
            <div className="mb-16 md:text-center max-w-3xl mx-auto">
              <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">Engineer the ratio, not the activity.</h2>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Gilbert (1978): worthy performance is the value of accomplishments produced divided by the
                cost of producing them. Talent Scout names the noun for every action — a verified contact,
                a staged candidate, a learned weight, an opened conversation — and shows you the ledger live.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              <div className="glass-panel p-8 rounded-xl border border-border">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                  <Activity className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-xl font-display font-bold mb-3">Verified contacts, not "searches"</h3>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Apollo and Hunter enrichment, scored by email confidence. The accomplishment is the
                  contact you can write to today — not the query that found them. Lead Finder is live;
                  scheduled background sourcing is in build.
                </p>
              </div>

              <div className="glass-panel p-8 rounded-xl border border-border">
                <div className="w-12 h-12 rounded-lg bg-violet/10 flex items-center justify-center mb-6">
                  <BrainCircuit className="w-6 h-6 violet-text" />
                </div>
                <h3 className="text-xl font-display font-bold mb-3">Learned weights, not "feedback"</h3>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Every accept / reject is captured as a numbered weight that survives the session and
                  steers the next batch. The weight ledger is the durable artifact — your taste, written
                  down in a form the agent can read back.
                </p>
              </div>

              <div className="glass-panel p-8 rounded-xl border border-border">
                <div className="w-12 h-12 rounded-lg bg-gold/10 flex items-center justify-center mb-6">
                  <Layers className="w-6 h-6 gold-text" />
                </div>
                <h3 className="text-xl font-display font-bold mb-3">Opened conversations, not "sends"</h3>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  A draft is an activity; an opened conversation is an accomplishment. Every outreach is
                  drafted from the candidate's public profile, reviewed by you, and sent only on your
                  explicit click. Resend is connected; the drafting prompt is next.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Deep Dive - Learning from Feedback */}
        <section className="py-24 px-6 bg-card border-t border-border overflow-hidden">
          <div className="max-w-7xl mx-auto">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div className="order-2 lg:order-1">
                <div className="relative rounded-2xl border border-border bg-background p-8 shadow-2xl">
                  <div className="absolute -top-4 -right-4 w-24 h-24 bg-violet/20 blur-2xl rounded-full pointer-events-none" />
                  <div className="space-y-6 relative z-10">
                    <div className="flex items-center justify-between border-b border-border pb-4">
                      <div className="font-mono text-sm text-muted-foreground">Mockup · Sr. Reactor Engineer</div>
                      <div className="bg-muted text-muted-foreground text-xs px-2 py-1 rounded font-mono">Preview</div>
                    </div>
                    
                    <div className="space-y-4">
                      <div className="bg-card border border-border rounded-lg p-4">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <div className="font-medium">Sarah Jenkins</div>
                            <div className="text-sm text-muted-foreground">Thermal Hydraulics at NuScale</div>
                          </div>
                          <div className="flex gap-2">
                            <Button size="icon" variant="outline" className="h-8 w-8 text-primary border-primary/30 bg-primary/10">
                              <ThumbsUp className="w-4 h-4" />
                            </Button>
                            <Button size="icon" variant="outline" className="h-8 w-8 text-muted-foreground">
                              <ArrowRight className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-xs font-mono text-muted-foreground mt-3 pt-3 border-t border-border/50">
                          +0.15 weight added to [SMR experience]
                        </p>
                      </div>
                      
                      <div className="bg-card border border-border rounded-lg p-4 opacity-75">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <div className="font-medium">Michael Chen</div>
                            <div className="text-sm text-muted-foreground">Mechanical Engineer at Boeing</div>
                          </div>
                          <div className="flex gap-2">
                            <Button size="icon" variant="outline" className="h-8 w-8 text-destructive border-destructive/30 bg-destructive/10">
                              <ArrowRight className="w-4 h-4 rotate-180" />
                            </Button>
                            <Button size="icon" variant="outline" className="h-8 w-8 text-muted-foreground">
                              <ArrowRight className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-xs font-mono text-muted-foreground mt-3 pt-3 border-t border-border/50">
                          -0.10 weight to [Aerospace], seeking [Nuclear]
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="order-1 lg:order-2">
                <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">PIP — close the gap to your exemplary Scout.</h2>
                <p className="text-lg text-muted-foreground leading-relaxed mb-8">
                  Gilbert's <em>Potential for Improving Performance</em> = exemplary performer / typical performer.
                  Talent Scout computes it per sourcing brief: your highest-W Scout becomes the exemplar, and every
                  other Scout's PIP shows the multiplier you'd gain by copying its structure. The screen on the left
                  is a mockup of the feedback loop that produces the weight ledger.
                </p>
                <ul className="space-y-4 font-sans text-muted-foreground">
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>A / B visible, always:</strong> accomplishments produced, divided by credits and minutes spent — top of the Scorecard.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>Six BEM cells, not vibes:</strong> Data, Instruments, Incentives, Knowledge, Capacity, Motives — each cell named, scored, and engineered.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>Environment first:</strong> ~75% of performance comes from tools and feedback, not training. We fix the environment row before asking you to learn anything new.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Posture / Commitments — language framed as commitments, not shipped guarantees. */}
        <section className="py-24 px-6 bg-background">
          <div className="max-w-4xl mx-auto text-center">
            <Shield className="w-12 h-12 text-primary mx-auto mb-6" />
            <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">Designed for regulated verticals, extensible to every specialized req.</h2>
            <p className="text-lg text-muted-foreground leading-relaxed mb-10">
              DOE-complex employers, health systems, and other regulated hirers cannot afford black-box AI sending
              unapproved emails on their behalf. Talent Scout produces two accomplishments before any outreach ever
              leaves the platform: an audit row that reconstructs every decision, and a human click that authorizes
              every send — same gate for a Sr. Reactor Engineer brief and an EM Level II Trauma brief.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 text-left max-w-2xl mx-auto">
              <div className="p-4 border border-border rounded-lg bg-card/50">
                <div className="font-bold mb-1">Audit row · the accomplishment</div>
                <div className="text-sm text-muted-foreground">Every draft, edit, send, weight change, and feedback action is logged as a durable row you can show a client, an auditor, or a regulator.</div>
              </div>
              <div className="p-4 border border-border rounded-lg bg-card/50">
                <div className="font-bold mb-1">Human click · the gate</div>
                <div className="text-sm text-muted-foreground">No conversation opens without an explicit click from your team. No background autosends, no shadow drafts, no surprise contact.</div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 6: CTA */}
        <section className="py-24 px-6 border-t border-border bg-card relative overflow-hidden">
          <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-gold/10 blur-[100px] rounded-full pointer-events-none" />
          
          <div className="max-w-3xl mx-auto text-center relative z-10">
            <h2 className="text-4xl md:text-5xl font-display font-bold mb-6">Engineer your sourcing performance.</h2>
            <p className="text-xl text-muted-foreground mb-10 font-sans">
              Open the Scorecard, pick a Scout, watch the ratio move. That's the product.
            </p>
            <Link href="/auth">
              <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 text-lg px-10 h-16 rounded-full shadow-[0_0_40px_rgba(0,200,160,0.3)]">
                Open my Scorecard
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <footer className="bg-background border-t border-border py-12 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="text-muted-foreground text-sm font-sans flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" />
            <span>An auditable AI systems product · <span className="text-foreground">Kojie family</span></span>
          </div>
          <div className="flex flex-wrap justify-center gap-6 text-sm font-mono">
            <Link href="/legal" className="text-muted-foreground hover:text-primary transition-colors">Legal</Link>
            <a href="/kojie-tools/" className="text-muted-foreground hover:text-primary transition-colors">Kojie Tools</a>
            <a href="/" className="text-muted-foreground hover:text-primary transition-colors">Guardian QS</a>
            <a href="/autospec/" className="text-muted-foreground hover:text-primary transition-colors">AutoSpec</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
