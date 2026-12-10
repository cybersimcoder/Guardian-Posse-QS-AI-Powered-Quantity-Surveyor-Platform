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
    title: "CMMC Readiness",
    items: [
      "CMMC consulting (CCP)",
      "CCA advisory",
      "Pre-assessment review",
      "Ongoing readiness support",
    ],
  },
  {
    id: "nist",
    kind: "Frameworks",
    title: "NIST & FedRAMP Preparation",
    items: [
      "NIST 800-series support",
      "FedRAMP preparation",
    ],
  },
  {
    id: "cloud",
    kind: "Infrastructure & testing",
    title: "Cloud & Security Testing",
    items: [
      "Managed cloud planning (MSP)",
      "Authorized penetration testing",
    ],
  },
  {
    id: "software",
    kind: "Software",
    title: "Software & Custom Tools",
    items: [
      "Compliance software",
      "Custom apps and calculators",
    ],
  },
] as const;

export function ServicesOverview({ contactHref, softwareHref }: ServicesOverviewProps) {
  return (
    <div className="gps gps-catalogue" data-testid="services-overview">
      <section className="gps-hero">
        <div className="gps-wrap gps-hero-grid">
          <div>
            <p className="gps-kicker">Services</p>
            <h1>Professional <span>Services</span></h1>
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

      <AdvisoryServices contactHref={contactHref} compact />

      {groups.map((g, gi) => (
        <section key={g.id} className="gps-group" data-testid={`section-services-${g.id}`}>
          <div className="gps-wrap gps-group-grid">
            <header>
              <p className="gps-kicker">{String(gi + 1).padStart(2, "0")} / {g.kind}</p>
              <h2>{g.title}</h2>
            </header>
            <ul className="gps-items">
              {g.items.map(name => (
                <li key={name}>
                  <h3>{name}</h3>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}

      <section className="gps-close">
        <div className="gps-wrap">
          <h2>Service Inquiries</h2>
          <a className="gps-btn primary" href={contactHref} data-testid="link-services-contact-close">Talk about your scope</a>
        </div>
      </section>
    </div>
  );
}

export default ServicesOverview;
