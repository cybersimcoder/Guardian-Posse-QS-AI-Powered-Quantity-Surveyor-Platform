import { useState, useEffect, useRef, useCallback } from 'react';
import { JacobToolNavigation } from '@workspace/jacob-shell';
import { useUser, useClerk } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import BreadcrumbBar from '@/components/BreadcrumbBar';
import { Menu, X, ChevronDown, ArrowUpRight } from 'lucide-react';
import { GRID_NAV, type GridNavItem } from '@/components/grid-nav';
import { GridSiblingLink } from '@/components/GridSiblingLink';

function ClerkHeader() {
  const { isSignedIn } = useUser();
  const { openSignIn, openSignUp } = useClerk();
  return <HeaderView isSignedIn={!!isSignedIn} openSignIn={() => openSignIn()}
    openSignUp={() => openSignUp()} localIdentity={false} />;
}

/** Local navigation does not require a Clerk provider or assert an authenticated identity. */
export function Header(props: { clerkEnabled?: boolean }) {
  return <JacobToolNavigation label="Grid"><LegacyHeader {...props} /></JacobToolNavigation>;
}

function LegacyHeader({ clerkEnabled = false }: { clerkEnabled?: boolean }) {
  if (clerkEnabled) return <ClerkHeader />;
  const account = () => window.location.assign(`${import.meta.env.BASE_URL}platform-login`);
  const setup = () => window.location.assign(`${import.meta.env.BASE_URL}platform-setup`);
  return <HeaderView isSignedIn={false} openSignIn={account} openSignUp={setup} localIdentity />;
}

function NavLink({ item, onNavigate, className, children }: {
  item: GridNavItem; onNavigate: () => void; className: string; children: React.ReactNode;
}) {
  if (item.external) {
    return <a href={item.href} onClick={onNavigate} className={className} data-testid={`link-nav-${item.href.slice(1).replace(/\//g, '-')}`}>{children}</a>;
  }
  if (item.sibling) {
    return <GridSiblingLink href={item.href} onClick={onNavigate} className={className} data-testid={`link-nav-${item.href.slice(1)}`}>{children}</GridSiblingLink>;
  }
  return <Link href={item.href} onClick={onNavigate} className={className} data-testid={`link-nav-${item.href.slice(1).replace(/\//g, '-')}`}>{children}</Link>;
}

function ItemBody({ item }: { item: GridNavItem }) {
  return (
    <>
      <span className="gw-link-title flex items-center gap-1.5 text-[0.85rem]">
        {item.label}
        {item.sibling && <ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-label="opens Guardian QS" />}
        {item.external && <ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-label="opens the Evidence app" />}
      </span>
      <span className="block text-[0.78rem] leading-snug text-muted-foreground mt-0.5">{item.desc}</span>
    </>
  );
}

