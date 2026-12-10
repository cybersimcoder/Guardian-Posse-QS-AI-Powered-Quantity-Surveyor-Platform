# Synthetic examples

All input records, identifiers, and verifier results below are fictional teaching
fixtures. They are not usable signatures, device evidence, or assessment findings.

## Verified local receipt with relay queued — Jacob

**Input:** Authorized Hub receipt `SYN-R001`, `2026-10-01T08:15:02-05:00`, records local evidence finalization with overall `DEGRADED` because relay is queued. At `2026-10-01T08:15:04-05:00` the local verifier result `SYN-V001` reports that the required finalized local receipts, run-scoped chain and terminal seal passed with the enrolled trust configuration. No receiver acknowledgement supplied.

- **What happened:** Jacob summarizes the Hub receipt: the evidence was finalized locally and queued for relay.
- **Where and when:** Demo Hub, `2026-10-01T08:15:02-05:00` (`SYN-R001`).
- **Recorded outcome:** `DEGRADED`; relay still queued.
- **What was verified:** `SYN-V001` passed the finalized local chain and terminal seal checks at `2026-10-01T08:15:04-05:00`.
- **What remains unknown:** Receiver acceptance was not verified. No assessment judgment recorded.
- **Next human check:** Look for the receiver acknowledgement bound to `SYN-R001`.

## Unverified operational log — SpiderClaw

**Input:** Authorized Pi agent log `SYN-L002`, `2026-10-01T13:16:00Z`: `Collector connection timed out`. No receipt or verifier output supplied.

- **What happened:** SpiderClaw summarizes a Pi agent log that reports a collector connection timeout.
- **Where and when:** Demo Pi network-agent service, `2026-10-01T13:16:00Z` (`SYN-L002`).
- **Recorded outcome:** The log reports a timeout; no terminal receipt is available.
- **What was verified:** No cryptographic verification result was available.
- **What remains unknown:** The log alone does not establish the cause, whether the Hub received the request, or current service health.
- **Next human check:** Compare the authorized Hub collector log for the same time window.

## Rejected verification with incomplete event — SpiderClaw

**Input:** `SYN-R003` claims `ACCEPTED` for a network-agent request at `2026-10-01T13:20:00Z`. Approved local result `SYN-V003`, `2026-10-01T13:20:08Z`, rejects the signer-to-enrolled-key binding. A separate checksum comparison matched; no terminal receipt supplied.

- **What happened:** SpiderClaw summarizes a submitted receipt that claims a request was accepted.
- **Where and when:** Claimed source Demo Pi, claimed time `2026-10-01T13:20:00Z` (`SYN-R003`).
- **Recorded outcome:** The submitted receipt says `ACCEPTED`. Outcome unconfirmed; no terminal receipt available.
- **What was verified:** The bytes matched the supplied checksum, but `SYN-V003` rejected the signer binding at `2026-10-01T13:20:08Z`. The receipt was not authenticated.
- **What remains unknown:** The receipt does not establish who issued it or whether the request was executed, denied or completed.
- **Next human check:** Compare the exact receipt's signer reference with the authorized local enrollment record.
