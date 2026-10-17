import { Link } from "wouter";
import { MacHubEvidencePanel } from "@/components/MacHubEvidencePanel";
import { useAuth } from "@/lib/authContext";
import { hubAuth } from "@/lib/hub-auth-mode";

/** Read-only view for older native APIs; never adopts Clerk-owned projects. */
export default function HubGovernanceCompatibility() {
  const auth = useAuth();
  return (
    <main className="min-h-screen bg-[#06101c] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <Link href="/kojie" className="text-sm text-slate-300">Back to Kojie Hub</Link>
        <h1 className="text-2xl font-bold">Mac Hub Operator View</h1>
        <p className="rounded border border-amber-800 bg-amber-950/20 p-3 text-sm">
          Compatibility repair for the existing native Hub. Reads are from the
          configured local API, not a Mac-to-cloud connection. Observations do
          not prove enforcement, complete receipt continuity or production readiness.
        </p>
        {!hubAuth.local ? (
          <p>This view requires the native local-account build. Hosted identity does not authorize Mac evidence.</p>
        ) : !auth.isLoaded ? (
          <p role="status">Checking the existing local account…</p>
        ) : !auth.isSignedIn || auth.authSource !== "platform" ? (
          <p><Link href="/local-account" className="underline">Sign in with your existing local Hub account</Link>. No cloud identity is adopted.</p>
        ) : (
          <>
            <p>Local account verified by the Hub API. Read-only installation telemetry requires local admin or superAdmin authority. Privileged actions retain their separate approval requirements.</p>
            <MacHubEvidencePanel />
          </>
        )}
        <p className="rounded border border-slate-700 p-3 text-sm text-slate-300">
          This repair does not install the newer local-project Governor adapter
          or change database schemas. Project registration, project-scoped
          Governor operations and installed-product inventory require their
          separately qualified backend update. Missing inventory stays unavailable;
          it is not evidence that a product is absent.
        </p>
      </div>
    </main>
  );
}
