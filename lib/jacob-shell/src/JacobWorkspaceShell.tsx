import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ChevronDown, Menu, X } from "lucide-react";
import { JacobIdentity } from "@workspace/brand-tokens/JacobIdentity";
import { JACOB_AREAS, JACOB_ENGINEERING_CATALOGUE, JACOB_QUICK_LINKS, canonicalHref, type JacobArea } from "./areas";
import "./jacob-shell.css";

export interface JacobWorkspaceShellProps {
  children: ReactNode;
  currentPath?: string;
  accountLabel?: string;
  onSignOut?: () => void;
  onSignIn?: () => void;
  /** Presentation & online-agent preference. Does not change routes or access controls. */
  agent?: "jacob" | "jill" | "gp";
  agentArtwork?: string;
  gpArtwork?: string;
  onAgentChange?: (agent: "jacob" | "jill" | "gp") => void;
}

const ALL_AREAS: readonly JacobArea[] = [...JACOB_AREAS, ...JACOB_ENGINEERING_CATALOGUE];

function isActive(href: string, path: string) {
  const base = canonicalHref(href);
  return path === base || (base !== "/" && path.startsWith(base + "/"));
}
function bestMatch(rawPath: string): string | null {
  const path = canonicalHref(rawPath);
  let best: string | null = null;
  for (const l of [...JACOB_QUICK_LINKS, ...ALL_AREAS.flatMap(a => a.links)]) {
    if (isActive(l.href, path) && (!best || canonicalHref(l.href).length > canonicalHref(best).length)) best = l.href;
  }
  return best;
}
const slug = (href: string) => canonicalHref(href).replace(/\W+/g, "-").replace(/^-|-$/g, "") || "root";