function HeaderView({ isSignedIn, openSignIn, openSignUp, localIdentity }: {
  isSignedIn: boolean;
  openSignIn: (options?: object) => void;
  openSignUp: (options?: object) => void;
  localIdentity: boolean;
}) {
  const [location] = useLocation();
  const [open, setOpen] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  const closeAll = useCallback(() => { setOpen(null); setMobileOpen(false); }, []);
  useEffect(() => { closeAll(); }, [location, closeAll]);

  // Outside click + Escape for desktop disclosures
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!navRef.current?.contains(e.target as Node)) setOpen(null); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { const id = open; setOpen(null); triggerRefs.current[id]?.focus(); }
    };
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // Mobile drawer: focus, Escape, scroll lock
  useEffect(() => {
    if (!mobileOpen) return;
    mobileCloseRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMobileOpen(false); mobileTriggerRef.current?.focus(); }
      if (e.key === 'Tab') {
        const controls = mobileDrawerRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
        if (!controls?.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [mobileOpen]);

  const isActive = (hrefs: string[]) => hrefs.some(h => location === h || location.startsWith(h + '/'));

  return (
    <>
      <header className="gp-qs-brand fixed top-0 left-0 right-0 z-50 border-b border-[hsl(var(--gp-forest-border))] bg-[hsl(var(--gp-forest-base)/0.94)] backdrop-blur-md">
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[hsl(var(--gp-forest-gold)/0.55)] pointer-events-none" aria-hidden="true" data-testid="header-green-rule" />
        <a href="#grid-content" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-2 focus:z-[60] gw-btn gw-btn-gold">Skip to content</a>

        <div className="relative mx-auto max-w-[76rem] px-4 sm:px-6">
          {/* Identity strip */}
          <div className="hidden md:flex items-center justify-between h-8 text-[0.72rem] text-muted-foreground border-b border-[hsl(var(--gp-forest-border)/0.5)]">
            <a href="https://guardianposse.com" className="gw-focus hover:text-[hsl(var(--gp-forest-gold))] transition-colors" data-testid="link-guardianposse-com">
              guardianposse.com
            </a>
            <GridSiblingLink href="/" showAddressHint={false} className="gw-focus hover:text-[hsl(var(--gp-forest-gold))] transition-colors" data-testid="link-guardian-qs">
              Guardian QS Hub
            </GridSiblingLink>
          </div>

          <div className="h-16 flex items-center justify-between gap-4">
            <Link href="/" className="gw-focus flex items-center gap-2.5 shrink-0 rounded-md" data-testid="link-grid-home" aria-label="Guardian Posse Grid home">
              <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="Guardian Posse" className="w-9 h-9 object-contain" />
              <span className="leading-none">
                <span className="gw-display block text-[1.35rem] text-foreground" data-testid="text-gp-wordmark">
                  Guardian Posse <span className="text-[hsl(var(--gp-forest-gold))]">Grid</span>
                </span>
                <span className="block text-[0.68rem] tracking-[0.12em] uppercase text-[hsl(var(--gp-forest-mint))] mt-1">Operator workspace</span>
              </span>
            </Link>

            <nav ref={navRef} aria-label="Grid" className="hidden xl:flex items-center gap-1">
              {GRID_NAV.map(group => {
                const expanded = open === group.id;
                const active = group.id === 'command' ? location === '/' : isActive(group.items.filter(i => !i.sibling && !i.external).map(i => i.href));
                return (
                  <div key={group.id} className="relative">
                    <button
                      ref={el => { triggerRefs.current[group.id] = el; }}
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`nav-panel-${group.id}`}
                      onClick={() => setOpen(expanded ? null : group.id)}
                      className={`gw-focus inline-flex items-center gap-1 h-10 px-3 rounded-md text-[0.82rem] font-medium transition-colors ${
                        active || expanded ? 'text-[hsl(var(--gp-forest-gold))] bg-[hsl(var(--gp-forest-muted)/0.6)]' : 'text-foreground/85 hover:text-foreground hover:bg-[hsl(var(--gp-forest-muted)/0.45)]'}`}
                      data-testid={`button-nav-${group.id}`}
                    >
                      {group.label}
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                    {expanded && (
                      <div id={`nav-panel-${group.id}`} className="absolute right-0 top-full mt-2 w-[22rem] gw-panel shadow-[0_18px_40px_-12px_hsl(152_60%_2%/0.8)] p-2 z-50">
                        <p className="px-3 pt-2 pb-2 text-[0.75rem] text-muted-foreground border-b border-[hsl(var(--gp-forest-border)/0.6)] mb-1">{group.summary}</p>
                        <ul>
                          {group.items.map(item => (
                            <li key={item.href}>
                              <NavLink item={item} onNavigate={() => setOpen(null)} className="gw-link"><ItemBody item={item} /></NavLink>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
              <span className="w-px h-6 bg-[hsl(var(--gp-forest-border))] mx-2" aria-hidden="true" />
              <Link href="/contact" className="gw-focus h-10 inline-flex items-center px-3 rounded-md text-[0.82rem] font-medium text-foreground/85 hover:text-foreground" data-testid="link-contact">Contact</Link>
              {!isSignedIn && (
                <>
                  <button type="button" onClick={() => openSignIn({})} className="gw-focus h-10 px-3 rounded-md text-[0.82rem] font-medium text-foreground/85 hover:text-foreground" data-testid="button-sign-in">
                    {localIdentity ? 'Local account' : 'Sign in'}
                  </button>
                  <button type="button" onClick={() => openSignUp({})} className="gw-btn gw-btn-gold !min-h-[2.5rem] !text-[0.82rem]" data-testid="button-sign-up">
                    {localIdentity ? 'Account setup' : 'Sign up'}
                  </button>
                </>
              )}
            </nav>

            <button
              ref={mobileTriggerRef}
              type="button"
              className="gw-focus xl:hidden inline-flex items-center justify-center w-11 h-11 rounded-md border border-[hsl(var(--gp-forest-border))] text-foreground"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="grid-nav-drawer"
              onClick={() => setMobileOpen(true)}
              data-testid="button-mobile-menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>

          <BreadcrumbBar />
        </div>
      </header>

      {mobileOpen && (
        <div ref={mobileDrawerRef} id="grid-nav-drawer" role="dialog" aria-modal="true" aria-label="Grid navigation"
          className="gp-qs-brand gw-stage fixed inset-0 z-[100] flex flex-col overflow-y-auto">
          <div className="flex items-center justify-between h-16 px-4 border-b border-[hsl(var(--gp-forest-border))] shrink-0">
            <span className="gw-display text-xl">Guardian Posse <span className="text-[hsl(var(--gp-forest-gold))]">Grid</span></span>
            <button ref={mobileCloseRef} type="button" aria-label="Close navigation menu" onClick={() => { setMobileOpen(false); mobileTriggerRef.current?.focus(); }}
              className="gw-focus inline-flex items-center justify-center w-11 h-11 rounded-md border border-[hsl(var(--gp-forest-border))]" data-testid="button-mobile-close">
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav aria-label="Grid" className="px-4 py-4 space-y-5">
            {GRID_NAV.map(group => (
              <section key={group.id} aria-labelledby={`m-${group.id}`}>
                <h2 id={`m-${group.id}`} className="gw-eyebrow mb-1 px-1">{group.label}</h2>
                <ul className="gw-panel p-1">
                  {group.items.map(item => (
                    <li key={item.href}>
                      <NavLink item={item} onNavigate={() => setMobileOpen(false)} className="gw-link"><ItemBody item={item} /></NavLink>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link href="/contact" onClick={() => setMobileOpen(false)} className="gw-btn gw-btn-line">Contact</Link>
              <a href="https://guardianposse.com" className="gw-btn gw-btn-line">guardianposse.com</a>
            </div>
            {!isSignedIn && (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setMobileOpen(false); openSignIn({}); }} className="gw-btn gw-btn-line">
                  {localIdentity ? 'Local account' : 'Sign in'}
                </button>
                <button type="button" onClick={() => { setMobileOpen(false); openSignUp({}); }} className="gw-btn gw-btn-gold">
                  {localIdentity ? 'Account setup' : 'Sign up'}
                </button>
              </div>
            )}
          </nav>
        </div>
      )}
    </>
  );
}
