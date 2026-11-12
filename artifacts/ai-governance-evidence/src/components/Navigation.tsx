import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'wouter';
import { Shield, LogIn, LogOut, User, AlertTriangle, ChevronDown, Menu, X, ExternalLink } from 'lucide-react';
import { getToken, clearToken, decodeTokenPayload, tokenSecondsUntilExpiry, hasClerkProviderConfig } from '@/lib/auth';
import SignInModal from './SignInModal';
import { PRIMARY_NAV, SUPPORT_NAV, isActivePath, type NavItem } from './navConfig';

const EXPIRY_WARNING_SECONDS = 3 * 24 * 60 * 60;

function SupportMenu({ location }: { location: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  useEffect(() => setOpen(false), [location]);
  const active = SUPPORT_NAV.some(s => s.items.some(i => !i.external && isActivePath(location, i.href)));
  return (
    <div ref={ref} className="relative">
      <button
        data-testid="button-support-menu"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={`flex items-center gap-1.5 px-3 py-2 rounded text-sm transition-all ${active || open ? 'text-foreground bg-muted/50' : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'}`}
      >
        Reference
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-[22rem] rounded-xl border border-border/70 bg-background/95 backdrop-blur-xl shadow-2xl shadow-black/30 p-3 grid grid-cols-2 gap-x-4">
          {SUPPORT_NAV.map(group => (
            <div key={group.title} className={group.title === 'Frameworks' ? 'row-span-2' : ''}>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 px-2 pt-1 pb-1.5">{group.title}</p>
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
  const [location, setLocation] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const clerkEnabled = hasClerkProviderConfig(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
  const openSignIn = () => {
    if (clerkEnabled) setLocation('/sign-in');
    else setModalOpen(true);
  };
  const [token, setToken_] = useState<string | null>(getToken);
  const [mobileOpen, setMobileOpen] = useState(false);

  function syncToken() { setToken_(getToken()); }
  useEffect(() => {
    syncToken();
    window.addEventListener('gp-auth-changed', syncToken);
    return () => window.removeEventListener('gp-auth-changed', syncToken);
  }, []);
  useEffect(() => { setMobileOpen(false); }, [location]);

  const payload = token ? decodeTokenPayload(token) : null;
  const email = payload?.email ?? null;
  const isAdmin = payload?.isAdmin ?? false;
  const secs = token ? tokenSecondsUntilExpiry(token) : null;
  const showExpiryWarning = secs !== null && secs > 0 && secs < EXPIRY_WARNING_SECONDS;
  const days = secs !== null ? Math.ceil(secs / 86400) : null;

  const search = typeof window !== 'undefined' ? window.location.search : '';
  const primaryActive = (item: NavItem) => {
    const isConn = item.href.includes('tab=connections');
    if (item.href.startsWith('/evidence-collection-center')) {
      const onConn = /[?&]tab=connections/.test(search);
      return isActivePath(location, item.href) && (isConn ? onConn : !onConn);
    }
    return isActivePath(location, item.href);
  };

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/85 backdrop-blur-xl" aria-label="Main">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <Link href="/" className="flex items-center gap-3 group shrink-0" data-testid="link-brand">
              <Shield className="w-6 h-6 text-primary transition-transform group-hover:scale-110" />
              <div className="flex flex-col leading-tight">
                <span className="text-sm font-semibold tracking-tight text-foreground">Guardian Posse<sup className="text-[10px]">®</sup></span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-mono">Evidence Collection</span>
              </div>
            </Link>

            <div className="hidden md:flex items-center gap-0.5 ml-auto mr-2">
              {PRIMARY_NAV.map(item => (
                <Link
                  key={item.href}
                  href={item.href}
                  data-testid={`link-nav-${item.label}`}
                  className={`px-3 py-2 rounded text-sm font-medium transition-all whitespace-nowrap ${primaryActive(item) ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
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
                  <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded border border-border/50 bg-muted/30">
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
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-all">
                  <LogIn className="w-3.5 h-3.5" />Sign in
                </button>
              )}
              <button onClick={() => setMobileOpen(o => !o)} aria-label="Open menu" aria-expanded={mobileOpen} data-testid="button-mobile-menu"
                className={`md:hidden p-2 rounded transition-all ${mobileOpen ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {mobileOpen && (
        <div className="md:hidden fixed top-16 left-0 right-0 z-40 border-b border-border/50 bg-background/95 backdrop-blur-xl shadow-2xl shadow-black/30 max-h-[calc(100dvh-4rem)] overflow-y-auto">
          <div className="p-3 space-y-1">
            {email && <p className="px-3 pb-2 text-[11px] font-mono text-muted-foreground truncate">{email}</p>}
            {PRIMARY_NAV.map(item => (
              <Link key={item.href} href={item.href}
                className={`block px-3 py-3 rounded-lg transition-all ${primaryActive(item) ? 'text-primary bg-primary/10' : 'text-foreground hover:bg-muted/50'}`}>
                <span className="block text-sm font-medium">{item.label}</span>
                {item.hint && <span className="block text-xs text-muted-foreground">{item.hint}</span>}
              </Link>
            ))}
            {SUPPORT_NAV.map(group => (
              <div key={group.title} className="pt-2">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 px-3 pb-1">{group.title}</p>
                {group.items.map(item => <SupportLink key={item.href} item={item} location={location} />)}
              </div>
            ))}
          </div>
        </div>
      )}

      {showExpiryWarning && (
        <div className="fixed top-16 left-0 right-0 z-40 flex items-center justify-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 text-amber-400 text-xs font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Your admin session expires in <strong>{days === 1 ? '1 day' : `${days} days`}</strong>. Sign in again to stay authenticated.</span>
          <button onClick={openSignIn} className="ml-2 underline underline-offset-2 hover:text-amber-300 transition-colors">Re-authenticate</button>
        </div>
      )}

      {!clerkEnabled && <SignInModal open={modalOpen} onClose={() => { setModalOpen(false); syncToken(); }} />}
    </>
  );
}
