import { Link, useLocation, useSearch } from "wouter";
import { JacobToolNavigation, useJacobHost } from "@workspace/jacob-shell";
import { journeyHref, parseJourneyContext } from "@/lib/journey";

const JOURNEY_ROUTES = new Set(["/leads", "/meetings", "/sales-ai", "/brief"]);

/** Journey context from the URL: query string, or inferred from /contacts/:id. */
export function navJourneyContext(location: string, search: string) {
  const ctx = parseJourneyContext(search);
  if (ctx.contactId) return ctx;
  const m = /^\/contacts\/(\d+)\/?$/.exec(location);
  return m ? { contactId: Number(m[1]), dealId: null } : ctx;
}
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Building2,
  Kanban,
  ShieldCheck,
  ClipboardList,
  Mail,
  Video,
  TrendingUp,
  Brain,
  Lock,
  Search,
  Globe,
  FolderOpen,
  Menu,
  User,
  LogOut,
} from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useState, useEffect } from "react";
import { useCrmAccount } from "@/lib/crm-account-context";

const dashboard = { name: "Dashboard", href: "/", icon: LayoutDashboard };

// Follow the operating sequence: discover opportunities, carry out the work,
// and finally inspect the record. AI tools stay beside the human step
// they support rather than in a separate "AI" bucket.
const navigationGroups = [
  {
    step: "01",
    name: "Discover & qualify",
    purpose: "Find and understand opportunities",
    items: [
      { name: "Lead Pipeline", href: "/leads", icon: TrendingUp },
      { name: "Contacts", href: "/contacts", icon: Users },
      { name: "Clients", href: "/clients", icon: Building2 },
    ],
  },
  {
    step: "02",
    name: "Execute & coordinate",
    purpose: "Do the work and manage operations",
    items: [
      { name: "Meetings", href: "/meetings", icon: Video },
      { name: "Sales AI", href: "/sales-ai", icon: Brain, description: "Governed sales-note intake" },
      { name: "Deals", href: "/deals", icon: Briefcase },
      { name: "Pipeline", href: "/pipeline", icon: Kanban },
      { name: "Projects", href: "/projects", icon: FolderOpen },
      { name: "Doc Intelligence", href: "/doc-intelligence", icon: Search, description: "Review and route one document" },
      { name: "Work Orders", href: "/work-orders", icon: ClipboardList },
      { name: "Communications", href: "/communications", icon: Mail },
      { name: "Secure Comms", href: "/secure-comms", icon: Lock },
      { name: "GP Platform Sync", href: "/platform-alignment", icon: Globe },
    ],
  },
  {
    step: "03",
    name: "Review the record",
    purpose: "Compare activity with the plan",
    items: [
      { name: "Audit Trail", href: "/audit", icon: ShieldCheck },
    ],
  },
];

