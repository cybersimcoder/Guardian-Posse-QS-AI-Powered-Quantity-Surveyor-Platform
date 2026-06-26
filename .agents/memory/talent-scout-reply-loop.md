---
name: Talent Scout in-app reply loop
description: How inbound candidate replies are answered in-app (threading, idempotency, "answered" marker) in the recruiter agent
---

# Talent Scout in-app reply loop

The recruiter agent has TWO send paths, both Gmail-threaded and behind identical
compliance gates (valid email + suppression list + CAN-SPAM footer + RFC8058
one-click unsubscribe):
- Initial outreach: run loop LLM-drafts top-N → status=draft → Inbox "Approve & Send".
- Inbound reply: `POST /recruiter/messages/:id/send-reply` — editable composer
  seeded from the LLM `suggestedReplyMd`.

**Threading model.** The poller (recruiterMailScheduler.ts) only ingests inbound
messages that carry an In-Reply-To, and stores the ORIGINAL outbound Message-ID on
the inbound row's `in_reply_to_id`. So every real inbound row has it. send-reply
threads by setting `In-Reply-To`/`References` = `<in_reply_to_id>`, and writes a
NEW outbound row whose `resend_message_id` = our reply's Gmail Message-ID so the
poller can match the candidate's NEXT reply.

**"Answered" marker without a schema change.** We reuse `approved_at`/`approved_by`
on the INBOUND row to mean "a reply was sent". The inbox flips the card to
"Replied" when `approvedAt` is set.

**Why the answered-mark must be an atomic claim, not a post-send stamp.**
A pre-send `if (approvedAt)` read + post-send best-effort update lets two concurrent
requests both pass the null check and both send → the candidate gets duplicate
replies. Fix: a conditional `UPDATE … SET approved_at=now() WHERE id=:id AND
status='inbound' AND approved_at IS NULL` BEFORE the provider send; the loser gets
0 rows back and 409s. Release the claim (set approved_at back to null) on send
failure so retries work. **How to apply:** any "send exactly once" side effect keyed
on a DB row must claim the row atomically before the external call, not mark it after.

**Gmail-only.** Resend can't thread against a Message-ID, so send-reply 503s when
Gmail isn't configured. The whole product already depends on Gmail (IMAP polling),
so step-06 "Live" is honest for any deployment that runs the recruiter at all.
