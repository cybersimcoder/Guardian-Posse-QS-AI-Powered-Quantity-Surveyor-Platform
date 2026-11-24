/// <reference types="vite/client" />
import { useId } from "react";
import "./company-nav.css";

export const COMPANY_SECTIONS = [
  { label: "About", path: "/about" },
  { label: "Services", path: "/services" },
  { label: "Nucleus", path: "/nucleus" },
  { label: "Regulations", path: "/regulations-library", href: "/kojie-tools/regulations-library" },
  { label: "Trust", path: "/trust" },
] as const;

export function CompanyNav({ base, current, compact = false }: { base: string; current?: string; compact?: boolean }) {
  const prefix = base.replace(/\/$/, "");
  return <nav className={`gp-company-nav${compact ? " gp-company-nav--compact" : ""}`} aria-label="Guardian Posse company">
    {!compact && <a className="gp-company-brand" href={`${prefix}/`} aria-label="Guardian Posse — back to start">
      <img src={`${prefix}/guardian-posse-logo.png`} width="36" height="36" alt="" />
      <span>Guardian Posse <small>Software</small></span>
    </a>}
    <div className="gp-company-links">
      {COMPANY_SECTIONS.map(section => <a key={section.path}
        href={"href" in section ? section.href : `${prefix}${section.path}`}
        data-testid={`link-${section.path.slice(1)}`}
        aria-current={current === section.path ? "page" : undefined}>
        {section.label}
      </a>)}
    </div>
  </nav>;
}

export function CompanyLead({ label, title, description }: { label: string; title: string; description: string }) {
  const heading = useId();
  return <section className="gp-company-lead" aria-labelledby={heading}>
    <div><p className="gp-company-label">{label}</p><h1 id={heading}>{title}</h1><p>{description}</p></div>
    <div className="gp-company-signal" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <i key={i} style={{ animationDelay: `${i * 85}ms` }} />)}</div>
  </section>;
}

export function NucleusOverview({ detailHref, detailLabel = "Open the Nucleus workspace", integrityHref }: { detailHref: string; detailLabel?: string; integrityHref: string }) {
  return <div className="gp-company-page">
    <CompanyLead label="Nucleus · Lossless compression" title="Move less data. Keep every byte."
      description="Nucleus compresses supported data for storage or transfer, then restores it without changing the original. Less data to move or store can mean less waiting and lower infrastructure costs." />
    <div className="gp-company-body">
      <article><h2>Start with a workflow you can measure</h2><p>Compare the original and compressed sizes, measure processing time, and check that the restored file matches the original exactly. Results depend on your files and environment.</p></article>
      <article><h2>Keep a record reviewers can check</h2><p>For the supported codebook evaluation, VeriGate checks signed evidence of which codebook was used and whether restoration matched. This supports a review; it does not certify a system or approve a deployment.</p></article>
      <div className="gp-company-actions"><a href={detailHref}>{detailLabel} →</a><a href={integrityHref}>Read the integrity evaluation →</a></div>
      <p className="gp-company-note">Workspace access may require sign-in. Do not submit controlled unclassified information through the public site.</p>
    </div>
  </div>;
}

export function TrustOverview({ servicesHref, evidenceHref }: { servicesHref: string; evidenceHref: string }) {
  return <div className="gp-company-page">
    <CompanyLead label="Trust · Deployment & review" title="Know what your software can prove."
      description="Make an informed decision about where software runs, who can use it, and what records you can inspect. Confirm those answers for your specific workflow before you rely on it." />
    <div className="gp-company-body">
      <article><h2>Confirm where your data goes</h2><p>On-premises and air-gapped options depend on the installed package. Cloud-connected tools need connectivity. Confirm storage, retention, access and any external services before using sensitive material.</p></article>
      <article><h2>Keep people in charge</h2><p>Check calculations against approved inputs and applicable requirements. When AI assists, treat its output as advisory. An authorized reviewer makes the decision; a signed record alone cannot establish that the decision was correct.</p></article>
      <article><h2>Prepare for the assessment that applies</h2><p>Readiness work can help organize evidence and reduce rework. It is not an independent assessment, CMMC certification, regulatory approval or a FedRAMP authorization.</p></article>
      <article><h2>Verify the release you install</h2><p>Check the exact package and the applicable verification instructions for your target. Source tests and demonstrations are not proof that an installed system has been qualified.</p></article>
      <div className="gp-company-actions"><a href={servicesHref}>Explore readiness services →</a><a href={evidenceHref}>See how evidence helps →</a></div>
    </div>
  </div>;
}

export function EvidenceOverview({ evidenceHref, verificationHref }: { evidenceHref: string; verificationHref: string }) {
  return <div className="gp-company-page">
    <CompanyLead label="Evidence · Review and verification" title="Spend less time reconstructing the work."
      description="Keep the inputs, method, results and review decisions together. When a reviewer asks where a result came from, start with a record you can inspect instead of rebuilding the story from email and spreadsheets." />
    <div className="gp-company-body">
      <article><h2>Collect the records that matter</h2><p>For a radiological survey review, that could include the source measurements, the calculation method, the applicable criteria and the reviewer’s disposition. Evidence Collection helps organize the records for review.</p></article>
      <article><h2>Check integrity separately</h2><p>Where supported, VeriGate checks signed evidence against trusted verification material. It can help identify changed or untrusted records; it cannot confirm that field measurements, calculations or regulatory conclusions were correct.</p></article>
      <div className="gp-company-actions"><a href={evidenceHref}>Open Evidence Collection →</a><a href={verificationHref}>Read the integrity evaluation →</a></div>
      <p className="gp-company-note">Access may require sign-in. Do not upload controlled unclassified information to public tools.</p>
    </div>
  </div>;
}