function useLogoutAction() {
  const account = useCrmAccount();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (!account.onSignOut || signingOut) return;
    setSigningOut(true);
    try {
      await account.onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const primaryLabel = account.status === "loading"
    ? "Checking session…"
    : account.status === "signed-in"
      ? (account.displayName || account.email || "Signed in")
      : "Not signed in";
  const secondaryEmail = account.status === "signed-in" && account.displayName && account.email && account.displayName !== account.email
    ? account.email
    : null;

  return { account, signingOut, handleSignOut, primaryLabel, secondaryEmail };
}

function CrmAccountHeaderControls() {
  const { account, signingOut, handleSignOut, primaryLabel, secondaryEmail } = useLogoutAction();

  return (
    <div className="flex items-center gap-2 min-w-0">
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 border border-border bg-background/60 text-xs min-w-0 max-w-[160px] sm:max-w-[240px]"
        data-testid="crm-logged-in-user"
        title={secondaryEmail ? `${primaryLabel} (${secondaryEmail})` : primaryLabel}
      >
        <User className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
        <span className="truncate text-foreground font-medium">{primaryLabel}</span>
      </div>
      {account.status === "signed-in" && account.onSignOut && (
        <button
          type="button"
          onClick={() => { void handleSignOut(); }}
          disabled={signingOut}
          aria-label="Log out of Guardian CRM"
          data-testid="button-crm-logout"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono border border-border bg-background hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-foreground transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{signingOut ? "Logging out…" : "Log out"}</span>
        </button>
      )}
    </div>
  );
}

function CrmAccountSidebarBlock() {
  const { account, signingOut, handleSignOut, primaryLabel, secondaryEmail } = useLogoutAction();

  return (
    <div className="mb-3 pb-3 border-b border-border/70 space-y-2" data-testid="crm-sidebar-logged-in-user">
      <div className="flex items-start gap-2 min-w-0">
        <User className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
            Signed in as
          </div>
          <div className="text-xs font-medium text-foreground truncate" title={primaryLabel}>
            {primaryLabel}
          </div>
          {secondaryEmail && (
            <div className="text-[11px] text-muted-foreground truncate" title={secondaryEmail}>
              {secondaryEmail}
            </div>
          )}
        </div>
      </div>
      {account.status === "signed-in" && account.onSignOut && (
        <button
          type="button"
          onClick={() => { void handleSignOut(); }}
          disabled={signingOut}
          aria-label="Log out of Guardian CRM"
          data-testid="button-crm-sidebar-logout"
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-border bg-background hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-foreground transition-colors disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{signingOut ? "Logging out…" : "Log out"}</span>
        </button>
      )}
    </div>
  );
}

function CrmHostedAccountBar() {
  const { account, signingOut, handleSignOut, primaryLabel, secondaryEmail } = useLogoutAction();

  return (
    <div
      className="border-b border-border bg-sidebar/60 px-4 md:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2"
      role="region"
      aria-label="Guardian CRM session"
    >
      <div className="flex items-center gap-2 min-w-0" data-testid="crm-logged-in-user">
        <User className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span className="text-[11px] font-mono uppercase tracking-wide text-muted-foreground shrink-0">
          Signed in as
        </span>
        <span className="text-xs font-medium text-foreground truncate">{primaryLabel}</span>
        {secondaryEmail && (
          <span className="text-xs text-muted-foreground truncate hidden sm:inline">
            ({secondaryEmail})
          </span>
        )}
      </div>
      {account.status === "signed-in" && account.onSignOut && (
        <button
          type="button"
          onClick={() => { void handleSignOut(); }}
          disabled={signingOut}
          aria-label="Log out of Guardian CRM"
          data-testid="button-crm-logout"
          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-mono border border-border bg-background hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-foreground transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{signingOut ? "Logging out…" : "Log out"}</span>
        </button>
      )}
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const hosted = useJacobHost();
  if (!hosted) return <LegacyLayout>{children}</LegacyLayout>;
  return (
    <div>
      <JacobToolNavigation label="Business">
        <LegacyLayout showAccountControls={false}>{null}</LegacyLayout>
      </JacobToolNavigation>
      <CrmHostedAccountBar />
      <div className="p-4 md:p-8">{children}</div>
    </div>
  );
}

function LegacyLayout({ children, showAccountControls = true }: { children: React.ReactNode; showAccountControls?: boolean }) {
  const [location] = useLocation();
  const search = useSearch();
  const journeyCtx = navJourneyContext(location, search);
  const [open, setOpen] = useState(false);

  // Close sheet on navigation
  useEffect(() => {
    setOpen(false);
  }, [location]);

  const SidebarContent = () => (
    <>
      <div className="h-16 flex items-center px-6 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2 text-primary font-bold tracking-wider">
          <img
            src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
            alt="Guardian Posse"
            className="w-9 h-9 object-contain shrink-0"
          />
          <span>GUARDIAN POSSE</span>
        </div>
      </div>

      <nav aria-label="CRM workflow" className="flex-1 px-4 py-4 overflow-y-auto min-h-0">
        <p className="px-3 pb-3 text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
          Write the plan · Do the work · Review the record
        </p>
        <Link
          href={dashboard.href}
          aria-current={location === "/" ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 px-3 py-2 text-sm font-medium transition-colors border",
            location === "/"
              ? "bg-sidebar-accent text-sidebar-accent-foreground border-sidebar-accent border-l-primary"
              : "text-sidebar-foreground hover:bg-sidebar-accent/50 border-transparent"
          )}
        >
          <dashboard.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{dashboard.name}</span>
        </Link>
        {navigationGroups.map((group) => (
          <section key={group.step} aria-label={`${group.step} ${group.name}`} className="mt-5">
            <div className="px-3 mb-2">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wide text-primary/90">
                <span className="text-muted-foreground mr-2">{group.step}</span>{" "}{group.name}
              </h2>
              <p className="text-[10px] leading-4 text-muted-foreground">{group.purpose}</p>
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const isActive = location === item.href || location.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={JOURNEY_ROUTES.has(item.href) ? journeyHref(item.href, journeyCtx) : item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-start gap-3 px-3 py-2 text-sm font-medium transition-colors border",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground border-sidebar-accent border-l-primary"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/50 border-transparent"
                    )}
                  >
                    <item.icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate">{item.name}</span>
                      {"description" in item && (
                        <span className="block text-[10px] leading-4 font-normal text-muted-foreground">{item.description}</span>
                      )}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="p-4 border-t border-border flex-shrink-0">
        {showAccountControls && <CrmAccountSidebarBlock />}
        <div className="text-xs font-mono text-muted-foreground flex flex-col gap-1">
          <span className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" /> <span className="truncate">NETWORK: SECURE</span></span>
          <span className="truncate">GOV^RND: ACTIVE</span>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-[100dvh] bg-background text-foreground overflow-hidden">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex w-64 border-r border-border bg-sidebar flex-shrink-0 flex-col min-h-0">
        <SidebarContent />
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden h-[100dvh]">
        <header className="h-16 border-b border-border bg-sidebar flex items-center justify-between px-4 md:px-8 flex-shrink-0 gap-2">
          <div className="flex items-center gap-2 md:gap-4 min-w-0">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <button
                  className="md:hidden p-2 -ml-2 text-muted-foreground hover:text-foreground min-w-[44px] min-h-[44px] flex items-center justify-center"
                  aria-label="Open navigation"
                  aria-expanded={open}
                  aria-controls="mobile-navigation-menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
              </SheetTrigger>
              <SheetContent id="mobile-navigation-menu" side="left" className="w-72 p-0 bg-sidebar border-r border-border flex flex-col pt-0 gap-0">
                <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                <SheetDescription className="sr-only">Mobile navigation menu drawer</SheetDescription>
                <SidebarContent />
              </SheetContent>
            </Sheet>

            <span className="truncate text-sm font-semibold tracking-wide text-primary sm:hidden">Guardian CRM</span>
            <span className="hidden truncate text-sm font-semibold tracking-wide text-primary sm:block">Guardian Posse CRM</span>
            <div className="text-sm font-mono text-muted-foreground truncate hidden lg:block">
              Ω = N·(Φ_W·R·Ψ_B·δ_A)
            </div>
          </div>
          <div className="flex items-center gap-2 md:gap-4 shrink-0 min-w-0">
            {showAccountControls && <CrmAccountHeaderControls />}
            <div className="hidden sm:block text-[10px] md:text-xs font-mono border border-primary/30 px-2 py-1 text-primary bg-primary/5 whitespace-nowrap">
              CLEARANCE: UNCLASSIFIED
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto overflow-x-hidden bg-background p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
