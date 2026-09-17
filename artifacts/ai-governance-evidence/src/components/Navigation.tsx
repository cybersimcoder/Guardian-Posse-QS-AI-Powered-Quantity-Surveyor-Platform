import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'wouter';
import {
  Shield, FileText, Info, Package, LayoutDashboard, Database,
  LogIn, LogOut, User, AlertTriangle, Zap, Radio, Lock,
  ChevronDown, ShieldCheck, Activity, BookOpen, ExternalLink,
  FileCheck2, Network, Radiation, Menu, X, TrendingUp, LayoutGrid, Usb,
  Code2, ClipboardCheck,
} from 'lucide-react';
import { getToken, clearToken, decodeTokenPayload, tokenSecondsUntilExpiry } from '@/lib/auth';
import SignInModal from './SignInModal';

const EXPIRY_WARNING_SECONDS = 3 * 24 * 60 * 60; // 3 days

/* ── Compliance Tools dropdown — internal links only ────────────────── */
const COMPLIANCE_ITEMS = [
  { label: 'CUI Enclave',            href: '/cui-enclave',                    icon: Lock,        external: false },
  { label: 'AI Governor Console',    href: '/ai-governor',                    icon: ShieldCheck, external: false },
  { label: 'Connection Fabric',      href: '/connection-fabric',              icon: Network,     external: false },
  { label: 'Live Evidence',          href: '/live-evidence',                  icon: Activity,    external: false },
  { label: 'Agent Activity Ledger',  href: '/agent-activity',                 icon: Database,    external: false },
  { label: 'Buying Triggers',        href: '/buying-triggers',                icon: TrendingUp,  external: false },
  { label: 'CMMC L2 Evidence Workspace', href: '/cmmc-l2',                        icon: ShieldCheck, external: false },
  { label: 'CMMC Monitor',           href: '/cmmc-monitor',                   icon: ShieldCheck, external: false },
  { label: 'Nuclear Compliance',     href: '/nuclear-compliance',             icon: ShieldCheck, external: false },
  { label: 'OTComply Evidence Chain',href: '/collect',                        icon: Zap,         external: false },
  { label: 'Collection Center',      href: '/evidence-collection-center',     icon: FileCheck2,  external: false },
  { label: 'Evidence Packages',      href: '/packages',                       icon: Package,     external: false },
  { label: 'Relay Packs',            href: '/packs',                          icon: FileCheck2,  external: false },
  { label: 'Verticals',              href: '/verticals',                      icon: FileText,    external: false },
  { label: 'CPRE — Gap Analysis',    href: '/gap-analysis',                   icon: TrendingUp,  external: false },
  { label: 'CATOIE — cATO Monitor',  href: '/cato-monitor',                   icon: ShieldCheck, external: false },
  { label: 'ECCL — Chain Custody',   href: '/evidence-provenance',            icon: Activity,    external: false },
  { label: 'CEXR — Executive Report', href: '/executive-report',              icon: FileText,    external: false },
  { label: 'OSCAL SSP Generator',    href: '/oscal-ssp',                      icon: Code2,       external: false },
  { label: 'ARC — Assessment Ready', href: '/assessment-readiness',           icon: ClipboardCheck, external: false },
  { label: 'Report Studio',          href: '/report-studio',                  icon: FileText,    external: false },
  { label: 'Geospatial Integration', href: '/geospatial-integration',         icon: Database,    external: false },
];

/* ── SpiderClaw ecosystem and compliance dropdown ────────────────────── */
const SPIDERCLAW_ITEMS = [
  { label: 'Products catalogue',    href: '/products',                           icon: Package,     external: true },
  { label: 'SpiderClaw Standalone', href: '/guardianposse-grid/spiderclaw-standalone', icon: Shield,  external: true },
  { label: 'Compliance Portal',      href: '/spiderclaw-compliance-portal',   icon: ShieldCheck, external: false },
  { label: 'Compliance Posture Repo',href: '/spiderclaw-compliance-repo',     icon: Database,    external: false },
  { label: 'Evidence Audit Panel',   href: '/compliance-evidence-audit',      icon: FileCheck2,  external: false },
  { label: 'Chain Compliance',       href: '/zeroclaw-compliance',            icon: Activity,    external: false },
  { label: 'Compliance Automation',  href: '/compliance-automation',          icon: Zap,         external: false },
  { label: 'Hak5 Evidence Tools',    href: '/hak5-pentest',                   icon: Usb,         external: false },
];

