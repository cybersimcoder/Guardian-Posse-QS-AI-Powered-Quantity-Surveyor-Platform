# Jacob desktop hardening candidate

This is a source candidate stacked on the Jacob integration branch. It does
not install software, activate a Hub, change accounts, remove the hosted API
guard, or qualify a native release.

## Native access boundary

Every registered native IPC operation, including reads, model selection and
management controls, requires the main window's exact packaged document and
native frame identity. Hash-based tabs remain supported; queries, other local
files, child frames and other windows are rejected. The SpiderClaw dashboard
has only its existing latest-observation exception. Main-window navigation to
another document and redirects are denied.

This removes the missing caller boundary; it is not a claim that a remote
exploit or native compromise was demonstrated.

## Hub opt-out and credentials

Disconnect and Hub reconfiguration revoke existing request authority and abort
waiting requests. Each receipt send rechecks authority and current Hub settings.
The batch stops after a failed or unconfirmed delivery, retaining exact queued
envelopes. A receiver acknowledgement remains a historical fact even if opt-out
occurs immediately afterward. Cancellation never claims to undo a request
already accepted by a receiver.

Disconnect no longer waits for an informational network request. Registration
attempts are serialized, revoked attempts cannot mark the app connected, and
first-issued credentials are retained against their exact Hub API destination.
Switching A → B → A preserves each destination's credential independently.

An older bearer migrates only with its retained destination. An unbound,
missing or conflicting bearer is not reassigned, retrieved, rotated or replaced
implicitly. If a first registration reply was lost before its credential was
saved, restore the matching local state from an authorized backup or arrange
explicit recovery with that Hub's operator. This candidate does not add a
server-side credential-rotation API or pretend that lost credentials can be
reconstructed.

## Receipt recovery and preserved evidence

New chat completions include the existing hash-only receipt projection inside
the authenticated local Governor completion. This does not expand raw prompt
or answer retention. Startup and later reconciliation can construct an absent
receipt from that verified completion without rerunning inference.

Recovery uses the complete authenticated journal, not the UI's last 100 events.
Receipt creation is idempotent by action and completion binding. Existing signed
or keyed history is not edited to make it pass.

Receipt, configuration and session-state writes replace a complete, flushed
private file rather than appending a partially written record. Directory flushes
are used where supported. Atomic file replacement is not a claim of qualified
power-loss durability on every filesystem.

For preexisting damaged receipt files, valid preceding records remain visible,
the original file stays byte-for-byte intact, and chat/relay pause with an
explicit review message. Unknown receipt schemas also fail closed. Corrupt
session state is never silently replaced with a new identity.

Historical completions without the required projection cannot be reconstructed
honestly from hashes alone. Missing receipts are reported for operator review.
Restore independently verified matching evidence where available; do not delete
history, fabricate receipts, or rerun the action to hide the gap. Other independent
tools remain separately governed.

## Verification and remaining qualification

- Desktop TypeScript compilation and renderer staging.
- Full desktop Node suite, including new direct tests of the compiled main
  module with an in-memory Electron adapter.
- Rejected caller documents, scoped Hub switching, in-flight relay cancellation,
  late registration after opt-out, restart recovery, damaged receipt preservation,
  and corrupt-state identity preservation.
- Existing renderer/preload/main integration exercises trusted native frame
  metadata rather than an empty synthetic IPC event.

The Electron adapter and protected-storage wrapper in these tests are fixtures.
They do not establish packaged Mac or Windows behavior, actual keychain custody,
Apple signing/notarization, Windows signing, filesystem power-loss acceptance,
live backend availability, or downstream connector completion. Those remain
separate native qualification gates. No such activation occurred here.
