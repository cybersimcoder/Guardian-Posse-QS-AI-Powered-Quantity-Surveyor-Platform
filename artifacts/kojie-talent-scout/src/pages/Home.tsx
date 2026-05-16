import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { KojieLogo } from "@/components/Logo";
import SiteMeta from "@/components/SiteMeta";
import { CheckCircle2, Shield, ArrowRight, BrainCircuit, Activity, Lock, Layers, ThumbsUp, ThumbsDown } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteMeta
        title="Kojie Talent Scout — AI Sourcing for Nuclear & Engineering Recruiting"
        description="AI-powered candidate sourcing and recruiting workspace built for nuclear decommissioning, engineering, instrumentation, and ICS cybersecurity hiring. Public job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus a feedback-driven AI scout that learns your roles."
        path="/"
        keywords="nuclear engineering recruiting, AI candidate sourcing, MARSSIM jobs, ICS cybersecurity recruiting, public job board aggregator, Greenhouse Lever Workable aggregator, AI recruiting agent, Apollo Hunter sourcing"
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
              <span>Now in early access for DOE-complex teams</span>
            </div>
            
            <h1 className="text-5xl md:text-7xl font-display font-bold mb-6 leading-tight">
              An AI scout that learns <br className="hidden md:block" />
              to recruit for <span className="gold-text italic">your</span> roles.
            </h1>
            
            <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto font-sans leading-relaxed">
              The plan: replace black-box sourcing with an instrument you can steer.
              The scout will surface candidates, draft the first touch, and learn
              from your accept/reject feedback. Early-access scaffold — agent loop
              and outreach are in active build.
            </p>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/auth">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 text-base px-8 h-14 w-full sm:w-auto">
                  Start Scouting <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>
              <Link href="#how-it-works">
                <Button size="lg" variant="outline" className="text-base px-8 h-14 bg-card w-full sm:w-auto">
                  Read the spec
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Section 2: Design principles strip — what we are committing to build, not what already ships. */}
        <section className="border-y border-border bg-card/50 py-6 px-6">
          <div className="max-w-7xl mx-auto flex flex-wrap justify-center gap-8 md:gap-16 text-sm font-mono text-muted-foreground">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary" />
              <span>Human-in-the-loop by default</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary" />
              <span>Every claim shows its source</span>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary" />
              <span>No outreach without your approval</span>
            </div>
          </div>
        </section>

        {/* Section 3: The Philosophy */}
        <section id="how-it-works" className="py-24 px-6 bg-background">
          <div className="max-w-7xl mx-auto">
            <div className="mb-16 md:text-center max-w-3xl mx-auto">
              <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">The Instrument, Not the Oracle.</h2>
              <p className="text-lg text-muted-foreground leading-relaxed">
                We believe recruiters should steer the agent, not the other way around. 
                Every candidate surfaced and every email drafted is fully transparent, auditable, and driven by your feedback.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              <div className="glass-panel p-8 rounded-xl border border-border">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                  <Activity className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-xl font-display font-bold mb-3">Apollo Sourcing</h3>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Planned: connect your Apollo account so the agent can run targeted
                  searches and queue a daily review pile. Sourcing UI is scaffolded;
                  the search loop is the next milestone.
                </p>
              </div>

              <div className="glass-panel p-8 rounded-xl border border-border">
                <div className="w-12 h-12 rounded-lg bg-violet/10 flex items-center justify-center mb-6">
                  <BrainCircuit className="w-6 h-6 violet-text" />
                </div>
                <h3 className="text-xl font-display font-bold mb-3">Feedback-Driven Ranking</h3>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Planned: thumb-up or thumb-down candidates and the agent re-ranks
                  the next batch from the same prompt — with the weight changes
                  visible to you. Feedback capture is built; the ranking model is
                  in design.
                </p>
              </div>

              <div className="glass-panel p-8 rounded-xl border border-border">
                <div className="w-12 h-12 rounded-lg bg-gold/10 flex items-center justify-center mb-6">
                  <Layers className="w-6 h-6 gold-text" />
                </div>
                <h3 className="text-xl font-display font-bold mb-3">Reviewed Outreach</h3>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Planned: drafts a first touch grounded in the candidate's public
                  profile. Nothing leaves the inbox without you clicking send.
                  Resend integration key is connected; the drafting prompt is next.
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
                <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">A scout designed to learn your taste.</h2>
                <p className="text-lg text-muted-foreground leading-relaxed mb-8">
                  Generic AI sourcing relies on static boolean strings and never improves.
                  The Talent Scout is being built around a different loop — your accept and
                  reject decisions feed the next batch. The screen on the left is a mockup
                  of that loop, not a live capture.
                </p>
                <ul className="space-y-4 font-sans text-muted-foreground">
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>Re-rank from feedback:</strong> next batch is ordered by what you kept, not what a static prompt guessed.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>Learn what to avoid:</strong> rejections matter as much as accepts.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>Show the reasoning:</strong> see the prompt and weights the agent is using right now.</span>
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
            <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">Designed for hard-tech employers.</h2>
            <p className="text-lg text-muted-foreground leading-relaxed mb-10">
              DOE-complex and regulated employers cannot afford black-box AI sending
              unapproved emails on their behalf. The Talent Scout is being built
              around two non-negotiable commitments before any outreach ever leaves
              the platform.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 text-left max-w-2xl mx-auto">
              <div className="p-4 border border-border rounded-lg bg-card/50">
                <div className="font-bold mb-1">Human-in-the-loop sending</div>
                <div className="text-sm text-muted-foreground">No email leaves the platform without an explicit click from your team. No background autosends.</div>
              </div>
              <div className="p-4 border border-border rounded-lg bg-card/50">
                <div className="font-bold mb-1">Auditable history</div>
                <div className="text-sm text-muted-foreground">Every draft, edit, send, and feedback action is logged so you can reconstruct exactly what the agent did and why.</div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 6: CTA */}
        <section className="py-24 px-6 border-t border-border bg-card relative overflow-hidden">
          <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-gold/10 blur-[100px] rounded-full pointer-events-none" />
          
          <div className="max-w-3xl mx-auto text-center relative z-10">
            <h2 className="text-4xl md:text-5xl font-display font-bold mb-6">Ready to scale your sourcing?</h2>
            <p className="text-xl text-muted-foreground mb-10 font-sans">
              Join the technical teams using Kojie to build their engineering pipeline.
            </p>
            <Link href="/auth">
              <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 text-lg px-10 h-16 rounded-full shadow-[0_0_40px_rgba(0,200,160,0.3)]">
                Deploy Your Scout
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
            <a href="/kojie-tools/" className="text-muted-foreground hover:text-primary transition-colors">Kojie Tools</a>
            <a href="/" className="text-muted-foreground hover:text-primary transition-colors">Guardian QS</a>
            <a href="/autospec/" className="text-muted-foreground hover:text-primary transition-colors">AutoSpec</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
