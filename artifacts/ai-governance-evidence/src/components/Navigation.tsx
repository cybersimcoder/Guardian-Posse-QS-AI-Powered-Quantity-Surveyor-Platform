import { useState, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { Shield, FileText, Info, Package, LayoutDashboard, Database, LogIn, LogOut, User, AlertTriangle, Zap, Radio } from 'lucide-react';
import { getToken, clearToken, decodeTokenPayload, tokenSecondsUntilExpiry } from '@/lib/auth';
import SignInModal from './SignInModal';

const EXPIRY_WARNING_SECONDS = 3 * 24 * 60 * 60; // 3 days

export default function Navigation() {
  const [location] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const [token, setToken_] = useState<string | null>(null);

  // Sync token state whenever the modal closes or the auth event fires
  function syncToken() {
    setToken_(getToken());
  }

  useEffect(() => {
    syncToken();
    window.addEventListener('gp-auth-changed', syncToken);
    return () => window.removeEventListener('gp-auth-changed', syncToken);
  }, []);

  const payload = token ? decodeTokenPayload(token) : null;
  const email = payload?.email ?? null;
  const isAdmin = payload?.isAdmin ?? false;

  // Compute days until expiry for the warning banner
  const secondsUntilExpiry = token ? tokenSecondsUntilExpiry(token) : null;
  const showExpiryWarning =
    secondsUntilExpiry !== null &&
    secondsUntilExpiry > 0 &&
    secondsUntilExpiry < EXPIRY_WARNING_SECONDS;
  const daysUntilExpiry =
    secondsUntilExpiry !== null ? Math.ceil(secondsUntilExpiry / 86400) : null;

  const navItems = [
    { href: '/',          label: 'Evidence',  icon: Shield },
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/registry',  label: 'Registry',  icon: Database },
    { href: '/packages',  label: 'Packages',  icon: Package },
    { href: '/collect',   label: 'Collect',   icon: Zap },
    { href: '/packs',     label: 'Packs',     icon: Radio },
    { href: '/verticals', label: 'Verticals', icon: FileText },
    { href: '/about',     label: 'About',     icon: Info },
  ];

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center gap-3 group shrink-0">
              <Shield className="w-6 h-6 text-primary transition-transform group-hover:scale-110" />
              <div className="flex flex-col">
                <span className="text-sm font-semibold tracking-tight text-foreground">
                  Guardian Posse<sup className="text-[10px]">®</sup>
                </span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-mono">
                  AI Governance
                </span>
              </div>
            </Link>

            <div className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2 px-4 py-2 rounded text-sm font-medium transition-all ${
                      isActive
                        ? 'text-primary bg-primary/10'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>

            {/* Auth section */}
            <div className="flex items-center gap-2">
              {token && email ? (
                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded border border-border/50 bg-muted/30">
                    <User className="w-3 h-3 text-muted-foreground/70" />
                    <span className="text-[10px] font-mono text-muted-foreground max-w-[140px] truncate">{email}</span>
                    {isAdmin && (
                      <span className="text-[9px] font-mono text-primary bg-primary/10 border border-primary/20 px-1 rounded">
                        admin
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => clearToken()}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground border border-border/50 rounded hover:bg-muted/40 hover:text-foreground transition-all"
                    title="Sign out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sign out</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-all"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in
                </button>
              )}

              {/* Mobile nav icons */}
              <div className="md:hidden flex items-center gap-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`p-2 rounded transition-all ${
                        isActive
                          ? 'text-primary bg-primary/10'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Token-expiry warning banner */}
      {showExpiryWarning && (
        <div className="fixed top-16 left-0 right-0 z-40 flex items-center justify-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 text-amber-400 text-xs font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            Your admin session expires in{' '}
            <strong>
              {daysUntilExpiry === 1 ? '1 day' : `${daysUntilExpiry} days`}
            </strong>
            . Sign in again to stay authenticated.
          </span>
          <button
            onClick={() => setModalOpen(true)}
            className="ml-2 underline underline-offset-2 hover:text-amber-300 transition-colors"
          >
            Re-authenticate
          </button>
        </div>
      )}

      <SignInModal open={modalOpen} onClose={() => { setModalOpen(false); syncToken(); }} />
    </>
  );
}
