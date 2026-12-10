import { ArrowUpRight, Award, BookOpen, Tv } from "lucide-react";
import { useEffect, useRef } from "react";

export const CCP_EXAM_LABEL = "CMMC CCP exam passed";
const EPISODE = "https://discoveriestoday.com/10-24-26/";
const CCP_REQUIREMENTS = "https://cyberab.org/CMMC-Ecosystem/Ecosystem-Roles/Assessing-and-Certification";

export function CompanyMilestoneStrip() {
  return (
    <section aria-label="Guardian Posse milestones" className="relative z-[1] border-y border-emerald-400/20 bg-[#0c1918] text-slate-100">
      <div className="qs-landing-inner flex flex-wrap items-center gap-x-7 gap-y-1 py-3">
        <a href={EPISODE} data-testid="link-discoveries-today" className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-sm hover:underline underline-offset-4">
          <Tv size={17} className="text-emerald-300" aria-hidden="true" />
          <strong>As Seen on TV</strong>
          <span className="text-slate-300">Discoveries Today · Bloomberg Television</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <a href={`${import.meta.env.BASE_URL}about#company-milestones`} data-testid="link-company-milestones" className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-sm hover:underline underline-offset-4">
          <Award size={17} className="text-emerald-300" aria-hidden="true" />
          <strong>{CCP_EXAM_LABEL}</strong>
          <span className="text-slate-300">Kojie Collins</span>
          <span className="sr-only">and Jacob’s CMMC roadmap</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

export function CompanyMilestoneDetails() {
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === "#company-milestones") {
      sectionRef.current?.scrollIntoView?.();
    }
  }, []);

  return (
    <section ref={sectionRef} id="company-milestones" className="gpq-light scroll-mt-24" aria-labelledby="milestones-title">
      <div className="gpq-wrap">
        <div className="gpq-head">
          <p className="gpq-kicker">Company milestones</p>
          <h2 id="milestones-title">In the news and what’s next</h2>
        </div>
        <div className="gpq-eco">
          <article className="gpq-card" data-testid="card-tv-feature">
            <span className="gpq-kind"><Tv size={15} className="mr-1.5 inline" aria-hidden="true" /> As Seen on TV</span>
            <h3>Discoveries Today with Daymond John</h3>
            <p>Guardian Posse shared its approach to AI governance software for critical infrastructure and regulated environments. The show’s October 24, 2026 Bloomberg Television episode covered how teams can verify AI identities, permissions, and actions before they affect sensitive systems.</p>
            <a href={EPISODE} data-testid="link-episode-announcement">Read the producer’s episode announcement <ArrowUpRight size={15} aria-hidden="true" /></a>
          </article>
          <article className="gpq-card" data-testid="card-ccp-exam">
            <span className="gpq-kind"><Award size={15} className="mr-1.5 inline" aria-hidden="true" /> Professional milestone</span>
            <h3>{CCP_EXAM_LABEL}</h3>
            <p>Founder James (Kojie) Collins passed the CMMC Certified Professional (CCP) exam. Passing the exam is an individual milestone; it is not CMMC certification for Guardian Posse, its software, or the organizations it serves.</p>
            <a href={CCP_REQUIREMENTS} data-testid="link-ccp-requirements">See The Cyber AB’s credential requirements <ArrowUpRight size={15} aria-hidden="true" /></a>
          </article>
          <article className="gpq-card" data-testid="card-jacob-cmmc-roadmap">
            <span className="gpq-kind"><BookOpen size={15} className="mr-1.5 inline" aria-hidden="true" /> Proposed · Roadmap</span>
            <h3>Jacob for CMMC readiness</h3>
            <p>The roadmap calls for grounding Jacob in authoritative CMMC and NIST guidance, evaluating it against realistic readiness scenarios, and having qualified people review its answers before it is offered to clients.</p>
            <small>This is planned work, not completed training. Jacob will support scoping and evidence preparation, not act as an assessor or issue certification decisions. The roadmap may need revision as operational data arrives.</small>
          </article>
        </div>
      </div>
    </section>
  );
}
