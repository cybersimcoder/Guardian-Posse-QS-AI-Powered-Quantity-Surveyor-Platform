import { JacobToolNavigation } from "@workspace/jacob-shell";
import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { LogIn, LogOut, User, AlertTriangle, ChevronDown, Menu, X, ExternalLink } from 'lucide-react';
import { getToken, clearToken, decodeTokenPayload, tokenSecondsUntilExpiry, hasClerkProviderConfig } from '@/lib/auth';
import SignInModal from './SignInModal';
import { PRIMARY_NAV, SUPPORT_NAV, isActivePath, isPrimaryActive, type NavItem } from './navConfig';

const EXPIRY_WARNING_SECONDS = 3 * 24 * 60 * 60;

function SupportMenu({ location }: { location: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  useEffect(() => setOpen(false), [location]);
  const active = SUPPORT_NAV.some(s => s.items.some(i => !i.external && isActivePath(location, i.href)));
  return (
    <div ref={ref} className="relative" onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button
        ref={trigger}
        data-testid="button-support-menu"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={`flex items-center gap-1.5 px-3 py-2 rounded text-sm transition-colors ${active || open ? 'text-foreground bg-sidebar-accent' : 'text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/60'}`}
      >
        Reference
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 max-h-[calc(100dvh-5rem)] overflow-y-auto w-[22rem] rounded-xl border border-sidebar-border bg-sidebar shadow-2xl p-3 grid grid-cols-2 gap-x-4">
          {SUPPORT_NAV.map(group => (
            <div key={group.title} className={group.title === 'Frameworks' ? 'row-span-2' : ''}>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground px-2 pt-1 pb-1.5">{group.title}</p>
              {group.items.map(item => <SupportLink key={item.href} item={item} location={location} />)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SupportLink({ item, location }: { item: NavItem; location: string }) {
  const cls = `flex items-center justify-between gap-2 px-2 py-1.5 rounded text-[13px] transition-colors ${
    !item.external && isActivePath(location, item.href) ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`;
  return item.external
    ? <a href={item.href} className={cls} data-testid={`link-support-${item.label}`}>{item.label}<ExternalLink className="w-3 h-3 opacity-50" /></a>
    : <Link href={item.href} className={cls} data-testid={`link-support-${item.label}`}>{item.label}</Link>;
}

export default function Navigation() {
  return <JacobToolNavigation label="Compliance evidence"><LegacyNavigation /></JacobToolNavigation>;
}

function LegacyNavigation() {
  const [location, setLocation] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const clerkEnabled = hasClerkProviderConfig(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
  const openSignIn = () => {
    if (clerkEnabled) setLocation('/sign-in');
    else setModalOpen(true);
  };
  const [token, setToken_] = useState<string | null>(getToken);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const search = useSearch();

  function syncToken() { setToken_(getToken()); }
  useEffect(() => {
    syncToken();
    window.addEventListener('gp-auth-changed', syncToken);
    return () => window.removeEventListener('gp-auth-changed', syncToken);
  }, []);
  useEffect(() => { setMobileOpen(false); }, [location, search]);

  const payload = token ? decodeTokenPayload(token) : null;
  const email = payload?.email ?? null;
  const isAdmin = payload?.isAdmin ?? false;
  const secs = token ? tokenSecondsUntilExpiry(token) : null;
  const showExpiryWarning = secs !== null && secs > 0 && secs < EXPIRY_WARNING_SECONDS;
  const days = secs !== null ? Math.ceil(secs / 86400) : null;

  const primaryActive = (item: NavItem) => isPrimaryActive(location, search, item.href);

  return (
    <div onKeyDown={event => {
      if (event.key === 'Escape' && mobileOpen) {
        setMobileOpen(false);
        mobileTrigger.current?.focus();
      }
    }}>
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-sidebar-border bg-sidebar text-sidebar-foreground" aria-label="Main">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-2 sm:gap-4">
            <Link href="/start" aria-label="Guardian Posse Evidence — back to start" className="flex items-center gap-2 sm:gap-3 group shrink-0" data-testid="link-brand">
              <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="" className="size-8 sm:size-9 shrink-0 object-contain" />
              <div className="flex flex-col leading-tight">
                <span className="text-sm font-semibold tracking-tight text-foreground">Guardian Posse<sup className="text-[10px]">®</sup></span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-mono">Evidence</span>
              </div>
            </Link>

            <div className="hidden lg:flex items-center gap-0.5 ml-auto">
              {PRIMARY_NAV.map(item => (
                <Link
                  key={item.href}
                  href={item.href}
                  data-testid={`link-nav-${item.label}`}
                  aria-current={primaryActive(item) ? 'location' : undefined}
                  className={`border-b-2 px-2.5 py-2 rounded-t-md text-sm font-medium transition-colors whitespace-nowrap ${primaryActive(item) ? 'border-primary text-primary bg-sidebar-accent' : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/60'}`}
                >
                  {item.label}
                </Link>
              ))}
              <span className="w-px h-5 bg-border/70 mx-1" />
              <SupportMenu location={location} />
            </div>

            <div className="flex items-center gap-2">
              {token && email ? (
                <>
                  <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded border border-border/50 bg-muted/30">
                    <User className="w-3 h-3 text-muted-foreground/70" />
                    <span className="text-[10px] font-mono text-muted-foreground max-w-[140px] truncate">{email}</span>
                    {isAdmin && <span className="text-[9px] font-mono text-primary bg-primary/10 border border-primary/20 px-1 rounded">admin</span>}
                  </div>
                  <button onClick={() => clearToken()} title="Sign out" data-testid="button-sign-out"
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground border border-border/50 rounded hover:bg-muted/40 hover:text-foreground transition-all">
                    <LogOut className="w-3.5 h-3.5" /><span className="hidden sm:inline">Sign out</span>
                  </button>
                </>
              ) : (
                <button onClick={openSignIn} data-testid="button-sign-in"
                  className="flex min-h-10 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors">
                  <LogIn className="w-3.5 h-3.5" />Sign in
                </button>
              )}
              <button ref={mobileTrigger} onClick={() => setMobileOpen(o => !o)} aria-label={mobileOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileOpen} aria-controls={mobileOpen ? 'evidence-mobile-nav' : undefined} data-testid="button-mobile-menu"
                className={`lg:hidden grid size-11 place-items-center rounded-md transition-colors ${mobileOpen ? 'text-primary bg-sidebar-accent' : 'text-foreground hover:bg-sidebar-accent'}`}>
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {mobileOpen && (
        <nav id="evidence-mobile-nav" aria-label="Evidence workflows" className="lg:hidden fixed top-16 left-0 right-0 z-50 border-b border-sidebar-border bg-sidebar shadow-2xl max-h-[calc(100dvh-4rem)] overflow-y-auto">
          <div className="p-3 space-y-1">
            {email && <p className="px-3 pb-2 text-[11px] font-mono text-muted-foreground truncate">{email}</p>}
            {PRIMARY_NAV.map(item => (
              <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                data-testid={`link-mobile-${item.label}`} aria-current={primaryActive(item) ? 'location' : undefined}
                className={`block border-l-2 px-3 py-3 rounded-r-lg transition-colors ${primaryActive(item) ? 'border-primary text-primary bg-sidebar-accent' : 'border-transparent text-foreground hover:bg-sidebar-accent/60'}`}>
                <span className="block text-sm font-medium">{item.label}</span>
                {item.hint && <span className="block text-xs text-muted-foreground">{item.hint}</span>}
              </Link>
            ))}
            {SUPPORT_NAV.map(group => (
              <div key={group.title} className="pt-2">
                <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground px-3 pb-1">{group.title}</p>
                {group.items.map(item => <SupportLink key={item.href} item={item} location={location} />)}
              </div>
            ))}
          </div>
        </nav>
      )}

      {showExpiryWarning && (
        <div className="fixed top-16 left-0 right-0 z-40 flex items-center justify-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 text-amber-400 text-xs font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Your admin session expires in <strong>{days === 1 ? '1 day' : `${days} days`}</strong>. Sign in again to stay authenticated.</span>
          <button onClick={openSignIn} className="ml-2 underline underline-offset-2 hover:text-amber-300 transition-colors">Re-authenticate</button>
        </div>
      )}

      {!clerkEnabled && <SignInModal open={modalOpen} onClose={() => { setModalOpen(false); syncToken(); }} />}
    </div>
  );
}
