import { useLocation } from "wouter";
import { ArrowRight } from "lucide-react";
import { HubToolLink } from "@workspace/brand-tokens/hub-navigation";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { SERVICES, TEAM, DESTINATIONS, type Destination } from "@/components/about/aboutData";
import "@/components/about/about.css";

export default function About() {
  const [, nav] = useLocation();
  return (
    <>
      <SiteMeta
        title="About | Guardian Posse Software"
        description="Guardian Posse builds software for nuclear waste-management operators, DOE contractors and engineers, connecting project inputs, technical tools, human review and traceable evidence. Compliance readiness advisory, custom applications and offline options."
        keywords="Guardian Posse, Brown Federal Services, nuclear waste management software, DOE contractor software, engineering calculators, CMMC readiness, NIST 800-171"
        path="/about"
      />
      <AboutPage activeProduct="kojie" navInternal={(p) => nav(p)} platformUrl={PLATFORM_URL} />
    </>
  );
}

type Product = "kojie" | "autospec" | "guardian-qs" | "otcomply";

function DestLink({ d, navInternal }: { d: Destination; navInternal?: (p: string) => void }) {
  const inner = (
    <>
      <strong>{d.label} <ArrowRight size={15} aria-hidden="true" /></strong>
      <span className="gpa-why">{d.why}</span>
      {d.note && <em>{d.note}</em>}
    </>
  );
  const tid = `link-about-${d.path.replace(/[^a-z]+/g, "-")}`;
  if (d.kind === "kojie" && navInternal) {
    return <button type="button" className="gpa-link" data-testid={tid} onClick={() => navInternal(d.path)}>{inner}</button>;
  }
  if (d.kind === "qs") {
    return <HubToolLink href={d.path} className="gpa-link" data-testid={tid}>{inner}</HubToolLink>;
  }
  const href = d.kind === "kojie" ? `${import.meta.env.BASE_URL.replace(/\/$/, "")}${d.path}` : d.path;
  return <a href={href} className="gpa-link" data-testid={tid}>{inner}</a>;
}

