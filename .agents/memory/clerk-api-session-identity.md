Polling views must not remount or cancel a request merely because their own token renewal sets the same account's API session to loading.

**Why:** Renewal can cause page flashing, reset the selected tab, or cancel the request waiting for the renewed token.

**How to apply:** Keep view identity stable through renewal, still clear on identity loss or session failure, and require a verified token for each protected request.
---
name: Clerk API-session identity continuity
description: Preserve the verified Clerk subject through an established API-session exchange without changing subscription or trial identity namespaces.
---

Validate session renewal against the server's actual token lifetime and the
browser's native timer range, not just short-lived test tokens or virtual timers.

**Why:** Browser delays above the signed 32-bit millisecond limit are clamped
to an almost-immediate callback. Long valid sessions can repeatedly clear and
renew themselves even though every provider and API exchange succeeds; fake
timers do not necessarily reproduce that limit.

**How to apply:** Use bounded renewal checkpoints and test browser-style delay
clamping, session retention, and eventual renewal near expiry. Preserve server
verification and account-change cancellation rather than shortening authority
checks or bypassing the gate.
Qualify each app's session lifecycle independently: fixing one app does not
establish safe timer behavior in sibling apps that exchange the same long-lived
API credentials.

The user confirmed that preview sign-in worked after bounded renewal was
introduced on 2026-11-03. This confirms that browser recovery, not that a
published build or every account/session was independently verified.

Identity transitions must invalidate and re-arm exchanges independently of the final rendered subject.

**Why:** React can batch an account disappearing and returning into an unchanged final subject.
Cancelling its pending exchange without re-arming its lifecycle can leave completion waiting forever.
The SDK can notify a new identity before React's account hook catches up; an
earlier listener snapshot can also lag the hook. Neither snapshot alone is
always the newest one.

**How to apply:** Resolve listener/hook disagreement against Clerk's current live
resource, reject stale hook snapshots and late responses, and preserve intentional
sign-out through same-account notification bounces. Retry must remain subscribed
even if identity reconciliation exits before starting an exchange; active exchanges
still own their cooldown. Bound waits before requests start as well as requests
themselves. Do not grant access merely to end a spinner; the API must still verify
the active account.

An API-session wrapper for a verified Clerk login must retain the canonical server-verified Clerk subject. A verified email and a Clerk user ID are not interchangeable account keys.

**Why:** Subscription and trial records may already use the Clerk subject. Falling back to the email after changing authentication transport can hide an existing purchase or create an apparently new trial for the same person.

**How to apply:** For established Talent Scout and CRM session exchanges, verify the Clerk session on the server before preserving its subject in the signed API session. A fresh SDK credential authenticates only the exchange; CRM calls continue using the subject-bound API session, not a shared SDK-token getter. Never mint identity from a client-supplied user ID; keep genuine legacy email-keyed sessions distinct.

Client caches and editable state must follow the stable actor, not a token fragment or the current email alone.

**Why:** Refreshing a credential must not discard the same person's edits; changing actors must not retain another person's candidate data. Query keys alone do not protect mount-loaded tables, selected dialogs, or late request responses.

**How to apply:** Scope queries and materialized page state to the canonical actor. Suppress mismatched state during rendering, ignore late responses from a previous actor, and clear selections on actor changes. Decoded claims select a cache namespace only; the server remains responsible for authorization.

Owner-scoped email identity must come from a Clerk-verified address. Custom user-ID claims cannot substitute for the canonical Clerk subject. A verified secondary administrator address may establish the existing administrator identity without changing the canonical subject.

**Why:** A signed session proves its subject, not ownership of an attached unverified email or authority asserted through a customizable alias claim. Email-keyed evidence joins could otherwise select another person's records.

**How to apply:** Require server-side verified email resolution, retain the canonical subject in exchanged sessions, and invalidate pending exchanges immediately on account-change events. Terminal exchange failures stop automatic refresh; transient failures use bounded delayed retries and an explicit user retry.

Bound the entire browser-to-API session handoff, including SDK credential acquisition and response parsing, not just the network request. Keep server verification authoritative when using an SDK-issued bearer credential instead of relying exclusively on cookies.

**Why:** A pending handoff can leave the completion page waiting indefinitely and make a retry button ineffective. A loaded Clerk user alone does not prove that the API received an acceptable credential.

**How to apply:** Account changes must cancel pending work; failures must survive route transitions and remain visible. Retry controls must update when their cooldown expires without depending on navigation or another auth event. Automated checks of these states do not establish that an existing user's published browser session now works.

A verified Clerk request subject and a subsequent provider user lookup are separate trust steps. A temporary lookup outage or rate limit must fail closed without being mislabeled as an invalid browser session. Explicit handoff retries should acquire a fresh SDK credential, not replay a potentially stale cached one.

**Why:** Generic rejection hides whether the credential failed, identity lookup was unavailable, email verification was missing, or the endpoint returned the wrong response. Reusing cached credentials can make an explicit retry ineffective.

**How to apply:** Retain canonical subject and verified-email requirements, return retryable provider failures without issuing a token, and show safe failure reasons. A passing mocked recovery test does not prove the user's preview session now completes.

Treat browser session storage as a fallible part of the handoff, including token
removal before the request and cleanup after a failure.

**Why:** Storage exceptions outside the exchange's try/finally can leave its
in-flight latch set without any visible failure. Cleanup can also throw again
and hide the original error, even when the API returned successfully.

**How to apply:** Bound storage operations inside the failure path, surface a
safe actionable storage error, stop automatic retries for blocked storage, and
allow explicit recovery after storage becomes available. Never grant access
merely because Clerk has loaded, or claim a reproduced failure path proves
the cause in a specific published browser.

Verify a reported sign-in failure through the real protected destination, not only
the callback, token exchange, or a placeholder destination.

**Why:** A destination rendering crash can look like another stalled sign-in
screen. Passing authentication tests with a mocked destination cannot detect that
failure, and an anonymous browser check cannot verify the signed-in page.

**How to apply:** Include the real destination in a route-level regression with
the endpoint's unavailable, selection-required, and populated response states.
Separate a repaired rendering error from proof that the user's live session works.

Cloud lead administration must accept the CRM's server-signed, Clerk-subject-bound
API session as well as the SDK's verified session. It must still resolve that
subject's live verified primary email against the canonical admin allowlist.
Legacy, platform and local email claims never establish a cloud administrator.

**Why:** Requiring only a raw SDK session at a downstream endpoint rejected the
CRM's successful exchange with a 401 even though the browser was signed in.

**How to apply:** Reuse the verified subject preserved by the exchange, not an
email/header join or a local admin flag. Keep offline identity and source-owned
cloud administration separate, and fail closed when live verification fails.