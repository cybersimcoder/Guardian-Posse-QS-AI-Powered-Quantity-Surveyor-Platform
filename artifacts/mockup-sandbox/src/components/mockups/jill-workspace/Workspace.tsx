import "./_group.css";
import "./Workspace.css";

import { useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BookOpenCheck,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  FileCheck2,
  FileSearch,
  Filter,
  FolderKanban,
  History,
  Lightbulb,
  ListChecks,
  Menu,
  MessageCircle,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wind,
  X,
} from "lucide-react";

const overwatchEmblem = "/__mockup/images/jill-workspace/guardian-posse-overwatch.webp";
const jillArtwork = "/__mockup/images/jill-workspace/jill-companion.webp";

type EvidenceItem = {
  id: string;
  title: string;
  kind: string;
  source: string;
  note: string;
};

type Project = {
  name: string;
  short: string;
  discipline: string;
  focus: string;
  evidence: EvidenceItem[];
  steps: string[];
};

const projects: Record<string, Project> = {
  ridge: {
    name: "North Ridge Field Upgrade",
    short: "NR",
    discipline: "Field engineering",
    focus: "Control cabinet replacement · work package 04",
    evidence: [
      { id: "drawing", title: "Panel layout · Rev C", kind: "Drawing excerpt", source: "Approved sample input", note: "Compare terminal references against the field change note before the walkdown." },
      { id: "walkdown", title: "Walkdown note · Area B", kind: "Field note", source: "Sample field record", note: "A sample observation is ready for human context and document-reference review." },
      { id: "calc", title: "Cable sizing worksheet", kind: "Calculation note", source: "Review copy", note: "Check the assumptions and source values with the responsible engineer." },
      { id: "receipt", title: "Review receipt · Drawing set", kind: "Governance receipt", source: "Sample receipt", note: "Inspect the receipt fields and reviewer context; this preview cannot validate signatures." },
    ],
    steps: ["Confirm the approved drawing excerpt", "Compare the field note with the change package", "Ask a reviewer to resolve open references"],
  },
  cedar: {
    name: "Cedar Point Dose Assessment",
    short: "CP",
    discipline: "Air monitoring",
    focus: "Sample survey plan · evaluation set A",
    evidence: [
      { id: "survey", title: "Survey plan · Area 2", kind: "Air-monitoring sample", source: "Approved sample input", note: "Review the sample boundary and measurement assumptions before interpreting the plan." },
      { id: "marssim", title: "MARSSIM decision notes", kind: "Method notes", source: "Sample working copy", note: "A human reviewer should confirm the selected survey-unit context and source references." },
      { id: "instrument", title: "Instrument check record", kind: "Field note", source: "Sample field record", note: "Check the sample date, instrument context, and cross-reference to the survey plan." },
      { id: "receipt", title: "Review receipt · Survey set", kind: "Governance receipt", source: "Sample receipt", note: "Review the human-readable receipt fields; no cryptographic checks are performed." },
    ],
    steps: ["Select the approved sample survey input", "Review MARSSIM context with a qualified person", "Record any open assumptions for follow-up"],
  },
  harbor: {
    name: "Harbor Annex Controls Review",
    short: "HA",
    discipline: "Controls engineering",
    focus: "Interlock narrative · revision 2",
    evidence: [
      { id: "logic", title: "Interlock narrative · Rev 2", kind: "Engineering excerpt", source: "Approved sample input", note: "Compare the sample narrative to the stated operating sequence; do not infer approval." },
      { id: "io", title: "I/O cross-reference", kind: "Reference table", source: "Sample working copy", note: "Confirm tag references and document revision with the human reviewer." },
      { id: "cyber", title: "Boundary diagram excerpt", kind: "Cybersecurity context", source: "Sample exhibit", note: "Use the diagram as review context only. This workspace performs no network inspection." },
      { id: "receipt", title: "Review receipt · Controls set", kind: "Governance receipt", source: "Sample receipt", note: "Check the descriptive fields and reviewer notes; nothing here establishes authenticity." },
    ],
    steps: ["Open the approved narrative excerpt", "Check tag references against the sample I/O table", "Route unresolved sequence questions to a reviewer"],
  },
};