export function AboutPage({
  activeProduct: _activeProduct,
  navInternal,
  platformUrl,
}: {
  activeProduct: Product;
  navInternal?: (path: string) => void;
  platformUrl?: string;
}) {
  const base = import.meta.env.BASE_URL;
  return (
    <div className="gpa">
      <section className="gpa-dark" style={{ padding: 0 }}>
        <div className="gpa-wrap">
          <div className="gpa-lockup gpa-reveal">
            <img src={`${base}guardian-posse-logo.png`} alt="Guardian Posse" data-testid="img-logo-gp" />
            <span className="gpa-x" aria-hidden="true">with</span>
            <img src={`${base}brown-federal-services-logo-gold.png`} alt="Brown Federal Services" data-testid="img-logo-bfs" />
            <small>Guardian Posse Software<br />with Brown Federal Services</small>
          </div>
          <div className="gpa-hero">
            <div>
              <p className="gpa-eyebrow gpa-reveal">About Guardian Posse Software</p>
              <h1 className="gpa-reveal d2">Less repeat work. <em>Better records for review.</em></h1>
              <p className="gpa-lede gpa-reveal d3">
                Guardian Posse builds software for nuclear waste-management operators, DOE contractors and engineers.
                Use purpose-built calculators instead of rebuilding spreadsheets, compress supported data before moving it,
                and keep the records a reviewer needs. Your team stays in charge of decisions.
              </p>
            </div>
            <ol className="gpa-chain gpa-reveal d3" aria-label="How the work connects">
              {[
                ["Inputs", "Start with a defined project and approved source data."],
                ["Tools", "Calculators and references that show their method."],
                ["Review", "People check and sign off. Software does not decide for them."],
                ["Evidence", "A record a reviewer can follow from start to finish."],
              ].map(([t, d], i) => (
                <li key={t}><b>{i + 1}</b><div><strong>{t}</strong><span>{d}</span></div></li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="gpa-light" aria-labelledby="gpa-services">
        <div className="gpa-wrap">
          <div className="gpa-sec-head">
            <p className="gpa-eyebrow">What we do</p>
            <h2 id="gpa-services">Services, described plainly.</h2>
            <p>Each line below says what is included and where the edge of the work sits. Advisory and preparation services help you get ready; the formal decision always belongs to the assessor, authorizing official or regulator.</p>
          </div>
          <div className="gpa-services">
            {SERVICES.map((s) => (
              <article className="gpa-svc" key={s.code} data-testid={`card-service-${s.code}`}>
                <div className="gpa-svc-code">{s.code}</div>
                <div><h3>{s.title}</h3><p>{s.summary}</p></div>
                <div>
                  <ul>{s.includes.map((x) => <li key={x}>{x}</li>)}</ul>
                  <p className="gpa-boundary">{s.boundary}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="gpa-note">
            Scope, service availability and credentialed personnel are confirmed before engagement.
            Readiness and preparation are separate from an independent formal assessment.
            No CMMC certification or Authority to Operate outcome is guaranteed.
            {" "}<a href={`${base}services`}>Explore the full services overview.</a>
          </p>
        </div>
      </section>

      <section className="gpa-dark" aria-labelledby="gpa-team">
        <div className="gpa-wrap">
          <div className="gpa-sec-head">
            <p className="gpa-eyebrow">Who you will work with</p>
            <h2 id="gpa-team">Four managing partners.</h2>
            <p style={{ color: "var(--gpa-soft)" }}>Each profile notes its basis: a resume on record, or information the partner reported directly.</p>
          </div>
          <div className="gpa-team">
            {TEAM.map((p) => (
              <article className="gpa-person" key={p.id} data-testid={`card-team-${p.id}`}>
                <div className="gpa-mono" aria-hidden="true">{p.initials}</div>
                <div>
                  <h3>{p.name}</h3>
                  <p className="gpa-role">{p.title}</p>
                  <p className="gpa-focus">{p.focus}</p>
                  <p className="gpa-bio">{p.bio}</p>
                  <span className="gpa-basis">Profile basis: {p.basis}</span>
                </div>
              </article>
            ))}
          </div>
          <div style={{ marginTop: 28 }}>
            <a className="gpa-btn" href="/guardianposse-grid/team" data-testid="link-full-team">See the full team <ArrowRight size={15} /></a>
          </div>
        </div>
      </section>

      <section className="gpa-light" aria-labelledby="gpa-nav">
        <div className="gpa-wrap">
          <div className="gpa-sec-head">
            <p className="gpa-eyebrow">Find your way</p>
            <h2 id="gpa-nav">Where to go, and why.</h2>
            <p>These are links between tools. Following one does not move your data automatically, install anything or grant access; each destination applies its own sign-in and permissions.</p>
          </div>
          <div className="gpa-dest-groups">
            {DESTINATIONS.map((g) => (
              <div key={g.group}>
                <h3>{g.group}</h3>
                <p>{g.intro}</p>
                {g.items.map((d) => <DestLink key={d.path + d.label} d={d} navInternal={navInternal} />)}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="gpa-dark" aria-labelledby="gpa-deploy">
        <div className="gpa-wrap">
          <div className="gpa-sec-head">
            <p className="gpa-eyebrow">Where it runs</p>
            <h2 id="gpa-deploy">Choose the environment for the work.</h2>
          </div>
          <div className="gpa-deploy">
            <div><h3>On-Premises</h3><p>Install on infrastructure you control, inside your own boundary.</p></div>
            <div><h3>Air-Gapped Options Available</h3><p>Offline operation where the installed package supports it. Capability is confirmed per package.</p></div>
            <div><h3>Cloud tools</h3><p>Some tools are hosted and require network connectivity to use.</p></div>
          </div>
        </div>
      </section>

      <section className="gpa-dark gpa-close" style={{ borderTop: "1px solid var(--gpa-line)" }}>
        <div className="gpa-wrap">
          <blockquote>The Bridge between <span>Ideas</span> and <span>Outcomes.</span></blockquote>
          <div className="gpa-btns">
            <a className="gpa-btn solid" href="/guardianposse-grid/contact" data-testid="link-contact">Talk to us about scope <ArrowRight size={15} /></a>
            {platformUrl && <a className="gpa-btn" href={platformUrl} data-testid="link-platform">Guardian Posse platform</a>}
          </div>
        </div>
        <div className="gpa-wrap">
          <div className="gpa-foot" style={{ marginTop: 72 }}>
            <span>Guardian Posse, LLC · Russellville, AR</span>
            <span>The Bridge between Ideas and Outcomes.</span>
          </div>
        </div>
      </section>
    </div>
  );
}
