import type { MouseEvent } from "react";
import SiteMeta from "@/components/SiteMeta";
import jacobArtwork from "@/assets/jacob-nuclear-landing.png";
import jillArtwork from "@/assets/jill-companion.webp";
import overwatchEmblem from "@/assets/guardian-posse-overwatch.webp";
import { useAgentChoice, type AgentChoice } from "@/lib/agent-choice";
import { gpjacobReleaseCatalogue, hubSourceRepositoryUrl } from "@/lib/hubInstallationCopy";
import "./JacobWelcome.css";

/** The deployment prefix is whatever precedes the supplied guarded sign-in path. */
function deploymentBase(loginHref: string) {
  const at = loginHref.indexOf("/sign-in");
  return at > 0 ? loginHref.slice(0, at) : "";
}

/** Public introduction only. Workspace access still uses the existing gates. */
export default function JacobWelcome({ loginHref }: { loginHref: string }) {
  const { chooseAgent, error } = useAgentChoice();
  const base = deploymentBase(loginHref);
  const enter = (event: MouseEvent<HTMLAnchorElement>, agent: AgentChoice) => {
    // Never silently discard Jill's selection during the full-page login handoff.
    if (!chooseAgent(agent)) event.preventDefault();
  };
  return (
    <main className="gw-welcome">
      <SiteMeta title="Jacob" description="Choose Jacob or Jill. Same tools, your choice of agent and colors." path="/" />
      <div className="gw-inner">
        <header className="gw-brandbar">
          <section aria-label="Guardian Posse Software" className="gw-overwatch">
            <span className="gw-emblem-seal"><img src={overwatchEmblem} alt="Guardian Posse eagle emblem" width={480} height={396} fetchPriority="high" className="gw-emblem" /></span>
            <span className="gw-brand-text">
              <span className="gw-brand-name" data-testid="text-brand-name">Guardian Posse Software</span>
              <span className="gw-overwatch-title" data-testid="text-brand-domain">guardianposse.com</span>
            </span>
          </section>
          <nav aria-label="Primary navigation" className="gw-topnav">
            <a href={loginHref} data-testid="link-login">Log in</a>
            <span aria-hidden="true">·</span>
            <a href={`${base}/lsoa-desktop-agent/`} data-testid="link-desktop-page">Desktop options</a>
            <span aria-hidden="true">·</span>
            <a href={hubSourceRepositoryUrl} target="_blank" rel="noopener noreferrer" data-testid="link-github-source">GitHub source</a>
            <span aria-hidden="true">·</span>
            <a href={`${base}/full-hub-install`} data-testid="link-hub-setup">Hub setup</a>
            <span aria-hidden="true">·</span>
            <a href={`${base}/full-hub-install#pi-installers`} data-testid="link-pi-setup">Pi setup</a>
          </nav>
        </header>
        <div className="gw-center">
        <span className="gw-rule" aria-hidden="true"><span /></span>
        <h1 className="gw-headline">Choose your agent</h1>
        <p className="gw-sub">Same tools. Your choice of agent and colors.</p>

        <section aria-label="Choose your agent" className="gw-agents">
          <section aria-label="Jacob workspace" className="gw-agent gw-jacob">
            <img src={jacobArtwork} alt="Jacob character" className="gw-character" width={288} height={288} fetchPriority="high" />
            <h2 className="gw-agent-name">Jacob</h2>
            <p className="gw-agent-focus">Nuclear CMMC Readiness</p>
            <a href={loginHref} className="gw-login" data-testid="link-choose-jacob" onClick={(event) => enter(event, "jacob")}>Choose Jacob</a>
          </section>
          <section aria-label="Jill workspace" className="gw-agent gw-jill">
            <img src={jillArtwork} alt="Jill character" className="gw-character gw-jill-character" width={1024} height={1024} fetchPriority="high" />
            <h2 className="gw-agent-name">Jill</h2>
            <p className="gw-agent-focus">Networking and Cybersecurity</p>
            <a href={loginHref} className="gw-login gw-login-jill" data-testid="link-choose-jill" onClick={(event) => enter(event, "jill")}>Choose Jill</a>
          </section>
        </section>

        {error && <div className="gw-choice-error" role="alert">
          <p>{error} Try again, or continue without changing your saved appearance.</p>
          <a href={loginHref}>Log in without saving a choice</a>
        </div>}

        <section aria-label="Install GPJacob" className="gw-install" data-testid="section-install-gpjacob">
          <div className="gw-install-group">
            <span className="gw-install-label">Install Jacob Desktop</span>
            <div className="gw-install-platforms">
              {gpjacobReleaseCatalogue.roles["jacob-desktop"].platforms.map((platform) => (
                <a
                  key={platform.id}
                  href={`${base}${platform.setupPath}`}
                  className="gw-install-btn"
                  data-testid={`link-install-desktop-${platform.id}`}
                >
                  <span>{platform.label}</span>
                  <span className="gw-install-meta">{platform.availabilityLabel}</span>
                </a>
              ))}
            </div>
          </div>
          <div className="gw-install-hub">
            <a
              href={`${base}${gpjacobReleaseCatalogue.roles["gpjacob-hub"].platforms[0].setupPath}`}
              className="gw-install-hub-btn"
              data-testid="link-install-gpjacob-hub"
            >
              Install the GPJacob Hub
            </a>
            <span className="gw-install-hub-note">Unified reporting Hub · Apple Silicon macOS first · offline local account setup</span>
          </div>
        </section>

        </div>
        <footer className="gw-footer">
          <span data-testid="text-sdvosb-location">SDVOSB · Russellville, AR</span>
          <span aria-hidden="true">·</span>
          <a href={`${base}/legal`}>Terms &amp; privacy</a>
        </footer>
      </div>
    </main>
  );
}
