---
name: Edge verification gate topology (atombeam vs verified-legal-ai)
description: Disambiguates what "the edge verification gate" means across artifacts and where the login a user hits actually comes from.
---

# "Edge Verification Gate" spans two artifacts

When a user complains "the edge verification gate redirects to a Guardian Posse / kojie login," do NOT look for a redirect in atombeam-grid — there isn't one.

- **atombeam-grid** has `/verigate` (VeriGate **spec/disclosure** page) and `/rtos`, `/rtos-sdk` (RTOS spec + SDK validator). All are public, no auth, no redirect. Wouter base is set (`base="/atombeam-grid"`) so internal `<Link>`s resolve under the subpath; `/api/rtos-sdk-check` is on the PUBLIC api-server router.
- The **live, interactive** verification product is the separate **verified-legal-ai** artifact. Its `/`, `/legal`, `/process` are public, but `/demo`, `/corpus`, `/replay` are **intentionally Clerk-gated** (`Show when="signed-out" → Redirect to /sign-in`, copy "Access the verification workspace"). That sign-in IS the "guardian qs login" users see.

**Why:** atombeam's Legal-vertical "live product" CTA links to `/verified-legal-ai/`; following it into a demo hits the by-design Clerk gate. The login is a product decision, not a bug.

**How to apply:** If asked to "fix" that login, first confirm whether the user wants the gated demo made public (a real auth/product decision — ask before removing the gate). For discoverability of the SDK validator, link `/rtos-sdk` from Home (base-prefixed `<a href={`${BASE}rtos-sdk`}>`) and from the `/verigate` header (`<Link href="/rtos-sdk">`).
