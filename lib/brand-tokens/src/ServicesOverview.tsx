import "./services-overview.css";
import { AdvisoryServices } from "./AdvisoryServices";
export { AdvisoryServices } from "./AdvisoryServices";

export interface ServicesOverviewProps {
  contactHref: string;
  softwareHref?: string;
}

const groups = [
  {
    id: "cmmc",
    kind: "CMMC readiness",
    title: "Get ready for CMMC with a clear plan",
    lede: "Practical help understanding where you stand, what to fix, and how to prepare for assessment.",
    items: [
      ["CMMC consulting (CCP)", "Gap reviews, practice-by-practice walkthroughs, and remediation planning your team can actually follow."],
      ["CCA advisory", "Review how the assessment objectives apply to your environment and what records could support them."],
      ["Pre-assessment review", "A structured dry run against the requirements so open items surface before a formal assessment does."],
      ["Ongoing readiness support", "Follow-through on policies, evidence organization, and plan-of-action items as your scope changes."],
    ],
  },
  {
    id: "nist",
    kind: "Frameworks",
    title: "NIST 800-series and FedRAMP preparation",
    lede: "Translate control families into documentation, evidence, and day-to-day practice.",
    items: [
      ["NIST 800-series support", "Help interpreting and implementing SP 800-171, 800-53, and related guidance for your systems."],
      ["FedRAMP preparation", "Readiness work: boundary definition, documentation, and control mapping. We prepare; authorization decisions rest with the government."],
    ],
  },
  {
    id: "cloud",
    kind: "Infrastructure & testing",
    title: "Cloud planning and authorized security testing",
    lede: "Engineering-minded work, always under a written, confirmed scope.",
    items: [
      ["Managed cloud planning (MSP)", "Plan hosting, access and operating responsibilities against your requirements. Planning only; do not submit CUI."],
      ["Penetration testing", "Authorized, multidisciplinary testing across network, application, and cloud surfaces, performed only within written rules of engagement."],
    ],
  },
  {
    id: "software",
    kind: "Software",
    title: "Compliance software and custom tools",
    lede: "The software side of the house, built for the people doing the work.",
    items: [
      ["Compliance software", "Tools that help organize controls, evidence, and review history in one place."],
      ["Custom apps and calculators", "Purpose-built applications and engineering calculators for operators and technical teams."],
    ],
  },
] as const;

export function ServicesOverview({ contactHref, softwareHref }: ServicesOverviewProps) {
  return (
    <div className="gps" data-testid="services-overview">
      <section className="gps-hero">
        <div className="gps-wrap gps-hero-grid">
          <div>
            <p className="gps-kicker">Services</p>
            <h1>Compliance readiness, <span>engineered</span> for regulated operators.</h1>
            <p className="gps-lede">
              Guardian Posse Software supports nuclear waste-management operators, DOE contractors, and
              engineering teams with readiness consulting, security work, and practical software.
            </p>
            <div className="gps-actions">
              <a className="gps-btn primary" href={contactHref} data-testid="link-services-contact">Start a conversation</a>
              {softwareHref && (
                <a className="gps-btn" href={softwareHref} data-testid="link-services-software">See our software</a>
              )}
            </div>
          </div>
          <div className="gps-scope" aria-hidden="true">
            <svg viewBox="0 0 240 240">
              <circle cx="120" cy="120" r="100" className="ring" />
              <circle cx="120" cy="120" r="70" className="ring" />
              <circle cx="120" cy="120" r="40" className="ring" />
              <line x1="20" y1="120" x2="220" y2="120" className="ring" />
              <line x1="120" y1="20" x2="120" y2="220" className="ring" />
              <g className="sweep"><path d="M120 120 L120 20 A100 100 0 0 1 190.7 49.3 Z" /></g>
              <circle cx="168" cy="78" r="3.5" className="node n1" />
              <circle cx="82" cy="152" r="3.5" className="node n2" />
              <circle cx="150" cy="170" r="3.5" className="node n3" />
            </svg>
          </div>
        </div>
      </section>

      <AdvisoryServices contactHref={contactHref} />

      {groups.map((g, gi) => (
        <section key={g.id} className="gps-group" data-testid={`section-services-${g.id}`}>
          <div className="gps-wrap gps-group-grid">
            <header>
              <p className="gps-kicker">{String(gi + 1).padStart(2, "0")} / {g.kind}</p>
              <h2>{g.title}</h2>
              <p>{g.lede}</p>
            </header>
            <ul className="gps-items">
              {g.items.map(([name, body]) => (
                <li key={name}>
                  <h3>{name}</h3>
                  <p>{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}

      <section className="gps-close">
        <div className="gps-wrap">
          <h2>Scope first. Then the work.</h2>
          <p>
            Every engagement starts by confirming scope, required qualifications, and authorization in writing.
            We describe what we will do, not outcomes we cannot promise.
            Readiness assistance is not a formal assessment or certification; formal assessments and
            security testing require separately qualified personnel and explicit customer authority.
          </p>
          <a className="gps-btn primary" href={contactHref} data-testid="link-services-contact-close">Talk about your scope</a>
        </div>
      </section>
    </div>
  );
}

export default ServicesOverview;
