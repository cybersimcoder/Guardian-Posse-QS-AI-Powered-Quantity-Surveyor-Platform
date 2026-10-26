import { Link } from "wouter";
import { NucleusOperatorTelemetry } from "@/components/NucleusOperatorTelemetry";
import { EdgeFleetTelemetry } from "@/components/EdgeFleetTelemetry";
import { resolveHubUrl } from "@/lib/hubUrl";

/** Observation only. No cloud API-host check is an installed Mac acceptance. */
export default function MacHubReadinessPanel() {
  return <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8" data-testid="mac-hub-readiness">
    <header className="space-y-3">
      <p className="text-xs font-mono uppercase tracking-widest text-cyan-400">Edge Control Center</p>
      <h1 className="text-3xl font-bold">Mac Hub Readiness &amp; Telemetry</h1>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Current API-reported fleet observations and owner-bound Nucleus receipts.
        Cloud observations do not establish that your Mac is installed, supervised or enforcing policy.
      </p>
    </header>
    <EdgeFleetTelemetry />
    <NucleusOperatorTelemetry compact />
    <section className="space-y-3 rounded-xl border border-border bg-card p-5" aria-labelledby="mac-acceptance">
      <h2 id="mac-acceptance" className="text-lg font-semibold">Installed Mac acceptance · separate from cloud telemetry</h2>
      <p className="text-sm text-muted-foreground">
        Preserve the working Mac Hub and its existing supervisor. SpiderClaw runs inside the integrated Hub API;
        do not start a competing daemon. Neither a heartbeat nor an API-host health check clears the Mac for operations.
      </p>
      <p className="text-sm">
        On the existing Mac checkout, the read-only collector is <code className="break-all">node scripts/offline/collect-mac-hub-live-preflight.mjs</code>.
        Use the confirmed configured port with <code>--port</code> if it differs from 8080.
        A missing collector or blocked result is a gap—not permission to reinstall or restart.
      </p>
      <p className="text-sm text-muted-foreground">
        Legacy key ceremonies, firmware gates, network locks and “quantum seals” are not offered as cloud readiness actions.
        Native release identity, local functional checks, approved actions and verified receipts remain separate acceptance requirements.
      </p>
      <nav className="flex flex-wrap gap-4 text-sm" aria-label="Current Hub operations">
        <Link href="/sovereign-hub" className="text-cyan-400 underline">Hub &amp; Edge overview</Link>
        <Link href="/pi-telemetry" className="text-cyan-400 underline">Pi fleet details</Link>
        <Link href="/hub-governance" className="text-cyan-400 underline">Governance &amp; compression</Link>
        <a href={resolveHubUrl("/sovereign-wl-composer/setup")} className="text-cyan-400 underline">Installation &amp; receipts</a>
      </nav>
    </section>
  </main>;
}
