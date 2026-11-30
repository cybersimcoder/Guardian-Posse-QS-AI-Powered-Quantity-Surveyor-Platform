import { useMemo, useRef, useState } from "react";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Bell, BookOpen, BriefcaseBusiness,
  Check, ChevronDown, Compass, FileStack, FolderKanban, Gauge, Headphones,
  LifeBuoy, ListChecks, Menu, Search, Shield, Sparkles, Users, X,
} from "lucide-react";
import "./_group.css";
import "./_jacob.css";

type Destination = { path: string; label: string; group: string; icon: typeof Compass; description: string };

const destinations: Destination[] = [
  { path: "/app/morning-brief", label: "Morning Brief", group: "Today", icon: Compass, description: "Your starting point for a considered day of recruiting." },
  { path: "/jobs", label: "Jobs", group: "Find & prepare", icon: BriefcaseBusiness, description: "Review the existing job board and open roles." },
  { path: "/app/scouts", label: "Scouts", group: "Find & prepare", icon: Users, description: "Work with the scout sequences already in Talent Scout." },
  { path: "/app/vault", label: "Resume Vault", group: "Find & prepare", icon: FileStack, description: "Find and prepare candidate resumes." },
  { path: "/app/employees", label: "Staffed", group: "Find & prepare", icon: Users, description: "Review placements already marked as staffed." },
  { path: "/app/mood-boards", label: "Mood Boards", group: "Engage & advance", icon: Sparkles, description: "Explore the existing candidate presentation boards." },
  { path: "/app/candidate-packs", label: "Presentation Packs", group: "Engage & advance", icon: FolderKanban, description: "Prepare candidate presentation packs." },
  { path: "/app/reviews", label: "Draft Reviews", group: "Engage & advance", icon: ListChecks, description: "Review drafts before a person decides what to send." },
  { path: "/app/calls", label: "Calls", group: "Engage & advance", icon: Headphones, description: "Open the existing calls workspace." },
  { path: "/app/pipeline", label: "Pipeline", group: "Engage & advance", icon: Gauge, description: "Follow candidates through the existing pipeline." },
  { path: "/app/feedback", label: "Learning", group: "Engage & advance", icon: BookOpen, description: "Review feedback and learning tools." },
  { path: "/app/scorecard", label: "Scorecard", group: "Explore tools", icon: ListChecks, description: "Open the existing scorecard tool." },
  { path: "/app/sources", label: "Sources", group: "Explore tools", icon: Compass, description: "Explore sourcing resources." },
  { path: "/app/finder", label: "Lead Finder", group: "Explore tools", icon: Search, description: "Open the existing lead-finding workspace." },
];

const adminDestinations: Destination[] = [
  { path: "/app/readiness", label: "Readiness", group: "Admin preview", icon: ListChecks, description: "Administrative readiness tools; preview-only access." },
  { path: "/app/compliance-brief", label: "Compliance", group: "Admin preview", icon: Shield, description: "Administrative compliance tools; preview-only access." },
  { path: "/app/spiderclaw", label: "SpiderClaw AI", group: "Admin preview", icon: Sparkles, description: "Administrative tool destination; preview-only access." },
  { path: "/app/spiderclaw-ops", label: "SpiderClaw Operations", group: "Admin preview", icon: Gauge, description: "Administrative tool destination; preview-only access." },
  { path: "/app/spiderclaw-posture", label: "SpiderClaw Posture", group: "Admin preview", icon: Shield, description: "Administrative tool destination; preview-only access." },
  { path: "/app/spiderclaw-pipeline", label: "SpiderClaw Pipeline", group: "Admin preview", icon: FolderKanban, description: "Administrative tool destination; preview-only access." },
  { path: "/app/spiderclaw-deploy", label: "SpiderClaw Deployment", group: "Admin preview", icon: ArrowUpRight, description: "Administrative tool destination; preview-only access." },
  { path: "/app/risk-register", label: "AI Risk Register", group: "Admin preview", icon: Shield, description: "Administrative risk tools; preview-only access." },
];

const guideSteps = [
  { title: "Set your focus", detail: "Choose the role or client you want to move forward today.", action: "Open Jobs", path: "/jobs" },
  { title: "Find a good match", detail: "Use Scouts or Resume Vault to explore candidates already in your workflow.", action: "Open Scouts", path: "/app/scouts" },
  { title: "Review before you reach out", detail: "Check any draft and decide what happens next. Nothing is sent from this preview.", action: "Open Draft Reviews", path: "/app/reviews" },
];

