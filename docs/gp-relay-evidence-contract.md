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

The local VeriGate receipt endpoint permits anonymous browser-demo ingest for
local storage, but **only a request authenticated with an active VeriGate device
key may initiate outbound delivery**. New device keys require an authenticated
admin to issue them. Previously issued keys remain valid until revoked and
should be reviewed before enabling GP evidence delivery. The receipt is stored before that attempt;
a repeated ID with different content is rejected. An identical retry reports
the stored result without a new outbound attempt. Failed/pending deliveries
are not automatically replayed yet. The receiver must not treat a keyed source
as independently verified code or physical device identity.

The proposed receipt body carries a digest and a verdict, **not the original
payload**. GP cannot independently re-derive that verdict from this message
alone. The acknowledgement proves at most receipt-bound acceptance; a separate
source-verification and raw-input custody contract is needed for a stronger
verdict or compliance claim.

Relay status distinguishes credentials configured, last check-in attempt, and
last successful JSON check-in. An HTML response, HTTP error, or credentials
alone never makes the transport online; even a successful check-in does not
prove evidence acceptance or that any tool was executed.

## Production ledger audit (2026-09-29)

A read-only query against this workspace's published database found 259
`verigate_receipts` rows marked `relayed`. All 259 have an empty `{}` GP
acknowledgement, without an `ack_id`, bound receipt ID, or digest. No device keys
were present in that production database at the time of the query. These are
**historical delivery markers, not receiver-bound acknowledgements**. They
must not be counted as GP custody or successful independent verification.
The development API now projects the distinction without rewriting those
rows. Its publication and the receiver-side retained record still need to
be separately confirmed. Similarly, the published database had no VeriGate²
runs or receipts at that time; no live VeriGate² evidence use was established.

Until receipts carry an authorized owner identity, the global receipt history
must remain admin-only. A device-key digest does not establish verified code,
and VeriGate²'s locally constructed non-keyed hashes only allow internal field
and chain-consistency checks; they do not authenticate the source or retain the
input needed for independent verdict re-derivation.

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