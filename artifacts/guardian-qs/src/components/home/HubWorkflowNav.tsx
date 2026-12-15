import { ArrowRight } from "lucide-react";

export function HubWorkflowNav({ onBrowse }: { onBrowse: () => void }) {
  return (
    <header className="gp-hub-action-nav">
      <a className="gp-hub-nav-brand" href={import.meta.env.BASE_URL} aria-label="Guardian Posse Hub — back to start">
        <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="" width={44} height={44} />
        <span>Guardian Posse <small>Hub</small></span>
      </a>
      <nav aria-label="Hub workflow">
        <a href="#start-project">Projects</a>
        <a href="#next-section" onClick={onBrowse}>Tools</a>
        <a href="#hub-infrastructure" onClick={onBrowse}>Hub &amp; Pi setup</a>
        <a href="#meet-jacob-title">Jacob</a>
        <a href="/guardianposse-grid/" data-testid="nav-link-grid">Grid</a>
        <a className="gp-hub-nav-continue" href={`${import.meta.env.BASE_URL}sign-in?next=%2Fkojie`}>
          Open Hub <ArrowRight size={16} aria-hidden="true" />
        </a>
      </nav>
    </header>
  );
}