export function Jacob() {
  const [route, setRoute] = useState("/app/morning-brief");
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminPreview, setAdminPreview] = useState(false);
  const [marked, setMarked] = useState<boolean[]>([false, false, false]);
  const [notice, setNotice] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const current = useMemo(() => [...destinations, ...adminDestinations].find(item => item.path === route) ?? destinations[0], [route]);
  const grouped = useMemo(() => {
    const items = adminPreview ? [...destinations, ...adminDestinations] : destinations;
    const filtered = items.filter(item => item.label.toLowerCase().includes(searchTerm.toLowerCase()));
    return Array.from(new Set(filtered.map(item => item.group))).map(group => ({ group, items: filtered.filter(item => item.group === group) }));
  }, [adminPreview, searchTerm]);
  const navigate = (path: string) => {
    setRoute(path);
    setMenuOpen(false);
    setNotice("");
    if (menuOpen) requestAnimationFrame(() => workspace.current?.focus());
  };

  return (
    <div className="jacob-shell" onKeyDown={event => {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }} onFocusCapture={event => {
      if (menuOpen && !menuButton.current?.contains(event.target) && !navigation.current?.contains(event.target)) setMenuOpen(false);
    }}>
      <a className="jacob-skip" href="#jacob-main">Skip to workspace</a>
      <header className="jacob-mobile-head">
        <Brand onClick={() => navigate("/app/morning-brief")} />
        <button ref={menuButton} className="jacob-icon-button" aria-controls="jacob-workspace-navigation" aria-expanded={menuOpen} aria-label={menuOpen ? "Close navigation" : "Open navigation"} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X /> : <Menu />}
        </button>
      </header>
      <div className="jacob-layout">
        <aside ref={navigation} id="jacob-workspace-navigation" className={`jacob-sidebar ${menuOpen ? "is-open" : ""}`} aria-label="Workspace navigation">
          <div className="jacob-brand-wrap"><Brand onClick={() => navigate("/app/morning-brief")} /></div>
          <div className="jacob-search">
            <Search size={16} aria-hidden="true" />
            <input aria-label="Find a tool" placeholder="Find a tool" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} />
            <kbd>/</kbd>
          </div>
          <nav className="jacob-nav">
            {grouped.map(section => <div className="jacob-nav-group" key={section.group}>
              <p className="jacob-nav-label">{section.group}</p>
              {section.items.map(item => {
                const Icon = item.icon;
                return <button key={item.path} className={`jacob-nav-item ${route === item.path ? "active" : ""}`} onClick={() => navigate(item.path)} aria-current={route === item.path ? "page" : undefined}>
                  <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{route === item.path && <span className="nav-marker" />}
                </button>;
              })}
            </div>)}
            {grouped.length === 0 && <p className="jacob-no-results">No tools match “{searchTerm}”.</p>}
          </nav>
          <div className="jacob-sidebar-bottom">
            <div className="preview-role">
              <div><span className="role-dot" /><span>Local preview role</span></div>
              <button role="switch" aria-checked={adminPreview} aria-label="Show admin tools in local preview" onClick={() => {
                setAdminPreview(!adminPreview);
                setSearchTerm("");
                if (adminPreview && adminDestinations.some(item => item.path === route)) navigate("/app/morning-brief");
              }} className={`jacob-switch ${adminPreview ? "on" : ""}`}><i /></button>
              {adminPreview && <small>Admin tools shown for preview only. No permission changed.</small>}
            </div>
            <button className="help-link" onClick={() => setNotice("Preview guide: this workspace uses synthetic content. Choose a tool from the navigation; no live actions are available.")}><LifeBuoy size={16} /> Preview guide <ArrowUpRight size={14} /></button>
            <div className="publisher"><span className="publisher-mark">GP</span><span><b>Guardian Posse</b><small>Published by Guardian Posse, LLC</small></span><ChevronDown size={15} /></div>
          </div>
        </aside>
        {menuOpen && <button className="jacob-mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
        <main ref={workspace} tabIndex={-1} className="jacob-main" id="jacob-main">
          <div className="jacob-topline">
            <div className="crumb"><span>Workspace</span><span className="crumb-slash">/</span><b>{current.label}</b></div>
            <div className="top-actions"><span className="preview-pill"><i /> DESIGN PREVIEW</span><button className="jacob-icon-button quiet" aria-label="Preview notices" onClick={() => setNotice("No live notifications are connected in this design preview.")}><Bell size={17} /></button></div>
          </div>
          <div className="jacob-content">
            {notice && <div className="jacob-notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss notice"><X size={15} /></button></div>}
            {route === "/app/morning-brief" ? (
              <MorningBrief marked={marked} setMarked={setMarked} navigate={navigate} />
            ) : (
              <DestinationView destination={current} navigate={navigate} />
            )}
            <footer className="jacob-footer"><span>Jacob Talent Scout <i>•</i> guided workspace proposal</span><span>Guardian Posse, LLC <i>•</i> synthetic design preview</span></footer>
          </div>
        </main>
      </div>
    </div>
  );
}

function Brand({ onClick }: { onClick: () => void }) {
  return <button className="jacob-brand" onClick={onClick} aria-label="Jacob Talent Scout home">
    <span className="brand-monogram">J</span><span><b>Jacob</b><small>TALENT SCOUT</small></span>
  </button>;
}

