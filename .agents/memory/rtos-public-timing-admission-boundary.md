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
