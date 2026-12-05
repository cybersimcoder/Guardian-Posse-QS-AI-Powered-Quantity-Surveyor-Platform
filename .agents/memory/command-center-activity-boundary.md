---
name: Command center activity boundary
description: Rules for the Jacob-led PCM RTOS command center in the Grid and its plain-English activity log.
---
The Grid home is Jacob's command center. It links to SpiderClaw, compliance and evidence actions in the app that hosts each one. It does not re-implement them. The activity log only rewords stored rows.

**Why:** the user wanted one agent-led app with plain-English logs. Moving an action must not change its sign-in, approval or receipts, and STRICT-HONESTY rules out invented or inferred events.

**How to apply:**
- To add an action, add a catalogue entry that points at its existing route. Label pages that use sample data as "Sample data".
- To add a log source, it must map one stored row to one entry and fail independently. A missing source shows as "not connected"; never fill it with guesses.
- Approval is shown only when the stored event type says so.
- The feed must accept both Grid sign-in paths (exchanged Clerk session and active local account) through its own route check; never loosen the global bearer wall to do it.
