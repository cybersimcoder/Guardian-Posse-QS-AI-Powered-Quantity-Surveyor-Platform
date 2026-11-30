import { Link } from "wouter";
import Header from "@/components/Header";

/** Account-bound workflow on the Hub computer: explains the limit, never asks for a login. */
export function DeviceAccountNotice({ feature }: { feature: string }) {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <Header />
      <main className="container mx-auto max-w-2xl px-4 py-20" data-testid="device-account-notice">
        <h1 className="font-serif text-2xl font-semibold">{feature} is account-bound</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          You are using the Hub computer as the installation operator. This workflow stores and
          bills records against a verified customer account, which the device session does not
          represent, so it is unavailable here. Nothing needs to be signed in on this computer.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Available here: the public thesis, process, certification, verification, contract review,
          mutation-analysis overview, AI governance and HIPAA contract surfaces.
        </p>
        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          <Link href="/" className="underline">Overview</Link>
          <Link href="/process" className="underline">Process</Link>
          <Link href="/certification" className="underline">Certification</Link>
          <Link href="/verify" className="underline">Verify</Link>
          <Link href="/ai-governance" className="underline">AI governance</Link>
        </div>
      </main>
    </div>
  );
}
