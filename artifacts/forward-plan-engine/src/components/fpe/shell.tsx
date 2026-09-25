import { Link, useLocation } from 'wouter';
import { useEffect, useMemo, useState } from 'react';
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
  Radar,
  Clock,
  Cpu,
  ShieldCheck,
  DollarSign,
  Zap,
  Bot,
  BarChart2,
  Users,
  Home,
  BrainCircuit,
  Radio,
  Database,
  ShieldAlert,
  Package,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGetFpeProject } from '@/lib/api';
import { getGetFpeProjectQueryKey } from '@/lib/api';

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const PROJECT_NAV = [
  { key: 'overview', label: 'Overview', icon: FolderKanban, suffix: '' },
  { key: 'activities', label: 'Activity Register', icon: ListChecks, suffix: '/activities' },
  { key: 'variance', label: 'Variance', icon: TrendingUp, suffix: '/variance' },
  { key: 'interrelations', label: 'Interrelations', icon: Network, suffix: '/interrelations' },
  { key: 'simulation', label: 'Simulation', icon: Dices, suffix: '/simulation' },
  { key: 'forward-plan', label: 'Forward Plan', icon: CalendarClock, suffix: '/forward-plan' },
  { key: 'actions', label: 'Action Queue', icon: Zap, suffix: '/actions', badge: 'LIVE' },
  { key: 'spend-forensics', label: 'Spend Forensics', icon: DollarSign, suffix: '/spend-forensics' },
  { key: 'ai-governer', label: 'AI Governer', icon: ShieldCheck, suffix: '/ai-governer', badge: 'AI' },
  { key: 'harvest-demo', label: 'Governed Pi Demo', icon: Cpu, suffix: '/harvest-demo', badge: 'HUMAN' },
  { key: 'export', label: 'Export Center', icon: FileOutput, suffix: '/export' },
];

export function FpeShell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const projectId = useMemo(() => {
    const match = location.match(/^\/projects\/(\d+)/);
    return match ? Number(match[1]) : null;
  }, [location]);
  const now = useClock();

  const { data: project } = useGetFpeProject(projectId ?? 0, {
    query: {
      enabled: !!projectId,
      queryKey: getGetFpeProjectQueryKey(projectId ?? 0),
    },
  });

  const inProject = !!projectId && !Number.isNaN(projectId);

  return (
    <div className="relative flex min-h-[100dvh] w-full bg-background text-foreground fpe-noise">
      <div className="fpe-grid-texture" />
      {/* Sidebar */}
      <aside className="relative z-10 hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex items-center gap-2 border-b border-sidebar-border px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/30 bg-primary/10">
            <Radar className="h-4 w-4 text-primary" />
          </div>
          <div className="leading-none">
            <div className="font-mono text-[13px] font-bold tracking-tight text-sidebar-foreground">
              FORWARD PLAN
            </div>
            <div className="font-mono text-[10px] tracking-widest text-muted-foreground">
              ENGINE // FPE-CTRL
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
          <Link
            href="/"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-dashboard"
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </Link>
          <Link
            href="/projects"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/projects' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-projects"
          >
            <FolderKanban className="h-4 w-4" />
            Projects
          </Link>
          <Link
            href="/intelligence"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/intelligence' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-intelligence"
          >
            <BrainCircuit className="h-4 w-4" />
            <span>Project Intel</span>
            <span className="ml-auto inline-flex h-4 items-center rounded-sm bg-violet-500/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-violet-400">
              AI
            </span>
          </Link>
          <Link
            href="/agentic"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/agentic' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-agentic"
          >
            <Bot className="h-4 w-4" />
            <span>Agentic Intel</span>
            <span className="ml-auto inline-flex h-4 items-center rounded-sm bg-primary/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-primary">
              OFFENSE
            </span>
          </Link>
          <Link
            href="/revenue"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/revenue' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-revenue"
          >
            <BarChart2 className="h-4 w-4" />
            <span>Revenue Intel</span>
            <span className="ml-auto inline-flex h-4 items-center rounded-sm bg-amber-500/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-amber-400">
              GP
            </span>
          </Link>
          <Link
            href="/clients"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/clients' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-clients"
          >
            <Users className="h-4 w-4" />
            <span>Clients</span>
            <span className="ml-auto inline-flex h-4 items-center rounded-sm bg-emerald-500/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-emerald-400">
              8
            </span>
          </Link>
          <Link
            href="/upgrades"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/upgrades' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-upgrades"
          >
            <Cpu className="h-4 w-4" />
            <span>SovereignPi</span>
          </Link>
          <a
            href="/kojie-tools/pentest-pi"
            className="flex items-center gap-2.5 rounded-md border border-red-700/40 bg-red-950/25 px-2.5 py-2 text-sm font-semibold text-red-300 hover:bg-red-950/45"
            data-testid="link-nav-pentest-pi"
          >
            <ShieldAlert className="h-4 w-4" />
            <span>Pen Testing Pi</span>
            <span className="ml-auto inline-flex h-4 items-center rounded-sm bg-red-500/20 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-red-300">
              LIVE
            </span>
          </a>
          <Link
            href="/baseline-studio"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/baseline-studio' ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground',
            )}
            data-testid="link-nav-baseline-studio"
          >
            <Database className="h-4 w-4" />
            <span>Baseline Studio</span>
            <span className="ml-auto inline-flex h-4 items-center rounded-sm bg-violet-500/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-violet-400">
              AI
            </span>
          </Link>
          <Link
            href="/pi-connect"
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate',
              location === '/pi-connect'
                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                : 'border border-amber-700/30 bg-amber-950/20 text-amber-300 hover:bg-amber-950/40',
            )}
            data-testid="link-nav-pi-connect"
          >
            <Radio className="h-4 w-4" />
            <span>Sovereign Pi Connect</span>
            <span className="ml-auto inline-flex h-4 items-center rounded-sm bg-amber-500/20 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-amber-400">
              DEMO
            </span>
          </Link>
          <Link href="/pi-fleet" className={cn('flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium hover-elevate', location.startsWith('/pi-fleet') ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground')} data-testid="link-nav-pi-fleet">
            <ShieldCheck className="h-4 w-4" /><span>Signed Pi Fleet</span>
          </Link>
          <a
            href="/products"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-sidebar-foreground hover-elevate"
            data-testid="link-nav-products"
          >
            <Package className="h-4 w-4" />
            <span>Products catalogue</span>
          </a>
          <a
            href="/guardianposse-grid/spiderclaw-standalone"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-sidebar-foreground hover-elevate"
            data-testid="link-nav-spiderclaw-standalone"
          >
            <Bot className="h-4 w-4" />
            <span>SpiderClaw Standalone</span>
          </a>

          {inProject && (
            <>
              <div className="mt-4 px-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                {project?.name ?? `Project #${projectId}`}
              </div>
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
                      item.key === 'ai-governor' && !active && 'text-primary/80',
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
        </nav>

        <div className="border-t border-sidebar-border px-4 py-3">
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
            <Clock className="h-3 w-3" />
            {now.toLocaleTimeString('en-US', { hour12: false })} UTC-LOCAL
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[hsl(150_52%_45%)]" />
            Controls link nominal
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="relative z-10 flex min-h-[100dvh] w-full flex-col">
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
          <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">{title}</h1>
          {description && (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
