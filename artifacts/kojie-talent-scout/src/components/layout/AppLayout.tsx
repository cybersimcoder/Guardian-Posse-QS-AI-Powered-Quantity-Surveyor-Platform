import { Link, useLocation } from "wouter";
import { Users, Inbox, Link as LinkIcon, Brain, LogOut, Sun, Moon, Search, GitBranch, Briefcase, Gauge, Phone, Sparkles } from "lucide-react";
import { KojieLogo } from "@/components/Logo";
import { RecruitingNav } from "@/components/RecruitingNav";
import { useSession, clearSession } from "@/lib/auth";
import { useAppTheme } from "@/lib/theme";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  // Map current page → which chip in the cross-app nav should be highlighted.
  // Only one chip lights up so the user always knows where they are in the
  // recruiting funnel without reading the URL.
  const currentChip: "scouts" | "inbox" | "board" | undefined =
    location.startsWith("/app/scouts")  ? "scouts"
  : location.startsWith("/app/inbox")   ? "inbox"
  : location.startsWith("/jobs")        ? "board"
  : undefined;
  const session = useSession();
  const [theme, setTheme] = useAppTheme();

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
    { href: "/app/calls", label: "Calls", icon: Phone },
    { href: "/jobs", label: "Job Board", icon: Briefcase },
  ];

  function handleSignOut() {
    clearSession();
    setLocation("/auth");
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <aside className="w-64 border-r border-border bg-card flex flex-col">
        <div className="p-5 border-b border-border">
          <Link href="/">
            <KojieLogo size="sm" />
          </Link>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm font-medium ${
                  isActive
                    ? "bg-primary/10 text-teal-400"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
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
          <button
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title={theme === "light" ? "Switch to dark" : "Switch to light"}
          >
            {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            {theme === "light" ? "Dark mode" : "Light mode"}
          </button>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
          <p className="px-3 text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">
            Scaffold · v0
          </p>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto relative">
        {/* Brand-teal splash decoration — centered lighting pattern. One
            large outer halo for ambient color across the whole canvas, plus a
            tighter inner hotspot so the eye reads a defined light source in
            the middle of the workspace instead of a flat wash. Bumped from
            primary/15+/10 corners to primary/30+/25 centered so the green
            actually reads against the dark background. Fixed positioning
            keeps it behind every AppLayout page without per-page wiring. */}
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden -z-0">
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1200px] h-[1200px] bg-primary/25 blur-[180px] rounded-full" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/30 blur-[120px] rounded-full" />
        </div>
        <div className="p-8 max-w-5xl mx-auto relative z-10">
          <RecruitingNav current={currentChip} />
          {children}
        </div>
      </main>
    </div>
  );
}