type Tool = {
  id: string;
  title: string;
  group: string;
  eyebrow: string;
  description: string;
  icon: typeof Calculator;
  color: string;
};

const tools: Tool[] = [
  {
    id: "calculators",
    title: "Engineering calculators",
    group: "Engineering",
    eyebrow: "FIELD ENGINEERING",
    description: "Browse focused calculation aids and review the assumptions before using an output in project work.",
    icon: Calculator,
    color: "lilac",
  },
  {
    id: "air",
    title: "Air monitoring & MARSSIM",
    group: "Field methods",
    eyebrow: "NUCLEAR WORK",
    description: "Explore the air-monitoring sandbox and MARSSIM-oriented planning references using sample context.",
    icon: Wind,
    color: "rose",
  },
  {
    id: "cyber",
    title: "Cybersecurity",
    group: "Security",
    eyebrow: "CYBER OVERWATCH",
    description: "Review cybersecurity work areas and fixed-reference guidance. No host or network checks run here.",
    icon: ShieldCheck,
    color: "plum",
  },
  {
    id: "cmmc",
    title: "CMMC evidence preparation",
    group: "Evidence",
    eyebrow: "HUMAN-LED PREP",
    description: "Organize sample evidence references for a human review. No score or compliance determination is produced.",
    icon: ClipboardCheck,
    color: "gold",
  },
  {
    id: "receipts",
    title: "Governance receipt review",
    group: "Evidence",
    eyebrow: "REVIEW HISTORY",
    description: "Inspect the shape of a sample governance receipt and its review notes; signatures are not validated.",
    icon: FileCheck2,
    color: "plum",
  },
];

type ActivityItem = { id: number; text: string };
const toolFilters = ["All areas", "Engineering", "Field methods", "Security", "Evidence"];

