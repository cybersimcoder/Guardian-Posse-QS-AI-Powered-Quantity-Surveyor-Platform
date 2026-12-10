import { motion } from "framer-motion";
import type { MouseEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Cloud,
} from "lucide-react";
import "./_group.css";
import { CmmcEspPanel } from "./_CmmcEspPanel";
import { CompanyNav } from "./_CompanyNav";
import { JacobCharacter } from "./_JacobCharacter";
import { PcmCellGrid } from "./_PcmCellGrid";
import { Trefoil } from "./_Trefoil";

const CALENDLY_URL = "https://calendly.com/guardianposse/30min";

export function HubCurrent() {
  const preventNavigation = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("a")) event.preventDefault();
  };

  return (
    <div className="qs-landing gp-nuclear-brand relative min-h-screen gp-forest-stage text-white jacob-polish-baseline" onClick={preventNavigation}>
      <div className="fixed inset-0 pointer-events-none z-0" aria-hidden="true">
        <PcmCellGrid fillContainer />
      </div>
      <div className="relative z-10">
        <CompanyNav base="/__mockup/" hubLoginHref="/__mockup/sign-in?next=%2Fkojie" />
      </div>
      <section data-testid="landing-hero" className="qs-landing-hero evidence-brand gp-nuclear-brand gp-forest-stage relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-35" data-testid="landing-pcm-layer">
          <PcmCellGrid maxHeight={900} />
        </div>

        <div className="qs-landing-inner relative pt-8 pb-7 sm:pt-12 sm:pb-9">
          <div className="qs-hero-layout">
            <CmmcEspPanel contactHref={CALENDLY_URL} />
            <div className="qs-hero-copy">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08 }}
                className="mb-5"
              >
                <div
                  className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mb-8"
                  data-testid="landing-brand-alliance"
                  aria-label="Guardian Posse with Brown Federal Services"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src="/__mockup/images/guardian-posse-logo.png"
                      alt="Guardian Posse"
                      className="h-14 w-14 sm:h-20 sm:w-20 object-contain"
                    />
                    <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary">
                      <Trefoil size={20} /> Guardian Posse™
                    </p>
                  </div>
                  <span aria-hidden="true" className="hidden sm:block h-8 w-px bg-border" />
                  <div className="flex items-center gap-3" data-testid="landing-bfs-secondary">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">With</span>
                    <img
                      src="/__mockup/images/brown-federal-services-logo-gold.png"
                      alt="Brown Federal Services"
                      className="h-14 w-14 sm:h-20 sm:w-20 object-contain"
                    />
                  </div>
                </div>
                <p data-testid="hero-ecosystem-positioning" className="mb-5 gp-forest-display text-lg font-semibold text-[#f5d16c] sm:text-xl">
                  Nuclear operators · DOE contractors · Engineering teams
                </p>
                <h1 className="gp-forest-display max-w-4xl text-[clamp(2.25rem,5vw,3.4rem)] font-bold leading-[1.08] text-white">
                  Nuclear Waste Management.{" "}
                  <span className="gp-forest-gold block">Governed from Project to Evidence.</span>
                </h1>
              </motion.div>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.22 }}
                className="gp-forest-display mb-7 max-w-4xl text-xl leading-relaxed text-[#e1e7df] sm:text-[1.4rem]"
              >
                Connect project inputs, technical analysis, human review, and traceable evidence.
                CMMC readiness and evidence support complement your nuclear and engineering work.
              </motion.p>
              <div className="gp-forest-display mb-8 max-w-4xl text-xl leading-relaxed sm:text-[1.4rem]" data-testid="hero-deployment-note">
                <p className="mb-2 font-semibold text-[color:var(--qs-landing-orange)]" data-testid="hero-deployment-options">On-Premises. Air-Gapped Options Available.</p>
                <p className="text-[#e1e7df]">Offline capabilities depend on the installed package. Cloud-connected tools require connectivity.</p>
              </div>
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.38 }}
                className="grid gap-3 sm:flex sm:flex-wrap sm:items-stretch"
              >
                <a href="/dashboard?start=project" data-testid="hero-start-project" className="gp-btn-nuclear !min-h-12">
                  Start a project <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <a href="/dashboard" data-testid="hero-open-project" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.6rem] border border-primary/60 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/10">
                  Open an existing project
                </a>
                <a href="/sovereign-wl-composer/launch" data-testid="hero-white-label" className="qs-landing-white-label inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.6rem] border px-5 py-2.5 text-sm font-semibold transition-colors">
                  <Cloud className="h-4 w-4" aria-hidden="true" /> White Label <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </motion.div>
            </div>
          </div>

          <nav aria-label="Landing resources" data-testid="hero-support-links" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border/80 pt-3">
            <a href="/office-governance-demo" data-testid="hero-governance-telemetry" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline">
              Governance Telemetry <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
            <a href="/rtos-telemetry" data-testid="hero-rtos-telemetry" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline">
              RTOS Telemetry <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
            <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" data-testid="hero-contact-us" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline sm:ml-auto">
              Contact us <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </nav>
        </div>
      </section>

      <section className="relative z-[1] overflow-hidden border-b border-teal-300/20 bg-[radial-gradient(ellipse_at_20%_60%,rgba(45,212,191,0.14),transparent_60%),#08151f]" aria-labelledby="meet-jacob-title" data-testid="home-meet-jacob">
        <div className="qs-landing-inner grid items-center gap-8 py-12 md:grid-cols-[minmax(0,220px)_1fr] md:gap-12">
          <div className="mx-auto md:mx-0">
            <JacobCharacter pose="wave" size={200} data-testid="img-home-jacob" />
          </div>
          <div>
            <p className="mb-2 text-xs font-mono uppercase tracking-widest text-teal-300">Desktop companion · Local-first</p>
            <h2 id="meet-jacob-title" className="text-3xl font-bold md:text-4xl">Say hello to Jacob.</h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-foreground/80">
              Your model. Your machine. Your call. Jacob is your local desktop companion, helping you understand the next step while you stay in control. Review his advice and approve supported actions yourself.
            </p>
            <p className="mt-2 max-w-2xl text-sm text-foreground/60">Jacob provides advisory assistance, not compliance determinations or certification. Supported actions require your approval.</p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <a href="/lsoa-desktop-agent/" data-testid="link-home-meet-jacob" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-300 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-teal-200 focus-visible:ring-2 focus-visible:ring-white">
                Meet Jacob <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href="/lsoa-dashboard" data-testid="link-home-jacob-hub" className="text-sm font-semibold text-teal-200 underline underline-offset-4">Desktop Agent Monitor</a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
