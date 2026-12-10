import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Boxes, BriefcaseBusiness, Calculator,
  ChevronRight, CircleHelp, ClipboardCheck, Cloud, Database, FileSearch,
  FolderOpen, FolderPlus, HardDrive, LockKeyhole, Map, MessageCircle, Network,
  RadioTower, Search, ShieldCheck, Sparkles, Users, Workflow,
} from "lucide-react";
import "./../jacob-polish/_group.css";
import "./_focused.css";
import { CmmcEspPanel } from "../jacob-polish/_CmmcEspPanel";
import { JacobCharacter } from "../jacob-polish/_JacobCharacter";
import { PcmCellGrid } from "../jacob-polish/_PcmCellGrid";
import { Trefoil } from "../jacob-polish/_Trefoil";

type ToolItem = {
  title: string;
  category: string;
  description: string;
  route: string;
  icon: typeof Boxes;
  tone: string;
};

const tools: ToolItem[] = [
  { title: "Survey-to-evidence demo", category: "Nuclear workflow", description: "See how survey inputs can be organized into a reviewable evidence trail. Demo content only; no site data is connected.", route: "/radiological-survey-demo", icon: FileSearch, tone: "gold" },
  { title: "MARSSIM workspace", category: "Survey planning", description: "Explore survey planning and analysis tools associated with MARSSIM workflows. Project-specific requirements and decisions remain with qualified people.", route: "/kojie-tools/marssim-software", icon: Map, tone: "teal" },
  { title: "Nuclear calculators", category: "Technical analysis", description: "Open the calculator library for screening and engineering calculations. Confirm inputs, units, assumptions and applicability before use.", route: "/calc/*", icon: Calculator, tone: "orange" },
  { title: "Talent Scout", category: "People & capability", description: "Discover Kojie Talent Scout for engineering and project team workflows.", route: "/talent-scout/", icon: Users, tone: "coral" },
  { title: "Guardian Posse CRM", category: "Business development", description: "Keep relationship context and opportunity work in the dedicated GP CRM surface.", route: "/guardian-crm/", icon: BriefcaseBusiness, tone: "teal" },
  { title: "CMMC scope discussion", category: "Security support", description: "Discuss scope and evidence needs. Readiness support is not a certification or assessment outcome.", route: "https://calendly.com/guardianposse/30min", icon: ShieldCheck, tone: "gold" },
  { title: "White Label workspace", category: "Deployment option", description: "Explore the White Label document room and deployment options. CUI handling and deployment suitability must be confirmed for the specific configuration.", route: "/sovereign-wl-composer/launch", icon: Cloud, tone: "blue" },
  { title: "Add a Pi", category: "Edge setup", description: "Review the Pi fleet enrollment path. This preview does not pair devices or change configuration.", route: "/guardianposse-grid/pi-fleet", icon: RadioTower, tone: "coral" },
  { title: "Edge Control Center", category: "Hub operations", description: "Open the existing Edge Control Center for Hub operations. This preview does not load devices, grant authority or issue commands.", route: "/sovereign-hub", icon: Network, tone: "blue" },
];

const stages = [
  { number: "01", title: "Create or select a project", text: "Set the work boundary first. The project is the context for inputs, tools, review and evidence.", icon: FolderPlus, color: "amber" },
  { number: "02", title: "Add approved inputs", text: "Choose the files, measurements or sources you are allowed to share. Nothing is accessed automatically.", icon: Database, color: "mint" },
  { number: "03", title: "Use connected tools", text: "Open relevant analysis in context. Each tool should state what it reads and what it returns.", icon: Workflow, color: "sky" },
  { number: "04", title: "Review, then retain evidence", text: "People inspect findings and decide what to accept. AI suggestions do not approve or execute work.", icon: ClipboardCheck, color: "rose" },
];

