---
name: Package delivery proof scope
description: Integrity and readiness evidence required for multi-component customer installation receipts.
---

Package manifests and receipts must bind integrity evidence to the exact runtime archives, bundles, codebooks, or executables delivered to the customer. Hashing representative source files or metadata does not prove the installed bytes.

When shared runtime payloads are stored in an external integrity record, the manifest’s SHA-256 anchor and that record are the single authoritative trust root; duplicated per-component copies must not override or be independently trusted.

**Why:** A source hash can pass while the shipped runtime has changed, and one shared health endpoint can be healthy while selected capabilities or standalone services were never activated.

**Why:** Content-addressed build chunks and repeated manifest entries drift independently; treating a copied entry as a second trust root can reject valid current delivery media or create ambiguity about which bytes are authorized.

**How to apply:** Verify the anchored shared record first, then every selected delivered artifact, recording expected and actual digests. For multi-component archives, verify archive members and manifest entries at the exact paths consumed by the installer; successful source builds do not prove correct package layout. Run an explicit activation stage for each selected component and execute its distinct local readiness probe. Bind receipt component IDs to the server-authorized execution scope with exact set equality; a receipt may not narrow or substitute that scope. Any unsigned, unmapped, pending, or failed component keeps the receipt `NOT_READY`.

For content-addressed API builds, regenerate in dependency order: build the delivery files, update their paths and digests in the shared integrity record, hash that completed record, then update the manifest trust-root digest and any intentionally duplicated runtime declaration. Rebuilding after anchoring invalidates the anchor.

Evidence Collection and Evidence Tracking are separate customer package boundaries. Collection runs explicitly approved jobs and emits bounded metadata, hashes, provenance, and references; Tracking preserves evidence and receipts after collection.

**Why:** Calling custody storage a collector overstates its behavior, while bundling a collection worker into every install silently expands source access and operational authority.

**How to apply:** Keep the collection worker optional and governed; dependency closure may add trust and custody services but never implies collector authorization. Package copy, training, activation stages, and readiness receipts must preserve the distinction.

MINT-Pi telemetry and the MINT Network Gateway are separate package boundaries. Telemetry may inventory bounded local interface metadata without outbound sockets or device changes; gateway claims require privileged installer hardening and packet-level evidence.

**Why:** A telemetry receipt cannot prove routing, segmentation, firewall enforcement, peer discovery, switch polling, or rollback, and presenting it as gateway readiness would materially overstate the installed capability.

**How to apply:** Keep telemetry optional and architecture-bounded, hash MAC values, omit addresses and payloads, and fail readiness unless the local no-egress service is active with a fresh receipt. Do not catalog the gateway until its installer and acceptance evidence are independently sufficient.