export function Workspace() {
  const [projectKey, setProjectKey] = useState("ridge");
  const [toolQuery, setToolQuery] = useState("");
  const [toolFilter, setToolFilter] = useState("All areas");
  const [evidenceQuery, setEvidenceQuery] = useState("");
  const [evidenceFilter, setEvidenceFilter] = useState("All items");
  const [selectedEvidence, setSelectedEvidence] = useState<string | null>("drawing");
  const [reviewed, setReviewed] = useState<Record<string, boolean>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [selectedTool, setSelectedTool] = useState<string | null>(null);
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [toolHelpOpen, setToolHelpOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("jws-project");
  const [history, setHistory] = useState<ActivityItem[]>([]);
  const nextActivityId = useRef(0);

  const project = projects[projectKey];
  const reviewedCount = project.evidence.filter((item) => reviewed[`${projectKey}:${item.id}`]).length;
  const selectedItem = project.evidence.find((item) => item.id === selectedEvidence) ?? project.evidence[0];
  const selectedToolData = tools.find((tool) => tool.id === selectedTool);

  const visibleTools = useMemo(() => {
    const query = toolQuery.trim().toLowerCase();
    return tools.filter((tool) => {
      const matchesFilter = toolFilter === "All areas" || tool.group === toolFilter;
      const matchesSearch = !query || `${tool.title} ${tool.group} ${tool.eyebrow} ${tool.description}`.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [toolFilter, toolQuery]);

  const visibleEvidence = useMemo(() => {
    const query = evidenceQuery.trim().toLowerCase();
    return project.evidence.filter((item) => {
      const key = `${projectKey}:${item.id}`;
      const isReviewed = Boolean(reviewed[key]);
      const matchesFilter = evidenceFilter === "All items"
        || (evidenceFilter === "Needs review" && !isReviewed)
        || (evidenceFilter === "Reviewed here" && isReviewed);
      const matchesSearch = !query || `${item.title} ${item.kind} ${item.source} ${item.note}`.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [evidenceFilter, evidenceQuery, project.evidence, projectKey, reviewed]);

  const addHistory = (text: string) => {
    const id = ++nextActivityId.current;
    setHistory((items) => [{ id, text }, ...items].slice(0, 5));
  };

  const changeProject = (key: string) => {
    setProjectKey(key);
    setSelectedEvidence(projects[key].evidence[0].id);
    setEvidenceQuery("");
    setEvidenceFilter("All items");
    setGuidanceOpen(false);
    addHistory(`Switched sample context to ${projects[key].name}`);
  };

  const selectSection = (id: string) => {
    setActiveSection(id);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    setMobileNavOpen(false);
  };

  const toggleReviewed = (item: EvidenceItem) => {
    const key = `${projectKey}:${item.id}`;
    const next = !reviewed[key];
    setReviewed((current) => ({ ...current, [key]: next }));
    addHistory(`${next ? "Marked as reviewed in this preview" : "Reopened preview review"} · ${item.title}`);
  };

  const toggleFlag = (item: EvidenceItem) => {
    const key = `${projectKey}:${item.id}`;
    const next = !flagged[key];
    setFlagged((current) => ({ ...current, [key]: next }));
    addHistory(`${next ? "Added a human-review flag" : "Removed a human-review flag"} · ${item.title}`);
  };

  const toggleStep = (index: number) => {
    const key = `${projectKey}:${index}`;
    const next = !checkedSteps[key];
    setCheckedSteps((current) => ({ ...current, [key]: next }));
    addHistory(`${next ? "Checked preview next step" : "Unchecked preview next step"} · ${project.steps[index]}`);
  };

  const resetPreview = () => {
    setReviewed({});
    setFlagged({});
    setCheckedSteps({});
    setHistory([]);
    setSelectedEvidence(project.evidence[0].id);
    setToolQuery("");
    setEvidenceQuery("");
    setToolFilter("All areas");
    setEvidenceFilter("All items");
    setSelectedTool(null);
    setGuidanceOpen(false);
  };

  const sectionLinks = [
    { id: "jws-project", label: "Project overview", icon: FolderKanban },
    { id: "jws-tools", label: "Tool areas", icon: SlidersHorizontal },
    { id: "jws-evidence", label: "Evidence review", icon: FileSearch },
    { id: "jws-next-steps", label: "Next steps", icon: ListChecks },
    { id: "jws-activity", label: "Activity", icon: History },
  ];

  return (
    <main className="jws-app">
      <header className="jws-topbar">
        <div className="jws-brand">
          <div className="jws-eagle-frame">
            <img src={overwatchEmblem} alt="Guardian Posse Overwatch eagle emblem" width={480} height={396} />
          </div>
          <div className="jws-brand-words">
            <span>GUARDIAN POSSE</span>
            <strong>OVERWATCH</strong>
          </div>
          <span className="jws-topbar-divider" aria-hidden="true" />
          <span className="jws-companion-label">Jill workspace</span>
        </div>
        <div className="jws-topbar-right">
          <span className="jws-preview-pill"><span /> Interactive design preview</span>
          <button className="jws-mobile-menu" type="button" aria-label={mobileNavOpen ? "Close workspace navigation" : "Open workspace navigation"} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)}>
            {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <div className="jws-user">
            <img src={jillArtwork} alt="" />
            <span><strong>Jill</strong><small>Companion</small></span>
          </div>
        </div>
      </header>

      <div className="jws-disclosure" role="note">
        <span className="jws-disclosure-mark"><CircleHelp size={14} /></span>
        <p><strong>Interactive design preview</strong><span>Sample data · resets on reload</span></p>
        <button type="button" onClick={resetPreview} aria-label="Reset preview activity and review state">Reset preview</button>
      </div>

      <div className="jws-layout">
        <aside className={`jws-sidebar${mobileNavOpen ? " jws-sidebar-open" : ""}`} aria-label="Workspace navigation">
          <div className="jws-sidebar-label">WORKSPACE</div>
          <nav className="jws-nav">
            {sectionLinks.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" className={`jws-nav-item${activeSection === id ? " jws-nav-active" : ""}`} onClick={() => selectSection(id)} aria-current={activeSection === id ? "location" : undefined}>
                <Icon size={17} strokeWidth={1.8} />
                <span>{label}</span>
                {activeSection === id && <span className="jws-nav-active-dot" aria-hidden="true" />}
              </button>
            ))}
          </nav>
          <div className="jws-sidebar-divider" />
          <p className="jws-sidebar-label">SAMPLE PROJECTS</p>
          <label className="jws-project-select-label" htmlFor="jws-project-select">Switch project</label>
          <div className="jws-select-wrap">
            <select id="jws-project-select" value={projectKey} onChange={(event) => changeProject(event.target.value)}>
              {Object.entries(projects).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </div>
          <div className="jws-side-project">
            <span className="jws-project-monogram">{project.short}</span>
            <span><strong>{project.name}</strong><small>{project.discipline}</small></span>
          </div>
          <div className="jws-side-note">
            <div className="jws-side-note-icon"><Sparkles size={15} /></div>
            <p><strong>Keep the reviewer in control.</strong><br />Jill organizes context; people make project decisions.</p>
          </div>
          <div className="jws-sidebar-foot">JILL · WORKSPACE CONCEPT</div>
        </aside>

        <div className="jws-main">
          <section className="jws-project-hero" id="jws-project" aria-labelledby="jws-heading">
            <div className="jws-project-hero-copy">
              <div className="jws-breadcrumb"><span>Sample projects</span><ChevronRight size={14} /><span>{project.discipline}</span></div>
              <p className="jws-eyebrow">YOUR PROJECT WORKBENCH</p>
              <h1 id="jws-heading">{project.name}</h1>
              <p className="jws-project-focus">{project.focus}</p>
              <div className="jws-hero-chips">
                <span className="jws-chip jws-chip-violet">{project.discipline}</span>
                <span className="jws-chip jws-chip-neutral"><span className="jws-chip-dot" /> Sample project</span>
                <span className="jws-chip jws-chip-neutral"><FileCheck2 size={13} /> {reviewedCount} of {project.evidence.length} sample items reviewed here</span>
              </div>
            </div>
            <div className="jws-hero-art">
              <div className="jws-hero-orbit" aria-hidden="true" />
              <img src={jillArtwork} alt="Jill, your field-work companion" />
              <span className="jws-hero-speech"><span>Jill's note</span>Let's make the next step clear.</span>
            </div>
            <div className="jws-hero-bottom">
              <span><span className="jws-input-indicator" /> Starting point</span>
              <strong>Approved sample input</strong>
              <span className="jws-hero-bottom-note">Human review comes next</span>
              <ArrowDownRight size={16} />
            </div>
          </section>

          <section className="jws-section jws-tools-section" id="jws-tools" aria-labelledby="jws-tools-heading">
            <div className="jws-section-heading">
              <div><p className="jws-eyebrow">FIND THE RIGHT PLACE TO START</p><h2 id="jws-tools-heading">Tool areas</h2><p className="jws-section-subtitle">A focused toolkit for engineering work and evidence review.</p></div>
              <button className="jws-text-button" type="button" onClick={() => setToolHelpOpen((open) => !open)} aria-expanded={toolHelpOpen}>
                <CircleHelp size={15} /> How tool areas work
              </button>
            </div>
            {toolHelpOpen && <div className="jws-inline-help" role="status"><strong>Reference, not execution.</strong> These are product areas to explore. This concept does not launch a calculator, inspect a system, or send project data.</div>}
            <div className="jws-tool-controls">
              <label className="jws-search-field">
                <Search size={17} />
                <input value={toolQuery} onChange={(event) => setToolQuery(event.target.value)} placeholder="Search tool areas" aria-label="Search tool areas" />
                {toolQuery && <button type="button" aria-label="Clear tool search" onClick={() => setToolQuery("")}><X size={15} /></button>}
              </label>
              <div className="jws-filter-row" role="group" aria-label="Filter tool areas">
                <Filter size={14} />
                {toolFilters.map((filter) => <button type="button" key={filter} className={toolFilter === filter ? "jws-filter-active" : ""} aria-pressed={toolFilter === filter} onClick={() => setToolFilter(filter)}>{filter}</button>)}
              </div>
            </div>
            <div className="jws-tools-grid">
              {visibleTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <button key={tool.id} type="button" className={`jws-tool-card jws-tool-${tool.color}${selectedTool === tool.id ? " jws-tool-selected" : ""}`} onClick={() => { setSelectedTool(selectedTool === tool.id ? null : tool.id); if (selectedTool !== tool.id) addHistory(`Opened tool area details · ${tool.title}`); }}>
                    <span className="jws-tool-icon"><Icon size={19} strokeWidth={1.8} /></span>
                    <span className="jws-tool-copy"><small>{tool.eyebrow}</small><strong>{tool.title}</strong><span>{tool.description}</span></span>
                    <ChevronRight className="jws-tool-chevron" size={17} />
                  </button>
                );
              })}
              {visibleTools.length === 0 && <div className="jws-empty-filter"><Search size={19} /><strong>No matching tool areas</strong><span>Try a broader term or switch back to all areas.</span><button type="button" onClick={() => { setToolQuery(""); setToolFilter("All areas"); }}>Clear filters</button></div>}
            </div>
            {selectedToolData && (
              <div className="jws-tool-detail" role="region" aria-label={`${selectedToolData.title} details`}>
                <div className={`jws-tool-icon jws-tool-${selectedToolData.color}`}><selectedToolData.icon size={18} /></div>
                <div><span>TOOL AREA · DESIGN PREVIEW</span><strong>{selectedToolData.title}</strong><p>{selectedToolData.description} Selecting this card only opens this local explanation.</p></div>
                <button type="button" aria-label="Close tool details" onClick={() => setSelectedTool(null)}><X size={17} /></button>
              </div>
            )}
          </section>

          <section className="jws-review-layout" id="jws-evidence" aria-labelledby="jws-evidence-heading">
            <div className="jws-review-main">
              <div className="jws-section-heading jws-evidence-heading">
                <div><p className="jws-eyebrow">SAMPLE INPUT → HUMAN REVIEW → HISTORY</p><h2 id="jws-evidence-heading">Evidence review</h2><p className="jws-section-subtitle">Small, reviewable pieces of context. Every decision stays with a person.</p></div>
                <span className="jws-review-count"><FileSearch size={15} /> {visibleEvidence.length} shown</span>
              </div>
              <div className="jws-evidence-controls">
                <label className="jws-search-field">
                  <Search size={17} />
                  <input value={evidenceQuery} onChange={(event) => setEvidenceQuery(event.target.value)} placeholder="Find a sample item" aria-label="Search sample evidence" />
                  {evidenceQuery && <button type="button" aria-label="Clear evidence search" onClick={() => setEvidenceQuery("")}><X size={15} /></button>}
                </label>
                <label className="jws-evidence-filter"><span className="jws-sr-only">Filter sample evidence</span><select value={evidenceFilter} onChange={(event) => setEvidenceFilter(event.target.value)}><option>All items</option><option>Needs review</option><option>Reviewed here</option></select><ChevronDown size={15} /></label>
              </div>
              <div className="jws-evidence-list">
                {visibleEvidence.map((item) => {
                  const key = `${projectKey}:${item.id}`;
                  const isReviewed = Boolean(reviewed[key]);
                  const isFlagged = Boolean(flagged[key]);
                  return (
                    <button type="button" key={item.id} className={`jws-evidence-row${selectedEvidence === item.id ? " jws-evidence-selected" : ""}`} onClick={() => setSelectedEvidence(item.id)} aria-pressed={selectedEvidence === item.id}>
                      <span className={`jws-evidence-file${isReviewed ? " jws-file-reviewed" : ""}`}><FileCheck2 size={17} /></span>
                      <span className="jws-evidence-info"><strong>{item.title}</strong><span>{item.kind} <i aria-hidden="true">·</i> {item.source}</span></span>
                      {isFlagged && <span className="jws-flag-label">Flagged</span>}
                      <span className={`jws-evidence-state${isReviewed ? " jws-state-reviewed" : ""}`}><span />{isReviewed ? "Reviewed here" : "Needs review"}</span>
                      <ChevronRight size={16} className="jws-row-chevron" />
                    </button>
                  );
                })}
                {visibleEvidence.length === 0 && <div className="jws-evidence-empty"><FileSearch size={20} /><strong>No sample items match</strong><span>Adjust the search or evidence filter to see more.</span><button type="button" onClick={() => { setEvidenceQuery(""); setEvidenceFilter("All items"); }}>Show all items</button></div>}
              </div>
              <p className="jws-sample-caption"><span className="jws-sample-dot" /> Illustrative sample material only · not verified evidence</p>
            </div>

            <aside className="jws-evidence-detail" aria-live="polite" aria-label="Selected sample evidence details">
              <div className="jws-detail-topline"><span className="jws-detail-icon"><BookOpenCheck size={18} /></span><span>SAMPLE REVIEW CARD</span><span className="jws-detail-dots" aria-hidden="true">•••</span></div>
              <div className="jws-detail-kind">{selectedItem.kind}</div>
              <h3>{selectedItem.title}</h3>
              <div className="jws-detail-source"><span>Sample context</span><strong>{selectedItem.source}</strong></div>
              <p className="jws-detail-note">{selectedItem.note}</p>
              <div className="jws-detail-separator" />
              <div className="jws-detail-review-label"><span>Human review</span><span className={reviewed[`${projectKey}:${selectedItem.id}`] ? "jws-review-done" : ""}>{reviewed[`${projectKey}:${selectedItem.id}`] ? <><CheckCircle2 size={13} /> Marked here</> : "Not reviewed"}</span></div>
              <div className="jws-detail-actions">
                <button className="jws-primary-button" type="button" onClick={() => toggleReviewed(selectedItem)}>
                  {reviewed[`${projectKey}:${selectedItem.id}`] ? <><Check size={15} /> Undo preview mark</> : <><ClipboardCheck size={15} /> Mark reviewed here</>}
                </button>
                <button className={`jws-flag-button${flagged[`${projectKey}:${selectedItem.id}`] ? " jws-flag-active" : ""}`} type="button" onClick={() => toggleFlag(selectedItem)}>
                  <MessageCircle size={15} /> {flagged[`${projectKey}:${selectedItem.id}`] ? "Remove human-review flag" : "Flag for human review"}
                </button>
              </div>
              <p className="jws-detail-footnote">Preview-only actions. This is not an approval, finding, or compliance conclusion.</p>
            </aside>
          </section>

          <section className="jws-bottom-grid">
            <section className="jws-next-panel" id="jws-next-steps" aria-labelledby="jws-steps-heading">
              <div className="jws-panel-heading"><div><p className="jws-eyebrow">A SIMPLE SEQUENCE</p><h2 id="jws-steps-heading">Clear next steps</h2></div><span className="jws-step-counter">{project.steps.filter((_, index) => checkedSteps[`${projectKey}:${index}`]).length}/{project.steps.length}</span></div>
              <div className="jws-sequence">
                <div className="jws-sequence-step jws-sequence-done"><span className="jws-sequence-number"><Check size={13} /></span><span><small>STARTING INPUT</small><strong>Approved sample input</strong><em>Illustrative context, not a live file</em></span></div>
                <div className="jws-sequence-connector" />
                <div className="jws-sequence-step"><span className="jws-sequence-number">2</span><span><small>YOUR REVIEW</small><strong>Review with a human</strong><em>Check source, scope, and assumptions</em></span></div>
                <div className="jws-sequence-connector" />
                <div className="jws-sequence-step"><span className="jws-sequence-number">3</span><span><small>KEEP A TRACE</small><strong>Capture the next action</strong><em>Record what needs follow-up</em></span></div>
              </div>
              <div className="jws-checklist-label"><ListChecks size={15} /> {project.name} checklist</div>
              <div className="jws-checklist">
                {project.steps.map((step, index) => {
                  const key = `${projectKey}:${index}`;
                  return <label key={step} className={`jws-check-row${checkedSteps[key] ? " jws-check-done" : ""}`}><input type="checkbox" checked={Boolean(checkedSteps[key])} onChange={() => toggleStep(index)} /><span className="jws-custom-check">{checkedSteps[key] && <Check size={12} />}</span><span>{step}</span></label>;
                })}
              </div>
            </section>

            <section className="jws-jill-panel" aria-labelledby="jws-jill-heading">
              <div className="jws-jill-panel-top"><img src={jillArtwork} alt="" /><div><p className="jws-eyebrow">A COMPANION, NOT AN AUTHORITY</p><h2 id="jws-jill-heading">Jill's guidance</h2></div></div>
              {!guidanceOpen ? (
                <div className="jws-guidance-closed"><p>Want a small nudge to help frame the review?</p><button className="jws-guidance-button" type="button" onClick={() => { setGuidanceOpen(true); addHistory("Opened deterministic Jill guidance"); }}><Lightbulb size={16} /> Show a preview suggestion <ArrowUpRight size={15} /></button><span>Fixed example text · no model is running</span></div>
              ) : (
                <div className="jws-guidance-open" role="status"><div><Sparkles size={15} /><strong>Jill's preview suggestion</strong></div><p>Start with the approved sample input, then ask a human reviewer to confirm the scope and source references before recording a next step for <strong>{project.short}</strong>.</p><span>Deterministic example · not generated advice</span><button type="button" onClick={() => setGuidanceOpen(false)}>Hide suggestion</button></div>
              )}
              <div className="jws-jill-foot"><span className="jws-jill-status-dot" /> Helpful context, grounded in your selected sample project</div>
            </section>
          </section>

          <section className="jws-activity-panel" id="jws-activity" aria-labelledby="jws-activity-heading">
            <div className="jws-panel-heading"><div><p className="jws-eyebrow">LOCAL TO THIS PREVIEW</p><h2 id="jws-activity-heading">Activity & history</h2></div><span className="jws-history-count"><Activity size={14} /> {history.length} {history.length === 1 ? "action" : "actions"}</span></div>
            {history.length > 0 ? (
              <ol className="jws-history-list">{history.map((item) => <li key={item.id}><span className="jws-history-mark"><Check size={12} /></span><span>{item.text}</span><small>Preview action</small></li>)}</ol>
            ) : (
              <div className="jws-history-empty"><span className="jws-history-empty-icon"><History size={17} /></span><span><strong>Nothing changed yet</strong><small>Project switching, review marks, flags, checklist updates, and guidance choices appear here for this session.</small></span><ArrowUpRight size={16} /></div>
            )}
            <p className="jws-history-disclaimer">History is in-memory only. It clears when you reload or reset this preview.</p>
          </section>

          <footer className="jws-footer">
            <span>GUARDIAN POSSE <i>·</i> JILL WORKSPACE CONCEPT</span>
            <span>Sample data only <i>·</i> Nothing is sent or saved</span>
          </footer>
        </div>
      </div>
    </main>
  );
}

export default Workspace;
