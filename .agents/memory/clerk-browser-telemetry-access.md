---
name: Clerk browser telemetry access
description: Browser telemetry access must use Clerk’s server-verified session cookie rather than a custom bearer exchange based on client identity claims.
---

Browser telemetry reads and streams must be authorized with `getAuth(req)` from Clerk’s Express middleware. Browser code should send cookies with `credentials: "include"` and must not place a user ID, session token, or custom bearer token in a URL or manually-built Authorization header.

**Why:** A server-side Clerk user lookup only confirms that a supplied user ID exists; it does not prove that the browser owns that identity. Minting a long-lived API JWT from that value would allow impersonation and bypass the telemetry read gate.

**How to apply:** Keep any Clerk-to-custom-JWT exchange limited to callers that already arrive with a Clerk-verified request. Use a Clerk-or-existing-service-auth middleware only where backward-compatible non-browser service access is required. For signed telemetry, show `Verified (Ed25519)` only for cryptographically valid receipts; distinguish accepted legacy transport receipts explicitly.