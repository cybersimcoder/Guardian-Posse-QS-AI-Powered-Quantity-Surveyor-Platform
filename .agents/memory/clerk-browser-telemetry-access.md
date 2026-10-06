---
name: Clerk browser telemetry access
description: Telemetry requires server-verified Clerk identity; authenticated API exchanges preserve the same immutable owner subject.
---

Browser telemetry reads and streams require either a server-verified Clerk session or a server-signed API exchange issued from an already verified Clerk request. Both must resolve to the same immutable Clerk owner subject. Email-only sessions and caller-supplied user IDs are never hosted fleet identities. Conflicting cookie and exchange subjects must fail closed.

Cookie-less, verified API exchanges must remain usable on narrowly scoped owner telemetry routes without requiring browser-provider decoration. Never extend that exception to global/admin routes or cookie-bearing requests.

**Why:** A valid exchanged owner can otherwise be rejected before reaching the route's owner check, especially when the browser provider is unavailable. Skipping decoration for cookie-bearing requests would also remove the evidence needed to detect conflicting subjects.

**How to apply:** Test the full application middleware chain, not just the isolated router. Keep exact-path exchange exceptions distinct from the ticket/signature-authenticated machine endpoints, and retain Clerk verification whenever cookies are supplied.

Cookie-only browser sessions also need verified-subject cache partitioning;
an absent exchanged token is not a stable user identity.

**Why:** Two signed-in subjects can both have a null exchange token during
session transitions, leaving token-only query keys unchanged.

**How to apply:** Change owner-scoped query identity immediately when the
verified subject changes and reject stale-session mutations. Cache markers
are client isolation only; they never authorize access or replace server
verification.

**Why:** A server-side Clerk user lookup only confirms that a supplied user ID exists; it does not prove that the browser owns that identity. Minting a long-lived API JWT from that value would allow impersonation and bypass the telemetry read gate.

**How to apply:** Keep any Clerk-to-custom-JWT exchange limited to callers that already arrive with a Clerk-verified request. Send cookies with `credentials: "include"` and use the shared authenticated request helper when an exchanged API session is needed. Never put session tokens in URLs or mint an exchange solely from a client identity claim. Preserving an exchange subject grants no cross-domain Governor authority or broader fleet scope. For signed telemetry, show `Verified (Ed25519)` only for cryptographically valid receipts; distinguish accepted legacy transport receipts explicitly.

White-label workspace access requires an explicit active membership tied to the verified Clerk identity; registry contact fields are never access grants. Tenant telemetry must be constrained to the exact approved source identifiers. Public registry responses must omit source assignments, contacts, CRM references, and internal notes.

**Why:** Contact metadata and public branding configuration are not authorization data. Treating them as grants or exposing source identifiers leaks operational information and makes tenant scoping depend on mutable presentation records.

**How to apply:** Keep a public-safe registry projection separate from the administrator projection. Resolve approved-but-unseen sources as unknown placeholders rather than broadening telemetry queries or inventing data.