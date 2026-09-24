import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { Users, Inbox, Brain, LogOut, Search, GitBranch, Briefcase, Gauge, Phone, Sparkles, Archive, ShieldCheck, BookOpen, Bot, Server, Shield, Zap, ArrowLeftRight, ShieldAlert, Package, Sunrise, ClipboardCheck } from "lucide-react";
import { useClerk } from "@clerk/react";
import { KojieLogo } from "@/components/Logo";
import { RecruitingNav } from "@/components/RecruitingNav";
import { useSession, clearSession } from "@/lib/auth";
import { useAppTheme } from "@/lib/theme";

type NavItem = { href: string; label: string; icon: React.ElementType; external?: boolean };
type NavSection = { section: string; items: NavItem[] };

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const { signOut } = useClerk();
  const currentChip: "scouts" | "inbox" | "board" | undefined =
    location.startsWith("/app/scouts")  ? "scouts"
  : location.startsWith("/app/inbox")   ? "inbox"
  : location.startsWith("/jobs")        ? "board"
  : undefined;
  const session = useSession();
  useAppTheme();

  const navSections: NavSection[] = [
    {
      section: "Today",
      items: [
        { href: "/app/morning-brief",    label: "Morning Brief", icon: Sunrise },
        { href: "/app/scorecard",        label: "Scorecard",    icon: Gauge },
      ],
    },
    {
      section: "Find & Prepare",
      items: [
        { href: "/jobs",                 label: "Job Board",    icon: Briefcase },
        { href: "/app/sources",          label: "Sources",      icon: Search },
        { href: "/app/scouts",           label: "Scouts",       icon: Users },
        { href: "/app/finder",           label: "Lead Finder",  icon: Search },
        { href: "/app/vault",            label: "Resume Vault", icon: Archive },
      ],
    },
    {
      section: "Engage & Advance",
      items: [
        { href: "/app/mood-boards",       label: "Mood Boards",  icon: Sparkles },
        { href: "/app/candidate-packs",  label: "Pres. Packs",  icon: Package },
        { href: "/app/inbox",            label: "Inbox",        icon: Inbox },
        { href: "/app/reviews",          label: "Draft Reviews",icon: ClipboardCheck },
        { href: "/app/calls",            label: "Calls",        icon: Phone },
        { href: "/app/pipeline",         label: "Pipeline",     icon: GitBranch },
        { href: "/app/feedback",         label: "Learning",     icon: Brain },
      ],
    },
    {
      section: "Governance",
      items: [
        { href: "/app/compliance-brief", label: "Compliance",   icon: ShieldCheck },
        { href: "/app/risk-register",    label: "AI Risk Register", icon: ShieldAlert },
      ],
    },
    {
      section: "SpiderClaw Operations",
      items: [
        { href: "/app/spiderclaw",         label: "SpiderClaw AI",    icon: Bot },
        { href: "/app/spiderclaw-deploy",  label: "Pi Deployment",    icon: Server },
        { href: "/app/spiderclaw-posture", label: "Posture Report",   icon: Shield },
        { href: "/app/spiderclaw-ops",     label: "Ops Center",       icon: Zap },
        { href: "/app/spiderclaw-pipeline",label: "Data Pipeline",    icon: ArrowLeftRight },
      ],
    },
    ...(session?.isAdmin ? [{
      section: "Admin",
      items: [{ href: "/guardian-qs/recruiting-moderation", label: "Job Moderation", icon: ShieldCheck, external: true }],
    }] : []),
  ];

  function handleSignOut() {
    clearSession();
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    signOut({ redirectUrl: `${base}/sign-in` });
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "#030812" }}>

      {/* ── Sidebar ─────────────────────────────────────────────────────────── */}
      <aside className="w-64 flex flex-col relative overflow-hidden"
        style={{ borderRight: "1px solid rgba(0,229,255,0.12)", background: "#030812" }}>

        {/* Ambient glow inside sidebar */}
        <div aria-hidden className="absolute inset-0 pointer-events-none -z-0">
          <div className="absolute -top-10 -left-10 w-56 h-56 rounded-full blur-[90px]"
            style={{ background: "rgba(0,229,255,0.07)" }} />
          <div className="absolute bottom-0 left-0 w-48 h-48 rounded-full blur-[80px]"
            style={{ background: "rgba(242,169,0,0.05)" }} />
        </div>

        {/* Logo header */}
        <div className="relative z-10 p-5" style={{ borderBottom: "1px solid rgba(0,229,255,0.10)" }}>
          <a href="https://guardianposse.com" title="Guardian Posse Hub">
            <KojieLogo size="sm" />
          </a>
        </div>

        {/* Nav items */}
        <nav className="relative z-10 flex-1 p-3 overflow-y-auto">
          {navSections.map((sec) => (
            <div key={sec.section} className="mb-4">
              <div className="px-3 pb-1 pt-0.5 text-[9px] font-mono uppercase tracking-[0.18em] text-white/25 select-none">
                {sec.section}
              </div>
              <div className="space-y-0.5">
                {sec.items.map((item) => {
                  const isActive = !item.external && (location === item.href || location.startsWith(`${item.href}/`));
                  const Icon = item.icon;
                  const className = `group relative flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-sm font-medium ${
                        isActive
                          ? "text-[#00E5FF]"
                          : "text-white/50 hover:text-white/90 hover:bg-white/[0.04]"
                      }`;
                  const content = (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="nav-active-pill"
                          className="absolute inset-0 rounded-lg"
                          style={{
                            background: "rgba(0,229,255,0.08)",
                            border: "1px solid rgba(0,229,255,0.25)",
                            boxShadow: "0 0 16px rgba(0,229,255,0.08)",
                          }}
                          transition={{ type: "spring", stiffness: 500, damping: 40 }}
                        />
                      )}
                      <Icon
                        className={`relative z-10 w-4 h-4 shrink-0 ${isActive ? "drop-shadow-[0_0_6px_rgba(0,229,255,0.8)]" : "transition-transform group-hover:scale-110"}`}
                      />
                      <span className="relative z-10">{item.label}</span>
                    </>
                  );
                  return item.external
                    ? <a key={item.href} href={item.href} className={className}>{content}</a>
                    : <Link key={item.href} href={item.href} className={className}>{content}</Link>;
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="relative z-10 p-4 space-y-2" style={{ borderTop: "1px solid rgba(0,229,255,0.10)" }}>
          {session && (
            <div className="px-3 mb-1">
              <div className="text-[10px] font-mono uppercase tracking-widest text-white/35">
                Signed in {session.isAdmin ? "· admin" : ""}
              </div>
              <div className="text-xs font-mono text-white/70 truncate" title={session.email}>
                {session.email}
              </div>
            </div>
          )}
          <Link
            href="/how-it-works"
            className="group w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-white/50 hover:text-white/90 hover:bg-white/[0.04] transition-all"
          >
            <BookOpen className="w-4 h-4 transition-transform group-hover:scale-110" />
            How it works
          </Link>
          <a
            href="/products"
            className="group w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-white/50 hover:text-white/90 hover:bg-white/[0.04] transition-all"
          >
            <Package className="w-4 h-4 transition-transform group-hover:scale-110" />
            Products catalogue
          </a>
          <a
            href="/guardianposse-grid/spiderclaw-standalone"
            className="group w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-white/50 hover:text-white/90 hover:bg-white/[0.04] transition-all"
          >
            <Bot className="w-4 h-4 transition-transform group-hover:scale-110" />
            SpiderClaw Standalone
          </a>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-white/50 hover:text-white/90 hover:bg-white/[0.04] transition-all"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* ── Main content ────────────────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto relative" style={{ background: "#030812" }}>

        {/* Ambient lighting — vivid multi-color orbs */}
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: 0 }}>
          <div className="absolute left-1/2 -top-20 -translate-x-1/2 w-[900px] h-[500px] rounded-full blur-[200px]"
            style={{ background: "rgba(0,229,255,0.09)" }} />
          <div className="absolute left-1/4 top-1/2 w-[500px] h-[500px] rounded-full blur-[160px]"
            style={{ background: "rgba(139,92,246,0.07)" }} />
          <div className="absolute right-0 bottom-1/4 w-[400px] h-[400px] rounded-full blur-[140px]"
            style={{ background: "rgba(242,169,0,0.06)" }} />
          {/* Grid pattern */}
          <div className="ts-grid-bg absolute inset-0" />
        </div>

        <div className="p-8 max-w-5xl mx-auto relative" style={{ zIndex: 10 }}>
          <RecruitingNav current={currentChip} />
          <motion.div
            key={location}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
          <footer className="mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3"
            style={{ borderTop: "1px solid rgba(0,229,255,0.10)" }}>
            <div className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5"
              style={{ border: "1px solid rgba(0,229,255,0.30)", background: "rgba(0,229,255,0.07)" }}>
              <ShieldCheck className="w-4 h-4 text-[#00E5FF] shrink-0" />
              <div className="leading-tight text-left">
                <div className="text-[11px] font-bold tracking-wider text-white">SDVOSB</div>
                <div className="text-[9px] font-mono uppercase tracking-wide text-white/55">Service-Disabled Veteran-Owned Small Business</div>
              </div>
            </div>
            <p className="text-[10px] font-mono uppercase tracking-widest text-white/40">Guardian Posse, LLC · Verified AI Systems</p>
          </footer>
        </div>
      </main>
    </div>
  );
}
