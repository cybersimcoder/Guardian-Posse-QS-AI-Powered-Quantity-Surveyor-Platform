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
              <svg className="gw-card-silhouette gw-card-silhouette-jacob" viewBox="0 0 280 260" fill="none" aria-hidden="true" data-testid="jacob-reactor-silhouette">
                <path d="M24 260 C40 178 46 118 38 56 L118 56 C110 118 116 178 132 260 Z" fill="url(#gw-tower)" />
                <path d="M138 260 C150 192 154 138 148 92 L212 92 C206 138 210 192 222 260 Z" fill="url(#gw-tower)" opacity="0.76" />
                <ellipse cx="78" cy="56" rx="40" ry="6" fill="#ffcf3f" opacity="0.28" />
                <ellipse cx="180" cy="92" rx="32" ry="5" fill="#66efff" opacity="0.22" />
                <defs>
                  <linearGradient id="gw-tower" x1="0" y1="56" x2="0" y2="260" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1f5c52" stopOpacity="0.72" />
                    <stop offset="100%" stopColor="#061614" stopOpacity="0.08" />
                  </linearGradient>
                </defs>
              </svg>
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
              <svg className="gw-card-silhouette gw-card-silhouette-jill" viewBox="0 0 240 280" fill="none" aria-hidden="true" data-testid="jill-rack-silhouette">
                <rect x="28" y="28" width="76" height="240" rx="6" fill="url(#gw-rack)" stroke="#66efff" strokeOpacity="0.22" />
                <rect x="116" y="14" width="90" height="256" rx="6" fill="url(#gw-rack)" stroke="#c77dff" strokeOpacity="0.28" />
                {[54, 80, 106, 132, 158, 184, 210].map((y) => (
                  <g key={y}>
                    <rect x="42" y={y} width="48" height="8" rx="2" fill="#0d2a2f" />
                    <circle cx="50" cy={y + 4} r="2.2" fill="#66efff" opacity="0.78" />
                    <circle cx="60" cy={y + 4} r="2.2" fill="#ffcf3f" opacity="0.52" />
                    <rect x="132" y={y - 10} width="58" height="9" rx="2" fill="#18122b" />
                    <circle cx="141" cy={y - 5.5} r="2.2" fill="#d975ff" opacity="0.82" />
                    <circle cx="152" cy={y - 5.5} r="2.2" fill="#66efff" opacity="0.62" />
                  </g>
                ))}
                <defs>
                  <linearGradient id="gw-rack" x1="0" y1="14" x2="0" y2="270" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1b2b48" stopOpacity="0.72" />
                    <stop offset="100%" stopColor="#100b21" stopOpacity="0.08" />
                  </linearGradient>
                </defs>
              </svg>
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

            <section aria-label="GP cloud workspace" className="gw-agent gw-gp">
              <svg className="gw-card-silhouette gw-card-silhouette-gp" viewBox="0 0 260 260" fill="none" aria-hidden="true" data-testid="gp-cloud-silhouette">
                <path d="M52 152h152a36 36 0 0 0 4-71.8A54 54 0 0 0 104 68a42 42 0 0 0-52 84Z" fill="url(#gw-cloud)" stroke="#5ceeff" strokeOpacity="0.28" strokeWidth="1.5" />
                <path d="M28 196h42l14-24 18 46 18-38 16 26 18-34 16 24h62" stroke="#5ceeff" strokeOpacity="0.48" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="84" cy="172" r="3" fill="#5ceeff" opacity="0.85" />
                <circle cx="136" cy="206" r="3" fill="#ffcf3f" opacity="0.8" />
                <circle cx="170" cy="196" r="3" fill="#5ceeff" opacity="0.85" />
                <defs>
                  <linearGradient id="gw-cloud" x1="130" y1="32" x2="130" y2="160" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1b5d78" stopOpacity="0.72" />
                    <stop offset="100%" stopColor="#051c26" stopOpacity="0.1" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="gw-pedestal gw-pedestal-gp">
                <div className="gw-character gw-gp-emblem" role="img" aria-label="GP online cloud agent emblem">
                  <svg viewBox="0 0 160 160" fill="none" className="gw-gp-emblem-svg" aria-hidden="true">
                    <circle cx="80" cy="80" r="64" fill="url(#gw-gp-orb)" stroke="#5ceeff" strokeOpacity="0.65" strokeWidth="2" />
                    <circle cx="80" cy="80" r="52" stroke="#5ceeff" strokeOpacity="0.25" strokeDasharray="5 5" strokeWidth="1.4" />
                    <path d="M46 92h64a18 18 0 0 0 2-35.8A27 27 0 0 0 60 50a21 21 0 0 0-14 42Z" fill="#062230" stroke="#7ef3ff" strokeWidth="2.4" strokeLinejoin="round" />
                    <path d="M56 108h14l7-12 9 20 9-16 8 8h13" stroke="#5ceeff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    <text x="80" y="81" textAnchor="middle" fill="#e9fdff" fontFamily="monospace" fontSize="22" fontWeight="700" letterSpacing="2">GP</text>
                    <defs>
                      <radialGradient id="gw-gp-orb" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(80 56) rotate(90) scale(96)">
                        <stop offset="0%" stopColor="#145873" />
                        <stop offset="68%" stopColor="#072534" />
                        <stop offset="100%" stopColor="#04131c" />
                      </radialGradient>
                    </defs>
                  </svg>
                </div>
                <span className="gw-ring gw-ring-gp" aria-hidden="true" />
              </div>
              <div className="gw-badge gw-badge-gp">
                <svg className="gw-badge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6.5 18h10.5a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 8.5 4.2 4.2 0 0 0 6.5 18Z" />
                  <path d="M9 14h2l1.2-2.5L13.5 16l1.2-2h1.3" />
                </svg>
                <div className="gw-badge-copy">
                  <h2 className="gw-agent-name">GP</h2>
                  <p className="gw-agent-focus">Cloud · Compression, GP_RTOS &amp; PCM</p>
                </div>
              </div>
              <a href={loginHref} className="gw-login gw-login-gp" data-testid="link-choose-gp" onClick={(event) => enter(event, "gp")}>Choose GP</a>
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
