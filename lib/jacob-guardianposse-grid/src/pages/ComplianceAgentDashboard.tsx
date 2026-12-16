import { Link } from "wouter";
import { SpiderClawPaywallGate } from "@/components/SpiderClawPaywallGate";
import { LiveRecordsPanel } from "./SpiderClawAutoReport";

export default function ComplianceAgentDashboard() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="max-w-5xl mx-auto px-6 pt-12 pb-4">
        <Link href="/offline-business-ops" className="text-sm text-muted-foreground underline">Offline Business Ops</Link>
        <h1 className="text-3xl font-bold mt-4">Compliance Agent Dashboard</h1>
        <p className="mt-3 text-muted-foreground">
          Review stored SpiderClaw platform events and project-scoped OTComply posture.
          This view does not run agents, verify chains, or infer network connectivity.
        </p>
      </header>
      <SpiderClawPaywallGate label="Compliance Agent Dashboard">
        <LiveRecordsPanel />
      </SpiderClawPaywallGate>
    </main>
  );
}
