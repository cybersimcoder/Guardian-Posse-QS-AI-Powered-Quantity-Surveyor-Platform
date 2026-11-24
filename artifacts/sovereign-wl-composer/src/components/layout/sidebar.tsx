import { Palette, Server, Radio, Users, ListChecks, Rocket, LayoutDashboard, MessagesSquare, Fingerprint } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { cn } from '@/lib/utils';
import { CUSTOMER_WORKSPACE_NAV } from '@/lib/production-navigation';
import { AppearanceControl } from './appearance';

const ICONS = { '/governance': LayoutDashboard, '/launch': Rocket, '/communications': MessagesSquare, '/nucleus-verigate': Fingerprint, '/customer-access': Users, '/brand': Palette, '/pi-fleet': Server, '/setup': ListChecks };
const NAV_ITEMS = CUSTOMER_WORKSPACE_NAV.map(item => ({ ...item, icon: ICONS[item.href] }));

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const [location] = useLocation();

  return (
    <div className="w-full h-full bg-card flex flex-col flex-shrink-0">
      <div className="gp-forest-panel hidden md:flex h-20 items-center px-5 border-b shrink-0 text-slate-100">
        <Link href="/launch" className="flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="" className="size-10 shrink-0 object-contain" />
          <span><span className="gp-forest-gold block font-bold tracking-tight">Guardian Posse</span><span className="block text-xs text-slate-200">Cloud workspace console</span></span>
        </Link>
      </div>
      
      <nav aria-label="Workspace navigation" className="px-4 py-4 flex flex-col gap-1 flex-1 overflow-y-auto">
        <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-2 mt-2 md:mt-4">
          Workspace operations
        </div>
        
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = location === item.href;
          
          return (
            <Link 
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer",
                isActive 
                  ? "bg-secondary text-accent font-semibold"
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
              )}
              onClick={onNavigate}
              aria-current={isActive ? 'page' : undefined}
              data-testid={`nav-${item.label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
            >
              <Icon size={18} className="shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          )
        })}
      </nav>
      
      <div className="px-6 py-4 border-t shrink-0 flex flex-col gap-1">
        <a href="/ai-governance-evidence/" className="py-2 text-sm font-medium hover:text-accent">AI Governance</a>
        <a href="/ai-governance-evidence/collect" className="py-2 text-sm font-medium hover:text-accent">AI Cybersecurity</a>
        <a href="/guardianposse-grid/spiderclaw-standalone" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors" onClick={onNavigate}>
          <Radio size={15} />
          SpiderClaw Standalone
        </a>
      </div>

      <div className="px-5 py-4 border-t mt-auto shrink-0 hidden md:flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Appearance</span>
        <AppearanceControl />
      </div>
    </div>
  );
}
