import { useState } from "react";
import { Menu, X, Atom } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { useRoute } from "wouter";
import { VoiceChatWidget } from "@/components/VoiceChatWidget";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VerificationBar } from "@/components/VerificationBar";

function MobileHeader({ onOpenNav }: { onOpenNav: () => void }) {
  return (
    <header className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-card/95 backdrop-blur border-b border-border/50 shrink-0">
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
          <Atom className="w-3.5 h-3.5 text-emerald-400" />
        </div>
        <span className="font-display font-black text-sm tracking-wider leading-none">
          <span className="text-emerald-400">KOJIE</span>
          <span className="text-foreground">.WORKS</span>
        </span>
      </div>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <LanguageSwitcher />
        <button
          onClick={onOpenNav}
          className="p-2 rounded-lg border border-border/60 text-muted-foreground hover:border-emerald-500/40 hover:text-emerald-400 transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [isProjectRoute, params] = useRoute("/projects/:id/*?");
  const projectId = isProjectRoute ? params.id : undefined;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background text-foreground font-sans selection:bg-primary/30 selection:text-primary">
      {/* Desktop sidebar */}
      <Sidebar projectId={projectId} />

      {/* Mobile overlay */}
      {mobileNavOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="w-72 max-w-[85vw] h-full overflow-y-auto flex-shrink-0">
            <Sidebar
              projectId={projectId}
              mobileOpen
              onMobileClose={() => setMobileNavOpen(false)}
            />
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
          />
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Mobile top bar */}
        <MobileHeader onOpenNav={() => setMobileNavOpen(true)} />

        <VerificationBar />

        <div className="absolute top-0 left-1/4 w-1/2 h-96 bg-primary/5 rounded-full blur-[120px] pointer-events-none -z-10" />
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          {children}
        </main>
      </div>

      <VoiceChatWidget projectId={projectId} />
    </div>
  );
}