export function Focused() {
  const reduceMotion = useReducedMotion();
  const [selectedTool, setSelectedTool] = useState<ToolItem | null>(null);
  const [projectMode, setProjectMode] = useState<"start" | "open" | null>(null);
  const [showCmmc, setShowCmmc] = useState(false);
  useEffect(() => {
    if (selectedTool) document.getElementById("tool-shelf")?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });
  }, [selectedTool, reduceMotion]);

  const keepLocal = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("a")) event.preventDefault();
  };
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });

  return (
    <main className="gp-hub-focused qs-landing gp-nuclear-brand relative min-h-screen gp-forest-stage text-white jacob-polish-baseline" onClick={keepLocal}>
      <div className="gp-hub-grid fixed inset-0 pointer-events-none z-0" aria-hidden="true"><PcmCellGrid fillContainer /></div>
      <header className="gp-hub-action-nav relative z-10">
        <div className="gp-hub-nav-brand"><img src="/__mockup/images/guardian-posse-logo.png" alt="" /><span>Guardian Posse <small>Hub</small></span></div>
        <nav aria-label="Hub workflow">
          <button onClick={() => scrollTo("project-entry")}>Projects</button>
          <button onClick={() => scrollTo("tool-shelf")}>Tools</button>
          <button onClick={() => setSelectedTool(tools[8])}>Hub &amp; Pi setup</button>
          <button onClick={() => scrollTo("jacob-advisor")}>Jacob</button>
          <button className="gp-hub-nav-continue" onClick={() => { setProjectMode("open"); scrollTo("project-entry"); }}>Open Hub <ArrowRight size={16} /></button>
        </nav>
      </header>

      <section className="gp-hub-hero evidence-brand gp-nuclear-brand gp-forest-stage relative overflow-hidden" aria-labelledby="hub-title">
        <div className="absolute inset-0 pointer-events-none opacity-30" aria-hidden="true"><PcmCellGrid maxHeight={800} /></div>
        <div className="qs-landing-inner relative py-8 sm:py-12">
          <div className="gp-hub-hero-grid">
            <div className="gp-hub-hero-main">
              <motion.div initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                <div className="gp-hub-partners" aria-label="Guardian Posse with Brown Federal Services">
                  <div className="flex items-center gap-3">
                    <img src="/__mockup/images/guardian-posse-logo.png" alt="Guardian Posse" className="h-14 w-14 sm:h-[4.5rem] sm:w-[4.5rem] object-contain" />
                    <div><p className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[.17em] text-primary"><Trefoil size={17} /> Guardian Posse™</p><p className="mt-1 text-xs text-white/55">Project-to-evidence workspace</p></div>
                  </div>
                  <span aria-hidden="true" className="hidden sm:block h-10 w-px bg-white/15" />
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-white/45">With</span>
                    <img src="/__mockup/images/brown-federal-services-logo-gold.png" alt="Brown Federal Services" className="h-12 w-12 sm:h-16 sm:w-16 object-contain" />
                  </div>
                </div>
                <p className="gp-hub-kicker mt-7">For nuclear operators · DOE contractors · engineering teams</p>
                <h1 id="hub-title" className="gp-forest-display mt-3 max-w-4xl text-[clamp(2.45rem,5.5vw,4.8rem)] font-semibold leading-[.98]">
                  Nuclear work, <span className="gp-forest-gold">governed from project to evidence.</span>
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#e0e8e4] sm:text-lg">
                  Bring approved project inputs, connected technical tools, human review and traceable evidence into one considered workflow. CMMC readiness and evidence support complement nuclear and engineering work.
                </p>
                <div className="gp-hub-deployment mt-5">
                  <HardDrive className="h-4 w-4 shrink-0 text-[#f3b84f]" />
                  <span><strong>On-premises. Air-gapped options available.</strong><small>Offline capabilities depend on the installed package; cloud-connected tools require connectivity.</small></span>
                </div>
                <div className="mt-7 flex flex-wrap gap-3">
                  <button type="button" className="gp-hub-button gp-hub-button-primary" onClick={() => { setProjectMode("start"); scrollTo("project-entry"); }}>
                    <FolderPlus size={17} /> Start a project <ArrowRight size={16} />
                  </button>
                  <button type="button" className="gp-hub-button gp-hub-button-quiet" onClick={() => { setProjectMode("open"); scrollTo("project-entry"); }}>
                    <FolderOpen size={17} /> Open existing project
                  </button>
                  <button type="button" className="gp-hub-button gp-hub-button-white" onClick={() => setSelectedTool(tools[6])}>
                    <Cloud size={16} /> White Label <ArrowUpRight size={15} />
                  </button>
                </div>
              </motion.div>
              <div className="gp-hub-anchor-row">
                <span>Explore the workflow</span>
                <button onClick={() => scrollTo("project-flow")} type="button">Project path <ArrowDown size={14} /></button>
                <button onClick={() => scrollTo("tool-shelf")} type="button">Connected tools <ArrowDown size={14} /></button>
                <button onClick={() => scrollTo("jacob-advisor")} type="button">Jacob assistance <ArrowDown size={14} /></button>
              </div>
            </div>
            <aside className="gp-hub-hero-aside">
              <CmmcEspPanel contactHref="#cmmc-scope" />
              <div className="gp-hub-boundary-note"><LockKeyhole size={15} /><span>Project inputs stay intentional. No automatic source access, approvals or execution.</span></div>
            </aside>
          </div>
        </div>
      </section>

      <section id="project-entry" className="gp-hub-section gp-hub-entry relative z-[1] scroll-mt-10" aria-labelledby="entry-title">
        <div className="qs-landing-inner py-10 sm:py-14">
          <div className="gp-hub-section-head">
            <div><p className="gp-hub-kicker">First, establish the work</p><h2 id="entry-title" className="gp-hub-heading">A clear starting point.</h2></div>
            <p>Work begins with a project boundary—not a data connection.</p>
          </div>
          <div className="gp-hub-entry-grid">
            <button type="button" className={`gp-hub-entry-card ${projectMode === "start" ? "is-selected" : ""}`} onClick={() => setProjectMode(projectMode === "start" ? null : "start")}>
              <span className="gp-hub-entry-icon"><FolderPlus size={21} /></span><span className="gp-hub-entry-copy"><b>Start a project</b><small>Set up a new project workspace and its scope.</small></span><ChevronRight size={18} />
            </button>
            <button type="button" className={`gp-hub-entry-card ${projectMode === "open" ? "is-selected" : ""}`} onClick={() => setProjectMode(projectMode === "open" ? null : "open")}>
              <span className="gp-hub-entry-icon entry-icon-amber"><FolderOpen size={21} /></span><span className="gp-hub-entry-copy"><b>Open an existing project</b><small>Continue work in a project you already have access to.</small></span><ChevronRight size={18} />
            </button>
            {projectMode && <div className="gp-hub-local-panel" role="status">
              <span className="gp-hub-local-label"><CircleHelp size={14} /> Design preview · local explanation</span>
              <strong>{projectMode === "start" ? "Project creation is not connected in this preview." : "Project selection is not connected in this preview."}</strong>
              <p>{projectMode === "start" ? "In the product, this action should open the signed-in project creation flow. No project is created here." : "In the product, this action should show projects available to the signed-in person. No account or project data is loaded here."}</p>
            </div>}
          </div>
          <div id="project-flow" className="gp-hub-flow-wrap scroll-mt-10">
            <div className="gp-hub-flow-title"><span className="gp-hub-kicker">The working sequence</span><h3>From defined inputs to reviewable evidence.</h3></div>
            <ol className="gp-hub-flow">
              {stages.map((stage, index) => {
                const Icon = stage.icon;
                return <motion.li key={stage.number} initial={reduceMotion ? false : { opacity: 0, y: 12 }} whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: .36, delay: index * .07 }} className={`gp-hub-flow-step flow-${stage.color}`}>
                  <div className="gp-hub-step-top"><span>{stage.number}</span><Icon size={19} /></div><h4>{stage.title}</h4><p>{stage.text}</p>
                  {index < stages.length - 1 && <span className="gp-hub-flow-connector" aria-hidden="true"><ArrowRight size={15} /></span>}
                </motion.li>;
              })}
            </ol>
          </div>
        </div>
      </section>

      <section id="tool-shelf" className="gp-hub-section gp-hub-tools relative z-[1] scroll-mt-10" aria-labelledby="tools-title">
        <div className="qs-landing-inner py-10 sm:py-14">
          <div className="gp-hub-section-head">
            <div><p className="gp-hub-kicker">Choose a next action</p><h2 id="tools-title" className="gp-hub-heading">The tools belong to the work.</h2></div>
            <p>Open a focused preview of each path. Availability, data access and readiness are not implied.</p>
          </div>
          <div className="gp-hub-tool-layout">
            <div className="gp-hub-tool-grid">
              {tools.map((tool) => {
                const Icon = tool.icon;
                return <button type="button" key={tool.title} onClick={() => { setSelectedTool(tool); setShowCmmc(tool.title === "CMMC scope discussion"); }} className={`gp-hub-tool-card tone-${tool.tone} ${selectedTool?.title === tool.title ? "is-active" : ""}`}>
                  <span className="gp-hub-tool-icon"><Icon size={19} /></span><span className="gp-hub-tool-text"><small>{tool.category}</small><b>{tool.title}</b><span>{tool.route}</span></span><ArrowUpRight className="gp-hub-tool-arrow" size={16} />
                </button>;
              })}
            </div>
            <aside className="gp-hub-tool-detail" aria-live="polite">
              {selectedTool ? <>
                <span className="gp-hub-detail-overline"><Sparkles size={14} /> Selected path</span>
                <h3>{selectedTool.title}</h3><p>{selectedTool.description}</p>
                <div className="gp-hub-route"><span>Product route</span><code>{selectedTool.route}</code></div>
                {showCmmc && <div id="cmmc-scope" className="gp-hub-cmmc-note"><ShieldCheck size={16} /><span>Scope discussion only. No readiness determination, assessment or certification is provided here.</span></div>}
                <p className="gp-hub-detail-foot">This prototype does not navigate, request access or save information.</p>
              </> : <div className="gp-hub-detail-empty"><span className="gp-hub-detail-mark"><Search size={20} /></span><h3>Pick a tool to see its role.</h3><p>Routes and context are shown for orientation only. Choose tools within a project after its inputs and boundaries are understood.</p></div>}
            </aside>
          </div>
          <div className="gp-hub-flow-caption"><Network size={15} /><span>Survey results, calculations and evidence should retain clear provenance back to the approved project inputs and human review.</span></div>
        </div>
      </section>

      <section id="jacob-advisor" className="gp-hub-jacob relative z-[1] scroll-mt-10" aria-labelledby="jacob-title">
        <div className="qs-landing-inner py-10 sm:py-14">
          <div className="gp-hub-jacob-card">
            <div className="gp-hub-jacob-art"><div className="gp-hub-art-ring" aria-hidden="true" /><JacobCharacter pose="wave" size={190} data-testid="img-home-jacob" /></div>
            <div className="gp-hub-jacob-copy">
              <p className="gp-hub-kicker">Advisory companion · Local-first</p>
              <h2 id="jacob-title" className="gp-hub-heading">Jacob helps make the next step legible.</h2>
              <p>Ask for context, a checklist or an explanation of a tool. Keep decisions with the people responsible for the work; review advice and approve supported actions yourself.</p>
              <div className="gp-hub-advisory-chip"><MessageCircle size={15} /><span>Advice is not a compliance determination, certification or approval.</span></div>
              <button type="button" className="gp-hub-button gp-hub-button-primary mt-5" onClick={() => setSelectedTool({ title: "Jacob assistance", category: "Advisory support", description: "Jacob can help explain a workflow and suggest a next step. This preview does not start an agent session or execute an action.", route: "/lsoa-desktop-agent/", icon: Sparkles, tone: "teal" })}>
                Explore Jacob assistance <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="gp-hub-foot relative z-[1]">
        <div className="qs-landing-inner py-7">
          <div className="gp-hub-foot-brand"><img src="/__mockup/images/guardian-posse-logo.png" alt="" /><div><strong>Guardian Posse™</strong><span>Project inputs · connected tools · human review · evidence</span></div></div>
          <div className="gp-hub-foot-links"><button type="button" onClick={() => scrollTo("project-entry")}>Project start</button><button type="button" onClick={() => scrollTo("tool-shelf")}>Tool directory</button><button type="button" onClick={() => scrollTo("jacob-advisor")}>Jacob</button><span><Boxes size={14} /> Commercial and evidence boundaries remain product- and deployment-specific.</span></div>
        </div>
      </section>
      <div className="gp-hub-preview-stamp" aria-label="Design preview, not connected"><span /> Design preview · not connected</div>
    </main>
  );
}

export default Focused;
