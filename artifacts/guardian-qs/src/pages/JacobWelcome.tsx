import type { MouseEvent } from "react";
import SiteMeta from "@/components/SiteMeta";
import jacobArtwork from "@/assets/jacob-nuclear-landing.png";
import jillArtwork from "@/assets/jill-companion.webp";
import overwatchEmblem from "@/assets/guardian-posse-overwatch.webp";
import { useAgentChoice, type AgentChoice } from "@/lib/agent-choice";
import "./JacobWelcome.css";

const CONTACT = "kojie@guardianposse.com";

/** The deployment prefix is whatever precedes the supplied guarded sign-in path. */
function deploymentBase(loginHref: string) {
  const at = loginHref.indexOf("/sign-in");
  return at > 0 ? loginHref.slice(0, at) : "";
}

const benefits = [
  { title: "Plain-language starting point", body: "Bring a project or cybersecurity question and work it into a checklist or next step you can review." },
  { title: "Traceable by design", body: "Organize work so a reviewer can follow what was asked and approved, with receipts recorded where supported." },
  { title: "Humans keep authority", body: "Jacob and Jill advise. People approve. A model answer is never a certification or a control decision." },
];

/** Public introduction only. Workspace access still uses the existing gates. */
export default function JacobWelcome({ loginHref }: { loginHref: string }) {
  const { chooseAgent, error } = useAgentChoice();
  const base = deploymentBase(loginHref);
  const desktopHref = `${base}/lsoa-desktop-agent/`;
  const manualHref = `${base}/full-hub-install`;
  const enter = (event: MouseEvent<HTMLAnchorElement>, agent: AgentChoice) => {
    // Never silently discard Jill's selection during the full-page login handoff.
    if (!chooseAgent(agent)) event.preventDefault();
  };
  return (
    <main className="gw-welcome">
      <SiteMeta title="Jacob" description="Turn complex project and cybersecurity questions into clear, traceable work with Jacob or Jill. Humans keep authority." path="/" />
      <div className="gw-inner">
        <header className="gw-hero gw-rise">
          <section aria-label="Guardian Posse Overwatch" className="gw-overwatch">
            <img src={overwatchEmblem} alt="Guardian Posse eagle emblem" width={480} height={396} fetchPriority="high" className="gw-emblem" />
            <div>
              <h2 className="gw-overwatch-title">OVERWATCH</h2>
              <p className="gw-overwatch-caption">Jacob by Guardian Posse</p>
            </div>
          </section>
          <h1 className="gw-headline">Turn complex work into clear, traceable workflows</h1>
          <p className="gw-lede">
            Jacob helps technical teams turn complex project and cybersecurity questions into clear, reviewable work.
            Jacob and Jill are approachable companions with the same tools. Your people stay in charge.
          </p>
          <nav aria-label="Get started" className="gw-actions">
            <a href={loginHref} className="gw-btn gw-btn-primary" data-testid="link-try-browser">Try in browser</a>
            <a href={loginHref} className="gw-btn gw-btn-ghost" data-testid="link-login">Log in</a>
            <a href="#desktop" className="gw-btn gw-btn-ghost" data-testid="link-desktop-options">Desktop options</a>
          </nav>
          <p className="gw-note">Browser evaluation uses an approved account. To request access, email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
        </header>

        <ul className="gw-benefits gw-rise" aria-label="What Jacob helps with">
          {benefits.map((b, i) => (
            <li key={b.title}><span className="gw-index" aria-hidden="true">0{i + 1}</span><h3>{b.title}</h3><p>{b.body}</p></li>
          ))}
        </ul>

        <section aria-labelledby="gw-choose" className="gw-choose gw-rise">
          <h2 id="gw-choose" className="gw-section-title">Choose your companion</h2>
          <p className="gw-section-sub">Same tools, same workspace. Your account permissions stay unchanged. Pick your agent and colors; you can change later.</p>
          <div className="gw-agents">
            <section aria-label="Jacob workspace" className="gw-agent gw-jacob">
              <img src={jacobArtwork} alt="Jacob character" className="gw-character" width={288} height={288} fetchPriority="high" />
              <h2 className="gw-agent-name">Jacob</h2>
              <p className="gw-agent-focus">Leads with CMMC readiness preparation</p>
              <a href={loginHref} className="gw-login" onClick={(event) => enter(event, "jacob")}>Choose Jacob</a>
            </section>
            <section aria-label="Jill workspace" className="gw-agent gw-jill">
              <img src={jillArtwork} alt="Jill character" className="gw-character gw-jill-character" width={1024} height={1024} fetchPriority="high" />
              <h2 className="gw-agent-name">Jill</h2>
              <p className="gw-agent-focus">Leads with networking and security</p>
              <a href={loginHref} className="gw-login gw-login-jill" onClick={(event) => enter(event, "jill")}>Choose Jill</a>
            </section>
          </div>
          <p className="gw-shared-skills">Jacob specializes in CMMC readiness. Jill specializes in networking and security. Both share the full toolset.</p>
          {error && <div className="gw-choice-error" role="alert">
            <p>{error} Try again, or continue without changing your saved appearance.</p>
            <a href={loginHref}>Log in without saving a choice</a>
          </div>}
        </section>

        <section id="desktop" aria-labelledby="gw-desktop" className="gw-desktop gw-rise">
          <h2 id="gw-desktop" className="gw-section-title">Desktop options</h2>
          <p className="gw-section-sub">Three distinct paths. Release status is stated plainly.</p>
          <ol className="gw-paths">
            <li>
              <p className="gw-status gw-status-go">Available with an approved account</p>
              <h3>Browser evaluation</h3>
              <p>The fastest way to evaluate Jacob. Sign in through the existing login; nothing is installed on your machine.</p>
              <a href={loginHref} className="gw-inline">Log in to evaluate</a>
            </li>
            <li>
              <p className="gw-status gw-status-pending">Candidate · not yet released</p>
              <h3>Assisted Mac preview</h3>
              <p>Apple Silicon is the lead desktop candidate, pending exact-build runtime checks, Developer ID notarization and clean-machine acceptance. A preview is arranged with our team, not self-installed.</p>
              <a href={`mailto:${CONTACT}?subject=${encodeURIComponent("Jacob Mac preview request")}`} className="gw-inline">Request an assisted preview</a>
            </li>
            <li>
              <p className="gw-status gw-status-info">Prerequisites only</p>
              <h3>Preparation scripts</h3>
              <p>Optional bootstrap scripts prepare model and configuration prerequisites. They do not install or start the Jacob app. Windows signing work is in progress and is not qualified.</p>
              <a href={desktopHref} className="gw-inline" data-testid="link-desktop-page">Review desktop status and scripts</a>
            </li>
          </ol>
          <p className="gw-note">Installing a full Hub? Follow the <a href={manualHref}>operator manual</a>.</p>
        </section>

        <footer className="gw-footer">Guardian Posse · <a href={`${base}/legal`}>Terms &amp; privacy</a> · <a href={`mailto:${CONTACT}`}>Contact {CONTACT}</a></footer>
      </div>
    </main>
  );
}
