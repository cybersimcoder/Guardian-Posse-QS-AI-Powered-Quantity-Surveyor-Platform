import { useState } from "react";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, ChevronDown, FolderOpen, ShieldCheck } from "lucide-react";
import "./_group.css";
import "./_HubBold.css";

const brandLogo = "/__mockup/images/guardian-posse-logo.png";
const bfsLogo = "/__mockup/images/brown-federal-services-logo-gold.png";
const jacobWave = "/__mockup/images/jacob-wave.webp";

export function HubBold() {
  const [detail, setDetail] = useState<"projects" | "cmmc" | null>(null);
  const [notice, setNotice] = useState("");
  const previewAction = (name: string) => setNotice(`${name}: disconnected design preview only. No account, project, or Guardian Posse service is connected.`);

  return (
    <main className="jp-direction jp-hub jp-hub-bold">
      <header className="jp-hub-header">
        <div className="hub-shell jp-hub-header-inner">
          <a className="jp-hub-brand" href="#hub-home" aria-label="Guardian Posse preview home">
            <img src={brandLogo} alt="" width="54" height="54" />
            <span><strong>Guardian Posse</strong><span>Project &amp; evidence workspace</span></span>
          </a>
          <nav className="jp-hub-nav" aria-label="Main navigation">
            <button type="button" aria-current="page" onClick={() => setDetail(null)}>Overview</button>
            <button type="button" onClick={() => setDetail("projects")}>Projects</button>
            <button type="button" onClick={() => setDetail("cmmc")}>CMMC support</button>
            <button type="button" className="hub-start" onClick={() => previewAction("Start a project")}><span className="hub-start-long">Start a project</span><span className="hub-start-short">Start project</span><ArrowRight size={18} aria-hidden="true" /></button>
          </nav>
        </div>
      </header>

      <section className="hub-shell jp-hub-hero" id="hub-home" aria-labelledby="hub-bold-title">
        <div className="jp-hub-copy">
          <p className="jp-bold-revision">Bigger &amp; bolder revision · disconnected design preview</p>
          <p className="jp-hub-kicker"><span /> Nuclear operators · DOE contractors · engineering teams</p>
          <h1 className="jp-display" id="hub-bold-title">Keep the work.<br /><em>Make the evidence clear.</em></h1>
          <p className="jp-hub-hero-desc">A project-first workspace for technical inputs, analysis, human review, and traceable evidence—built for the care and complexity of nuclear work.</p>
          <div className="jp-hub-hero-meta"><span><b>Project-first</b> organization</span><span aria-hidden="true">·</span><span><b>Human-reviewed</b> decisions</span></div>
          <div className="jp-hub-actions">
            <button className="jp-button jp-button-primary" type="button" onClick={() => previewAction("Start a project")}>Start a project <ArrowRight size={19} aria-hidden="true" /></button>
            <button className="jp-button jp-button-quiet" type="button" onClick={() => { setDetail("projects"); previewAction("Open an existing project"); }}>Open an existing project <FolderOpen size={18} aria-hidden="true" /></button>
          </div>
          <p className="jp-hub-preview-note" role="status">{notice || (detail === "cmmc" ? "CMMC preview: written responsibilities and human-led preparation only. Assessment and certification remain independent." : detail === "projects" ? "Project preview only. No live project data is loaded." : "Actions explain this preview only. No live project is created or opened.")}</p>
        </div>
        <figure className="jp-hub-figure">
          <div className="jp-hub-figure-kicker">Meet your desktop companion</div>
          <img src={jacobWave} alt="Jacob, the Guardian Posse desktop companion, welcoming project teams." width="294" height="544" loading="eager" fetchPriority="high" />
          <figcaption className="jp-hub-figure-caption"><b>Jacob</b>Clear explanations. You review and approve supported actions.</figcaption>
        </figure>
      </section>

      <section className="jp-hub-trust" aria-label="Service relationship">
        <div className="hub-shell jp-hub-trust-inner">
          <div className="jp-hub-trust-copy"><span className="jp-preview-label">Disconnected design preview</span><p><strong>Built around your project record.</strong> Keep context and evidence together as work develops.</p></div>
          <div className="jp-hub-bfs"><span>With</span><img src={bfsLogo} alt="Brown Federal Services" width="520" height="443" /></div>
          <div className="jp-hub-trust-copy"><strong>Brown Federal Services</strong><p>Platform and service attribution. Human operators retain review and decision authority.</p></div>
        </div>
      </section>

      <section className="jp-hub-cmmc" aria-labelledby="cmmc-bold-title">
        <div><p className="jp-eyebrow">CMMC · external service provider</p><h2 className="jp-display" id="cmmc-bold-title">Preparation is human-led. Responsibilities are written down.</h2><p>Guardian Posse can help organize evidence and support assessment preparation. Scope and responsibilities are agreed in writing; people review the work. Independent assessment and certification remain independent.</p></div>
        <aside className="jp-hub-cmmc-aside"><strong><ShieldCheck size={19} aria-hidden="true" /> Human-led readiness support</strong><p>Jacob offers evidence-review assistance—not a compliance determination, independent assessment, or certification.</p><button className="jp-button jp-button-quiet" type="button" aria-expanded={detail === "cmmc"} onClick={() => setDetail(detail === "cmmc" ? null : "cmmc")}>How responsibilities work <ChevronDown size={17} aria-hidden="true" /></button></aside>
      </section>

      <section className="hub-shell jp-hub-next" aria-labelledby="workspace-heading-bold">
        <div className="jp-hub-next-head"><div><p className="jp-eyebrow">Your next useful step</p><h2 id="workspace-heading-bold">Begin with the project.</h2></div><p>Evidence and review belong in context—not in a disconnected checklist.</p></div>
        <article className="jp-hub-project"><div><h3><FolderOpen size={21} aria-hidden="true" /> Create or continue a project</h3><p>Set the work in context first. Gather approved inputs, record analysis, and make review visible to the people responsible.</p></div><div className="jp-hub-project-action"><small>This preview does not create or open a live project.</small><button className="jp-button jp-button-primary" type="button" onClick={() => previewAction("Project workspace")}>View project entry <ArrowRight size={17} aria-hidden="true" /></button></div></article>
      </section>
      <section className="jp-hub-panel jp-hub-bold-panel" aria-live="polite">
        <p><BriefcaseBusiness size={18} aria-hidden="true" /><strong>{detail === "cmmc" ? "Responsibility stays human." : detail === "projects" ? "Project workspace preview." : "Preview boundary."}</strong> {detail === "cmmc" ? "Guardian Posse supports evidence organization and preparation; your organization and independent assessors retain their respective responsibilities." : detail === "projects" ? "A connected Hub can organize work by project, with evidence and review attached to the work. No project data is present here." : notice || "No account, project, Hub, or device is connected."}</p>
        {(detail || notice) && <button type="button" onClick={() => { setDetail(null); setNotice(""); }}>Dismiss</button>}
      </section>
      <footer className="jp-hub-bold-footer"><span>Guardian Posse</span><span>With Brown Federal Services</span><a href="#hub-home">Back to top <ArrowUpRight size={15} aria-hidden="true" /></a></footer>
    </main>
  );
}

export default HubBold;
