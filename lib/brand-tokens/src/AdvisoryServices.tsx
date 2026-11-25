const advisoryScopes = [
  {
    title: "IT risk assessment and risk register",
    scope: "Facilitated, document-based review of an agreed business process or IT boundary; no active system testing.",
    inputs: "Business objectives, asset and data-flow inventories, existing risks, policies, and interviews with customer risk owners.",
    deliverables: "Risk register with agreed scoring criteria, evidence references, uncertainties, treatment recommendations, proposed owners, and an executive readout.",
    exclusions: "No risk acceptance on the customer's behalf, technical assurance opinion, or implementation.",
  },
  {
    title: "Security-program and control-design review",
    scope: "Review governance responsibilities, security-program priorities, and the documented design of selected controls.",
    inputs: "Program charter, policies, control descriptions, prior findings, business priorities, and access to accountable managers.",
    deliverables: "Documented design gaps, responsibility map, prioritized improvement roadmap, and a management review session.",
    exclusions: "No certification audit, operating-effectiveness attestation, managed CISO appointment, or control deployment.",
  },
  {
    title: "Third-party risk review",
    scope: "Review customer-authorized supplier documentation against agreed risk criteria.",
    inputs: "Approved supplier list, service criticality, data-access boundaries, contracts, questionnaires, and available supplier evidence.",
    deliverables: "Supplier risk summaries, evidence gaps, follow-up questions, and recommended treatment priorities for customer decisions.",
    exclusions: "No supplier-system access or testing, legal contract opinion, procurement approval, or guarantee of supplier security.",
  },
  {
    title: "Governance and incident-readiness workshop",
    scope: "Facilitate a planning workshop or discussion-based tabletop for an agreed scenario.",
    inputs: "Current incident plan, escalation contacts, decision roles, business dependencies, and authorized participants.",
    deliverables: "Workshop agenda, decision and escalation map, tabletop observations, and an owner-assigned improvement action list.",
    exclusions: "No live incident response, forensic investigation, emergency coverage, or regulatory reporting on the customer's behalf.",
  },
] as const;

export function AdvisoryServices({ contactHref, compact = false }: { contactHref: string; compact?: boolean }) {
  if (compact) return (
    <section id="risk-governance-advisory" className="gps-group gps-advisory" aria-labelledby="advisory-heading">
      <div className="gps-wrap gps-group-grid">
        <header>
          <p className="gps-kicker">Proposed services · Availability on request</p>
          <h2 id="advisory-heading">Security management and IT risk advisory</h2>
        </header>
        <ul className="gps-items">
          {advisoryScopes.map(item => <li key={item.title}><h3>{item.title}</h3></li>)}
        </ul>
      </div>
    </section>
  );
  return (
    <section id="risk-governance-advisory" className="gps-group gps-advisory" aria-labelledby="advisory-heading">
      <div className="gps-wrap">
        <p className="gps-kicker">Human advisory · Proposed scopes · Capacity unconfirmed</p>
        <h2 id="advisory-heading">Security management and IT risk advisory</h2>
        <p>
          Discuss a separately quoted human engagement—not a software feature or an automated assessment.
          These scopes are proposed for inquiry only; delivery capacity and dates have not been confirmed.
        </p>
        <p>
          Proposed delivery lead: Travis A. Taylor, subject to his acceptance and availability.
          Both public team rosters record his CISM (Certified Information Security Manager) and
          CRISC (Certified in Risk and Information Systems Control), issued by ISACA, on a résumé-backed basis.
          Current issuer status has not been independently verified here. These are individual credentials,
          not certifications held by Guardian Posse or its AI agents.
        </p>
        <p>
          ISACA describes CISM in terms of information-security management, governance, risk, and incident
          response, and CRISC in terms of IT risk management and information systems control.
          See the issuer’s <a href="https://www.isaca.org/credentialing/cism">CISM description</a> and{" "}
          <a href="https://www.isaca.org/credentialing/crisc">CRISC description</a>; these links describe
          the credentials, not verification of an individual holder.
        </p>
        <ul className="gps-items" style={{ marginTop: 24 }}>
          {advisoryScopes.map(item => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p><strong>Scope:</strong> {item.scope}</p>
              <p><strong>Customer inputs:</strong> {item.inputs}</p>
              <p><strong>Deliverables:</strong> {item.deliverables}</p>
              <p><strong>Exclusions:</strong> {item.exclusions}</p>
            </li>
          ))}
        </ul>
        <h3>Before an engagement can be booked</h3>
        <p>
          Guardian Posse must confirm the named human lead’s acceptance, current qualifications,
          available delivery hours, conflicts, and schedule. A mutually approved written statement of work
          must set the boundary, customer authorization, permitted inputs and handling, deliverables,
          acceptance criteria, fees, and review responsibilities. Do not send CUI, credentials, or sensitive
          records through the inquiry form; arrange an approved exchange first.
        </p>
        <p>
          The human lead reviews and owns the advisory deliverables; the customer retains risk acceptance,
          implementation, and regulatory decisions. Software may support documentation but does not replace
          professional judgment. CISM and CRISC do not grant C3PAO or CMMC assessor authority,
          FedRAMP authorization, penetration-test permission, or any compliance guarantee.
          Existing BFS delivery, recruiting, partner, and customer-specific agreements are unchanged.
        </p>
        <a className="gps-btn primary" href={contactHref} data-testid="link-advisory-inquiry">
          Ask about advisory scope and availability
        </a>
        <p>Select Cybersecurity on the contact form and describe the advisory scope and desired timing in your message. An inquiry is not a booking or a commitment to deliver; a quote follows only after review.</p>
      </div>
    </section>
  );
}
