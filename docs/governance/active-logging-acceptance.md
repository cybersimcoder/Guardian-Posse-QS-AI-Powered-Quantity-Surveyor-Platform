# Active logging: online and offline acceptance

This is an evidence contract for desktop agents, SpiderClaw and HAK5/Pi 2. A log entry is evidence of the **specific observation named in it**, not proof that a device performed an action, that an action was authorized, or that an entire product is compliant. A service heartbeat is presence evidence, not action evidence.

## Boundaries

1. Preserve each product's existing admission and stop policy. Logging is not an authorization mechanism and never adds an executable action. For active tests, target, technique, time window, exclusions, stop state and named operator approval are checked at the execution boundary. A recorded Pi 2 key-to-campaign association is not a signed command.
2. Record a durable local event before acknowledging a governed decision or attempting a governed side effect. Include an event ID, product/source ID, event time, outcome/phase, policy or approval reference, and hashes or opaque references to relevant input and output. Do not retain prompts, PCAP bytes, commands, private keys, tokens or credentials in the governance log.
3. Local storage must recover from an ordinary restart, preserve order and reject corrupted state. Identify its actual proof strength: a local hash chain detects alteration when checked against a trusted head but is not an external signature or immutable anchor. An abandoned writer lock after a crash is a fail-closed maintenance condition, not permission to delete the lock while a writer might still be active.
4. When the Hub is unavailable, retain the exact event for later delivery. Retry must not re-run the action. Only an idempotent, identity-bound acknowledgement for that event permits the pending copy to be cleared. Report **local proof; relay queued** separately from **Hub received and verified**. A network attempt or a generic 2xx is not proof of the device's physical outcome.
5. A Hub record must identify its source and authorization context and provide an owner-scoped read/verification path. A Hub-only issuance record is not a device-signed execution result. Record denied, timed-out and stopped attempts with the same honesty as accepted attempts.

## Release acceptance

For each supported installation, record a clean-device test with the exact release digest and public trust root. Exercise allowed, denied, stopped and failed actions without creating unauthorized activity. Disconnect the Hub, cause a locally recorded event, restart the local service, reconnect, and confirm exactly one matching Hub receipt. Tamper with a pending event and verify that neither local nor Hub status reports success. Revoke the source and verify new events are rejected. Check export/verification with an independent reader and capture the event IDs and expected/actual digests in the acceptance record.

Until these tests pass on the target hardware for each product, claim only implemented logging and the specific validated fixture paths. Do not claim complete continuous coverage, device attestation, physical capture, or regulatory certification.

## Current implementation limits

- Desktop Hub intake acknowledges **session-credential-authenticated receipt metadata** after sequence and predecessor checks. The desktop verifies its local receipt chain before sending, but the Hub does not independently verify the local seal or attest the physical machine.
- SpiderClaw's local journal is fsynced and hash-linked under a cross-process writer lock. Its export is local-only and not externally anchored; a relay HTTP success means **HTTP accepted**, not a matched, independently verified delivery. If a crash leaves its writer lock behind, stop all writers and have an operator inspect the journal and lock state before manual recovery; never automatically break a lock that may belong to a running writer.
- The Pi 2 Hub ledger records queue decisions and shared-bearer-reported outcomes. A stopped or expired campaign cancels pending work, but an already-polled command cannot be recalled by the Hub, and a bearer-reported result is **not device-signed execution evidence**. The separately signed Pi 2 evidence-upload path proves the accepted bytes and enrolled key, not what a HAK5 device physically did.