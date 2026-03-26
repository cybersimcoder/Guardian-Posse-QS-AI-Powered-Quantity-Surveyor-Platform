import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { LayoutDashboard, Camera, MessageSquare, LineChart, FileText, Settings, ShieldCheck, HardHat, FileSpreadsheet, Shield, Scale, FileCode2, Mail, BookOpen, Users, Brain, Zap } from "lucide-react";

interface SidebarProps {
  projectId?: string;
}

export function Sidebar({ projectId }: SidebarProps) {
  const [location] = useLocation();

  const globalNav = [
    { name: "All Projects", path: "/", icon: LayoutDashboard },
    { name: "System Reports", path: "/reports", icon: FileText },
    { name: "Document Intelligence", path: "/documents", icon: FileCode2 },
    { name: "Site Intelligence Brief", path: "/site-intelligence", icon: Brain, highlight: "teal" },
    { name: "Blog", path: "/blogs", icon: BookOpen },
    { name: "Community Hub", path: "/community", icon: Users },
    { name: "Lead Capture", path: "/leads", icon: Mail },
    { name: "Settings", path: "/settings", icon: Settings },
    { name: "Legal & Compliance", path: "/legal", icon: Scale },
  ];

  const projectNav = projectId ? [
    { name: "Project Overview", path: `/projects/${projectId}`, icon: HardHat },
    { name: "Photo Library", path: `/projects/${projectId}/photos`, icon: Camera },
    { name: "Ask Agent Focus Group", path: `/projects/${projectId}/ask`, icon: MessageSquare },
    { name: "Measurement & BOQ", path: `/projects/${projectId}/measurements`, icon: LineChart },
    { name: "Progress Claims", path: `/projects/${projectId}/claims`, icon: FileSpreadsheet },
    { name: "MARSSIM Surveys", path: `/projects/${projectId}/marssim`, icon: Shield, highlight: "orange" },
    { name: "ALARA Dose Tracking", path: `/projects/${projectId}/alara`, icon: Zap, highlight: "orange" },
  ] : [];

  return (
    <aside className="w-64 bg-card border-r border-border h-screen sticky top-0 flex flex-col hidden md:flex">
      <div className="p-5 flex items-center gap-3 border-b border-border/40">
        <div className="w-10 h-10 rounded-lg overflow-hidden bg-white flex items-center justify-center shrink-0">
          <img src="/kojie-logo.jpg" alt="Kojie" className="w-10 h-10 object-contain" />
        </div>
        <div>
          <h1 className="font-display font-black text-foreground leading-none tracking-wider text-lg">KOJIE<span className="text-primary">.</span>WORKS</h1>
          <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-mono leading-tight mt-0.5">powered by Guardian Posse</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-8">
        {projectId && (
          <div>
            <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-3 px-2">Project Tools</h2>
            <nav className="space-y-1">
              {projectNav.map((item) => {
                const isActive = location === item.path || (item.path !== `/projects/${projectId}` && location.startsWith(item.path));
                const isOrange = item.highlight === "orange";
                return (
                  <Link key={item.path} href={item.path} className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                    isActive && isOrange
                      ? "bg-orange-500/10 text-orange-400 border border-orange-500/20 shadow-[0_0_10px_rgba(255,120,0,0.05)]"
                      : isActive
                      ? "bg-primary/10 text-primary border border-primary/20 shadow-[0_0_10px_rgba(0,255,200,0.05)]"
                      : isOrange
                      ? "text-orange-400/60 hover:bg-orange-500/5 hover:text-orange-400"
                      : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                  )}>
                    <item.icon className={cn(
                      "w-4 h-4",
                      isActive && isOrange ? "text-orange-400"
                      : isActive ? "text-primary"
                      : isOrange ? "text-orange-400/60 group-hover:text-orange-400"
                      : "text-muted-foreground group-hover:text-foreground"
                    )} />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        <div>
          <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-3 px-2">Global</h2>
          <nav className="space-y-1">
            {globalNav.map((item) => {
              const isActive = location === item.path;
              return (
                <Link key={item.path} href={item.path} className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                  isActive
                    ? "bg-primary/10 text-primary border border-primary/20 shadow-[0_0_10px_rgba(0,255,200,0.05)]"
                    : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                )}>
                  <item.icon className={cn("w-4 h-4", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-4 border-t border-border/50">
        <div className="bg-background rounded-lg p-3 border border-border flex items-center gap-3">
          <div className="w-8 h-8 rounded overflow-hidden bg-white flex items-center justify-center">
            <img src="/kojie-logo.jpg" alt="Kojie" className="w-8 h-8 object-contain" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">Relay Node Active</p>
            <p className="text-xs text-primary flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
              Connected
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
