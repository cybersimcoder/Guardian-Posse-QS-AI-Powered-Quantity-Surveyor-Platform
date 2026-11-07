---
name: Public RTOS timing admission
description: Independent publication authority, real target measurements and qualification limits
---

Admitting a signed device timing report authenticates an approved source's
statement; it does not independently verify the hardware clock, establish WCET,
or grant authority to execute a task.

**Why:** The operator requested both persistent public telemetry and real device
timing. Filling the RTOS lane with synthetic test results would misrepresent
on-device qualification. A node's own key also cannot serve as its independent
publication approval authority.

**How to apply:** Keep source approval independently pinned, owner/release/policy
bound and revocable. Preserve complete verification material with historical
receipts. Share only explicitly approved publication metadata, never restore a
public window by reading private customer ledgers. Real on-device execution must
use its existing authorization path; sandbox signature/SQL tests are software
checks, not physical target acceptance.

The operator selected the installed Mac Hub as the first physical timing target.
**Why:** This explicitly resolves which installed device to prepare; it does not
authorize execution or qualify that device.
**How to apply:** Prepare the Mac path first, preserve its working installation,
and require separate scoped execution approval before an on-device timing run.

For the Mac producer, the measured boundary is the complete governed job
lifecycle, including ticket validation, worker spawn/roundtrip, cleanup and
durable terminal/outbox journaling. It is not isolated kernel execution latency.
**Why:** Reusing the existing ticket executor preserves its authority, replay
and process-custody gates; timing only a retrospectively observed receipt pair
would not establish a monotonic duration.
**How to apply:** Bind this boundary in the approved policy before a run. Keep
report signing and upload outside that interval, retain local evidence before
exposing an API-ready report, and withhold publication when process termination
or executable identity is uncertain. A retained local report is not receiver
admission, and an expired publication approval never authorizes a rerun.
