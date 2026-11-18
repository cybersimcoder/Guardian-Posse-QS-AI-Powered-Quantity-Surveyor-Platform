import { PiEnclave, PiCalculatorBridge } from "@workspace/kojie-tools/pi-pages";
import { hubAuth } from "@/lib/hub-auth-mode";
import { Link } from "wouter";

// Keep local platform identity separate from Clerk-owned fleet observations.
// Enclave controls still require their existing enclave token/admin checks.
export function HubPiEnclave() {
  return <PiEnclave localHub={hubAuth.local} />;
}

export function HubPiCalculatorBridge() {
  if (!hubAuth.local) return <PiCalculatorBridge />;
  return <section className="mx-auto max-w-4xl space-y-4 p-6">
    <h1 className="text-2xl font-bold">Pi → Calculator Bridge</h1>
    <p>This bridge reads Clerk-owned fleet receipts. A local Hub session does not authorize that fleet and no receipts have been loaded.</p>
    <p>Use your local fleet view for local evidence, or open this bridge in the hosted Hub with the owning account. Navigation does not transfer credentials or evidence.</p>
    <div className="flex flex-wrap gap-4 text-cyan-300">
      <Link href="/pi-telemetry">Local Pi telemetry</Link>
      <Link href="/pi-enclave">Pi installation and readiness</Link>
      <Link href="/calc/wrs-calculator">Manual WRS calculator</Link>
    </div>
  </section>;
}
