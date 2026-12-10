import { Link, useLocation } from 'wouter';
import { JacobToolNavigation, useJacobHost } from '@workspace/jacob-shell';
import { useMemo } from 'react';
import {
  LayoutDashboard,
  FolderKanban,
  ListChecks,
  TrendingUp,
  Network,
  Dices,
  CalendarClock,
  FileOutput,
  ChevronRight,
  Cpu,
  ShieldCheck,
  DollarSign,
  Zap,
  Home,
  BrainCircuit,
  Database,
  Radio,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGetFpeProject } from '@/lib/api';
import { getGetFpeProjectQueryKey } from '@/lib/api';

type NavItem = { key: string; label: string; href: string; icon: typeof Home; badge?: string };

/** Planning workflow, in the order an operator moves through it. */
export const WORKSPACE_NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { key: 'projects', label: 'Projects', href: '/projects', icon: FolderKanban },
  { key: 'baseline-studio', label: 'Baseline Studio', href: '/baseline-studio', icon: Database },
  { key: 'intelligence', label: 'Project Intelligence', href: '/intelligence', icon: BrainCircuit },
];

/** Optional operational access; retained but kept out of the planning flow. */
export const SUPPORT_NAV: NavItem[] = [
  { key: 'pi-connect', label: 'Pi Connect', href: '/pi-connect', icon: Radio },
  { key: 'pi-fleet', label: 'Pi Fleet', href: '/pi-fleet', icon: Cpu },
];

export const PROJECT_NAV = [
  { key: 'overview', label: 'Overview', icon: FolderKanban, suffix: '' },
  { key: 'activities', label: 'Activity Register', icon: ListChecks, suffix: '/activities' },
  { key: 'variance', label: 'Variance', icon: TrendingUp, suffix: '/variance' },
  { key: 'interrelations', label: 'Interrelations', icon: Network, suffix: '/interrelations' },
  { key: 'simulation', label: 'Simulation', icon: Dices, suffix: '/simulation' },
  { key: 'forward-plan', label: 'Forward Plan', icon: CalendarClock, suffix: '/forward-plan' },
  { key: 'actions', label: 'Action Queue', icon: Zap, suffix: '/actions' },
  { key: 'spend-forensics', label: 'Spend Forensics', icon: DollarSign, suffix: '/spend-forensics' },
  { key: 'ai-governer', label: 'AI Governer', icon: ShieldCheck, suffix: '/ai-governer', badge: 'AI' },
  { key: 'export', label: 'Export Center', icon: FileOutput, suffix: '/export' },
];

/** Direct routes kept reachable by URL but not listed in default navigation. */
export const HIDDEN_ROUTES = ['/agentic', '/revenue', '/clients', '/upgrades', '/pi-fleet/defense-case', '/samples/x326', '/projects/:id/harvest-demo'];

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
        active ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
      )}
      data-testid={`link-nav-${item.key}`}
    >
      <Icon className="h-4 w-4" />
      <span>{item.label}</span>
    </Link>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <div className="mt-4 px-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{children}</div>;
}

export function FpeShell({ children }: { children: React.ReactNode }) {
  const hosted = useJacobHost();
  if (!hosted) return <LegacyFpeShell>{children}</LegacyFpeShell>;
  return <div><JacobToolNavigation label="Planning"><LegacyFpeShell>{null}</LegacyFpeShell></JacobToolNavigation>
    <div className="p-4 md:p-6">{children}</div></div>;
}

