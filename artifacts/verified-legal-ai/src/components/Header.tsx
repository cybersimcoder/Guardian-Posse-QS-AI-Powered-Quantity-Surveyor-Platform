import { Link } from "wouter";
import { Show, useUser, useClerk } from "@clerk/react";
import { Lock } from "lucide-react";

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

export default function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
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
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
          <a href={`${basePath}/#thesis`} className="hover:text-foreground transition-colors" data-testid="link-nav-thesis">Thesis</a>
          <a href={`${basePath}/#architecture`} className="hover:text-foreground transition-colors" data-testid="link-nav-architecture">Architecture</a>
          <a href={`${basePath}/#verification`} className="hover:text-foreground transition-colors" data-testid="link-nav-verification">Verification</a>
          <Link href="/process" className="hover:text-foreground transition-colors" data-testid="link-nav-process">Process</Link>
          <Link href="/certification" className="hover:text-foreground transition-colors" data-testid="link-nav-certification">Certification</Link>
          <Link href="/verify" className="hover:text-foreground transition-colors" data-testid="link-nav-verify">Verify</Link>
          <a href="/atombeam-grid/governance-spine" className="hover:text-foreground transition-colors text-muted-foreground/60" title="Cross-artifact Nucleus receipt chain — FAM-XD root (GP-#504)">Governance Spine</a>
        </nav>
        <div className="flex items-center gap-4">
          <Show when="signed-in">
            <UserChip />
            <Link
              href="/demo"
              className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2"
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
              className="inline-flex items-center gap-1.5 justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2"
              data-testid="link-try-demo"
              title="The live demo requires a free sign-in"
            >
              <Lock className="w-3.5 h-3.5" />
              Try the demo
              <span className="hidden lg:inline text-[11px] font-normal text-primary-foreground/75">· sign-in required</span>
            </Link>
          </Show>
        </div>
      </div>
    </header>
  );
}
