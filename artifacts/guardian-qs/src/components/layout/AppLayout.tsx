import { useState } from "react";
import { Menu, X, ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Link, useLocation } from "wouter";
import { Sidebar } from "./Sidebar";
import { useRoute } from "wouter";
import { VoiceChatWidget } from "@/components/VoiceChatWidget";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VerificationBar } from "@/components/VerificationBar";
import { CalcPinButton } from "@/components/CalcPinButton";
import { AmbientStage } from "@/components/branding/AmbientStage";
import { StageHeader } from "@/components/branding/StageHeader";

/**
 * Routes that render an opaque full-bleed page shell (min-h-screen +
 * bg-background) which fully masks the ambient orb layer. We skip mounting
 * AmbientStage on these routes to avoid paying GPU cost for invisible motion.
 * Brand polish on these pages is delivered by the StageHeader instead.
 */
function shouldSuppressAmbient(location: string): boolean {
  if (location.startsWith("/calc/")) return true;          // 274 mirrored kojie-tools pages
  if (location === "/intelligence") return true;
  if (location === "/roles" || location.startsWith("/roles/")) return true;
  return false;
}

function MobileHeader({ onOpenNav }: { onOpenNav: () => void }) {
  return (
    <header className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-card/95 backdrop-blur border-b border-border/50 shrink-0">
      <Link href="/dashboard" className="flex items-center gap-2.5" title="Back to home" aria-label="Back to home">
        <img
          src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
          alt="Guardian Posse"
          className="w-8 h-8 object-contain shrink-0"
        />
        <div className="leading-none">
          <span className="font-display font-black text-sm tracking-wider leading-none">
            <span className="text-emerald-400">GUARDIAN</span>
            <span className="text-foreground"> POSSE™</span>
          </span>
          <div className="text-[8px] font-mono font-bold tracking-widest uppercase leading-none mt-0.5">
            <span className="text-muted-foreground/50">×</span> <span className="text-sky-400">Ark-Tos Cybersecurity</span>
          </div>
        </div>
      </Link>
      <div className="flex items-center gap-2">
        <ThemeToggle />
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
  const [location] = useLocation();
  const reduce = useReducedMotion();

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

        {/*
          Drifting brand orbs — teal / gold / sky. Honors reduced motion.
          Suppressed on routes whose pages render an opaque full-bleed shell
          (calc pages from kojie-tools and the in-app hero routes) so the GPU
          isn't animating layers that are fully masked underneath. Brand signal
          on those pages comes from the StageHeader's gradient divider + serif
          title, which sit ABOVE any page background.
        */}
        {!shouldSuppressAmbient(location) && <AmbientStage intensity="subtle" />}

        <main className="flex-1 overflow-y-auto p-4 md:p-8 relative">
          <StageHeader />
          {reduce ? (
            <div>{children}</div>
          ) : (
            <motion.div
              key={location}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut", delay: 0.05 }}
            >
              {children}
            </motion.div>
          )}

          <footer className="mt-12 pt-6 border-t border-border/50 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <div className="leading-tight text-left">
                <div className="text-[11px] font-bold tracking-wider text-foreground">SDVOSB</div>
                <div className="text-[9px] font-mono uppercase tracking-wide text-muted-foreground">Service-Disabled Veteran-Owned Small Business</div>
              </div>
            </div>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">Guardian Posse, LLC · Verified AI Systems</p>
          </footer>
        </main>
      </div>

      <VoiceChatWidget projectId={projectId} />
      <CalcPinButton />
    </div>
  );
}
