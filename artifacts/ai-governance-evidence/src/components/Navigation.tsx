import { Link, useLocation } from 'wouter';
import { Shield, FileText, Box, Info, Package, LayoutDashboard, Database } from 'lucide-react';

export default function Navigation() {
  const [location] = useLocation();

  // In wouter v3 with a base configured on WouterRouter, useLocation() returns
  // paths already stripped of the base (e.g. "/" not "/ai-governance-evidence/").
  // Link hrefs must therefore NOT include the base — wouter prepends it automatically.
  const navItems = [
    { href: '/',          label: 'Evidence',  icon: Shield },
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/registry',  label: 'Registry',  icon: Database },
    { href: '/packages',  label: 'Packages',  icon: Package },
    { href: '/verticals', label: 'Verticals', icon: FileText },
    { href: '/about',     label: 'About',     icon: Info },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-3 group">
            <Shield className="w-6 h-6 text-primary transition-transform group-hover:scale-110" />
            <div className="flex flex-col">
              <span className="text-sm font-semibold tracking-tight text-foreground">
                Guardian Posse<sup className="text-[10px]">®</sup>
              </span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-mono">
                AI Governance
              </span>
            </div>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
              
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 px-4 py-2 rounded text-sm font-medium transition-all ${
                    isActive
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="md:hidden flex items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
              
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`p-2 rounded transition-all ${
                    isActive
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
}
