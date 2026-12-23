import { useAuth } from "@/lib/authContext";
import { LocalHubAccountPanel } from "@/components/LocalHubAccountPanel";
import { LocalHubMfaPanel } from "@/components/LocalHubMfaPanel";
import { Link } from "wouter";
import { AccountEmailSettings } from "@/components/AccountEmailSettings";

export default function LocalHubAccess() {
  const { localHub } = useAuth();
  return <main className="mx-auto max-w-3xl space-y-6 p-6">
    <h1 className="text-2xl font-semibold">Local Hub account</h1>
    <section aria-label="Cloud sign-in email" className="space-y-2">
      <h2 className="text-xl font-semibold">Cloud sign-in email</h2>
      <AccountEmailSettings />
    </section>
    {localHub ? <LocalHubAccountPanel /> :
      <p>This build uses cloud Clerk identity. Local accounts do not replace cloud permissions.</p>}
    {localHub?.user && <LocalHubMfaPanel />}
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Application access</h2>
      <p>Local Hub login works without Clerk or internet. Each protected operation still checks your current account and permissions.</p>
      <div className="flex flex-wrap gap-4">
        <Link href="/hub-governance" className="underline">Open local project Governor</Link>
        {localHub?.user && ["admin", "superAdmin"].includes(localHub.user.role) && (
          <Link href="/admin" className="underline">Manage local users &amp; invites</Link>
        )}
      </div>
      <p>Pi fleet and local Nucleus operator views use their own server-verified local authorization.
        Public tools remain public. Cloud projects, recruiting, CRM and legal evidence are not
        transferred to a local account just because its email matches.</p>
      <p>If an existing account cannot sign in, retry the account check or use another authorized
        local administrator. Setup cannot overwrite existing accounts. There is no anonymous
        password reset or emergency administrator bypass.</p>
    </section>
  </main>;
}