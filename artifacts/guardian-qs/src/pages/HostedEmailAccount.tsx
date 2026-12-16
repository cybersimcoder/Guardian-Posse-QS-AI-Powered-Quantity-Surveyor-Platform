import { SignIn, UserProfile, useUser } from "@clerk/react";
import { Link } from "wouter";
import "./HostedEmailAccount.css";

// Fill the host page instead of Clerk's default fixed-width account card.
// These overrides affect layout only; Clerk still owns authentication and verification.
const accountAppearance = {
  elements: {
    rootBox: { width: "100%", maxWidth: "none", minWidth: 0 },
    cardBox: { width: "100%", maxWidth: "none", minWidth: 0 },
    card: { width: "100%", maxWidth: "none", minWidth: 0 },
  },
};

/**
 * Render only beneath the configured ClerkProvider, outside ClerkGate.
 * Do not add AuthProvider, subscription lookups, token exchange or application API clients.
 */
export default function HostedEmailAccount() {
  const { isLoaded, user } = useUser();
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  return <main className="hosted-email-account min-h-dvh w-full min-w-0 space-y-6 p-4 sm:p-6">
    <h1 className="text-2xl font-semibold">Manage sign-in email</h1>
    <p>Clerk manages your sign-in and verifies account changes. This page does not grant
      application permissions or migrate local Hub accounts.</p>
    {!isLoaded ? <p role="status">Checking hosted sign-in…</p> : user ? <>
      <p>Keep your existing verified address until workspace access has been checked.</p>
      <UserProfile routing="hash" appearance={accountAppearance} />
    </> : <>
      <p>Use your existing sign-in method. A Google-linked account does not require an application password.</p>
      <SignIn routing="hash" forceRedirectUrl={`${base}/account/email`} appearance={accountAppearance} />
    </>}
    <p><Link href="/" className="underline">Return to Guardian QS</Link></p>
  </main>;
}
