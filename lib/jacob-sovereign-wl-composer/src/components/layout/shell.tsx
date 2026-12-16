import { JacobToolNavigation, useJacobHost } from "@workspace/jacob-shell";
import { ReactNode, useState } from 'react';
import { Sidebar } from './sidebar';
import { Link } from 'wouter';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppearanceControl } from './appearance';

export function Shell({ children }: { children: ReactNode }) {
  const hosted = useJacobHost();
  if (!hosted) return <LegacyShell>{children}</LegacyShell>;
  return <div><JacobToolNavigation label="Customer workspace"><LegacyShell>{null}</LegacyShell></JacobToolNavigation>
    <div className="p-4 md:p-6">{children}</div></div>;
}

function LegacyShell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background flex-col md:flex-row relative">
      {/* Mobile Header */}
      <div className="gp-forest-panel md:hidden h-14 border-b flex items-center justify-between gap-2 px-3 shrink-0 text-slate-100 z-40">
        <Link href="/launch" className="flex min-w-0 items-center gap-2 text-sm font-bold" data-testid="link-shell-launch">
          <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="" className="size-7 shrink-0 object-contain" />
          <span className="gp-forest-gold truncate">Governance WhiteLabel</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1">
        <AppearanceControl />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 text-muted-foreground hover:text-foreground"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          data-testid="button-mobile-navigation"
        >
          {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        </div>
      </div>

      {/* Sidebar Desktop & Mobile Overlay */}
      <div className={cn(
        "md:block shrink-0 z-50 bg-card border-r transition-all w-full md:w-64",
        mobileMenuOpen ? "absolute top-14 left-0 right-0 bottom-0 block h-[calc(100dvh-3.5rem)]" : "hidden md:relative"
      )}>
        <Sidebar onNavigate={() => setMobileMenuOpen(false)} />
      </div>

      <main className="flex-1 overflow-auto relative flex flex-col w-full min-w-0">
        {children}
      </main>
    </div>
  );
}
