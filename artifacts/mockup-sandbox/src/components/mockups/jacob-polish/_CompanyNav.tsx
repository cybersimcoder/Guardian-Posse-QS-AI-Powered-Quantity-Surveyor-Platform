import "./_company-nav.css";

const COMPANY_SECTIONS = [
  { label: "About", path: "/about" },
  { label: "Services", path: "/services" },
  { label: "Regulations", path: "/regulations-library", href: "/kojie-tools/regulations-library" },
  { label: "Trust", path: "/trust" },
] as const;

export function CompanyNav({ base, hubLoginHref }: { base: string; hubLoginHref?: string }) {
  const prefix = base.replace(/\/$/, "");
  return (
    <nav className="gp-company-nav" aria-label="Guardian Posse company">
      <a className="gp-company-brand" href={`${prefix}/`} aria-label="Guardian Posse — back to start">
        <img src={`${prefix}/images/guardian-posse-logo.png`} width="36" height="36" alt="" />
        <span>Guardian Posse <small>Software</small></span>
      </a>
      <div className="gp-company-links">
        {COMPANY_SECTIONS.map((section) => (
          <a
            key={section.path}
            href={"href" in section ? section.href : `${prefix}${section.path}`}
            data-testid={`link-${section.path.slice(1)}`}
          >
            {section.label}
          </a>
        ))}
        <details className="gp-company-products">
          <summary data-testid="menu-products">Products</summary>
          <div><a href={`${prefix}/white-label`} data-testid="link-white-label">White Label</a></div>
        </details>
        {hubLoginHref && <a href={hubLoginHref} className="gp-company-login" data-testid="link-hub-login">Log in to Hub</a>}
      </div>
    </nav>
  );
}
