import { Palette, Server, Package, Radio, Users, ListChecks, Rocket, LayoutDashboard, MessagesSquare } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { cn } from '@/lib/utils';
import { CUSTOMER_WORKSPACE_NAV } from '@/lib/production-navigation';

const ICONS = { '/governance': LayoutDashboard, '/launch': Rocket, '/communications': MessagesSquare, '/customer-access': Users, '/brand': Palette, '/pi-fleet': Server, '/setup': ListChecks };
const NAV_ITEMS = CUSTOMER_WORKSPACE_NAV.map(item => ({ ...item, icon: ICONS[item.href] }));

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const [location] = useLocation();

  return (
    <div className="w-full h-full bg-card flex flex-col flex-shrink-0">
      <div className="gp-forest-panel hidden md:flex h-16 items-center px-6 border-b shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm shrink-0">
            GP
          </div>
          <span className="gp-forest-gold font-bold text-sm tracking-wide truncate">GUARDIAN POSSE</span>
        </div>
      </div>
      
      <div className="px-6 py-4 flex flex-col gap-1 flex-1 overflow-y-auto">
        <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-2 mt-2 md:mt-4">
          Customer operations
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
                  ? "bg-secondary text-secondary-foreground" 
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
              )}
              onClick={onNavigate}
              data-testid={`nav-${item.label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
            >
              <Icon size={18} className={cn("opacity-70 shrink-0", isActive && "opacity-100 text-accent")} />
              {item.label}
            </Link>
          )
        })}
      </div>
      
      <div className="px-6 py-4 border-t shrink-0 flex flex-col gap-1">
        <a href="/ai-governance-evidence/" className="py-2 text-sm font-medium hover:text-accent">AI Governance</a>
        <a href="/ai-governance-evidence/collect" className="py-2 text-sm font-medium hover:text-accent">AI Cybersecurity</a>
        <a href="/products" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors" onClick={onNavigate}>
          <Package size={15} />
          Products catalogue
        </a>
        <a href="/guardianposse-grid/spiderclaw-standalone" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors" onClick={onNavigate}>
          <Radio size={15} />
          SpiderClaw Standalone
        </a>
      </div>

      <div className="p-6 border-t mt-auto shrink-0 hidden md:block">
        <div className="flex flex-col gap-1">
          <div className="text-xs text-muted-foreground font-mono">CUSTOMER WORKSPACES</div>
          <div className="font-semibold text-sm">AI Governance · AI Cybersecurity</div>
          <div className="text-xs text-muted-foreground">Access and launch approvals remain server-enforced.</div>
        </div>
      </div>
    </div>
  );
}
