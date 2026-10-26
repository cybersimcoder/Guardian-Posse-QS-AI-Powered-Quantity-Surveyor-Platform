---
name: Clerk preview proxy isolation
description: Environment and hostname boundaries for Replit-managed Clerk loading across platform artifacts.
---

Platform artifacts, including CRM, must not pass the managed Clerk proxy URL to development previews, even if that value is present in the Vite environment. Development loads Clerk directly; production continues to use the configured same-origin `/api/__clerk` proxy. Resolve the publishable key from the browser hostname so multi-domain builds receive the correct key.

**Why:** The API Clerk proxy intentionally no-ops outside production. If a production-style proxy value reaches Vite development, Clerk requests its browser script from the disabled endpoint, receives JSON/401, and the runtime error overlay replaces the application.

**How to apply:** Keep offline mode conditional on the publishable key. Preserve canonical ClerkProvider wiring. If production proxy configuration is inherited by development, isolate it in Vite's serve configuration, not by changing managed secrets or the production proxy. Preserve the configured proxy for production builds, and verify the rendered sign-in page and browser logs.

Bound sign-in SDK identity initialization separately from API-token exchange.
Repeated unresolved SDK notifications must not restart that deadline or erase
a terminal error.

**Why:** The CRM session gate was reported stuck verifying again. An exchange
timeout cannot help while the SDK has not yet supplied an identity and no
exchange has started.

**How to apply:** Offer bounded recovery without trusting an old actor's stored
token, clearing entered CRM records, or bypassing verification. Preserve
same-actor edits during refresh; reload recovery is appropriate only when an
initial actor has not yet been established.