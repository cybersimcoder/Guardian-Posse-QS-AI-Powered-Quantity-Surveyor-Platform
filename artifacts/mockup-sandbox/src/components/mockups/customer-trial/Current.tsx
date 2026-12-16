import "./_group.css";
import "./_current.css";

// Source extraction of JacobWelcome before the customer-trial revision.
// Auth, metadata and preference persistence are deliberately inert in this preview.
const jacobArtwork = "/__mockup/images/customer-trial-jacob.png";
const jillArtwork = "/__mockup/images/customer-trial-jill.webp";
const overwatchEmblem = "/__mockup/images/customer-trial-overwatch.webp";

export default function Current() {
  const loginHref = "#preview-only";
  return (
    <main className="gw-welcome" onClick={event => {
      if ((event.target as HTMLElement).closest("a")) event.preventDefault();
    }}>
      <div className="gw-inner">
        <section aria-label="Guardian Posse Overwatch" className="gw-overwatch">
          <img src={overwatchEmblem} alt="Guardian Posse eagle emblem" width={480} height={396}
            fetchPriority="high" className="gw-emblem"
            style={{ mixBlendMode: "screen", filter: "drop-shadow(0 0 24px #00d9ff26)" }} />
          <div>
            <h2 className="gw-overwatch-title">OVERWATCH</h2>
            <p className="gw-overwatch-caption">Choose your agent</p>
          </div>
        </section>
        <div className="gw-agents">
          <section aria-label="Jacob workspace" className="gw-agent gw-jacob">
            <img src={jacobArtwork} alt="Jacob character" className="gw-character" width={288} height={288} fetchPriority="high" />
            <h1 className="gw-agent-name">Jacob</h1>
            <a href={loginHref} className="gw-login">Choose Jacob</a>
          </section>
          <section aria-label="Jill workspace" className="gw-agent gw-jill">
            <img src={jillArtwork} alt="Jill character" className="gw-character gw-jill-character" width={1024} height={1024} fetchPriority="high" />
            <h2 className="gw-agent-name">Jill</h2>
            <a href={loginHref} className="gw-login gw-login-jill">Choose Jill</a>
          </section>
        </div>
        <p className="gw-shared-skills">Jacob specializes in CMMC readiness. Jill specializes in networking and security. Both share the full toolset.</p>
      </div>
    </main>
  );
}
