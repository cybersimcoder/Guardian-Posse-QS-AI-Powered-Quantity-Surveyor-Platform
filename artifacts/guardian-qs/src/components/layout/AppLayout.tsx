import { useState } from "react";
import { ShieldCheck, Menu, Calculator } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Link, useLocation } from "wouter";
import { useRoute } from "wouter";
import { VoiceChatWidget } from "@/components/VoiceChatWidget";
import { VerificationBar } from "@/components/VerificationBar";
import { CalcPinButton } from "@/components/CalcPinButton";
import { AmbientStage } from "@/components/branding/AmbientStage";
import { StageHeader } from "@/components/branding/StageHeader";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { BreadcrumbBar } from "@/components/layout/BreadcrumbBar";
import { MobileCalcSheet } from "@/components/layout/MobileCalcSheet";

function shouldSuppressAmbient(location: string): boolean {
  if (location.startsWith("/calc/")) return true;
  if (location === "/intelligence") return true;
  if (location === "/roles" || location.startsWith("/roles/")) return true;
  return false;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [isProjectRoute, params] = useRoute("/projects/:id/*?");
  const [location] = useLocation();
  const reduce = useReducedMotion();
  const projectId = isProjectRoute ? params.id : undefined;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCalcOpen, setMobileCalcOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground font-sans selection:bg-primary/30 selection:text-primary">

      {/* ── Desktop sidebar (hidden on mobile) ─────────────────────── */}
      <div className="hidden md:flex shrink-0">
        <Sidebar projectId={projectId} />
      </div>

      {/* ── Mobile sidebar overlay ──────────────────────────────────── */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-72 h-full overflow-y-auto">
            <Sidebar
              projectId={projectId}
              mobileOpen={true}
              onMobileClose={() => setMobileNavOpen(false)}
            />
          </div>
        </div>
      )}

      {/* ── Main column ────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Mobile top bar with hamburger */}
        <header className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-card/95 backdrop-blur border-b border-border/50 shrink-0">
          <a href="https://guardianposse.com" className="flex items-center gap-2.5" aria-label="Back to Guardian Posse hub">
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt="Guardian Posse"
              className="w-7 h-7 object-contain shrink-0"
            />
            <span className="font-display font-black text-sm tracking-wider">
              <span className="text-emerald-400">GUARDIAN</span>
              <span className="text-foreground"> POSSE™</span>
            </span>
          </a>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileCalcOpen(true)}
              className="p-2 rounded-lg border border-border/60 text-muted-foreground hover:text-foreground hover:border-border transition-colors"
              aria-label="Open calculators"
            >
              <Calculator className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="p-2 rounded-lg border border-border/60 text-muted-foreground hover:text-foreground hover:border-border transition-colors"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        <TopNav />
        {location !== "/" && <VerificationBar />}
        <BreadcrumbBar />

        <main className="flex-1 overflow-y-auto p-4 md:p-8 relative">
          {!shouldSuppressAmbient(location) && <AmbientStage intensity="subtle" />}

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

          <footer className="mt-12 pt-6 border-t border-border/50 flex flex-col sm:flex-row items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                <div className="leading-tight text-left">
                  <div className="text-[11px] font-bold tracking-wider text-foreground">SDVOSB</div>
                  <div className="text-[9px] font-mono uppercase tracking-wide text-muted-foreground">Service-Disabled Veteran-Owned Small Business</div>
                </div>
              </div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">Guardian Posse, LLC · Russellville, AR</p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
              <Link href="/legal?tab=privacy" className="hover:text-primary transition-colors">Privacy Policy</Link>
              <span>·</span>
              <Link href="/legal?tab=terms" className="hover:text-primary transition-colors">Terms of Service</Link>
            </div>
          </footer>
        </main>
      </div>

      <VoiceChatWidget projectId={projectId} />
      <CalcPinButton />
      <MobileCalcSheet open={mobileCalcOpen} onClose={() => setMobileCalcOpen(false)} />
    </div>
  );
}
