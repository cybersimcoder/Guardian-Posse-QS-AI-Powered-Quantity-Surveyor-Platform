import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Search, Menu, X, LogOut, ArrowUpRight } from "lucide-react";
import { useClerk } from "@clerk/react";
import { TalentScoutLogo } from "@/components/Logo";
import { RecruitingNav } from "@/components/RecruitingNav";
import { JacobGuide } from "@/components/JacobGuide";
import { useSession, clearSession } from "@/lib/auth";
import { useAppTheme } from "@/lib/theme";
import { recruitingNavigation } from "./recruitingNavigation";
import "@/styles/jacob.css";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  const session = useSession();
  useAppTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const previousRoute = useRef(location);
  const sections = recruitingNavigation(session?.isAdmin === true);
  const current = sections.flatMap(section => section.items).find(item => location === item.href || location.startsWith(`${item.href}/`));
  const filtered = sections.map(section => ({ ...section, items: section.items.filter(item => item.label.toLowerCase().includes(search.trim().toLowerCase())) })).filter(section => section.items.length);
  const chip = location.startsWith("/app/scouts") ? "scouts" : location.startsWith("/app/reviews") ? "inbox" : location.startsWith("/jobs") ? "board" : undefined;

  useEffect(() => {
    if (previousRoute.current === location) return;
    previousRoute.current = location;
    setMenuOpen(false);
    workspace.current?.focus();
  }, [location]);

  useEffect(() => {
    const media = window.matchMedia?.("(min-width: 681px)");
    const close = () => { if (media?.matches) setMenuOpen(false); };
    media?.addEventListener("change", close);
    return () => media?.removeEventListener("change", close);
  }, []);

  function signOutOfWorkspace() {
    clearSession();
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    void signOut({ redirectUrl: `${base}/sign-in` });
  }

  return <div className="jacob-shell" onKeyDown={event => {
    if (event.key === "Escape" && menuOpen) { setMenuOpen(false); trigger.current?.focus(); }
  }} onFocusCapture={event => {
    if (menuOpen && !trigger.current?.contains(event.target) && !sidebar.current?.contains(event.target)) setMenuOpen(false);
  }}>
    <a className="jacob-skip" href="#jacob-main">Skip to workspace</a>
    <header className="jacob-mobile-head">
      <Link href="/app/morning-brief" className="jacob-brand" aria-label="Jacob Talent Scout home"><TalentScoutLogo /></Link>
      <button ref={trigger} className="jacob-icon-button" aria-controls="jacob-workspace-navigation" aria-expanded={menuOpen} aria-label={menuOpen ? "Close navigation" : "Open navigation"} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
    </header>
    <div className="jacob-layout">
      <aside ref={sidebar} id="jacob-workspace-navigation" className={`jacob-sidebar ${menuOpen ? "is-open" : ""}`} aria-label="Workspace navigation">
        <div className="jacob-brand-wrap"><Link href="/app/morning-brief" className="jacob-brand" aria-label="Jacob Talent Scout home"><TalentScoutLogo /></Link></div>
        <div className="jacob-search"><Search size={16} aria-hidden="true" /><input aria-label="Find a tool" placeholder="Find a tool" value={search} onChange={event => setSearch(event.target.value)} /></div>
        <nav className="jacob-nav" aria-label="Recruiting tools">
          {filtered.map(section => <div className="jacob-nav-group" key={section.section}>
            <p className="jacob-nav-label">{section.section}</p>
            {section.items.map(item => {
              const Icon = item.icon;
              const active = location === item.href || location.startsWith(`${item.href}/`);
              return <Link className={`jacob-nav-item ${active ? "active" : ""}`} href={item.href} key={item.href} aria-current={active ? "page" : undefined} onClick={() => { if (menuOpen) { setMenuOpen(false); requestAnimationFrame(() => workspace.current?.focus()); } }}>
                <Icon size={17} aria-hidden="true" /><span>{item.label}</span>{active && <span className="nav-marker" />}
              </Link>;
            })}
          </div>)}
          {!filtered.length && <p className="jacob-no-results" role="status">No tools match “{search}”.</p>}
        </nav>
        <div className="jacob-sidebar-bottom">
          {session && <div className="jacob-account"><span>Signed in{session.isAdmin ? " · admin" : ""}</span><span title={session.email}>{session.email}</span></div>}
          <Link className="help-link" href="/app/morning-brief">Jacob guide <ArrowUpRight size={15} /></Link>
          <button className="help-link" onClick={signOutOfWorkspace}><LogOut size={16} /> Sign out</button>
          <a href="https://guardianposse.com" className="publisher"><span className="publisher-mark">GP</span><span><b>Guardian Posse</b><small>Published by Guardian Posse, LLC</small></span></a>
        </div>
      </aside>
      {menuOpen && <button className="jacob-mobile-scrim" aria-label="Close navigation" onClick={() => { setMenuOpen(false); trigger.current?.focus(); }} />}
      <main ref={workspace} tabIndex={-1} className="jacob-main" id="jacob-main">
        <div className="jacob-topline"><div className="crumb"><span>Workspace</span><span>/</span><b>{current?.label ?? "Recruiting"}</b></div><Link href="/app/morning-brief" className="jacob-guide-link">Jacob guide</Link></div>
        <div className="jacob-content">
          <JacobGuide key={session?.email ?? "signed-out"} owner={session?.email ?? null} expanded={location === "/app/morning-brief"} route={location} />
          <section className="jacob-operational" aria-label="Recruiting workspace">
            <RecruitingNav current={chip} />
            {children}
          </section>
          <footer className="jacob-footer"><span>Jacob Talent Scout · Guardian Posse, LLC</span><span>SDVOSB · Service-Disabled Veteran-Owned Small Business</span></footer>
        </div>
      </main>
    </div>
  </div>;
}
