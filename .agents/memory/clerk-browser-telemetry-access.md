---
name: Clerk browser telemetry access
description: Browser telemetry access must use Clerk’s server-verified session cookie rather than a custom bearer exchange based on client identity claims.
---

Browser telemetry reads and streams must be authorized with `getAuth(req)` from Clerk’s Express middleware. Browser code should send cookies with `credentials: "include"` and must not place a user ID, session token, or custom bearer token in a URL or manually-built Authorization header.

**Why:** A server-side Clerk user lookup only confirms that a supplied user ID exists; it does not prove that the browser owns that identity. Minting a long-lived API JWT from that value would allow impersonation and bypass the telemetry read gate.

**How to apply:** Keep any Clerk-to-custom-JWT exchange limited to callers that already arrive with a Clerk-verified request. Use a Clerk-or-existing-service-auth middleware only where backward-compatible non-browser service access is required. For signed telemetry, show `Verified (Ed25519)` only for cryptographically valid receipts; distinguish accepted legacy transport receipts explicitly.

White-label workspace access requires an explicit active membership tied to the verified Clerk identity; registry contact fields are never access grants. Tenant telemetry must be constrained to the exact approved source identifiers. Public registry responses must omit source assignments, contacts, CRM references, and internal notes.

**Why:** Contact metadata and public branding configuration are not authorization data. Treating them as grants or exposing source identifiers leaks operational information and makes tenant scoping depend on mutable presentation records.

**How to apply:** Keep a public-safe registry projection separate from the administrator projection. Resolve approved-but-unseen sources as unknown placeholders rather than broadening telemetry queries or inventing data.