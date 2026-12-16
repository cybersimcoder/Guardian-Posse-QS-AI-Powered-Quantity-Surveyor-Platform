---
name: Clerk preview proxy isolation
description: Preview/proxy isolation, external live-key hostname selection, and bounded Clerk initialization.
---

`guardianposse.ai` is the production primary domain for the user's separate
Vercel app and must remain there. Do not propose attaching it to the Replit
deployment merely because Clerk uses that domain.

**Why:** The user explicitly confirmed this hosting separation and corrected a
recommendation to move the domain. A Vercel error response does not authorize a
hosting migration.

**How to apply:** Preserve Vercel website DNS and external Clerk ownership.
The user requires working SSO and, after explicit clarification, selected
Replit-managed Clerk for hosted Replit apps rather than Replit-account OAuth
or the separate Vercel Clerk instance. Preserve Vercel hosting and existing
identity-owned data; do not continue satellite registration by default.
Replit-managed Clerk has distinct development and production user stores;
its users do not automatically share the external Vercel Clerk identity.
Shared identity must not merge application ownership or weaken authorization;
offline Hub access cannot depend on a live cloud login.

**Why:** Confusing Replit-account login, Replit-managed Clerk and external
Clerk led to incompatible live credentials in Preview. The user explicitly
selected managed Clerk when these choices were explained.

**How to apply:** Use the supported managed provisioning flow, not a new
Clerk CLI application or manual key restoration. Managed development-key
warnings are expected in Preview. Treat a rendered sign-in form separately
from a completed user session, existing-record access, and production acceptance.

Platform artifacts, including CRM, must not pass the managed Clerk proxy URL to development previews, even if that value is present in the Vite environment. Development loads Clerk directly; production continues to use the configured same-origin `/api/__clerk` proxy. Resolve the publishable key from the browser hostname so multi-domain builds receive the correct key.

**Why:** The API Clerk proxy intentionally no-ops outside production. If a production-style proxy value reaches Vite development, Clerk requests its browser script from the disabled endpoint, receives JSON/401, and the runtime error overlay replaces the application.

**How to apply:** Keep offline mode conditional on the publishable key. Preserve canonical ClerkProvider wiring. If production proxy configuration is inherited by development, isolate it in Vite's serve configuration, not by changing managed secrets or the production proxy. Preserve the configured proxy for production builds, and verify the rendered sign-in page and browser logs.

Bound sign-in SDK identity initialization separately from API-token exchange.
Repeated unresolved SDK notifications must not restart that deadline or erase
a terminal error.

With an externally managed live Clerk key, the SDK's host-derived key helper
does not treat the configured live key as a fallback: it derives a new key for
`clerk.<incoming-host>`. Only development keys are preserved automatically.

**Why:** Switching to live credentials caused Preview to request Clerk's script
from an invented Clerk subdomain of the development host.

**How to apply:** Keep Preview's frontend and API on the explicitly configured
external instance. Preserve separately verified production-domain mapping.
Validate the actual provider script and environment endpoints; secret presence,
passing type checks, and HTTP 200 from the application do not establish that
Clerk's domain is activated or that a human can sign in.

Check public DNS and the workspace's actual network destination independently
when an external Clerk hostname still returns an old hosting provider's 404.

**Why:** Public CNAME records matched Clerk's instance-reported targets while
the workspace resolver still reached the previous Vercel address. Direct,
TLS-verified checks against the newly resolved Clerk addresses separately
exposed an HTTPS handshake failure; DNS correctness alone was not readiness.

**How to apply:** Obtain required CNAME targets from the actual external Clerk
instance, compare public answers, and verify HTTPS without disabling certificate
checks. A temporary curl address override is diagnostic only, never an app
configuration or certificate workaround. Do not rewrite already-correct DNS
or remove CAA records that already permit Clerk's certificate issuers.

External production Clerk credentials remain restricted to their configured
domain; a working HTTPS endpoint does not authorize a Replit preview origin.

**Why:** After certificate deployment, the Clerk browser script loaded with
verified TLS, but the environment endpoint accepted guardianposse.ai and
rejected the actual development preview origin with `origin_invalid`.

**How to apply:** Distinguish certificate readiness from origin admission.
Use matched development-instance credentials for Preview and matched
production-instance credentials for the registered live domain. Never weaken
origin checks or infer a successful human sign-in from an environment response.

**Why:** The CRM session gate was reported stuck verifying again. An exchange
timeout cannot help while the SDK has not yet supplied an identity and no
exchange has started.

**How to apply:** Offer bounded recovery without trusting an old actor's stored
token, clearing entered CRM records, or bypassing verification. Preserve
same-actor edits during refresh; reload recovery is appropriate only when an
initial actor has not yet been established.

The operator subsequently reported connecting a separate production login to
the sandbox at `guardianposse.ai` and linking that sandbox to the desktop by
VPN. Treat this as operator-reported topology, not verified provider settings
or permission to replace the workspace's managed identity.

**Why:** Earlier production-versus-preview identity confusion caused a major
login problem; a shared domain or reachable VPN does not identify the intended
identity issuer, application owner or deployment receiver.

**How to apply:** Verify the intended production issuer, exact domain,
desktop receiver and ownership mapping before exchanging deployment material.
Preserve existing accounts and records; do not merge by email or move DNS on
the strength of this report. Keep private Apple signing keys at their approved
signer and exchange signed artifacts and public verification evidence instead.

Diagnose preview transport failures separately from identity rejection. A
browser network error without an API response is not proof that Clerk rejected
the credential.

**Why:** In a synthetic browser comparison, the same exchange failed with
cookie-free fetch but returned HTTP 200 with same-origin credentials. That
observed difference did not establish the gateway's underlying cause or
qualify the protected workflow.

**How to apply:** Compare status and redirect metadata without recording tokens.
The approved transport correction permits same-origin gateway cookies, not
ambient-cookie identity authority. Keep bearer verification independent of
cookies, bind the result to the selected identity, and retain account-switch
invalidation. Apply this transport boundary to downstream protected reads as
well as the exchange; restoring cookie-free fetch in a polling reader can
reintroduce the same Preview-access failure after sign-in succeeds. Recheck
the real protected destination rather than only exchange success; a synthetic
browser pass is not published/native acceptance.