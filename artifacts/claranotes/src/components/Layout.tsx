import { Link, useLocation } from "wouter";
import {
  LayoutDashboard,
  FolderOpen,
  FilePlus2,
  ShieldCheck,
  ScrollText,
  Stethoscope,
  ChevronRight,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useClerk, useUser } from "@clerk/react";

const NAV = [
  { href: "/", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/cases", icon: FolderOpen, label: "My Cases" },
  { href: "/generate", icon: FilePlus2, label: "New Document" },
  { href: "/audit", icon: ScrollText, label: "Audit Log" },
];

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function UserPanel() {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();

  if (!isLoaded || !user) return null;

  const initials = [user.firstName, user.lastName]
    .filter(Boolean)
    .map((n) => n![0].toUpperCase())
    .join("") || user.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase() || "?";

  const displayName = user.fullName || user.primaryEmailAddress?.emailAddress || "Clinician";
  const email = user.primaryEmailAddress?.emailAddress;

  return (
    <div className="px-3 pb-4 border-t border-sidebar-border pt-3">
      <div className="flex items-center gap-2.5 px-2 py-2 rounded-md">
        {/* Avatar */}
        {user.imageUrl ? (
          <img
            src={user.imageUrl}
            alt={displayName}
            className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-teal-600/40"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-teal-700 flex items-center justify-center shrink-0 text-white text-xs font-semibold ring-1 ring-teal-600/40">
            {initials}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-white truncate">{displayName}</p>
          {email && <p className="text-[10px] text-sidebar-foreground/50 truncate">{email}</p>}
        </div>
        <button
          type="button"
          onClick={() => signOut({ redirectUrl: `${window.location.origin}${basePath}/` })}
          title="Sign out"
          className="shrink-0 p-1 rounded text-sidebar-foreground/40 hover:text-sidebar-foreground/80 hover:bg-sidebar-accent transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <aside className="w-64 bg-sidebar text-sidebar-foreground flex flex-col shrink-0">
        {/* Brand */}
        <div className="px-5 py-5 border-b border-sidebar-border">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sidebar-primary flex items-center justify-center">
              <Stethoscope className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold text-white tracking-tight leading-none">ClaraNotes</div>
              <div className="text-xs text-sidebar-foreground/50 mt-0.5">Clinical Documentation AI</div>
            </div>
          </div>
        </div>

        {/* PHI gate banner */}
        <div className="mx-3 mt-3 px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/20">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-300/80 leading-snug">
              Sample data only — do not enter real patient PHI
            </p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {NAV.map(({ href, icon: Icon, label }) => {
            const active = href === "/" ? location === "/" : location.startsWith(href);
            return (
              <Link key={href} href={href}>
                <div
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium cursor-pointer transition-colors",
                    active
                      ? "bg-sidebar-primary text-white"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{label}</span>
                  {active && <ChevronRight className="w-3 h-3 opacity-60" />}
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Footer disclaimer */}
        <div className="px-5 pb-2 pt-3 border-t border-sidebar-border">
          <p className="text-xs text-sidebar-foreground/40 leading-relaxed">
            AI-assisted drafts require clinician review and approval before any clinical use.
          </p>
        </div>

        {/* User panel */}
        <UserPanel />
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
