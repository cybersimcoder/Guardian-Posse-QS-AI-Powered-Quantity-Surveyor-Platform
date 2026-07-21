import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { Users, Inbox, Brain, LogOut, Search, GitBranch, Briefcase, Gauge, Phone, Sparkles, Archive, ShieldCheck, BookOpen, Bot, Server, Shield, Zap, ArrowLeftRight } from "lucide-react";
import { useClerk } from "@clerk/react";
import { KojieLogo } from "@/components/Logo";
import { RecruitingNav } from "@/components/RecruitingNav";
import { useSession, clearSession } from "@/lib/auth";
import { useAppTheme } from "@/lib/theme";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const { signOut } = useClerk();
  // Map current page → which chip in the cross-app nav should be highlighted.
  // Only one chip lights up so the user always knows where they are in the
  // recruiting funnel without reading the URL.
  const currentChip: "scouts" | "inbox" | "board" | undefined =
    location.startsWith("/app/scouts")  ? "scouts"
  : location.startsWith("/app/inbox")   ? "inbox"
  : location.startsWith("/jobs")        ? "board"
  : undefined;
  const session = useSession();
  useAppTheme(); // clears any stale .light class; theme is dark-only

  const navItems = [
    { href: "/app/scorecard", label: "Scorecard", icon: Gauge },
    { href: "/app/scouts", label: "Scouts", icon: Users },
    { href: "/app/inbox", label: "Inbox", icon: Inbox },
    // Sources tab hidden 2026-05-20 — route still mounted so existing
    // deep-links don't 404, just removed from the visible left nav.
    { href: "/app/feedback", label: "Learning", icon: Brain },
    { href: "/app/finder", label: "Lead Finder", icon: Search },
    { href: "/app/mood-boards", label: "Mood Boards", icon: Sparkles },
    { href: "/app/pipeline", label: "Pipeline", icon: GitBranch },
    { href: "/app/vault", label: "Resume Vault", icon: Archive },
    { href: "/app/calls", label: "Calls", icon: Phone },
    { href: "/app/compliance-brief", label: "Compliance Brief", icon: ShieldCheck },
    { href: "/app/spiderclaw", label: "SpiderClaw AI", icon: Bot },
    { href: "/app/spiderclaw-deploy", label: "Pi Deployment", icon: Server },
    { href: "/app/spiderclaw-posture", label: "Posture Report", icon: Shield },
    { href: "/app/spiderclaw-ops", label: "Ops Center", icon: Zap },
    { href: "/app/spiderclaw-pipeline", label: "Data Pipeline", icon: ArrowLeftRight },
    { href: "/jobs", label: "Job Board", icon: Briefcase },
  ];

  function handleSignOut() {
    clearSession();
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    signOut({ redirectUrl: `${base}/sign-in` });
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <aside className="w-64 border-r border-border bg-card flex flex-col">
        <div className="p-5 border-b border-border">
          <a href="https://guardianposse.com" title="Guardian Posse Hub">
            <KojieLogo size="sm" />
          </a>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group relative flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm font-medium ${
                  isActive
                    ? "text-teal-400"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 rounded-md bg-primary/10 border border-primary/20"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
                <Icon className="relative z-10 w-4 h-4 transition-transform group-hover:scale-110" />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-border space-y-3">
          {session && (
            <div className="px-3">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
                Signed in {session.isAdmin ? "· admin" : ""}
              </div>
              <div className="text-xs font-mono text-foreground truncate" title={session.email}>
                {session.email}
              </div>
            </div>
          )}
          <Link
            href="/how-it-works"
            className="group w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <BookOpen className="w-4 h-4 transition-transform group-hover:scale-110" />
            How it works
          </Link>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto relative">
        {/* Brand-teal splash decoration — centered lighting pattern. One
            contained outer halo for a hint of ambient color, plus a tighter
            inner hotspot so the eye reads a defined light source instead of a
            flat wash. Toned down 2026-06-18 (was primary/25+/30 at 1200/600px)
            to a darker, smaller glow so the deep navy reads through and green
            text sits on a darker field. Fixed positioning keeps it behind every
            AppLayout page without per-page wiring. */}
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden -z-0">
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[760px] h-[760px] bg-primary/12 blur-[170px] rounded-full" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] bg-primary/15 blur-[110px] rounded-full" />
        </div>
        <div className="p-8 max-w-5xl mx-auto relative z-10">
          <RecruitingNav current={currentChip} />
          <motion.div
            key={location}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
          <footer className="mt-12 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <div className="leading-tight text-left">
                <div className="text-[11px] font-bold tracking-wider text-foreground">SDVOSB</div>
                <div className="text-[9px] font-mono uppercase tracking-wide text-muted-foreground">Service-Disabled Veteran-Owned Small Business</div>
              </div>
            </div>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">Guardian Posse, LLC · Verified AI Systems</p>
          </footer>
        </div>
      </main>
    </div>
  );
}
