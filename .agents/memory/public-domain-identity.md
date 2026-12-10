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

For the public home and reviewed company pages, align initial and rendered SEO
identity to guardianposse.com; do not treat the hosting service's primary URL as
permission to change the operator's chosen identity.

**Why:** The search-readiness review found the static shell and rendered pages
asserting different canonical hosts. That conflict is distinct from the existing
alias redirects and authentication domains.

**How to apply:** Keep scoped company metadata consistent without bulk-replacing
other product URLs. A local correction must not be called a live correction until
the operator separately authorizes publishing and the deployed responses are checked.

Static company documents must be selected before a SPA catch-all, including clean
paths without a trailing slash.

**Why:** A production preview served the home shell for clean company paths even
though page-specific documents existed. Rendering later hid the source mismatch.

**How to apply:** Verify the built clean-path HTTP response, not just generated
files or development rendering. Preserve the fallback for real workspace and
authentication routes, and recheck the published host separately.

Guardian Posse's primary domain is **guardianposse.com**, not kojieai.com or
kojie.works; this intended company identity includes Pi cloud reporting but is
not the exclusive receiver for separately identified products.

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

Jacob's unified workspace has its own production domain, **gpjacob.com**.
The operator wants approved reporting domains across Governance WhiteLabel, the
Hub and offline Jacob, rather than forcing every product through the company
site's canonical hostname.

**Why:** The operator explicitly identified gpjacob.com as this application's
production domain while asking to retain working Pi reporting and make its
governance linkage visible to Jill.

**How to apply:** Preserve an explicitly selected Jacob receiver instead of
normalizing it back to the company domain. An approved origin never establishes
shared enrollment, identity, signing authority or custody across independent
databases. Keep receipt chains receiver-scoped; do not broadcast one retained
sequence to multiple receivers. Separately qualify admission and owner readback
before any installed Pi cutover. This product-domain decision does not migrate
the company website, Clerk authority or other products' canonical identities.
