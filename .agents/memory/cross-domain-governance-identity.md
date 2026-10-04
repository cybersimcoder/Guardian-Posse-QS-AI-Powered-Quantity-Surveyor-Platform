---
name: Cross-domain governance identity
description: Authorization boundary when showing Pi evidence beside project-owned Governor decisions.
---

Do not equate an email asserted by a platform/offline session with ownership of a project in the Clerk-governed QS domain. A combined evidence feed must authorize each source under its own verified identity and tenant scope. If one identity cannot be proven, omit only that source with an explicit gap; do not hide independently authorized signed Pi evidence.

**Why:** A platform account can carry an email without proving control of that mailbox. Reusing it for project-owner joins could expose someone else's decision receipts. Conversely, treating an unavailable optional project source as fatal erased valid Pi evidence.

**How to apply:** Legacy QS projects retain their validated Clerk identity path. Local-only projects use a separate namespace owned by an active server-verified local account ID, with current database role checks. Reject mixed authentication contexts. Scope Pi receipts by their independent stable owner ID. Never stitch the streams by name, email, numeric project ID, IP, time, or a client-supplied role; require an explicit, verified cross-source binding before claiming one end-to-end decision.

Local project registration establishes only that namespace's ownership record.
It must not claim to import existing journals, enable Governor execution, or
prove physical Mac acceptance. Equal numeric IDs across namespaces are unrelated.

**Why:** The operator approved safe local-project receipt access while preserving
the working Mac and existing email-owned projects. Creating a local account does
not justify claiming historical projects or interpreting registration as mission
activity.