function MorningBrief({ marked, setMarked, navigate }: { marked: boolean[]; setMarked: (value: boolean[]) => void; navigate: (path: string) => void }) {
  return <div className="morning-view">
    <div className="welcome-line"><span className="eyebrow">MONDAY, NOVEMBER 30 <i /> YOUR WORKSPACE</span><span className="data-tag">SYNTHETIC PREVIEW</span></div>
    <section className="hero-panel">
      <div className="hero-copy">
        <p className="eyebrow hero-eyebrow"><span className="sparkle-mark" aria-hidden="true" /> A GOOD PLACE TO BEGIN</p>
        <h1>Good morning.<br /><em>Let’s find your next move.</em></h1>
        <p className="hero-sub">A clear path through the work, with you in charge of every decision.</p>
        <button className="primary-button" onClick={() => navigate("/jobs")}>Choose a focus <ArrowRight size={17} /></button>
      </div>
      <div className="jacob-art-wrap"><div className="sun-disc" /><img className="jacob-art" src="/__mockup/images/jacob-wave.webp" alt="Jacob, the friendly Talent Scout guide, waving hello" /><span className="art-caption">YOUR GUIDE, NOT YOUR DECISION-MAKER</span></div>
      <div className="hero-index">01 <span>/ 03</span></div>
    </section>

    <section className="guide-heading">
      <div><p className="eyebrow">A SMALL, USEFUL ROUTE</p><h2>Three steps. <em>Your call.</em></h2></div>
      <p>Jacob can point the way.<br />You decide what gets done.</p>
    </section>
    <div className="guide-list">
      {guideSteps.map((step, index) => <article className={`guide-row ${marked[index] ? "is-marked" : ""}`} key={step.title}>
        <div className="step-number">{String(index + 1).padStart(2, "0")}</div>
        <div className="step-copy"><h3>{step.title}</h3><p>{step.detail}</p><button className="text-action" onClick={() => navigate(step.path)}>{step.action}<ArrowUpRight size={15} /></button></div>
        <label className="operator-mark"><input type="checkbox" checked={marked[index]} onChange={event => setMarked(marked.map((value, i) => i === index ? event.target.checked : value))} /><span className="check-visual">{marked[index] && <Check size={13} />}</span><span>Operator-marked<br /><small>preview only</small></span></label>
      </article>)}
    </div>

    <section className="funnel-panel">
      <div className="funnel-head"><div><p className="eyebrow">YOUR TOOLKIT</p><h2>Pick up where <em>you need.</em></h2></div><span className="unavailable-note"><span /> Connections unavailable in preview</span></div>
      <div className="tool-route">
        {[destinations[1], destinations[2], destinations[7]].map((item, index) => <div className="route-item" key={item.path}><button onClick={() => navigate(item.path)}><span className="route-number">0{index + 1}</span><span className="route-name">{item.label}</span><ArrowUpRight size={16} /></button><small>Counts unavailable</small></div>)}
      </div>
      <p className="funnel-foot">Existing recruiting destinations · no live counts or records loaded</p>
    </section>

    <section className="closing-note"><div className="closing-icon"><ArrowDownRight size={20} /></div><div><p className="eyebrow">A NOTE FROM JACOB</p><p>“Start with the role that matters most. I’ll help you find the right place to look.”</p><small>Deterministic in-product guidance · not a live AI assistant</small></div><button onClick={() => navigate("/app/scouts")} aria-label="Open Scouts"><ArrowRight size={18} /></button></section>
  </div>;
}

function DestinationView({ destination, navigate }: { destination: Destination; navigate: (path: string) => void }) {
  const Icon = destination.icon;
  return <section className="destination-screen">
    <p className="eyebrow">EXISTING TOOL DESTINATION <i /> LOCAL ROUTE PREVIEW</p>
    <div className="destination-title"><span className="destination-icon"><Icon size={23} /></span><div><h1>{destination.label}</h1><p>{destination.description}</p></div></div>
    <div className="destination-card">
      <div className="empty-illustration"><span className="empty-ring ring-one" /><span className="empty-ring ring-two" /><Icon size={30} strokeWidth={1.4} /></div>
      <p className="eyebrow">NOT CONNECTED IN THIS PREVIEW</p>
      <h2>Nothing live to show here.</h2>
      <p>This proposal preserves the route into the existing {destination.label} capability. Account records, counts and connected actions are intentionally unavailable in this isolated design preview.</p>
      <div className="unavailable-strip"><span /> Data connection unavailable <b>—</b> not zero, not complete</div>
      <button className="secondary-button" onClick={() => navigate("/app/morning-brief")}>Back to your brief <ArrowRight size={16} /></button>
    </div>
    <div className="destination-footnote"><Shield size={16} /><span>No messages, uploads, AI requests or account changes can be made here.</span></div>
  </section>;
}
