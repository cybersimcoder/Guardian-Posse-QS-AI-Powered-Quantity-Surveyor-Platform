---
name: Clerk preview proxy isolation
description: Environment boundary for Replit-managed Clerk script loading across Guardian QS and AI Governance Evidence.
---

Guardian QS and AI Governance Evidence development previews must not pass the managed Clerk proxy URL to the browser, even if that value is present in the Vite environment. Development loads Clerk directly; production continues to use the same-origin `/api/__clerk` proxy. Resolve the publishable key from the browser hostname so multi-domain builds receive the correct key.

**Why:** The API Clerk proxy intentionally no-ops outside production. If a production-style proxy value reaches Vite development, Clerk requests its browser script from the disabled endpoint, receives JSON/401, and the runtime error overlay replaces the application.

**How to apply:** Keep offline mode conditional on the publishable key. Ignore the proxy URL only in Vite development, preserve it for production builds, and verify both the rendered sign-in page and browser logs after changing Clerk wiring.