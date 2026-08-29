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