import { ArrowRight } from "lucide-react";
import { resolveHubUrl } from "@/lib/hubUrl";
import { PRODUCTS, QUICK, SERVICES, TEAM } from "@/components/about/aboutData";
import { CompanyMilestoneDetails } from "@/components/home/CompanyMilestones";
import "@/components/about/about.css";

type Product = "kojie" | "autospec" | "guardian-qs";

const ROOT = new Set(["/dashboard", "/nucleus", "/verigate-sovereign-bridge"]);
const hub = (p: string) => resolveHubUrl(p);

export function AboutPage({
  activeProduct: _activeProduct,
  navInternal: _navInternal,
  platformUrl: _platformUrl,
}: {
  activeProduct: Product;
  navInternal?: (path: string) => void;
  platformUrl?: string;
}) {
  const base = import.meta.env.BASE_URL;
  const [featured, ...rest] = PRODUCTS;

  return (
    <div className="gpq">
      <header className="gpq-hero gpq-dark">
        <div className="gpq-wrap">
          <div className="gpq-brand gpq-rise">
            <img src={`${base}guardian-posse-logo.png`} alt="Guardian Posse" width={500} height={500} />
            <span className="gpq-name">Guardian Posse Software</span>
            <span className="gpq-and">working with</span>
            <img src={`${base}brown-federal-services-logo-gold.png`} alt="Brown Federal Services" width={520} height={443} />
          </div>
          <p className="gpq-kicker gpq-rise">About us</p>
          <h1 className="gpq-rise d2">Less repeat work. <span>Better records for review.</span></h1>
          <p className="gpq-lede gpq-rise d2">
            We build software for nuclear waste-management operators, DOE contractors and engineers. Our tools help
            teams avoid rebuilding calculations, reduce the data they move with lossless compression, and keep evidence
            ready for review. People remain responsible for technical and compliance decisions.
          </p>
          <nav className="gpq-quick gpq-rise d3" aria-label="Get started">
            {QUICK.map((q) => (
              <a key={q.path} className="gpq-btn" href={q.hub ? hub(q.path) : q.path} data-testid={`link-quick-${q.label.toLowerCase().replace(/\s+/g, "-")}`}>
                {q.label} <ArrowRight size={16} aria-hidden="true" />
              </a>
            ))}
          </nav>
        </div>
      </header>

      <CompanyMilestoneDetails />

      <section className="gpq-light" aria-labelledby="gpq-eco">
        <div className="gpq-wrap">
          <div className="gpq-head">
            <p className="gpq-kicker">One family of tools</p>
            <h2 id="gpq-eco">Explore our connected tools.</h2>
            <p>Start with your project, then choose the tools you need. These links take you to each workspace; some require sign-in. Project data moves through supported workflows, not simply by opening a link.</p>
          </div>
          <div className="gpq-eco">
            {[featured, ...rest].map((p, i) => (
              <article key={p.id} className={`gpq-card${i === 0 ? " feature" : ""}`} data-testid={`card-product-${p.id}`}>
                <span className="gpq-kind">{p.kind}</span>
                <h3>{p.name}</h3>
                <p>{p.description}</p>
                {p.note && <small>{p.note}</small>}
                <a href={ROOT.has(p.path) ? p.path : hub(p.path)} data-testid={`link-product-${p.id}`}>
                  {p.action} <ArrowRight size={16} aria-hidden="true" />
                </a>
              </article>
            ))}
          </div>
          <div className="gpq-also" aria-label="More in Guardian QS">
            <a href="/evidence-packages">Evidence packages</a>
            <a href="/products">All products</a>
            <a href="/services">Services</a>
            <a href="/downloads">Downloads</a>
          </div>
        </div>
      </section>

      <section className="gpq-dark" aria-labelledby="gpq-svc">
        <div className="gpq-wrap">
          <div className="gpq-head">
            <p className="gpq-kicker">How we can help</p>
            <h2 id="gpq-svc">Services</h2>
            <p style={{ color: "var(--q-text)" }}>Alongside our software, we offer hands-on help with security, compliance and custom builds.</p>
          </div>
          <div className="gpq-services">
            {SERVICES.map((s) => (
              <div className="gpq-svc" key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
          <p className="gpq-plain">
            Our consulting helps you prepare; the final decision always rests with your assessor or authorizing official. We confirm any credential-specific work before we start.{" "}
            <a href="/services">See service details</a>
          </p>
        </div>
      </section>

      <section className="gpq-light" aria-labelledby="gpq-team">
        <div className="gpq-wrap">
          <div className="gpq-head">
            <p className="gpq-kicker">The people behind it</p>
            <h2 id="gpq-team">Meet the managing partners</h2>
            <p>Each profile notes whether it comes from a resume or was shared by the partner directly.</p>
          </div>
          <div className="gpq-team">
            {TEAM.map((t) => (
              <article className="gpq-person" key={t.id} data-testid={`card-team-${t.id}`}>
                <div className="gpq-init" aria-hidden="true">{t.initials}</div>
                <div>
                  <h3>{t.name}</h3>
                  <p className="gpq-role">{t.title} · {t.focus}</p>
                  <p>{t.bio}</p>
                  <small>Profile basis: {t.basis}</small>
                </div>
              </article>
            ))}
          </div>
          <div className="gpq-also">
            <a href={hub("/guardianposse-grid/team")} data-testid="link-full-team">Meet the full team</a>
          </div>
        </div>
      </section>

      <section className="gpq-dark gpq-close">
        <div className="gpq-wrap">
          <h2>Have an idea? <span>Let's build the outcome.</span></h2>
          <p>Tell us what you are working on. We will help you find the right tool, or build the one that is missing.</p>
          <div className="gpq-quick">
            <a className="gpq-btn" href={hub("/guardianposse-grid/contact")} data-testid="link-contact">Contact Guardian Posse <ArrowRight size={16} aria-hidden="true" /></a>
            <a className="gpq-btn" href={hub("/guardianposse-grid/")} data-testid="link-grid">Visit the Grid</a>
          </div>
          <div className="gpq-foot">
            <span>Guardian Posse, LLC · Russellville, Arkansas</span>
            <span>The Bridge between Ideas and Outcomes.</span>
          </div>
        </div>
      </section>
    </div>
  );
}
