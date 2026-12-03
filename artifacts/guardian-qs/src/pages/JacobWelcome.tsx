import type { MouseEvent } from "react";
import SiteMeta from "@/components/SiteMeta";
import jacobArtwork from "@/assets/jacob-nuclear-landing.png";
import jillArtwork from "@/assets/jill-companion.webp";
import overwatchEmblem from "@/assets/guardian-posse-overwatch.webp";
import { useAgentChoice, type AgentChoice } from "@/lib/agent-choice";
import "./JacobWelcome.css";

/** Public introduction only. Workspace access still uses the existing gates. */
export default function JacobWelcome({ loginHref }: { loginHref: string }) {
  const { chooseAgent, error } = useAgentChoice();
  const enter = (event: MouseEvent<HTMLAnchorElement>, agent: AgentChoice) => {
    // Never silently discard Jill's selection during the full-page login handoff.
    if (!chooseAgent(agent)) event.preventDefault();
  };
  return (
    <main
      className="gw-welcome"
    >
      <SiteMeta title="Jacob" description="Choose Jacob or Jill. The same engineering tools, skills and workspace, with your preferred agent and colors." path="/" />
      <div className="gw-inner">
        <section aria-label="Guardian Posse Overwatch" className="gw-overwatch">
          <img
            src={overwatchEmblem}
            alt="Guardian Posse eagle emblem"
            width={480}
            height={396}
            fetchPriority="high"
            className="gw-emblem"
            style={{ mixBlendMode: "screen", filter: "drop-shadow(0 0 24px #00d9ff26)" }}
          />
          <div>
          <h2 className="gw-overwatch-title">
            OVERWATCH
          </h2>
          <p className="gw-overwatch-caption">
            Choose your agent
          </p>
          </div>
        </section>
        <div className="gw-agents">
        <section aria-label="Jacob workspace" className="gw-agent gw-jacob">
          <img
            src={jacobArtwork}
            alt="Jacob character"
            className="gw-character"
            width={288}
            height={288}
            fetchPriority="high"
          />
          <h1 className="gw-agent-name">
            Jacob
          </h1>
          <a
            href={loginHref}
            className="gw-login"
            onClick={(event) => enter(event, "jacob")}
          >
            Choose Jacob
          </a>
        </section>
        <section aria-label="Jill workspace" className="gw-agent gw-jill">
          <img
            src={jillArtwork}
            alt="Jill character"
            className="gw-character gw-jill-character"
            width={1024}
            height={1024}
            fetchPriority="high"
          />
          <h2 className="gw-agent-name">Jill</h2>
          <a href={loginHref} className="gw-login gw-login-jill" onClick={(event) => enter(event, "jill")}>Choose Jill</a>
        </section>
        </div>
        <p className="gw-shared-skills">Jacob specializes in CMMC readiness. Jill specializes in networking and security. Both share the full toolset.</p>
        {error && <div className="gw-choice-error" role="alert">
          <p>{error} Try again, or continue without changing your saved appearance.</p>
          <a href={loginHref}>Log in without saving a choice</a>
        </div>}
      </div>
    </main>
  );
}
