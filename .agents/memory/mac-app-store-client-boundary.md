---
name: Mac App Store client boundary
description: What the App Store Mac product may contain versus the direct-download Hub app.
---

The Mac App Store product is a sandboxed client only (separate app ID). It connects to a Hub the customer already runs, or the hosted service, after explicit user confirmation. It never installs or runs Hub services, embeds the repository, or self-updates. The direct-download signed DMG keeps the full Hub installer.

**Why:** Apple's sandbox forbids installing PostgreSQL/Ollama/launch agents; the owner chose a client-only App Store product while keeping the full installer outside the store.

**How to apply:** Keep App Store entitlements to sandbox, network client and user-selected files. Any new client file must pass the source gate. Apple enrollment, certificates, profiles, uploads, TestFlight and review are owner-only and stay labelled NOT DONE until evidence exists.

**White label (decided 2026-12-06):** the user wants the Hub-to-TestFlight path to move toward one codebase with white label. App Store clients share one code folder; each customer differs only by a brand file (names, bundle ID, hosted address, accent). Never fork client code per customer. White-label brands must be submitted from the customer's own Apple account (Guideline 4.2.6). The "official test" the user means is Apple TestFlight and App Review.

**How to apply:** Extend the guided release flow rather than adding separate per-customer steps; it may never mark an Apple step done.

**Brand export from Governance WhiteLabel (2026-12-06):** brand files may be exported only by a workspace superuser and only while the latest launch approval matches the current configuration digest; the result must pass the client's own `validateBrand`. Company/product name and accent come from the approved workspace; bundle ID, hosted address and assistant name are export-time inputs recorded in the audit entry (they are not part of the approval digest).

**Why:** one source of truth for customer branding without pretending GP approval is Apple acceptance.

**How to apply:** if bundle ID or hosted address should become approval-bound, add them to the workspace configuration digest rather than trusting export inputs.

**Hosted sign-in origins (checked 2026-12-07):** hosted Grid email/password sign-in stays same-origin (auth proxy under the hosted site); Google sign-in navigates through Google and the Replit-managed auth gateway. Those extra origins live in the brand's `signInOrigins` and are allowed in-app only for the hosted connection.

**Why:** Apple reviewers use the hosted option; sign-in that escapes to the browser leaves the app signed out.

**How to apply:** Re-derive the chain from the live auth configuration whenever providers change; never widen to wildcards or local Hubs. Policy tests do not prove Google accepts an embedded window — that stays a TestFlight check.

**Brand provenance check (2026-12-07):** the Mac build tools cannot read the WhiteLabel audit log, so they compare the brand file's exact-byte SHA-256 with a downloaded export record (a copy of the audit entry) or a hash copied from the console. Edited/mismatched files block; no record is labelled NOT MATCHED but does not block (the check is optional and the in-repo first-party brand has no export).

**How to apply:** never treat NOT MATCHED as approved, and keep telling operators to confirm the audit entry in the governance log; a match is administrative only.
