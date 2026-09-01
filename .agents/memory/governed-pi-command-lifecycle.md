---
name: Governed Pi command lifecycle
description: Trust and recovery rules for compact outbound Pi orchestration.
---

Pi orchestration is outbound-only and fail-closed: random node credentials authenticate each Pi, Hub-issued commands are allowlisted and signed, and database-enforced sequences plus atomic leases prevent concurrent delivery.

**Why:** A lease alone cannot prevent duplicate effects across crashes or delayed acknowledgements. The Pi must durably journal acceptance before effects, distinguish pre-effect recovery from crash-during-effect, enforce command expiry at acceptance and execution, and drive every abandoned command to an explicit terminal state.

**How to apply:** Keep model output advisory. Bind authenticated approval to the exact command. Transition leased commands to accepted before execution; resume only confirmed, unexpired accepted work. Report crash-during-effect as indeterminate and expired work as rejected, never retry it silently.