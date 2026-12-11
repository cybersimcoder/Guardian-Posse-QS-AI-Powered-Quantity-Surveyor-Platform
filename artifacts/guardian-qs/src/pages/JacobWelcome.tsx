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

function PlatformIcon({ id }: { id: string }) {
  if (id === "windows") {
    return (
      <svg className="gw-plat-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M3 5.5 11.2 4.3v7.2H3V5.5Zm9.3-1.4L21 2.8v8.7h-8.7V4.1ZM3 12.6h8.2v7.2L3 18.6v-6Zm9.3 0H21v8.6l-8.7-1.3v-7.3Z" />
      </svg>
    );
  }
  if (id === "macos") {
    return (
      <svg className="gw-plat-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16.6 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.6 0-1.6-.8-2.7-.7-1.4 0-2.6.8-3.3 2-1.4 2.5-.4 6.2 1 8.2.7 1 1.5 2.1 2.5 2 1 0 1.4-.6 2.6-.6 1.2 0 1.6.6 2.6.6 1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3 0 0-2-.8-2-3.2ZM14.5 6.4c.6-.7 1-1.7.9-2.7-.8 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6.9.1 1.9-.5 2.5-1.2Z" />
      </svg>
    );
  }
  return (
    <svg className="gw-plat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="14" rx="2.5" />
      <path d="m7.5 9.5 2.5 2-2.5 2M12.5 13.5h4M8 21h8" />
    </svg>
  );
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

      {/* Atmospheric dual-domain stage silhouettes (decorative only) */}
      <div className="gw-stage-bg" aria-hidden="true">
        <svg className="gw-silhouette gw-silhouette-left" viewBox="0 0 360 320" fill="none">
          <path d="M52 320 C68 230 74 160 66 96 L146 96 C138 160 144 230 160 320 Z" fill="url(#gw-tower)" />
          <path d="M168 320 C180 248 184 190 178 136 L242 136 C236 190 240 248 252 320 Z" fill="url(#gw-tower)" opacity="0.72" />
          <ellipse cx="106" cy="96" rx="40" ry="6" fill="#ffcf3f" opacity="0.22" />
          <ellipse cx="210" cy="136" rx="32" ry="5" fill="#66efff" opacity="0.18" />
          <defs>
            <linearGradient id="gw-tower" x1="0" y1="96" x2="0" y2="320" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1b4942" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#04110f" stopOpacity="0.05" />
            </linearGradient>
          </defs>
        </svg>
        <svg className="gw-silhouette gw-silhouette-right" viewBox="0 0 360 320" fill="none">
          <rect x="130" y="34" width="76" height="270" rx="6" fill="url(#gw-rack)" stroke="#66efff" strokeOpacity="0.18" />
          <rect x="220" y="18" width="90" height="290" rx="6" fill="url(#gw-rack)" stroke="#c77dff" strokeOpacity="0.22" />
          {[64, 92, 120, 148, 176, 204, 232].map((y) => (
            <g key={y}>
              <rect x="144" y={y} width="48" height="8" rx="2" fill="#0d2a2f" />
              <circle cx="152" cy={y + 4} r="2.2" fill="#66efff" opacity="0.7" />
              <circle cx="162" cy={y + 4} r="2.2" fill="#ffcf3f" opacity="0.45" />
              <rect x="236" y={y - 10} width="58" height="9" rx="2" fill="#18122b" />
              <circle cx="245" cy={y - 5.5} r="2.2" fill="#d975ff" opacity="0.75" />
              <circle cx="256" cy={y - 5.5} r="2.2" fill="#66efff" opacity="0.55" />
            </g>
          ))}
          <defs>
            <linearGradient id="gw-rack" x1="0" y1="18" x2="0" y2="308" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#12273a" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#04110f" stopOpacity="0.05" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div className="gw-inner">
        <header className="gw-brandbar">
          <section aria-label="Guardian Posse Software" className="gw-overwatch">
            <span className="gw-emblem-seal">
              <img src={overwatchEmblem} alt="Guardian Posse eagle emblem" width={480} height={396} fetchPriority="high" className="gw-emblem" />
            </span>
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
          <p className="gw-eyebrow">Guardian Posse Agents</p>
          <h1 className="gw-headline">Choose your agent</h1>
          <p className="gw-tagline">Secure · Sovereign · Ready for Your Environment</p>
          <p className="gw-sub">Same tools. Your choice of agent and colors.</p>

          <section aria-label="Choose your agent" className="gw-agents">
            <section aria-label="Jacob workspace" className="gw-agent gw-jacob">
              <div className="gw-pedestal gw-pedestal-jacob">
                <img src={jacobArtwork} alt="Jacob character" className="gw-character" width={288} height={288} fetchPriority="high" />
                <span className="gw-ring gw-ring-jacob" aria-hidden="true" />
              </div>
              <div className="gw-badge gw-badge-jacob">
                <svg className="gw-badge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                  <ellipse cx="12" cy="12" rx="9" ry="3.8" />
                  <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)" />
                  <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)" />
                </svg>
                <div className="gw-badge-copy">
                  <h2 className="gw-agent-name">Jacob</h2>
                  <p className="gw-agent-focus">Nuclear CMMC Readiness</p>
                </div>
              </div>
              <a href={loginHref} className="gw-login" data-testid="link-choose-jacob" onClick={(event) => enter(event, "jacob")}>Choose Jacob</a>
            </section>

            <section aria-label="Jill workspace" className="gw-agent gw-jill">
              <div className="gw-pedestal gw-pedestal-jill">
                <img src={jillArtwork} alt="Jill character" className="gw-character gw-jill-character" width={1024} height={1024} fetchPriority="high" />
                <span className="gw-ring gw-ring-jill" aria-hidden="true" />
              </div>
              <div className="gw-badge gw-badge-jill">
                <svg className="gw-badge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3 5 6v6c0 4.6 3 8.4 7 9.5 4-1.1 7-4.9 7-9.5V6l-7-3Z" />
                  <rect x="9.5" y="11" width="5" height="4" rx="1" />
                  <path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11" />
                </svg>
                <div className="gw-badge-copy">
                  <h2 className="gw-agent-name">Jill</h2>
                  <p className="gw-agent-focus">Networking and Cybersecurity</p>
                </div>
              </div>
              <a href={loginHref} className="gw-login gw-login-jill" data-testid="link-choose-jill" onClick={(event) => enter(event, "jill")}>Choose Jill</a>
            </section>
          </section>

          {error && (
            <div className="gw-choice-error" role="alert">
              <p>{error} Try again, or continue without changing your saved appearance.</p>
              <a href={loginHref}>Log in without saving a choice</a>
            </div>
          )}

          <section aria-label="Install GPJacob" className="gw-install" data-testid="section-install-gpjacob">
            <div className="gw-install-group">
              <span className="gw-install-label">Install Jacob Desktop</span>
              <div className="gw-install-platforms">
                {gpjacobReleaseCatalogue.roles["jacob-desktop"].platforms.map((platform) => (
                  <a
                    key={platform.id}
                    href={`${base}${platform.setupPath}`}
                    className={`gw-install-btn gw-install-btn-${platform.id}`}
                    data-testid={`link-install-desktop-${platform.id}`}
                  >
                    <span className="gw-install-btn-top">
                      <PlatformIcon id={platform.id} />
                      <span>{platform.label}</span>
                    </span>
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
              <span className="gw-install-hub-note">v1.1.0 Apple-notarized macOS DMG &amp; GPG-signed Linux bundle · offline local account setup</span>
            </div>
          </section>

          <ul className="gw-pillars" aria-label="Platform highlights">
            <li>CMMC Readiness</li>
            <li>All-in-One Tools</li>
            <li>Local or Air-Gapped</li>
            <li>Cross-Platform</li>
            <li>Secure by Design</li>
          </ul>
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
