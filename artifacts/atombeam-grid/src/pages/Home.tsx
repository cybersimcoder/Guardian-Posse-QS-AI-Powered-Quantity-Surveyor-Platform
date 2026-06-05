import { Link } from 'wouter';
import { Header } from '@/components/Header';
import { Hero } from '@/components/Hero';
import { Explainer } from '@/components/Explainer';
import { Visualizer } from '@/components/Visualizer';
import { UseCases } from '@/components/UseCases';
import { SecurityBenefit } from '@/components/SecurityBenefit';
import { Calculator } from '@/components/Calculator';
import { Comparison } from '@/components/Comparison';
import { Architecture } from '@/components/Architecture';
import { DCPipeline } from '@/components/DCPipeline';
import { DCReadinessCalculator } from '@/components/DCReadinessCalculator';
import { Faq } from '@/components/Faq';
import { CtaBand } from '@/components/CtaBand';
import { Markets } from '@/components/Markets';
import { LiveProductCta } from '@/components/LiveProductCta';
import { DeploymentStack } from '@/components/DeploymentStack';
import { PatentPortfolio } from '@/components/PatentPortfolio';
import { LegalPosture } from '@/components/LegalPosture';
import { SDAProof } from '@/components/SDAProof';
import { ProofMetrics } from '@/components/ProofMetrics';
import { MaritimeReadiness } from '@/components/MaritimeReadiness';
import { FeaturedArticle } from '@/components/FeaturedArticle';
import { VerigateSolution } from '@/components/VerigateSolution';
import { ComplianceTerminal } from '@/components/ComplianceTerminal';
import { Ecosystem } from '@/components/Ecosystem';

export default function Home() {
  return (
    <div className="min-h-screen w-full flex flex-col font-sans">
      <Header />
      <Hero />
      <Markets />
      <LiveProductCta />
      <Explainer />
      <SDAProof />
      <ProofMetrics />
      <MaritimeReadiness />
      <Comparison />
      <Architecture />
      <DeploymentStack />
      <Visualizer />
      <UseCases />
      <SecurityBenefit />
      <FeaturedArticle />
      <VerigateSolution />
      <ComplianceTerminal />
      <Ecosystem />
      <PatentPortfolio />
      <LegalPosture />
      <Calculator />
      <DCPipeline />
      <DCReadinessCalculator />
      <Faq />
      <CtaBand />
      
      {/* Energration Co-brand Block */}
      <section className="py-24 bg-card border-t border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-20" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl h-64 bg-primary/5 blur-[120px] pointer-events-none" />
        
        <div className="container mx-auto px-6 max-w-4xl text-center relative z-10">
          <div className="inline-flex items-center gap-3 mb-8 px-4 py-2 rounded-full border border-border bg-background/50 backdrop-blur-sm">
            <span className="text-xs font-mono uppercase tracking-widest text-foreground">Energration Delivery Infrastructure</span>
          </div>
          
          <h2 className="text-3xl md:text-5xl font-bold mb-6">Delivered by Energration.<br />Powered by AtomBeam.</h2>
          <p className="text-muted-foreground text-lg mb-12 max-w-2xl mx-auto leading-relaxed">
            Energration operates delivery centers on four continents with a 95% on-time, on-budget delivery record. 
            AtomBeam provides the deep-tech foundation to make massive telemetry feasible. 
            Together, we modernize the grid without breaking the backhaul budget.
          </p>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12 text-sm font-mono text-muted-foreground uppercase tracking-widest border-y border-border/50 py-8">
            <div>Honesty</div>
            <div>Integrity</div>
            <div>Respect</div>
            <div>Passion</div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a 
              href="https://energration.com/contact" 
              target="_blank" rel="noreferrer"
              className="inline-flex px-8 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(212,255,0,0.2)] hover:shadow-[0_0_40px_rgba(212,255,0,0.3)]"
            >
              Start Your Proof of Concept
            </a>
            <Link
              href="/verigate"
              className="inline-flex px-8 py-4 border border-border bg-background/50 backdrop-blur-sm text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
            >
              See the Edge Verification Gate
            </Link>
            <Link
              href="/cmmc"
              className="inline-flex px-8 py-4 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
            >
              CMMC Readiness Map
            </Link>
          </div>
        </div>
      </section>
      
      <footer className="py-10 border-t border-border bg-background text-center text-xs font-mono text-muted-foreground flex flex-col items-center gap-4">
        <div className="flex items-center gap-3 text-sm uppercase tracking-wider">
          <span className="font-bold text-foreground">Kojie<span className="text-primary">.Works</span></span>
          <span className="text-muted-foreground">×</span>
          <span className="font-bold text-foreground">Energration</span>
          <span className="text-primary">×</span>
          <span className="font-bold text-primary">AtomBeam</span>
        </div>
        <div className="opacity-90">A product in the Verified AI Systems family. &copy; {new Date().getFullYear()} Guardian Posse, LLC &middot;{' '}
          <a href="https://kojie.works" target="_blank" rel="noreferrer" className="hover:text-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors">kojie.works</a></div>
        <div className="opacity-80 max-w-3xl px-6">All bandwidth and ROI metrics are mathematical estimates from payload profiles. NeurPac is not represented as flight-critical, deterministic, RTOS-certified, safety-certified, or certification-ready in any vertical without separate written validation per deployment. DOE / sensitive deployments require codebook generation inside approved secure enclaves or air-gapped environments.</div>
      </footer>
    </div>
  );
}
