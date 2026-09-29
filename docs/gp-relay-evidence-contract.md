# GP relay evidence acceptance — receiver handoff

This is the **proposed** contract for the existing VeriGate sender, not proof
that the GP receiver has implemented it. The target is the separately deployed
`gpcybersecurity.com` Fleet API. Registration and check-in use
`POST /local-agent/api/relay/register` and `/checkin`; the proposed evidence
endpoint is `POST /local-agent/api/relay/evidence`.

The operator identified `https://ai-comic-art.replit.app` as the published
Replit app behind `gpcybersecurity.com`. On 2026-09-28, both hosts returned
HTML to `OPTIONS` on registration and check-in; that is **not** a validated
JSON Fleet API contract. Both returned **404** for `OPTIONS` on the evidence
endpoint, and an unauthenticated POST containing an invalid, non-evidence
probe also returned **404** on both hosts. No valid or synthetic evidence was
sent to production. The
connected GitHub repository named `guardian-posse-cybersecurity` does not
contain this evidence route; do not assume its older source is the running
GP deployment.

## Request and acknowledgement

The sender transmits an authenticated `verigate_attestation` JSON body with
`relay_id` and `receipt` (including `receipt_id` and `digest`). It sends
`X-Idempotency-Key: <receipt_id>`. The receiver must authenticate the relay,
bind it to its authorized project, validate the receipt, enforce the
idempotency key for that project, and durably record acceptance **before**
returning a 2xx JSON acknowledgement:

```json
{
  "status": "accepted",
  "ack_id": "receiver-generated-stable-id",
  "receipt_id": "exact-request-receipt-id",
  "digest": "exact-request-digest"
}
```

On an exact retry, return the original `ack_id`, matching `receipt_id` and
`digest`, and `status: "already_accepted"`. Reuse of a receipt ID with
different content must be rejected, never treated as an accepted retry.
The sender treats HTML, malformed JSON, a mismatched digest/ID, or a bare 2xx
as **failure**, not governance evidence. Neither acceptance nor a checksum
alone establishes that an unsigned source is trustworthy or compliant.

## Production proof gate

1. Identify the actual deployed GP Fleet API source and route owner. Add a
   receiver test proving authentication, project scope, durable ack and
   idempotent retry.
2. First run the sender contract test locally using a mocked response (no
   production data or credentials). Then send one explicitly labelled,
   non-sensitive synthetic receipt to the verified GP staging/production
   receiver, with the owner's authorization.
3. Match the returned `ack_id`, receipt ID and digest to a retained GP-side
   governance record. Confirm a replay yields the same ID, a mismatched
   digest is rejected, and the source receipt is visible to an authorized
   reviewer. Do not enable containment or advertise a completed governance
   chain on the strength of heartbeat or HTTP status alone.