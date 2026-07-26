import { useState } from "react";
import { Link } from "wouter";
import { Show, useUser, useClerk } from "@clerk/react";
import { Lock, Menu, X } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function UserChip() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const label = user?.primaryEmailAddress?.emailAddress ?? user?.fullName ?? "Signed in";
  return (
    <div className="flex items-center gap-3">
      <span className="hidden sm:inline text-xs text-muted-foreground max-w-[180px] truncate" title={label}>
        {label}
      </span>
      <button
        type="button"
        onClick={() => signOut({ redirectUrl: basePath || "/" })}
        className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        data-testid="button-sign-out"
      >
        Sign out
      </button>
    </div>
  );
}

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { label: "Thesis",        href: `${basePath}/#thesis`,        external: true },
      { label: "Architecture",  href: `${basePath}/#architecture`,  external: true },
      { label: "Verification",  href: `${basePath}/#verification`,  external: true },
    ],
  },
  {
    label: "Verification Platform",
    items: [
      { label: "Process",           href: "/process",          external: false },
      { label: "Certification",     href: "/certification",    external: false },
      { label: "Verify",            href: "/verify",           external: false },
    ],
  },
  {
    label: "Legal AI Governance",
    items: [
      { label: "AI Governance",     href: "/ai-governance",    external: false },
      { label: "AI Gov^rnd Bridge", href: "/governer-bridge",  external: false },
    ],
  },
  {
    label: "Platform Tools",
    items: [
      { label: "Nucleus Telemetry", href: "/guardianposse-grid/pcm-testbed", external: true },
    ],
  },
  {
    label: "Ecosystem",
    items: [
      { label: "Governance Spine", href: "/guardianposse-grid/governance-spine", external: true },
    ],
  },
];

function MobileNav({ onClose }: { onClose: () => void }) {
  return (
    <nav className="flex flex-col gap-6 pt-2">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/60">
            {group.label}
          </p>
          <div className="flex flex-col gap-1">
            {group.items.map((item) =>
              item.external ? (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={onClose}
                  className="rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-primary/10 transition-colors"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={onClose}
                  className="rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-primary/10 transition-colors"
                >
                  {item.label}
                </Link>
              )
            )}
          </div>
        </div>
      ))}
    </nav>
  );
}

export default function Header() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 relative overflow-hidden">
      <div className="pcm-header-bg" aria-hidden="true" />
      <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">

        {/* Logo */}
        <div className="flex items-center gap-2">
          <a href="https://guardianposse.com" className="flex items-center gap-2.5" data-testid="link-home" title="Guardian Posse Hub">
            <img
              src={`${basePath}/guardian-posse-logo.png`}
              alt="Guardian Posse"
              className="w-7 h-7 object-contain shrink-0"
            />
            <div className="flex flex-col leading-none gap-0.5">
              <span className="font-serif font-semibold text-lg tracking-tight">Verified Legal AI</span>
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
                Guardian Posse<span className="text-primary">™</span>
              </span>
            </div>
          </a>
        </div>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <a href={`${basePath}/#thesis`}       className="text-primary hover:text-primary/80 transition-colors" data-testid="link-nav-thesis">Thesis</a>
          <a href={`${basePath}/#architecture`} className="text-primary hover:text-primary/80 transition-colors" data-testid="link-nav-architecture">Architecture</a>
          <a href={`${basePath}/#verification`} className="text-primary hover:text-primary/80 transition-colors" data-testid="link-nav-verification">Verification</a>
          <Link href="/process"      className="text-primary hover:text-primary/80 transition-colors" data-testid="link-nav-process">Process</Link>
          <Link href="/certification"   className="text-primary hover:text-primary/80 transition-colors" data-testid="link-nav-certification">Certification</Link>
          <Link href="/verify"         className="text-primary hover:text-primary/80 transition-colors" data-testid="link-nav-verify">Verify</Link>
          <Link href="/ai-governance"  className="text-primary hover:text-primary/80 transition-colors" title="Legal AI Governance — LAGR receipt, 5-agent chain, ABA Rules">AI Governance</Link>
          <Link href="/governer-bridge" className="text-primary/70 hover:text-primary/80 transition-colors" title="AI Gov^rnd Bridge — TPRV-CR · TMEM-CR · DLKP-CR training governance">AI Gov^rnd</Link>
          <a href="/guardianposse-grid/pcm-testbed"    className="text-primary hover:text-primary/80 transition-colors" title="Nucleus PCM telemetry testbed">Nucleus Telemetry</a>
          <a href="/guardianposse-grid/governance-spine"   className="text-primary/50 hover:text-primary/80 transition-colors" title="Cross-artifact Nucleus receipt chain — FAM-XD root (GP-#504)">Governance Spine</a>
          <a href="/kojie-tools/products" className="text-primary font-semibold hover:text-primary/80 transition-colors" title="Guardian Posse Products">Products</a>
        </nav>

        {/* Right-side controls */}
        <div className="flex items-center gap-3">
          <Show when="signed-in">
            <UserChip />
            <Link
              href="/demo"
              className="hidden sm:inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2"
              data-testid="link-launch-demo"
            >
              Open demo
            </Link>
          </Show>
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="hidden sm:inline text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              data-testid="link-sign-in"
            >
              Sign in
            </Link>
            <Link
              href="/demo"
              className="hidden sm:inline-flex items-center gap-1.5 justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2"
              data-testid="link-try-demo"
              title="The live demo requires a free sign-in"
            >
              <Lock className="w-3.5 h-3.5" />
              Try the demo
              <span className="hidden lg:inline text-[11px] font-normal text-primary-foreground/75">· sign-in required</span>
            </Link>
          </Show>

          {/* Mobile hamburger */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open menu"
                className="md:hidden flex items-center justify-center w-9 h-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 pt-12 px-5 pcm-panel-bg">
              {/* CTA inside drawer */}
              <div className="mb-6">
                <Show when="signed-in">
                  <Link
                    href="/demo"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 text-sm font-medium transition-colors"
                    data-testid="link-launch-demo-mobile"
                  >
                    Open demo
                  </Link>
                </Show>
                <Show when="signed-out">
                  <Link
                    href="/demo"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 text-sm font-medium transition-colors"
                    data-testid="link-try-demo-mobile"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Try the demo
                  </Link>
                </Show>
              </div>

              <MobileNav onClose={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
        </div>

      </div>
    </header>
  );
}