export function JacobWorkspaceShell({ children, currentPath, accountLabel, onSignOut, onSignIn, agent = "jacob", agentArtwork, gpArtwork, onAgentChange }: JacobWorkspaceShellProps) {
  const agentName = agent === "gp" ? "GP" : agent === "jill" ? "Jill" : "Jacob";
  const [location] = useLocation();
  const path = currentPath ?? location;
  const activeHref = bestMatch(path);
  const activeArea = ALL_AREAS.find((a) => a.links.some((l) => l.href === activeHref))?.id;
  const activeTop = activeArea?.startsWith("catalogue-") ? "engineering" : activeArea;
  const [open, setOpen] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => { setDrawer(false); setOpen(null); }, [path]);
  useEffect(() => {
    if (!drawer && !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (open) { const id = open; setOpen(null); document.getElementById(`jws-head-${id}`)?.focus(); }
      else { setDrawer(false); toggleRef.current?.focus(); }
    };
    const onDown = (e: PointerEvent) => { if (open && !drawer && navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [drawer, open]);

  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  const linkList = (area: JacobArea) => (
    <ul className="jws-menu__links" role="list">
      {area.links.map((l) => (
        <li key={l.href}>
          <Link href={l.href} className="jws-link" aria-current={l.href === activeHref ? "page" : undefined}
            title={l.description} data-testid={`link-area-${area.id}-${slug(l.href)}`}>{l.label}</Link>
        </li>
      ))}
    </ul>
  );

  const menu = (id: string, label: string, body: ReactNode, wide = false) => (
    <li key={id} className="jws-menu" data-active={activeTop === id || undefined}>
      <button type="button" id={`jws-head-${id}`} className="jws-menu__head" aria-expanded={open === id} aria-controls={`jws-area-${id}`}
        onClick={() => toggle(id)} data-testid={`button-area-${id}`}>
        <span>{label}</span><ChevronDown size={15} aria-hidden="true" className="jws-menu__chev" />
      </button>
      <div id={`jws-area-${id}`} className={`jws-menu__panel${wide ? " jws-menu__panel--wide" : ""}`} hidden={open !== id}>{body}</div>
    </li>
  );

  return (
    <div className="jws" data-agent={agent} data-drawer={drawer ? "open" : "closed"} data-testid="jacob-shell">
      <a className="jws-skip" href="#jws-content">Skip to content</a>
      <header className="jws-top">
        <div className="jws-top__inner">
          <Link href="/jacob" className="jws-brand" data-testid="link-jacob-home">
            {agent === "jill"
              ? agentArtwork ? <img src={agentArtwork} alt="" aria-hidden="true" className="jws-brand__mark jws-agent-art" /> : <span aria-hidden="true">J</span>
              : agent === "gp"
                ? gpArtwork
                  ? <img src={gpArtwork} alt="" aria-hidden="true" className="jws-brand__mark jws-agent-art" data-testid="img-gp-identity-bar" />
                  : (
                    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className="jws-brand__mark jws-agent-art" data-testid="img-gp-identity-bar">
                      <circle cx="20" cy="20" r="18" fill="#062230" stroke="#5ceeff" strokeWidth="1.6" />
                      <path d="M11 23h17a4.5 4.5 0 0 0 .5-8.95A6.8 6.8 0 0 0 14.8 12.5 5.2 5.2 0 0 0 11 23Z" fill="#0b364a" stroke="#7ef3ff" strokeWidth="1.3" strokeLinejoin="round" />
                      <path d="M13 28h4l2-3.5 2.5 5.5 2.5-4.5 2 2.5h3" stroke="#5ceeff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )
                : <JacobIdentity size="2.5rem" className="jws-brand__mark" data-testid="img-jacob-identity-bar" />}
            <span><strong>{agentName}</strong><small>Guardian Posse <span>Software</span></small></span>
          </Link>
          <button ref={toggleRef} type="button" className="jws-toggle" aria-expanded={drawer} aria-controls="jws-rail"
            onClick={() => setDrawer((d) => !d)} data-testid="button-jacob-menu">
            {drawer ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            <span className="jws-sr">{drawer ? "Close navigation" : "Open navigation"}</span>
          </button>
          <nav id="jws-rail" ref={navRef} className="jws-nav" aria-label={`${agentName} workspace`}>
            <button type="button" className="jws-drawer-close" data-testid="button-jacob-close-menu"
              onClick={() => { setDrawer(false); setOpen(null); toggleRef.current?.focus(); }}>
              <X size={18} aria-hidden="true" /> Close menu
            </button>
            <ul className="jws-menus" role="list">
              {JACOB_QUICK_LINKS.map(l => (
                <li key={l.href} className="jws-menu" data-active={l.href === activeHref || undefined}>
                  <Link href={l.href} className="jws-menu__head jws-quick-link" title={l.description}
                    aria-current={l.href === activeHref ? "page" : undefined}
                    data-testid={`link-quick-${slug(l.href)}`}
                    onClick={() => { setDrawer(false); setOpen(null); }}>{l.label}</Link>
                </li>
              ))}
              {JACOB_AREAS.map((area) => menu(area.id, area.label, area.id === "engineering" ? (
                <>
                <div className="jws-engineering-core">{linkList(area)}</div>
                <div className="jws-catalogue" aria-label="Engineering catalogue">
                  {JACOB_ENGINEERING_CATALOGUE.map((a) => (
                    <section key={a.id} aria-labelledby={`jws-cat-${a.id}`}>
                      <h2 id={`jws-cat-${a.id}`} className="jws-catalogue__title">{a.label}</h2>
                      {linkList(a)}
                    </section>
                  ))}
                </div>
                </>
              ) : linkList(area), area.id === "engineering"))}
            </ul>
            <div className="jws-identity">
              {onAgentChange && <label className="jws-agent-picker">Agent
                <select
                  aria-label="Choose your agent"
                  value={agent}
                  onChange={(event) => {
                    const val = event.target.value;
                    onAgentChange(val === "jill" ? "jill" : val === "gp" ? "gp" : "jacob");
                  }}
                >
                  <option value="jacob">Jacob</option>
                  <option value="jill">Jill</option>
                  <option value="gp">GP (Cloud)</option>
                </select>
              </label>}
              <Link href="/jacob/tools" className="jws-cta" data-testid="link-jacob-all-tools">All tools & controls</Link>
              {accountLabel && <p className="jws-account" data-testid="text-jacob-account">{accountLabel}</p>}
              {onSignOut && <button type="button" className="jws-plain" onClick={onSignOut} data-testid="button-jacob-sign-out">Sign out</button>}
              {onSignIn && <button type="button" className="jws-plain" onClick={onSignIn} data-testid="button-jacob-sign-in">Sign in</button>}
              <a className="jws-plain jws-legal" href="/legal" data-testid="link-jacob-legal">Terms & privacy</a>
            </div>
          </nav>
        </div>
      </header>
      {drawer && <button type="button" className="jws-scrim" aria-label="Close navigation" tabIndex={-1} onClick={() => setDrawer(false)} />}

      <div id="jws-content" className="jws-content" tabIndex={-1}>{children}</div>
    </div>
  );
}
