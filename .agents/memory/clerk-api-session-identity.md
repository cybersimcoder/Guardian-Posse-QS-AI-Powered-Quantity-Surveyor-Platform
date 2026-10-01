---
name: Clerk API-session identity continuity
description: Preserve the verified Clerk subject through an established API-session exchange without changing subscription or trial identity namespaces.
---

An API-session wrapper for a verified Clerk login must retain the canonical server-verified Clerk subject. A verified email and a Clerk user ID are not interchangeable account keys.

**Why:** Subscription and trial records may already use the Clerk subject. Falling back to the email after changing authentication transport can hide an existing purchase or create an apparently new trial for the same person.

**How to apply:** For Talent Scout's established session exchange, verify the Clerk session on the server before preserving its subject in the signed API session. Use the existing API-session transport consistently. Never mint identity from a client-supplied user ID; keep genuine legacy email-keyed sessions distinct.

Client caches and editable state must follow the stable actor, not a token fragment or the current email alone.

**Why:** Refreshing a credential must not discard the same person's edits; changing actors must not retain another person's candidate data. Query keys alone do not protect mount-loaded tables, selected dialogs, or late request responses.

**How to apply:** Scope queries and materialized page state to the canonical actor. Suppress mismatched state during rendering, ignore late responses from a previous actor, and clear selections on actor changes. Decoded claims select a cache namespace only; the server remains responsible for authorization.