import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'wouter';
import {
  Shield, FileText, Info, Package, LayoutDashboard, Database,
  LogIn, LogOut, User, AlertTriangle, Zap, Radio,
  ChevronDown, ShieldCheck, Activity, BookOpen, ExternalLink,
  FileCheck2, Network, Radiation,
} from 'lucide-react';
import { getToken, clearToken, decodeTokenPayload, tokenSecondsUntilExpiry } from '@/lib/auth';
import SignInModal from './SignInModal';

const EXPIRY_WARNING_SECONDS = 3 * 24 * 60 * 60; // 3 days

/* ── Compliance Frameworks dropdown ─────────────────────────────────────
   Cross-links to guardian-qs compliance pages and local evidence pages.
   These live at /guardian-qs/... in the same deployment origin.         */
const COMPLIANCE_ITEMS = [
  { label: 'CMMC L2 Evidence Hub',   href: '/guardian-qs/cmmc-evidence',    icon: ShieldCheck, external: true },
  { label: 'CMMC Posture Monitor',   href: '/guardian-qs/cmmc-monitor',      icon: Activity,   external: true },
  { label: 'Evidence Collection',    href: '/collect',                        icon: Zap,        external: false },
  { label: 'Collection Center',      href: '/evidence-collection-center',     icon: FileCheck2, external: false },
  { label: 'Evidence Relay',         href: '/guardian-qs/evidence-relay',     icon: Radio,      external: true },
  { label: 'Evidence Packages',      href: '/packages',                       icon: Package,    external: false },
  { label: 'Relay Packs',            href: '/packs',                          icon: FileCheck2, external: false },
  { label: 'SpiderClaw Compliance',  href: '/guardian-qs/zeroclaw-compliance',icon: Network,    external: true },
  { label: 'KEV Catalog',            href: '/guardian-qs/kev-catalog',        icon: Database,   external: true },
  { label: 'Verticals',              href: '/verticals',                      icon: FileText,   external: false },
];

const FRAMEWORK_ITEMS = [
  { label: 'Control Registry',       href: '/registry',                       icon: Database,   external: false },
  { label: 'CMMC Primitives',        href: '/primitives',                     icon: Shield,     external: false },
  { label: 'FedRAMP Mapping',        href: '/registry?tab=fedramp',           icon: ShieldCheck,external: false },
  { label: 'NERC CIP Evidence',      href: '/registry?tab=nerc',              icon: Radiation,  external: false },
  { label: 'NIST AI RMF',            href: '/registry?tab=nist-ai',           icon: BookOpen,   external: false },
];

interface DropdownMenuProps {
  label: string;
  items: { label: string; href: string; icon: React.ElementType; external?: boolean }[];
  isAnyActive: boolean;
}

function DropdownMenu({ label, items, isAnyActive }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className={`flex items-center gap-1.5 px-4 py-2 rounded text-sm font-medium transition-all ${
          isAnyActive || open
            ? 'text-primary bg-primary/10'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
        }`}
      >
        {label}
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 z-50 w-60 rounded-xl border border-border/70 bg-background/95 backdrop-blur-xl shadow-2xl shadow-black/30">
          <div className="p-1">
            {items.map(item => {
              const Icon = item.icon;
              return item.external ? (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all group"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                  <span className="flex-1">{item.label}</span>
                  <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity" />
                </a>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all group"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                  <span className="flex-1">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Navigation() {
  const [location] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const [token, setToken_] = useState<string | null>(null);

  function syncToken() { setToken_(getToken()); }

  useEffect(() => {
    syncToken();
    window.addEventListener('gp-auth-changed', syncToken);
    return () => window.removeEventListener('gp-auth-changed', syncToken);
  }, []);

  const payload = token ? decodeTokenPayload(token) : null;
  const email = payload?.email ?? null;
  const isAdmin = payload?.isAdmin ?? false;

  const secondsUntilExpiry = token ? tokenSecondsUntilExpiry(token) : null;
  const showExpiryWarning = secondsUntilExpiry !== null && secondsUntilExpiry > 0 && secondsUntilExpiry < EXPIRY_WARNING_SECONDS;
  const daysUntilExpiry = secondsUntilExpiry !== null ? Math.ceil(secondsUntilExpiry / 86400) : null;

  // Top-level flat nav items
  const flatItems = [
    { href: '/',          label: 'Evidence',   icon: Shield },
    { href: '/dashboard', label: 'Dashboard',  icon: LayoutDashboard },
    { href: '/about',     label: 'About',      icon: Info },
  ];

  const complianceActive = COMPLIANCE_ITEMS.some(i => !i.external && location.startsWith(i.href));
  const frameworkActive  = FRAMEWORK_ITEMS.some(i => location.startsWith(i.href));

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">

            {/* Brand */}
            <Link href="/" className="flex items-center gap-3 group shrink-0">
              <Shield className="w-6 h-6 text-primary transition-transform group-hover:scale-110" />
              <div className="flex flex-col">
                <span className="text-sm font-semibold tracking-tight text-foreground">
                  Guardian Posse<sup className="text-[10px]">®</sup>
                </span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-mono">
                  AI Governance Evidence
                </span>
              </div>
            </Link>

            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-0.5">
              {flatItems.map(item => {
                const Icon = item.icon;
                const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2 px-4 py-2 rounded text-sm font-medium transition-all ${
                      isActive ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}

              {/* Frameworks dropdown */}
              <DropdownMenu label="Frameworks" items={FRAMEWORK_ITEMS} isAnyActive={frameworkActive} />

              {/* Compliance Tools dropdown */}
              <DropdownMenu label="Compliance Tools" items={COMPLIANCE_ITEMS} isAnyActive={complianceActive} />
            </div>

            {/* Auth section */}
            <div className="flex items-center gap-2">
              {token && email ? (
                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded border border-border/50 bg-muted/30">
                    <User className="w-3 h-3 text-muted-foreground/70" />
                    <span className="text-[10px] font-mono text-muted-foreground max-w-[140px] truncate">{email}</span>
                    {isAdmin && (
                      <span className="text-[9px] font-mono text-primary bg-primary/10 border border-primary/20 px-1 rounded">admin</span>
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

              {/* Mobile icon nav */}
              <div className="md:hidden flex items-center gap-1">
                {flatItems.map(item => {
                  const Icon = item.icon;
                  const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`p-2 rounded transition-all ${
                        isActive ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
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
            <strong>{daysUntilExpiry === 1 ? '1 day' : `${daysUntilExpiry} days`}</strong>.
            Sign in again to stay authenticated.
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
