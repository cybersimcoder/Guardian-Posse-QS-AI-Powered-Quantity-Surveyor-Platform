import { useLocation } from "wouter";
import { useState } from "react";
import { Menu, X, Zap } from "lucide-react";
import { PLATFORM_URL } from "@/lib/platform";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const links = [
  { label: "DCGL Calculator", path: "/dcgl-calculator" },
  { label: "WRS Calculator", path: "/wrs-calculator" },
  { label: "N_min Calculator", path: "/sample-size-calculator" },
  { label: "Sign Test", path: "/sign-test-calculator" },
  { label: "Waste Class", path: "/waste-classification" },
  { label: "Blog", path: "/blog" },
  { label: "MARSSIM Software", path: "/marssim-software" },
];

export default function Nav() {
  const [loc, setLoc] = useLocation();
  const [open, setOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <button onClick={() => setLoc("/")} className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Zap className="w-4 h-4 text-primary" />
            </div>
            <div className="text-left">
              <span className="text-sm font-bold text-primary font-display tracking-wider">KOJIE<span className="text-foreground">.WORKS</span></span>
              <div className="text-[9px] gold-text font-bold tracking-widest uppercase leading-none">Nuclear Tools</div>
            </div>
          </button>

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-1">
            {links.map(l => (
              <button
                key={l.path}
                onClick={() => setLoc(l.path)}
                className={`px-3 py-2 text-sm rounded-lg transition-all duration-200 ${
                  loc === l.path
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-card"
                }`}
              >
                {l.label}
              </button>
            ))}
            <a
              href={PLATFORM_URL}
              className="ml-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity"
            >
              Try Kojie →
            </a>
          </div>

          {/* Mobile menu button */}
          <button onClick={() => setOpen(!open)} className="md:hidden p-2 text-muted-foreground hover:text-foreground">
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile menu */}
        {open && (
          <div className="md:hidden py-3 border-t border-border space-y-1">
            {links.map(l => (
              <button
                key={l.path}
                onClick={() => { setLoc(l.path); setOpen(false); }}
                className={`w-full text-left px-3 py-2.5 text-sm rounded-lg transition-all ${
                  loc === l.path ? "text-primary bg-primary/10" : "text-muted-foreground"
                }`}
              >
                {l.label}
              </button>
            ))}
            <a
              href={PLATFORM_URL}
              className="block w-full text-center mt-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
            >
              Try Kojie →
            </a>
          </div>
        )}
      </div>
    </nav>
  );
}
