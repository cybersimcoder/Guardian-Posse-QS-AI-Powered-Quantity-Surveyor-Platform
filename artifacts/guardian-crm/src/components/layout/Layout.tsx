import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Building2,
  Kanban,
  Activity,
  ShieldCheck,
  Boxes,
  Zap,
  ClipboardList,
  Mail,
  FileText,
  Video,
  TrendingUp,
  Brain,
  ListChecks,
  Lock,
  Search,
  GitBranch,
  Globe,
  MessageSquare,
  FolderOpen,
  Cpu,
  MapPin,
  Menu,
} from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useState, useEffect } from "react";

const dashboard = { name: "Dashboard", href: "/", icon: LayoutDashboard };

// Follow the operating sequence: define what we intend to do, then carry it
// out, and finally inspect the record. AI tools stay beside the human step
// they support rather than in a separate "AI" bucket.
const navigationGroups = [
  {
    step: "01",
    name: "Define the rules",
    purpose: "Document standards and process",
    items: [
      { name: "CM Standards", href: "/cm-standards", icon: GitBranch },
      { name: "CM Process Guide", href: "/cm-process", icon: FileText },
    ],
  },
  {
    step: "02",
    name: "Discover & qualify",
    purpose: "Find and understand opportunities",
    items: [
      { name: "Convention Tracker", href: "/convention", icon: MapPin },
      { name: "Lead Pipeline", href: "/leads", icon: TrendingUp },
      { name: "Contacts", href: "/contacts", icon: Users },
      { name: "Clients", href: "/clients", icon: Building2 },
    ],
  },
  {
    step: "03",
    name: "Plan & commit",
    purpose: "Prepare, agree, and assign the work",
    items: [
      { name: "Pre-Meeting Brief", href: "/brief", icon: Zap, description: "AI-assisted meeting prep" },
      { name: "Meetings", href: "/meetings", icon: Video },
      { name: "Sales AI", href: "/sales-ai", icon: Brain, description: "Governed sales-note intake" },
      { name: "Deals", href: "/deals", icon: Briefcase },
      { name: "Pipeline", href: "/pipeline", icon: Kanban },
      { name: "Projects", href: "/projects", icon: FolderOpen },
      { name: "Doc Intelligence", href: "/doc-intelligence", icon: Search, description: "Review and route one document" },
      { name: "Work Orders", href: "/work-orders", icon: ClipboardList },
    ],
  },
  {
    step: "04",
    name: "Execute & coordinate",
    purpose: "Do the work and manage operations",
    items: [
      { name: "Communications", href: "/communications", icon: Mail },
      { name: "Secure Comms", href: "/secure-comms", icon: Lock },
      { name: "Agent Comms", href: "/agent-comms", icon: MessageSquare, description: "Coordinate agent messages" },
      { name: "Recruiting Moderation", href: "/recruiting-moderation", icon: ListChecks },
      { name: "GP Platform Sync", href: "/platform-alignment", icon: Globe },
      { name: "Pi Node Status", href: "/pi-node-status", icon: Cpu },
      { name: "SovereignPi Fleet", href: "/sovereign-pi", icon: Cpu },
    ],
  },
  {
    step: "05",
    name: "Review the record",
    purpose: "Compare activity with the plan",
    items: [
      { name: "Activities", href: "/activities", icon: Activity },
      { name: "Audit Trail", href: "/audit", icon: ShieldCheck },
    ],
  },
];

const externalLinks = [
  { name: "Products catalogue", href: "/products", icon: Boxes },
  { name: "SpiderClaw Standalone", href: "/guardianposse-grid/spiderclaw-standalone", icon: ShieldCheck },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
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
              ? "bg-sidebar-accent text-sidebar-accent-foreground border-sidebar-accent"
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
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-start gap-3 px-3 py-2 text-sm font-medium transition-colors border",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground border-sidebar-accent"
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

      <div className="px-4 pb-2 space-y-1 flex-shrink-0">
        {externalLinks.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 px-3 py-2 text-sm font-medium transition-colors border text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground border-transparent"
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.name}</span>
          </a>
        ))}
      </div>

      <div className="p-4 border-t border-border flex-shrink-0">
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
        <header className="h-16 border-b border-border bg-background flex items-center justify-between px-4 md:px-8 flex-shrink-0 gap-4">
          <div className="flex items-center gap-4 min-w-0">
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

            <div className="text-sm font-mono text-muted-foreground truncate hidden sm:block">
              Ω = N·(Φ_W·R·Ψ_B·δ_A)
            </div>
          </div>
          <div className="flex items-center gap-2 md:gap-4 shrink-0">
            <div className="text-[10px] md:text-xs font-mono border border-primary/30 px-2 py-1 text-primary bg-primary/5 whitespace-nowrap">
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
