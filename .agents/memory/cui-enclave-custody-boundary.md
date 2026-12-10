---
name: CUI enclave custody boundary
description: Durable security rules for controlled-document custody, transfer, receipts, and deployment posture.
---

Mutable custody state must be cryptographically bound to the latest verified
receipt, not merely accompanied by a valid append-only receipt array. Lifecycle,
retention, recipients, key envelopes, transfers, and tombstones must fail closed
when the current snapshot no longer matches the signed state digest.

**Why:** A valid receipt chain alone does not stop direct edits to mutable
metadata. Retention and authorization can otherwise be bypassed while every
historical receipt still verifies.

**How to apply:** Verify both receipt linkage/HMAC and the current state digest
before every sensitive operation. Make expiry enforcement receipt-producing and
automatic on startup/request reconciliation.

CUI process and transport posture must be observed, not asserted. An enclave
label or environment switch is insufficient without the installed zero-egress
guard; a client-supplied certificate header is insufficient without direct TLS
peer verification.

**Why:** Configuration-only gates can accidentally enable plaintext processing
in a cloud-capable process, and proxy headers are caller-spoofable unless a
separate authenticated attestation contract exists.

**How to apply:** Require the authoritative enclave-mode predicate plus live
guard posture. Terminate mutual TLS directly or use a separately specified
trusted-proxy attestation design. Any test bypass must also require the test
runtime environment.

CRM integrations must send CUI directly from the browser to the configured
mTLS enclave endpoint once that installed boundary is organizationally admitted.
The ordinary CRM API and database may receive only explicitly approved non-CUI
projections. Identifiers, lifecycle states, ciphertext digests, filenames and
receipt metadata are not inherently non-CUI.

**Why:** Proxying plaintext through the general CRM/API process would silently
expand the accredited CUI boundary and make the CRM database a second custody
system.

**How to apply:** Treat the CRM as a thin control plane. Fail closed when the
enclave URL, authenticated session, direct client-certificate verification, or
enclave posture is unavailable; never replace the live call with a simulated
success.

Production mTLS identity must come from an approved organizational CA, not a
self-signed workspace CA. Enclave TLS may load complete PEM triplets from the
secret store or complete file-path triplets, but never partial or mixed modes.

**Why:** Generating a convenient local trust root would make issuance,
revocation, operator identity, and independent approval unverifiable while
appearing operational.

**How to apply:** Generate only server/client CSRs and private keys outside the
repository, submit CSRs to the approved CA, verify SAN/EKU/chain/key matches and
expiration, then configure exact HTTPS browser origins and per-operator client
certificates.

Jacob's initial desktop-boundary pilot must use fixed-schema synthetic fixtures
or explicitly approved non-CUI observations, not free-form network inventories.
Missing local collectors must remain unavailable, without a cloud substitute.
Process/mTLS health alone must never unlock custody.

**Why:** The requested CMMC desktop/network workflow precedes organizational
acceptance of an installed CUI boundary; infrastructure descriptions themselves
can reveal controlled information. A useful preparation pilot must not silently
become a cloud custody system.

**How to apply:** Keep proposals separate from observations, bind release
approval to the exact scope, and stop controlled operations before file reading
or request-body parsing. Native signatures, identity subscription tiers and
LAN connectivity do not substitute for complete installed-boundary evidence.