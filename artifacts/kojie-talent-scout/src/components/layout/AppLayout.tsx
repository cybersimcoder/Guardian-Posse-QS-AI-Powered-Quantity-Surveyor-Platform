import { Link, useLocation } from "wouter";
import { Users, Inbox, Link as LinkIcon, Brain } from "lucide-react";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { href: "/app/scouts", label: "Scouts", icon: Users },
    { href: "/app/inbox", label: "Inbox", icon: Inbox },
    { href: "/app/sources", label: "Sources", icon: LinkIcon },
    { href: "/app/feedback", label: "Learning", icon: Brain },
  ];

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <aside className="w-64 border-r border-border bg-card flex flex-col">
        <div className="p-6 border-b border-border">
          <Link href="/" className="flex items-center gap-2">
            <span className="font-display font-bold text-xl tracking-wide">Kojie</span>
            <span className="text-sm font-sans text-muted-foreground uppercase tracking-widest mt-1">Scout</span>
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
        <div className="p-4 border-t border-border">
          <p className="px-3 py-2 text-[11px] font-mono text-muted-foreground/70 uppercase tracking-widest">
            Scaffold · v0
          </p>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="p-8 max-w-5xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
