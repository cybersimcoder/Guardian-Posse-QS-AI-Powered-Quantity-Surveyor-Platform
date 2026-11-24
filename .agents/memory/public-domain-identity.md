---
name: Guardian Posse public-domain identity
description: Preserve guardianposse.com in the browser without an unrelated primary-domain or authentication migration.
---

Visitors entering guardianposse.com should keep that hostname in their browser,
rather than being forcibly redirected to kojie.works.

**Why:** The operator explicitly requested Guardian Posse's own domain remain
visible, provided existing functionality is preserved.

**How to apply:** Do not add guardianposse.com back to blanket Kojie alias
redirects. Keep this distinct from the search-engine canonical, other domains'
redirect policies, authentication settings, API endpoints and integrations.
Any wider domain or canonical migration requires its own scope and verification.

Guardian Posse's primary domain is **guardianposse.com**, not kojieai.com or
kojie.works; this intended identity includes Pi cloud reporting.

**Why:** The operator explicitly identified the primary-domain mismatch after
personally confirming working Pi reporting at kojie.works.

**How to apply:** Plan a staged reporting-domain migration rather than a global
string replacement. Preserve working legacy ingestion during transition, node
credentials, historical records, local Hub destinations and authentication
ownership. Verify direct authenticated reporting at the new hostname before
switching installed devices; a website alias alone does not prove this.

Retained setup and receipt retries keep their original destination. Treat a
default-address change, a signed receipt and new-host acceptance as separate
facts; a cached acknowledgement from an earlier destination is historical.

**Why:** The receipt signature binds the source content, not the HTTP hostname.
An alias can route correctly while an installed identity still lacks admission
or the intended owner binding on the new reporting path.

**How to apply:** Require explicit same-key destination changes, preserve exact
retry bytes and rollback, and require fresh destination-bound acknowledgement
plus independent owner readback before calling a device migrated.

Every writer sharing a receipt chain must participate in sender serialization.
A new helper's lock does not serialize an older installed sender that ignores it.

**Why:** Physical-target readback identified an older deployed reporter without
the concurrency protections present in the prepared source candidate.

**How to apply:** Match installed bytes before planning a parallel live probe.
Do not run another signer against the same key/chain while an uncoordinated
sender is active. Require an explicitly approved serialized maintenance method
instead of assuming current repository behavior is already installed.

The operator separately confirmed **guardianposse.com** as the intended live
Clerk domain during the external-credential cutover.

**Why:** The supplied external production instance used a different domain;
the operator explicitly chose guardianposse.com for authentication.

**How to apply:** Align the existing Clerk instance and its verified DNS/key
configuration with this domain after disclosing cutover effects. Do not create
a replacement identity store, merge owners by email, or change unrelated domains.

The operator reported creating `sales.guardianposse.com` on 2026-11-15.
Its intended application/hosting destination was not yet specified.

**Why:** This is a possible separate hostname, not permission to disconnect
the main Guardian Posse domain or move its identity store.

**How to apply:** Clarify the subdomain's purpose before proposing routing,
authentication or hosting changes. Treat reported creation separately from
public DNS resolution, HTTPS qualification and application admission.
