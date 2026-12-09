import { JacobToolNavigation } from "@workspace/jacob-shell";
import { useState } from "react";
import { Link } from "wouter";
import type { ReactNode } from "react";
import { Show as ClerkShow, useUser, useClerk } from "@clerk/react";
import { deviceOperator } from "@/lib/device-mode";
import { isCloudLocalAccountBuild } from "@workspace/api-client-react";
import { Lock, Menu, X } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Hosted: Clerk's Show. Hub-computer mode: no account chrome (no sign-in links). */
function Show({ when, children }: { when: "signed-in" | "signed-out"; children: ReactNode }) {
  return deviceOperator || isCloudLocalAccountBuild() ? null : <ClerkShow when={when}>{children}</ClerkShow>;
}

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
    label: "Tools",
    items: [
      { label: "Contract Review",    href: "/contract-review",   external: false },
      { label: "Mutation Engine",    href: "/mutation-analysis", external: false },
      { label: "Tax Intelligence",   href: "/tax-intelligence",  external: false },
    ],
  },
  {
    label: "Guardian Posse",
    items: [
      { label: "Products catalogue",    href: "/products",                           external: true },
      { label: "SpiderClaw Standalone", href: "/guardianposse-grid/spiderclaw-standalone", external: true },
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
  return <JacobToolNavigation label="Legal"><LegacyHeader /></JacobToolNavigation>;
}

function LegacyHeader() {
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
                className="flex items-center justify-center w-9 h-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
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
