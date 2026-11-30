import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ChevronDown, Menu, X } from "lucide-react";
import { JacobIdentity } from "@workspace/brand-tokens/JacobIdentity";
import { JACOB_AREAS } from "./areas";
import "./jacob-shell.css";

export interface JacobWorkspaceShellProps {
  children: ReactNode;
  currentPath?: string;
  accountLabel?: string;
  onSignOut?: () => void;
  onSignIn?: () => void;
}

const stripQuery = (href: string) => href.split("?")[0];
function isActive(href: string, path: string) {
  const base = stripQuery(href);
  return path === base || (base !== "/" && path.startsWith(base + "/"));
}
function bestMatch(path: string): string | null {
  let best: string | null = null;
  for (const a of JACOB_AREAS) for (const l of a.links) {
    if (isActive(l.href, path) && (!best || stripQuery(l.href).length > stripQuery(best).length)) best = l.href;
  }
  return best;
}

export function JacobWorkspaceShell({ children, currentPath, accountLabel, onSignOut, onSignIn }: JacobWorkspaceShellProps) {
  const [location] = useLocation();
  const path = currentPath ?? location;
  const activeHref = bestMatch(path);
  const activeArea = JACOB_AREAS.find((a) => a.links.some((l) => l.href === activeHref))?.id ?? "workspace";
  const [openAreas, setOpenAreas] = useState<Set<string>>(() => new Set([activeArea]));
  const [drawer, setDrawer] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { setOpenAreas((s) => s.has(activeArea) ? s : new Set(s).add(activeArea)); }, [activeArea]);
  useEffect(() => { setDrawer(false); }, [path]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setDrawer(false); toggleRef.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const toggleArea = (id: string) => setOpenAreas((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  return (
    <>
      <div className="jws" data-drawer={drawer ? "open" : "closed"} data-testid="jacob-shell">
        <a className="jws-skip" href="#jws-content">Skip to content</a>
        <header className="jws-bar">
          <button ref={toggleRef} type="button" className="jws-bar__toggle" aria-expanded={drawer} aria-controls="jws-rail"
            onClick={() => setDrawer((d) => !d)} data-testid="button-jacob-menu">
            {drawer ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            <span className="jws-sr">{drawer ? "Close navigation" : "Open navigation"}</span>
          </button>
          <Link href="/jacob" className="jws-brand" data-testid="link-jacob-home"><JacobIdentity size="2.5rem" className="jws-brand__mark" data-testid="img-jacob-identity-bar" /><span>Jacob</span></Link>
        </header>

        <nav id="jws-rail" className="jws-rail" aria-label="Jacob workspace">
          <Link href="/jacob" className="jws-brand jws-brand--rail" data-testid="link-jacob-home-rail">
            <JacobIdentity size="2.5rem" className="jws-brand__mark" data-testid="img-jacob-identity-rail" />
            <span><strong>Jacob</strong><small>Guardian Posse workspace</small></span>
          </Link>
          <div className="jws-areas">
            {JACOB_AREAS.map((area) => {
              const open = openAreas.has(area.id);
              const holdsActive = area.id === activeArea && !!activeHref;
              return (
                <section key={area.id} className="jws-area" data-active={holdsActive || undefined}>
                  <button type="button" className="jws-area__head" aria-expanded={open} aria-controls={`jws-area-${area.id}`}
                    onClick={() => toggleArea(area.id)} data-testid={`button-area-${area.id}`}>
                    <span>{area.label}</span>
                    <ChevronDown size={14} aria-hidden="true" className="jws-area__chev" />
                  </button>
                  <ul id={`jws-area-${area.id}`} className="jws-area__links" hidden={!open} role="list">
                    {area.links.map((l) => {
                      const current = l.href === activeHref;
                      return (
                        <li key={`${area.id}:${l.href}:${l.label}`}>
                          <Link href={l.href} className="jws-link" aria-current={current ? "page" : undefined}
                            title={l.description} data-testid={`link-area-${area.id}-${stripQuery(l.href).replace(/\W+/g, "-").replace(/^-|-$/g, "") || "root"}`}>
                            {l.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          <div className="jws-identity">
            <Link href="/jacob/tools" className="jws-link" data-testid="link-jacob-all-tools">All tools & controls</Link>
            {accountLabel && <p className="jws-account" data-testid="text-jacob-account">{accountLabel}</p>}
            {onSignOut && <button type="button" className="jws-link" onClick={onSignOut} data-testid="button-jacob-sign-out">Sign out</button>}
            {onSignIn && <button type="button" className="jws-link" onClick={onSignIn} data-testid="button-jacob-sign-in">Sign in</button>}
          </div>
        </nav>
        {drawer && <button type="button" className="jws-scrim" aria-label="Close navigation" tabIndex={-1} onClick={() => setDrawer(false)} />}

        <div id="jws-content" className="jws-content" tabIndex={-1}>{children}</div>
      </div>
    </>
  );
}