/* ── Frameworks dropdown — one page per standard ─────────────────────── */
const FRAMEWORK_ITEMS = [
  { label: 'Evidence Hub Center',      href: '/evidence-hub',        icon: LayoutGrid,  external: false },
  { label: 'Framework Operations',     href: '/framework-operations', icon: BookOpen,    external: false },
  { label: 'Compliance Overview',      href: '/compliance-overview', icon: LayoutGrid,  external: false },
  { label: 'CMMC L2 Control Registry', href: '/registry',            icon: Database,    external: false },
  { label: 'CMMC Primitives',          href: '/primitives',          icon: Shield,      external: false },
  { label: 'FedRAMP Moderate',         href: '/fedramp',             icon: ShieldCheck, external: false },
  { label: 'HIPAA Security Rule',      href: '/hipaa',               icon: ShieldCheck, external: false },
  { label: 'NERC CIP',                 href: '/nerc-cip',            icon: Radiation,   external: false },
  { label: 'NIST AI RMF',              href: '/nist-ai-rmf',         icon: BookOpen,    external: false },
  { label: 'NIST SP 800-171 Rev 2',    href: '/nist-800-171',        icon: ShieldCheck, external: false },
  { label: 'PCI DSS 4.0',             href: '/pci-dss',             icon: ShieldCheck, external: false },
  { label: 'ISO/IEC 27001:2022',       href: '/iso-27001',           icon: ShieldCheck, external: false },
  { label: 'SOC 2 Type II',            href: '/soc2',                icon: FileCheck2,  external: false },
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function syncToken() { setToken_(getToken()); }

  useEffect(() => {
    syncToken();
    window.addEventListener('gp-auth-changed', syncToken);
    return () => window.removeEventListener('gp-auth-changed', syncToken);
  }, []);

  // Close mobile menu on route change
  useEffect(() => { setMobileMenuOpen(false); }, [location]);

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

  const complianceActive   = COMPLIANCE_ITEMS.some(i => !i.external && location.startsWith(i.href));
  const frameworkActive    = FRAMEWORK_ITEMS.some(i => location.startsWith(i.href));
  const spiderclawActive   = SPIDERCLAW_ITEMS.some(i => !i.external && location.startsWith(i.href));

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

              {/* SpiderClaw Compliance dropdown (login-required) */}
              <DropdownMenu label="SpiderClaw" items={SPIDERCLAW_ITEMS} isAnyActive={spiderclawActive} />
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
                <button
                  onClick={() => setMobileMenuOpen(o => !o)}
                  className={`p-2 rounded transition-all ${
                    mobileMenuOpen || complianceActive || frameworkActive || spiderclawActive
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                  aria-label="Open menu"
                >
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile menu panel */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed top-16 left-0 right-0 z-40 border-b border-border/50 bg-background/95 backdrop-blur-xl shadow-2xl shadow-black/30 max-h-[calc(100vh-4rem)] overflow-y-auto">
          <div className="p-3 space-y-1">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 px-2 pt-1 pb-2">
              Compliance Tools
            </p>
            {COMPLIANCE_ITEMS.map(item => {
              const Icon = item.icon;
              const isActive = !item.external && (location === item.href || location.startsWith(item.href));
              return item.external ? (
                <a
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all group"
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                  <ExternalLink className="w-3 h-3 opacity-40" />
                </a>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                    isActive
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                </Link>
              );
            })}

            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 px-2 pt-3 pb-2">
              Frameworks
            </p>
            {FRAMEWORK_ITEMS.map(item => {
              const Icon = item.icon;
              const isActive = location === item.href || location.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                    isActive
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                </Link>
              );
            })}

            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 px-2 pt-3 pb-2">
              SpiderClaw
            </p>
            {SPIDERCLAW_ITEMS.map(item => {
              const Icon = item.icon;
              const isActive = !item.external && (location === item.href || location.startsWith(item.href));
              return item.external ? (
                <a
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all group"
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                  <ExternalLink className="w-3 h-3 opacity-40" />
                </a>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                    isActive
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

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