function LegacyFpeShell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const projectId = useMemo(() => {
    const match = location.match(/^\/projects\/(\d+)/);
    return match ? Number(match[1]) : null;
  }, [location]);

  const { data: project } = useGetFpeProject(projectId ?? 0, {
    query: {
      enabled: !!projectId,
      queryKey: getGetFpeProjectQueryKey(projectId ?? 0),
    },
  });

  const inProject = !!projectId && !Number.isNaN(projectId);

  return (
    <div className="gp-forest-stage relative flex min-h-[100dvh] w-full text-foreground fpe-noise">
      {/* Sidebar */}
      <aside className="relative z-10 hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex items-center gap-2 border-b border-sidebar-border px-4 py-4">
          <a href="/" aria-label="Guardian Posse home" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-primary/30 bg-primary/10 p-1">
            <img src="/guardian-posse-logo.png" alt="Guardian Posse" className="h-full w-full object-contain" />
          </a>
          <div className="leading-none">
            <div className="font-mono text-[13px] font-bold tracking-tight text-sidebar-foreground">
              GUARDIAN POSSE
            </div>
            <div className="gp-forest-display gp-forest-gold mt-1 text-base font-bold">
              Forward Plan Engine
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Portfolio
          </div>
          <a
            href="/"
            className="mb-1 flex items-center gap-2.5 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-2 text-sm font-medium text-primary hover-elevate"
            data-testid="link-nav-home"
            aria-label="Return to Guardian Posse home"
          >
            <Home className="h-4 w-4" />
            <span>Return Home</span>
            <ChevronRight className="ml-auto h-3.5 w-3.5" />
          </a>
          {WORKSPACE_NAV.map((item) => <NavLink key={item.key} item={item} active={location === item.href} />)}

          {inProject && (
            <>
              <GroupLabel>{project?.name ?? `Project #${projectId}`}</GroupLabel>
              {PROJECT_NAV.map((item) => {
                const href = `/projects/${projectId}${item.suffix}`;
                const active = location === href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.key}
                    href={href}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
                      active ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
                      item.key === 'ai-governer' && !active && 'text-primary/80',
                    )}
                    data-testid={`link-nav-${item.key}`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                    {'badge' in item && item.badge && !active && (
                      <span className="ml-1 inline-flex h-4 items-center rounded-sm bg-primary/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-primary">
                        {item.badge}
                      </span>
                    )}
                    {active && <ChevronRight className="ml-auto h-3.5 w-3.5 text-primary" />}
                  </Link>
                );
              })}
            </>
          )}

          <GroupLabel>Supporting access</GroupLabel>
          {SUPPORT_NAV.map((item) => <NavLink key={item.key} item={item} active={location === item.href} />)}
        </nav>

        <div className="border-t border-sidebar-border px-4 py-3">
          <p className="text-[10px] font-mono text-primary">AI Governance · AI Cybersecurity</p>
          <p className="mt-1 text-[10px] text-muted-foreground">Commercially licensed product</p>
        </div>
      </aside>

      {/* Main */}
      <div className="relative z-10 flex min-h-[100dvh] w-full flex-col">
        <div className="border-b border-border bg-sidebar px-4 py-3">
          <div className="mb-2 md:hidden">
            <a href="/" className="text-xs font-bold text-primary">Guardian Posse</a>
            <p className="mt-1 text-[10px] text-muted-foreground">AI Governance · AI Cybersecurity · Forward Plan Engine</p>
          </div>
          <nav aria-label="Guardian Posse ecosystem" className="flex gap-4 overflow-x-auto whitespace-nowrap text-xs font-medium text-primary">
            <a href="/kojie-tools/audit-trail">PCM Chain</a>
            <a href="/ai-governance-evidence/">AI Governance Evidence</a>
          </nav>
          <details className="mt-3 md:hidden">
            <summary className="cursor-pointer text-xs font-medium">Forward Plan navigation</summary>
            <nav aria-label="Mobile Forward Plan Engine" className="mt-3 grid grid-cols-2 gap-3 text-sm">
              {WORKSPACE_NAV.map(item => <Link key={item.key} href={item.href}>{item.label}</Link>)}
              {inProject && PROJECT_NAV.map(item => <Link key={item.key} href={`/projects/${projectId}${item.suffix}`}>{item.label}</Link>)}
              <span className="col-span-2 mt-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Supporting access</span>
              {SUPPORT_NAV.map(item => <Link key={item.key} href={item.href}>{item.label}</Link>)}
            </nav>
          </details>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 border-b border-border bg-background/85 px-4 py-4 backdrop-blur md:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {eyebrow && (
            <div className="mb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
              {eyebrow}
            </div>
          )}
          <h1 className="gp-forest-display text-2xl font-bold text-foreground md:text-3xl">{title}</h1>
          {description && (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
