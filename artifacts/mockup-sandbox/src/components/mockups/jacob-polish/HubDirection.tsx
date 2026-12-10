import { useState } from "react";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, ChevronDown, FolderOpen, ShieldCheck } from "lucide-react";
import "./_group.css";
import "./_HubDirection.css";

const brandLogo = "/__mockup/images/guardian-posse-logo.png";
const bfsLogo = "/__mockup/images/brown-federal-services-logo-gold.png";
const jacobWave = "/__mockup/images/jacob-wave.webp";

export function HubDirection() {
  const [detail, setDetail] = useState<"projects" | "cmmc" | null>(null);
  const [notice, setNotice] = useState("");

  const previewAction = (name: string) => setNotice(`${name} is shown as a design preview. This sandbox is not connected to Guardian Posse services.`);

  return (
    <main className="jp-direction jp-hub">
      <header className="jp-hub-header">
        <div className="hub-shell jp-hub-header-inner">
          <a className="jp-hub-brand" href="#hub-home" aria-label="Guardian Posse home">
            <img src={brandLogo} alt="" />
            <span><strong>Guardian Posse</strong><span>Project &amp; evidence workspace</span></span>
          </a>
          <nav className="jp-hub-nav" aria-label="Main navigation">
            <button type="button" aria-current="page" onClick={() => setDetail(null)}>Overview</button>
            <button type="button" onClick={() => setDetail("projects")}>Projects</button>
            <button type="button" onClick={() => setDetail("cmmc")}>CMMC support</button>
            <button type="button" className="hub-start" aria-label="Start a project" onClick={() => previewAction("Project workspace")}><span className="hub-start-long">Start a project</span><span className="hub-start-short">Start project</span><ArrowRight size={17} aria-hidden="true" /></button>
          </nav>
        </div>
      </header>
      <section className="hub-shell jp-hub-hero" id="hub-home" aria-labelledby="hub-title">
        <div className="jp-hub-copy">
          <p className="jp-hub-kicker"><span /> For nuclear operators · DOE contractors · engineering teams</p>
          <h1 className="jp-display" id="hub-title">Keep the work.<br /><em>Make the evidence clear.</em></h1>
          <p className="jp-hub-hero-desc">Bring project inputs, technical analysis, human review, and traceable evidence into one workspace—built for the care and complexity of nuclear and engineering work.</p>
          <div className="jp-hub-hero-meta">
            <span><b>Project-first</b> organization</span><span aria-hidden="true">·</span><span><b>Human-reviewed</b> decisions</span>
          </div>
          <div className="jp-hub-actions">
            <button className="jp-button jp-button-primary" type="button" onClick={() => previewAction("Start a project")}>Start a project <ArrowRight size={18} /></button>
            <button className="jp-button jp-button-quiet" type="button" onClick={() => setDetail(detail === "projects" ? null : "projects")}>Explore the workspace <ArrowUpRight size={17} /></button>
          </div>
        </div>
        <figure className="jp-hub-figure">
          <img src={jacobWave} alt="Jacob, the Guardian Posse desktop companion, welcoming project teams." />
          <figcaption className="jp-hub-figure-caption"><b>Jacob · your desktop companion</b>Clear explanations and supported actions for you to review and approve.</figcaption>
        </figure>
      </section>
      <section className="jp-hub-trust" aria-label="Service relationship">
        <div className="hub-shell jp-hub-trust-inner">
          <div className="jp-hub-trust-copy">
            <span className="jp-preview-label">Design preview · no live services connected</span>
            <p><strong>Built around your project record.</strong> Keep the context and evidence together as work develops.</p>
          </div>
          <div className="jp-hub-bfs"><span>With</span><img src={bfsLogo} alt="Brown Federal Services" /></div>
          <div className="jp-hub-trust-copy"><strong>Brown Federal Services</strong><p>Platform and service attribution. Human operators retain review and decision authority.</p></div>
        </div>
      </section>
      <section className="jp-hub-cmmc" aria-labelledby="cmmc-title">
        <div>
          <p className="jp-eyebrow">CMMC · external service provider</p>
          <h2 className="jp-display" id="cmmc-title">Readiness support with responsibilities made explicit.</h2>
          <p>Guardian Posse can help organize evidence and support assessment preparation. Scope and responsibilities are agreed in writing; findings are reviewed by people, and assessment and certification remain independent.</p>
        </div>
        <aside className="jp-hub-cmmc-aside">
          <strong><ShieldCheck size={17} style={{ verticalAlign: "text-bottom", marginRight: 8 }} />Human-led readiness</strong>
          <p>Jacob offers evidence-review assistance—not a compliance determination, assessment, or certification.</p>
          <button className="jp-button jp-button-quiet" type="button" onClick={() => setDetail(detail === "cmmc" ? null : "cmmc")}>How responsibilities work <ChevronDown size={17} /></button>
        </aside>
      </section>
      <section className="hub-shell jp-hub-next" aria-labelledby="workspace-heading">
        <div className="jp-hub-next-head">
          <div><p className="jp-eyebrow">Your next useful step</p><h2 id="workspace-heading">Begin with the project.</h2></div>
          <p>Projects are the organizing unit. Evidence and review belong in context—not in a disconnected checklist.</p>
        </div>
        <article className="jp-hub-project">
          <div><h3><FolderOpen size={20} style={{ verticalAlign: "text-bottom", marginRight: 8, color: "var(--jp-teal)" }} />Create or continue a project</h3><p>Set the work in context first. Then gather approved inputs, record analysis, and make review visible to the people responsible.</p></div>
          <div className="jp-hub-project-action"><small>This preview does not create or open a live project.</small><button className="jp-button jp-button-primary" type="button" onClick={() => previewAction("Project workspace")}>View project entry <ArrowRight size={17} /></button></div>
        </article>
      </section>
      <section className="jp-hub-panel" aria-live="polite">
        <p><BriefcaseBusiness size={17} style={{ verticalAlign: "text-bottom", marginRight: 8 }} /><strong>{detail === "cmmc" ? "Responsibility stays human." : detail === "projects" ? "Project workspace preview." : "Local preview only."}</strong> {detail === "cmmc" ? "Guardian Posse supports evidence organization and preparation; your organization and independent assessors retain their respective responsibilities." : detail === "projects" ? "A connected Hub can organize work by project, with evidence and review attached to the work. No project data is present in this design preview." : notice || "No account, project, Hub, or device is connected in this design preview."}</p>
        {(detail || notice) && <button type="button" onClick={() => { setDetail(null); setNotice(""); }}>Dismiss</button>}
      </section>
    </main>
  );
}

export default HubDirection;
