---
name: Recruiter review versus dispatch
description: Why approval handoff and outbound recruiter email are deliberately separate
---

Reviewing a recruiter draft must only record a designated administrator's decision on the exact approved subject and body. It cannot send an email. Reviewed drafts remain held until a separate, explicitly invoked dispatch path can apply the full existing email validation, suppression, CAN-SPAM footer, unsubscribe headers, Gmail-first reply tracking, and pipeline/audit behavior. The old one-click send path must refuse any draft with review history, even rejected history.

**Why:** A short-lived dispatch shortcut skipped recipient eligibility, required headers/footer, reply tracking, and pipeline updates; it was removed rather than expose unsafe outbound mail. Approval alone is not evidence that delivery compliance has been checked.

**How to apply:** When adding post-approval delivery, share the compliant send implementation with the legacy path, atomically claim the reviewed draft before provider contact, preserve exact-content and assigned-reviewer checks, and treat ambiguous provider outcomes as non-retryable until reconciled.