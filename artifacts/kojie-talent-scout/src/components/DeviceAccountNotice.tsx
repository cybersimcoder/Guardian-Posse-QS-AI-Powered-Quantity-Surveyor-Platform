import { Link } from "wouter";

/** Account-bound recruiting workspace on the Hub computer: explains the limit, never asks for a login. */
export function DeviceAccountNotice() {
  return (
    <main className="mx-auto min-h-[100dvh] max-w-2xl px-6 py-20" data-testid="device-account-notice">
      <h1 className="text-2xl font-semibold">The recruiting workspace is account-bound</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        You are using the Hub computer as the installation operator. Scouts, inbox, pipeline, resume
        vault and other records belong to a verified recruiter account, and billing entitlements
        are tied to a customer. The device session represents neither, so these screens are
        unavailable here. Nothing needs to be signed in on this computer.
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        Available here: the job board, candidate match, how it works, compliance and cleared-hiring
        overview, and legal pages.
      </p>
      <nav className="mt-6 flex flex-wrap gap-4 text-sm">
        <Link href="/" className="underline">Overview</Link>
        <Link href="/jobs" className="underline">Job board</Link>
        <Link href="/match" className="underline">Match</Link>
        <Link href="/how-it-works" className="underline">How it works</Link>
        <Link href="/compliance-and-cleared-hiring" className="underline">Compliance and cleared hiring</Link>
      </nav>
    </main>
  );
}
