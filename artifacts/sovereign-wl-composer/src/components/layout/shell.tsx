import { ReactNode, useState } from 'react';
import { Sidebar } from './sidebar';
import { Link } from 'wouter';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Shell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background flex-col md:flex-row relative">
      {/* Mobile Header */}
      <div className="gp-forest-panel md:hidden h-14 border-b flex items-center justify-between px-4 shrink-0 text-slate-100 z-40">
        <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
                GP
              </div>
              <span className="gp-forest-gold font-bold text-sm tracking-wide shrink-0 truncate max-w-[180px]">GUARDIAN POSSE</span>
        </div>
        <Link href="/launch" className="text-xs font-semibold underline underline-offset-4 mr-2" data-testid="link-shell-launch">Launch</Link>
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
